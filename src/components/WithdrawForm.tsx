import { useState, useEffect } from 'react';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import TokenSelector from './TokenSelector';
import { TOKENS } from '../utils/tokens';
import privacyCashService from '../services/privacyCashService';
import { StatusMessage } from '../types';
import { EncryptionService } from '../privacy/utils/encryption';

const WithdrawForm = () => {
  const { publicKey, signMessage, signTransaction, sendTransaction } = useWallet();
  const wal = useWallet()
  const { connection } = useConnection();
  const [token, setToken] = useState<string>('SOL');
  const [amount, setAmount] = useState<string>('');
  const [recipient, setRecipient] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const [progressMessage, setProgressMessage] = useState<string>('');
  const [init, setInit] = useState(false);
  const [privateBalance, setPrivateBalance] = useState<number>(0);
  const [balanceLoading, setBalanceLoading] = useState(false);

  useEffect(() => {
    const initEncryption = async () => {
      if (!publicKey || !wal || !signMessage) return;

      if (!init) {
        if (EncryptionService.getInstance().utxoPrivateKeyV1 == null) {
          console.log("Initializing encryption for Pool");
          await privacyCashService.loadEncryption(wal, connection, signMessage);
          setInit(true);
        }
      }
    };

    initEncryption();
  }, [publicKey, wal, connection, signMessage, init]);

  const fetchPrivateBalance = async () => {
    if (!publicKey || !wal || !signMessage) return;

    setBalanceLoading(true);
    try {
      if (token === 'SOL') {
        const balanceLamports = await privacyCashService.getPrivateBalance(wal, connection, signMessage);
        setPrivateBalance(balanceLamports / 1e9); // Convert lamports to SOL
      } else {
        const tokenInfo = TOKENS[token];
        const mintPublicKey = new PublicKey(tokenInfo.mint!);
        const balanceBaseUnits = await privacyCashService.getPrivateBalanceSPL(mintPublicKey, wal, connection);
        setPrivateBalance(balanceBaseUnits / Math.pow(10, tokenInfo.decimals));
      }
    } catch (error) {
      console.error('Error fetching private balance:', error);
      setPrivateBalance(0);
    } finally {
      setBalanceLoading(false);
    }
  };

  // Fetch balance when token changes or component mounts
  useEffect(() => {
    if (publicKey && wal && signMessage && init) {
      fetchPrivateBalance();
    }
  }, [token, publicKey, wal, signMessage, init]);

  if (!publicKey) {
    return (
      <div style={{ textAlign: 'center', padding: '3rem 2rem' }}>
        <img src="/logo.svg" alt="PrivacyDex" style={{ width: '64px', height: '64px', margin: '0 auto 1rem', opacity: 0.3 }} />
        <p style={{ color: '#888888', fontSize: '1rem', marginBottom: '0.5rem' }}>
          Please connect your wallet to withdraw from the pool
        </p>
      </div>
    );
  }

  const handleMaxClick = async () => {
    if (!publicKey || !wal) {
      setStatus({ type: 'error', message: 'Please connect your wallet first' });
      return;
    }

    try {
      if (token === 'SOL') {
        const balanceLamports = await privacyCashService.getPrivateBalance(wal, connection, signMessage);
        const balanceInSol = balanceLamports / 1e9;
        setAmount(balanceInSol.toFixed(9));
      } else {
        const tokenInfo = TOKENS[token];
        const mintPublicKey = new PublicKey(tokenInfo.mint!);
        const balanceBaseUnits = await privacyCashService.getPrivateBalanceSPL(mintPublicKey, wal, connection);
        const tokenBalance = balanceBaseUnits / Math.pow(10, tokenInfo.decimals);
        setAmount(tokenBalance.toFixed(tokenInfo.decimals === 6 ? 6 : 9));
      }
    } catch (error) {
      console.error('Error fetching private balance:', error);
      setStatus({ type: 'error', message: 'Failed to fetch private balance' });
    }
  };

  const handleWithdraw = async () => {
    if (!publicKey || !wal || !signMessage || !signTransaction || !sendTransaction) {
      setStatus({ type: 'error', message: 'Please connect your wallet first' });
      return;
    }

    if (!amount || parseFloat(amount) <= 0) {
      setStatus({ type: 'error', message: 'Please enter a valid amount' });
      return;
    }

    if (!recipient) {
      setStatus({ type: 'error', message: 'Please enter a recipient address' });
      return;
    }

    // Validate recipient address
    try {
      new PublicKey(recipient);
    } catch {
      setStatus({ type: 'error', message: 'Invalid recipient address' });
      return;
    }

    setLoading(true);
    setStatus(null);
    setProgressMessage('Processing withdrawal...');

    try {
      const recipientPublicKey = new PublicKey(recipient);
      let signature: string;

      if (token === 'SOL') {
        if (parseFloat(amount) <= 0.01) {
          setStatus({ type: 'error', message: 'Minimum withdraw amount $10' });
          return;
        }
        signature = await privacyCashService.sendPrivately({
          amount: parseFloat(amount),
          recipientPublicKey,
          publicKey,
          signTransaction,
          sendTransaction: sendTransaction as any,
          connection,
          onProgress: (message: string) => {
            setProgressMessage(message);
          }
        });
      } else {
        const tokenInfo = TOKENS[token];
        if (tokenInfo.symbol.includes("USDC") && parseFloat(amount) <= 10) {
          setStatus({ type: 'error', message: 'Minimum withdraw amount $10' });
          return;
        }
        const tokenAmount = parseFloat(amount) * Math.pow(10, tokenInfo.decimals);
        const mintPublicKey = new PublicKey(tokenInfo.mint!);
        signature = await privacyCashService.sendPrivatelySPL({
          amount: tokenAmount,
          mint: mintPublicKey,
          recipientPublicKey,
          publicKey,
          signTransaction,
          sendTransaction: sendTransaction as any,
          connection,
          onProgress: (message: string) => {
            setProgressMessage(message);
          }
        });
      }

      setStatus({
        type: 'success',
        message: `Successfully withdrew ${amount} ${token} from privacy pool!`,
      });
      setAmount('');
      setRecipient('');
      setProgressMessage('');

      // Refresh balance
      fetchPrivateBalance();

    } catch (error: any) {
      console.error('Withdrawal error:', error);
      setStatus({
        type: 'error',
        message: error.message || 'Failed to withdraw. Please try again.',
      });
    } finally {
      setLoading(false);
      setProgressMessage('');
    }
  };

  return (
    <div className="withdraw-form">
      <div className="form-group">
        <label>Token</label>
        <TokenSelector
          value={token}
          onChange={setToken}
          disabled={loading}
        />
        
        {/* Private Balance Display */}
        <div style={{ 
          marginTop: '0.5rem', 
          padding: '0.75rem', 
          background: '#1a1a1a', 
          border: '1px solid #333', 
          borderRadius: '8px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <span style={{ color: '#888', fontSize: '0.9rem' }}>Private Balance:</span>
          <span style={{ 
            color: balanceLoading ? '#888' : '#00FFA3', 
            fontWeight: '600',
            fontSize: '1rem'
          }}>
            {balanceLoading ? 'Loading...' : `${privateBalance.toFixed(token === 'SOL' ? 4 : TOKENS[token]?.decimals || 6)} ${token}`}
          </span>
        </div>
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

      <div className="form-group">
        <label>Recipient Address</label>
        <input
          type="text"
          placeholder="Enter Solana address"
          value={recipient}
          onChange={(e) => setRecipient(e.target.value)}
          disabled={loading}
        />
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
        onClick={handleWithdraw}
        disabled={loading || !publicKey || !amount || !recipient}
      >
        {loading ? progressMessage || 'Processing...' : 'Withdraw from Pool'}
      </button>

      <div className="info-note">
        <p>💡 Withdrawing tokens from the privacy pool unshields them to the recipient address.</p>
      </div>
    </div>
  );
};

export default WithdrawForm;
