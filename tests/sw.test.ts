import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { TestServer } from './harness.ts';

process.env.DB_PATH = ':memory:'; // parsing helpers only; every scan below goes to the test server
const { parseJo, parseSticker } = await import('../server/sw.ts');
const s = new TestServer(4332); before(() => s.startAsAdmin()); after(() => s.dispose());
const excel = readFileSync(join(import.meta.dirname, 'files', 'sw-503.xlsx')); // the real SW Auto Expander, batch 503
const send = async (d: Buffer, name = 'SW Auto Expander.xlsx') => { const r = await fetch(`${s.url}/api/sw/import?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', cookie: s.cookie }, body: new Uint8Array(d) }); return { status: r.status, data: await r.json() as any }; };
const scan = async (code: string, box: string | null = null) => (await s.req('POST', '/sw/scan', { code, box })).data;
const box = (job: string) => s.get(`/sw/box?job=${job}`);
const raws = async (job: string) => (await box(job)).items.sort((a: any, b: any) => a.id - b.id).map((i: any) => i.raw as string);
const order = async (job: string) => (await s.get('/sw')).orders.find((o: any) => o.job === job);

/** A small .xlsx with a Print sheet, a JO list and a cutting list. */
function xlsx(tabs: Record<string, string[][]>) {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;'); const names = Object.keys(tabs); const files: [string, string][] = [
    ['xl/workbook.xml', `<workbook><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="r${i}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<Relationships>${names.map((_, i) => `<Relationship Id="r${i}" Target="worksheets/s${i}.xml"/>`).join('')}</Relationships>`],
    ...names.map((n, i): [string, string] => [`xl/worksheets/s${i}.xml`, `<sheetData>${tabs[n].map((r, y) => `<row r="${y + 1}">${r.map((t, x) => `<c r="${String.fromCharCode(65 + x)}${y + 1}" t="inlineStr"><is><t>${esc(t)}</t></is></c>`).join('')}</row>`).join('')}</sheetData>`])];
  const local: Buffer[] = [], central: Buffer[] = []; let at = 0;
  for (const [name, text] of files) {
    const n = Buffer.from(name), d = deflateRawSync(Buffer.from(text)); const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(d.length, 18); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    local.push(h, n, d); central.push(c, n); at += 30 + n.length + d.length;
  }
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(at, 16);
  return Buffer.concat([...local, ...central, end]);
}
const print = (...t: string[]) => [['Nos', 'Part description', 'QR code'], ...t.map((x) => ['B1', x])];

test('sticker and JO texts are read like in SW Tracker', () => {
  assert.deepEqual(parseSticker('Travello (Praline) Coffee Table_R1 4-4B: | (1/8) 503-15 MB CT_Panel 2 | 290*366*16 | SA'), { sku: 'Travello (Praline) Coffee Table_R1', part: '4-4B', piece: 1, pieces: 8, batch: '503', jos: [15], finish: 'MB', name: 'CT_Panel 2', size: '290*366*16' });
  assert.equal(parseSticker('Unis (Cobbler) Dc-R5 -15: | (1/1) 503-23 HB BACKREST LOWER PIECE | 388*1220*40 | BACCI/SA')?.part, '-15');
  assert.deepEqual(parseSticker('Travello (Praline) Coffee Table_R1 4-4D:\n(1/16) 503-15 MB CT_Beading\n250*16*16')?.jos, [15]); // line breaks, no route
  assert.equal(parseSticker('X 1-1: | (3/2) 503-15 MB Leg | 1*1*1 | SA'), null); assert.equal(parseSticker('hello'), null);
  assert.deepEqual(parseJo('503-23,27 TO 30'), { batch: '503', jos: [23, 27, 28, 29, 30] }); assert.deepEqual(parseJo('496-10 & 11')?.jos, [10, 11]); assert.equal(parseJo('503-9 to 5'), null);
});

test('the real Excel: 231 stickers, 25 JOs, and its one known mistake is reported', async () => {
  assert.equal((await scan('503-19')).ok, false); assert.equal((await s.get('/sw')).batch, null);
  const r = await send(excel); assert.deepEqual(r.data, { batch: '503', stickers: 231, jos: 25, issues: 1 });
  const o = await s.get('/sw'); assert.equal(o.orders.length, 25); assert.equal(o.noStickers.length, 13); assert.match(o.issues[0], /503-18.*5-5A.*1\/2, 2\/2, 1\/2, 2\/2.*rows 140, 141, 142, 143/);
  assert.equal((await order('503-15')).description, 'Tavello SW Coffee Table-MB');
});

test('every real sticker opens and fills its own box, and is refused in another', { timeout: 60000 }, async () => {
  const { orders } = await s.get('/sw'); let n = 0;
  for (const o of orders) {
    const other = orders.find((x: any) => x.job !== o.job).job; const list = await raws(o.job); assert.equal((await scan(o.job)).box, o.job);
    const wrong = await scan(list[0], other); assert.equal(wrong.title, 'WRONG BOX'); assert.ok(wrong.fix); assert.equal(wrong.box, other);
    for (const [i, raw] of list.entries()) { const r = await scan(raw, o.job); n++; assert.equal(r.ok, true, r.message); assert.equal(!!r.done, i === list.length - 1); if (r.done) assert.equal(r.box, null); }
    assert.equal((await order(o.job)).status, 'PACKED'); assert.match((await scan(o.job)).message, /already packed/);
  }
  assert.equal(n, 231);
});

test('twice, undo, pack without the rest', async () => {
  const t = 'Test Table_R1'; const st = (k: number, jo: string) => `${t} 1-1A: | (${k}/3) ${jo} HB Leg | 400*40*40 | SA`;
  const book = (...x: string[]) => xlsx({ 'Print sheet': print(...x), Sheet1: [['Job Order', 'SKU Description'], ['HSRSW-B600-01', 'Test Table-HB'], ['HSRSW-B600-02', 'Test Table-HB']] });
  const all = [1, 2, 3].flatMap((k) => [st(k, '600-1'), st(k, '600-2')]); assert.equal((await send(book(...all))).data.issues, 0);
  assert.match((await scan(st(1, '600-1'))).message, /no box is open/); assert.equal((await scan('hsrsw-b600-01')).box, '600-1');
  assert.match((await scan('600-1,2')).message, /more than one JO/); assert.match((await scan('600-B1', '600-1')).message, /board label/); assert.match((await scan('HELLO', '600-1')).message, /not recognised/); assert.match((await scan(st(1, '600-1').replace('1-1A', '9-9Z'), '600-1')).message, /not in the sticker list/);
  const a = await scan(st(1, '600-1').toUpperCase().replace(/ \| /g, '\n'), '600-1'); assert.equal(a.title, 'OK');
  const again = await scan(st(1, '600-1'), '600-1'); assert.deepEqual([again.title, again.warn, again.scan], ['Already scanned', true, undefined]);
  await scan(st(2, '600-1'), '600-1'); const c = await scan(st(3, '600-1'), '600-1'); assert.equal(c.title, 'BOX COMPLETE');
  // Undo of the last piece reopens the box; the same scan cannot be undone twice.
  const u = await s.req('POST', '/sw/undo', { scan: c.scan }); assert.equal(u.data.box, '600-1'); assert.equal((await order('600-1')).status, 'PACKING'); assert.equal((await s.req('POST', '/sw/undo', { scan: c.scan })).status, 409);
  const p = await s.req('POST', '/sw/pack', { job: '600-1' }); assert.match(p.data.message, /without 1 of 3/); assert.equal((await s.req('POST', '/sw/pack', { job: '600-1' })).status, 409);
  const back = await scan('600-1'); assert.deepEqual([back.ok, back.warn, back.box], [true, true, '600-1']); assert.equal((await scan(st(3, '600-1'), '600-1')).done, true); // found later
  // A new file keeps the scans, also when a sticker is missing from one file and comes back in the next.
  assert.equal((await send(book(...all.filter((x) => x !== st(2, '600-1'))))).status, 200); assert.equal((await order('600-1')).total, 2);
  await send(book(...all)); const o = (await s.get('/sw?batch=600')).orders[0]; assert.deepEqual([o.done, o.total, o.status], [3, 3, 'PACKED']);
});

test('the same text printed twice is two pieces', async () => {
  const x = 'Test Bed_R1 5-5A: | (1/2) 601-1 HB Panel | 10*10*10 | SA'; const r = await send(xlsx({ 'Print sheet': print(x, x) })); assert.equal(r.data.issues, 1);
  assert.equal((await scan(x, '601-1')).warn, false); const b = await scan(x, '601-1'); assert.equal(b.done, true); assert.match(b.message, /printed 2 times/); assert.equal((await scan(x, '601-1')).title, 'Already scanned');
});

test('a sticker that was never printed, or is unreadable, is reported', async () => {
  const x = (k: number) => `Test Desk_R1 1-1A: | (${k}/2) 602-1 HB Top | 10*10*10 | SA`;
  const list = [['JO', 'Component complete name', 'Qty'], ['602-1', 'Test Desk_R1 1-1A', '2'], ['602-1', 'Test Desk_R1 1-1B', '3']];
  await send(xlsx({ 'Input Sheet': list, 'Print sheet': print(x(1), x(2), 'Test Desk (1/3) broken') })); const i = (await s.get('/sw?batch=602')).issues;
  assert.equal(i.length, 2); assert.ok(i.some((m: string) => /part 1-1B: 3 piece\(s\) on the cutting list, 0 sticker/.test(m))); assert.ok(i.some((m: string) => /not understood/.test(m)));
});

test('wrong files change nothing', async () => {
  const was = await s.get('/sw'); for (const d of [Buffer.from('hello'), excel.subarray(0, 5000), xlsx({ Other: [['a']] }), xlsx({ 'Print sheet': print('nothing') })]) { const r = await send(d); assert.equal(r.status, 400); assert.ok(r.data.error); }
  assert.deepEqual(await s.get('/sw'), was);
});

test('data stays after a restart', async () => { const was = await s.get('/sw'); await s.stop(); await s.start(); assert.deepEqual(await s.get('/sw'), was); });
