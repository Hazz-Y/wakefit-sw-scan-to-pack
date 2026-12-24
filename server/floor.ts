/**
 * The shop floor: an order becomes pieces, and every piece walks through its machines step by step.
 *
 * Wood has no label at first. The first machine prints label 1. Each next machine scans the label (IN), gets a new label
 * that holds everything done so far and only the next machine, sticks it on after the work and scans it (OUT).
 * So a label destroyed by a machine does not matter: the piece is known from its IN scan, and the new label replaces it.
 */
import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { all, AppError, exec, get, now, run, tx, type Row } from './db.ts';
import { station, STATIONS, type Step } from './stations.ts';

exec(`
CREATE TABLE IF NOT EXISTS fl_orders(id INTEGER PRIMARY KEY AUTOINCREMENT, no TEXT NOT NULL UNIQUE, sku TEXT NOT NULL, qty INTEGER NOT NULL, demo INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fl_parts(id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES fl_orders(id), code TEXT NOT NULL, name TEXT NOT NULL, material TEXT NOT NULL, size TEXT NOT NULL, per_sku INTEGER NOT NULL, route TEXT NOT NULL);
-- step: the machine of the route the piece is going to, or is on. WAIT: not scanned there yet. WORK: scanned in. DONE: at packing.
CREATE TABLE IF NOT EXISTS fl_pieces(id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES fl_orders(id), part_id INTEGER NOT NULL REFERENCES fl_parts(id), nr INTEGER NOT NULL, step INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'WAIT' CHECK(state IN ('WAIT','WORK','DONE')), here TEXT NOT NULL, moved_at TEXT NOT NULL, remade INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS fl_pieces_here ON fl_pieces(here, state);
CREATE INDEX IF NOT EXISTS fl_pieces_part ON fl_pieces(part_id);
CREATE INDEX IF NOT EXISTS fl_pieces_order ON fl_pieces(order_id);
-- step here: how many machines are done when this label is on the piece (1 = after the first machine).
CREATE TABLE IF NOT EXISTS fl_labels(id INTEGER PRIMARY KEY AUTOINCREMENT, piece_id INTEGER NOT NULL REFERENCES fl_pieces(id), step INTEGER NOT NULL, token TEXT NOT NULL, at TEXT NOT NULL, prints INTEGER NOT NULL DEFAULT 1, void INTEGER NOT NULL DEFAULT 0);
CREATE UNIQUE INDEX IF NOT EXISTS fl_one_label ON fl_labels(piece_id, step) WHERE void = 0;
CREATE TABLE IF NOT EXISTS fl_log(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, order_id INTEGER, piece_id INTEGER, station TEXT NOT NULL, kind TEXT NOT NULL, ok INTEGER NOT NULL, text TEXT NOT NULL, fix TEXT);
CREATE INDEX IF NOT EXISTS fl_log_piece ON fl_log(piece_id);
CREATE INDEX IF NOT EXISTS fl_log_order ON fl_log(order_id);
CREATE INDEX IF NOT EXISTS fl_log_station ON fl_log(station, kind);`);

export interface Product { sku: string; parts: { code: string; name: string; material: string; size: string; qty: number; route: Step[] }[] }
export const PRODUCTS: Product[] = JSON.parse(readFileSync(join(import.meta.dirname, 'products.json'), 'utf8'));
const MAX_PIECES = 5000;
const nameOf = (id: string) => station(id)?.name ?? 'Master Admin';
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------- orders
export function createOrder(sku: unknown, qty: unknown, demo = false) {
  const p = PRODUCTS.find((x) => x.sku === sku); const n = Number(qty);
  if (!p) throw new AppError('Choose a product.');
  if (!Number.isInteger(n) || n < 1) throw new AppError('Enter a quantity of 1 or more.');
  const total = p.parts.reduce((a, x) => a + x.qty, 0) * n; if (total > MAX_PIECES) throw new AppError(`That is ${total} pieces. One order can have up to ${MAX_PIECES}. Use a smaller quantity.`);
  return tx(() => {
    const at = now(); const id = Number(run('INSERT INTO fl_orders(no, sku, qty, demo, at) VALUES(?,?,?,?,?)', `new-${randomInt(1e9)}`, p.sku, n, Number(demo), at).lastInsertRowid);
    const no = `${demo ? 'DEMO' : 'SW'}-${id}`; run('UPDATE fl_orders SET no = ? WHERE id = ?', no, id);
    for (const x of p.parts) {
      const route: Step[] = [...x.route, { station: 'PACK', work: '' }];
      const part = Number(run('INSERT INTO fl_parts(order_id, code, name, material, size, per_sku, route) VALUES(?,?,?,?,?,?,?)', id, x.code, x.name, x.material, x.size, x.qty, JSON.stringify(route)).lastInsertRowid);
      for (let i = 1; i <= x.qty * n; i++) run('INSERT INTO fl_pieces(order_id, part_id, nr, here, moved_at) VALUES(?,?,?,?,?)', id, part, i, route[0].station, at);
    }
    note({ order: id, station: 'ADMIN', kind: 'ORDER', text: `Order ${no} started: ${n} × ${p.sku}, ${total} pieces.` });
    return { id, no, pieces: total };
  });
}
export const deleteOrder = (id: number) => tx(() => {
  if (!get('SELECT 1 FROM fl_orders WHERE id = ?', id)) throw new AppError('Order not found.', 404);
  run('DELETE FROM fl_labels WHERE piece_id IN (SELECT id FROM fl_pieces WHERE order_id = ?)', id); for (const t of ['fl_log', 'fl_pieces', 'fl_parts']) run(`DELETE FROM ${t} WHERE order_id = ?`, id); run('DELETE FROM fl_orders WHERE id = ?', id);
});

// ---------------------------------------------------------------- one piece and its label
const PIECE = 'SELECT p.*, t.code, t.name, t.size, t.material, t.route, t.per_sku, o.no, o.sku, o.qty, o.demo, t.per_sku * o.qty total FROM fl_pieces p JOIN fl_parts t ON t.id = p.part_id JOIN fl_orders o ON o.id = p.order_id';
const piece = (id: number): Row | null => { const p = get(`${PIECE} WHERE p.id = ?`, id); return p ? { ...p, route: JSON.parse(p.route) as Step[] } : null; };
const mustPiece = (id: unknown) => { const p = piece(Number(id) || 0); if (!p) throw new AppError('Piece not found.', 404); return p; };
const called = (p: Row) => `${p.name} (${p.code}), piece ${p.nr} of ${p.total}, ${p.no}`;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0, 1: they are easily mixed up
const token = () => Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

export interface Label { code: string; qr: string; piece: number; order: string; sku: string; part: string; name: string; size: string; nr: number; total: number; done: { name: string; work: string }[]; next: { name: string; work: string }; step: number }
/** What is printed: everything done so far, and only the next machine. */
function face(p: Row, l: Row): Label {
  const route = p.route as Step[], done = route.slice(0, l.step).map((s) => ({ name: nameOf(s.station), work: s.work })), n = route[l.step], next = { name: nameOf(n.station), work: n.work };
  const safe = (t: string) => t.replace(/[|\s]+/g, ' ').trim();
  return {
    code: `${p.id}-${l.step}-${l.token}`, step: l.step, piece: p.id, order: p.no, sku: p.sku, part: p.code, name: p.name, size: p.size, nr: p.nr, total: p.total, done, next,
    qr: ['SW', p.id, l.step, l.token, `${p.no} ${p.code} ${safe(p.name)} ${p.nr}/${p.total}`, `DONE ${done.map((d) => d.name).join(', ')}`, `NEXT ${next.name}`].join('|'),
  };
}
const labelOf = (id: number, step: number) => get('SELECT * FROM fl_labels WHERE piece_id = ? AND step = ? AND void = 0', id, step);
function newLabel(p: Row, step: number) {
  run('INSERT INTO fl_labels(piece_id, step, token, at) VALUES(?,?,?,?)', p.id, step, token(), now());
  return face(p, labelOf(p.id, step)!);
}
/** The label that must be on the piece now, or that must be stuck on after the work. */
const current = (p: Row) => labelOf(p.id, p.state === 'WORK' ? p.step + 1 : p.step);
/** Reads the QR, or the short code under it typed by hand. */
function readCode(text: string) {
  const m = /^SW[^A-Z0-9]+(\d{1,9})[^A-Z0-9]+(\d{1,2})[^A-Z0-9]+([A-Z0-9]{5})(?![A-Z0-9])/i.exec(text) ?? /^(\d{1,9})\s*-\s*(\d{1,2})\s*-\s*([A-Z0-9]{5})$/i.exec(text);
  return m && { id: Number(m[1]), step: Number(m[2]), token: m[3].toUpperCase() };
}

interface Note { order?: number | null; piece?: number | null; station: string; kind: string; text: string; ok?: boolean; fix?: string }
const note = (n: Note) => { run('INSERT INTO fl_log(at, order_id, piece_id, station, kind, ok, text, fix) VALUES(?,?,?,?,?,?,?,?)', now(), n.order ?? null, n.piece ?? null, n.station, n.kind, Number(n.ok ?? true), n.text, n.fix ?? null); };
const move = (p: Row, step: number, state: string) => { p.step = step; p.state = state; p.here = p.route[step].station; run('UPDATE fl_pieces SET step = ?, state = ?, here = ?, moved_at = ? WHERE id = ?', step, state, p.here, now(), p.id); };

// ---------------------------------------------------------------- what a machine does
export interface Answer { ok: boolean; warn?: boolean; title: string; message: string; fix?: string; labels?: Label[]; piece?: number; part?: ReturnType<typeof seen> }
/** The piece that was scanned, so that the screen can show its picture. */
const seen = (p: Row) => ({ sku: p.sku as string, code: p.code as string, name: p.name as string, size: p.size as string, material: p.material as string, nr: p.nr as number, total: p.total as number, no: p.no as string });

/** First machine: the wood has no label yet, so the person says what was made and gets its first labels. */
export function makeLabels(here: string, partId: unknown, count: unknown): Answer {
  const n = Number(count); if (!Number.isInteger(n) || n < 1 || n > 200) throw new AppError('Enter a quantity from 1 to 200.');
  return tx(() => {
    const ids = all("SELECT id FROM fl_pieces WHERE part_id = ? AND here = ? AND step = 0 AND state = 'WAIT' ORDER BY nr LIMIT ?", Number(partId) || 0, here, n);
    if (!ids.length) throw new AppError('No more pieces of this part are needed.', 409);
    if (ids.length < n) throw new AppError(`Only ${ids.length} more needed.`, 409);
    const labels = ids.map(({ id }) => {
      const p = piece(id)!; move(p, 0, 'WORK'); const l = newLabel(p, 1);
      note({ order: p.order_id, piece: id, station: here, kind: 'IN', text: `Started from raw wood. Label 1 printed.` }); return l;
    });
    return { ok: true, title: plural(n, 'new label'), message: `${labels[0].name}. After the work, stick each label on its piece and scan it.`, labels, part: seen(piece(ids[0].id)!) };
  });
}

export function scan(here: string, raw: unknown): Answer {
  const text = String(raw ?? '').trim(); const at = nameOf(here);
  const plain = (message: string, fix: string): Answer => { note({ station: here, kind: 'STOP', ok: false, text: message, fix }); return { ok: false, title: 'Stop', message, fix }; };
  if (!text) return { ok: false, title: 'Stop', message: 'Nothing was read.', fix: 'Scan again.' };
  let part: Answer['part']; const answer = tx((): Answer => {
    const c = readCode(text); const p = c && piece(c.id);
    const l = p && get('SELECT * FROM fl_labels WHERE piece_id = ? AND step = ? AND token = ?', c.id, c.step, c.token);
    if (!c || !p || !l) return plain('This is not a piece label of this system.', 'Scan the QR on the newest label of the piece.');
    part = seen(p);
    const route = p.route as Step[];
    const stop = (title: string, message: string, fix: string): Answer => { note({ order: p.order_id, piece: p.id, station: here, kind: 'STOP', ok: false, text: message, fix }); return { ok: false, title, message, fix, piece: p.id }; };
    if (l.void) return stop('Stop', 'This label was cancelled. The piece was reported lost or damaged.', 'Keep this piece aside. A new one is being made.');
    if (p.state === 'DONE') return stop('Stop', 'This piece has already reached the packing line.', 'Scan the next piece.');

    const newest = p.state === 'WORK' ? p.step + 1 : p.step; const on = nameOf(p.here);
    if (l.step < newest) {
      if (p.state === 'WORK' && l.step === p.step && p.here === here) return stop('Already in', `This piece is already on ${at}.`, 'Do the work, stick the NEW label on it and scan the new label.');
      return stop('Old label', `This is an old label (step ${l.step}). The piece already has label ${newest}.`, p.state === 'WORK' ? `The piece is on ${on}. Its new label must be stuck on there.` : `Remove the old label and scan the newest one. Lost? Print it again on ${on} from "Coming here".`);
    }
    if (p.state === 'WORK') {
      const next = route[p.step + 1];
      if (p.here === here) { // OUT: the new label is on the piece
        out(p, here, false);
        return { ok: true, title: 'Done', message: `${called(p)}. Send it to ${nameOf(next.station).toUpperCase()}.`, piece: p.id };
      }
      if (next.station !== here) return stop('Wrong machine', `${called(p)} is still on ${on}. After that it goes to ${nameOf(next.station)}.`, `Take it back to ${on} and scan the new label there.`);
      out(p, p.here, true); // the new label is on it, so that work is finished: only the OUT scan was missed
      const r = arrive(p, here); return { ...r, warn: true, message: `${r.message} (The OUT scan was missed on ${on}. It is closed now.)` };
    }
    if (p.here !== here && p.step > 0 && route[p.step - 1].station === here) return { ok: true, warn: true, title: 'Already done here', message: `${called(p)}. Send it to ${on.toUpperCase()}.`, piece: p.id };
    if (p.here !== here) return stop('Wrong machine', `${called(p)} must go to ${on}, not ${at}.`, `Send it to ${on}.`);
    return arrive(p, here);
  });
  return part ? { ...answer, part } : answer;
}
function out(p: Row, at: string, missed: boolean) {
  const next = p.route[p.step + 1] as Step;
  note({ order: p.order_id, piece: p.id, station: at, kind: 'OUT', ok: !missed, text: missed ? `The OUT scan was missed on ${nameOf(at)}. It was closed by the next machine.` : `Work done, label ${p.step + 1} is on. Next: ${nameOf(next.station)}.`, fix: missed ? 'After the work, always scan the new label.' : undefined });
  move(p, p.step + 1, 'WAIT');
}
function arrive(p: Row, here: string): Answer {
  if (here === 'PACK') {
    move(p, p.step, 'DONE'); note({ order: p.order_id, piece: p.id, station: here, kind: 'PACK', text: 'Reached the packing line.' });
    const left = get("SELECT count(*) n FROM fl_pieces WHERE order_id = ? AND state <> 'DONE'", p.order_id)!.n;
    if (!left) note({ order: p.order_id, station: here, kind: 'ORDER', text: `Order ${p.no} is complete: all ${get('SELECT count(*) n FROM fl_pieces WHERE order_id = ?', p.order_id)!.n} pieces are at the packing line.` });
    return { ok: true, title: left ? 'At packing' : 'ORDER COMPLETE', message: left ? `${called(p)}. ${plural(left, 'piece')} of this order still to come.` : `All pieces of ${p.no} are here. Pack it.`, piece: p.id };
  }
  const work = p.route[p.step].work; move(p, p.step, 'WORK'); const label = newLabel(p, p.step + 1);
  note({ order: p.order_id, piece: p.id, station: here, kind: 'IN', text: `Scanned in. Label ${p.step + 1} printed.` });
  return { ok: true, title: 'IN', message: `${called(p)}. Do: ${work}. Then stick the new label on and scan it.`, labels: [label], piece: p.id };
}
const mayTouch = (p: Row, here: string | null) => { if (here && p.here !== here) throw new AppError('This piece is not at your machine.', 403); };
/** The label was lost or is not readable: the same label again. */
export const reprint = (here: string | null, id: unknown): Label => tx(() => {
  const p = mustPiece(id); mayTouch(p, here); const l = current(p); if (!l || p.state === 'DONE') throw new AppError('This piece has no label to print now.', 409);
  run('UPDATE fl_labels SET prints = prints + 1 WHERE id = ?', l.id); note({ order: p.order_id, piece: p.id, station: here ?? 'ADMIN', kind: 'PRINT', text: `Label ${l.step} printed again.` });
  return face(p, l);
});
/** Lost or damaged: its labels stop working and the piece is made again from the first machine. */
export const remake = (here: string | null, id: unknown, why: unknown): Answer => tx(() => {
  const p = mustPiece(id); mayTouch(p, here); const lost = why === 'lost';
  if (p.state === 'DONE' || (p.step === 0 && p.state === 'WAIT')) throw new AppError('This piece cannot be made again now.', 409);
  const where = p.state === 'WORK' ? `on ${nameOf(p.here)}` : `between ${nameOf(p.route[p.step - 1].station)} and ${nameOf(p.here)}`;
  note({ order: p.order_id, piece: p.id, station: p.here, kind: 'LOSS', ok: false, text: `${lost ? 'Lost' : 'Damaged'} ${where}. It is being made again.`, fix: `${nameOf(p.route[0].station)} makes a new one.` });
  run('UPDATE fl_labels SET void = 1 WHERE piece_id = ?', p.id); run('UPDATE fl_pieces SET remade = remade + 1 WHERE id = ?', p.id); move(p, 0, 'WAIT');
  return { ok: true, warn: true, title: lost ? 'Marked lost' : 'Marked damaged', message: `${called(p)} was ${lost ? 'lost' : 'damaged'} ${where}. A new one is on the list of ${nameOf(p.here)}.`, piece: p.id };
});

// ---------------------------------------------------------------- what the screens show
/** One machine: what to make from raw wood, what is on it now, what is coming. Only the admin gets the label codes: a machine must scan the real label. */
export function machine(id: string, admin: boolean) {
  const s = station(id); if (!s) throw new AppError('Machine not found.', 404);
  const steps = (r: Row) => { const { route, ...x } = r; return { ...x, work: (JSON.parse(route) as Step[])[r.step].work }; };
  const total = (sql: string) => get(sql, id)!.n as number;
  return {
    id, name: s.name,
    make: all(`SELECT t.id part, t.code, t.name, t.size, t.material, t.route, o.no, o.sku, o.demo, 0 step, count(*) n FROM fl_pieces p JOIN fl_parts t ON t.id = p.part_id JOIN fl_orders o ON o.id = p.order_id WHERE p.here = ? AND p.state = 'WAIT' AND p.step = 0 GROUP BY t.id ORDER BY o.id, t.id`, id).map(steps),
    working: all(`${PIECE} WHERE p.here = ? AND p.state = 'WORK' ORDER BY p.moved_at LIMIT 200`, id).map((r) => { const p: Row = { ...r, route: JSON.parse(r.route) }; return { id: p.id, sku: p.sku, code: p.code, name: p.name, size: p.size, nr: p.nr, total: p.total, no: p.no, demo: p.demo, work: p.route[p.step].work, since: p.moved_at, next: nameOf(p.route[p.step + 1].station), label: admin ? face(p, current(p)!) : null }; }),
    coming: all(`${PIECE} WHERE p.here = ? AND p.state = 'WAIT' AND p.step > 0 ORDER BY p.moved_at LIMIT 200`, id).map((r) => { const route = JSON.parse(r.route) as Step[]; return { id: r.id, sku: r.sku, code: r.code, name: r.name, size: r.size, nr: r.nr, total: r.total, no: r.no, demo: r.demo, work: route[r.step].work, since: r.moved_at, from: nameOf(route[r.step - 1].station), label: admin ? face({ ...r, route }, labelOf(r.id, r.step)!) : null }; }),
    counts: { make: total("SELECT count(*) n FROM fl_pieces WHERE here = ? AND state = 'WAIT' AND step = 0"), working: total("SELECT count(*) n FROM fl_pieces WHERE here = ? AND state = 'WORK'"), coming: total("SELECT count(*) n FROM fl_pieces WHERE here = ? AND state = 'WAIT' AND step > 0"), done: doneToday().get(id) ?? 0 },
    orders: id === 'PACK' ? orders().filter((o) => o.done < o.total) : [],
  };
}
const midnight = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };
const doneToday = () => new Map(all("SELECT station, count(*) n FROM fl_log WHERE kind IN ('OUT','PACK') AND at >= ? GROUP BY station", midnight()).map((r) => [r.station as string, r.n as number]));

export const orders = () => all(`SELECT o.*, count(p.id) total, sum(p.state = 'DONE') done, sum(p.step > 0 OR p.state <> 'WAIT') started, sum(p.remade) remade, max(p.moved_at) last FROM fl_orders o JOIN fl_pieces p ON p.order_id = o.id GROUP BY o.id ORDER BY o.id DESC`);
/** Every part of an order with the count at every machine of its route. */
export function order(id: number) {
  const o = orders().find((x) => x.id === id); if (!o) throw new AppError('Order not found.', 404);
  const at = all('SELECT part_id, step, state, count(*) n FROM fl_pieces WHERE order_id = ? GROUP BY part_id, step, state', id);
  const parts = all('SELECT * FROM fl_parts WHERE order_id = ? ORDER BY id', id).map((t) => {
    const mine = at.filter((a) => a.part_id === t.id), total = t.per_sku * o.qty; const sum = (f: (a: Row) => boolean) => mine.filter(f).reduce((n, a) => n + a.n, 0);
    const route = (JSON.parse(t.route) as Step[]).map((s, i) => ({ ...s, name: nameOf(s.station), waiting: sum((a) => a.step === i && a.state === 'WAIT'), working: sum((a) => a.step === i && a.state === 'WORK'), passed: sum((a) => a.step > i || (a.step === i && a.state === 'DONE')) }));
    return { id: t.id, code: t.code, name: t.name, material: t.material, size: t.size, perSku: t.per_sku, total, done: sum((a) => a.state === 'DONE'), route };
  });
  return { ...o, parts, sets: Math.min(...parts.map((p) => Math.floor(p.done / p.perSku))) };
}
const brief = (r: Row) => { const route = JSON.parse(r.route) as Step[]; return { id: r.id, order: r.order_id, no: r.no, sku: r.sku, demo: r.demo, code: r.code, name: r.name, nr: r.nr, total: r.total, step: r.step, steps: route.length, state: r.state, here: r.here, hereName: nameOf(r.here), size: r.size, from: r.step ? nameOf(route[r.step - 1].station) : 'Wood Store', since: r.moved_at, remade: r.remade }; };
/** Finds pieces by label, order number, part code, part name or product. No text: the ones that have not moved for longest. */
export function find(q: { text?: unknown; station?: unknown; part?: unknown }) {
  const text = String(q.text ?? '').trim(); const c = readCode(text);
  if (c) { const p = get(`${PIECE} WHERE p.id = ?`, c.id); return p ? [brief(p)] : []; }
  const where = ['1 = 1'], args: any[] = [];
  if (text) { where.push("(o.no || ' ' || t.code || ' ' || t.name || ' ' || o.sku) LIKE ? ESCAPE '\\'"); args.push(`%${text.replace(/[\\%_]/g, '\\$&').replace(/\s+/g, '%')}%`); }
  if (q.station) { where.push('p.here = ?'); args.push(String(q.station)); }
  if (q.part) { where.push('p.part_id = ?'); args.push(Number(q.part) || 0); }
  if (!text && !q.part) where.push("p.state <> 'DONE' AND (p.step > 0 OR p.state = 'WORK')"); // on the floor now
  return all(`${PIECE} WHERE ${where.join(' AND ')} ORDER BY p.state = 'DONE', p.step = 0 AND p.state = 'WAIT', p.moved_at LIMIT 300`, ...args).map(brief);
}
/** The life of one piece: its route, its labels and every scan. */
export function history(id: unknown) {
  const p = mustPiece(id); const b = brief({ ...p, route: JSON.stringify(p.route) }); const l = p.state === 'DONE' ? undefined : current(p);
  const log = all('SELECT id, at, station, kind, ok, text, fix FROM fl_log WHERE piece_id = ? ORDER BY id', p.id).map((x) => ({ ...x, name: nameOf(x.station) }));
  return { ...b, size: p.size, material: p.material, label: l ? face(p, l) : null, route: (p.route as Step[]).map((s, i) => ({ ...s, name: nameOf(s.station), state: i < p.step || p.state === 'DONE' ? 'DONE' : i > p.step ? 'NEXT' : p.state })), log };
}
export function counts() {
  const n = all("SELECT here, state, step > 0 labelled, count(*) n FROM fl_pieces WHERE state <> 'DONE' GROUP BY here, state, labelled"); const done = doneToday();
  const count = (id: string, f: (r: Row) => boolean) => n.filter((r) => r.here === id && f(r)).reduce((a, r) => a + r.n, 0);
  const loss = new Map(all("SELECT station, count(*) n FROM fl_log WHERE kind = 'LOSS' GROUP BY station").map((r) => [r.station, r.n]));
  return STATIONS.map((s) => ({ id: s.id, name: s.name, make: count(s.id, (r) => r.state === 'WAIT' && !r.labelled), coming: count(s.id, (r) => r.state === 'WAIT' && !!r.labelled), working: count(s.id, (r) => r.state === 'WORK'), done: done.get(s.id) ?? 0, loss: loss.get(s.id) ?? 0 }));
}
/** Where pieces were lost or damaged, newest first. */
export const losses = () => all("SELECT l.id, l.at, l.station, l.text, l.piece_id piece, t.name part, t.code, o.no FROM fl_log l LEFT JOIN fl_pieces p ON p.id = l.piece_id LEFT JOIN fl_parts t ON t.id = p.part_id LEFT JOIN fl_orders o ON o.id = l.order_id WHERE l.kind = 'LOSS' ORDER BY l.id DESC LIMIT 200").map((l) => ({ ...l, name: nameOf(l.station) }));
const news = (where: string, n: number) => all(`SELECT l.id, l.at, l.station, l.kind, l.ok, l.text, l.fix, l.piece_id piece, t.name part, o.no FROM fl_log l LEFT JOIN fl_pieces p ON p.id = l.piece_id LEFT JOIN fl_parts t ON t.id = p.part_id LEFT JOIN fl_orders o ON o.id = l.order_id ${where} ORDER BY l.id DESC LIMIT ${n}`).map((f) => ({ ...f, name: nameOf(f.station) }));
/** Everything the live map needs. Pieces that are still raw wood are only counted. */
export function live() {
  const recent = new Date(Date.now() - 20_000).toISOString();
  return {
    stations: counts(),
    pieces: all(`SELECT p.id, p.order_id o, p.step s, p.state st, p.here h, t.name n, t.code c, t.route FROM fl_pieces p JOIN fl_parts t ON t.id = p.part_id WHERE (p.state = 'WORK') OR (p.state = 'WAIT' AND p.step > 0) OR (p.state = 'DONE' AND p.moved_at > ?) ORDER BY p.moved_at DESC LIMIT 1500`, recent)
      .map(({ route, ...p }) => ({ ...p, from: p.s ? (JSON.parse(route) as Step[])[p.s - 1].station : null })),
    orders: orders().filter((o) => o.done < o.total || o.last > recent).slice(0, 12).reverse(),
    feed: news('', 40), problems: news('WHERE l.ok = 0', 40),
  };
}
