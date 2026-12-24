/** The simulation: pretend workers who make, scan and carry demo pieces. They use exactly the same rules as real people. */
import { all, get, run, type Row } from './db.ts';
import { createOrder, deleteOrder, makeLabels, PRODUCTS, remake, scan } from './floor.ts';
import { station, STATIONS, type Step } from './stations.ts';

/** How many pieces a machine area works on at the same time. */
const PLACES: Record<string, number> = { SA: 8, HR: 5, PACK: 4, BACCI: 3, KDT: 3, ROVER: 2, PS: 2, VTAP: 2, LATHE: 2, PADE: 2, DMS: 2 };
const SPEED: Record<string, { travel: number; work: number }> = { slow: { travel: 9000, work: 9000 }, normal: { travel: 5000, work: 5000 }, fast: { travel: 2200, work: 1800 } };
const MAX_OPEN = 85; // pieces not yet at packing, before another demo order is started
const MAX_ORDERS = 3; // each has its own colour on the map
const KEEP = 3; // finished demo orders to keep
const TICK = 400;

let running = false, speed = 'normal', timer: NodeJS.Timeout | undefined, seen = Date.now(), changed = () => {};
const byHand = new Set<string>(); // machines a person works on: the simulation leaves them alone
const slips = new Set<string>(); // mistakes already made, so each happens once
let nextSku = 0;
/** The products that use the most machines come first. */
const PLAY = [3, 5, 4, 1, 0, 2].map((i) => PRODUCTS[i]?.sku ?? PRODUCTS[0].sku);

export const onChange = (fn: () => void) => { changed = fn; };
export const watched = () => { seen = Date.now(); };
export const state = () => ({ running, speed, travel: SPEED[speed].travel, byHand: [...byHand] });
export function control(b: { action?: unknown; speed?: unknown; station?: unknown; byHand?: unknown }) {
  if (typeof b.speed === 'string' && b.speed in SPEED) speed = b.speed;
  if (typeof b.station === 'string' && station(b.station)) { if (b.byHand) byHand.add(b.station); else byHand.delete(b.station); }
  if (b.action === 'start') { running = true; watched(); clearInterval(timer); timer = setInterval(tick, TICK); timer.unref?.(); tick(); }
  if (b.action === 'pause' || b.action === 'reset') stop();
  if (b.action === 'reset') { for (const o of all('SELECT id FROM fl_orders WHERE demo = 1')) deleteOrder(o.id); slips.clear(); byHand.clear(); nextSku = 0; }
}
function stop() { running = false; clearInterval(timer); }

/** A mistake that people really make, once per piece, so the screen can show its reason and solution. */
const slip = (p: Row, kind: string, every: number, at: number) => { const k = `${p.id} ${kind}`; if (p.id % every !== at || slips.has(k)) return false; slips.add(k); return true; };
const code = (p: Row, step: number) => { const l = get('SELECT token FROM fl_labels WHERE piece_id = ? AND step = ? AND void = 0', p.id, step); return l ? `${p.id}-${step}-${l.token}` : ''; };

export function tick(at = Date.now()) {
  if (Date.now() - seen > 60_000) { stop(); changed(); return; } // nobody is watching
  const { travel, work } = SPEED[speed]; let moved = false;
  const list = all("SELECT p.*, t.route FROM fl_pieces p JOIN fl_parts t ON t.id = p.part_id JOIN fl_orders o ON o.id = p.order_id WHERE o.demo = 1 AND p.state <> 'DONE' ORDER BY p.moved_at, p.id").map((p) => ({ ...p, route: JSON.parse(p.route) as Step[], age: at - Date.parse(p.moved_at) })) as Row[];
  if (list.length < MAX_OPEN && new Set(list.map((p) => p.order_id)).size < MAX_ORDERS) { createOrder(PLAY[nextSku++ % PLAY.length], 1, true); tidy(); moved = true; }
  for (const s of STATIONS) {
    if (byHand.has(s.id)) continue;
    const here = list.filter((p) => p.here === s.id), on = here.filter((p) => p.state === 'WORK'); let busy = on.length;
    for (const p of on) {
      if (p.age < work * (0.7 + (p.id % 7) / 10)) continue; // not every piece takes equally long
      moved = true;
      if (slip(p, 'damage', 53, 11)) { remake(s.id, p.id, 'damaged'); busy--; continue; }
      if (p.step > 0 && slip(p, 'old', 31, 7)) { scan(s.id, code(p, p.step)); continue; }
      if (!byHand.has(p.route[p.step + 1].station) && slip(p, 'missed', 37, 9)) { scan(p.route[p.step + 1].station, code(p, p.step + 1)); busy--; continue; }
      scan(s.id, code(p, p.step + 1)); busy--;
    }
    const free = () => busy < (PLACES[s.id] ?? 1);
    for (const p of here.filter((x) => x.state === 'WAIT' && x.step > 0 && x.age > travel)) {
      if (!free()) break; moved = true;
      if (slip(p, 'wrong', 23, 5)) { const other = STATIONS.find((x) => x.id !== s.id && x.id !== 'PACK' && !p.route.some((r: Step) => r.station === x.id))!; scan(other.id, code(p, p.step)); continue; }
      scan(s.id, code(p, p.step)); if (s.id !== 'PACK') busy++;
    }
    const raw = here.find((x) => x.state === 'WAIT' && x.step === 0); if (raw && free()) { makeLabels(s.id, raw.part_id, 1); moved = true; }
  }
  if (moved) changed();
}
function tidy() {
  const done = all("SELECT o.id FROM fl_orders o WHERE o.demo = 1 AND NOT EXISTS(SELECT 1 FROM fl_pieces p WHERE p.order_id = o.id AND p.state <> 'DONE') ORDER BY o.id DESC");
  for (const o of done.slice(KEEP)) deleteOrder(o.id);
  run("DELETE FROM fl_log WHERE order_id IS NULL AND piece_id IS NULL AND station <> 'ADMIN' AND id < (SELECT max(id) - 5000 FROM fl_log)");
}
