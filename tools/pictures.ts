/**
 * Makes the pictures of every component and product in server/products.json, from the sizes in the cutlist:
 * a black and white drawing (.svg) and a realistic picture (.jpg), into web/public/parts.
 *   node tools/pictures.ts            only the ones that are not there yet, so your own photos stay
 *   node tools/pictures.ts Unis       all pictures of the products that start with "Unis", again
 *   node tools/pictures.ts --again    all pictures again
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { pictureName } from '../web/src/lib/pictures.ts';
import { drawPart, drawProduct } from './pictures/draw.ts';
import type { Product } from './pictures/models.ts';

const root = join(import.meta.dirname, '..'), out = process.env.PICTURES ?? join(root, 'web', 'public', 'parts'), [want = ''] = process.argv.slice(2), again = !!want;
const products = (JSON.parse(readFileSync(join(root, 'server', 'products.json'), 'utf8')) as Product[]).filter((x) => want === '--again' || x.sku.startsWith(want)); if (!products.length) { console.log(`No product starts with "${want}".`); process.exit(1); }
const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p)); if (!exe) throw new Error('Install Chrome or Edge, or set CHROME_PATH.');

const web = await createServer({ configFile: false, root: join(import.meta.dirname, 'pictures'), cacheDir: join(root, 'node_modules', '.vite-pictures'), logLevel: 'error', server: { host: '127.0.0.1', port: 0, fs: { allow: [root] } }, optimizeDeps: { include: ['three', 'three/addons/environments/RoomEnvironment.js', 'three/addons/utils/BufferGeometryUtils.js'] } }); await web.listen();
const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ['--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist'], protocolTimeout: 300_000 });
let made = 0; const t0 = Date.now();
try {
  const page = await browser.newPage(); page.on('pageerror', (e) => console.log('ERROR', (e as Error).message)); page.on('console', (m) => { if (m.type() === 'error') console.log('ERROR', m.text()); });
  await page.goto(web.resolvedUrls!.local[0]); await page.waitForFunction('window.ready', { timeout: 60_000 });
  for (const x of products) for (const code of [null, ...x.parts.map((p) => p.code)]) {
    const file = join(out, pictureName(x.sku, code)); mkdirSync(join(file, '..'), { recursive: true });
    if (again || !existsSync(`${file}.svg`)) { const svg = code ? drawPart(x.parts.find((p) => p.code === code)!) : drawProduct(x); if (svg) { writeFileSync(`${file}.svg`, svg); made++; } else console.log(`${x.sku}: nobody has described how this product is put together yet (tools/pictures/models.ts). Its components have pictures.`); }
    if (again || !existsSync(`${file}.jpg`)) { const url = await page.evaluate((y, c) => (window as any).picture(y, c) as string | null, x as any, code); if (url) { writeFileSync(`${file}.jpg`, Buffer.from(url.split(',')[1], 'base64')); made++; } }
  }
} finally { await browser.close(); await web.close(); }
console.log(`${made} pictures made in ${Math.round((Date.now() - t0) / 1000)} s, in ${out}`); process.exit(0);
