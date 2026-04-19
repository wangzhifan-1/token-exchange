// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title IExchange
 * @dev 交易所接口定义
 */
interface IExchange {
    // 订单类型
    enum OrderType { BUY, SELL }
    
    // 订单状态
    enum OrderStatus { PENDING, FILLED, CANCELLED }
    
    // 订单结构
    struct Order {
        uint256 orderId;
        address maker;           // 订单创建者
        OrderType orderType;     // 买单或卖单
        uint256 price;           // 价格（以wei为单位）
        uint256 amount;          // 数量
        uint256 filledAmount;    // 已成交数量
        OrderStatus status;      // 订单状态
        uint256 timestamp;       // 创建时间
        address tokenAddress;    // 交易的代币地址
    }
    
    // 订单创建事件
    event OrderCreated(
        uint256 indexed orderId,
        address indexed maker,
        OrderType orderType,
        uint256 price,
        uint256 amount,
        address tokenAddress
    );
    
    // 订单成交事件
    event OrderFilled(
        uint256 indexed orderId,
        address indexed taker,
        uint256 fillAmount,
        uint256 fillPrice,
        uint256 totalValue
    );
    
    // 订单取消事件
    event OrderCancelled(uint256 indexed orderId, address indexed maker);
    
    // 订单簿更新事件
    event OrderBookUpdated(address indexed tokenAddress);
    
    /**
     * @dev 创建买单
     * @param tokenAddress 代币地址
     * @param price 价格（以ETH为单位，乘以10^18）
     * @param amount 购买数量
     */
    function createBuyOrder(address tokenAddress, uint256 price, uint256 amount) external payable;
    
    /**
     * @dev 创建卖单
     * @param tokenAddress 代币地址
     * @param price 价格（以ETH为单位，乘以10^18）
     * @param amount 卖出数量
     */
    function createSellOrder(address tokenAddress, uint256 price, uint256 amount) external;
    
    /**
     * @dev 接受订单（吃单）
     * @param orderId 订单ID
     * @param amount 接受数量
     */
    function takeOrder(uint256 orderId, uint256 amount) external payable;
    
    /**
     * @dev 取消订单
     * @param orderId 订单ID
     */
    function cancelOrder(uint256 orderId) external;
    
    /**
     * @dev 获取订单信息
     * @param orderId 订单ID
     */
    function getOrder(uint256 orderId) external view returns (Order memory);
    
    /**
     * @dev 获取买单簿
     * @param tokenAddress 代币地址
     * @param startIndex 起始索引
     * @param endIndex 结束索引
     */
    function getBuyOrders(address tokenAddress, uint256 startIndex, uint256 endIndex) 
        external view returns (Order[] memory);
    
    /**
     * @dev 获取卖单簿
     * @param tokenAddress 代币地址
     * @param startIndex 起始索引
     * @param endIndex 结束索引
     */
    function getSellOrders(address tokenAddress, uint256 startIndex, uint256 endIndex) 
        external view returns (Order[] memory);
    
    /**
     * @dev 获取用户订单列表
     * @param user 用户地址
     */
    function getUserOrders(address user) external view returns (uint256[] memory);
    
    /**
     * @dev 获取交易历史
     * @param tokenAddress 代币地址
     * @param startIndex 起始索引
     * @param endIndex 结束索引
     */
    function getTradeHistory(address tokenAddress, uint256 startIndex, uint256 endIndex) 
        external view returns (Order[] memory);
}
