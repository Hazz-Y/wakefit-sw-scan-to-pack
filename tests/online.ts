/** The online version in a real browser, served as plain files like on Vercel. Run after: npm run build:online. SITE=https://... tests a live one. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import puppeteer, { type ElementHandle, type Page } from 'puppeteer-core';

const root = join(import.meta.dirname, '..', 'build-online'), types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png' };
const web = createServer((q, s) => { let f = join(root, decodeURIComponent(q.url!.split('?')[0])); if (!existsSync(f) || statSync(f).isDirectory()) f = join(root, 'index.html'); s.setHeader('content-type', types[extname(f)] ?? 'application/octet-stream'); s.end(readFileSync(f)); });
await new Promise<void>((r) => web.listen(0, '127.0.0.1', r)); const url = process.env.SITE ?? `http://127.0.0.1:${(web.address() as any).port}`;
const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find((p) => p && existsSync(p));
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist'] }); const errors: string[] = []; const shots = process.env.SHOTS;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const open = async (path: string) => { const p = await b.newPage(); await p.setViewport({ width: 1440, height: 860 }); p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); await (await p.createCDPSession()).send('Emulation.setFocusEmulationEnabled', { enabled: true }); await p.goto(url + path); await p.evaluate(() => { window.print = () => {}; }); await p.waitForSelector('h1, nav'); return p; };
const says = (p: Page, sel: string, want: RegExp, t = 8000) => p.waitForFunction((q, x) => new RegExp(x).test(document.querySelector(q)?.textContent ?? ''), { timeout: t }, sel, want.source).catch(async () => { throw new Error(`Expected ${want}, ${sel} shows: ${(await p.$eval(sel, (e) => e.textContent).catch(() => 'nothing'))?.slice(0, 300)} ${errors}`); });
const click = async (p: Page, text: string) => (await p.waitForSelector(`::-p-xpath(//*[self::button or self::a][contains(normalize-space(.), "${text}")][not(@disabled)])`, { timeout: 8000 }))!.click();
const scan = async (p: Page, code: string) => { await Promise.all([...code].map((c) => p.keyboard.press(c as any))); await p.keyboard.press('Enter'); };
const label = (p: Page) => p.waitForSelector('[data-testid=new-labels] [data-label]').then((e) => e!.evaluate((x) => (x as HTMLElement).dataset.label!));
const shot = async (p: Page, n: string) => { if (shots) await p.screenshot({ path: join(shots, `${n}.png`) as `${string}.png` }); };
try {
  const p = await open('/'); await says(p, 'main', /Online version/); await shot(p, 'online-1-first'); for (const x of await p.$$('input[type=password]')) await x.type('246810'); await click(p, 'Save and open'); await p.waitForSelector('[data-station=KDT]', { timeout: 20000 });
  await click(p, 'Orders'); await p.waitForFunction(() => document.querySelectorAll('select option').length === 7); await p.select('select', 'Unis (Cobbler) 4S DT-R1'); await click(p, 'Start order'); await says(p, 'h1', /^SW-1$/); console.log('PASS sign in, order');
  // Two tabs are two machines on one floor.
  const kdt = await open('/m/KDT'), sa = await open('/m/SA'); await kdt.bringToFront(); await click(kdt, 'Print labels'); const l1 = await label(kdt); assert.ok(await kdt.$eval('[data-testid=new-labels] img', async (i) => { await (i as HTMLImageElement).decode(); return (i as HTMLImageElement).naturalWidth > 0; })); await scan(kdt, l1); await says(kdt, '[data-testid=result]', /Done.*HAND ROUTER/);
  await sa.bringToFront(); await scan(sa, l1); await says(sa, '[data-testid=result]', /Wrong machine.*Solution/); await shot(sa, 'online-2-wrong');
  const hr = await open('/m/HR'); await scan(hr, l1); await says(hr, '[data-testid=result]', /^IN/); const l2 = await label(hr); await scan(hr, l2); await says(hr, '[data-testid=result]', /Done/); await sa.bringToFront(); await says(sa, 'main', /from Hand Router/); console.log('PASS scans across tabs');
  // The simulation, then all tabs closed: the data is still there.
  await p.bringToFront(); await click(p, 'Live Map'); await click(p, 'fast'); await click(p, 'Start simulation'); await wait(9000); await says(p, 'main', /DEMO-\d/); await shot(p, 'online-3-map'); await click(p, 'Pause'); console.log('PASS simulation');
  if (existsSync(join(import.meta.dirname, 'files', 'sw-503.xlsx'))) { await click(p, 'Batch Packing'); await ((await p.waitForSelector('input[type=file]')) as ElementHandle<HTMLInputElement>).uploadFile(join(import.meta.dirname, 'files', 'sw-503.xlsx')); await p.waitForSelector('[data-jo="503-38"]', { timeout: 20000 }); console.log('PASS Excel'); }
  await wait(1500); const keep = await b.newPage(); for (const x of [p, kdt, sa, hr]) await x.close(); await wait(500); void keep;
  const again = await open('/orders'); await says(again, 'main', /SW-1.*Unis/); await again.goto(`${url}/track`); await again.waitForSelector('#scan-field'); await scan(again, l2); await again.waitForSelector('[data-row]'); await click(again, 'Sign out'); await says(again, 'h1', /SW Shop Floor/); await again.type('input[type=password]', '246810'); await click(again, 'Sign in'); await again.waitForSelector('nav'); console.log('PASS data kept, sign in again');
  assert.deepEqual(errors, []); console.log('ALL PASSED');
} catch (e) { console.log('FAIL', e, errors); process.exitCode = 1; } finally { await b.close(); web.close(); }