
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import './WalletConnectButton.css';

function WalletConnectButton(): JSX.Element {
  const { publicKey, disconnect, connected } = useWallet();

  if (connected && publicKey) {
    const address = publicKey.toString();
    const shortAddress = `${address.slice(0, 4)}...${address.slice(-4)}`;
    
    return (
      <div className="wallet-connected">
        <div className="wallet-address">
          <span className="wallet-icon">👛</span>
          <span>{shortAddress}</span>
        </div>
        <button onClick={() => disconnect()} className="disconnect-button">
          Disconnect
        </button>
      </div>
    );
  }

  return <WalletMultiButton className="connect-button-wrapper" />;
}

export default WalletConnectButton;