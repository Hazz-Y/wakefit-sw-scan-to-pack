/** The whole process in a real browser (installed Chrome or Edge), with a pretend scanner. Parts run in parallel. */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BinaryBitmap, DecodeHintType, GlobalHistogramBinarizer, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from '@zxing/library';
import { PNG } from 'pngjs';
import puppeteer, { type Browser, type ElementHandle, type Page } from 'puppeteer-core';
import { ADMIN_PIN, TestServer } from './harness.ts';

const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
if (!exe) throw new Error('Install Chrome or Edge, or set CHROME_PATH.');
const shots = process.env.SHOTS ?? join(tmpdir(), 'wsw-shots'); mkdirSync(shots, { recursive: true });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function open(b: Browser, s: TestServer, path: string, cookie: string | null = s.cookie, w = 1366, h = 768) {
  const c = await b.createBrowserContext(); const p = await c.newPage(); await p.setViewport({ width: w, height: h });
  if (cookie) { const [name, value] = cookie.split('='); await c.setCookie({ name, value, domain: '127.0.0.1', path: '/', httpOnly: true, secure: false }); }
  await (await p.createCDPSession()).send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const errors: string[] = []; p.on('pageerror', (e) => errors.push((e as Error).message)); p.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) errors.push(m.text()); });
  await p.goto(s.url + path); await p.waitForSelector('h1'); await p.evaluate(() => { (window as any).printed = 0; window.print = () => { (window as any).printed++; }; }); return { p, errors };
}
const shot = (p: Page, n: string) => p.screenshot({ path: join(shots, `${n}.png`) as `${string}.png` });
const button = async (p: Page, text: string, inside = '') => { const el = await p.waitForSelector(`::-p-xpath(${inside}//*[self::button or self::a][contains(normalize-space(.), "${text}")][not(@disabled)])`, { timeout: 5000 }).catch(() => null); assert.ok(el, `button "${text}"`); return el as ElementHandle<Element>; };
const click = async (p: Page, text: string, inside = '') => (await button(p, text, inside)).click();
/** Characters a few milliseconds apart, then what the scanner is set to send at the end. */
const scanKeys = async (p: Page, code: string, end: 'Enter' | 'Tab' | null = 'Enter') => { await Promise.all([...code].map((c) => p.keyboard.press(c as any))); if (end) await p.keyboard.press(end); };
const result = (p: Page, want: RegExp) => p.waitForFunction((x) => new RegExp(x, 'i').test(document.querySelector('[data-testid=result]')?.textContent ?? ''), { timeout: 5000 }, want.source).catch(async () => { throw new Error(`Expected ${want}, screen shows: ${await p.$eval('[data-testid=result]', (e) => e.textContent)}`); });
const says = (p: Page, sel: string, want: RegExp, t = 5000) => p.waitForFunction((q, x) => new RegExp(x).test(document.querySelector(q)?.textContent ?? ''), { timeout: t }, sel, want.source).catch(async () => { throw new Error(`Expected ${want} in ${sel}, shows: ${(await p.$eval(sel, (e) => e.textContent).catch(() => 'nothing'))?.slice(0, 300)}`); });
/** Both pictures are of this component, and are really there. */
const pictures = async (p: Page, inside: string, name: string) => { const got = await p.waitForFunction((q, n) => { const i = [...document.querySelectorAll<HTMLImageElement>(`${q} img`)].filter((x) => x.src.includes('/parts/')); return i.length === 2 && i.every((x) => x.src.includes(`/parts/${n}.`) && x.complete && x.naturalWidth > 0); }, { timeout: 5000 }, inside, name).catch(() => null); assert.ok(got, `${inside} shows ${name}, it has: ${await p.$$eval(`${inside} img`, (e) => e.map((x) => (x as HTMLImageElement).src).join())}`); };
const fits = async (p: Page, name: string) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} fits`);
/** Reads the QR from the picture of the screen, as a scanner would. */
async function readQr(p: Page, sel: string) {
  await p.waitForFunction((q) => { const i = document.querySelector<HTMLImageElement>(q); return !!i?.complete && i.naturalWidth > 0; }, { timeout: 5000 }, sel);
  await p.$eval(sel, (e) => e.scrollIntoView({ block: 'nearest' })); const clip = await p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  const full = PNG.sync.read(Buffer.from(await p.screenshot())), [x0, y0, width, height] = [clip.x, clip.y, clip.width, clip.height].map(Math.round), png = new PNG({ width, height }); PNG.bitblt(full, png, x0, y0, width, height, 0, 0); const grey = new Uint8ClampedArray(png.width * png.height); for (let i = 0; i < grey.length; i++) grey[i] = png.data[i * 4];
  const light = new RGBLuminanceSource(grey, png.width, png.height); let last: unknown;
  for (const bin of [HybridBinarizer, GlobalHistogramBinarizer]) for (const harder of [true, false]) { try { return new QRCodeReader().decode(new BinaryBitmap(new bin(light)), new Map<DecodeHintType, unknown>(harder ? [[DecodeHintType.TRY_HARDER, true]] : [])).getText(); } catch (e) { last = e; } }
  writeFileSync(join(shots, 'unreadable-qr.png'), PNG.sync.write(png)); throw new Error(`QR not readable: ${last}`);
}

/** First open, choose the PIN, sign in as a machine, and what each may see. */
async function access(b: Browser, s: TestServer) {
  await s.stop(); s.dir += '-new'; mkdirSync(s.dir); await s.start(); s.cookie = ''; // an empty app
  const { p, errors } = await open(b, s, '/', null); await wait(300); await shot(p, '01-first-open');
  const pins = await p.$$('input[type=password]'); await pins[0].type(ADMIN_PIN); await pins[1].type('1111'); await click(p, 'Save and open'); await says(p, '[role=alert]', /not the same/); await pins[0].type(ADMIN_PIN); await pins[1].type(ADMIN_PIN); await click(p, 'Save and open'); await p.waitForSelector('[data-station=KDT]');
  await click(p, 'Machines'); await p.waitForSelector('[data-machine=HR]'); await wait(200); await shot(p, '02-machines'); const pin = await p.$eval('[data-machine=HR] [data-testid=pin]', (e) => e.textContent!);
  await click(p, 'Sign out'); await p.waitForSelector('select'); await shot(p, '03-login');
  await p.select('select', 'HR'); await p.type('input[type=password]', '1'); await p.keyboard.press('Enter'); await says(p, '[role=alert]', /Wrong PIN/); await p.type('input[type=password]', pin); await p.keyboard.press('Enter'); await says(p, 'h1', /^Hand Router$/);
  // Whatever address is typed, a machine sees only itself: no menu, no practice codes.
  for (const path of ['/orders', '/m/KDT', '/machines', '/']) { await p.goto(s.url + path); await p.waitForSelector('#scan-field'); assert.equal(await p.$eval('h1', (e) => e.textContent), 'Hand Router'); assert.equal(await p.$('nav'), null); assert.equal(await p.$('::-p-xpath(//label[contains(., "Practice")])'), null); }
  await shot(p, '04-machine-empty'); assert.deepEqual(errors, []);
}

/** An order from the screen, then one piece by hand through three machines, with the mistakes people make. */
async function portal(b: Browser, s: TestServer) {
  const { p, errors } = await open(b, s, '/orders'); const sku = 'Unis (Cobbler) 4S DT-R1'; await p.waitForFunction(() => document.querySelectorAll('select option').length === 7); await p.select('select', sku);
  const qty = (await p.$('input[type=number]'))!; await qty.click({ count: 3 }); await qty.type('2'); await says(p, 'main', /Start order \(20 pieces\)/); assert.equal((await p.$$('[data-testid=cutlist] tbody tr')).length, 5); assert.equal((await p.$$('[data-product] img')).length, 6); await p.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('[data-product] img, [data-testid=cutlist] img')].every((i) => i.complete && i.naturalWidth > 0)); await shot(p, '05-new-order');
  await p.hover('[data-thumb$="/2-2a"]'); await says(p, '[data-testid=picture]', /Leg725 × 50 × 50 mm/); await wait(300); await shot(p, '05-hover'); await p.click('[data-thumb$="/2-2a"]'); await pictures(p, '[data-testid=big-picture]', 'unis-cobbler-4s-dt-r1/2-2a'); await wait(200); await shot(p, '05-large'); await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('[role=dialog]'));
  await p.click('[data-product^=Melora]'); await says(p, '[data-testid=cutlist]', /Support Block/); await p.click('[data-product^=Unis]'); await says(p, 'main', /Start order \(20 pieces\)/);
  await click(p, 'Start order'); await says(p, 'h1', /^SW-1$/); await wait(200); await shot(p, '06-order-start');

  const pin = new Map((await s.get('/machines')).map((m: any) => [m.id, m.pin])); const at = async (id: string) => open(b, s, '/', (await s.req('POST', '/login', { area: id, pin: pin.get(id) }, '')).cookie);
  const kdt = await at('KDT'), hr = await at('HR'), sa = await at('SA'), pack = await at('PACK');
  await kdt.p.waitForSelector('[data-make]'); await shot(kdt.p, '07-kdt-make'); await click(kdt.p, 'Print labels', '//li[@data-make]'); await result(kdt.p, /2 new label/); await says(kdt.p, '[data-testid=scanned]', /Make this2 pieces.*Top panel790 × 1190 × 25 mm/); await pictures(kdt.p, '[data-testid=scanned]', 'unis-cobbler-4s-dt-r1/1-1a'); assert.equal((await kdt.p.$$('[data-testid=new-labels] [data-label]')).length, 2);
  const l1 = await readQr(kdt.p, '[data-testid=new-labels] [data-label] img'); assert.match(l1, /^SW\|\d+\|1\|[A-Z0-9]{5}\|SW-1 1-1A Top panel 1\/2\|DONE KDT\|NEXT Hand Router$/); await wait(200); await shot(kdt.p, '08-kdt-labels');
  await scanKeys(kdt.p, l1); await result(kdt.p, /^Done.*Send it to HAND ROUTER/); assert.equal((await kdt.p.$$('[data-testid=new-labels] [data-label]')).length, 1);

  await scanKeys(sa.p, l1); await result(sa.p, /Wrong machine.*Reason:.*must go to Hand Router.*Solution:/); await says(sa.p, '[data-testid=scanned]', /You scanned thispiece 1 of 2 · SW-1.*Top panel/); await pictures(sa.p, '[data-testid=scanned]', 'unis-cobbler-4s-dt-r1/1-1a'); await shot(sa.p, '09-wrong-machine');
  await hr.p.waitForSelector('[data-coming]'); await scanKeys(hr.p, l1, 'Tab'); await result(hr.p, /^IN.*HR-C12/); await pictures(hr.p, '[data-testid=scanned]', 'unis-cobbler-4s-dt-r1/1-1a'); const l2 = await readQr(hr.p, '[data-testid=new-labels] img'); assert.match(l2, /\|2\|.*\|DONE KDT, Hand Router\|NEXT Sub Assembly$/); await wait(250); await shot(hr.p, '10-hr-in');
  await wait(600); await scanKeys(hr.p, l1); await result(hr.p, /Already in.*NEW label/);
  await hr.p.reload(); await hr.p.waitForSelector('[data-working]'); await click(hr.p, 'New label again'); assert.equal(await readQr(hr.p, '[data-testid=new-labels] img'), l2, 'the same label again after a refresh');
  await scanKeys(hr.p, l2, null); await result(hr.p, /^Done.*SUB ASSEMBLY/); await scanKeys(sa.p, l2); await result(sa.p, /^IN/); const l3 = await readQr(sa.p, '[data-testid=new-labels] img'); await scanKeys(sa.p, l3); await result(sa.p, /^Done.*PACKING LINE/);
  const short = l3.split('|').slice(1, 4).join('-').toLowerCase(); await pack.p.keyboard.type(short, { delay: 70 }); await pack.p.keyboard.press('Enter'); await result(pack.p, /At packing.*19 pieces of this order/); await says(pack.p, '[data-count="Packed today"]', /^1$/); await shot(pack.p, '11-packing'); // the short code, typed by hand

  // One sticker per page of the label printer.
  const pdf = Buffer.from(await kdt.p.pdf({ preferCSSPageSize: true, printBackground: true })); writeFileSync(join(shots, 'label.pdf'), pdf); const text = pdf.toString('latin1'); assert.equal(text.match(/\/Type\s*\/Page\b/g)?.length, 1); assert.match(text, /MediaBox\s*\[0 0 28[234][.\d]* 1(70|69)/);
  // Damaged: asked first, then on the list of its first machine again.
  const left = await readQr(kdt.p, '[data-testid=new-labels] img'); await click(kdt.p, 'Damaged', '//li[@data-working]'); await kdt.p.waitForSelector('[role=dialog]'); await scanKeys(kdt.p, left); await click(kdt.p, 'Yes, make a new one'); await result(kdt.p, /Marked damaged/); await says(kdt.p, '[data-count="To make"]', /^1$/);

  await says(p, '[data-part="1-1A"]', /Packing Line1\/2/); await says(p, 'main', /Made again1/); await shot(p, '12-order-moving'); await p.goto(`${s.url}/track`); await p.waitForSelector('#scan-field'); await says(p, '[data-testid=losses]', /KDT1/); await scanKeys(p, l3); await p.waitForSelector('[data-row]'); assert.equal((await p.$$('[data-row]')).length, 1); await p.click('[data-row] [data-open]'); await says(p, '[data-testid=piece]', /At the packing line.*Every scan.*Reached the packing line/); await pictures(p, '[data-testid=piece] [data-picture]', 'unis-cobbler-4s-dt-r1/1-1a'); await wait(200); await shot(p, '13-track');
  for (const x of [kdt, hr, sa, pack]) assert.deepEqual(x.errors, []); assert.deepEqual(errors, []);
}

/** The 3D map: machines move, photos open, pieces can be followed. */
async function map3d(b: Browser, s: TestServer) {
  const { p, errors } = await open(b, s, '/', s.cookie, 1440, 860); await click(p, '3D'); await p.waitForSelector('.map-3d canvas', { timeout: 20000 }); assert.equal((await p.$$('[data-station]')).length, 18); await wait(2600); await shot(p, '60-3d-empty');
  // The picture shows a hall, and it moves while the simulation runs.
  const clip = await p.$eval('.map-3d', (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }); const picture = async () => PNG.sync.read(Buffer.from(await p.screenshot({ clip }))); const still = await picture(); const seen = new Set<number>(); for (let i = 0; i < still.data.length; i += 4 * 97) seen.add((still.data[i] >> 4) * 256 + (still.data[i + 1] >> 4) * 16 + (still.data[i + 2] >> 4)); assert.ok(seen.size > 60, `the hall is drawn (${seen.size} colours)`);
  await click(p, 'fast'); await click(p, 'Start simulation'); await wait(9000); const [one, two] = [await picture(), (await wait(400), await picture())]; let changed = 0; for (let i = 0; i < one.data.length; i += 4) if (Math.abs(one.data[i] - two.data[i]) > 12) changed++; assert.ok(changed > 300, `things move (${changed} pixels)`); await shot(p, '61-3d-running');
  // Photos: every machine has one that opens. It is the Beam Saw, nowhere the Band Saw.
  const ids = await p.$$eval('[data-station]', (e) => e.map((x) => x.getAttribute('data-station')!)); assert.ok(ids.includes('BEAM')); assert.doesNotMatch(await p.$eval('body', (e) => e.textContent!), /band saw/i);
  assert.deepEqual(await p.evaluate(async (list) => { const bad: string[] = []; for (const id of list) { const i = new Image(); i.src = `/machines/${id}.jpg`; await i.decode().catch(() => bad.push(id)); if (i.naturalWidth < 300) bad.push(id); } return bad; }, [...ids, 'COSTA']), []);
  await p.hover('[data-station=BEAM]'); await says(p, '[data-testid=photo]', /^Beam Saw/); await wait(400); assert.ok(await p.$eval('[data-testid=photo] img', (e) => (e as HTMLImageElement).naturalWidth > 300)); await shot(p, '62-3d-hover'); await p.mouse.move(5, 5); await p.waitForFunction(() => !document.querySelector('[data-testid=photo]'));
  /** Moves the mouse over the picture until the photo of this machine opens. */
  const point = async (name: RegExp, x0: number, y0: number) => { for (let y = y0; y < y0 + 0.25; y += 0.03) for (let x = x0; x < x0 + 0.25; x += 0.025) { const at = [clip.x + clip.width * x, clip.y + clip.height * y] as const; if (!(await p.evaluate((a, b) => document.elementFromPoint(a, b)?.tagName === 'CANVAS', ...at))) continue; await p.mouse.move(...at); const t = await p.evaluate(() => new Promise<string>((r) => requestAnimationFrame(() => setTimeout(() => r(document.querySelector('[data-testid=photo]')?.textContent ?? ''))))); if (name.test(t)) return at; } throw new Error(`${name} is not found under the mouse`); };
  const rover = await point(/^Rover/, 0.44, 0.38); await p.mouse.click(...rover); await says(p, '[data-testid=station]', /^Rover/); await p.waitForSelector('[aria-label="Close photo"]'); await wait(1300); await shot(p, '63-3d-machine'); await p.click('[aria-label="Close photo"]'); await p.waitForFunction(() => !document.querySelector('[data-testid=photo], [data-testid=station]')); await wait(1200);
  await point(/Costa-\d.*Not a step/, 0.62, 0.45);
  // One piece: its way, and the camera goes with it.
  await click(p, 'Sub Assembly', '//table'); await says(p, '[data-testid=station]', /Sub Assembly/); await (await p.waitForSelector('[data-testid=station] li button', { timeout: 15000 }))!.click(); await says(p, '[data-testid=piece]', /Every scan/); await click(p, 'Follow this piece'); await says(p, '.map-3d', /Following/); await wait(1500); await shot(p, '64-3d-follow');
  await click(p, 'All machines'); for (const n of ['Zoom in', 'Zoom out', 'From above']) await p.click(`[aria-label="${n}"]`); await wait(1200); await shot(p, '65-3d-above'); await p.click('[aria-label="Whole map"]');
  await click(p, '2D'); await p.waitForSelector('svg [data-station=BEAM]'); assert.equal(await p.$('.map-3d'), null); await p.reload(); await p.waitForSelector('svg [data-station=BEAM]'); await click(p, '3D'); await p.waitForSelector('.map-3d canvas'); await wait(500); assert.deepEqual(errors, []);
}

/** The simulation on the flat map, and a person working one machine in it. */
async function map(b: Browser, s: TestServer) {
  const { p, errors } = await open(b, s, '/', s.cookie, 1440, 860); await click(p, '2D'); await p.waitForSelector('svg [data-station=SA]'); await wait(300); await shot(p, '20-map-empty'); assert.equal((await p.$$('[data-station]')).length, 18);
  await click(p, 'fast'); await click(p, 'Start simulation'); await p.waitForSelector('[data-dot]'); await wait(6000); await shot(p, '21-map-early');
  // Dots really travel, and stay on the drawing.
  const where = () => p.$$eval('[data-dot]', (e) => e.map((x) => [x.getAttribute('data-dot'), Number(x.getAttribute('cx')), Number(x.getAttribute('cy'))] as [string, number, number])); const a = new Map((await where()).map((d) => [d[0], d])); await wait(500); const c = await where(); assert.ok(c.filter((d) => a.has(d[0]) && Math.hypot(d[1] - a.get(d[0])![1], d[2] - a.get(d[0])![2]) > 2).length >= 2, 'pieces are moving'); assert.ok(c.every((d) => d[1] > 16 && d[1] < 920 && d[2] > 48 && d[2] < 654));
  await wait(9000); await shot(p, '22-map-running'); await click(p, 'Problems'); await says(p, 'aside', /Stop: .*Reason: .*Solution: /, 40000); await shot(p, '23-map-feed');
  await (await p.$('[data-station=SA]'))!.click(); await says(p, '[data-testid=station]', /Sub Assembly/); await wait(300); await shot(p, '24-map-station');
  await (await p.waitForSelector('::-p-xpath(//label[contains(., "I will work on this machine")])'))!.click(); await wait(3500);
  const portal = await open(b, s, '/m/SA'); await (await portal.p.waitForSelector('::-p-xpath(//label[contains(., "Practice")])'))!.click(); await (await portal.p.waitForSelector('[data-coming] [data-practice]', { timeout: 20000 }))!.click(); const code = await portal.p.$eval('[data-testid=big-code]', (e) => e.textContent!); const thing = await portal.p.$eval('[role=dialog] [data-picture]', (e) => e.getAttribute('data-picture')!); await pictures(portal.p, '[role=dialog] [data-picture]', thing); await shot(portal.p, '25-before-scan'); await wait(200); assert.equal(await readQr(portal.p, '[role=dialog] img'), code); await scanKeys(portal.p, code); await result(portal.p, /^IN/); await pictures(portal.p, '[data-testid=scanned]', thing); await wait(300); await shot(portal.p, '25-by-hand');
  await click(p, 'Pause'); await wait(3200); const dot = await p.$$eval('[data-dot]', (e) => e.find((x) => !x.classList.contains('dot-lost'))!.getAttribute('data-dot')); await p.$eval(`[data-dot="${dot}"]`, (e) => { const r = e.getBoundingClientRect(); e.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.x + 4, clientY: r.y + 4 })); }); await p.waitForFunction(() => { const i = document.querySelector<HTMLImageElement>('.bg-night img[src^="/parts/"]'); return !!i?.complete && i.naturalWidth > 0; }, { timeout: 5000 }); await shot(p, '26-map-hover');
  await p.$eval(`[data-dot="${dot}"]`, (e) => e.dispatchEvent(new MouseEvent('click', { bubbles: true }))); await says(p, '[data-testid=piece]', /Every scan/); await wait(300); await shot(p, '26-map-piece');
  await click(p, 'All machines'); await (await p.$('[aria-label="Zoom in"]'))!.click(); await (await p.$('[aria-label="Zoom in"]'))!.click(); await wait(200); await shot(p, '27-map-zoom'); await (await p.$('[aria-label="Whole map"]'))!.click();
  await (await p.$('[data-order]'))!.click(); await wait(200); await shot(p, '28-map-one-order');
  await p.goto(`${s.url}/orders`); await p.waitForSelector('[data-order-row]'); await shot(p, '29-orders'); await (await p.$('[data-order-row]'))!.click(); await says(p, 'main', /Where every component is/); await wait(200); await shot(p, '30-order-demo');
  await p.goto(s.url); await click(p, 'Clear demo'); await click(p, 'Delete'); await says(p, 'main', /Nothing is moving now/); assert.equal((await s.get('/orders')).length, 0); assert.deepEqual([...portal.errors, ...errors], []);
}

async function widths(b: Browser, s: TestServer) {
  const o = (await s.req('POST', '/orders', { sku: 'Syrma (Amaris) King HYD Bed_D0', qty: 1 })).data; const m = await s.get('/m/KDT'); await s.req('POST', '/m/KDT/make', { part: m.make[0].part, count: 1 });
  const { p, errors } = await open(b, s, '/');
  for (const w of [1920, 1366, 390]) { await p.setViewport({ width: w, height: w === 390 ? 800 : 900 }); for (const path of ['/', '/orders', `/orders/${o.id}`, '/track', '/machines', '/sw', '/m/KDT', '/m/PACK']) { await p.goto(s.url + path); await p.waitForSelector('h1'); await wait(350); await fits(p, `${path} at ${w}`); if (w === 390 && ['/', '/m/KDT'].includes(path)) await shot(p, `40-phone${path.replace(/\W/g, '-')}`); if (w === 1920 && path === '/') await shot(p, '41-wide'); } }
  assert.deepEqual(errors, []);
}

/** Batch packing with the stickers of the Google Sheet. */
async function wood(b: Browser, s: TestServer) {
  const { p, errors } = await open(b, s, '/sw'); const count = (want: string) => says(p, '[data-testid=count]', new RegExp(`^${want}$`)); await p.waitForSelector('::-p-xpath(//button[contains(., "Upload Excel")])');
  await ((await p.$('input[type=file]')) as ElementHandle<HTMLInputElement>).uploadFile(join(import.meta.dirname, 'files', 'sw-503.xlsx')); await p.waitForSelector('[data-jo="503-38"]'); assert.equal((await p.$$('[data-jo]')).length, 25); await shot(p, '50-sw-list');
  const items = async (j: string) => (await s.get(`/sw/box?job=${j}`)).items.map((i: any) => i.raw as string); const [a, other] = [await items('503-19'), await items('503-20')];
  await scanKeys(p, '503-19'); await result(p, /Box open: 503-19/); await count('0 / 5'); await scanKeys(p, a[0], null); await count('1 / 5'); await scanKeys(p, a[1], 'Tab'); await count('2 / 5'); await scanKeys(p, other[0]); await result(p, /WRONG BOX.*Reason:.*503-20.*Solution:/);
  await wait(600); await scanKeys(p, a[1]); await result(p, /Already scanned/); await p.reload(); await count('2 / 5'); await scanKeys(p, a[2]); await count('3 / 5'); await click(p, 'Undo last scan'); await count('2 / 5'); await wait(600); for (const x of a.slice(2)) await scanKeys(p, x); await result(p, /BOX COMPLETE/); await says(p, '[data-jo="503-19"]', /Packed5 \/ 5/);
  await click(p, '503-15'); await count('0 / 48'); await click(p, 'Pack without the rest'); await p.waitForSelector('[role=dialog]'); await click(p, 'Pack without them'); await result(p, /pieces missing/);
  await click(p, 'Print stickers'); await p.waitForFunction(() => document.querySelectorAll('[data-label]').length === 25); await p.select('main select', '503-18'); await p.waitForFunction(() => document.querySelectorAll('[data-label]').length === 30); await wait(400); await shot(p, '51-sw-print'); assert.deepEqual(errors, []);
}

const t0 = Date.now(); const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ['--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist'] }); let failed = 0;
await Promise.all(Object.entries({ access, portal, map3d, map, widths, wood }).map(async ([name, fn], i) => {
  if (process.argv.length > 2 && !process.argv.includes(name)) return;
  const s = new TestServer(4341 + i);
  try { await s.startAsAdmin(); await fn(browser, s); console.log(`PASS ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${(e as Error).stack?.split('\n').slice(0, 8).join('\n')}`); } finally { await s.dispose(); }
}));
await browser.close(); console.log(`${failed ? 'FAILED' : 'ALL PASSED'} in ${((Date.now() - t0) / 1000).toFixed(1)}s. Screenshots: ${shots}`); process.exit(failed ? 1 : 0);
