import React, { useState } from 'react';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import TokenSelector from './TokenSelector';
import { TOKENS } from '../utils/tokens';
import privacyCashService from '../services/privacyCashService';
import { StatusMessage } from '../types';

function SendPrivatelyForm(): JSX.Element {
  const wallet = useWallet();
  const { publicKey, signTransaction, sendTransaction, signMessage } = wallet;
  const { connection } = useConnection();
  const [token, setToken] = useState('SOL');
  const [amount, setAmount] = useState('');
  const [recipient, setRecipient] = useState('');
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const [loading, setLoading] = useState(false);
  const [progressMessage, setProgressMessage] = useState<string>('');
  const [privateBalance, setPrivateBalance] = useState<number>(0);
  const [balanceLoading, setBalanceLoading] = useState(false);

  const fetchPrivateBalance = async () => {
    if (!publicKey || !wallet || !signMessage) return;

    setBalanceLoading(true);
    try {
      if (token === 'SOL') {
        const balance = await privacyCashService.getPrivateBalance(wallet, connection, signMessage);
        setPrivateBalance(balance / 1e9); // Convert lamports to SOL
      } else {
        const tokenInfo = TOKENS[token];
        const mintPublicKey = new PublicKey(tokenInfo.mint!);
        const balance = await privacyCashService.getPrivateBalanceSPL(mintPublicKey, wallet, connection);
        setPrivateBalance(balance / Math.pow(10, tokenInfo.decimals));
      }
    } catch (error) {
      console.error('Error fetching private balance:', error);
      setPrivateBalance(0);
    } finally {
      setBalanceLoading(false);
    }
  };

  // Fetch balance when token changes or component mounts
  React.useEffect(() => {
    if (publicKey && wallet && signMessage) {
      fetchPrivateBalance();
    }
  }, [token, publicKey, wallet, signMessage]);

  const handleMax = async () => {
    if (!publicKey || !wallet) {
      setStatus({ type: 'error', message: 'Please connect your wallet first' });
      return;
    }

    try {
      if (token === 'SOL') {
        // Get private balance for SOL
        const balance = await privacyCashService.getPrivateBalance(wallet, connection, signMessage);
        const balanceInSol = balance / 1e9;
        setAmount(balanceInSol.toFixed(9));
      } else {
        // For SPL tokens, get private balance
        const tokenInfo = TOKENS[token];
        const mintPublicKey = new PublicKey(tokenInfo.mint!);
        const balance = await privacyCashService.getPrivateBalanceSPL(mintPublicKey, wallet, connection);
        const tokenBalance = balance / Math.pow(10, tokenInfo.decimals);
        setAmount(tokenBalance.toFixed(tokenInfo.decimals === 6 ? 6 : 9));
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      setStatus({ type: 'error', message: `Error fetching balance: ${errorMessage}` });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!publicKey) {
      setStatus({ type: 'error', message: 'Please connect your wallet first' });
      return;
    }
    
    if (!signTransaction || !sendTransaction) {
      setStatus({ type: 'error', message: 'Wallet does not support transactions' });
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

    // Validate Solana address
    let recipientPublicKey: PublicKey;
    try {
      recipientPublicKey = new PublicKey(recipient);
    } catch (error) {
      setStatus({ type: 'error', message: 'Invalid Solana address' });
      return;
    }

    setLoading(true);
    setStatus(null);
    setProgressMessage('Processing...');

    try {
      const tokenInfo = TOKENS[token];
      let signature: string;

      if (token === 'SOL') {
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
        // Send SPL token privately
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
        message: `Successfully sent ${amount} ${token}! Transaction: ${signature.slice(0, 8)}...`,
      });

      // Reset form
      setAmount('');
      setRecipient('');
      setProgressMessage('');
      
      // Refresh balance
      fetchPrivateBalance();
    } catch (error) {
      console.error('Send error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to send transaction';
      setStatus({
        type: 'error',
        message: errorMessage,
      });
    } finally {
      setLoading(false);
      setProgressMessage('');
    }
  };

  if (!publicKey) {
    return (
      <div className="content-panel">
        <p style={{ textAlign: 'center', color: '#888888' }}>
          Please connect your wallet to send privately
        </p>
      </div>
    );
  }

  return (
    <div>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Token</label>
          <TokenSelector value={token} onChange={setToken} disabled={loading} />
          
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
          <label>Amount ({token})</label>
          <div className="input-with-button">
            <input
              type="number"
              step="any"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.0"
              disabled={loading}
            />
            <button
              type="button"
              className="max-button"
              onClick={handleMax}
              disabled={loading}
            >
              MAX
            </button>
          </div>
        </div>

        <div className="form-group">
          <label>Recipient Address</label>
          <input
            type="text"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder="Enter Solana address"
            disabled={loading}
          />
        </div>

        <button
          type="submit"
          className="submit-button"
          disabled={loading || !amount || !recipient}
        >
          {loading ? progressMessage || 'Sending...' : 'Send Privately'}
        </button>
      </form>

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

      <div className="info-note">
        <p>💡 Send tokens privately using zero-knowledge proofs. Your transaction details remain confidential.</p>
      </div>
    </div>
  );
}

export default SendPrivatelyForm;