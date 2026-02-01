import { useState, useEffect } from 'react';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import TokenSelector from './TokenSelector';
import { TOKENS } from '../utils/tokens';
import privacyCashService from '../services/privacyCashService';
import { StatusMessage } from '../types';
import { EncryptionService } from '../privacy/utils/encryption';

const DepositForm = () => {
  const { publicKey, wallet, signMessage, signTransaction, sendTransaction, select, wallets, connect } = useWallet();
  const { connection } = useConnection();
  const [token, setToken] = useState<string>('SOL');
  const [amount, setAmount] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const [progressMessage, setProgressMessage] = useState<string>('');
  const [init, setInit] = useState(false);

  useEffect(() => {
    const initEncryption = async () => {
      if (!publicKey || !wallet || !signMessage) return;
      
      if (!init) {
        if (EncryptionService.getInstance().utxoPrivateKeyV1 == null) {
          
          await privacyCashService.loadEncryption(wallet, connection, signMessage);
          setInit(true);
        }
      }
    };

    initEncryption();
  }, [publicKey, ]);

  const handleConnectWallet = async () => {
    try {
      // Find Phantom wallet
      const phantomWallet = wallets.find(w => w.adapter.name === 'Phantom');
      if (phantomWallet) {
        select(phantomWallet.adapter.name);
        await connect();
      } else {
        setStatus({ type: 'error', message: 'Phantom wallet not found. Please install it.' });
      }
    } catch (error) {
      console.error('Error connecting wallet:', error);
      setStatus({ type: 'error', message: 'Failed to connect wallet' });
    }
  };

  if (!publicKey) {
    return (
      <div style={{ textAlign: 'center', padding: '3rem 2rem' }}>
        <img src="/logo.svg" alt="PrivacyDex" style={{ width: '64px', height: '64px', margin: '0 auto 1rem', opacity: 0.3 }} />
        <p style={{ color: '#888888', fontSize: '1rem', marginBottom: '1.5rem' }}>
          Please connect your wallet to deposit to the pool
        </p>
        <button
          className="submit-button"
          onClick={handleConnectWallet}
          style={{ maxWidth: '300px', margin: '0 auto' }}
        >
          Connect Wallet
        </button>
      </div>
    );
  }

  const handleMaxClick = async () => {
    if (!publicKey) {
      setStatus({ type: 'error', message: 'Please connect your wallet first' });
      return;
    }

    try {
      if (token === 'SOL') {
        const balance = await privacyCashService.getBalance(publicKey, connection);
        const maxAmount = Math.max(0, balance - 0.01); // Leave some SOL for fees
        setAmount(maxAmount.toFixed(9));
      } else {
        const tokenInfo = TOKENS[token];
        const mintPublicKey = new PublicKey(tokenInfo.mint!);
        const balance = await privacyCashService.getSPLBalance(mintPublicKey, publicKey, connection);
        
        // Convert from base units to token units
        const tokenBalance = balance / Math.pow(10, tokenInfo.decimals);
        setAmount(tokenBalance.toString());
      }
    } catch (error) {
      console.error('Error fetching balance:', error);
      setStatus({ type: 'error', message: 'Failed to fetch balance' });
    }
  };

  const handleDeposit = async () => {
    if (!publicKey || !wallet || !signMessage || !signTransaction || !sendTransaction) {
      setStatus({ type: 'error', message: 'Please connect your wallet first' });
      return;
    }

    if (!amount || parseFloat(amount) <= 0) {
      setStatus({ type: 'error', message: 'Please enter a valid amount' });
      return;
    }

    setLoading(true);
    setStatus(null);
    setProgressMessage('Processing deposit...');

    try {
      let signature: string;

      if (token === 'SOL') {
        // Deposit SOL
        const lamports = Math.floor(parseFloat(amount) * 1e9);
        signature = await privacyCashService.shield({
          amount: lamports,
          publicKey,
          signTransaction,
          sendTransaction: sendTransaction as any,
          connection,
          signMessage: signMessage as any,
        }, (message: string) => {
          setProgressMessage(message);
        });
      } else {
        // Deposit SPL Token
        const tokenInfo = TOKENS[token];
        const tokenAmount = Math.floor(parseFloat(amount) * Math.pow(10, tokenInfo.decimals));
        const mintPublicKey = new PublicKey(tokenInfo.mint!);
        signature = await privacyCashService.shieldSPL({
          amount: tokenAmount,
          mint: mintPublicKey,
          publicKey,
          signTransaction,
          sendTransaction: sendTransaction as any,
          connection,
          signMessage: signMessage as any,
        }, (message: string) => {
          setProgressMessage(message);
        });
      }

      setStatus({
        type: 'success',
        message: `Successfully deposited ${amount} ${token} to privacy pool!`,
      });
      setAmount('');
      setProgressMessage('');
      
      // Optionally show transaction link
      
    } catch (error: any) {
      console.error('Deposit error:', error);
      setStatus({
        type: 'error',
        message: error.message || 'Failed to deposit. Please try again.',
      });
    } finally {
      setLoading(false);
      setProgressMessage('');
    }
  };

  return (
    <div className="deposit-form">
      <div className="form-group">
        <label>Token</label>
        <TokenSelector
          value={token}
          onChange={setToken}
          disabled={loading}
        />
      </div>

      <div className="form-group">
        <label>Amount</label>
        <div className="input-with-button">
          <input
            type="number"
            placeholder="0.0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={loading}
            step="any"
            min="0"
          />
          <button
            type="button"
            className="max-button"
            onClick={handleMaxClick}
            disabled={loading || !publicKey}
          >
            MAX
          </button>
        </div>
      </div>

      {status && (
        <div className={`status-message ${status.type}`}>
          {status.message}
        </div>
      )}

      {loading && progressMessage && (
        <div className="status-message info">
          {progressMessage}
        </div>
      )}

      <button
        className="submit-button"
        onClick={handleDeposit}
        disabled={loading || !publicKey || !amount}
      >
        {loading ?  'Processing...' : 'Deposit to Pool'}
      </button>

      <div className="info-note">
        <p>💡 Depositing tokens into the privacy pool shields them using zero-knowledge proofs.</p>
      </div>
    </div>
  );
};

export default DepositForm;
