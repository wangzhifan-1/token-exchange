import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';

const WalletContext = createContext();

export const useWallet = () => {
  const context = useContext(WalletContext);
  if (!context) {
    throw new Error('useWallet must be used within a WalletProvider');
  }
  return context;
};

// 支持的网络配置
const NETWORKS = {
  sepolia: {
    chainId: '0xaa36a7',
    chainIdDecimal: 11155111,
    name: 'Sepolia Test Network',
    rpcUrl: 'https://sepolia.infura.io/v3/',
    symbol: 'ETH',
    explorer: 'https://sepolia.etherscan.io'
  },
  localhost: {
    chainId: '0x7a69',
    chainIdDecimal: 31337,
    name: 'Localhost',
    rpcUrl: 'http://127.0.0.1:8545',
    symbol: 'ETH',
    explorer: ''
  }
};

export const WalletProvider = ({ children }) => {
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [address, setAddress] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [balance, setBalance] = useState(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState(null);

  // 格式化地址显示
  const formatAddress = (addr) => {
    if (!addr) return '';
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
  };

  // 格式化余额显示
  const formatBalance = (bal) => {
    if (!bal) return '0';
    return parseFloat(ethers.formatEther(bal)).toFixed(4);
  };

  // 更新余额
  const updateBalance = useCallback(async (provider, address) => {
    if (provider && address) {
      try {
        const balance = await provider.getBalance(address);
        setBalance(balance);
      } catch (err) {
        console.error('Error fetching balance:', err);
      }
    }
  }, []);

  // 连接钱包
  const connect = useCallback(async (targetNetwork = 'sepolia') => {
    setIsConnecting(true);
    setError(null);

    try {
      // 检查MetaMask是否存在
      if (!window.ethereum) {
        throw new Error('请安装 MetaMask 钱包');
      }

      // 请求账户连接
      const accounts = await window.ethereum.request({
        method: 'eth_requestAccounts'
      });

      if (!accounts || accounts.length === 0) {
        throw new Error('未找到已连接的账户');
      }

      // 创建 provider 和 signer
      const newProvider = new ethers.BrowserProvider(window.ethereum);
      const newSigner = await newProvider.getSigner();
      const newAddress = accounts[0];

      // 获取链ID
      const network = await newProvider.getNetwork();
      const newChainId = Number(network.chainId);

      setProvider(newProvider);
      setSigner(newSigner);
      setAddress(newAddress);
      setChainId(newChainId);

      // 更新余额
      await updateBalance(newProvider, newAddress);

      // 监听账户变化
      window.ethereum.on('accountsChanged', (accounts) => {
        if (accounts.length === 0) {
          disconnect();
        } else {
          setAddress(accounts[0]);
          updateBalance(newProvider, accounts[0]);
        }
      });

      // 监听链变化
      window.ethereum.on('chainChanged', (chainId) => {
        window.location.reload();
      });

      console.log('Wallet connected:', newAddress);
    } catch (err) {
      console.error('Connection error:', err);
      setError(err.message || '连接钱包失败');
    } finally {
      setIsConnecting(false);
    }
  }, [updateBalance]);

  // 断开连接
  const disconnect = useCallback(() => {
    setProvider(null);
    setSigner(null);
    setAddress(null);
    setChainId(null);
    setBalance(null);
    setError(null);
    console.log('Wallet disconnected');
  }, []);

  // 切换网络
  const switchNetwork = useCallback(async (targetNetwork) => {
    if (!window.ethereum) return;

    const network = NETWORKS[targetNetwork];
    if (!network) return;

    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: network.chainId }]
      });
    } catch (switchError) {
      // 如果网络不存在，尝试添加
      if (switchError.code === 4902) {
        try {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: network.chainId,
                chainName: network.name,
                nativeCurrency: {
                  name: network.symbol,
                  symbol: network.symbol,
                  decimals: 18
                },
                rpcUrls: [network.rpcUrl],
                blockExplorerUrls: [network.explorer]
              }
            ]
          });
        } catch (addError) {
          console.error('Error adding network:', addError);
        }
      }
    }
  }, []);

  const value = {
    provider,
    signer,
    address,
    chainId,
    balance,
    isConnecting,
    error,
    connect,
    disconnect,
    switchNetwork,
    formatAddress,
    formatBalance,
    isConnected: !!address
  };

  return (
    <WalletContext.Provider value={value}>
      {children}
    </WalletContext.Provider>
  );
};

export default WalletContext;
