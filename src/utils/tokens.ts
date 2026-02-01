import { Token } from '../types';

// Token mint addresses for Solana (Mainnet)
export const TOKENS: Record<string, Token> = {
  SOL: {
    symbol: 'SOL',
    name: 'Solana',
    decimals: 9,
    mint: null, // SOL is native token
    logo: '/sol-logo.svg',
  },
  USDC: {
    symbol: 'USDC',
    name: 'USD Coin',
    decimals: 6,
    mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // Mainnet USDC
    logo: '/usdc-logo.svg',
  }
  ,
  ZEC: {
    symbol: 'ZEC',
    name: 'Zcash',
    decimals: 8,
    mint: 'A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS', // ZEC token
    logo: '/zec-logo.png',
  },
  ORE:{
    symbol: "ORE",
    name: "ORE",
    decimals: 11,
    mint:"oreoU2P8bN6jkk3jbaiVxYnG1dCXcYxwhwyK9jSybcp",
    logo:"/ore.png"
  }
};

export const TOKEN_LIST: Token[] = Object.values(TOKENS);