import { useState, useEffect } from 'react';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import DepositModal from './DepositModal';
import privacyCashService from '../services/privacyCashService';
import { Balance } from '../types';
import { EncryptionService } from '../privacy/utils/encryption';
import { TOKENS, TOKEN_LIST } from '../utils/tokens';

interface TokenBalance {
  regular: number;
  private: number;
  total: number;
}

function BalanceDisplay(): JSX.Element | null {
  const { publicKey, signMessage } = useWallet();
  const wallet = useWallet()
  const { connection } = useConnection();
  const [selectedToken, setSelectedToken] = useState('SOL');
  const [balances, setBalances] = useState<Record<string, TokenBalance>>({});
  const [loading, setLoading] = useState(false);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [init, setInit] = useState(false);

  const [lastWallet, setLastW] = useState(null)

  useEffect(() => {
    const fetchBalances = async () => {
      if (!publicKey || !wallet) {
        setBalances({});
        return;
      }
      if (publicKey.toBase58() === lastWallet) return;
      setLastW(publicKey.toBase58())

      setLoading(true);
      try {
   

        // Fetch SOL balance
        const [solBalance, solPrivateBalanceLamports] = await Promise.all([
          privacyCashService.getBalance(publicKey, connection),
          privacyCashService.getPrivateBalance(wallet, connection, signMessage),
        ]);

        const solPrivateBalance = solPrivateBalanceLamports / 1e9; // Convert lamports to SOL

        const newBalances: Record<string, TokenBalance> = {
          SOL: {
            regular: solBalance,
            private: solPrivateBalance,
            total: solBalance + solPrivateBalance,
          },
        };

        // Fetch SPL token balances
        for (const token of TOKEN_LIST) {
          if (token.mint) {
            try {
              const mintPublicKey = new PublicKey(token.mint);
              const [regularBalance, privateBalance] = await Promise.all([
                privacyCashService.getSPLBalance(mintPublicKey, publicKey, connection),
                privacyCashService.getPrivateBalanceSPL(mintPublicKey, wallet, connection),
              ]);
              
              // Convert from base units to token units
              const decimals = token.decimals;
              const regularBalanceInTokens = regularBalance / Math.pow(10, decimals);
              const privateBalanceInTokens = privateBalance / Math.pow(10, decimals);
              
              newBalances[token.symbol] = {
                regular: regularBalanceInTokens,
                private: privateBalanceInTokens,
                total: regularBalanceInTokens + privateBalanceInTokens,
              };
            } catch (error) {
              console.error(`Error fetching ${token.symbol} balance:`, error);
              newBalances[token.symbol] = {
                regular: 0,
                private: 0,
                total: 0,
              };
            }
          }
        }

        setBalances(newBalances);
      } catch (error) {
        console.error('Error fetching balances:', error);
        setBalances({});
      } finally {
        setLoading(false);
      }
    };


    fetchBalances();
  }, [publicKey]);

  const handleDepositModalClose = () => {
    setShowDepositModal(false);
    // Refresh balance after deposit
    if (publicKey) {
      setTimeout(() => {
        const fetchBalances = async () => {
          try {
            const [solBalance, solPrivateBalanceLamports] = await Promise.all([
              privacyCashService.getBalance(publicKey, connection),
              privacyCashService.getPrivateBalance(wallet, connection, signMessage),
            ]);

            const solPrivateBalance = solPrivateBalanceLamports / 1e9; // Convert lamports to SOL

            setBalances((prev) => ({
              ...prev,
              SOL: {
                regular: solBalance,
                private: solPrivateBalance,
                total: solBalance + solPrivateBalance,
              },
            }));
          } catch (error) {
            console.error('Error fetching balance:', error);
          }
        };
        fetchBalances();
      }, 2000);
    }
  };

  if (!publicKey) {
    return (
      <div className="balance-display">
        <div style={{ textAlign: 'center', padding: '3rem 2rem' }}>
          <img src="/logo.svg" alt="PrivacyDex" style={{ width: '64px', height: '64px', margin: '0 auto 1rem', opacity: 0.3 }} />
          <p style={{ color: '#888888', fontSize: '1rem', marginBottom: '0.5rem' }}>
            Please connect your wallet to see your account balances
          </p>
        </div>
      </div>
    );
  }

  const currentBalance = balances[selectedToken];
  const tokenInfo = TOKENS[selectedToken];

  return (
    <>
      <div className="balance-display">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h3>Private Balance</h3>
          <button className="top-up-button" onClick={() => setShowDepositModal(true)}>
            Top Up
          </button>
        </div>

        {/* Token Selector */}
        <div style={{ marginBottom: '1rem' }}>
          <div className="token-tabs">
            {TOKEN_LIST.map((token) => (
              <button
                key={token.symbol}
                className={`token-tab ${selectedToken === token.symbol ? 'active' : ''}`}
                onClick={() => setSelectedToken(token.symbol)}
              >
                <img src={token.logo} alt={token.symbol} className="token-logo" />
                <span className="token-symbol">{token.symbol}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Balance Display */}
        {loading ? (
          <div className="balance-amount">Decrypting...</div>
        ) : currentBalance ? (
          <div>
            <div className="balance-amount">
              <img src={tokenInfo.logo} alt={tokenInfo.symbol} className="token-logo-large" />
              <span className="balance-value">
                {currentBalance.private.toFixed(tokenInfo.decimals === 6 ? 6 : 4)}
              </span>
              <span className="balance-symbol">{tokenInfo.symbol}</span>
            </div>
            <div className="balance-details">
              <div className="balance-row">
                <span className="balance-label">Private:</span>
                <span className="balance-value-small">
                  {currentBalance.private.toFixed(tokenInfo.decimals === 6 ? 6 : 4)} {tokenInfo.symbol}
                </span>
              </div>
              <div className="balance-row">
                <span className="balance-label">Regular:</span>
                <span className="balance-value-small">
                  {currentBalance.regular.toFixed(tokenInfo.decimals === 6 ? 6 : 4)} {tokenInfo.symbol}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="balance-amount">
            <img src={tokenInfo.logo} alt={tokenInfo.symbol} className="token-logo-large" />
            <span className="balance-value">0.0000</span>
            <span className="balance-symbol">{tokenInfo.symbol}</span>
          </div>
        )}
      </div>

      <DepositModal isOpen={showDepositModal} onClose={handleDepositModalClose} selectedToken={selectedToken} />
    </>
  );
}

export default BalanceDisplay;