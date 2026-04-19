import React from 'react';
import { useWallet } from '../context/WalletContext';

const Header = () => {
  const { address, balance, formatAddress, formatBalance, connect, disconnect, isConnecting, isConnected } = useWallet();

  return (
    <header className="header">
      <div className="logo">
        <span>📊</span>
        <span>Token Exchange</span>
      </div>

      <nav className="nav">
        <a href="/" className="nav-link">交易</a>
        <a href="/orders" className="nav-link">订单</a>
        <a href="/history" className="nav-link">历史</a>
      </nav>

      <div className="wallet-section">
        {isConnected ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div className="wallet-info">
              <span style={{ color: '#94a3b8', fontSize: '0.875rem' }}>
                余额: {formatBalance(balance)} ETH
              </span>
              <span className="wallet-address" style={{ 
                background: '#0f172a', 
                padding: '0.5rem 1rem', 
                borderRadius: '8px',
                border: '1px solid #334155'
              }}>
                {formatAddress(address)}
              </span>
            </div>
            <button 
              className="btn btn-outline" 
              onClick={disconnect}
              style={{ padding: '0.5rem 1rem' }}
            >
              断开
            </button>
          </div>
        ) : (
          <button 
            className="wallet-btn connected" 
            onClick={() => connect()}
            disabled={isConnecting}
          >
            {isConnecting ? (
              <>
                <span className="spinner" style={{ width: '20px', height: '20px' }}></span>
                <span>连接中...</span>
              </>
            ) : (
              <>
                <span>👛</span>
                <span>连接钱包</span>
              </>
            )}
          </button>
        )}
      </div>
    </header>
  );
};

export default Header;
