# Token Exchange - Decentralized Order Book Exchange

基于以太坊智能合约的去中心化代币交易所，采用订单簿模式实现。

## 项目概述

这是一个完整的去中心化代币交易所实现，支持：

- 📋 **订单簿交易**：买单簿和卖单簿管理
- 🔄 **自动撮合**：价格匹配自动成交
- 🔒 **资金托管**：ETH和ERC20代币安全托管
- 📜 **订单管理**：创建、取消、查询订单
- 📊 **交易历史**：完整的交易记录追踪

## 技术栈

- **智能合约**: Solidity 0.8.20
- **开发框架**: Hardhat
- **前端**: React + Vite + Ethers.js
- **测试**: Mocha + Chai
- **网络**: Ethereum (支持 Sepolia、Mainnet、Localhost)

## 项目结构

```
token-exchange/
├── contracts/              # 智能合约
│   ├── Exchange.sol       # 核心交易所合约
│   ├── MockERC20.sol      # 测试用ERC20代币
│   └── interfaces/         # 接口定义
│       ├── IERC20Token.sol
│       └── IExchange.sol
├── frontend/              # 前端应用
│   ├── src/
│   │   ├── components/    # React组件
│   │   ├── pages/         # 页面
│   │   ├── hooks/         # 自定义Hook
│   │   └── context/       # React Context
│   ├── package.json
│   └── vite.config.js
├── test/                 # 测试文件
│   └── Exchange.test.js
├── scripts/              # 部署脚本
│   └── deploy.js
├── docs/                 # 文档
├── hardhat.config.js     # Hardhat配置
├── package.json
└── README.md
```

## 快速开始

### 前置要求

- Node.js >= 18.0
- npm 或 yarn

### 安装依赖

```bash
# 安装智能合约依赖
npm install

# 安装前端依赖
cd frontend && npm install
```

### 配置环境变量

```bash
cp .env.example .env
```

编辑 `.env` 文件，填入你的配置：

```env
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/YOUR_INFURA_KEY
PRIVATE_KEY=0xYourPrivateKeyHere
ETHERSCAN_API_KEY=YourEtherscanAPIKey
```

### 编译合约

```bash
npm run compile
```

### 运行测试

```bash
npm run test
```

### 启动本地节点

```bash
npm run node
```

### 部署合约

**部署到本地节点：**
```bash
npm run deploy:localhost
```

**部署到 Sepolia 测试网：**
```bash
npm run deploy:sepolia
```

**部署到主网：**
```bash
npm run deploy:mainnet
```

### 启动前端

```bash
cd frontend
npm run dev
```

## 智能合约详解

### Exchange.sol 核心功能

#### 1. 订单创建

**创建买单：**
```solidity
uint256 price = 0.001 ether;  // 每个代币价格
uint256 amount = 100;           // 购买数量
uint256 totalValue = price * amount;
uint256 fee = (totalValue * FEE_RATE) / FEE_DIVISOR;

exchange.createBuyOrder(tokenAddress, price, amount, { value: totalValue + fee });
```

**创建卖单：**
```solidity
IERC20(tokenAddress).approve(exchangeAddress, amount);
exchange.createSellOrder(tokenAddress, price, amount);
```

#### 2. 吃单交易

```solidity
uint256 totalValue = price * fillAmount;
uint256 fee = (totalValue * FEE_RATE) / FEE_DIVISOR;

exchange.takeOrder(orderId, fillAmount, { value: totalValue + fee });
```

#### 3. 取消订单

```solidity
exchange.cancelOrder(orderId);
```

#### 4. 查询功能

```solidity
// 获取订单信息
Order memory order = exchange.getOrder(orderId);

// 获取买单簿（按价格降序）
Order[] memory buyOrders = exchange.getBuyOrders(tokenAddress, 0, 10);

// 获取卖单簿（按价格升序）
Order[] memory sellOrders = exchange.getSellOrders(tokenAddress, 0, 10);

// 获取用户所有订单
uint256[] memory userOrders = exchange.getUserOrders(userAddress);

// 获取交易历史
Order[] memory history = exchange.getTradeHistory(tokenAddress, 0, 10);
```

### 订单结构

```solidity
struct Order {
    uint256 orderId;       // 订单ID
    address maker;         // 订单创建者
    OrderType orderType;   // BUY 或 SELL
    uint256 price;         // 价格（wei）
    uint256 amount;        // 数量
    uint256 filledAmount;  // 已成交数量
    OrderStatus status;    // PENDING/FILLED/CANCELLED
    uint256 timestamp;     // 创建时间
    address tokenAddress;  // 代币地址
}
```

### 费用说明

- **交易费率**: 0.3%
- **费用计算**: `fee = totalValue * 30 / 10000`
- **费用接收**: 部署时指定的钱包地址

## 前端功能

### 连接钱包

使用 MetaMask 连接钱包，支持自动网络切换。

### 订单簿展示

- 实时显示买单簿（价格降序）
- 实时显示卖单簿（价格升序）
- 显示当前最佳买卖价差

### 交易功能

- 创建买单/卖单
- 点击订单吃单
- 取消自己的订单

### 用户界面

- 用户余额显示
- 活跃订单列表
- 交易历史记录

## 开发指南

### 添加新的ERC20代币到测试

1. 部署代币合约
2. 将代币地址配置到前端
3. 授权交易所合约使用代币

### 扩展交易对

Exchange合约支持任何ERC20代币，无需额外部署。

### 安全注意事项

⚠️ **重要提醒**：

1. **私钥安全**: 永远不要将私钥提交到版本控制
2. **测试优先**: 主网部署前在测试网充分测试
3. **余额检查**: 确保有足够的ETH支付Gas
4. **授权管理**: 仅授权必要的代币数量

## 测试网水龙头

获取Sepolia测试网ETH:
- https://sepoliafaucet.com/
- https://www.alchemy.com/faucets

## 合约验证

部署后自动验证：
```bash
npm run verify
```

或手动验证：
```bash
npx hardhat verify --network sepolia <CONTRACT_ADDRESS> <CONSTRUCTOR_ARGS>
```

## Gas 优化

合约已进行以下优化：

- 使用 `unchecked` 块减少溢出检查
- 高效的订单簿数据结构
- 批量操作支持

## 贡献指南

欢迎提交Issue和Pull Request！

## 许可证

MIT License

## 联系方式

- GitHub Issues: 项目Issue页面
