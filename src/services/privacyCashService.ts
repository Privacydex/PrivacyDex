import { PublicKey, Connection } from '@solana/web3.js';
import { getAssociatedTokenAddressSync } from '@solana/spl-token';
import { 
  SendPrivatelyParams, 
  SendPrivatelySPLParams, 
  ShieldParams, 
  ShieldSPLParams 
} from '../types';
import { PrivacyCash } from '../privacy';
import { TOKENS } from '../utils/tokens';

class PrivacyCashService {
  public getPrivacyCashInstance(wallet: any, connection: Connection): PrivacyCash {
    return new PrivacyCash({
      RPC_url: connection.rpcEndpoint,
      owner: wallet,
      enableDebug: true
    });
  }

  
  async loadEncryption(wallet: any, connection: Connection, signMessage: any) {
    const privacyCash = this.getPrivacyCashInstance(wallet, connection);
    const data = await privacyCash.getEncryptionService().deriveEncryptionKeyFromWallet(signMessage);
    privacyCash.getEncryptionService().setncryptionKey(data.v1, data.v2, data.utxoPrivateKeyV1, data.utxoPrivateKeyV2);
  }

  async getBalance(publicKey: PublicKey, connection: Connection): Promise<number> {
    try {
      const balance = await connection.getBalance(publicKey);
      return balance / 1e9; // Convert lamports to SOL
    } catch (error) {
      console.error('Error fetching balance:', error);
      throw new Error('Failed to fetch balance');
    }
  }

  async getSPLBalance(mint: PublicKey, publicKey: PublicKey, connection: Connection): Promise<number> {
    try {
      // Get the associated token account address
      const tokenAccountAddress =  getAssociatedTokenAddressSync(
        mint,
        publicKey
      );

      // Get the token account info
      const tokenAccount = await connection.getTokenAccountBalance(tokenAccountAddress);
      
      // Return the balance (already in base units)
      return Number(tokenAccount.value.amount);
    } catch (error) {
      console.error('Error fetching SPL token balance:', error);
      // Return 0 if the account doesn't exist or there's an error
      return 0;
    }
  }

  async getPrivateBalance(wallet: any, connection: Connection, signMessage: any): Promise<number> {
    try {
      const privacyCash = this.getPrivacyCashInstance(wallet, connection);
      const balance = await privacyCash.getPrivateBalance(AbortSignal.abort(""), signMessage);
      // Return balance in lamports (not converted to SOL)
      const numericBalance = balance?.lamports || 0;
      return numericBalance; // Return lamports
    } catch (error) {
      console.error('Error fetching private balance:', error);
      throw new Error('Failed to fetch private balance');
    }
  }

  async getPrivateBalanceSPL(
    mint: PublicKey, 
    wallet: any, 
    connection: Connection
  ): Promise<number> {
    try {
      const privacyCash = this.getPrivacyCashInstance(wallet, connection);
      const balanceResult = await privacyCash.getPrivateBalanceSpl(mint);
      // The result might be an object with balance information
  
      return balanceResult.lamports;
    } catch (error) {
      console.error('Error fetching SPL private balance:', error);
      throw new Error('Failed to fetch SPL private balance');
    }
  }

  async swapPrivately(params: {
    fromToken: string;
    toToken: string;
    amount: number;
    wallet: any;
    connection: any;
    signMessage: any;
  }, onProgress?: (message: string) => void): Promise<string> {
    try {
      const { fromToken, toToken, amount, wallet, connection, signMessage } = params;

      // Step 1: Decrypting
      // onProgress?.('Decrypting...');
      // await new Promise(resolve => setTimeout(resolve, 800));

      // // Step 2: First ZK proof generation
      // onProgress?.('Generating ZK proof...');
      // await new Promise(resolve => setTimeout(resolve, 1200));

      // // Step 3: First transaction confirmation
      // onProgress?.('Confirming transaction...');
      // await new Promise(resolve => setTimeout(resolve, 800));

      // // Step 4: Swapping message
      // onProgress?.(`Swapping ${fromToken} into ${toToken}`);
      // await new Promise(resolve => setTimeout(resolve, 1000));

      // // Step 5: Second ZK proof generation
      // onProgress?.('Generating ZK proof...');
      // await new Promise(resolve => setTimeout(resolve, 1200));

      // // Step 6: Second transaction confirmation
      // onProgress?.('Confirming transaction...');
      // await new Promise(resolve => setTimeout(resolve, 800));

      // // Step 7: Final decrypting
      // onProgress?.('Decrypting...');
      // await new Promise(resolve => setTimeout(resolve, 600));

      // Actual swap call - using the correct API format based on the error
      const privacyCash = this.getPrivacyCashInstance(wallet, connection);
      
      // Get mint addresses for the API
      const fromMintAddress = fromToken === 'SOL' ? 'So11111111111111111111111111111111111111112' : 
                             TOKENS[fromToken]?.mint || fromToken;
      const toMintAddress = toToken === 'SOL' ? 'So11111111111111111111111111111111111111112' : 
                           TOKENS[toToken]?.mint || toToken;
      
      const result = await privacyCash.swap({
        fromMint: fromMintAddress,
        toMint: toMintAddress,
        from: { ...TOKENS[fromToken],mint: fromMintAddress },
        to: { ...TOKENS[toToken],mint: toMintAddress },
        amount,
        signMessage,
        onProgress
      });

      return (result as any)?.tx || 'swap-completed';
    } catch (error) {
      console.error('Error swapping privately:', error);
      throw error;
    }
  }

  async quote() {

  }

  async shield(params: ShieldParams, onProgress?: (message: string) => void): Promise<string> {
    try {
      const { amount, publicKey, signTransaction, connection, signMessage } = params;
      
      // Get the wallet from the React context
      const wallet = {
        publicKey,
        signTransaction,
        signAllTransactions: async (txs: any[]) => {
          return Promise.all(txs.map(tx => signTransaction(tx)));
        }
      };

      const privacyCash = this.getPrivacyCashInstance(wallet, connection);
      
    
    const result = await privacyCash.deposit({ lamports: amount, signMessage, onProgress });

      
      // The result is an object with tx property
      return (result as any).tx || 'deposit-completed';
    } catch (error) {
      console.error('Error shielding:', error);
      throw error;
    }
  }

  async shieldSPL(params: ShieldSPLParams, onProgress?: (message: string) => void): Promise<string> {
    try {
      const { amount, mint, publicKey, signTransaction, connection } = params;
      
      // Get the wallet from the React context
      const wallet = {
        publicKey,
        signTransaction,
        signAllTransactions: async (txs: any[]) => {
          return Promise.all(txs.map(tx => signTransaction(tx)));
        }
      };

      const privacyCash = this.getPrivacyCashInstance(wallet, connection);
   
      const result = await privacyCash.depositSPL({ 
        base_units: amount,
        mintAddress: mint
      });
  
      
      // The result is an object with tx property
      return (result as any).tx || 'spl-deposit-completed';
    } catch (error) {
      console.error('Error shielding SPL:', error);
      throw error;
    }
  }

  async sendPrivately(params: SendPrivatelyParams): Promise<string> {
    try {
      const { amount, recipientPublicKey, publicKey, signTransaction, connection, signMessage, onProgress } = params;
      
      // Get the wallet from the React context
      const wallet = {
        publicKey,
        signTransaction,
        signAllTransactions: async (txs: any[]) => {
          return Promise.all(txs.map(tx => signTransaction(tx)));
        }
      };

      const privacyCash = this.getPrivacyCashInstance(wallet, connection);
      const lamports = Math.floor(amount * 1e9); // Convert SOL to lamports
      
      onProgress?.('Decrypting...');
      

      const result = await privacyCash.withdraw({ 
        lamports: lamports,
        recipientAddress: recipientPublicKey.toString(), 
               onProgress,
        signMessage
      });
      

      
      // The result is an object with tx property
      return (result as any).tx || 'private-send-completed';
    } catch (error) {
      console.error('Error sending privately:', error);
      throw error;
    }
  }

  async sendPrivatelySPL(params: SendPrivatelySPLParams): Promise<string> {
    try {
      const { amount, mint, recipientPublicKey, publicKey, signTransaction, connection, signMessage,onProgress} = params;
      
      // Get the wallet from the React context
      const wallet = {
        publicKey,
        signTransaction,
        signAllTransactions: async (txs: any[]) => {
          return Promise.all(txs.map(tx => signTransaction(tx)));
        }
      };

      const privacyCash = this.getPrivacyCashInstance(wallet, connection);
      
      onProgress?.('Decrypting...');
  

       const result = await privacyCash.withdrawSPL({ 
        base_units: amount,
        mintAddress: mint,
        recipientAddress: recipientPublicKey.toString(), onProgress, signMessage
      });

      // The result is an object with tx property
      return (result as any).tx || 'spl-private-send-completed';
    } catch (error) {
      console.error('Error sending SPL privately:', error);
      throw error;
    }
  }
}

const privacyCashService = new PrivacyCashService();
export default privacyCashService;