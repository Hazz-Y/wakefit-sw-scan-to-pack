/** The whole products, put together from the same components (x to the right, y up, z to the front, mm). */
import { dims, flat, loft, matOf, post, rect, shape, type Part, type Solid, type V2, type V3 } from './shapes.ts';

export interface Product { sku: string; parts: Part[] }
/** One body in the room. own: the same triangles before it was turned, so that the grain follows the piece. */
export interface Body { tris: number[]; own: number[]; mat: string; seed: number }
type Axis = '+x' | '-x' | '+y' | '-y' | '+z' | '-z';
const AXIS: Record<Axis, V3> = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The grain follows the length of the cutlist, but the long side of a top that is written the other way round. */
const crosswise = (p: Part) => { const [l, w] = dims(p); return w > l * 1.4; };
/** Turns a piece: where its length points, where its width points, and where its middle is. */
function put(s: Solid, at: V3, len: V3, wide: V3, seed: number, across = false): Body {
  const up = cross(len, wide), tris: number[] = []; for (let i = 0; i < s.tris.length; i += 3) for (let k = 0; k < 3; k++) tris.push(at[k] + s.tris[i] * len[k] + s.tris[i + 1] * wide[k] + s.tris[i + 2] * up[k]);
  return { tris, own: across ? s.tris.map((v, i) => (i % 3 === 0 ? s.tris[i + 1] : i % 3 === 1 ? -s.tris[i - 1] : v)) : s.tris, mat: s.mat, seed };
}
/** A component alone, lying flat. */
export const single = (p: Part, e = 1, short = 0): Body[] => shape(p, e, short).map((s, i) => put(s, [0, 0, 0], ...(/BEADING/i.test(p.name) ? [AXIS['-x'], AXIS['+z']] as const : [AXIS['+x'], AXIS['-z']] as const), // the shaped side of a beading to the front
  i * 7 + p.code.length + p.code.charCodeAt(p.code.length - 1), crosswise(p)));

/** loose: with the stool that stands beside the table. */
export function product(x: Product, e = 1, loose = true): Body[] | null {
  const build = Object.entries(BUILD).find(([k]) => x.sku.startsWith(k))?.[1]; if (!build) return null;
  const out: Body[] = []; let seed = 1; const part = (c: string) => { const p = x.parts.find((q) => q.code === c); if (!p) throw new Error(`${x.sku}: part ${c} is gone`); return p; };
  build({
    d: (c) => dims(part(c)),
    add: (c, at, len, wide) => { for (const s of shape(part(c), e)) if (s.mat !== 'hole' && s.mat !== 'inside') out.push(put(s, at, AXIS[len], AXIS[wide], seed, crosswise(part(c)))); seed++; },
    raw: (tris, mat, at = [0, 0, 0], len = AXIS['+x'], wide = AXIS['+y']) => { out.push(put({ tris, mat }, at, len, wide, seed++)); },
    mat: (c) => matOf(part(c)), e, loose,
  });
  return out;
}
interface Bench { d: (code: string) => V3; add: (code: string, at: V3, len: Axis, wide: Axis) => void; raw: (tris: number[], mat: string, at?: V3, len?: V3, wide?: V3) => void; mat: (code: string) => string; e: number; loose: boolean }

/** Something soft: a cushion, a mattress, a pillow. */
function soft(l: number, w: number, t: number, r: number): number[] {
  const corner = Math.min(r * 1.6, l / 3, w / 3), n = 7; const p: V2[] = [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], q) => Array.from({ length: n }, (_, i): V2 => { const a = ((q + i / (n - 1)) * Math.PI) / 2; return [sx * (l / 2 - corner) + corner * Math.cos(a), sy * (w / 2 - corner) + corner * Math.sin(a)]; }));
  const rings: V3[][] = []; for (let i = 0; i <= 8; i++) { const a = (Math.PI * i) / 8, k = r * (1 - Math.sin(a)), z = -Math.cos(a) * r + (i < 4 ? -1 : i > 4 ? 1 : 0) * (t / 2 - r); if (i === 4) { rings.push(p.map(([x, y]) => [x, y, -(t / 2 - r)]), p.map(([x, y]) => [x, y, t / 2 - r])); continue; } rings.push(p.map(([x, y]) => [x * (1 - k / (l / 2)), y * (1 - k / (w / 2)), z])); }
  return loft(rings);
}
const knob = (b: Bench, x: number, y: number, z: number) => b.raw(post([[0, 5, 1], [10, 5, 1], [12, 9, 1], [16, 12, 1], [21, 12, 1], [24, 9, 1]], 32), 'brass', [x, y, z], [0, 0, 1], [1, 0, 0]);
const both = [-1, 1] as const;

const BUILD: Record<string, (b: Bench) => void> = {
  Unis(b) {
    const [L] = b.d('1-1B'), [W, railH] = b.d('1-1C'), [H, leg] = b.d('2-2A'), [, , T] = b.d('1-1A'), x = L / 2 + leg / 2, z = W / 2 + leg / 2;
    b.add('1-1A', [0, H + T / 2, 0], '+z', '+x');
    for (const s of both) { b.add('1-1B', [0, H - railH / 2, s * z], '+x', '+y'); b.add('1-1C', [s * x, H - railH / 2, 0], '+z', '+y'); for (const q of both) b.add('2-2A', [s * x, H / 2, q * z], '+y', '+x'); }
  },
  Arixa(b) {
    const [L, , T] = b.d('D-1A'), [rail, railH, rt] = b.d('D-1B'), [W] = b.d('D-1C'), [leg, board, lt] = b.d('2-2A'), H = 750 - T, z = W / 2 + rt / 2, a = Math.asin(Math.min(0.4, Math.sqrt(1 - (H / leg) ** 2))), w = (board - 12) / 4;
    b.add('D-1A', [0, H + T / 2, 0], '+x', '-z'); for (const s of both) { b.add('D-1B', [0, H - railH / 2, s * z], '+x', '+y'); b.add('D-1C', [s * (rail / 2 - rt / 2), H - railH / 2, 0], '+z', '+y'); }
    for (const s of both) for (const q of both) { const lean = Math.tan(a), y = (h: number): number => s * (L / 2 - 40 - w * 0.3 - h * lean); // the foot stands under the end of the top
      const f = w * 0.55, p: V2[] = [[y(0) - f / 2, 0], [y(0) + f / 2, 0], [y(H) + w / 2, H], [y(H) - w / 2, H]]; const len: V3 = [-s * Math.sin(a), Math.cos(a), 0], wide: V3 = [Math.cos(a), s * Math.sin(a), 0], mid: V3 = [(y(0) + y(H)) / 2, H / 2, q * z];
      const own = p.map(([px, py]): V2 => { const dx = px - mid[0], dy = py - mid[1]; return [dx * len[0] + dy * len[1], dx * wide[0] + dy * wide[1]]; }); b.raw(flat(own, lt, b.e * 2), b.mat('D-1D'), mid, len, wide); }
    b.add('2-2B', [0, H - rt / 2, 0], '+z', '+x');
  },
  Melora(b) {
    const [L, W, T] = b.d('1-1A'), [, bh, t] = b.d('1-1C'), [leg, lw] = b.d('3-3A'), [, sh] = b.d('3-3B'), top = leg + bh;
    b.add('1-1A', [0, top + T / 2, 0], '+x', '-z'); for (const s of both) { b.add('1-1C', [0, leg + bh / 2, s * (W / 2 - t / 2)], '+x', '+y'); b.add('1-1B', [s * (L / 2 - t / 2), leg + bh / 2, 0], '+z', '+y'); b.add('3-3B', [s * (L / 2 - t / 2), leg - sh / 2, 0], '+z', '+y'); }
    b.add('1-1D', [0, leg + bh / 2, 0], '+z', '+y'); for (const s of both) for (const q of both) b.add('3-3A', [s * (L / 2 - lw / 2), leg / 2, q * (W / 2 - t / 2)], '+y', s > 0 ? '-x' : '+x');
    const [w, h, st] = b.d('5-5A'), [, , mt] = b.d('5-5C-1'); for (const [x, z] of [[0, 0], ...(b.loose ? [[-830, 40]] : [])] as V2[]) {
      for (const q of both) { b.add('5-5A', [x, h / 2, z + q * (w / 2 - st / 2)], '+x', '+y'); b.add('5-5B', [x + q * (w / 2 - st / 2), h / 2, z], '+y', '+z'); }
      b.add('5-5C-1', [x, h - mt / 2 - 2, z], '+x', '-z'); b.raw(soft(w - 6, w - 6, 62, 22), 'linen', [x, h + 28, z], AXIS['+x'], AXIS['-z']);
    }
  },
  Lattera(b) {
    const [L, W, T] = b.d('1.02A-1.02A'), [H, leg] = b.d('1.03A-1.03A'), [, sh, st] = b.d('1.03C-1.03C'), [D, fh] = b.d('1.03D-1.03D'), x = L / 2 + leg / 2, z = D / 2 + leg / 2, low = 130;
    b.raw(flat(rect(L + 2 * leg + 24, D + 2 * leg + 24), T, 6 * b.e, b.e), 'sheesham-veneer', [0, H + T / 2, 0], AXIS['+x'], AXIS['-z']); // the top is not in the wood shop list
    for (const s of both) { for (const q of both) b.add('1.03A-1.03A', [s * x, H / 2, q * z], '+y', s > 0 ? '+z' : '-z'); b.add(s > 0 ? '1.03C-1.03C' : '1.04C-1.04C', [s * x, H - sh / 2, 0], '+z', '+y'); b.add('1.03D-1.03D', [s * x, low - fh / 2, 0], '+z', '+y'); b.add('1.02B-1.02B', [0, low - 20, s * (W / 2 + st / 2)], '+x', '+y'); }
    b.add('1.02A-1.02A', [0, low - T / 2, 0], '+x', '-z'); const [fw, f, ft] = b.d('1.07A-1.07A'), [bl, , bt] = b.d('1.07B-1.07B'), [bs] = b.d('1.07C-1.07C'), y = H - 8 - f / 2;
    b.raw(flat(rect(L, D), 4), 'inside', [0, H - sh + 4, 0], AXIS['+x'], AXIS['-z']); // the floor under the drawers
    for (const s of both) for (const q of both) { const zf = q * (z + leg / 2 - ft / 2 - 4), cx = s * (fw / 2 + 4), front = zf + q * (ft / 2 + bt / 2 - 6); b.add(q > 0 ? '1.07A-1.07A' : '1.08A-1.08A', [cx, y, zf], '+x', '+y');
      for (const v of both) { b.add('1.07B-1.07B', [cx, y + v * (bs / 2 + bt / 2), front], v * q > 0 ? '-x' : '+x', v > 0 ? '-y' : '+y'); b.add('1.07C-1.07C', [cx + v * (bl / 2 - bt / 2), y, front], v * q > 0 ? '+y' : '-y', v > 0 ? '-x' : '+x'); }
      if (q > 0) knob(b, cx, y, zf + ft / 2); }
  },
  Ferris(b) {
    const [, , T] = b.d('1A-1A'), [H, leg] = b.d('1C-1C'), [sh, sd, st] = b.d('1B-1B'), [iw, bh, bt] = b.d('1H-1H'), [, shd] = b.d('1I-1I'), x = iw / 2 + leg / 2, z = sd / 2 + leg / 2;
    b.add('1A-1A', [0, H + T / 2, 0], '+x', '-z');
    for (const s of both) { b.add(s > 0 ? '1F-1F' : '1C-1C', [s * x, H / 2, z], '+y', '+x'); b.add(s > 0 ? '1G-1G' : '1D-1D', [s * x, H / 2, -z], '+y', '+x'); b.add(s > 0 ? '1E-1E' : '1B-1B', [s * x, H - sh / 2, 0], '+y', '+z'); }
    b.add('1H-1H', [0, H - bh / 2, -z + bt / 2], '+x', '+y'); b.add('1I-1I', [0, H - sh + st / 2, z - shd / 2 + 6], '+x', '-z'); b.add('1J-1J', [0, H - 8, z - 30], '+x', '-z');
    const [, fh, ft] = b.d('2A-2A'), y = H - 4 - fh / 2, front = z + leg / 2 - ft / 2 - 3; b.add('2A-2A', [0, y, front], '+x', '+y'); knob(b, 0, y, front + ft / 2);
    const [dl, dh, dt] = b.d('2B-2B'), [dw, dbh] = b.d('2D-2D'); for (const s of both) b.add(s > 0 ? '2C-2C' : '2B-2B', [s * (dw / 2 + dt / 2), y, front - ft / 2 - dl / 2], '+z', '+y'); b.add('2D-2D', [0, y - (dh - dbh) / 2, front - dl - ft / 2 + dt / 2], '+x', '+y'); const [, , btt] = b.d('2E-2E'); b.add('2E-2E', [0, y - dh / 2 + btt / 2 - 12, front - dl / 2 - ft / 2], '+x', '-z');
  },
  Syrma(b) {
    const [long, h, t] = b.d('8-8A'), [W] = b.d('10-10A'), [fl, fr] = b.d('11-11A'), [hl, hr] = b.d('14-14A'), [ht] = b.d('14-14B'), low = 130, mid = low + h / 2, [, , bt] = b.d('8-8B');
    const head = -(long / 2 + hr / 2), end = long / 2 + fr / 2;
    for (const s of both) { const x = s * (W / 2 + fr / 2); b.add(s > 0 ? '8-8A' : '9-9A', [x, mid, 0], '+z', '+y'); for (const y of [low + 12.5, low + h - 12.5]) b.add('8-8B', [x + s * (t / 2 + bt / 2 - 3), y, 0], s > 0 ? '-z' : '+z', '+y'); b.add('11-11A', [x, fl / 2, end], '+y', '+x'); b.add(s > 0 ? '14-14A' : '15-15A', [s * (W / 2 + hr / 2), hl / 2, head], '+y', '+x'); b.add('14-14B', [s * (W / 2 + hr / 2), hl + ht / 2, head], '+y', '+x'); }
    b.add('10-10A', [0, mid, end], '+x', '+y'); for (const y of [low + 12.5, low + h - 12.5]) { b.add('10-10B', [0, y, end + t / 2 + bt / 2 - 3], '+x', '+y'); b.add('13-13B', [0, y, head + t / 2 + bt / 2 - 3], '+x', '+y'); }
    const [, th] = b.d('12-12A'); b.add('12-12A', [0, 610 + th / 2, head], '+x', '+y'); b.add('13-13A', [0, mid, head], '+x', '+y'); b.add('12-12B', [0, 610 + 12.5, head + t / 2 + bt / 2 - 3], '+x', '+y');
    b.raw(soft(W - 14, long - 10, 230, 45), 'cotton', [0, 545, 0], AXIS['+x'], AXIS['-z']); for (const s of both) b.raw(soft(690, 430, 150, 70), 'pillow', [s * 420, 722, -long / 2 + 270], AXIS['+x'], [0, 0.13, -0.991]);
    b.raw(soft(W + 6, 560, 26, 12), 'throw', [0, 664, long / 2 - 420], AXIS['+x'], AXIS['-z']);
  },
};
