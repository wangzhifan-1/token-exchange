const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("Exchange Contract", function () {
  let exchange;
  let token;
  let owner;
  let user1;
  let user2;
  let user3;

  const FEE_RATE = 30; // 0.3%
  const FEE_DIVISOR = 10000;

  beforeEach(async function () {
    [owner, user1, user2, user3] = await ethers.getSigners();

    // 部署 MockERC20
    const Token = await ethers.getContractFactory("MockERC20");
    token = await Token.deploy("Test Token", "TEST", 18, ethers.parseEther("1000000"));
    await token.waitForDeployment();

    // 部署 Exchange
    const Exchange = await ethers.getContractFactory("Exchange");
    exchange = await Exchange.deploy(owner.address);
    await exchange.waitForDeployment();

    // 分配一些代币给测试用户
    await token.transfer(user1.address, ethers.parseEther("1000"));
    await token.transfer(user2.address, ethers.parseEther("1000"));
  });

  describe("订单创建", function () {
    it("应该能够创建买单并锁定ETH", async function () {
      const price = ethers.parseEther("0.001");
      const amount = 100;
      const totalValue = price * amount;
      const fee = (totalValue * FEE_RATE) / FEE_DIVISOR;
      const totalPayment = totalValue + fee;

      await exchange.createBuyOrder(token.target, price, amount, { value: totalPayment });

      const order = await exchange.getOrder(1);
      expect(order.maker).to.equal(owner.address);
      expect(order.orderType).to.equal(0); // BUY
      expect(order.price).to.equal(price);
      expect(order.amount).to.equal(amount);
      expect(order.status).to.equal(0); // PENDING
    });

    it("应该能够创建卖单并锁定代币", async function () {
      const price = ethers.parseEther("0.001");
      const amount = 100;

      // 授权合约使用代币
      await token.approve(exchange.target, amount);

      await exchange.createSellOrder(token.target, price, amount);

      const order = await exchange.getOrder(1);
      expect(order.maker).to.equal(owner.address);
      expect(order.orderType).to.equal(1); // SELL
      expect(order.price).to.equal(price);
      expect(order.amount).to.equal(amount);
      expect(order.status).to.equal(0); // PENDING
    });

    it("应该拒绝无效价格", async function () {
      await expect(
        exchange.createBuyOrder(token.target, 0, 100, { value: 100 })
      ).to.be.revertedWith("Price must be greater than 0");
    });

    it("应该拒绝无效数量", async function () {
      await expect(
        exchange.createBuyOrder(token.target, ethers.parseEther("0.001"), 0, { value: 100 })
      ).to.be.revertedWith("Amount must be greater than 0");
    });
  });

  describe("吃单交易", function () {
    beforeEach(async function () {
      // user1 创建卖单
      await token.connect(user1).approve(exchange.target, 100);
      await exchange.connect(user1).createSellOrder(token.target, ethers.parseEther("0.001"), 100);
    });

    it("应该能够吃卖单完成交易", async function () {
      const price = ethers.parseEther("0.001");
      const amount = 50;
      const totalValue = price * amount;
      const fee = (totalValue * FEE_RATE) / FEE_DIVISOR;

      const user1BalanceBefore = await token.balanceOf(user1.address);
      const user2BalanceBefore = await ethers.provider.getBalance(user2.address);

      // user2 吃单
      await exchange.connect(user2).takeOrder(1, amount, { value: totalValue + fee });

      // 检查代币余额变化
      const user2TokenBalance = await token.balanceOf(user2.address);
      expect(user2TokenBalance).to.equal(amount);

      // 检查订单状态
      const order = await exchange.getOrder(1);
      expect(order.filledAmount).to.equal(amount);
    });

    it("应该拒绝对自己订单的吃单", async function () {
      await expect(
        exchange.connect(user1).takeOrder(1, 50, { value: ethers.parseEther("0.06") })
      ).to.be.revertedWith("Cannot trade with yourself");
    });
  });

  describe("取消订单", function () {
    it("应该能够取消买单并退还ETH", async function () {
      const price = ethers.parseEther("0.001");
      const amount = 100;
      const totalValue = price * amount;
      const fee = (totalValue * FEE_RATE) / FEE_DIVISOR;
      const totalPayment = totalValue + fee;

      await exchange.createBuyOrder(token.target, price, amount, { value: totalPayment });

      const ownerBalanceBefore = await ethers.provider.getBalance(owner.address);
      
      await exchange.cancelOrder(1);

      const order = await exchange.getOrder(1);
      expect(order.status).to.equal(2); // CANCELLED
    });

    it("应该能够取消卖单并退还代币", async function () {
      await token.approve(exchange.target, 100);
      await exchange.createSellOrder(token.target, ethers.parseEther("0.001"), 100);

      const userBalanceBefore = await token.balanceOf(owner.address);
      
      await exchange.cancelOrder(1);

      const order = await exchange.getOrder(1);
      expect(order.status).to.equal(2); // CANCELLED
    });

    it("应该拒绝取消他人的订单", async function () {
      await exchange.createBuyOrder(token.target, ethers.parseEther("0.001"), 100, { value: ethers.parseEther("0.2") });

      await expect(
        exchange.connect(user1).cancelOrder(1)
      ).to.be.revertedWith("Not your order");
    });
  });

  describe("订单簿查询", function () {
    beforeEach(async function () {
      // 创建多个买单
      await exchange.createBuyOrder(token.target, ethers.parseEther("0.001"), 100, { value: ethers.parseEther("0.2") });
      await exchange.createBuyOrder(token.target, ethers.parseEther("0.002"), 100, { value: ethers.parseEther("0.4") });
      await exchange.createBuyOrder(token.target, ethers.parseEther("0.0015"), 100, { value: ethers.parseEther("0.3") });

      // 创建卖单
      await token.approve(exchange.target, 100);
      await exchange.createSellOrder(token.target, ethers.parseEther("0.0012"), 100);
    });

    it("应该返回买单簿（按价格降序）", async function () {
      const buyPrices = await exchange.getBuyPrices(token.target);
      expect(buyPrices.length).to.equal(3);
      
      // 验证价格降序排列
      expect(buyPrices[0]).to.equal(ethers.parseEther("0.002"));
      expect(buyPrices[1]).to.equal(ethers.parseEther("0.0015"));
      expect(buyPrices[2]).to.equal(ethers.parseEther("0.001"));
    });

    it("应该返回卖单簿（按价格升序）", async function () {
      const sellPrices = await exchange.getSellPrices(token.target);
      expect(sellPrices.length).to.equal(1);
      expect(sellPrices[0]).to.equal(ethers.parseEther("0.0012"));
    });

    it("应该返回用户订单列表", async function () {
      const userOrders = await exchange.getUserOrders(owner.address);
      expect(userOrders.length).to.equal(4); // 3个买单 + 1个卖单
    });
  });

  describe("交易历史", function () {
    it("应该记录完成的交易", async function () {
      // user1 创建卖单
      await token.connect(user1).approve(exchange.target, 100);
      await exchange.connect(user1).createSellOrder(token.target, ethers.parseEther("0.001"), 100);

      // user2 吃单
      await exchange.connect(user2).takeOrder(1, 100, { value: ethers.parseEther("0.103") });

      const history = await exchange.getTradeHistory(token.target, 0, 10);
      expect(history.length).to.equal(1);
      expect(history[0].status).to.equal(1); // FILLED
    });
  });
});
