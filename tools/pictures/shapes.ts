/**
 * The shape of every component, in mm, from its line in the cutlist: size, material, name and machine codes.
 * The cutlist has no drawings. What it does not say (how a leg tapers, where a hole is) is assumed here.
 * A piece lies along x (length, the grain), y (width) and z (thickness), with its middle at 0.
 */
export interface Part { code: string; name: string; material: string; size: string; qty: number; route: { station: string; work: string }[] }
export type V3 = [number, number, number];
export type V2 = [number, number];
/** Triangles, nine numbers each. */
export interface Solid { tris: number[]; mat: string }

// ---------------------------------------------------------------- building blocks
/** Joins rings of points into a closed body. All rings have the same number of points. */
export function loft(rings: V3[][], cap: (ring: V3[]) => number[][] = fan): number[] {
  const out: number[] = []; const tri = (a: V3, b: V3, c: V3) => out.push(...a, ...b, ...c); const n = rings[0].length;
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = rings[k][i], b = rings[k][j], c = rings[k + 1][j], d = rings[k + 1][i]; tri(a, b, c); tri(a, c, d); }
  const first = rings[0], last = rings[rings.length - 1];
  for (const [a, b, c] of cap(first)) tri(first[a], first[c], first[b]);
  for (const [a, b, c] of cap(last)) tri(last[a], last[b], last[c]);
  return outward(out);
}
const fan = (r: V3[]) => r.slice(2).map((_, i) => [0, i + 1, i + 2]);
/** Turns the body right side out. */
function outward(t: number[]): number[] {
  let v = 0; for (let i = 0; i < t.length; i += 9) v += t[i] * (t[i + 4] * t[i + 8] - t[i + 5] * t[i + 7]) + t[i + 1] * (t[i + 5] * t[i + 6] - t[i + 3] * t[i + 8]) + t[i + 2] * (t[i + 3] * t[i + 7] - t[i + 4] * t[i + 6]);
  if (v < 0) for (let i = 0; i < t.length; i += 9) for (let k = 3; k < 6; k++) [t[i + k], t[i + k + 3]] = [t[i + k + 3], t[i + k]];
  return t;
}
/** Cuts a flat outline (x, y) into triangles. */
function ears(p: V2[]): number[][] {
  const idx = p.map((_, i) => i), out: number[][] = []; const area = (a: V2, b: V2, c: V2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const s = p.reduce((n, a, i) => { const b = p[(i + 1) % p.length]; return n + a[0] * b[1] - b[0] * a[1]; }, 0) > 0 ? 1 : -1;
  for (let guard = 0; idx.length > 3 && guard < 9999; guard++) {
    const i = guard % idx.length, a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length]; if (area(p[a], p[b], p[c]) * s <= 1e-9) continue;
    if (idx.some((k) => k !== a && k !== b && k !== c && area(p[a], p[b], p[k]) * s >= 0 && area(p[b], p[c], p[k]) * s >= 0 && area(p[c], p[a], p[k]) * s >= 0)) continue;
    out.push([a, b, c]); idx.splice(i, 1);
  }
  out.push(idx.slice(0, 3)); return out;
}
/** Moves every side of an outline inwards by d. */
function inset(p: V2[], d: number): V2[] {
  const s = p.reduce((n, a, i) => { const b = p[(i + 1) % p.length]; return n + a[0] * b[1] - b[0] * a[1]; }, 0) > 0 ? 1 : -1;
  return p.map((b, i) => {
    const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(u[0], u[1]), lv = Math.hypot(v[0], v[1]);
    const n1 = [-u[1] / lu * s, u[0] / lu * s], n2 = [-v[1] / lv * s, v[0] / lv * s], k = d / Math.max(0.3, 1 + n1[0] * n2[0] + n1[1] * n2[1]); return [b[0] + (n1[0] + n2[0]) * k, b[1] + (n1[1] + n2[1]) * k];
  });
}
/** A flat shape of thickness t. low, high: how much its lower and upper edge is chamfered. */
export function flat(p: V2[], t: number, low = 0, high = low): number[] {
  const at = (d: number, z: number): V3[] => (d ? inset(p, d) : p).map(([x, y]) => [x, y, z]); const rings: V3[][] = []; low = Math.min(low, t * 0.75); high = Math.min(high, t - low);
  if (low) rings.push(at(low, -t / 2)); rings.push(at(0, -t / 2 + low)); if (high || t - low > 0) rings.push(at(0, t / 2 - high)); if (high) rings.push(at(high, t / 2));
  return loft(rings, () => ears(p));
}
export const rect = (l: number, w: number): V2[] => [[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]];
/** A profile (y, z) along x; the ends may be cut at 45 degrees. */
export function along(p: V2[], l: number, mitre = false): number[] {
  const y0 = Math.min(...p.map((q) => q[0])); const end = (s: number): V3[] => p.map(([y, z]) => [s * (l / 2 - (mitre ? y - y0 : 0)), y, z]); return loft([end(-1), end(1)], () => ears(p));
}
/** A post along x: at each place its half width, and 1 for round up to 1.42 for square. */
export function post(stations: [number, number, number][], n = 48): number[] {
  return loft(stations.map(([x, r, k]) => Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * (i + 0.5)) / n + Math.PI / 4 - Math.PI / n, c = Math.cos(a), s = Math.sin(a), m = r * Math.min(k, 1 / Math.max(Math.abs(c), Math.abs(s))); return [x, c * m, s * m] as V3; })));
}
export const move = (t: number[], x = 0, y = 0, z = 0) => t.map((v, i) => v + [x, y, z][i % 3]);
/** Dark marks lying on the wood: a slot or a drilled hole. face: the direction it looks at. */
const FACE: Record<string, (a: number, b: number, h: number) => V3> = { '+z': (a, b, h) => [a, b, h], '-y': (a, b, h) => [a, -h, b], '+y': (a, b, h) => [a, h, -b] };
export function mark(face: keyof typeof FACE, x: number, b: number, h: number, l: number, w = 0): number[] {
  const n = w ? 4 : 20, p: V2[] = w ? rect(l, w) : Array.from({ length: n }, (_, i) => [(l / 2) * Math.cos((2 * Math.PI * i) / n), (l / 2) * Math.sin((2 * Math.PI * i) / n)]);
  return ears(p).flatMap((t) => t.flatMap((i) => FACE[face](p[i][0] + x, p[i][1] + b, h + 0.25)));
}

// ---------------------------------------------------------------- turned wood
type Turn = [number, number, number][];
const ease = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;
/** From one radius to the next in a soft curve. */
const curve = (x0: number, x1: number, r0: number, r1: number, n = 12): Turn => Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, r0 + (r1 - r0) * ease(i / n), 1]);
const bead = (x0: number, x1: number, r: number, h: number, n = 10): Turn => Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, r + h * Math.sqrt(Math.max(0, 1 - ((2 * i) / n - 1) ** 2)), 1]);
const block = (x0: number, x1: number, r: number, end = false): Turn => [[x0, r * 0.93, 1], [x0 + r * 0.16, r, 1.39], ...(end ? [[x1 - 1, r, 1.39], [x1, r * 0.97, 1.39]] : [[x1 - r * 0.16, r, 1.39], [x1, r * 0.93, 1]]) as Turn]; // end: cut off square
/** The turned end of a bed post, from x up over length l. */
const finial = (x: number, l: number, r: number): Turn => [...bead(x, x + l * 0.05, r * 0.72, r * 0.2), ...curve(x + l * 0.06, x + l * 0.42, r * 0.58, r * 0.88, 16), ...curve(x + l * 0.42, x + l * 0.7, r * 0.88, r * 0.46, 16).slice(1), ...bead(x + l * 0.71, x + l * 0.76, r * 0.5, r * 0.22), ...curve(x + l * 0.765, x + l * 0.8, r * 0.42, r * 0.42, 2), ...Array.from({ length: 15 }, (_, i): [number, number, number] => { const a = Math.PI * (0.16 + (0.835 * i) / 14); return [x + l * 0.9 - l * 0.1 * Math.cos(a), r * 0.74 * Math.sin(a), 1]; })];
const foot = (x: number, l: number, r: number): Turn => [[x, r * 0.5, 1], ...curve(x + 3, x + l * 0.62, r * 0.55, r * 0.9), ...curve(x + l * 0.64, x + l * 0.8, r * 0.66, r * 0.66, 2), ...bead(x + l * 0.8, x + l * 0.97, r * 0.7, r * 0.22)];

// ---------------------------------------------------------------- one component
export const dims = (p: Part) => p.size.split('×').map(Number) as V3;
const has = (p: Part, station: string) => p.route.some((r) => r.station === station);
const code = (p: Part, re: RegExp) => { for (const r of p.route) { const m = re.exec(r.work.toUpperCase()); if (m) return Number(m[1]); } return 0; };

/** What it is made of, as the pictures know it. */
export function matOf(p: Part): string {
  const m = p.material.toUpperCase(), [, w] = dims(p);
  if (/PLPB/.test(m)) return /OSL/.test(m) ? 'grey-one' : 'grey';
  if (/^MDF$/.test(m)) return 'mdf'; if (/^LVL$/.test(m)) return 'lvl'; if (/RAW PLY/.test(m)) return 'ply'; if (/^BAL\.?V/.test(m)) return 'plain-veneer';
  if (/VENEER/.test(m)) return 'sheesham-veneer';
  const kind = /TEAK/.test(m) ? 'teak' : 'sheesham'; return /EL$/.test(m) && w > 90 ? `${kind}-glued` : kind; // EL: strips glued side by side
}
/** e: rounding of the edges, 1 mm for a picture, 0 for a drawing. short: a long plain bar, drawn shorter. */
export function shape(p: Part, e = 1, short = 0): Solid[] {
  const [L0, W, T] = dims(p); e *= Math.min(1, T / 22); const L = short || L0, name = p.name.toUpperCase(), mat = matOf(p); const one = (tris: number[]): Solid => ({ tris, mat }), dark = (tris: number[]): Solid => ({ tris, mat: 'hole' });
  const chamfer = code(p, /C(\d+)/), round = code(p, /\bR(\d+)/);

  if (/CORNER BLOCK/.test(name)) { // CR140: four blocks of 140 from one bar
    const each = code(p, /CR(\d+)/) || L, n = Math.max(1, Math.floor((L + 4) / each)), gap = n > 1 ? (L - n * each) / (n - 1) : 0;
    return Array.from({ length: n }, (_, i) => { const x = -L / 2 + each / 2 + i * (each + gap); return [one(move(flat([[-each / 2, -W / 2], [each / 2, -W / 2], [each / 2 - W, W / 2], [W - each / 2, W / 2]], T, e), x)), ...(n > 1 ? [dark(mark('+z', x, -W * 0.12, T / 2, 10))] : [])]; }).flat();
  }
  if (/BEADING/.test(name)) {
    if (has(p, 'SM')) { const r = T; return [one(along([[-W / 2, -T / 2], [W / 2, -T / 2], [W / 2, -T / 2 + r * 0.25], ...Array.from({ length: 9 }, (_, i): V2 => { const a = ((i / 8) * Math.PI) / 2; return [W / 2 - r * 0.15 - r * 0.6 * Math.sin(a), -T / 2 + r * 0.25 + r * 0.6 * (1 - Math.cos(a))]; }), [-W / 2 + r * 0.25, T / 2], [-W / 2, T / 2]], L, has(p, 'DMS')))]; }
    if (round) { const r = Math.min(round, T - 2); return [one(along([[-W / 2, -T / 2], [W / 2, -T / 2], ...Array.from({ length: 11 }, (_, i): V2 => { const a = ((i / 10) * Math.PI) / 2; return [W / 2 - r + r * Math.cos(a), T / 2 - r + r * Math.sin(a)]; }), [-W / 2, T / 2]], L))]; }
    return [one(flat(rect(L, W), T, e))];
  }
  if (/LEG|BACK SUPPORT/.test(name)) {
    if (has(p, 'BEAM') && W > T * 5) { // one board, four legs
      const w = (W - 12) / 4, t = 0.33; return [0, 1, 2, 3].map((i) => one(move(legPlate(L, w, T, e, i % 2 ? -1 : 1, t), 0, -W / 2 + w / 2 + i * (w + 4))));
    }
    if (/CROSS/.test(name)) return [one(flat(rect(L, W), T, e)), ...[-1, 1].flatMap((s) => [-1, 1].map((q) => dark(mark('+z', s * (L / 2 - 28), q * W * 0.27, T / 2, 8))))];
    if (W > T * 5) return [one(flat(curvedLeg(L, W), T, e))];
    if (/BACK SUPPORT/.test(name)) return [one(flat(rect(L, W), T, e * 2)), ...[-0.36, 0, 0.36].map((k) => dark(mark('+z', k * L, 0, T / 2, 10)))];
    if (/LVL/i.test(p.material)) return [one(flat(rect(L, W), T, e)), ...(has(p, 'VTAP') ? [-0.25, 0.25].map((k) => dark(mark('+z', k * L, 0, T / 2, 10))) : [])];
    return turned(p, L, W / 2, name, e).map((s) => ({ tris: s.tris, mat: s.mat || mat }));
  }
  if (/CT_PANEL [12]$/.test(name)) return [one(flat(arch(L, W, /2$/.test(name)), T, e))];
  if (/HB TOP PANEL/.test(name)) return [one(flat(crown(L, W), T, e))];
  if (chamfer && /RAIL/.test(name)) { const c = Math.min(chamfer, T * 0.7); return [one(along([[-W / 2, T / 2], [-W / 2, -T / 2], [W / 2 - c, -T / 2], [W / 2, -T / 2 + c], [W / 2, T / 2]], L))]; } // one long edge
  return [one(flat(rect(L, W), T, /TOP/.test(name) && chamfer ? Math.min(chamfer, T * 0.7) : e, e))]; // under the edge of a top
}
/** Legs that stand: x runs from the floor up. */
function turned(p: Part, L: number, r: number, name: string, e: number): Solid[] {
  const a = -L / 2, b = L / 2; const slot = (face: string, x: number, l: number, w = 10): Solid[] => [{ tris: mark(face, x, 0, r, l, w), mat: 'hole' }, { tris: mark(face, x, face === '+z' ? w * 0.34 : -w * 0.34, r + 0.2, l, w * 0.32), mat: 'inside' }]; // one inner wall can be seen
  if (!has(p, 'LATHE')) { // shaped on the Bacci: square, thinner to the floor
    const body: Turn = !e ? [[a, r * 0.64, 1.42], [a + L * 0.55, r * 0.93, 1.42], [a + L * 0.74, r, 1.42], [b, r, 1.42]] : [[a, r * 0.6, 1.36], [a + 2, r * 0.64, 1.38], [a + L * 0.55, r * 0.93, 1.39], [a + L * 0.74, r, 1.39], [b - 1, r, 1.39], [b, r * 0.97, 1.37]]; return [{ tris: post(body), mat: '' }];
  }
  if (/HB LEG TOP/.test(name)) return [{ tris: post([[a, r * 0.6, 1], ...bead(a + 2, a + 40, r * 0.75, r * 0.25), ...curve(a + 44, a + L * 0.4, r * 0.6, r * 0.9, 16), ...curve(a + L * 0.4, a + L * 0.6, r * 0.9, r * 0.5, 16).slice(1), ...finial(a + L * 0.6, L * 0.4, r)]), mat: '' }];
  if (/HB LEG|FB LEG/.test(name)) { // the panels go into the square part
    const top = /FB/.test(name) ? a + 540 : b, side = /RH/.test(name) ? '-y' : '+y'; const body = [...foot(a, 105, r), ...block(a + 108, top, r, top === b)];
    return [{ tris: post(/FB/.test(name) ? [...body, ...finial(top + 3, b - top - 3, r)] : body), mat: '' }, ...slot('+z', a + 320, 330, 26), ...slot(side, a + 320, 330, 26), ...(/FB/.test(name) ? [] : slot('+z', a + 820, 330, 26))];
  }
  const s = /BACK_RH/i.test(name) ? '+y' : '-y'; // the two kinds of this leg are mirror images
  return [{ tris: post([[a, r * 0.42, 1], ...curve(a + 2, a + L * 0.55, r * 0.46, r * 0.88, 20), ...curve(a + L * 0.55, b - 176, r * 0.88, r * 0.93, 4).slice(1), ...block(b - 174, b, r, true)]), mat: '' }, ...slot('+z', b - 88, 120, 11), ...slot(s, b - 88, 120, 11), { tris: mark(s, a + 118, 0, r * 0.6, 9), mat: 'hole' }];
}
/** A leg cut from a board: wide at the top, its ends cut so that it stands at a slant. */
export function legPlate(L: number, w: number, T: number, e: number, dir: number, slant: number): number[] {
  const f = w * 0.55, d = (y: number) => y * slant; return flat(([[-L / 2 + d(f / 2) + 12, -f / 2], [L / 2 - 12 + d(-w / 2) + 0, -w / 2], [L / 2 - 12 + d(w / 2), w / 2], [-L / 2 + 12 + d(f / 2), f / 2]] as V2[]).map(([x, y], i) => [(i === 0 ? -L / 2 + 12 - d(f / 2) : x) * dir, y * dir]), T, e);
}
/** Coffee table leg: the outer side is straight, the inner side runs in a curve to a narrow foot. */
export function curvedLeg(L: number, W: number): V2[] {
  const f = W * 0.26; return [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [L / 2 - 26, W / 2], ...Array.from({ length: 15 }, (_, i): V2 => { const t = (i + 1) / 15; return [L / 2 - 26 - (L - 26) * Math.sin((t * Math.PI) / 2) ** 1.15, W / 2 - (W - f) * (1 - Math.cos((t * Math.PI) / 2)) ** 0.62 * 0.999]; })];
}
/** Stool side: a flat arch is cut out, so that two feet stay. turn: the grain runs up. */
export function arch(L: number, W: number, turn: boolean): V2[] {
  const [w, h] = turn ? [W, L] : [L, W], f = w * 0.16, up = h * 0.24, n = 18; const p: V2[] = [[-w / 2, -h / 2], [-w / 2 + f, -h / 2], ...Array.from({ length: n + 1 }, (_, i): V2 => { const a = Math.PI * (1 - i / n); return [(w / 2 - f) * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.5, -h / 2 + 1 + up * Math.sin(a) ** 0.5]; }).filter((q) => q[1] > -h / 2 + 2), [w / 2 - f, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  return turn ? p.map(([x, y]) => [y, -x]) : p;
}
/** Headboard: the upper edge rises to the middle. */
export function crown(L: number, W: number): V2[] {
  const n = 28, h = W * 0.2; return [[-L / 2, -W / 2], [L / 2, -W / 2], ...Array.from({ length: n + 1 }, (_, i): V2 => { const t = i / n; return [L / 2 - L * t, W / 2 - h + h * Math.sin(Math.PI * t) ** 1.4]; })];
}
/** Only plain long bars may be drawn shorter: their form is the same everywhere. */
export function shorter(p: Part): number {
  const [L, W, T] = dims(p), most = 13 * Math.max(W, T); return L > most && !(/LEG|TOP PANEL/i.test(p.name)) ? most : 0;
}
