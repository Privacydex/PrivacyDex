import { useState, useMemo, useCallback } from 'react';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletAdapterNetwork } from '@solana/wallet-adapter-base';
import { 
  PhantomWalletAdapter,
  SolflareWalletAdapter,
  TorusWalletAdapter,
} from '@solana/wallet-adapter-wallets';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import WalletConnectButton from './components/WalletConnectButton';
import SendPrivatelyForm from './components/SendPrivatelyForm';
import SwapPrivatelyForm from './components/SwapPrivatelyForm';
import BalanceDisplay from './components/BalanceDisplay';
import DepositForm from './components/DepositForm';
import WithdrawForm from './components/WithdrawForm';
import MultiSendForm from './components/MultiSendForm';
import '@solana/wallet-adapter-react-ui/styles.css';
import './App.css';

type TabType = 'deposit' | 'withdraw';

function AppContent(): JSX.Element {
  const [activeTab, setActiveTab] = useState<TabType>('deposit');
  const [activeSection, setActiveSection] = useState<string>('pool');

  return (
    <div className="App">
      <header className="App-header">
        <div className="header-content">
          <div className="logo-section">
            <img src="/logo.svg" alt="PrivacyDex" className="logo-image" />
            <h1 className="logo">PrivacyDex Protocol</h1>
          </div>
          <div className="header-spacer"></div>
          <WalletConnectButton />
        </div>
      </header>

      <main className="App-main">
        <div className="main-layout">
          <nav className="top-nav">
            <div className="top-nav-section">
              <div className="top-nav-links">
                <button 
                  className={`sidebar-link ${activeSection === 'pool' ? 'active' : ''}`}
                  onClick={() => setActiveSection('pool')}
                >
                  <span className="sidebar-icon">💧</span>
                  <span>Pool</span>
                </button>
                <button 
                  className={`sidebar-link ${activeSection === 'account' ? 'active' : ''}`}
                  onClick={() => setActiveSection('account')}
                >
                  <span className="sidebar-icon">👤</span>
                  <span>Account</span>
                </button>
                <button 
                  className={`sidebar-link ${activeSection === 'send' ? 'active' : ''}`}
                  onClick={() => setActiveSection('send')}
                >
                  <span className="sidebar-icon">📤</span>
                  <span>Send</span>
                </button>
                <button 
                  className={`sidebar-link ${activeSection === 'multisend' ? 'active' : ''}`}
                  onClick={() => setActiveSection('multisend')}
                >
                  <span className="sidebar-icon">📬</span>
                  <span>Multi Send</span>
                </button>
                <button 
                  className={`sidebar-link ${activeSection === 'trade' ? 'active' : ''}`}
                  onClick={() => setActiveSection('trade')}
                >
                  <span className="sidebar-icon">💱</span>
                  <span>Trade</span>
                </button>
              </div>
            </div>
          </nav>

          <div className="content-wrapper">
            <div className="main-content">
              {activeSection === 'account' && (
                <div className="container">
                  <div className="section-header">
                    <h2 className="section-title">Account</h2>
                    <p className="section-subtitle">View your private balances</p>
                  </div>
                  <BalanceDisplay />
                </div>
              )}

              {activeSection === 'pool' && (
                <div className="container">
                  <div className="section-header">
                    <h2 className="section-title">Pool</h2>
                    <p className="section-subtitle">Deposit and withdraw from privacy pool</p>
                  </div>
                  <div className="tabs">
                    <button
                      className={`tab ${activeTab === 'deposit' ? 'active' : ''}`}
                      onClick={() => setActiveTab('deposit')}
                    >
                      Deposit
                    </button>
                    <button
                      className={`tab ${activeTab === 'withdraw' ? 'active' : ''}`}
                      onClick={() => setActiveTab('withdraw')}
                    >
                      Withdraw
                    </button>
                  </div>
                  <div className="content-panel">
                    {activeTab === 'deposit' && <DepositForm />}
                    {activeTab === 'withdraw' && <WithdrawForm />}
                  </div>
                </div>
              )}

              {activeSection === 'send' && (
                <div className="container">
                  <div className="section-header">
                    <h2 className="section-title">Send</h2>
                    <p className="section-subtitle">Send tokens privately to one recipient</p>
                  </div>
                  <div className="content-panel">
                    <SendPrivatelyForm />
                  </div>
                </div>
              )}

              {activeSection === 'multisend' && (
                <div className="container">
                  <div className="section-header">
                    <h2 className="section-title">Multi Send</h2>
                    <p className="section-subtitle">Send tokens privately to multiple recipients (max 5)</p>
                  </div>
                  <div className="content-panel">
                    <MultiSendForm />
                  </div>
                </div>
              )}

              {activeSection === 'trade' && (
                <div className="container">
                  <div className="section-header">
                    <h2 className="section-title">Trade</h2>
                    <p className="section-subtitle">Swap tokens privately</p>
                  </div>
                  <div className="content-panel">
                    <SwapPrivatelyForm />
                  </div>
                </div>
              )}
            </div>

          <aside className="right-sidebar">
              {/* <div className="sidebar-section">
                <h3 className="sidebar-title">Resources</h3>
                <nav className="sidebar-nav">
                  <a href="#" className="sidebar-link resource-link">
                    <span className="sidebar-icon">📚</span>
                    <span>Docs</span>
                  </a>
                  <a href="#" className="sidebar-link resource-link">
                    <span className="sidebar-icon">ℹ️</span>
                    <span>About</span>
                  </a>
                  <a href="#" className="sidebar-link resource-link">
                    <span className="sidebar-icon">⭐</span>
                    <span>GitHub</span>
                  </a>
                </nav>
              </div> */}
              
              <div className="sidebar-section stats-section">
                <h3 className="sidebar-title">Network Stats</h3>
                <div className="stat-card">
                  <div className="stat-label">Active Users</div>
                  <div className="stat-value">1500</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Transactions</div>
                  <div className="stat-value">10000</div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}

function App(): JSX.Element {
  // The network can be set to 'devnet', 'testnet', or 'mainnet-beta'.
  // Default to mainnet, but allow override via environment variable
  const network = useMemo(() => {
    const envNetwork = import.meta.env.VITE_SOLANA_NETWORK;
    if (envNetwork === 'devnet') return WalletAdapterNetwork.Devnet;
    if (envNetwork === 'testnet') return WalletAdapterNetwork.Testnet;
    return WalletAdapterNetwork.Mainnet;
  }, []);

  // RPC endpoint - use custom RPC if provided, otherwise use QuickNode endpoint
  const endpoint = useMemo(() => {
    const customRpc = import.meta.env.VITE_SOLANA_RPC_URL;
    if (customRpc) {
      return customRpc;
    }
    // Use QuickNode RPC as default instead of public cluster API
    return 'https://muddy-alien-pallet.solana-mainnet.quiknode.pro/6e4c99dae6f87a9cdbc9f02323eb447cf5dc5a6a/';
  }, [network]);

  // Connection configuration
  const config = useMemo(() => ({
    commitment: 'confirmed' as const,
    // Add additional connection options if needed
    confirmTransactionInitialTimeout: 60000,
  }), []);

  // Initialize wallet adapters
  const wallets = useMemo(
    () => [
      new PhantomWalletAdapter(),
      new SolflareWalletAdapter(),
      new TorusWalletAdapter(),
      // LedgerWalletAdapter can be added if needed (requires additional setup)
    ],
    []
  );

  // Error handler for wallet operations
  const onError = useCallback((error: Error) => {
    console.error('Wallet error:', error);
    // You can add toast notifications or error handling UI here
  }, []);

  return (
    <ConnectionProvider endpoint={endpoint} config={config}>
      <WalletProvider 
        wallets={wallets} 
        autoConnect={true}
        onError={onError}
      >
        <WalletModalProvider>
          <AppContent />
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}

export default App;
