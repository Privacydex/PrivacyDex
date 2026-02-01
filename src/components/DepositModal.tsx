import { useState } from 'react';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import TokenSelector from './TokenSelector';
import { TOKENS } from '../utils/tokens';
import privacyCashService from '../services/privacyCashService';
import { StatusMessage } from '../types';
import './DepositModal.css';

interface DepositModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedToken?: string;
}

function DepositModal({ isOpen, onClose, selectedToken = 'SOL' }: DepositModalProps): JSX.Element | null {
  const { publicKey, signTransaction, sendTransaction, signMessage } = useWallet();
  const { connection } = useConnection();
  const [token, setToken] = useState(selectedToken);
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const [progressMessage, setProgressMessage] = useState<string>('');

  if (!isOpen) return null;

  const handleMax = async () => {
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
        // For SPL tokens, fetch token account balance
        const tokenInfo = TOKENS[token];
        const mintPublicKey = new PublicKey(tokenInfo.mint!);
        const balance = await privacyCashService.getSPLBalance(mintPublicKey, publicKey, connection);
        
        // Convert from base units to token units
        const balanceInTokens = balance / Math.pow(10, tokenInfo.decimals);
        setAmount(balanceInTokens.toFixed(tokenInfo.decimals));
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      setStatus({ type: 'error', message: `Error fetching balance: ${errorMessage}` });
    }
  };

  const handleDeposit = async (e: React.FormEvent) => {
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

    setLoading(true);
    setStatus(null);
    setProgressMessage('Depositing to privacy pool...');

    try {
      const tokenInfo = TOKENS[token];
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
        // Deposit SPL token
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
        message: `Successfully deposited ${amount} ${token}! Transaction: ${signature.slice(0, 8)}...`,
      });

      // Reset form
      setAmount('');
      setProgressMessage('');
      
      // Close modal after 2 seconds
      setTimeout(() => {
        onClose();
        setStatus(null);
        setProgressMessage('');
      }, 2000);
    } catch (error) {
      console.error('Deposit error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to deposit. Please try again.';
      setStatus({
        type: 'error',
        message: errorMessage,
      });
    } finally {
      setLoading(false);
      setProgressMessage('');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Top Up Private Balance</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <form onSubmit={handleDeposit}>
          <div className="form-group">
            <label>Token</label>
            <TokenSelector value={token} onChange={setToken} disabled={loading} />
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

          <div className="modal-actions">
            <button
              type="button"
              className="cancel-button"
              onClick={onClose}
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="submit-button"
              disabled={loading || !amount}
            >
              {loading ?  'Depositing...' : 'Deposit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default DepositModal;