import React, { useState } from 'react';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import TokenSelector from './TokenSelector';
import { TOKENS } from '../utils/tokens';
import privacyCashService from '../services/privacyCashService';
import { StatusMessage } from '../types';

interface Recipient {
  id: string;
  address: string;
  amount: string;
  status: StatusMessage | null;
  signature?: string;
  loading: boolean;
}

function MultiSendForm(): JSX.Element {
  const wallet = useWallet();
  const { publicKey, signTransaction, sendTransaction, signMessage } = wallet;
  const { connection } = useConnection();
  const [token, setToken] = useState('SOL');
  const [recipients, setRecipients] = useState<Recipient[]>([
    { id: '1', address: '', amount: '', status: null, loading: false }
  ]);
  const [globalStatus, setGlobalStatus] = useState<StatusMessage | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [privateBalance, setPrivateBalance] = useState<number>(0);
  const [balanceLoading, setBalanceLoading] = useState(false);

  const addRecipient = () => {
    if (recipients.length >= 5) {
      setGlobalStatus({ type: 'error', message: 'Maximum 5 recipients allowed' });
      return;
    }
    
    const newRecipient: Recipient = {
      id: Date.now().toString(),
      address: '',
      amount: '',
      status: null,
      loading: false
    };
    
    setRecipients([...recipients, newRecipient]);
  };

  const removeRecipient = (id: string) => {
    if (recipients.length <= 1) return;
    setRecipients(recipients.filter(r => r.id !== id));
  };

  const updateRecipient = (id: string, field: keyof Recipient, value: any) => {
    setRecipients(recipients.map(r => 
      r.id === id ? { ...r, [field]: value } : r
    ));
  };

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

  const handleMaxClick = async () => {
    if (!publicKey || !wallet) {
      setGlobalStatus({ type: 'error', message: 'Please connect your wallet first' });
      return;
    }

    try {
      let totalBalance: number;
      
      if (token === 'SOL') {
        const balance = await privacyCashService.getPrivateBalance(wallet, connection, signMessage);
        totalBalance = balance / 1e9;
      } else {
        const tokenInfo = TOKENS[token];
        const mintPublicKey = new PublicKey(tokenInfo.mint!);
        const balance = await privacyCashService.getPrivateBalanceSPL(mintPublicKey, wallet, connection);
        console.log(balance, " balance spl")
        totalBalance = balance / Math.pow(10, tokenInfo.decimals);
      }

      // Distribute equally among recipients
      const amountPerRecipient = (totalBalance / recipients.length).toFixed(token === 'SOL' ? 9 : TOKENS[token].decimals);
      
      setRecipients(recipients.map(r => ({
        ...r,
        amount: amountPerRecipient
      })));
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      setGlobalStatus({ type: 'error', message: `Error fetching balance: ${errorMessage}` });
    }
  };

  const validateRecipients = (): boolean => {
    for (const recipient of recipients) {
      if (!recipient.address.trim()) {
        setGlobalStatus({ type: 'error', message: 'All recipient addresses are required' });
        return false;
      }
      
      if (!recipient.amount || parseFloat(recipient.amount) <= 0) {
        setGlobalStatus({ type: 'error', message: 'All amounts must be greater than 0' });
        return false;
      }

      try {
        new PublicKey(recipient.address);
      } catch {
        setGlobalStatus({ type: 'error', message: `Invalid address: ${recipient.address.slice(0, 8)}...` });
        return false;
      }
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!publicKey || !signTransaction || !sendTransaction) {
      setGlobalStatus({ type: 'error', message: 'Please connect your wallet first' });
      return;
    }

    if (!validateRecipients()) return;

    setIsProcessing(true);
    setGlobalStatus(null);

    // Reset all recipient statuses
    setRecipients(recipients.map(r => ({ ...r, status: null, signature: undefined })));

    let successCount = 0;
    let failureCount = 0;

    // Process each recipient sequentially
    for (let i = 0; i < recipients.length; i++) {
      const recipient = recipients[i];
      
      // Update recipient status to loading
      setRecipients(prev => prev.map(r => 
        r.id === recipient.id ? { ...r, loading: true, status: { type: 'info', message: 'Processing...' } } : r
      ));

      try {
        const recipientPublicKey = new PublicKey(recipient.address);
        const tokenInfo = TOKENS[token];
        let signature: string;

        if (token === 'SOL') {
          signature = await privacyCashService.sendPrivately({
            amount: parseFloat(recipient.amount),
            recipientPublicKey,
            publicKey,
            signTransaction,
            sendTransaction: sendTransaction as any,
            connection,
            onProgress: (message: string) => {
              // Update progress for this specific recipient
              setRecipients(prev => prev.map(r => 
                r.id === recipient.id ? { ...r, status: { type: 'info', message } } : r
              ));
            }
          });
        } else {
          const tokenAmount = parseFloat(recipient.amount) * Math.pow(10, tokenInfo.decimals);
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
              // Update progress for this specific recipient
              setRecipients(prev => prev.map(r => 
                r.id === recipient.id ? { ...r, status: { type: 'info', message } } : r
              ));
            }
          });
        }

        // Update recipient with success status
        setRecipients(prev => prev.map(r => 
          r.id === recipient.id ? { 
            ...r, 
            loading: false,
            signature,
            status: { 
              type: 'success', 
              message: (
                <span>
                  ✓ Sent {recipient.amount} {token}
                </span>
              ) as any
            }
          } : r
        ));

        successCount++;

      } catch (error) {
        console.error(`Send error for recipient ${i + 1}:`, error);
        const errorMessage = error instanceof Error ? error.message : 'Failed to send';
        
        // Update recipient with error status
        setRecipients(prev => prev.map(r => 
          r.id === recipient.id ? { 
            ...r, 
            loading: false,
            status: { 
              type: 'error', 
              message: `✗ Failed: ${errorMessage.includes("too low") ? "Minimum $1": errorMessage}` 
            }
          } : r
        ));

        failureCount++;
      }
    }

    // Set final global status
    if (successCount === recipients.length) {
      setGlobalStatus({ 
        type: 'success', 
        message: `Successfully sent to all ${successCount} recipients!` 
      });
    } else if (successCount > 0) {
      setGlobalStatus({ 
        type: 'info', 
        message: `Completed: ${successCount} successful, ${failureCount} failed` 
      });
    } else {
      setGlobalStatus({ 
        type: 'error', 
        message: `All transactions failed` 
      });
    }

    setIsProcessing(false);
  };

  if (!publicKey) {
    return (
      <div className="content-panel">
        <p style={{ textAlign: 'center', color: '#888888' }}>
          Please connect your wallet to send privately to multiple recipients
        </p>
      </div>
    );
  }

  return (
    <div>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Token</label>
          <TokenSelector value={token} onChange={setToken} disabled={isProcessing} />
          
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <label>Recipients ({recipients.length}/5)</label>
            <div>
              <button
                type="button"
                className="max-button"
                onClick={handleMaxClick}
                disabled={isProcessing}
                style={{ marginRight: '0.5rem' }}
              >
                Distribute MAX
              </button>
              <button
                type="button"
                onClick={addRecipient}
                disabled={isProcessing || recipients.length >= 5}
                style={{
                  background: '#333333',
                  border: '1px solid #555555',
                  borderRadius: '8px',
                  padding: '0.5rem 1rem',
                  color: 'white',
                  cursor: recipients.length >= 5 ? 'not-allowed' : 'pointer',
                  opacity: recipients.length >= 5 ? 0.5 : 1,
                  transition: 'all 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  if (recipients.length < 5) {
                    e.currentTarget.style.background = '#444444';
                    e.currentTarget.style.borderColor = '#666666';
                  }
                }}
                onMouseLeave={(e) => {
                  if (recipients.length < 5) {
                    e.currentTarget.style.background = '#333333';
                    e.currentTarget.style.borderColor = '#555555';
                  }
                }}
              >
                + Add Recipient
              </button>
            </div>
          </div>

          {recipients.map((recipient, index) => (
            <div key={recipient.id} style={{ 
              border: '1px solid #333', 
              borderRadius: '8px', 
              padding: '1rem', 
              marginBottom: '1rem',
              background: '#1a1a1a'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ color: '#888', fontSize: '0.9rem' }}>Recipient #{index + 1}</span>
                {recipients.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRecipient(recipient.id)}
                    disabled={isProcessing}
                    style={{
                      background: 'transparent',
                      border: '1px solid #ff4444',
                      borderRadius: '4px',
                      color: '#ff4444',
                      padding: '0.25rem 0.5rem',
                      fontSize: '0.8rem',
                      cursor: 'pointer'
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="form-group" style={{ marginBottom: '0.5rem' }}>
                <input
                  type="text"
                  value={recipient.address}
                  onChange={(e) => updateRecipient(recipient.id, 'address', e.target.value)}
                  placeholder="Enter Solana address"
                  disabled={isProcessing}
                  style={{ marginBottom: '0.5rem' }}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '0.5rem' }}>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={recipient.amount}
                  onChange={(e) => updateRecipient(recipient.id, 'amount', e.target.value)}
                  placeholder={`Amount in ${token}`}
                  disabled={isProcessing}
                />
              </div>

              {recipient.status && (
                <div className={`status-message ${recipient.status.type}`} style={{ 
                  fontSize: '0.85rem',
                  padding: '0.5rem',
                  marginTop: '0.5rem'
                }}>
                  {recipient.status.message}
                </div>
              )}
            </div>
          ))}
        </div>

        <button
          type="submit"
          className="submit-button"
          disabled={isProcessing || recipients.some(r => !r.address || !r.amount)}
        >
          {isProcessing ? `Sending to ${recipients.length} recipients...` : `Send to ${recipients.length} recipient${recipients.length > 1 ? 's' : ''}`}
        </button>
      </form>

      {globalStatus && (
        <div className={`status-message ${globalStatus.type}`} style={{ marginTop: '1rem' }}>
          {globalStatus.message}
        </div>
      )}

      <div className="info-note">
        <p>💡 Send tokens privately to multiple recipients (max 5). Each transaction is processed individually with zero-knowledge proofs.</p>
      </div>
    </div>
  );
}

export default MultiSendForm;
