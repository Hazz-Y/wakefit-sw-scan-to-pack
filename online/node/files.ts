/** node:fs, node:path and node:zlib, as far as the server uses them. */
import { Buffer } from 'buffer';
import { inflateSync } from 'fflate';
import products from '../../server/products.json?raw';

export const readFileSync = (path: string) => { if (path.endsWith('products.json')) return products; throw new Error(`No file ${path}`); };
export const existsSync = () => false;
export const mkdirSync = () => undefined;
export const join = (...p: (string | undefined)[]) => p.filter(Boolean).join('/');
export const dirname = (p: string) => p.replace(/\/[^/]*$/, '');
export const inflateRawSync = (d: Uint8Array) => { const b = Buffer.from(inflateSync(d)); b.toString = () => new TextDecoder().decode(b); return b; };