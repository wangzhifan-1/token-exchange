// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./interfaces/IERC20Token.sol";
import "./interfaces/IExchange.sol";

/**
 * @title Exchange
 * @dev 基于订单簿的去中心化代币交易所
 * 
 * 核心功能：
 * 1. 订单簿管理（买单簿、卖单簿）
 * 2. 订单撮合（价格匹配机制）
 * 3. 资金托管（ETH和ERC20代币）
 * 4. 订单取消
 */
contract Exchange is IExchange {
    // 代币地址（用于防止零地址）
    address constant ETH_PLACEHOLDER = address(0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE);
    
    // 订单ID计数器
    uint256 private _orderIdCounter;
    
    // 订单映射
    mapping(uint256 => Order) public orders;
    
    // 代币的买单簿（价格 => 订单ID列表）
    mapping(address => mapping(uint256 => uint256[])) private _buyOrderBook;
    
    // 代币的卖单簿（价格 => 订单ID列表）
    mapping(address => mapping(uint256 => uint256[])) private _sellOrderBook;
    
    // 代币买单簿价格列表（按价格降序）
    mapping(address => uint256[]) private _buyPrices;
    
    // 代币卖单簿价格列表（按价格升序）
    mapping(address => uint256[]) private _sellPrices;
    
    // 用户订单列表
    mapping(address => uint256[]) private _userOrders;
    
    // 代币交易历史
    mapping(address => uint256[]) private _tradeHistory;
    
    // 用户锁定金额（用于买单资金托管）
    mapping(address => uint256) public lockedEth;
    
    // 用户锁定代币金额
    mapping(address => mapping(address => uint256)) public lockedTokens;
    
    // 平台费用（默认0.3%）
    uint256 public constant FEE_RATE = 30; // 30 basis points = 0.3%
    uint256 public constant FEE_DIVISOR = 10000;
    
    // 受益地址
    address public feeRecipient;
    
    // 合约暂停状态
    bool public paused;
    
    modifier whenNotPaused() {
        require(!paused, "Exchange is paused");
        _;
    }
    
    modifier onlyValidAddress(address addr) {
        require(addr != address(0) && addr != ETH_PLACEHOLDER, "Invalid address");
        _;
    }
    
    constructor(address _feeRecipient) {
        require(_feeRecipient != address(0), "Invalid fee recipient");
        feeRecipient = _feeRecipient;
        _orderIdCounter = 1;
    }
    
    /**
     * @dev 创建买单
     */
    function createBuyOrder(
        address tokenAddress,
        uint256 price,
        uint256 amount
    ) external payable override whenNotPaused onlyValidAddress(tokenAddress) {
        require(price > 0, "Price must be greater than 0");
        require(amount > 0, "Amount must be greater than 0");
        
        // 计算所需ETH总额（包含费用）
        uint256 totalValue = price * amount;
        uint256 maxValue = totalValue + (totalValue * FEE_RATE / FEE_DIVISOR);
        require(msg.value >= maxValue, "Insufficient ETH sent");
        
        // 退还多余ETH
        if (msg.value > maxValue) {
            payable(msg.sender).transfer(msg.value - maxValue);
        }
        
        // 更新锁定金额
        lockedEth[msg.sender] += maxValue;
        
        // 创建订单
        uint256 orderId = _orderIdCounter++;
        orders[orderId] = Order({
            orderId: orderId,
            maker: msg.sender,
            orderType: OrderType.BUY,
            price: price,
            amount: amount,
            filledAmount: 0,
            status: OrderStatus.PENDING,
            timestamp: block.timestamp,
            tokenAddress: tokenAddress
        });
        
        // 添加到买单簿
        _addToBuyOrderBook(tokenAddress, price, orderId);
        
        // 添加到用户订单列表
        _userOrders[msg.sender].push(orderId);
        
        emit OrderCreated(orderId, msg.sender, OrderType.BUY, price, amount, tokenAddress);
    }
    
    /**
     * @dev 创建卖单
     */
    function createSellOrder(
        address tokenAddress,
        uint256 price,
        uint256 amount
    ) external override whenNotPaused onlyValidAddress(tokenAddress) {
        require(price > 0, "Price must be greater than 0");
        require(amount > 0, "Amount must be greater than 0");
        
        IERC20Token token = IERC20Token(tokenAddress);
        
        // 检查用户代币余额和授权
        require(token.balanceOf(msg.sender) >= amount, "Insufficient token balance");
        require(token.allowance(msg.sender, address(this)) >= amount, "Insufficient allowance");
        
        // 转移代币到合约进行托管
        require(token.transferFrom(msg.sender, address(this), amount), "Token transfer failed");
        
        // 更新锁定金额
        lockedTokens[msg.sender][tokenAddress] += amount;
        
        // 创建订单
        uint256 orderId = _orderIdCounter++;
        orders[orderId] = Order({
            orderId: orderId,
            maker: msg.sender,
            orderType: OrderType.SELL,
            price: price,
            amount: amount,
            filledAmount: 0,
            status: OrderStatus.PENDING,
            timestamp: block.timestamp,
            tokenAddress: tokenAddress
        });
        
        // 添加到卖单簿
        _addToSellOrderBook(tokenAddress, price, orderId);
        
        // 添加到用户订单列表
        _userOrders[msg.sender].push(orderId);
        
        emit OrderCreated(orderId, msg.sender, OrderType.SELL, price, amount, tokenAddress);
    }
    
    /**
     * @dev 接受订单（吃单）
     */
    function takeOrder(uint256 orderId, uint256 amount) external payable override whenNotPaused {
        Order storage order = orders[orderId];
        require(order.orderId != 0, "Order does not exist");
        require(order.status == OrderStatus.PENDING, "Order is not pending");
        require(order.maker != msg.sender, "Cannot trade with yourself");
        require(amount > 0 && amount <= order.amount - order.filledAmount, "Invalid amount");
        
        address tokenAddress = order.tokenAddress;
        uint256 fillPrice = order.price;
        uint256 totalValue = fillPrice * amount;
        uint256 fee = (totalValue * FEE_RATE) / FEE_DIVISOR;
        
        if (order.orderType == OrderType.BUY) {
            // 吃买单：卖方获得ETH，买方获得代币
            require(msg.value >= totalValue, "Insufficient ETH sent");
            
            // 退还多余ETH
            if (msg.value > totalValue) {
                payable(msg.sender).transfer(msg.value - totalValue);
            }
            
            // 转移代币给买方
            IERC20Token token = IERC20Token(tokenAddress);
            require(token.transfer(msg.sender, amount), "Token transfer failed");
            
            // 扣除卖方锁定代币
            lockedTokens[order.maker][tokenAddress] -= amount;
            
            // 转移ETH给卖方（扣除费用）
            uint256 makerPayment = totalValue - fee;
            lockedEth[order.maker] -= (fillPrice * order.amount + (fillPrice * order.amount * FEE_RATE / FEE_DIVISOR));
            payable(order.maker).transfer(makerPayment);
            
            // 退还买方多余ETH
            uint256 buyerMaxValue = fillPrice * order.amount + (fillPrice * order.amount * FEE_RATE / FEE_DIVISOR);
            uint256 buyerUsedValue = fillPrice * amount + fee;
            lockedEth[msg.sender] += (buyerMaxValue - buyerUsedValue);
            
        } else {
            // 吃卖单：买方获得ETH，卖方获得代币
            IERC20Token token = IERC20Token(tokenAddress);
            
            // 检查买方是否有足够的ETH
            uint256 buyerPayment = totalValue + fee;
            require(msg.value >= buyerPayment, "Insufficient ETH sent");
            
            // 退还多余ETH
            if (msg.value > buyerPayment) {
                payable(msg.sender).transfer(msg.value - buyerPayment);
            }
            
            // 扣除买方ETH
            lockedEth[msg.sender] += buyerPayment;
            
            // 转移代币给买方
            require(token.transfer(msg.sender, amount), "Token transfer failed");
            
            // 扣除卖方锁定代币
            lockedTokens[order.maker][tokenAddress] -= amount;
            
            // 转移ETH给卖方（扣除费用）
            uint256 makerPayment = totalValue - fee;
            payable(order.maker).transfer(makerPayment);
            
            // 扣除买方锁定
            lockedEth[msg.sender] -= buyerPayment;
        }
        
        // 更新订单
        order.filledAmount += amount;
        if (order.filledAmount >= order.amount) {
            order.status = OrderStatus.FILLED;
            _removeFromOrderBook(tokenAddress, order.orderType, order.price, orderId);
        }
        
        // 添加到交易历史
        _tradeHistory[tokenAddress].push(orderId);
        
        // 支付费用
        if (fee > 0) {
            payable(feeRecipient).transfer(fee);
        }
        
        emit OrderFilled(orderId, msg.sender, amount, fillPrice, totalValue);
    }
    
    /**
     * @dev 取消订单
     */
    function cancelOrder(uint256 orderId) external override whenNotPaused {
        Order storage order = orders[orderId];
        require(order.orderId != 0, "Order does not exist");
        require(order.maker == msg.sender, "Not your order");
        require(order.status == OrderStatus.PENDING, "Order is not pending");
        
        uint256 remainingAmount = order.amount - order.filledAmount;
        address tokenAddress = order.tokenAddress;
        
        // 退还锁定资金
        if (order.orderType == OrderType.BUY) {
            uint256 lockedValue = order.price * remainingAmount;
            uint256 lockedFee = (lockedValue * FEE_RATE) / FEE_DIVISOR;
            lockedEth[msg.sender] -= (lockedValue + lockedFee);
            payable(msg.sender).transfer(lockedValue + lockedFee);
        } else {
            lockedTokens[msg.sender][tokenAddress] -= remainingAmount;
            IERC20Token token = IERC20Token(tokenAddress);
            require(token.transfer(msg.sender, remainingAmount), "Token refund failed");
        }
        
        // 更新订单状态
        order.status = OrderStatus.CANCELLED;
        
        // 从订单簿移除
        _removeFromOrderBook(tokenAddress, order.orderType, order.price, orderId);
        
        emit OrderCancelled(orderId, msg.sender);
    }
    
    /**
     * @dev 获取订单信息
     */
    function getOrder(uint256 orderId) external view override returns (Order memory) {
        return orders[orderId];
    }
    
    /**
     * @dev 获取买单簿
     */
    function getBuyOrders(
        address tokenAddress,
        uint256 startIndex,
        uint256 endIndex
    ) external view override returns (Order[] memory) {
        uint256[] storage prices = _buyPrices[tokenAddress];
        if (prices.length == 0) return new Order[](0);
        
        // 验证范围
        if (startIndex >= prices.length) return new Order[](0);
        if (endIndex > prices.length) endIndex = prices.length;
        
        uint256 count = endIndex - startIndex;
        Order[] memory result = new Order[](count);
        
        for (uint256 i = 0; i < count; i++) {
            uint256 price = prices[startIndex + i];
            uint256[] storage orderIds = _buyOrderBook[tokenAddress][price];
            if (orderIds.length > 0) {
                result[i] = orders[orderIds[0]];
            }
        }
        
        return result;
    }
    
    /**
     * @dev 获取卖单簿
     */
    function getSellOrders(
        address tokenAddress,
        uint256 startIndex,
        uint256 endIndex
    ) external view override returns (Order[] memory) {
        uint256[] storage prices = _sellPrices[tokenAddress];
        if (prices.length == 0) return new Order[](0);
        
        // 验证范围
        if (startIndex >= prices.length) return new Order[](0);
        if (endIndex > prices.length) endIndex = prices.length;
        
        uint256 count = endIndex - startIndex;
        Order[] memory result = new Order[](count);
        
        for (uint256 i = 0; i < count; i++) {
            uint256 price = prices[startIndex + i];
            uint256[] storage orderIds = _sellOrderBook[tokenAddress][price];
            if (orderIds.length > 0) {
                result[i] = orders[orderIds[0]];
            }
        }
        
        return result;
    }
    
    /**
     * @dev 获取用户订单列表
     */
    function getUserOrders(address user) external view override returns (uint256[] memory) {
        return _userOrders[user];
    }
    
    /**
     * @dev 获取交易历史
     */
    function getTradeHistory(
        address tokenAddress,
        uint256 startIndex,
        uint256 endIndex
    ) external view override returns (Order[] memory) {
        uint256[] storage history = _tradeHistory[tokenAddress];
        if (history.length == 0) return new Order[](0);
        
        if (startIndex >= history.length) return new Order[](0);
        if (endIndex > history.length) endIndex = history.length;
        
        uint256 count = endIndex - startIndex;
        Order[] memory result = new Order[](count);
        
        for (uint256 i = 0; i < count; i++) {
            result[i] = orders[history[startIndex + i]];
        }
        
        return result;
    }
    
    /**
     * @dev 获取买单簿价格列表（降序）
     */
    function getBuyPrices(address tokenAddress) external view returns (uint256[] memory) {
        return _buyPrices[tokenAddress];
    }
    
    /**
     * @dev 获取卖单簿价格列表（升序）
     */
    function getSellPrices(address tokenAddress) external view returns (uint256[] memory) {
        return _sellPrices[tokenAddress];
    }
    
    /**
     * @dev 获取订单簿深度
     */
    function getOrderBookDepth(address tokenAddress) external view returns (uint256 buyDepth, uint256 sellDepth) {
        uint256[] storage buyPriceList = _buyPrices[tokenAddress];
        uint256[] storage sellPriceList = _sellPrices[tokenAddress];
        
        buyDepth = buyPriceList.length;
        sellDepth = sellPriceList.length;
    }
    
    // ============ 私有函数 ============
    
    /**
     * @dev 添加到买单簿
     */
    function _addToBuyOrderBook(address tokenAddress, uint256 price, uint256 orderId) private {
        if (_buyOrderBook[tokenAddress][price].length == 0) {
            _buyPrices[tokenAddress].push(price);
            _sortBuyPrices(tokenAddress);
        }
        _buyOrderBook[tokenAddress][price].push(orderId);
    }
    
    /**
     * @dev 添加到卖单簿
     */
    function _addToSellOrderBook(address tokenAddress, uint256 price, uint256 orderId) private {
        if (_sellOrderBook[tokenAddress][price].length == 0) {
            _sellPrices[tokenAddress].push(price);
            _sortSellPrices(tokenAddress);
        }
        _sellOrderBook[tokenAddress][price].push(orderId);
    }
    
    /**
     * @dev 从订单簿移除
     */
    function _removeFromOrderBook(
        address tokenAddress,
        OrderType orderType,
        uint256 price,
        uint256 orderId
    ) private {
        if (orderType == OrderType.BUY) {
            _removeFromArray(_buyOrderBook[tokenAddress][price], orderId);
            if (_buyOrderBook[tokenAddress][price].length == 0) {
                _removePriceFromArray(_buyPrices[tokenAddress], price);
            }
        } else {
            _removeFromArray(_sellOrderBook[tokenAddress][price], orderId);
            if (_sellOrderBook[tokenAddress][price].length == 0) {
                _removePriceFromArray(_sellPrices[tokenAddress], price);
            }
        }
    }
    
    /**
     * @dev 排序买单价格（降序）
     */
    function _sortBuyPrices(address tokenAddress) private {
        uint256[] storage prices = _buyPrices[tokenAddress];
        for (uint256 i = 1; i < prices.length; i++) {
            uint256 j = i;
            while (j > 0 && prices[j] > prices[j - 1]) {
                (prices[j], prices[j - 1]) = (prices[j - 1], prices[j]);
                j--;
            }
        }
    }
    
    /**
     * @dev 排序卖单价格（升序）
     */
    function _sortSellPrices(address tokenAddress) private {
        uint256[] storage prices = _sellPrices[tokenAddress];
        for (uint256 i = 1; i < prices.length; i++) {
            uint256 j = i;
            while (j > 0 && prices[j] < prices[j - 1]) {
                (prices[j], prices[j - 1]) = (prices[j - 1], prices[j]);
                j--;
            }
        }
    }
    
    /**
     * @dev 从数组移除元素
     */
    function _removeFromArray(uint256[] storage arr, uint256 value) private {
        for (uint256 i = 0; i < arr.length; i++) {
            if (arr[i] == value) {
                arr[i] = arr[arr.length - 1];
                arr.pop();
                break;
            }
        }
    }
    
    /**
     * @dev 从价格数组移除
     */
    function _removePriceFromArray(uint256[] storage arr, uint256 value) private {
        for (uint256 i = 0; i < arr.length; i++) {
            if (arr[i] == value) {
                arr[i] = arr[arr.length - 1];
                arr.pop();
                break;
            }
        }
    }
}
