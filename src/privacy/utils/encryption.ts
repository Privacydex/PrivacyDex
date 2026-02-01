import { Utxo } from '../models/utxo.js';
import { WasmFactory } from '@lightprotocol/hasher.rs';
import { Keypair as UtxoKeypair } from '../models/keypair.js';
import { SIGN_MESSAGE, TRANSACT_IX_DISCRIMINATOR, TRANSACT_SPL_IX_DISCRIMINATOR } from './constants.js';
import BN from 'bn.js';
import { keccak256, getBytes, sha256 } from "ethers";

/**
 * Represents a UTXO with minimal required fields
 */
export interface UtxoData {
  amount: string;
  blinding: string;
  index: number | string;
  // Optional additional fields
  [key: string]: any;
}

export interface EncryptionKey {
  v1: Uint8Array;
  v2: Uint8Array;
  utxoPrivateKeyV1: string;
  utxoPrivateKeyV2: string;
}

/**
 * Service for handling encryption and decryption of UTXO data using Web Crypto API
 */
export class EncryptionService {
  // Version identifier for encryption scheme (8-byte version)
  public static readonly ENCRYPTION_VERSION_V2 = new Uint8Array([0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x02]); // Version 2

  public static instance: EncryptionService = null;
  public encryptionKeyV1: Uint8Array | null = null;
  public encryptionKeyV2: Uint8Array | null = null;
  public utxoPrivateKeyV1: string | null = null;
  public utxoPrivateKeyV2: string | null = null;

  public static getInstance() {
    if (this.instance == null) {
      this.instance = new EncryptionService();
    }
    return this.instance;
  }
  /**
   * Generate an encryption key from a signature
   * @param signature The user's signature
   * @returns The generated encryption key
   */
  public deriveEncryptionKeyFromSignature(signature: Uint8Array): EncryptionKey {
    // V1 = first 31 bytes
    const encryptionKeyV1 = signature.slice(0, 31);
    this.encryptionKeyV1 = encryptionKeyV1;

    // SHA-256(V1) using ethers (no WebCrypto)
    const hashedSeedV1Hex = sha256(encryptionKeyV1); // 0x...
    this.utxoPrivateKeyV1 = hashedSeedV1Hex;

    // V2 = keccak256(signature)
    const encryptionKeyV2 = getBytes(keccak256(signature)); // Uint8Array(32)
    this.encryptionKeyV2 = encryptionKeyV2;

    // keccak256(V2)
    const hashedSeedV2Hex = keccak256(encryptionKeyV2);
    this.utxoPrivateKeyV2 = hashedSeedV2Hex;

    
    return {
      v1: this.encryptionKeyV1,
      v2: this.encryptionKeyV2,
      utxoPrivateKeyV1 : hashedSeedV1Hex,
      utxoPrivateKeyV2: hashedSeedV2Hex
    };
  }

  /**
   * Generate an encryption key from a wallet keypair (V2 format)
   * @param signMessage The sign message function from the wallet
   * @returns The generated encryption key
   */
  public async deriveEncryptionKeyFromWallet(signMessage: (message: Uint8Array) => Promise<Uint8Array>): Promise<EncryptionKey> {
    // Sign a constant message with the keypair
    const message = new TextEncoder().encode(SIGN_MESSAGE);
    const signature = await signMessage(message);
    return this.deriveEncryptionKeyFromSignature(signature);
  }

  /**
   * Encrypt data with the stored encryption key using Web Crypto API
   * @param data The data to encrypt
   * @returns The encrypted data as a Uint8Array
   * @throws Error if the encryption key has not been generated
   */
  public async encrypt(data: Uint8Array | string): Promise<Uint8Array> {
    if (!this.encryptionKeyV2) {
      throw new Error("Encryption key not set");
    }

    const cryptoApi = window.crypto;
    if (!cryptoApi || !cryptoApi.subtle) {
      throw new Error("WebCrypto not available");
    }

    const dataBytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);

    // 12 bytes IV (AES-GCM standard)
    const iv = cryptoApi.getRandomValues(new Uint8Array(12));

    const key = await cryptoApi.subtle.importKey(
      "raw",
      new Uint8Array(this.encryptionKeyV2),
      { name: "AES-GCM" },
      false,
      ["encrypt"]
    );

    const encrypted = await cryptoApi.subtle.encrypt(
      {
        name: "AES-GCM",
        iv,
        tagLength: 128,
      },
      key,
      dataBytes
    );

    const encryptedBytes = new Uint8Array(encrypted);

    // [version(8)] + [iv(12)] + [ciphertext+authTag]
    const result = new Uint8Array(
      EncryptionService.ENCRYPTION_VERSION_V2.length +
        iv.length +
        encryptedBytes.length
    );

    let offset = 0;
    result.set(EncryptionService.ENCRYPTION_VERSION_V2, offset);
    offset += EncryptionService.ENCRYPTION_VERSION_V2.length;

    result.set(iv, offset);
    offset += iv.length;

    result.set(encryptedBytes, offset);

    return result;
  }

  /**
   * V1 encryption using Web Crypto API (for backward compatibility)
   * @param data The data to encrypt
   * @returns The encrypted data as a Uint8Array
   */
  public async encryptV1(data: Uint8Array | string): Promise<Uint8Array> {
    if (!this.encryptionKeyV1) {
      throw new Error('Please refresh the website and sign the message again');
    }

    const cryptoApi = window.crypto;
    if (!cryptoApi || !cryptoApi.subtle) {
      throw new Error("WebCrypto not available");
    }

    // Convert string to Uint8Array if needed
    const dataBytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);

    // Generate a standard initialization vector (16 bytes)
    const iv = cryptoApi.getRandomValues(new Uint8Array(16));

    // Create a key from our encryption key (using only first 16 bytes for AES-128)
    const keyBytes = new Uint8Array(this.encryptionKeyV1).slice(0, 16);

    const key = await cryptoApi.subtle.importKey(
      "raw",
      keyBytes,
      { name: "AES-CTR" },
      false,
      ["encrypt"]
    );

    const encrypted = await cryptoApi.subtle.encrypt(
      {
        name: "AES-CTR",
        counter: iv,
        length: 128,
      },
      key,
      dataBytes
    );

    const encryptedData = new Uint8Array(encrypted);

    // Create an authentication tag (HMAC) to verify decryption with correct key
    const hmacKeyBytes = new Uint8Array(this.encryptionKeyV1).slice(16, 31);
    const hmacKey = await cryptoApi.subtle.importKey(
      "raw",
      hmacKeyBytes,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );

    // Create data to authenticate (IV + encrypted data)
    const dataToAuth = new Uint8Array(iv.length + encryptedData.length);
    dataToAuth.set(iv, 0);
    dataToAuth.set(encryptedData, iv.length);

    const authTagFull = await cryptoApi.subtle.sign("HMAC", hmacKey, dataToAuth);
    const authTag = new Uint8Array(authTagFull).slice(0, 16); // Use first 16 bytes of HMAC as auth tag

    // Combine IV, auth tag and encrypted data
    const result = new Uint8Array(iv.length + authTag.length + encryptedData.length);
    result.set(iv, 0);
    result.set(authTag, iv.length);
    result.set(encryptedData, iv.length + authTag.length);

    return result;
  }

  /**
   * Decrypt data with the stored encryption key using Web Crypto API
   * @param encryptedData The encrypted data to decrypt
   * @returns The decrypted data as a Uint8Array
   * @throws Error if the encryption key has not been generated or if the wrong key is used
   */
  public async decrypt(encryptedData: Uint8Array): Promise<Uint8Array> {
    // Check if this is the new version format (starts with 8-byte version identifier)
    if (encryptedData.length >= 8 && this.arrayEquals(encryptedData.slice(0, 8), EncryptionService.ENCRYPTION_VERSION_V2)) {
      if (!this.encryptionKeyV2) {
        throw new Error('Please refresh the website and sign the message again');
      }
      return this.decryptV2(encryptedData);
    } else {
      // V1 format - need V1 key or keypair to derive it
      if (!this.encryptionKeyV1) {
        throw new Error('Please refresh the website and sign the message again');
      }
      return this.decryptV1(encryptedData);
    }
  }

  /**
   * Decrypt data using the old V1 format using Web Crypto API
   * @param encryptedData The encrypted data to decrypt
   * @returns The decrypted data as a Uint8Array
   */
  private async decryptV1(encryptedData: Uint8Array): Promise<Uint8Array> {
    if (!this.encryptionKeyV1) {
      throw new Error('Please refresh the website and sign the message again');
    }

    const cryptoApi = window.crypto;
    if (!cryptoApi || !cryptoApi.subtle) {
      throw new Error("WebCrypto not available");
    }

    // Extract the IV from the first 16 bytes
    const iv = encryptedData.slice(0, 16);
    // Extract the auth tag from the next 16 bytes
    const authTag = encryptedData.slice(16, 32);
    // The rest is the actual encrypted data
    const data = encryptedData.slice(32);

    // Verify the authentication tag
    const hmacKeyBytes = new Uint8Array(this.encryptionKeyV1).slice(16, 31);
    const hmacKey = await cryptoApi.subtle.importKey(
      "raw",
      hmacKeyBytes,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    // Create data to authenticate (IV + encrypted data)
    const dataToAuth = new Uint8Array(iv.length + data.length);
    dataToAuth.set(iv, 0);
    dataToAuth.set(data, iv.length);

    const isValid = await cryptoApi.subtle.verify("HMAC", hmacKey, authTag, dataToAuth);

    // Compare tags - if they don't match, the key is wrong
    if (!isValid) {
      throw new Error('Failed to decrypt data. Invalid encryption key or corrupted data.');
    }

    // Create a key from our encryption key (using only first 16 bytes for AES-128)
    const keyBytes = new Uint8Array(this.encryptionKeyV1).slice(0, 16);

    const key = await cryptoApi.subtle.importKey(
      "raw",
      keyBytes,
      { name: "AES-CTR" },
      false,
      ["decrypt"]
    );

    try {
      const decrypted = await cryptoApi.subtle.decrypt(
        {
          name: "AES-CTR",
          counter: iv,
          length: 128,
        },
        key,
        data
      );

      return new Uint8Array(decrypted);
    } catch (error) {
      throw new Error('Failed to decrypt data. Invalid encryption key or corrupted data.');
    }
  }

  /**
   * Decrypt data using the new V2 format using Web Crypto API
   * @param encryptedData The encrypted data to decrypt
   * @returns The decrypted data as a Uint8Array
   */
  private async decryptV2(encryptedData: Uint8Array): Promise<Uint8Array> {
    if (!this.encryptionKeyV2) {
      throw new Error('encryptionKeyV2 not set. Call setEncryptionKey or deriveEncryptionKeyFromWallet first.');
    }

    const cryptoApi = window.crypto;
    if (!cryptoApi || !cryptoApi.subtle) {
      throw new Error("WebCrypto not available");
    }

    // Skip 8-byte version identifier and extract components for GCM format
    const iv = encryptedData.slice(8, 20);           // bytes 8-19 (12 bytes for GCM)
    const cipherTextWithTag = encryptedData.slice(20); // remaining bytes (includes auth tag)

    // Use the full 32-byte V2 encryption key for AES-256
    const key = await cryptoApi.subtle.importKey(
      "raw",
      new Uint8Array(this.encryptionKeyV2),
      { name: "AES-GCM" },
      false,
      ["decrypt"]
    );

    try {
      const decrypted = await cryptoApi.subtle.decrypt(
        {
          name: "AES-GCM",
          iv,
          tagLength: 128,
        },
        key,
        cipherTextWithTag
      );

      return new Uint8Array(decrypted);
    } catch (error) {
      throw new Error('Failed to decrypt data. Invalid encryption key or corrupted data.');
    }
  }

  /**
   * Helper function to compare two Uint8Arrays
   */
  private arrayEquals(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  /**
   * Custom timingSafeEqual for browser compatibility
   */
  private timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length !== b.length) {
      return false;
    }
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
      diff |= a[i] ^ b[i];
    }
    return diff === 0;
  }

  /**
   * Reset the encryption keys (mainly for testing purposes)
   */
  public resetEncryptionKey(): void {
    this.encryptionKeyV1 = null;
    this.encryptionKeyV2 = null;
    this.utxoPrivateKeyV1 = null;
    this.utxoPrivateKeyV2 = null;
  }
  public setncryptionKey(v1, v2, utxo1, utxo2) {
    this.encryptionKeyV1 = v1
    this.encryptionKeyV2 = v2
    this.utxoPrivateKeyV1 = utxo1;
    this.utxoPrivateKeyV2 = utxo2
  }

  /**
   * Encrypt a UTXO using a compact pipe-delimited format
   * Always uses V2 encryption format. The UTXO's version property is used only for key derivation.
   * @param utxo The UTXO to encrypt (includes version property)
   * @returns The encrypted UTXO data as a Uint8Array
   * @throws Error if the V2 encryption key has not been set
   */
  public async encryptUtxo(utxo: Utxo): Promise<Uint8Array> {
    if (!this.encryptionKeyV2) {
      throw new Error('Please refresh the website and sign the message again');
    }

    // Create a compact string representation using pipe delimiter
    // Version is stored in the UTXO model, not in the encrypted content
    const utxoString = `${utxo.amount.toString()}|${utxo.blinding.toString()}|${utxo.index}|${utxo.mintAddress}`;

    // Always use V2 encryption format (which adds version byte 0x02 at the beginning)
    return await this.encrypt(utxoString);
  }

  /**
   * Deprecated V1 encryption method for backward compatibility
   */
  public async encryptUtxoV1(utxo: Utxo): Promise<Uint8Array> {
    if (!this.encryptionKeyV1) {
      throw new Error('Please refresh the website and sign the message again');
    }

    const utxoString = `${utxo.amount.toString()}|${utxo.blinding.toString()}|${utxo.index}|${utxo.mintAddress}`;

    return this.encryptV1(utxoString);
  }

  public getEncryptionKeyVersion(encryptedData: Uint8Array | string): 'v1' | 'v2' {
    const buffer = typeof encryptedData === 'string' ? this.hexToUint8Array(encryptedData) : encryptedData;

    if (buffer.length >= 8 && this.arrayEquals(buffer.slice(0, 8), EncryptionService.ENCRYPTION_VERSION_V2)) {
      // V2 encryption format → V2 UTXO
      return 'v2';
    } else {
      // V1 encryption format → UTXO
      return 'v1';
    }
  }

  /**
   * Convert hex string to Uint8Array
   */
  private hexToUint8Array(hex: string): Uint8Array {
    const cleanHex = hex.replace(/^0x/, '');
    const result = new Uint8Array(cleanHex.length / 2);
    for (let i = 0; i < cleanHex.length; i += 2) {
      result[i / 2] = parseInt(cleanHex.substr(i, 2), 16);
    }
    return result;
  }

  /**
   * Convert Uint8Array to hex string
   */
  private uint8ArrayToHex(bytes: Uint8Array): string {
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Decrypt an encrypted UTXO and parse it to a Utxo instance
   * Automatically detects the UTXO version based on the encryption format
   * @param encryptedData The encrypted UTXO data
   * @param lightWasm Optional LightWasm instance. If not provided, a new one will be created
   * @returns Promise resolving to the decrypted Utxo instance
   * @throws Error if the encryption key has not been set or if decryption fails
   */
  public async decryptUtxo(
    encryptedData: Uint8Array | string,
    lightWasm?: any
  ): Promise<Utxo> {
  encryptedData= await encryptedData
    // Convert hex string to Uint8Array if needed
    const encryptedBuffer = typeof encryptedData === 'string'
      ? this.hexToUint8Array(encryptedData)
      : encryptedData;

    // Detect UTXO version based on encryption format
    let utxoVersion = this.getEncryptionKeyVersion(encryptedBuffer);

    // The decrypt() method already handles encryption format version detection (V1 vs V2)
    // It checks the first byte to determine whether to use decryptV1() or decryptV2()
    const decrypted = await this.decrypt(encryptedBuffer);

    // Parse the pipe-delimited format: amount|blinding|index|mintAddress
    const decryptedStr = new TextDecoder().decode(decrypted);
    const parts = decryptedStr.split('|');

    if (parts.length !== 4) {
      throw new Error('Invalid UTXO format after decryption');
    }

    const [amount, blinding, index, mintAddress] = parts;

    if (!amount || !blinding || index === undefined || mintAddress === undefined) {
      throw new Error('Invalid UTXO format after decryption');
    }

    // Get or create a LightWasm instance
    const wasmInstance = lightWasm || await WasmFactory.getInstance();

    const privateKey = this.getUtxoPrivateKeyWithVersion(utxoVersion);

    // Create a Utxo instance with the detected version
    const utxo = new Utxo({
      lightWasm: wasmInstance,
      amount: amount,
      blinding: blinding,
      keypair: new UtxoKeypair(privateKey, wasmInstance),
      index: Number(index),
      mintAddress: mintAddress,
      version: utxoVersion
    });

    return utxo;
  }

  public getUtxoPrivateKeyWithVersion(version: 'v1' | 'v2'): string {
    if (version === 'v1') {
      return this.getUtxoPrivateKeyV1();
    }

    return this.getUtxoPrivateKeyV2();
  }

  public deriveUtxoPrivateKey(encryptedData?: Uint8Array | string): string {
    if (encryptedData && this.getEncryptionKeyVersion(encryptedData) === 'v2') {
      return this.getUtxoPrivateKeyWithVersion('v2');
    }

    return this.getUtxoPrivateKeyWithVersion('v1');
  }

  public hasUtxoPrivateKeyWithVersion(version: 'v1' | 'v2'): boolean {
    if (version === 'v1') {
      return !!this.utxoPrivateKeyV1;
    }

    return !!this.utxoPrivateKeyV2;
  }

  /**
   * Get the cached V1 UTXO private key
   * @returns A private key in hex format that can be used to create a UTXO keypair
   * @throws Error if V1 encryption key has not been set
   */
  public getUtxoPrivateKeyV1(): string {
    
    if (!this.utxoPrivateKeyV1) {
      throw new Error('Please refresh the website and sign the message again');
    }
    return this.utxoPrivateKeyV1;
  }

  /**
   * Get the cached V2 UTXO private key
   * @returns A private key in hex format that can be used to create a UTXO keypair
   * @throws Error if V2 encryption key has not been set
   */
  public getUtxoPrivateKeyV2(): string {
    if (!this.utxoPrivateKeyV2) {
      throw new Error('Please refresh the website and sign the message again');
    }
    return this.utxoPrivateKeyV2;
  }
}

/**
 * Convert Uint8Array to Buffer-like object for compatibility
 */
function uint8ArrayToBuffer(arr: Uint8Array): any {
  return {
    ...arr,
    concat: (arrays: Uint8Array[]) => {
      const totalLength = arrays.reduce((sum, arr) => sum + arr.length, 0);
      const result = new Uint8Array(totalLength);
      let offset = 0;
      for (const arr of arrays) {
        result.set(arr, offset);
        offset += arr.length;
      }
      return result;
    }
  };
}

export function serializeProofAndExtData(proof: any, extData: any, isSpl: boolean = false) {
  // Create the ExtDataMinified object for the program call (only extAmount and fee)
  const extDataMinified = {
    extAmount: extData.extAmount,
    fee: extData.fee
  };

  // Use the appropriate discriminator based on whether this is SPL or native SOL
  const discriminator = isSpl ? TRANSACT_SPL_IX_DISCRIMINATOR : TRANSACT_IX_DISCRIMINATOR;

  // Convert all components to Uint8Array
  const components = [
    discriminator,
    // Serialize proof
    new Uint8Array(proof.proofA),
    new Uint8Array(proof.proofB),
    new Uint8Array(proof.proofC),
    new Uint8Array(proof.root),
    new Uint8Array(proof.publicAmount),
    new Uint8Array(proof.extDataHash),
    new Uint8Array(proof.inputNullifiers[0]),
    new Uint8Array(proof.inputNullifiers[1]),
    new Uint8Array(proof.outputCommitments[0]),
    new Uint8Array(proof.outputCommitments[1]),
    // Serialize ExtDataMinified (only extAmount and fee)
    new Uint8Array(new BN(extDataMinified.extAmount).toTwos(64).toArray('le', 8)),
    new Uint8Array(new BN(extDataMinified.fee).toArray('le', 8)),
    // Serialize encrypted outputs as separate parameters
    new Uint8Array(new BN(extData.encryptedOutput1.length).toArray('le', 4)),
    extData.encryptedOutput1,
    new Uint8Array(new BN(extData.encryptedOutput2.length).toArray('le', 4)),
    extData.encryptedOutput2,
  ];

  // Calculate total length
  const totalLength = components.reduce((sum, component) => sum + component.length, 0);
  
  // Create result array
  const instructionData = new Uint8Array(totalLength);
  let offset = 0;
  
  // Copy all components
  for (const component of components) {
    instructionData.set(component, offset);
    offset += component.length;
  }

  return instructionData;
}