import { PublicKey, Connection, Transaction } from '@solana/web3.js';

export interface Token {
  symbol: string;
  name: string;
  decimals: number;
  mint: string | null;
  logo: string;
}

export interface Balance {
  regular: number;
  private: number;
  total: number;
}

export interface StatusMessage {
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface WalletContextType {
  publicKey: PublicKey;
  signTransaction: (transaction: Transaction) => Promise<Transaction>;
  sendTransaction: (transaction: Transaction, connection?: Connection, options?: any) => Promise<string>;
  signAllTransactions?: (transactions: Transaction[]) => Promise<Transaction[]>;
}

export interface SendPrivatelyParams {
  amount: number;
  recipientPublicKey: PublicKey;
  publicKey: PublicKey;
  signTransaction: (transaction: Transaction) => Promise<Transaction>;
  sendTransaction: (transaction: Transaction, connection?: Connection, options?: any) => Promise<string>;
  connection: Connection;
  onProgress?: (message: string) => void;
}

export interface SendPrivatelySPLParams extends SendPrivatelyParams {
  mint: PublicKey;
}

export interface ShieldParams {
  amount: number;
  publicKey: PublicKey;
  signTransaction: (transaction: Transaction) => Promise<Transaction>;
  sendTransaction: (transaction: Transaction, connection?: Connection, options?: any) => Promise<string>;
  connection: Connection;
  signMessage: () => void;
}

export interface ShieldSPLParams extends ShieldParams {
  mint: PublicKey;
}