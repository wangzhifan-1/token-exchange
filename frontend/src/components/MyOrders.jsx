import React, { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';
import { useWallet } from '../context/WalletContext';

const MyOrders = ({ exchangeContract, tokenAddress, onCancelOrder }) => {
  const { address, isConnected } = useWallet();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all, pending, filled, cancelled

  // 获取用户订单
  const fetchOrders = useCallback(async () => {
    if (!exchangeContract || !address) return;

    try {
      const orderIds = await exchangeContract.getUserOrders(address);
      
      const orderDetails = [];
      for (const orderId of orderIds.slice(-20)) { // 取最近20个订单
        const order = await exchangeContract.getOrder(orderId);
        if (order.tokenAddress.toLowerCase() === tokenAddress.toLowerCase()) {
          orderDetails.push({
            orderId: order.orderId,
            type: order.orderType === 0 ? '买入' : '卖出',
            typeRaw: order.orderType,
            price: order.price,
            amount: order.amount,
            filledAmount: order.filledAmount,
            remaining: order.amount - order.filledAmount,
            status: order.status,
            timestamp: order.timestamp
          });
        }
      }

      // 按时间降序排列
      orderDetails.sort((a, b) => b.timestamp - a.timestamp);
      setOrders(orderDetails);
    } catch (err) {
      console.error('Error fetching orders:', err);
    } finally {
      setLoading(false);
    }
  }, [exchangeContract, address, tokenAddress]);

  useEffect(() => {
    fetchOrders();
    const interval = setInterval(fetchOrders, 5000);
    return () => clearInterval(interval);
  }, [fetchOrders]);

  // 格式化状态显示
  const getStatusBadge = (status) => {
    const statusMap = {
      0: { label: '进行中', class: 'badge-pending' },
      1: { label: '已完成', class: 'badge-filled' },
      2: { label: '已取消', class: 'badge-cancelled' }
    };
    const { label, class: className } = statusMap[status] || statusMap[0];
    return <span className={`badge ${className}`}>{label}</span>;
  };

  // 格式化价格
  const formatPrice = (price) => {
    return parseFloat(ethers.formatEther(price)).toFixed(6);
  };

  // 格式化时间
  const formatTime = (timestamp) => {
    const date = new Date(timestamp * 1000);
    return date.toLocaleString('zh-CN');
  };

  // 过滤订单
  const filteredOrders = orders.filter(order => {
    if (filter === 'all') return true;
    if (filter === 'pending') return order.status === 0;
    if (filter === 'filled') return order.status === 1;
    if (filter === 'cancelled') return order.status === 2;
    return true;
  });

  // 取消订单
  const handleCancel = async (orderId) => {
    if (!window.confirm('确定要取消这个订单吗？')) return;
    
    try {
      const tx = await exchangeContract.cancelOrder(orderId);
      await tx.wait();
      alert('订单已取消');
      fetchOrders();
    } catch (err) {
      console.error('Cancel error:', err);
      alert(err.reason || '取消订单失败');
    }
  };

  if (!isConnected) {
    return (
      <div className="card">
        <h2 className="card-title">📋 我的订单</h2>
        <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
          请先连接钱包
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <h2 className="card-title" style={{ marginBottom: 0 }}>📋 我的订单</h2>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {['all', 'pending', 'filled', 'cancelled'].map(f => (
            <button
              key={f}
              className={`btn ${filter === f ? 'btn-primary' : 'btn-outline'}`}
              style={{ padding: '0.5rem 0.75rem', fontSize: '0.875rem' }}
              onClick={() => setFilter(f)}
            >
              {f === 'all' ? '全部' : f === 'pending' ? '进行中' : f === 'filled' ? '已完成' : '已取消'}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="loading">
          <div className="spinner"></div>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
          暂无订单记录
        </div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>类型</th>
              <th>价格</th>
              <th>数量</th>
              <th>已成交</th>
              <th>状态</th>
              <th>时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.map(order => (
              <tr key={order.orderId}>
                <td>
                  <span style={{ 
                    color: order.typeRaw === 0 ? '#10b981' : '#ef4444',
                    fontWeight: '600'
                  }}>
                    {order.type}
                  </span>
                </td>
                <td>{formatPrice(order.price)} ETH</td>
                <td>{order.amount}</td>
                <td>{order.filledAmount} / {order.amount}</td>
                <td>{getStatusBadge(order.status)}</td>
                <td style={{ fontSize: '0.875rem' }}>{formatTime(order.timestamp)}</td>
                <td>
                  {order.status === 0 && (
                    <button
                      className="btn btn-danger"
                      style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                      onClick={() => handleCancel(order.orderId)}
                    >
                      取消
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

export default MyOrders;
