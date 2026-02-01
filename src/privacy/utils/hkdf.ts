/**
 * HKDF (HMAC-based Key Derivation Function) implementation for browser
 * Compatible with Web Crypto API
 */

/**
 * HMAC-SHA256 implementation using Web Crypto API
 */
async function hmacSha256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, data);
  return new Uint8Array(signature);
}

/**
 * HKDF Extract step
 */
async function hkdfExtract(salt: Uint8Array, ikm: Uint8Array): Promise<Uint8Array> {
  return await hmacSha256(salt, ikm);
}

/**
 * HKDF Expand step
 */
async function hkdfExpand(
  prk: Uint8Array,
  info: Uint8Array,
  length: number
): Promise<Uint8Array> {
  const hashLen = 32; // SHA-256 output length
  const n = Math.ceil(length / hashLen);
  
  if (n > 255) {
    throw new Error('HKDF: length too large');
  }
  
  let t = new Uint8Array(0);
  const result = new Uint8Array(length);
  let offset = 0;
  
  for (let i = 1; i <= n; i++) {
    const data = new Uint8Array(t.length + info.length + 1);
    data.set(t, 0);
    data.set(info, t.length);
    data[t.length + info.length] = i;
    
    t = await hmacSha256(prk, data);
    
    const copyLen = Math.min(hashLen, length - offset);
    result.set(t.subarray(0, copyLen), offset);
    offset += copyLen;
  }
  
  return result;
}

/**
 * HKDF (HMAC-based Key Derivation Function)
 * @param salt - Salt value (can be empty)
 * @param ikm - Input keying material
 * @param info - Context and application specific information
 * @param length - Length of output keying material in bytes
 * @returns Derived key
 */
export async function hkdf(
  salt: Uint8Array | string,
  ikm: Uint8Array,
  info: Uint8Array,
  length: number
): Promise<Uint8Array> {
  // Convert salt to Uint8Array if it's a string (hex)
  let saltBytes: Uint8Array;
  if (typeof salt === 'string') {
    // Remove '0x' prefix if present
    const hexString = salt.startsWith('0x') ? salt.slice(2) : salt;
    saltBytes = new Uint8Array(hexString.match(/.{1,2}/g)!.map(byte => parseInt(byte, 16)));
  } else {
    saltBytes = salt;
  }
  
  // Extract
  const prk = await hkdfExtract(saltBytes, ikm);
  
  // Expand
  return await hkdfExpand(prk, info, length);
}
