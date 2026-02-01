import {Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, type Signer, VersionedTransaction} from '@solana/web3.js';
import { deposit } from './deposit.js';
import { getBalanceFromUtxos, getUtxos, localstorageKey } from './getUtxos.js';
import { getBalanceFromUtxosSPL, getUtxosSPL } from './getUtxosSPL.js';

import { LSK_ENCRYPTED_OUTPUTS, LSK_FETCH_OFFSET, SplList, TokenList, tokens, USDC_MINT } from './utils/constants.js';
import { logger, type LoggerFn, setLogger } from './utils/logger.js';
import { EncryptionService } from './utils/encryption.js';
import { WasmFactory } from '@lightprotocol/hasher.rs';
import bs58 from 'bs58'
import { withdraw } from './withdraw.js';
import { BrowserStorage } from '../utils/storage.js';
import { depositSPL } from './depositSPL.js';
import { withdrawSPL } from './withdrawSPL.js';
import { getAssociatedTokenAddress, getAssociatedTokenAddressSync } from '@solana/spl-token';
import type {AnchorWallet} from "@solana/wallet-adapter-react";
import nacl from 'tweetnacl';
import { hkdf } from './utils/hkdf.js';
import { sha256 } from 'ethers';

let storage = new BrowserStorage('privacy-cash-cache-');

export class PrivacyCash {
    private connection: Connection
    public publicKey: PublicKey
    private encryptionService: EncryptionService
    private keypair: AnchorWallet
    private isRuning?: boolean = false
    private status: string = ''
    private burnerWallet: Keypair
    constructor({ RPC_url, owner, enableDebug }: {
        RPC_url: string,
        owner: AnchorWallet,
        enableDebug?: boolean
    }) {

        this.keypair = owner
        this.connection = new Connection(RPC_url, 'confirmed')
        this.publicKey = this.keypair.publicKey
        this.encryptionService = EncryptionService.getInstance();
   
        // Note: deriveEncryptionKeyFromWallet will be called when needed with the wallet's signMessage function
        if (!enableDebug) {
            this.startStatusRender()
            this.setLogger((level, message) => {
                if (level == 'info') {
                    this.status = message
                } else if (level == 'error') {
                    
                }
            })
        }
    }

    setPublicKey(val) {
        this.publicKey =val;
    }

    getEncryptionService() {
        return this.encryptionService;
    }
    setLogger(loger: LoggerFn) {
        setLogger(loger)
        return this
    }

    /**
     * Clears the cache of utxos.
     * 
     * By default, downloaded utxos will be cached in the local storage. Thus the next time when you makes another
     * deposit or withdraw or getPrivateBalance, the SDK only fetches the utxos that are not in the cache.
     * 
     * This method clears the cache of utxos.
     */
    async clearCache() {
        if (!this.publicKey) {
            return this
        }
        storage.removeItem(LSK_FETCH_OFFSET + localstorageKey(this.publicKey))
        storage.removeItem(LSK_ENCRYPTED_OUTPUTS + localstorageKey(this.publicKey))
        // spl
        for (let token of tokens) {
            let ata = await getAssociatedTokenAddress(
                token.pubkey,
                this.publicKey
            );
            storage.removeItem(LSK_FETCH_OFFSET + localstorageKey(ata))
            storage.removeItem(LSK_ENCRYPTED_OUTPUTS + localstorageKey(ata))
        }
        return this
    }

    /**
     * Deposit SOL to the Privacy Cash.
     * 
     * Lamports is the amount of SOL in lamports. e.g. if you want to deposit 0.01 SOL (10000000 lamports), call deposit({ lamports: 10000000 })
     */
    async deposit({ lamports, signMessage, signer = this.keypair, onProgress }: {
        lamports: number;
        signMessage: () => void
    }) {
        this.isRuning = true
        
        
        logger.info('start depositting')
        // await this.encryptionService.deriveEncryptionKeyFromWallet(signMessage)
        let lightWasm = await WasmFactory.getInstance()
        let res = await deposit({
            lightWasm,
            amount_in_lamports: lamports,
            connection: this.connection,
            encryptionService: this.encryptionService,
            publicKey: signer.publicKey,
            transactionSigner: async (tx: VersionedTransaction) => {
           if (signer.publicKey.toBase58() === this.keypair.publicKey.toBase58()) {
                      tx = await signer.signTransaction(tx)
                }else {
                    tx.sign([signer])
                }
                return tx
            },
            keyBasePath: '/circuit2/transaction2',
            storage,
            onProgress
        })
        this.isRuning = false
        return res
    }

    /**
    * Deposit USDC to the Privacy Cash.
    */
    async depositUSDC({ base_units }: {
        base_units: number
    }) {
        this.isRuning = true
        logger.info('start depositting')
        let lightWasm = await WasmFactory.getInstance()
        let res = await depositSPL({
            mintAddress: USDC_MINT,
            lightWasm,
            base_units: base_units,
            connection: this.connection,
            encryptionService: this.encryptionService,
            publicKey: this.publicKey,
            transactionSigner: async (tx: VersionedTransaction) => {
                tx = await this.keypair.signTransaction(tx)
                return tx
            },
            keyBasePath: '/circuit2/transaction2',
            storage
        })
        this.isRuning = false
        return res
    }/**
 * Derives a deterministic Solana keypair from:
 * - encryptionKey (Uint8Array, >= 32 bytes)
 * - publicKey (base58)
 * - index (wallet number)
 */
  async derivePrivacyCashWallet(
  encryptionKey: Uint8Array,
  walletPubkeyBase58: string,
  index: number
) {
  if (!Number.isInteger(index) || index < 0) {
    throw new Error("index must be a non-negative integer");
  }
  if (encryptionKey.length < 32) {
    throw new Error(
      `Decoded encryptionKey is only ${encryptionKey.length} bytes (<32)`
    );
  }

  // 1. Build namespace salt (sha256 returns hex string)
  const namespace = `privacycash:v1:${walletPubkeyBase58}`;
  const saltHex = sha256(new TextEncoder().encode(namespace));

  // 2. Build info label
  const info = new TextEncoder().encode(
    `privacycash:solana:wallet:v1:${index}`
  );

  // 3. HKDF-SHA256 → 32 bytes seed
  const seed = await hkdf(saltHex, encryptionKey, info, 32);

  // 4. Create Solana-compatible ed25519 keypair
  const keypair = nacl.sign.keyPair.fromSeed(seed);

  return {
    seed,
    publicKey: bs58.encode(keypair.publicKey),
    secretKey: keypair.secretKey, // Uint8Array (64 bytes)
  };
}
    async swap({from, fromMint, toMint, to, amount, signMessage, onProgress}) {
        // create burner wallet
     const walletData = await this.derivePrivacyCashWallet(this.encryptionService.encryptionKeyV2!, this.publicKey.toBase58(), 0);
    
     this.burnerWallet = Keypair.fromSecretKey(walletData.secretKey);
    
    
    
    onProgress?.("Decrypting...")

     if (from.mint === "So11111111111111111111111111111111111111112") {
        
       let res = await this.withdraw({
            recipientAddress: this.burnerWallet.publicKey.toBase58(),
            lamports: amount,
            signMessage,
            onProgress

        })
        
        // now swap it
        const quoteRequest = {
            step: "build_tx",
            baseUnites: Math.floor(amount) * 0.85,
            inputMint: "So11111111111111111111111111111111111111112",
            outputMint: to.mint,
            taker: this.burnerWallet.publicKey.toBase58()
        }
             let a = await fetch("https://api3.privacycash.org/swap", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(quoteRequest)
            });
            const response =await a.json()
           const order = response.orderResponse;
           if (order.error && order.error.contains("funds")) {
            throw new Error("No funds found")
           }
           const tx = VersionedTransaction.deserialize(Buffer.from(order.transaction, "base64"));
           tx.sign([this.burnerWallet])
  onProgress?.("Confirming transaction...")
           const swapData = {
            step:"send_tx",
            requestId : order.requestId,
            signedTransaction: Buffer.from(tx.serialize()).toString("base64"),
            taker: this.burnerWallet.publicKey.toBase58()
           }
          let swapTx = await fetch("https://api3.privacycash.org/swap", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(swapData)
            });
            const responseSwap = await swapTx.json()
            const signature = responseSwap.exeRes.signature;
              onProgress?.("swapping "+from.symbol+" into "+to.symbol+"...")
            if (responseSwap.success) {
                // deposit now
                const balance = await this.connection.getTokenAccountBalance(getAssociatedTokenAddressSync(new PublicKey(to.mint), this.burnerWallet.publicKey, true))

               const r = await this.depositSPL({
                    mintAddress: to.mint,
                    amount: Number(balance.value.uiAmount),
                    signer: this.burnerWallet,
                    onProgress

                })
                 onProgress?.("Decrypting...")
            }


     }else {
        
            onProgress?.("Decrypting...")

        let res = await this.withdrawSPL({
            recipientAddress: this.burnerWallet.publicKey.toBase58(),
            mintAddress: from.mint,
            amount,
            signMessage,
            onProgress

        })
           let token = tokens.find(t => t.pubkey.toString() == from.mint.toString())
        // now swap it
        const quoteRequest = {
            step: "build_tx",
            baseUnites: Math.floor(amount*token?.units_per_token!)*0.85 ,
            outputMint: "So11111111111111111111111111111111111111112",
            inputMint: from.mint,
            taker: this.burnerWallet.publicKey.toBase58()
        }
             let a = await fetch("https://api3.privacycash.org/swap", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(quoteRequest)
            });
            const response =await a.json()
           const order = response.orderResponse;
           const tx = VersionedTransaction.deserialize(Buffer.from(order.transaction, "base64"));
           tx.sign([this.burnerWallet])
  onProgress?.("Confirming transaction...")

           const swapData = {
            step:"send_tx",
            requestId : order.requestId,
            signedTransaction: Buffer.from(tx.serialize()).toString("base64"),
            taker: this.burnerWallet.publicKey.toBase58()
           }
          let swapTx = await fetch("https://api3.privacycash.org/swap", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(swapData)
            });
            const responseSwap = await swapTx.json()
            const signature = responseSwap.exeRes.signature;
                          onProgress?.("swapping "+from.symbol+" into "+to.symbol+"...")

            if (responseSwap.success) {
                // deposit now
                const balance = await this.connection.getBalance(this.burnerWallet.publicKey)
               const r = await this.deposit({
signer: this.burnerWallet,
                lamports: balance*0.85,
                signMessage


                })
                                 onProgress?.("Decrypting...")

            }
     }
        // withdraw to this wallet
        // quote tx build-tx
        // send-tx relayer
    }
    /**
     * Withdraw SOL from the Privacy Cash.
     * 
     * Lamports is the amount of SOL in lamports. e.g. if you want to withdraw 0.01 SOL (10000000 lamports), call withdraw({ lamports: 10000000 })
     */
    async withdraw({ lamports, recipientAddress, referrer, signMessage, onProgress }: {
        lamports: number,
        recipientAddress?: string,
        referrer?: string
    }) {
        this.isRuning = true
        logger.info('start withdrawing')
        
        let lightWasm = await WasmFactory.getInstance()
        let recipient = recipientAddress ? new PublicKey(recipientAddress) : this.publicKey
        
        let res = await withdraw({
            lightWasm,
            amount_in_lamports: lamports,
            connection: this.connection,
            encryptionService: this.encryptionService,
            publicKey: this.publicKey,
            recipient,
            keyBasePath: '/circuit2/transaction2',
            storage,
            referrer,
            signMessage,
            onProgress
        })
        logger.debug(`Withdraw successful. Recipient ${recipient} received ${res.amount_in_lamports / LAMPORTS_PER_SOL} SOL, with ${res.fee_in_lamports / LAMPORTS_PER_SOL} SOL relayers fees`)
        this.isRuning = false
        return res
    }

    /**
      * Withdraw USDC from the Privacy Cash.
      * 
      * base_units is the amount of USDC in base unit. e.g. if you want to withdraw 1 USDC (1,000,000 base unit), call withdraw({ base_units: 1000000, recipientAddress: 'some_address' })
      */
    async withdrawUSDC({ base_units, recipientAddress, referrer }: {
        base_units: number,
        recipientAddress?: string,
        referrer?: string
    }) {
        this.isRuning = true
        logger.info('start withdrawing')
        let lightWasm = await WasmFactory.getInstance()
        let recipient = recipientAddress ? new PublicKey(recipientAddress) : this.publicKey
        let res = await withdrawSPL({
            mintAddress: USDC_MINT,
            lightWasm,
            base_units,
            connection: this.connection,
            encryptionService: this.encryptionService,
            publicKey: this.publicKey,
            recipient,
            keyBasePath: '/circuit2/transaction2',
            storage,
            referrer
        })
        logger.debug(`Withdraw successful. Recipient ${recipient} received ${base_units} USDC units`)
        this.isRuning = false
        return res
    }

    /**
     * Returns the amount of lamports current wallet has in Privacy Cash.
     */
    async getPrivateBalance(abortSignal?: AbortSignal, signMessage) {
        logger.info('getting private balance')

        
        this.isRuning = true
        try {
        let utxos = await getUtxos({ publicKey: this.publicKey, connection: this.connection, encryptionService: this.encryptionService, storage, abortSignal })
        this.isRuning = false
        
        return getBalanceFromUtxos(utxos)
        }catch(err){
            
            
        }
    }

    /**
    * Returns the amount of base unites current wallet has in Privacy Cash.
    */
    async getPrivateBalanceUSDC() {
        logger.info('getting private balance')
        this.isRuning = true
        let utxos = await getUtxosSPL({ publicKey: this.publicKey, connection: this.connection, encryptionService: this.encryptionService, storage, mintAddress: USDC_MINT })
        this.isRuning = false
        return getBalanceFromUtxosSPL(utxos)
    }

    /**
    * Returns the amount of base unites current wallet has in Privacy Cash.
    */
    async getPrivateBalanceSpl(mintAddress: PublicKey | string) {
        this.isRuning = true
        let utxos = await getUtxosSPL({
            publicKey: this.publicKey,
            connection: this.connection,
            encryptionService: this.encryptionService,
            storage,
            mintAddress
        })
        this.isRuning = false
        return getBalanceFromUtxosSPL(utxos)
    }

    /**
     * Returns true if the code is running in a browser.
     */
    isBrowser() {
        return typeof window !== "undefined"
    }

    async startStatusRender() {
        let frames = ['-', '\\', '|', '/'];
        let i = 0
        while (true) {
            if (this.isRuning) {
                let k = i % frames.length
                i++
                stdWrite(this.status, frames[k])
            }
            await new Promise(r => setTimeout(r, 250));
        }
    }

    /**
   * Deposit SPL to the Privacy Cash.
   */
    async depositSPL({ base_units, mintAddress, amount, signer = this.keypair, onProgress }: {
        base_units?: number,
        amount?: number,
        mintAddress: PublicKey | string
    }) {
        this.isRuning = true
        logger.info('start depositting')
        let lightWasm = await WasmFactory.getInstance()
        let res = await depositSPL({
            lightWasm,
            base_units,
            amount,
            connection: this.connection,
            encryptionService: this.encryptionService,
            publicKey: signer.publicKey,
            transactionSigner: async (tx: VersionedTransaction) => {
                
                if (signer.publicKey.toBase58() === this.keypair.publicKey.toBase58()) {
                    
                      tx = await signer.signTransaction(tx)
                      
                }else {
                    tx.sign([signer])
                }
                return tx
            },
            keyBasePath: '/circuit2/transaction2',
            storage,
            mintAddress,
            onProgress
        })
        this.isRuning = false
        return res
    }

    /**
      * Withdraw SPL from the Privacy Cash.
      */
    async withdrawSPL({ base_units, mintAddress, recipientAddress, amount, referrer, onProgress }: {
        base_units?: number,
        amount?: number,
        mintAddress: PublicKey | string,
        recipientAddress?: string,
        referrer?: string
    }) {
        this.isRuning = true
        logger.info('start withdrawing')
        let lightWasm = await WasmFactory.getInstance()
        let recipient = recipientAddress ? new PublicKey(recipientAddress) : this.publicKey

        let res = await withdrawSPL({
            lightWasm,
            base_units,
            amount,
            connection: this.connection,
            encryptionService: this.encryptionService,
            publicKey: this.publicKey,
            recipient,
            keyBasePath: '/circuit2/transaction2',
            storage,
            mintAddress,
            referrer,
            onProgress
        })
        logger.debug(`Withdraw successful. Recipient ${recipient} received ${base_units} USDC units`)
        this.isRuning = false
        return res
    }


}

function getSolanaKeypair(
    secret: string | number[] | Uint8Array | Keypair
): Keypair | null {
    try {
        if (secret instanceof Keypair) {
            return secret;
        }

        let keyArray: Uint8Array;

        if (typeof secret === "string") {
            keyArray = bs58.decode(secret);
        } else if (secret instanceof Uint8Array) {
            keyArray = secret;
        } else {
            // number[]
            keyArray = Uint8Array.from(secret);
        }

        if (keyArray.length !== 32 && keyArray.length !== 64) {
            return null;
        }
        return Keypair.fromSecretKey(keyArray);
    } catch {
        return null;
    }
}

function stdWrite(status: string, frame: string) {
    let blue = "\x1b[34m";
    let reset = "\x1b[0m";
    process.stdout.write(`${frame}status: ${blue}${status}${reset}\r`);
}