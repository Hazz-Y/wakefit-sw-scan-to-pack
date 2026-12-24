/** The parts of node:crypto that the server uses. */
import { Buffer } from 'buffer';
import { scrypt } from '@noble/hashes/scrypt.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { utf8ToBytes } from '@noble/hashes/utils.js';

export const randomBytes = (n: number) => Buffer.from(crypto.getRandomValues(new Uint8Array(n)));
export function randomInt(a: number, b?: number) { const [lo, hi] = b === undefined ? [0, a] : [a, b], n = hi - lo, top = 2 ** 32 - (2 ** 32 % n); for (;;) { const x = crypto.getRandomValues(new Uint32Array(1))[0]; if (x < top) return lo + (x % n); } }
export const createHash = (_: 'sha256') => { let t = ''; const h = { update(x: string) { t += x; return h; }, digest(as?: 'hex'): any { const d = Buffer.from(sha256(utf8ToBytes(t))); return as ? d.toString(as) : d; } }; return h; };
export const scryptSync = (pin: string, salt: string, n: number) => Buffer.from(scrypt(utf8ToBytes(pin), utf8ToBytes(salt), { N: 16384, r: 8, p: 1, dkLen: n })); // Node's own settings
export const timingSafeEqual = (a: Uint8Array, b: Uint8Array) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };