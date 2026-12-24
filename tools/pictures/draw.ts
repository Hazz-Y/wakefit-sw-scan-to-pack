/** The black and white drawing: lines only, without the ones that are hidden, and the sizes from the cutlist. */
import { product, single, type Body, type Product } from './models.ts';
import { dims, shorter, type Part, type V2, type V3 } from './shapes.ts';

interface View { right: V3; up: V3; eye: V3 }
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const FRONT: View = { right: [1, 0, 0], up: [0, 1, 0], eye: [0, 0, 1] }, SIDE: View = { right: [0, 0, -1], up: [0, 1, 0], eye: [1, 0, 0] }, TOP: View = { right: [1, 0, 0], up: [0, 0, -1], eye: [0, 1, 0] };
/** Seen from a corner, a little from above. */
function corner(turn: number, tilt: number): View { const a = (turn * Math.PI) / 180, t = (tilt * Math.PI) / 180, c = Math.cos, s = Math.sin; return { right: [c(a), 0, -s(a)], up: [-s(a) * s(t), c(t), -c(a) * s(t)], eye: [s(a) * c(t), s(t), c(a) * c(t)] }; }

interface Lines { segs: [V2, V2][]; box: [number, number, number, number] }
/** Every edge of the bodies that can be seen from there, in mm. */
function lines(bodies: Body[], v: View): Lines {
  const flat: V3[][] = [], edges: [V3, V3][] = []; const to = (p: V3): V3 => [dot(p, v.right), dot(p, v.up), dot(p, v.eye)];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of bodies) {
    const seen = new Map<string, { a: V3; b: V3; n: V3[] }>(); const key = (p: V3) => p.map((n) => Math.round(n * 20)).join();
    for (let i = 0; i < b.tris.length; i += 9) {
      const t = [0, 3, 6].map((k) => to(b.tris.slice(i + k, i + k + 3) as V3)); for (const p of t) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      const u = [t[1][0] - t[0][0], t[1][1] - t[0][1], t[1][2] - t[0][2]], w = [t[2][0] - t[0][0], t[2][1] - t[0][1], t[2][2] - t[0][2]], n: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); if (l < 1e-6) continue;
      const unit = n.map((q) => q / l) as V3; if (Math.abs(unit[2]) > 1e-4) flat.push(t);
      for (let k = 0; k < 3; k++) { const [p, q] = [t[k], t[(k + 1) % 3]], [kp, kq] = [key(p), key(q)]; if (kp === kq) continue; const id = kp < kq ? `${kp}|${kq}` : `${kq}|${kp}`; const e = seen.get(id); if (e) e.n.push(unit); else seen.set(id, { a: p, b: q, n: [unit] }); }
    }
    for (const e of seen.values()) { const facing = e.n.map((n) => n[2] > 1e-4); if (!facing.includes(true)) continue; if (e.n.length < 2 || facing.includes(false) || dot(e.n[0], e.n[1]) < 0.76) edges.push([e.a, e.b]); }
  }
  // The faces in front of a line hide it.
  const size = Math.max(x1 - x0, y1 - y0), cell = size / 60; const grid = new Map<number, V3[][]>(); const at = (x: number, y: number) => Math.floor((x - x0) / cell) * 1000 + Math.floor((y - y0) / cell);
  for (const t of flat) for (let i = Math.floor((Math.min(...t.map((p) => p[0])) - x0) / cell); i <= Math.floor((Math.max(...t.map((p) => p[0])) - x0) / cell); i++) for (let j = Math.floor((Math.min(...t.map((p) => p[1])) - y0) / cell); j <= Math.floor((Math.max(...t.map((p) => p[1])) - y0) / cell); j++) { const k = i * 1000 + j; const g = grid.get(k); if (g) g.push(t); else grid.set(k, [t]); }
  const hidden = (x: number, y: number, z: number) => (grid.get(at(x, y)) ?? []).some(([a, b, c]) => { const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]), u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, w = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d; return u > -1e-6 && w > -1e-6 && u + w < 1.000001 && u * a[2] + w * b[2] + (1 - u - w) * c[2] > z + 1.2; });
  const segs: [V2, V2][] = []; for (const [a, b] of edges) {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (size / 260))); if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-3) continue; const p = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; let from = -1;
    for (let i = 0; i <= n; i++) { const see = i < n && !hidden(...p((i + 0.5) / n)); if (see && from < 0) from = i; if (!see && from >= 0) { const [s, e] = [p(from / n), p(i / n)]; segs.push([[s[0], s[1]], [e[0], e[1]]]); from = -1; } }
  }
  return { segs, box: [x0, y0, x1, y1] };
}

// ---------------------------------------------------------------- the sheet, 800 by 600
const r1 = (n: number) => Math.round(n * 10) / 10;
/** Puts the lines into a frame of the sheet. */
function fit({ segs, box: [x0, y0, x1, y1] }: Lines, x: number, y: number, w: number, h: number, most = 99) {
  const k = Math.min(w / (x1 - x0), h / (y1 - y0), most), ox = x + (w - (x1 - x0) * k) / 2, oy = y + (h - (y1 - y0) * k) / 2; const to = ([a, b]: V2): V2 => [ox + (a - x0) * k, oy + (y1 - b) * k];
  // Lines that go on in each other are written as one.
  const ends = new Map<string, V2[][]>(), runs = new Set<V2[]>(), id = (p: V2) => `${r1(p[0])} ${r1(p[1])}`; const drop = (r: V2[]) => { for (const p of [r[0], r[r.length - 1]]) { const l = ends.get(id(p)); if (l) ends.set(id(p), l.filter((q) => q !== r)); } runs.delete(r); }, keep = (r: V2[]) => { runs.add(r); for (const p of [r[0], r[r.length - 1]]) ends.set(id(p), [...(ends.get(id(p)) ?? []), r]); };
  for (const s of segs) { let run = [to(s[0]), to(s[1])]; if (id(run[0]) === id(run[1])) continue; for (const last of [true, false]) { const p = last ? run[run.length - 1] : run[0]; const o = ends.get(id(p))?.[0]; if (!o || o.length > 400) continue; drop(o); const q = id(o[0]) === id(p) ? o : [...o].reverse(); run = last ? [...run, ...q.slice(1)] : [...[...q].reverse(), ...run.slice(1)]; } keep(run); }
  return { d: [...runs].map((r) => `M${r.map((p) => `${r1(p[0])} ${r1(p[1])}`).join('L')}`).join(''), x: ox, y: oy, w: (x1 - x0) * k, h: (y1 - y0) * k };
}
type Box = ReturnType<typeof fit>;
const arrow = (x: number, y: number, dx: number, dy: number) => `<path d="M${r1(x)} ${r1(y)}l${r1(dx * 11 - dy * 4)} ${r1(dy * 11 + dx * 4)}l${r1(dy * 8)} ${r1(-dx * 8)}z" fill="#000"/>`;
const text = (x: number, y: number, t: string, more = '') => `<text x="${r1(x)}" y="${r1(y)}" ${more}>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
/** A size under a view, or left of it. */
function under(b: Box, v: number, gap = 26) { const y = b.y + b.h + gap, small = b.w < 40, x0 = b.x, x1 = b.x + b.w; return `<path class="t" d="M${r1(x0)} ${r1(b.y + b.h + 5)}V${r1(y + 6)}M${r1(x1)} ${r1(b.y + b.h + 5)}V${r1(y + 6)}M${r1(small ? x0 - 24 : x0)} ${r1(y)}H${r1(small ? x1 + 24 : x1)}"/>${small ? arrow(x0, y, -1, 0) + arrow(x1, y, 1, 0) : arrow(x0, y, 1, 0) + arrow(x1, y, -1, 0)}${text((x0 + x1) / 2, y + 27, String(v), 'text-anchor="middle"')}`; }
function beside(b: Box, v: number, gap = 26) { const x = b.x - gap, small = b.h < 40, y0 = b.y, y1 = b.y + b.h, m = (y0 + y1) / 2; return `<path class="t" d="M${r1(b.x - 5)} ${r1(y0)}H${r1(x - 6)}M${r1(b.x - 5)} ${r1(y1)}H${r1(x - 6)}M${r1(x)} ${r1(small ? y0 - 24 : y0)}V${r1(small ? y1 + 24 : y1)}"/>${small ? arrow(x, y0, 0, -1) + arrow(x, y1, 0, 1) : arrow(x, y0, 0, 1) + arrow(x, y1, 0, -1)}${text(x - 10, m + 8, String(v), 'text-anchor="end"')}`; }
const sheet = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" font-family="Arial, Helvetica, sans-serif" font-size="25"><style>path{fill:none;stroke:#000;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}.t{stroke-width:1.1}.b{fill:#fff;stroke:none}.v{font-size:17px}</style><path d="M0 0H800V600H0z" style="fill:#fff;stroke:none"/>${body}</svg>\n`;
/** The sign for "drawn shorter than it is", across the middle of a view. */
function cut(b: Box, tilt = 0): string {
  const x = b.x + b.w / 2, y = b.y + b.h / 2, h = Math.min(b.h, 200) / 2 + 9, z = `l5 ${r1(h * 0.7)}l-10 ${r1(h * 0.3)}l10 ${r1(h * 0.3)}l-5 ${r1(h * 0.7)}`; return `<g transform="rotate(${tilt} ${r1(x)} ${r1(y)})"><path style="fill:#fff;stroke:none" d="M${r1(x - 7)} ${r1(y - h)}${z}h14l5 ${r1(-h * 0.7)}l-10 ${r1(-h * 0.3)}l10 ${r1(-h * 0.3)}l-5 ${r1(-h * 0.7)}z"/><path class="t" d="M${r1(x - 7)} ${r1(y - h)}${z}M${r1(x + 7)} ${r1(y - h)}${z}"/></g>`;
}

export function drawPart(p: Part): string {
  const [L, W, T] = dims(p), short = shorter(p), solid = single(p, 0, short); const view = lines(solid, corner(short ? 38 : 32, 34)), a = fit(view, 60, 24, 680, 270), top = fit(lines(solid, TOP), 110, 372, 400, 140), end = fit(lines(solid, SIDE), 640, 372, 120, 140);
  const slope = short ? (Math.atan2(-(Math.sin((38 * Math.PI) / 180) * Math.sin((34 * Math.PI) / 180)), Math.cos((38 * Math.PI) / 180)) * -180) / Math.PI : 0;
  return sheet(`<path d="${a.d}"/>${short ? cutAcross(a, slope) : ''}<path class="t" d="M40 316H760"/><path d="${top.d}"/>${short ? cut(top) : ''}${under(top, L)}${beside(top, W)}<path d="${end.d}"/>${under(end, W)}${beside(end, T)}${text(40, 340, 'TOP VIEW', 'class="v"')}${text(760, 340, 'END VIEW', 'class="v" text-anchor="end"')}`);
}
/** In the corner view the bar runs at a slant, so the sign does too. */
const cutAcross = (b: Box, slope: number) => { const h = Math.min(90, b.h * 0.62); return cut({ ...b, h, y: b.y + (b.h - h) / 2 }, slope); };

export function drawProduct(x: Product): string | null {
  const all = product(x, 0); if (!all) return null; const alone = product(x, 0, false)!, front = lines(alone, FRONT), across = lines(alone.filter((b) => b.mat !== 'brass'), SIDE), plan = front.box, side = across.box; const W = Math.round(plan[2] - plan[0]), H = Math.round(plan[3] - plan[1]), D = Math.round(side[2] - side[0]);
  const a = fit(lines(all, corner(32, 22)), 40, 20, 720, 330); const k = Math.min(300 / W, 130 / H, 240 / D), f = fit(front, 100, 392, 320, 130, k), s = fit(across, 520, 392, 240, 130, k);
  return sheet(`<path style="stroke-width:1.8" d="${a.d}"/><path class="t" d="M40 364H760"/><path style="stroke-width:1.8" d="${f.d}"/>${under(f, W)}${beside(f, H)}<path style="stroke-width:1.8" d="${s.d}"/>${under(s, D)}${text(40, 388, 'FRONT', 'class="v"')}${text(760, 388, 'SIDE', 'class="v" text-anchor="end"')}`);
}
