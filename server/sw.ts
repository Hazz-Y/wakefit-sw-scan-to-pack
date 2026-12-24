/**
 * SW (solid wood) scan-to-pack: scan the JO, scan every piece sticker of that JO, box complete.
 * The rules come from the SW Tracker handover (d:\SW-Check). Scans are never deleted: Undo only marks them voided.
 */
import { all, AppError, get, now, run, tx, type Row } from './db.ts';
import { readXlsx, type SheetRow } from './xlsx.ts';

/** Same station numbers as SW Tracker: Beam saw 0, QC 1, Sub assembly 2, Packing 3. Only packing is used here. */
const PACKING = 3;
run(`CREATE TABLE IF NOT EXISTS sw_batches(batch TEXT PRIMARY KEY, source TEXT NOT NULL, at TEXT NOT NULL)`);
run(`CREATE TABLE IF NOT EXISTS sw_orders(batch TEXT NOT NULL, jo INTEGER NOT NULL, code TEXT NOT NULL, description TEXT NOT NULL, PRIMARY KEY(batch, jo))`);
run(`CREATE TABLE IF NOT EXISTS sw_issues(id INTEGER PRIMARY KEY, batch TEXT NOT NULL, message TEXT NOT NULL)`);
// One row per printed sticker. copy: the same text printed twice is two pieces. gone: no longer in the newest file.
run(`CREATE TABLE IF NOT EXISTS sw_stickers(id INTEGER PRIMARY KEY, batch TEXT NOT NULL, raw_key TEXT NOT NULL, copy INTEGER NOT NULL, row_no INTEGER NOT NULL, board TEXT NOT NULL, raw TEXT NOT NULL, sku TEXT NOT NULL, part TEXT NOT NULL, name TEXT NOT NULL, finish TEXT NOT NULL, jo INTEGER NOT NULL, piece INTEGER NOT NULL, pieces INTEGER NOT NULL, size TEXT NOT NULL, gone INTEGER NOT NULL DEFAULT 0, UNIQUE(batch, raw_key, copy))`);
run(`CREATE INDEX IF NOT EXISTS sw_stickers_jo ON sw_stickers(batch, jo)`);
run(`CREATE TABLE IF NOT EXISTS sw_scans(id INTEGER PRIMARY KEY, at TEXT NOT NULL, station INTEGER NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('part','job')), batch TEXT NOT NULL, jo INTEGER NOT NULL, sticker INTEGER REFERENCES sw_stickers(id), raw TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', voided INTEGER NOT NULL DEFAULT 0)`);
run(`CREATE UNIQUE INDEX IF NOT EXISTS sw_one_part ON sw_scans(sticker, station) WHERE voided = 0 AND kind = 'part'`);
run(`CREATE UNIQUE INDEX IF NOT EXISTS sw_one_job ON sw_scans(batch, jo, station) WHERE voided = 0 AND kind = 'job'`);

// ---------------------------------------------------------------- reading codes
const flat = (s: unknown) => String(s ?? '').split(/\s+/).filter(Boolean).join(' ');
/** Sticker text without spacing or separators, so " | " and line breaks read the same. */
const rawKey = (s: string) => s.replace(/[\s|]+/g, ' ').trim().toLowerCase();
const skuKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/([a-z])\1{2,}/g, '$1$1');

const JO = String.raw`\d+\s*-\s*\d+(?:\s*(?:&|,|and|to)\s*\d+)*`;
/** '503-18' -> 503, [18]. '503-23,27 TO 30' -> 503, [23, 27, 28, 29, 30]. */
export function parseJo(text: string): { batch: string; jos: number[] } | null {
  const m = /^\s*(\d+)\s*-\s*(\d+(?:\s*(?:&|,|and|to)\s*\d+)*)\s*$/i.exec(text); if (!m) return null;
  const jos = new Set<number>(); let last: number | null = null, span = false;
  for (const t of m[2].match(/\d+|to/gi)!) {
    if (t.toLowerCase() === 'to') { span = true; continue; }
    const n = Number(t);
    if (span && last !== null) { if (n <= last || n - last > 200) return null; for (let i = last; i < n; i++) jos.add(i); }
    jos.add(n); last = n; span = false;
  }
  return { batch: String(Number(m[1])), jos: [...jos].sort((a, b) => a - b) };
}
const QR = new RegExp(String.raw`^(?<sku>.+?)\s+(?<part>\S*-\S+?)\s*:\s*\|?\s*\((?<piece>\d+)/(?<pieces>\d+)\)\s*(?<job>${JO})\s+(?<rest>.+?)\s*(?:\||\s)\s*(?<size>[\d.]+\s*\*\s*[\d.]+\s*\*\s*[\d.]+)\s*(?:\|?\s*(?<route>.*))?$`, 'is');
/** <SKU name> <part>: | (<k>/<N>) <JO> <finish> <component name> | <L>*<W>*<T> | <route> */
export function parseSticker(text: string) {
  const g = QR.exec(flat(text))?.groups; if (!g) return null;
  const piece = Number(g.piece), pieces = Number(g.pieces), jo = parseJo(g.job);
  if (!jo || piece < 1 || piece > pieces) return null;
  const f = /^([A-Z]{2}) (.+)$/.exec(g.rest);
  return { sku: g.sku, part: g.part.toUpperCase(), piece, pieces, ...jo, finish: f?.[1] ?? '', name: f?.[2] ?? g.rest, size: g.size.replace(/\s/g, '') };
}
/** The JO as scanned at packing: 503-18, or as written in the JO list, HSRSW-B503-18. */
const readJo = (text: string) => { const m = /^[A-Z]+-B(\d+)-(\d+)$/i.exec(text); return m ? { batch: String(Number(m[1])), jos: [Number(m[2])] } : parseJo(text); };

// ---------------------------------------------------------------- the box
const LIVE = `EXISTS(SELECT 1 FROM sw_scans c WHERE c.sticker = s.id AND c.voided = 0 AND c.kind = 'part')`;
const packedAt = (batch: string, jo: number) => get("SELECT at FROM sw_scans WHERE kind = 'job' AND voided = 0 AND batch = ? AND jo = ? AND station = ?", batch, jo, PACKING)?.at as string | undefined;
const natural = new Intl.Collator('en', { numeric: true }).compare;

function boxOf(batch: string, jo: number) {
  const items = all(`SELECT s.id, s.raw, s.part, s.name, s.size, s.board, s.piece, s.pieces, s.sku, s.finish, (SELECT c.at FROM sw_scans c WHERE c.sticker = s.id AND c.voided = 0 AND c.kind = 'part') at FROM sw_stickers s WHERE s.batch = ? AND s.jo = ? AND s.gone = 0 ORDER BY s.row_no`, batch, jo);
  if (!items.length) return null;
  items.sort((a, b) => Number(!!a.at) - Number(!!b.at) || natural(a.part, b.part)); // still to scan first
  const order = get('SELECT description FROM sw_orders WHERE batch = ? AND jo = ?', batch, jo);
  return { job: `${batch}-${jo}`, sku: items[0].sku, finish: items[0].finish, description: order?.description ?? '', total: items.length, done: items.filter((i) => i.at).length, packedAt: packedAt(batch, jo) ?? null, items };
}
export function showBox(job: unknown) {
  const j = parseJo(String(job ?? '')); const b = j && j.jos.length === 1 ? boxOf(j.batch, j.jos[0]) : null;
  if (!b) throw new AppError('JO not found.', 404);
  return b;
}
export function overview(wanted?: unknown) {
  const batches = all('SELECT batch, source, at FROM sw_batches ORDER BY at DESC');
  const batch = batches.find((b) => b.batch === String(wanted ?? ''))?.batch ?? batches[0]?.batch ?? null;
  const packed = new Map(all("SELECT jo, at FROM sw_scans WHERE kind = 'job' AND voided = 0 AND batch = ? AND station = ?", batch, PACKING).map((r) => [r.jo, r.at]));
  const names = new Map(all('SELECT jo, description FROM sw_orders WHERE batch = ?', batch).map((r) => [r.jo, r.description]));
  const orders = all(`SELECT s.jo, min(s.sku) sku, min(s.finish) finish, count(*) total, sum(${LIVE}) done FROM sw_stickers s WHERE s.batch = ? AND s.gone = 0 GROUP BY s.jo ORDER BY s.jo`, batch)
    .map((o) => ({ ...o, job: `${batch}-${o.jo}`, description: names.get(o.jo) ?? '', packedAt: packed.get(o.jo) ?? null, status: packed.has(o.jo) ? 'PACKED' : o.done ? 'PACKING' : 'WAITING' }));
  const have = new Set(orders.map((o: Row) => o.jo));
  return { batch, batches, orders, noStickers: [...names].filter(([jo]) => !have.has(jo)).map(([jo, description]) => ({ job: `${batch}-${jo}`, description })), issues: all('SELECT message FROM sw_issues WHERE batch = ? ORDER BY id', batch).map((i) => i.message as string) };
}

// ---------------------------------------------------------------- scanning
export interface SwAnswer { ok: boolean; warn?: boolean; title: string; message: string; fix?: string; box: string | null; scan?: number; done?: boolean }

export function scan(input: { code?: unknown; box?: unknown }): SwAnswer {
  const code = flat(input.code), here = parseJo(String(input.box ?? '')); const open = here && here.jos.length === 1 ? `${here.batch}-${here.jos[0]}` : null;
  const no = (message: string, fix: string, title = 'Stop'): SwAnswer => ({ ok: false, title, message, fix, box: open });
  if (!code) return no('Nothing was read.', 'Scan again.');
  return tx(() => {
    if (/^\d+\s*[-/ ]\s*B\s*\d+$/i.test(code)) return no(`${code} is a board label. It is for the beam saw.`, 'Scan the JO or a piece sticker.');
    const jo = readJo(code);
    if (jo) return openBox(jo, no);
    const q = parseSticker(code);
    if (!q) return no('Sticker not recognised. Nothing was saved.', 'Scan it again. If it keeps failing, reprint the sticker.');
    const its = `${q.batch}-${q.jos.join(',')}`; const what = `${q.name}, piece ${q.piece} of ${q.pieces}`;
    if (!open || !here) return no(`This is a piece of JO ${its}, but no box is open.`, `Scan JO ${its} first, or click it in the list. Then scan this piece again.`);
    if (q.batch !== here.batch || !q.jos.includes(here.jos[0])) return no(`${what}, is for JO ${its}. You are packing JO ${open}. It was not counted.`, `Take this piece out and keep it for JO ${its}.`, 'WRONG BOX');
    const copies = findStickers(q, code);
    if (!copies.length) return no(`${what} (${q.part}) is not in the sticker list of JO ${open}.`, 'Check the sticker. If it is newly printed, upload the latest Excel first.');
    const free = copies.find((c) => !c.at);
    if (!free) return { ok: true, warn: true, title: 'Already scanned', message: `${what} was already scanned. Nothing was changed.`, box: open };
    const nth = copies.indexOf(free); const notes: string[] = [];
    if (nth) notes.push(`This sticker was printed ${copies.length} times with the same text, so this counts as piece number ${nth + 1} with it. If you scanned the same piece twice, press Undo.`);
    if (rawKey(free.raw) !== rawKey(code)) notes.push('The sticker text is a little different from the list. Check that it is the right piece.');
    const id = save('part', here.batch, here.jos[0], code, notes.join(' '), free.id);
    const box = boxOf(here.batch, here.jos[0])!;
    if (box.done < box.total) return { ok: true, warn: !!notes.length, title: notes.length ? 'OK, but check' : 'OK', message: [`${what}. ${box.total - box.done} left.`, ...notes].join(' '), box: open, scan: id };
    if (!box.packedAt) save('job', here.batch, here.jos[0], open);
    return { ok: true, warn: !!notes.length, title: 'BOX COMPLETE', message: [`All ${box.total} piece(s) of JO ${open} are here. Pack it.`, ...notes].join(' '), box: null, scan: id, done: true };
  });
}
function openBox(jo: { batch: string; jos: number[] }, no: (m: string, f: string) => SwAnswer): SwAnswer {
  if (jo.jos.length > 1) return no('This label has more than one JO.', 'Scan one JO at a time.');
  const job = `${jo.batch}-${jo.jos[0]}`; const box = boxOf(jo.batch, jo.jos[0]);
  if (!box) {
    if (!get('SELECT 1 FROM sw_batches WHERE batch = ?', jo.batch)) return no(`Batch ${jo.batch} is not loaded.`, 'Check the number, or upload the Excel of this batch.');
    return no(`JO ${job} has no piece stickers in the batch ${jo.batch} file.`, 'Check the number, or upload the latest Excel.');
  }
  const left = box.total - box.done;
  if (box.packedAt && !left) return no(`JO ${job} is already packed.`, 'Move it out and scan the next JO.');
  if (box.packedAt) return { ok: true, warn: true, title: `Box open: ${job}`, message: `This JO was packed with ${left} piece(s) missing. Scan them now if you found them.`, box: job };
  return { ok: true, title: `Box open: ${job}`, message: box.done ? `${left} of ${box.total} pieces still to scan.` : `Now scan its ${box.total} piece(s).`, box: job };
}
type Sticker = NonNullable<ReturnType<typeof parseSticker>>;
function findStickers(q: Sticker, code: string) {
  const sql = `SELECT s.*, ${LIVE} at FROM sw_stickers s WHERE s.gone = 0 AND s.batch = ? AND `;
  const same = all(`${sql} s.raw_key = ? ORDER BY s.copy`, q.batch, rawKey(code));
  if (same.length || q.jos.length > 1) return same;
  // A reprint with slightly different text: the same product, JO, part and piece number.
  return all(`${sql} s.jo = ? AND s.part = ? AND s.piece = ? ORDER BY s.copy`, q.batch, q.jos[0], q.part, q.piece).filter((s) => skuKey(s.sku) === skuKey(q.sku) && s.pieces === q.pieces);
}
const save = (kind: 'part' | 'job', batch: string, jo: number, raw: string, note = '', sticker: number | null = null) =>
  Number(run('INSERT INTO sw_scans(at, station, kind, batch, jo, sticker, raw, note) VALUES(?,?,?,?,?,?,?,?)', now(), PACKING, kind, batch, jo, sticker, raw.slice(0, 300), note).lastInsertRowid);

/** Close a box although pieces are missing. The person has seen the list of missing pieces. */
export const packShort = (job: unknown): SwAnswer => tx(() => {
  const b = showBox(job); const jo = parseJo(b.job)!; const left = b.total - b.done;
  if (b.packedAt) throw new AppError('This JO is already packed.', 409);
  const id = save('job', jo.batch, jo.jos[0], b.job, left ? `Packed without ${left} piece(s)` : '');
  return { ok: true, warn: left > 0, title: left ? 'Packed, pieces missing' : 'BOX COMPLETE', message: left ? `JO ${b.job} is packed without ${left} of ${b.total} pieces.` : `JO ${b.job} is packed.`, box: null, scan: id, done: true };
});
/** Takes back one scan. The row stays, marked voided. Taking a piece out also reopens its box. */
export const undo = (scanId: unknown): SwAnswer => tx(() => {
  const s = get('SELECT * FROM sw_scans WHERE id = ? AND voided = 0', Number(scanId) || 0);
  if (!s) throw new AppError('This scan was already undone.', 409);
  run('UPDATE sw_scans SET voided = 1 WHERE id = ?', s.id);
  if (s.kind === 'part') run("UPDATE sw_scans SET voided = 1 WHERE kind = 'job' AND voided = 0 AND batch = ? AND jo = ?", s.batch, s.jo);
  return { ok: true, warn: true, title: 'Undone', message: s.kind === 'part' ? 'The last piece was taken back. Scan it again when it is in the box.' : `JO ${s.batch}-${s.jo} is open again.`, box: `${s.batch}-${s.jo}` };
});

// ---------------------------------------------------------------- the Excel file (SW Auto Expander)
const columns = (r: SheetRow) => new Map(Object.entries(r.cells).reverse().map(([c, t]) => [flat(t).toLowerCase(), c]));
/** Finds the title row in the first 15 rows. */
function table(rows: SheetRow[], must: string[]) {
  for (const [i, r] of rows.slice(0, 15).entries()) { const c = columns(r); if (must.every((m) => c.has(m))) return rows.slice(i + 1).map((x) => ({ no: x.no, get: (t: string) => flat(x.cells[c.get(t) ?? '']) })); }
  return null;
}
export function importFile(data: Buffer, source: string) {
  const book = readXlsx(data);
  const tab = (...names: string[]) => book.names.find((n) => names.includes(n.toLowerCase().replace(/\W/g, '')));
  const printTab = tab('printsheet', 'stickers', 'stickersheet');
  if (!printTab) throw new AppError('This file has no "Print sheet" tab. Upload the SW Auto Expander Excel.');
  const issues: string[] = []; const found: (Sticker & { row: number; board: string; raw: string; key: string; copy: number })[] = []; const copies = new Map<string, number>();
  for (const r of book.rows(printTab)) {
    const texts = Object.entries(r.cells).sort(([a], [b]) => b.length - a.length || (a < b ? 1 : -1)).map(([, t]) => t); // the QR text is the right-most column
    const raw = texts.find((t) => parseSticker(t)); const q = raw && parseSticker(raw);
    if (!raw || !q) { const odd = texts.find((t) => /\(\s*\d+\s*\/\s*\d+\s*\)/.test(t)); if (odd) issues.push(`Print sheet row ${r.no}: sticker text not understood, a scanner will not recognise it: "${flat(odd).slice(0, 120)}".`); continue; }
    if (q.jos.length > 1) { issues.push(`Print sheet row ${r.no}: this sticker is for more than one JO, so it cannot be packed. Left out.`); continue; }
    const key = rawKey(raw); const copy = (copies.get(key) ?? 0) + 1; copies.set(key, copy);
    found.push({ ...q, row: r.no, board: /^B\s*0*\d+$/i.test(flat(r.cells.A)) ? flat(r.cells.A).toUpperCase().replace(/^B\s*0*/, 'B') : '', raw: flat(raw), key, copy });
  }
  if (!found.length) throw new AppError('No sticker text was found in the "Print sheet" tab.');
  const votes = new Map<string, number>(); for (const f of found) votes.set(f.batch, (votes.get(f.batch) ?? 0) + 1);
  const batch = [...votes].sort((a, b) => b[1] - a[1])[0][0];
  for (const [b, n] of votes) if (b !== batch) issues.push(`${n} sticker(s) are for batch ${b}, not ${batch}. Left out.`);
  const stickers = found.filter((f) => f.batch === batch);

  const orders = new Map<number, { code: string; description: string }>();
  for (const name of book.names) {
    if (name === printTab || /expand/i.test(name)) continue;
    const t = table(book.rows(name), ['job order', 'sku description']); if (!t) continue;
    for (const r of t) { const m = /(\d+)\s*-\s*(\d+)\s*$/.exec(r.get('job order')); if (m && String(Number(m[1])) === batch) orders.set(Number(m[2]), { code: r.get('job order'), description: r.get('sku description') }); }
    break;
  }
  checkStickers(stickers, orders, issues);
  const listTab = tab('inputsheet', 'beamsaw', 'beamsawlist');
  const list = listTab && table(book.rows(listTab), ['jo', 'component complete name', 'qty']);
  if (list) checkList(list, stickers, batch, issues);

  return tx(() => {
    const had = new Map(all('SELECT id, raw_key, copy FROM sw_stickers WHERE batch = ?', batch).map((r) => [`${r.copy} ${r.raw_key}`, r.id]));
    run('UPDATE sw_stickers SET gone = 1 WHERE batch = ?', batch);
    for (const s of stickers) { // a sticker that is still there keeps its id, so its scans stay with it
      const v = [s.row, s.board, s.raw, s.sku, s.part, s.name, s.finish, s.jos[0], s.piece, s.pieces, s.size]; const id = had.get(`${s.copy} ${s.key}`);
      if (id) run('UPDATE sw_stickers SET row_no=?, board=?, raw=?, sku=?, part=?, name=?, finish=?, jo=?, piece=?, pieces=?, size=?, gone=0 WHERE id=?', ...v, id);
      else run('INSERT INTO sw_stickers(row_no, board, raw, sku, part, name, finish, jo, piece, pieces, size, batch, raw_key, copy) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)', ...v, batch, s.key, s.copy);
    }
    run('DELETE FROM sw_orders WHERE batch = ?', batch); for (const [jo, o] of orders) run('INSERT INTO sw_orders VALUES(?,?,?,?)', batch, jo, o.code, o.description);
    run('DELETE FROM sw_issues WHERE batch = ?', batch); for (const m of issues) run('INSERT INTO sw_issues(batch, message) VALUES(?,?)', batch, m);
    run('INSERT OR REPLACE INTO sw_batches VALUES(?,?,?)', batch, source.slice(0, 200), now());
    return { batch, stickers: stickers.length, jos: new Set(stickers.map((s) => s.jos[0])).size, issues: issues.length };
  });
}
const by = <T>(items: T[], key: (t: T) => string) => { const m = new Map<string, T[]>(); for (const i of items) { const k = key(i); m.set(k, [...(m.get(k) ?? []), i]); } return m; };
/** Stickers of one JO and part should be numbered 1/N to N/N, for one product, in the finish of the JO list. */
function checkStickers(stickers: (Sticker & { row: number })[], orders: Map<number, { description: string }>, issues: string[]) {
  for (const g of by(stickers, (s) => `${s.jos[0]}|${skuKey(s.sku)}|${s.part}`).values()) {
    const n = g.length; if (g.every((s) => s.pieces === n) && new Set(g.map((s) => s.piece)).size === n) continue;
    const twice = new Set(g.map((s) => s.piece)).size < n;
    issues.push(`JO ${g[0].batch}-${g[0].jos[0]}, ${g[0].sku}, part ${g[0].part} ${g[0].name}: ${n} stickers numbered ${g.map((s) => `${s.piece}/${s.pieces}`).join(', ')} (Print sheet rows ${g.map((s) => s.row).join(', ')}). They should be 1/${n} to ${n}/${n}.${twice ? ' Every piece is still counted, but reprint them so nobody is confused.' : ''}`);
  }
  for (const g of by(stickers, (s) => String(s.jos[0])).values()) {
    const job = `${g[0].batch}-${g[0].jos[0]}`; const names = [...new Map(g.map((s) => [skuKey(s.sku), s.sku])).values()];
    if (names.length > 1) issues.push(`JO ${job} has stickers of more than one product: ${names.join(', ')}.`);
    const o = orders.get(g[0].jos[0]); if (!o) { if (orders.size) issues.push(`JO ${job} has stickers but is not in the JO list.`); continue; }
    const want = /-\s*([A-Z]{2})\s*$/.exec(o.description)?.[1]; const other = [...new Set(g.map((s) => s.finish))].filter((f) => f && want && f !== want);
    if (other.length) issues.push(`JO ${job} is "${o.description}", but its stickers say ${other.join(', ')}.`);
  }
}
/** Pieces on the cutting list against stickers printed. Without this a box could look complete with a piece missing. */
function checkList(list: { no: number; get: (t: string) => string }[], stickers: Sticker[], batch: string, issues: string[]) {
  const group = new Map<number, string>(), need = new Map<string, number>(), have = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const r of list) {
    const full = r.get('component complete name'), jo = parseJo(r.get('jo')), qty = Number(r.get('qty')); if (!full && !r.get('jo')) continue;
    const m = /^(.+) (\S+)$/.exec(full);
    if (!m || !jo || !Number.isInteger(qty) || qty < 1) { issues.push(`Cutting list row ${r.no} was not understood, so its stickers could not be checked.`); continue; }
    if (jo.batch !== batch) continue;
    const label = `${batch}-${jo.jos.join(',')}`; for (const j of jo.jos) if (!group.has(j)) group.set(j, label);
    add(need, `${label}|${skuKey(m[1])}|${m[2].toUpperCase()}`, qty);
  }
  for (const s of stickers) add(have, `${group.get(s.jos[0]) ?? `${batch}-${s.jos[0]}`}|${skuKey(s.sku)}|${s.part}`, 1);
  for (const k of new Set([...need.keys(), ...have.keys()])) { const a = need.get(k) ?? 0, b = have.get(k) ?? 0; if (a !== b) { const [job, , part] = k.split('|'); issues.push(`JO ${job}, part ${part}: ${a} piece(s) on the cutting list, ${b} sticker(s) printed.`); } }
}
