import { createHash } from 'node:crypto';
import type { Network } from './coins.js';

/**
 * Is this really an address on that network?
 *
 * Checked by its checksum and not only its shape: money sent to a mistyped
 * address is gone, and every one of these formats carries a checksum for
 * exactly that reason.
 */

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest();

/** The bytes a base58 string stands for, or null when it is not one. */
function base58(text: string): Buffer | null {
  let value = 0n;
  for (const char of text) {
    const digit = BASE58.indexOf(char);
    if (digit < 0) return null;
    value = value * 58n + BigInt(digit);
  }
  const hex = value === 0n ? '' : value.toString(16);
  const zeros = /^1*/.exec(text)![0].length;
  return Buffer.concat([Buffer.alloc(zeros), Buffer.from(hex.length % 2 ? `0${hex}` : hex, 'hex')]);
}

function toBase58(bytes: Uint8Array): string {
  let value = BigInt(`0x${Buffer.from(bytes).toString('hex') || '0'}`);
  let text = '';
  for (; value > 0n; value /= 58n) text = BASE58[Number(value % 58n)] + text;
  for (const byte of bytes) {
    if (byte !== 0) break;
    text = `1${text}`;
  }
  return text;
}

/** The payload of a base58check string, or null when the checksum is wrong. */
export function base58Check(text: string): Buffer | null {
  const bytes = base58(text);
  if (bytes?.length !== 25) return null;
  const payload = bytes.subarray(0, 21);
  return sha256(sha256(payload)).subarray(0, 4).equals(bytes.subarray(21)) ? payload : null;
}

/** A TRON address as the node writes it: 41…, 42 hex digits. */
export function tronHex(address: string): string | null {
  const payload = base58Check(address);
  return payload?.[0] === 0x41 ? payload.toString('hex') : null;
}

const BECH32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32_GENERATOR = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function isSegwit(address: string): boolean {
  if (address !== address.toLowerCase() && address !== address.toUpperCase()) return false;
  const text = address.toLowerCase();
  if (!text.startsWith('bc1')) return false;
  const values = [...text.slice(3)].map((char) => BECH32.indexOf(char));
  if (values.includes(-1)) return false;
  // Version 0 is a key or script hash, version 1 a taproot key.
  const version = values[0];
  if (!((version === 0 && [42, 62].includes(text.length)) || (version === 1 && text.length === 62))) return false;

  let check = 1;
  for (const value of [3, 3, 0, 2, 3, ...values]) {
    const top = check >>> 25;
    check = ((check & 0x1ffffff) << 5) ^ value;
    BECH32_GENERATOR.forEach((generator, i) => {
      if ((top >>> i) & 1) check ^= generator;
    });
  }
  return check >>> 0 === (version === 0 ? 1 : 0x2bc830a3);
}

function isTon(address: string): boolean {
  if (!/^[A-Za-z0-9_\-+/]{48}$/.test(address)) return false;
  const bytes = Buffer.from(address.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  // 0x11 bounceable, 0x51 not; the 0x80 bit would mean the test network.
  if (bytes.length !== 36 || (bytes[0] !== 0x11 && bytes[0] !== 0x51)) return false;
  let crc = 0;
  for (const byte of bytes.subarray(0, 34)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc === bytes.readUInt16BE(34);
}

const MASK = (1n << 64n) - 1n;
const rotate = (value: bigint, by: number) => (by === 0 ? value : ((value << BigInt(by)) | (value >> BigInt(64 - by))) & MASK);

/**
 * Keccak-256 of a short text. Node's `sha3-256` is the later standard with
 * different padding, and Ethereum-style addresses use the original. One block only (135
 * bytes), which is three times what an address needs.
 */
export function keccak256(text: string): string {
  const block = Buffer.alloc(136);
  const length = block.write(text, 'latin1');
  block[length] ^= 0x01;
  block[135] ^= 0x80;
  const a = Array<bigint>(25).fill(0n);
  for (let i = 0; i < 17; i++) a[i] = block.readBigUInt64LE(i * 8);

  let lfsr = 1;
  for (let round = 0; round < 24; round++) {
    const c = [0, 1, 2, 3, 4].map((x) => a[x] ^ a[x + 5] ^ a[x + 10] ^ a[x + 15] ^ a[x + 20]);
    for (let i = 0; i < 25; i++) a[i] ^= c[((i % 5) + 4) % 5] ^ rotate(c[((i % 5) + 1) % 5], 1);

    let [x, y, carried] = [1, 0, a[1]];
    for (let t = 0; t < 24; t++) {
      [x, y] = [y, (2 * x + 3 * y) % 5];
      const next = a[x + 5 * y];
      a[x + 5 * y] = rotate(carried, (((t + 1) * (t + 2)) / 2) % 64);
      carried = next;
    }

    for (let row = 0; row < 25; row += 5) {
      const line = a.slice(row, row + 5);
      for (let i = 0; i < 5; i++) a[row + i] = line[i] ^ (~line[(i + 1) % 5] & MASK & line[(i + 2) % 5]);
    }

    for (let j = 0; j < 7; j++) {
      if (lfsr & 1) a[0] ^= 1n << BigInt(2 ** j - 1);
      lfsr = lfsr & 0x80 ? ((lfsr << 1) ^ 0x171) & 0xff : lfsr << 1;
    }
  }

  const out = Buffer.alloc(32);
  for (let i = 0; i < 4; i++) out.writeBigUInt64LE(a[i], i * 8);
  return out.toString('hex');
}

// ---------------------------------------------------------------------------
// Solana. Its addresses are bare public keys, without a checksum. The one
// check there is: a wallet's key is a point on the curve, which half of all
// mistyped ones are not, and neither is a token's own account.
// ---------------------------------------------------------------------------

const P = 2n ** 255n - 19n;
const modulo = (value: bigint) => ((value % P) + P) % P;
function power(base: bigint, exponent: bigint): bigint {
  let result = 1n;
  for (let b = modulo(base), e = exponent; e > 0n; e >>= 1n, b = (b * b) % P) if (e & 1n) result = (result * b) % P;
  return result;
}
const CURVE_D = modulo(-121_665n * power(121_666n, P - 2n));

function onCurve(key: Uint8Array): boolean {
  const y = BigInt(`0x${Buffer.from(key).reverse().toString('hex')}`) & ((1n << 255n) - 1n);
  if (y >= P) return false;
  const y2 = (y * y) % P;
  // x² = (y² − 1) / (d·y² + 1) has to be a square.
  const x2 = modulo((y2 - 1n) * power(CURVE_D * y2 + 1n, P - 2n));
  return x2 === 0n || power(x2, (P - 1n) / 2n) === 1n;
}

function isSolana(address: string): boolean {
  const key = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address) ? base58(address) : null;
  return key?.length === 32 && onCurve(key);
}

const TOKEN_PROGRAM = base58('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')!;
const ACCOUNT_PROGRAM = base58('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')!;
const SOLANA_USDT = base58('Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB')!;

/** Where a wallet's Tether sits on Solana: an account of its own, found from the wallet's address. */
export function usdtAccountOf(owner: string): string {
  for (let bump = 255; bump >= 0; bump--) {
    const key = sha256(
      Buffer.concat([base58(owner)!, TOKEN_PROGRAM, SOLANA_USDT, Buffer.from([bump]), ACCOUNT_PROGRAM, Buffer.from('ProgramDerivedAddress')]),
    );
    if (!onCurve(key)) return toBase58(key);
  }
  throw new Error('No token account for this address');
}

function isEvm(address: string): boolean {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return false;
  const digits = address.slice(2);
  const lower = digits.toLowerCase();
  // One case throughout carries no checksum, and wallets accept it.
  if (digits === lower || digits === digits.toUpperCase()) return true;
  const hash = keccak256(lower);
  return [...digits].every((char, i) => /\d/.test(char) || (parseInt(hash[i], 16) >= 8) === (char === char.toUpperCase()));
}

export function isAddress(network: Network, address: string): boolean {
  switch (network) {
    case 'TRON':
      return tronHex(address) !== null;
    case 'TON':
      return isTon(address);
    case 'BTC': {
      const version = base58Check(address)?.[0];
      return version === 0x00 || version === 0x05 || isSegwit(address);
    }
    case 'BSC':
    case 'ETH':
      return isEvm(address);
    case 'SOL':
      return isSolana(address);
    case 'DOGE': {
      const version = base58Check(address)?.[0];
      return version === 0x1e || version === 0x16;
    }
  }
}

/** A transaction id as that network writes it, or null. */
export function cleanTxId(network: Network, value: string): string | null {
  const text = value.trim();
  if (network === 'TON') {
    // Explorers show hex, the node answers base64. Hex is the one we keep.
    if (/^[0-9a-fA-F]{64}$/.test(text)) return text.toLowerCase();
    return /^[A-Za-z0-9+/_-]{43}=?$/.test(text) ? Buffer.from(text, 'base64').toString('hex') : null;
  }
  if (network === 'SOL') return base58(text)?.length === 64 ? text : null;
  const hex = text.toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{64}$/.test(hex)) return null;
  return network === 'BSC' || network === 'ETH' ? `0x${hex}` : hex;
}
