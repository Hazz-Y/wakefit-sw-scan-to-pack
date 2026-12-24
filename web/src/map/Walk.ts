/** Where every piece is and how it moves. The flat map and the 3D map both draw from this. */
import { CONVEYOR, slots, SPOTS, STORE, way, type Point } from './layout';

export interface MapPiece { id: number; o: number; s: number; st: 'WAIT' | 'WORK' | 'DONE'; h: string; n: string; c: string; from: string | null }
/** high: height above the floor. walk: on a trolley, on its way. turn: direction of travel. */
export interface Dot { at: Point; high: number; walk: boolean; turn: number; key: string; place: string; slot: number; piece: MapPiece; move?: { path: Point[]; highs: number[]; far: number[]; t0: number; ms: number }; bye?: number; left: number }

const PITCH = 8, CART = 5, BELT = 10.5, PALLET = 2.6;
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const PLACE = new Map(Object.entries(SPOTS).flatMap(([id, s]) => [[`${id} WAIT`, slots(s.queue, PITCH, s.queue.length > 1 && id === 'SA')], [`${id} WORK`, slots(s.on, PITCH, true)], [`${id} DONE`, slots(s.on, PITCH, false)]] as [string, Point[]][]));

export abstract class Walk<D extends Dot = Dot> {
  readonly dots = new Map<number, D>(); private taken = new Map<string, (number | undefined)[]>(); private first = true;
  protected abstract create(d: Dot): D;
  protected abstract moved(d: D): void;
  protected abstract gone(d: D): void;
  protected lost(_d: D) {}

  clear() { this.dots.clear(); this.taken.clear(); this.first = true; }
  piece(id: number) { return this.dots.get(id)?.piece; }

  /** Each piece keeps its rest place until it leaves, so the others do not jump around. When a place is full, pieces lie on top of each other. */
  private seat(d: Dot, place: string): { to: Point; high: number } {
    this.leave(d); const seats = this.taken.get(place) ?? []; this.taken.set(place, seats); let i = seats.findIndex((x) => x === undefined); if (i < 0) i = seats.length;
    seats[i] = d.piece.id; d.place = place; d.slot = i; const all = PLACE.get(place) ?? [STORE]; const base = d.piece.st === 'WORK' ? SPOTS[d.piece.h]?.table ?? 11 : PALLET;
    return { to: all[i % all.length], high: base + Math.min(6, Math.floor(i / all.length)) * 3 };
  }
  private leave(d: Dot) { const seats = this.taken.get(d.place); if (seats && seats[d.slot] === d.piece.id) seats[d.slot] = undefined; }

  protected sync(pieces: MapPiece[], travel: number) {
    const now = performance.now(), live = new Set<number>(), calm = still() || this.first;
    for (const p of [...pieces].reverse()) { // oldest first, so they get the first places
      live.add(p.id); const key = `${p.h} ${p.st} ${p.s}`; let d = this.dots.get(p.id); const fresh = !d;
      if (!d) { d = this.create({ at: STORE, high: PALLET, walk: false, turn: 0, key: '', place: '', slot: 0, piece: p, left: 1 }); this.dots.set(p.id, d); }
      const was = d.piece; d.piece = p; d.bye = undefined; d.left = 1; if (d.key === key) continue;
      d.key = key; const { to, high } = this.seat(d, `${p.h} ${p.st}`);
      if (calm || (fresh && !(p.st === 'WORK' && p.s === 0))) { d.move = undefined; d.at = to; d.high = high; d.walk = false; d.turn = 0; this.moved(d); continue; }
      if (fresh) this.go(d, way(STORE, to), high, Math.min(travel * 0.6, 2500), now); // raw wood from the store to its first machine
      else if (p.st === 'DONE') { const walk = was.st === 'WAIT' ? [d.at] : way(d.at, CONVEYOR[0]).slice(0, -1); this.go(d, [...walk, ...CONVEYOR, to], high, 3200, now, walk.length); }
      else if (was.h === p.h) this.go(d, [d.at, to], high, 500, now);
      else this.go(d, way(d.at, to), high, travel * 0.9, now);
    }
    for (const [id, d] of this.dots) if (!live.has(id) && d.bye === undefined) { this.leave(d); d.bye = now; if (d.piece.st !== 'DONE') this.lost(d); } // lost or damaged: red, then gone
    this.first = false;
  }
  private go(d: Dot, path: Point[], high: number, ms: number, t0: number, belt = Infinity) {
    const far = [0]; for (let i = 1; i < path.length; i++) far.push(far[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    const highs = path.map((_, i) => (i === 0 ? d.high : i === path.length - 1 ? high : i >= belt ? BELT : CART)); d.move = { path, highs, far, t0, ms };
  }
  /** One frame. Returns whether anything still moves. */
  step(now: number): boolean {
    let busy = false;
    for (const [id, d] of this.dots) {
      if (d.move) {
        const { path, highs, far, t0, ms } = d.move, x = Math.max(0, Math.min(1, (now - t0) / ms)), t = x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) ** 2, at = t * far[far.length - 1];
        let i = 1; while (i < far.length - 1 && far[i] < at) i++; const f = (at - far[i - 1]) / (far[i] - far[i - 1] || 1), [a, b] = [path[i - 1], path[i]];
        if (x === 1) { d.at = path[path.length - 1]; d.high = highs[highs.length - 1]; d.walk = false; d.turn = 0; d.move = undefined; }
        else { d.at = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; d.high = highs[i - 1] + (highs[i] - highs[i - 1]) * f; d.walk = path.length > 2 && d.high <= CART + 0.6 && x > 0.02; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1) d.turn = Math.atan2(b[1] - a[1], b[0] - a[0]); busy = true; }
        this.moved(d);
      }
      if (d.bye !== undefined) { d.left = 1 - (now - d.bye) / 1000; if (d.left <= 0) { this.gone(d); this.dots.delete(id); } else { this.moved(d); busy = true; } }
    }
    return busy;
  }
}
