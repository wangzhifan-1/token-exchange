import React, { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';
import { useWallet } from '../context/WalletContext';

const TradeForm = ({ exchangeContract, tokenAddress, tokenSymbol }) => {
  const { signer, address, isConnected } = useWallet();
  const [orderType, setOrderType] = useState('buy');
  const [price, setPrice] = useState('');
  const [amount, setAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [tokenBalance, setTokenBalance] = useState('0');

  // 获取代币余额
  useEffect(() => {
    const fetchBalance = async () => {
      if (!signer || !tokenAddress || !address) return;
      
      try {
        const tokenContract = new ethers.Contract(
          tokenAddress,
          ['function balanceOf(address) view returns (uint256)'],
          signer
        );
        const balance = await tokenContract.balanceOf(address);
        setTokenBalance(ethers.formatEther(balance));
      } catch (err) {
        console.error('Error fetching token balance:', err);
      }
    };

    fetchBalance();
    const interval = setInterval(fetchBalance, 10000);
    return () => clearInterval(interval);
  }, [signer, tokenAddress, address]);

  // 计算总价
  const totalValue = price && amount ? (parseFloat(price) * parseFloat(amount)).toFixed(6) : '0';
  
  // 计算费用 (0.3%)
  const fee = (totalValue * 0.003).toFixed(6);
  
  // 计算总支付
  const totalPayment = orderType === 'buy' 
    ? (parseFloat(totalValue) + parseFloat(fee)).toFixed(6)
    : totalValue;

  // 提交订单
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isConnected || !exchangeContract) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const priceInWei = ethers.parseEther(price);
      const amountNum = parseFloat(amount);

      if (orderType === 'buy') {
        // 创建买单
        const totalValueWei = priceInWei * BigInt(Math.ceil(amountNum));
        const feeWei = (totalValueWei * BigInt(30)) / BigInt(10000);
        const totalPaymentWei = totalValueWei + feeWei;

        const tx = await exchangeContract.createBuyOrder(tokenAddress, priceInWei, Math.ceil(amountNum), {
          value: totalPaymentWei
        });
        await tx.wait();
        alert('买单创建成功！');
      } else {
        // 创建卖单
        // 先授权
        const tokenContract = new ethers.Contract(
          tokenAddress,
          [
            'function approve(address spender, uint256 amount) returns (bool)',
            'function allowance(address owner, address spender) view returns (uint256)'
          ],
          signer
        );

        const amountInWei = ethers.parseEther(amount);
        const allowance = await tokenContract.allowance(address, exchangeContract.target);
        
        if (allowance < amountInWei) {
          const approveTx = await tokenContract.approve(exchangeContract.target, amountInWei);
          await approveTx.wait();
        }

        const tx = await exchangeContract.createSellOrder(tokenAddress, priceInWei, Math.ceil(amountNum));
        await tx.wait();
        alert('卖单创建成功！');
      }

      // 清空表单
      setPrice('');
      setAmount('');
    } catch (err) {
      console.error('Order error:', err);
      setError(err.reason || err.message || '创建订单失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="card">
      <h2 className="card-title">📝 挂单</h2>
      
      {!isConnected ? (
        <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
          请先连接钱包
        </div>
      ) : (
        <form className="trade-form" onSubmit={handleSubmit}>
          <div className="order-type-tabs">
            <button
              type="button"
              className={`tab buy ${orderType === 'buy' ? 'active' : ''}`}
              onClick={() => setOrderType('buy')}
            >
              买入
            </button>
            <button
              type="button"
              className={`tab sell ${orderType === 'sell' ? 'active' : ''}`}
              onClick={() => setOrderType('sell')}
            >
              卖出
            </button>
          </div>

          <div className="form-group">
            <label className="form-label">
              价格 (ETH/{tokenSymbol || '代币'})
            </label>
            <input
              type="number"
              className="form-input"
              placeholder="0.00"
              step="0.000001"
              min="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">
              数量 ({tokenSymbol || '代币'})
              <span style={{ float: 'right', color: '#6366f1' }}>
                可用: {parseFloat(tokenBalance).toFixed(4)}
              </span>
            </label>
            <input
              type="number"
              className="form-input"
              placeholder="0"
              step="1"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>

          <div style={{ 
            background: '#0f172a', 
            padding: '1rem', 
            borderRadius: '8px',
            marginBottom: '1rem'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
              <span style={{ color: '#94a3b8' }}>订单总值</span>
              <span>{totalValue} ETH</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
              <span style={{ color: '#94a3b8' }}>手续费 (0.3%)</span>
              <span>{fee} ETH</span>
            </div>
            <div style={{ 
              display: 'flex', 
              justifyContent: 'space-between',
              borderTop: '1px solid #334155',
              paddingTop: '0.5rem',
              fontWeight: '600'
            }}>
              <span>总计 {orderType === 'buy' ? '支付' : '获得'}</span>
              <span style={{ color: orderType === 'buy' ? '#ef4444' : '#10b981' }}>
                {totalPayment} ETH
              </span>
            </div>
          </div>

          {error && (
            <div style={{ 
              background: 'rgba(239, 68, 68, 0.1)', 
              color: '#ef4444',
              padding: '0.75rem',
              borderRadius: '8px',
              marginBottom: '1rem'
            }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            className={`btn ${orderType === 'buy' ? 'btn-success' : 'btn-danger'}`}
            disabled={isSubmitting || !price || !amount}
            style={{ width: '100%' }}
          >
            {isSubmitting ? '处理中...' : (orderType === 'buy' ? '买入' : '卖出')}
          </button>
        </form>
      )}
    </div>
  );
};

export default TradeForm;
