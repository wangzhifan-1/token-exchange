import React, { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';
import { useWallet } from '../context/WalletContext';

const OrderBook = ({ exchangeContract, tokenAddress, onTakeOrder }) => {
  const { signer, isConnected } = useWallet();
  const [buyOrders, setBuyOrders] = useState([]);
  const [sellOrders, setSellOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  // 获取订单簿数据
  const fetchOrderBook = useCallback(async () => {
    if (!exchangeContract || !tokenAddress) return;

    try {
      // 获取买卖价格列表
      const buyPrices = await exchangeContract.getBuyPrices(tokenAddress);
      const sellPrices = await exchangeContract.getSellPrices(tokenAddress);

      // 获取买单详情（按价格降序，取前10个）
      const buyDetails = [];
      for (let i = 0; i < Math.min(buyPrices.length, 10); i++) {
        const orders = await exchangeContract.getBuyOrders(tokenAddress, i, i + 1);
        if (orders.length > 0 && orders[0].status === 0) {
          buyDetails.push({
            orderId: orders[0].orderId,
            price: orders[0].price,
            amount: orders[0].amount - orders[0].filledAmount,
            total: (orders[0].amount - orders[0].filledAmount) * Number(orders[0].price)
          });
        }
      }

      // 获取卖单详情（按价格升序，取前10个）
      const sellDetails = [];
      for (let i = 0; i < Math.min(sellPrices.length, 10); i++) {
        const orders = await exchangeContract.getSellOrders(tokenAddress, i, i + 1);
        if (orders.length > 0 && orders[0].status === 0) {
          sellDetails.push({
            orderId: orders[0].orderId,
            price: orders[0].price,
            amount: orders[0].amount - orders[0].filledAmount,
            total: (orders[0].amount - orders[0].filledAmount) * Number(orders[0].price)
          });
        }
      }

      setBuyOrders(buyDetails);
      setSellOrders(sellDetails);
    } catch (err) {
      console.error('Error fetching order book:', err);
    } finally {
      setLoading(false);
    }
  }, [exchangeContract, tokenAddress]);

  useEffect(() => {
    fetchOrderBook();
    
    // 每5秒刷新一次
    const interval = setInterval(fetchOrderBook, 5000);
    return () => clearInterval(interval);
  }, [fetchOrderBook]);

  // 格式化价格显示
  const formatPrice = (price) => {
    return parseFloat(ethers.formatEther(price)).toFixed(6);
  };

  // 格式化金额
  const formatAmount = (amount) => {
    return Number(amount).toFixed(4);
  };

  // 点击吃单
  const handleTakeOrder = (order) => {
    if (onTakeOrder) {
      onTakeOrder(order);
    }
  };

  // 计算最大深度用于显示
  const maxBuyAmount = buyOrders.length > 0 
    ? Math.max(...buyOrders.map(o => Number(o.amount)))
    : 0;
  const maxSellAmount = sellOrders.length > 0 
    ? Math.max(...sellOrders.map(o => Number(o.amount)))
    : 0;

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner"></div>
      </div>
    );
  }

  return (
    <div className="order-book-section">
      {/* 卖单簿 */}
      <div className="card">
        <h2 className="card-title">📈 卖单簿</h2>
        <div style={{ display: 'flex', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.5rem', padding: '0 0.5rem' }}>
          <span style={{ flex: 1 }}>价格 (ETH)</span>
          <span style={{ flex: 1 }}>数量</span>
          <span style={{ flex: 1, textAlign: 'right' }}>总计</span>
        </div>
        <div className="order-book">
          {sellOrders.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
              暂无卖单
            </div>
          ) : (
            sellOrders.map((order, index) => (
              <div
                key={`sell-${order.orderId}`}
                className="order-row sell-order"
                onClick={() => isConnected && handleTakeOrder(order)}
                style={{ 
                  position: 'relative',
                  opacity: isConnected ? 1 : 0.5,
                  cursor: isConnected ? 'pointer' : 'default'
                }}
              >
                <div 
                  className="depth-bar depth-bar-sell"
                  style={{ 
                    width: `${(Number(order.amount) / maxSellAmount) * 100}%` 
                  }}
                />
                <span className="order-price" style={{ flex: 1, position: 'relative', zIndex: 1 }}>
                  {formatPrice(order.price)}
                </span>
                <span className="order-amount" style={{ flex: 1, position: 'relative', zIndex: 1 }}>
                  {formatAmount(order.amount)}
                </span>
                <span style={{ flex: 1, textAlign: 'right', position: 'relative', zIndex: 1 }}>
                  {formatPrice(order.total)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 买单簿 */}
      <div className="card">
        <h2 className="card-title">📉 买单簿</h2>
        <div style={{ display: 'flex', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.5rem', padding: '0 0.5rem' }}>
          <span style={{ flex: 1 }}>价格 (ETH)</span>
          <span style={{ flex: 1 }}>数量</span>
          <span style={{ flex: 1, textAlign: 'right' }}>总计</span>
        </div>
        <div className="order-book">
          {buyOrders.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
              暂无买单
            </div>
          ) : (
            buyOrders.map((order, index) => (
              <div
                key={`buy-${order.orderId}`}
                className="order-row buy-order"
                onClick={() => isConnected && handleTakeOrder(order)}
                style={{ 
                  position: 'relative',
                  opacity: isConnected ? 1 : 0.5,
                  cursor: isConnected ? 'pointer' : 'default'
                }}
              >
                <span className="order-price" style={{ flex: 1, position: 'relative', zIndex: 1 }}>
                  {formatPrice(order.price)}
                </span>
                <span className="order-amount" style={{ flex: 1, position: 'relative', zIndex: 1 }}>
                  {formatAmount(order.amount)}
                </span>
                <span style={{ flex: 1, textAlign: 'right', position: 'relative', zIndex: 1 }}>
                  {formatPrice(order.total)}
                </span>
                <div 
                  className="depth-bar depth-bar-buy"
                  style={{ 
                    width: `${(Number(order.amount) / maxBuyAmount) * 100}%` 
                  }}
                />
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default OrderBook;
