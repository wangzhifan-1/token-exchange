import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import Header from '../components/Header';
import OrderBook from '../components/OrderBook';
import TradeForm from '../components/TradeForm';
import MyOrders from '../components/MyOrders';
import { useWallet } from '../context/WalletContext';

const Exchange = () => {
  const { provider, signer, isConnected, chainId } = useWallet();
  const [exchangeContract, setExchangeContract] = useState(null);
  const [tokenAddress, setTokenAddress] = useState('');
  const [tokenSymbol, setTokenSymbol] = useState('TEST');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showTakeOrderModal, setShowTakeOrderModal] = useState(false);

  // 合约地址配置
  const CONTRACTS = {
    // Sepolia 测试网
    11155111: {
      exchange: '0x0000000000000000000000000000000000000000', // TODO: 部署后填入
      token: '0x0000000000000000000000000000000000000000'     // TODO: 部署后填入
    },
    // 本地节点
    31337: {
      exchange: '0x5FbDB2315678afecb367f032d93F642f64180aa3', // Hardhat 默认部署地址
      token: '0x9fE46736679d2D9a65F0992E22756Ac06c3D4cB6'    // Hardhat 默认部署地址
    }
  };

  // 初始化合约
  useEffect(() => {
    const initContracts = async () => {
      if (!signer || !chainId) return;

      const config = CONTRACTS[chainId];
      if (!config) {
        console.log('Unsupported network. Please switch to Sepolia or localhost.');
        return;
      }

      try {
        // Exchange 合约 ABI
        const exchangeABI = [
          'function createBuyOrder(address tokenAddress, uint256 price, uint256 amount) payable',
          'function createSellOrder(address tokenAddress, uint256 price, uint256 amount)',
          'function takeOrder(uint256 orderId, uint256 amount) payable',
          'function cancelOrder(uint256 orderId)',
          'function getOrder(uint256 orderId) view returns (tuple(uint256 orderId, address maker, uint8 orderType, uint256 price, uint256 amount, uint256 filledAmount, uint8 status, uint256 timestamp, address tokenAddress))',
          'function getBuyPrices(address tokenAddress) view returns (uint256[])',
          'function getSellPrices(address tokenAddress) view returns (uint256[])',
          'function getBuyOrders(address tokenAddress, uint256 startIndex, uint256 endIndex) view returns (tuple(uint256 orderId, address maker, uint8 orderType, uint256 price, uint256 amount, uint256 filledAmount, uint8 status, uint256 timestamp, address tokenAddress)[])',
          'function getSellOrders(address tokenAddress, uint256 startIndex, uint256 endIndex) view returns (tuple(uint256 orderId, address maker, uint8 orderType, uint256 price, uint256 amount, uint256 filledAmount, uint8 status, uint256 timestamp, address tokenAddress)[])',
          'function getUserOrders(address user) view returns (uint256[])',
          'function getTradeHistory(address tokenAddress, uint256 startIndex, uint256 endIndex) view returns (tuple(uint256 orderId, address maker, uint8 orderType, uint256 price, uint256 amount, uint256 filledAmount, uint8 status, uint256 timestamp, address tokenAddress)[])',
          'function lockedEth(address user) view returns (uint256)',
          'function lockedTokens(address user, address tokenAddress) view returns (uint256)'
        ];

        const exchange = new ethers.Contract(config.exchange, exchangeABI, signer);
        setExchangeContract(exchange);
        setTokenAddress(config.token);
        console.log('Exchange contract initialized:', config.exchange);
      } catch (err) {
        console.error('Error initializing contracts:', err);
      }
    };

    initContracts();
  }, [signer, chainId]);

  // 吃单处理
  const handleTakeOrder = (order) => {
    setSelectedOrder(order);
    setShowTakeOrderModal(true);
  };

  // 确认吃单
  const confirmTakeOrder = async () => {
    if (!selectedOrder || !exchangeContract) return;

    try {
      const fillAmount = selectedOrder.amount;
      const totalValue = selectedOrder.price * BigInt(fillAmount);
      const fee = (totalValue * BigInt(30)) / BigInt(10000);
      const totalPayment = totalValue + fee;

      const tx = await exchangeContract.takeOrder(selectedOrder.orderId, fillAmount, {
        value: totalPayment
      });
      await tx.wait();
      
      alert('交易成功！');
      setShowTakeOrderModal(false);
      setSelectedOrder(null);
    } catch (err) {
      console.error('Take order error:', err);
      alert(err.reason || '交易失败');
    }
  };

  return (
    <div className="app">
      <Header />
      
      <main className="main-content">
        {/* 网络提示 */}
        {!chainId && (
          <div style={{ 
            background: 'rgba(245, 158, 11, 0.1)', 
            color: '#f59e0b',
            padding: '1rem',
            borderRadius: '8px',
            marginBottom: '1rem',
            textAlign: 'center'
          }}>
            ⚠️ 请连接钱包以使用完整功能
          </div>
        )}

        {/* 交易区域 */}
        <div className="exchange-grid">
          <TradeForm 
            exchangeContract={exchangeContract}
            tokenAddress={tokenAddress}
            tokenSymbol={tokenSymbol}
          />
          
          <div className="card" style={{ gridColumn: 'span 2' }}>
            <h2 className="card-title">📊 实时订单簿</h2>
            <OrderBook 
              exchangeContract={exchangeContract}
              tokenAddress={tokenAddress}
              onTakeOrder={handleTakeOrder}
            />
          </div>
        </div>

        {/* 我的订单 */}
        <MyOrders 
          exchangeContract={exchangeContract}
          tokenAddress={tokenAddress}
        />

        {/* 吃单确认弹窗 */}
        {showTakeOrderModal && selectedOrder && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}>
            <div className="card" style={{ maxWidth: '400px', width: '100%' }}>
              <h3 className="card-title">确认交易</h3>
              <div style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span style={{ color: '#94a3b8' }}>订单ID</span>
                  <span>#{selectedOrder.orderId.toString()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span style={{ color: '#94a3b8' }}>价格</span>
                  <span>{parseFloat(ethers.formatEther(selectedOrder.price)).toFixed(6)} ETH</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span style={{ color: '#94a3b8' }}>数量</span>
                  <span>{selectedOrder.amount}</span>
                </div>
                <div style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between',
                  borderTop: '1px solid #334155',
                  paddingTop: '0.5rem',
                  fontWeight: '600'
                }}>
                  <span>总价</span>
                  <span style={{ color: '#ef4444' }}>
                    {parseFloat(ethers.formatEther(selectedOrder.total)).toFixed(6)} ETH
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <button 
                  className="btn btn-outline" 
                  style={{ flex: 1 }}
                  onClick={() => {
                    setShowTakeOrderModal(false);
                    setSelectedOrder(null);
                  }}
                >
                  取消
                </button>
                <button 
                  className="btn btn-primary" 
                  style={{ flex: 1 }}
                  onClick={confirmTakeOrder}
                >
                  确认
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default Exchange;
