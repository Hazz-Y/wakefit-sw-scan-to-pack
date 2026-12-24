/** Everything around the machines: floor paint, walls, wood store, pallets, and the machines that are not a step of the cutlist. */
import { CanvasTexture, SRGBColorSpace } from 'three';
import { GANGWAY_NAMES, GANGWAYS, NOTES, PLACES, SPOTS, VIEW, type Box, type Point } from '../layout';
import { C, panel, sheet, stripes } from './machines';
import type { Kit, Plant } from './kit';

const metal = { m: 'metal' } as const, glass = { m: 'glass' } as const;
/** Inside of the walls. */
export const HALL: Box = [19, 51, 901, 600];
const small = /\b(M\/C|HF|QC|BHX|DSP|NPD|PC|SW)\b/i;
const title = (t: string) => t.replace(/\nNot part of SW/, '').replace(/\s+/g, ' ').split(' ').map((w) => (small.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join(' ');
/** Places with a name when the mouse is on them. photo: there is a picture of it. */
export const OTHERS = PLACES.filter((p) => p.text && !['npd', 'hold', 'material', 'store'].includes(p.c)).map((p) => ({ name: title(p.text!), box: p.b, high: /COSTA|SPRAY|PRESS M|TANK|HOMAG/.test(p.text!.replace(/\s+/g, ' ')) ? 26 : 12, photo: p.text!.startsWith('COSTA') ? 'COSTA' : null }));

// ---------------------------------------------------------------- paint on the floor
const PAINT: Partial<Record<string, [fill: string, line: string]>> = { npd: ['#a9c6ee', '#3f78c9'], hold: ['#f6dd74', '#d1a100'], material: ['#f6bd84', '#d97716'], office: ['#cdbce0', '#7d5ca3'], store: ['#a8bfe0', '#3f6db3'], tank: ['#eaa9a3', '#c9322b'], homag: ['#d9b4b2', '#b3514c'] };
export function floorPicture(scale: number): CanvasTexture {
  const [x0, y0, w, h] = VIEW, c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale); const g = c.getContext('2d')!; g.scale(scale, scale); g.translate(-x0, -y0);
  g.fillStyle = '#b3b7c2'; g.fillRect(x0, y0, w, h);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // the same floor every time
  for (let i = 0; i < 260; i++) { const x = x0 + rnd() * w, y = y0 + rnd() * h, r = 14 + rnd() * 60, s = g.createRadialGradient(x, y, 0, x, y, r); const v = rnd() > 0.5 ? '255,255,255' : '70,74,90'; s.addColorStop(0, `rgba(${v},0.07)`); s.addColorStop(1, `rgba(${v},0)`); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 5200; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(50,52,66,.1)'; g.fillRect(x0 + rnd() * w, y0 + rnd() * h, 0.5 + rnd(), 0.5 + rnd()); }
  g.strokeStyle = 'rgba(70,72,88,.22)'; g.lineWidth = 0.5; for (let x = 23; x < x0 + w; x += 59.4) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + h); g.stroke(); } for (let y = 56.8; y < y0 + h; y += 49.3) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + w, y); g.stroke(); }

  // Gangways: dark lane, yellow edge. One drawing for all, so that crossings stay open.
  const lanes = GANGWAYS.map((d) => new Path2D(d)); g.lineJoin = 'round'; g.strokeStyle = '#f2b90c'; g.lineWidth = 3.4; for (const l of lanes) g.stroke(l); g.fillStyle = '#434957'; for (const l of lanes) g.fill(l, 'evenodd');
  g.save(); g.beginPath(); for (let i = 0; i < 900; i++) { g.rect(x0 + rnd() * w, y0 + rnd() * h, 2 + rnd() * 9, 0.4); } const all = new Path2D(); for (const l of lanes) all.addPath(l); g.clip(all, 'evenodd'); g.fillStyle = 'rgba(255,255,255,.07)'; g.fill(); g.restore();
  for (const p of PLACES) { const paint = PAINT[p.c]; if (!paint) continue; const [x, y, bw, bh] = p.b; g.fillStyle = paint[0]; g.globalAlpha = 0.62; g.fillRect(x, y, bw, bh); g.globalAlpha = 1; g.strokeStyle = paint[1]; g.lineWidth = 1.4; g.strokeRect(x + 0.7, y + 0.7, bw - 1.4, bh - 1.4); }
  // Places for pallets: yellow for wood that comes, green for wood that goes.
  const mark = (b: Box, color: string) => { g.strokeStyle = color; g.lineWidth = 1.1; g.strokeRect(b[0] - 1.6, b[1] - 1.6, b[2] + 3.2, b[3] + 3.2); };
  for (const p of PLACES) if (p.c === 'in' || p.c === 'out') mark(p.b, p.c === 'in' ? '#eab308' : '#22a052'); for (const s of Object.values(SPOTS)) for (const b of s.queue) mark(b, '#eab308'); for (const b of SPOTS.PACK.on) mark(b, '#22a052');
  for (const s of [...Object.values(SPOTS).filter((x) => !x.unsure).flatMap((x) => x.boxes), ...OTHERS.filter((o) => o.high > 20).map((o) => o.box)]) if (s[2] > 9) { g.fillStyle = 'rgba(236,238,243,.5)'; g.fillRect(s[0] - 3, s[1] - 3, s[2] + 6, s[3] + 6); }
  // Soft dark edge where something heavy stands on the floor.
  g.save(); g.shadowColor = 'rgba(24,18,40,.6)'; g.shadowBlur = 5 * scale; g.fillStyle = 'rgba(40,36,56,.5)'; for (const b of [...Object.values(SPOTS).flatMap((x) => x.boxes), ...OTHERS.filter((o) => o.high > 20).map((o) => o.box)]) g.fillRect(b[0] + 1, b[1] + 1, b[2] - 2, b[3] - 2); g.restore();

  const write = (text: string, [x, y]: Point, size: number, color: string, up = false) => { g.save(); g.translate(x, y); if (up) g.rotate(Math.PI / 2); g.font = `700 ${size}px "Space Grotesk Variable", "Segoe UI", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; const lines = text.split('\n'); lines.forEach((l, i) => g.fillText(l, 0, (i - (lines.length - 1) / 2) * size * 1.12)); g.restore(); };
  for (const n of GANGWAY_NAMES) write('GANGWAY', n.at, 11, 'rgba(255,255,255,.86)', n.up);
  write('NPD / PILOT\nMATERIAL\nSTORAGE AREA', [63.3, 440], 9, '#1d3f77'); write('HOLD MATERIAL', [159, 462], 8.4, '#6b5200'); write('NPD MATERIAL STORAGE AREA', [112, 590], 10, '#7a3d00'); write('PRESSURE TANK AREA', [762, 112], 5.4, '#7c1a15'); write('OFFICE AREA', [172, 497], 6, '#432c60');
  for (const n of NOTES) if (/TROLLEY|RACK|PALLET/.test(n.text) && !/^RACK/.test(n.text)) write(n.text, n.at, n.size, 'rgba(50,46,62,.7)', n.up);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------------------------------------------------------------- things that stand on the floor
const mid = ([x, z, w, d]: Box): Point => [x + w / 2, z + d / 2];
function pallet(k: Kit, b: Box) {
  const [x, z, w, d] = b, along = w > d; for (let i = 0; i < 3; i++) k.box('#9a6d3b', along ? x + w / 2 : x + 1.4 + i * ((w - 2.8) / 2), along ? z + 1.4 + i * ((d - 2.8) / 2) : z + d / 2, along ? w : 1.8, along ? 1.8 : d, 0, 1.6);
  const n = Math.round((along ? w : d) / 4.2); for (let i = 0; i < n; i++) { const at = ((along ? w : d) / n) * (i + 0.5); k.box(i % 2 ? '#c79a61' : '#bd8e54', along ? x + at : x + w / 2, along ? z + d / 2 : z + at, along ? 3.3 : w, along ? d : 3.3, 1.6, 0.8); }
}
const load = (k: Kit, b: Box, n: number, i: number) => { const [cx, cz] = mid(b); sheet(k, cx, cz, b[2] - 3 - (i % 3), b[3] - 3 - (i % 2), 2.4, n, [C.wood, C.wood2, '#d6b083'][i % 3]); };
const table = (k: Kit, b: Box, top = C.light, h = 9) => { k.slab(top, b, h, 1.4, { r: 0.3 }); k.legs(C.grey, [b[0] + 0.5, b[1] + 0.5, b[2] - 1, b[3] - 1], h, 1.1); };
const rollers = (k: Kit, [x, z, w, d]: Box, c = '#2f9e5b') => { for (const s of [z + 0.8, z + d - 0.8]) k.box(c, x + w / 2, s, w, 1.4, 6.4, 2.2); const n = Math.round(w / 3.4); for (let i = 0; i < n; i++) k.tube(C.steel, x + (w / n) * (i + 0.5), z + d / 2, 0.85, d - 2, 7.6, 'z', metal); for (let i = 0; i < 5; i++) for (const s of [z + 1, z + d - 1]) k.box(c, x + 3 + i * ((w - 6) / 4), s, 1.3, 1.3, 0, 6.4); };

/** Wide belt sander, as in the photo: grey top, blue body, mesh belt, brown hose. */
function costa(k: Kit, [x, z, w, d]: Box) {
  const m = x + w / 2, c = z + d / 2; k.box('#cfd4dc', m, c - 1, w - 14, d - 8, 9, 20, { r: 1.2 }); k.box(C.blue, m, c - 1, w - 13, d - 7, 0, 7.6, { r: 0.8 }); k.box(C.blue, m, c + (d - 8) / 2 - 0.6, w - 14, 1.4, 14, 3); k.box('#8e97a5', m, c, w - 10, d, 7.6, 1.8, metal); k.box(C.blue, m + (w - 14) / 2 - 5, c + (d - 8) / 2 - 0.8, 7, 0.4, 24, 3); k.box(C.dark, m, c + (d - 8) / 2 - 0.8, w - 18, 0.5, 9.6, 3);
  k.hose(C.hose, [[m - 6, 28, c + 1], [m - 6, 34, c], [m - 2, 39, c - 3], [m + 6, 41, c - 7]], 1.8); k.hose(C.hose, [[m + 5, 28, c + 1], [m + 6, 41, c - 7]], 1.8); k.tube(C.steel, m + 6, c - 7, 2.6, 6, 38, 'y', metal); panel(k, x + w - 1, c + 4, Math.PI / 2);
}
function booth(p: Plant, [x, z, w, d]: Box, i: number) {
  const k = p.kit, wall = '#e4e8ee'; k.slab('#b7bec9', [x, z, w, d], 0, 0.8); k.box(wall, x + w / 2, z + 1, w, 2, 0, 27); for (const s of [x + 1, x + w - 1]) k.box(wall, s, z + d / 2, 2, d, 0, 27); k.box(C.dark, x + w / 2, z + 2.4, w - 8, 0.8, 4, 17); for (let j = 0; j < 5; j++) k.box('#8791a1', x + 7 + j * ((w - 14) / 4), z + 3, 5, 0.5, 5, 15); k.slab('#cdd4de', [x, z, w, 13], 27, 1.4); k.box(C.purple, x + w / 2, z + 13, w, 0.6, 24, 4.4); k.box('#ffffff', x + w / 2, z + 11.6, w - 12, 1, 26, 0.7, { m: 'light' }); k.tube(C.steel, x + w / 2, z + 6, 3.4, 12, 28, 'y', metal);
  k.tube(C.steel, x + w / 2, z + d / 2 + 2, 1, 9, 0.8, 'y', metal); k.box(C.wood3, x + w / 2, z + d / 2 + 2, 15, 9, 10, 1.2); p.worker(null, x + w / 2 + (i % 2 ? 9 : -9), z + d - 6, -Math.PI / 2 - (i % 2 ? 0.5 : -0.5));
}
/** Table with holes that sucks the dust away. */
function sanding(p: Plant, b: Box, side: 'x' | 'z') { const k = p.kit; k.slab('#7f8ea6', b, 0, 9.4, { r: 0.6 }); k.slab(C.dark, b, 9.4, 0.8, { inset: 1 }); const [cx, cz] = mid(b); k.box(C.wood, cx, cz, side === 'x' ? 5 : 12, side === 'x' ? 14 : 5, 10.2, 1.2); k.box(C.yellow, cx + 1, cz + 1, 2.4, 2.4, 11.4, 1.8, { r: 0.5 }); if (side === 'x') p.worker(null, b[0] + b[2] + 4, cz, Math.PI); else p.worker(null, cx, b[1] + b[3] + 4.6, -Math.PI / 2); }

export function hall(p: Plant) {
  const k = p.kit; let i = 0, booths = 0;
  for (const place of PLACES) {
    const b = place.b, t = place.text?.replace(/\s+/g, ' ') ?? '', [cx, cz] = mid(b); i++;
    if (place.c === 'in' || place.c === 'out') { pallet(k, b); const n = place.c === 'in' ? 3 + ((i * 5) % 6) : (i * 3) % 5; if (n) load(k, b, n, i); }
    else if (t.startsWith('COSTA')) costa(k, b);
    else if (t === 'SPRAYING BOOTH') booth(p, b, booths++);
    else if (t.includes('SANDING STATION')) sanding(p, b, b[3] > b[2] ? 'x' : 'z');
    else if (t.includes('SANDING QC')) { rollers(k, b); for (const s of [0.25, 0.6]) k.box(C.wood, b[0] + b[2] * s, cz, 16, 8, 8.6, 1.4); }
    else if (t.includes('GLUE')) rollers(k, b, C.orange);
    else if (place.c === 'conveyor') rollers(k, b);
    else if (t === 'ELECTRICAL PANEL') for (let j = 0; j < 5; j++) { const x = b[0] + 7 + j * 14.4; k.box(C.light, x, cz, 13.4, 11, 0, 23, { r: 0.6 }); k.box(C.dark, x, cz + 5.7, 9, 0.3, 14, 5); k.box(C.yellow, x, cz + 5.7, 3, 0.3, 9, 2.6); k.box([C.green, C.red][j % 2], x + 4, cz + 5.7, 1, 0.4, 20.6, 1, { m: 'light' }); }
    else if (t === 'PC TABLE') { table(k, b, C.wood3); for (const s of [-6, 5]) { k.box(C.black, cx + s, cz - 2, 6.4, 0.8, 11.4, 4.4); k.box('#8fd0ff', cx + s, cz - 1.5, 5.4, 0.2, 12, 3.2, { m: 'light' }); } for (const [x, z, a] of [[cx - 6, b[1] + 19, -Math.PI / 2], [cx + 5, b[1] + 19, -Math.PI / 2], [cx + 15, cz + 1, Math.PI]] as const) p.worker(null, x, z, a); }
    else if (t.includes('PRESS TABLE')) { table(k, b, C.steel); load(k, [b[0], b[1] + 4, b[2], b[3] - 8], 0, 1); }
    else if (t.includes('PRESS M/C TABLE')) { table(k, b, C.steel); k.box(C.wood, cx, cz, b[2] - 6, b[3] - 5, 10.4, 1.6); }
    else if (t.includes('PRESS M/C')) { for (const s of [b[1] + 3, b[1] + b[3] - 3]) for (const x of [b[0] + 2.6, b[0] + b[2] - 2.6]) k.box(C.blue, x, s, 4, 4, 0, 28); k.slab(C.blue, b, 0, 6, { inset: 1 }); k.slab(C.steel, b, 8, 2, { inset: 1.4, m: 'metal' }); k.slab(C.steel, b, 14, 2, { inset: 1.4, m: 'metal' }); k.slab(C.blue, b, 22, 7, { r: 1 }); for (const s of [0.3, 0.7]) k.tube(C.steel, cx, b[1] + b[3] * s, 2.4, 7, 16, 'y', metal); stripes(k, cx, b[1] + b[3] + 0.2, b[2] - 2, 23.4); }
    else if (place.c === 'tank') for (const [x, z, r, h] of [[cx - 11, cz - 9, 8, 26], [cx + 10, cz - 9, 8, 26], [cx - 9, cz + 12, 5.5, 18], [cx + 9, cz + 12, 5.5, 18]]) { k.tube(C.red, x, z, r, h - 5, 3, 'y', { seg: 24 }); k.ball('#b8241f', x, z, r * 0.99, h - 3); k.tube(C.dark, x, z, r * 0.7, 3, 0); k.tube(C.steel, x, z, 1, 5, h + r - 5, 'y', metal); k.box(C.light, x, z + r, 3, 0.6, h * 0.55, 3, { r: 0.3 }); }
    else if (place.c === 'homag') { k.box('#d8dbe0', cx, cz - 3, b[2] - 4, 20, 0, 25, { r: 1.4 }); k.box('#8f1d22', cx, cz + 7.2, b[2] - 4, 0.5, 19, 3); k.box('#2d3340', cx - 5, cz + 7.2, 24, 0.5, 8, 9, glass); k.slab(C.grey, [b[0] + 2, b[1] + 25, b[2] - 4, 7], 0, 9); panel(k, b[0] + b[2] - 3, cz + 13, Math.PI / 2); }
    else if (t.includes('BOARD MAKING')) { k.box('#e9ebef', cx, cz, b[2], b[3] - 6, 0, 6); for (const s of [-15, 15]) k.box(C.purple, cx + s, cz, 5, b[3], 0, 24, { r: 0.8 }); k.box(C.purple, cx, cz, b[2], b[3] - 4, 17, 7, { r: 1 }); k.box(C.yellow, cx, cz + b[3] / 2 - 1.8, 12, 0.3, 19, 3); k.box(C.wood3, cx, cz, 22, 18, 8.8, 1.6); }
    else if (t === 'RIB SAW') { k.box(C.teal, cx, cz, b[2] - 4, b[3] - 3, 0, 12, { r: 1 }); k.box(C.light, cx + 5, cz, 9, b[3] - 5, 12, 8, { r: 1 }); k.box(C.steel, cx - 6, cz, 12, b[3] - 4, 9, 1.4, metal); }
    else if (t === 'DSP') { k.box('#dfe3e8', cx, cz - 2, b[2] - 4, 13, 0, 19, { r: 1.2 }); k.box('#40516b', cx, cz + 4.6, b[2] - 14, 0.4, 8, 7, glass); k.box(C.orange, cx, cz + 4.6, b[2] - 6, 0.4, 16.4, 1.2); }
    else if (t.includes('RACK') || t.includes('PANEL')) { k.slab(C.light, b, 0, 16, { r: 0.4 }); k.slab(C.purple, b, 16, 1); }
    else if (place.c === 'npd') { for (let r = 0; r < 7; r++) for (const s of [0, 1]) { const q: Box = [b[0] + 9 + s * 32, b[1] + 12 + r * 32, 27, 18]; if (r === 6 && s) continue; pallet(k, q); load(k, q, 2 + ((r * 3 + s * 5) % 7), r + s); } }
    else if (place.c === 'hold') for (let s = 0; s < 3; s++) { const q: Box = [b[0] + 5 + s * 29, b[1] + 9, 25, 36]; pallet(k, q); load(k, q, 3 + ((s * 4) % 6), s + 1); }
    else if (place.c === 'material') for (let r = 0; r < 2; r++) for (let s = 0; s < 5; s++) { if ((r * 5 + s) % 7 === 3) continue; const q: Box = [b[0] + 8 + s * 33, b[1] + 8 + r * 34, 27, 27]; pallet(k, q); load(k, q, 2 + ((r * 2 + s * 3) % 7), r + s); }
    else if (place.c === 'store') {
      // Racks with boards on both sides of the way that the trolleys take.
      for (let z = b[1] + 8; z < b[1] + b[3] - 34; z += 42) { if (z > 488 && z < 548) continue; for (const [x, dp] of [[b[0] + 14, 20], [b[0] + 50, 24]]) { for (const e of [z, z + 36]) for (const s of [-dp / 2, dp / 2]) k.box(C.blue, x + s, e, 1.6, 1.6, 0, 34); for (const y of [9, 20, 31]) { for (const s of [-dp / 2, dp / 2]) k.box(C.orange, x + s, z + 18, 1.2, 36, y, 1.6); } for (const [lv, y] of [0, 10.6, 21.6].entries()) for (const e of [9, 27]) sheet(k, x, z + e, dp - 2.4, 16, y + (lv ? 0 : 1), 3 + ((Math.round(z) + lv * 3 + e) % 5), [C.wood, C.wood2, '#cfa06a', '#e2bd86'][(lv + e) % 4]); } }
    }
    else if (place.c === 'table' && !t) { if (b[2] * b[3] < 200) { k.slab(C.light, b, 0, 12, { r: 0.6 }); k.slab(C.grey, b, 12, 0.8); } else { k.slab('#6d7a90', b, 0, 11, { r: 1 }); k.slab(C.steel, b, 11, 1.2, { inset: 1, m: 'metal' }); } }
    else if (place.c === 'table') table(k, b, C.wood3);
  }
  for (const [id, s] of Object.entries(SPOTS)) { for (const b of s.queue) if (Math.min(b[2], b[3]) > 9) pallet(k, b); if (id === 'PACK') for (const b of s.on) pallet(k, b); }
  // Packing material, trolleys, office tables, bins.
  for (const z of [70, 86]) { k.box(C.blue, 712, z, 11, 1, 0, 24); } for (const y of [6, 14, 22]) k.box(C.orange, 712, 78, 11, 17, y, 1); for (const [y, z] of [[7, 74], [7, 82], [15, 73], [15, 81]]) k.box('#caa070', 712, z, 8, 6, y, 5);
  for (const [x, z] of [[700, 146], [722, 146]]) { k.box(C.blue, x, z, 14, 9, 2, 1.2); k.box(C.blue, x - 6.6, z, 0.8, 9, 3, 13); k.box('#caa070', x + 1, z, 10, 7, 3.2, 6); }
  for (const z of [128, 142]) { table(k, [747, z - 6, 12, 12], C.wood3); table(k, [790, z - 6, 12, 12], C.wood3); }
  for (const [x, z, c] of [[486, 352, C.green], [612, 445, C.blue], [205, 372, C.yellow], [640, 512, C.green]] as const) k.box(c, x, z, 5, 5, 0, 8, { r: 0.8 });
  // Building: columns along the walls, pipes for the dust.
  const [hx, hz, hw, hd] = HALL; for (let x = 23; x < hx + hw; x += 59.4) for (const z of [hz + 1.5, hz + hd - 1.5]) if (z > 100 || Math.abs(x - hx - hw / 2) > 128) k.box('#d8dae2', x, z, 5, 3, 0, z < 100 ? 42 : 4); for (let z = 106; z < hz + hd - 20; z += 49.3) k.box('#d8dae2', hx + 1.5, z, 3, 5, 0, 42);
}
