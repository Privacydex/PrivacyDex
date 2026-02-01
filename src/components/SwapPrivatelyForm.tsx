import { useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import TokenSelector from './TokenSelector';
import privacyCashService from '../services/privacyCashService';
import { TOKENS } from '../utils/tokens';
import { StatusMessage } from '../types';
import { PublicKey } from '@solana/web3.js';

function SwapPrivatelyForm(): JSX.Element {
  const { publicKey, signMessage } = useWallet();
  const wallet = useWallet();
  const { connection } = useConnection();
  const [fromToken, setFromToken] = useState('USDC');
  const [toToken, setToToken] = useState('SOL');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const [progressMessage, setProgressMessage] = useState<string>('');

  const handleMaxClick = async () => {
    if (!publicKey || !wallet) {
      setStatus({ type: 'error', message: 'Please connect your wallet first' });
      return;
    }

    try {
      if (fromToken === 'SOL') {
        const balanceLamports = await privacyCashService.getPrivateBalance(wallet, connection, signMessage);
        const balanceInSol = balanceLamports / 1e9;
        setAmount(balanceInSol.toFixed(9));
      } else {
        const tokenInfo = TOKENS[fromToken];
        const mintPublicKey = new PublicKey(tokenInfo.mint!);
        const balanceBaseUnits = await privacyCashService.getPrivateBalanceSPL(mintPublicKey, wallet, connection);
        const tokenBalance = balanceBaseUnits / Math.pow(10, tokenInfo.decimals);
        setAmount(tokenBalance.toFixed(tokenInfo.decimals === 6 ? 6 : 9));
      }
    } catch (error) {
      console.error('Error fetching private balance:', error);
      setStatus({ type: 'error', message: 'Failed to fetch private balance' });
    }
  };

  const handleSwitchTokens = () => {
    setFromToken(toToken);
    setToToken(fromToken);
    setAmount(''); // Reset amount when switching
  };

  const handleSwap = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!publicKey || !wallet || !signMessage) {
      setStatus({ type: 'error', message: 'Please connect your wallet first' });
      return;
    }

    if (!amount || parseFloat(amount) <= 0) {
      setStatus({ type: 'error', message: 'Please enter a valid amount' });
      return;
    }

    if (fromToken === toToken) {
      setStatus({ type: 'error', message: 'Cannot swap same token' });
      return;
    }

    setLoading(true);
    setStatus(null);
    setProgressMessage('Processing swap...');

    try {
      const fromTokenInfo = TOKENS[fromToken];
      const toTokenInfo = TOKENS[toToken];

      // For USDC (SPL tokens), amount is already in base units (no decimals)
      // For SOL, convert to lamports
      let amountToSend: number;
      if (fromToken === 'SOL') {
        try {
        const balanceSol = await privacyCashService.getPrivateBalance(publicKey, connection, signMessage)
        if (balanceSol < parseFloat(amount)) {
          setStatus({ type: 'error', message: 'Deposit first to trade privately.' });

          return;
        }
        }catch(err){
             setStatus({ type: 'error', message: 'Deposit first to trade privately.' });

          return;
        }
        if (parseFloat(amount) <= 0.01) {
          setStatus({ type: 'error', message: 'Minimum trade amount $10' });

          return;
        }
        amountToSend = Math.floor(parseFloat(amount) * 1e9); // Convert to lamports
      } else {

        try {
        const balanceSpl = await privacyCashService.getPrivateBalanceSPL(new PublicKey(fromTokenInfo.mint!), publicKey, connection)
        if (balanceSpl < parseFloat(amount)) {
          setStatus({ type: 'error', message: 'Deposit first to trade privately.' });

          return;
        }
      }catch(err){
          setStatus({ type: 'error', message: 'Deposit first to trade privately.' });

          return;
      }
        if (fromTokenInfo.symbol.includes("USDC") && parseFloat(amount) <= 10) {
          setStatus({ type: 'error', message: 'Minimum trade amount $10' });

          return;
        }
        // USDC: amount is already in base units (e.g., 1000000 for 1 USDC)
        amountToSend = Math.floor(parseFloat(amount));
      }

      // Get mint addresses
      const fromMint = fromToken === 'SOL' ? 'So11111111111111111111111111111111111111112' : fromTokenInfo.mint!;
      const toMint = toToken === 'SOL' ? 'So11111111111111111111111111111111111111112' : toTokenInfo.mint!;


      await privacyCashService.swapPrivately({
        fromToken,
        toToken,
        amount: amountToSend,
        wallet,
        connection,
        signMessage
      }, (message: string) => {
        setProgressMessage(message);
      });

      setStatus({
        type: 'success',
        message: `Successfully swapped ${amount} ${fromToken} to ${toToken}!`,
      });
      setAmount('');
      setProgressMessage('');
    } catch (error) {
      console.error('Swap error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to swap';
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
      <div>
        <p style={{ textAlign: 'center', color: '#888888' }}>
          Please connect your wallet to swap privately
        </p>
      </div>
    );
  }

  return (
    <div>
      <form onSubmit={handleSwap}>
        <div className="form-group">
          <label>From Token</label>
          <TokenSelector
            value={fromToken}
            onChange={setFromToken}
            disabled={loading}
          />
        </div>

        <div className="form-group">
          <label>Amount</label>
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
              onClick={handleMaxClick}
              disabled={loading}
            >
              MAX
            </button>
          </div>
        </div>

        {/* Switch button */}
        <div style={{ display: 'flex', justifyContent: 'center', margin: '1rem 0' }}>
          <button
            type="button"
            className="switch-button"
            onClick={handleSwitchTokens}
            disabled={loading}
            title="Switch tokens"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"></line>
              <polyline points="19 12 12 19 5 12"></polyline>
              <line x1="12" y1="5" x2="12" y2="19" transform="rotate(180 12 12)"></line>
              <polyline points="19 12 12 5 5 12" transform="rotate(180 12 12)"></polyline>
            </svg>
          </button>
        </div>

        <div className="form-group">
          <label>To Token</label>
          <TokenSelector
            value={toToken}
            onChange={setToToken}
            disabled={loading}
          />
        </div>

        <button
          type="submit"
          className="submit-button"
          disabled={loading || !amount}
        >
          {loading ? 'Swapping...' : 'Swap Privately'}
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
        <p>💡 Swap tokens privately through the privacy pool. Your transaction details remain confidential.</p>
      </div>
    </div>
  );
}

export default SwapPrivatelyForm;
