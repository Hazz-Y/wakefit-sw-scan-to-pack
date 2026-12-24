/** The machines in 3D. Shapes and colours follow the photos; places and sizes follow the drawing. Pieces lie 11 above the floor on a machine. */
import { SPOTS, type Box } from '../layout';
import type { Kit, Plant } from './kit';

export const C = { white: '#f1f2f4', light: '#d5d9df', grey: '#969da8', dark: '#3b3e48', black: '#24252b', blue: '#1b5fc6', navy: '#12305e', green: '#56b52c', teal: '#0d7a78', yellow: '#f7c40a', red: '#d23230', orange: '#ee7b22', wood: '#dcae70', wood2: '#c58d4e', wood3: '#e8c793', steel: '#bcc2ca', hose: '#a06f42', purple: '#6b4a8c' };
const TOP = 10.8, metal = { m: 'metal' } as const, glass = { m: 'glass' } as const, light = { m: 'light' } as const;
const wave = (t: number, s = 1) => Math.sin(t * s) * 0.5 + 0.5;

/** Yellow and black stripes along x. */
const stripes = (k: Kit, x: number, z: number, w: number, y: number, h = 1.3, d = 0.3) => { const n = Math.max(2, Math.round(w / 1.6)); for (let i = 0; i < n; i++) k.box(i % 2 ? C.black : C.yellow, x - w / 2 + (w / n) * (i + 0.5), z, w / n, d, y, h); };
/** A screen on a stand, for the person at the machine. It faces the side that turn points to. */
const panel = (k: Kit, x: number, z: number, turn = Math.PI / 2, y = 0) => k.at(x, z, -turn, () => { k.box(C.light, 0, 0, 2, 2.4, 0, 12, { r: 0.4 }); k.box(C.dark, 0.6, 0, 1.4, 6.4, 12, 5.2, { r: 0.4 }); k.box('#7cc7ff', 1.4, 0, 0.12, 5.4, 12.6, 4, light); }, y);
const saw = (k: Kit, r: number) => { k.tube(C.steel, 0, 0, r, 0.4, 0, 'x', { ...metal, seg: 24 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.box(C.grey, 0, Math.sin(a) * r, 0.5, 0.7, Math.cos(a) * r - 0.35, 0.7, { ...metal, rx: a }); } };
const sheet = (k: Kit, x: number, z: number, w: number, d: number, y: number, n: number, c = C.wood) => { for (let i = 0; i < n; i++) k.box(i % 2 ? C.wood3 : c, x + ((i * 7) % 3) * 0.2, z, w, d, y + i * 1.1, 1, {}); };

/** Selco beam saw: the long white body stands across, four tables in front, the panels come from the right. */
function beam(p: Plant, [x, z, w, d]: Box) {
  const k = p.kit, m = z + d / 2, bz = z - 15, bd = d + 30; // the body is longer than the feeding table, as on the drawing
  k.box(C.white, x + 6, m, 12, bd, 3, 9, { r: 1 }); k.box(C.dark, x + 6, m, 11, bd - 2, 0, 3); k.box(C.white, x + 7, m, 13, bd, 14, 14, { r: 1.6 }); k.box(C.black, x + 6, m, 10, bd - 4, 11.9, 2.2);
  k.box('#4f6076', x + 0.4, m - 8, 0.5, bd * 0.5, 18, 6, glass); k.box(C.green, x + 0.4, m + bd * 0.34, 0.5, 14, 20, 4); k.box(C.blue, x + 0.3, m + bd * 0.34, 0.6, 14, 25, 2.4);
  for (let i = 0; i < 5; i++) k.box(C.yellow, x + 0.4, z + 6 + i * 11, 0.5, 2, 12, 1.4);
  for (let i = 0; i < 4; i++) { const tz = z + 6 + i * ((d - 12) / 3); k.box(C.white, x - 11, tz, 4.5, 6, 0, 9, { r: 0.8 }); k.box(C.white, x - 9.5, tz, 21, 9.4, 9, 1.4, { r: 0.6 }); k.box(C.black, x - 9.5, tz, 19.6, 8, 10.3, 0.5); }
  k.slab(C.light, [x + 14, z + 2, w - 18, d - 4], 7.6, 2.4); k.legs(C.grey, [x + 16, z + 3, w - 22, d - 6], 7.6, 2); for (let i = 0; i < 15; i++) k.tube(C.steel, x + 18 + i * ((w - 24) / 14), m, 0.9, d - 7, 10.2, 'z', metal);
  for (const s of [z + 1.6, z + d - 1.6]) k.box(C.white, x + w / 2 + 5, s, w - 12, 2.6, 6, 6.4, { r: 0.6 });
  panel(k, x - 3, bz - 1, Math.PI); for (const s of [0.25, 0.75]) { k.tube(C.steel, x + 9, bz + bd * s, 2, 22, 28, 'y', metal); k.tube(C.steel, x + 9, bz + bd * s, 2.5, 1.2, 33, 'y', metal); }
  p.mover('BEAM', x + w / 2 + 14, m, 0, (q) => { sheet(q, -20, 0, 42, d - 14, 11.2, 3); q.box(C.white, 6, 0, 5, d - 2, 13, 4.5, { r: 0.8 }); q.box(C.blue, 3.4, 0, 0.3, d - 6, 14.4, 1.4); for (let i = 0; i < 6; i++) q.box(C.dark, 1.5, -d / 2 + 7 + i * ((d - 14) / 5), 5, 1.4, 11.6, 1.6); }, (o, t) => { o.position.x = x + w / 2 + 14 - wave(t, 0.7) * 13; });
  p.mover('BEAM', x - 0.6, m, 13, (q) => { q.box(C.red, 0, 0, 0.8, 5, -0.6, 2.2); saw(q, 2.2); }, (o, t) => { o.position.z = m + Math.sin(t * 1.4) * (d / 2 - 5); });
  p.worker('BEAM', x - 25, z + d * 0.32, 0);
}

export const MACHINES: Record<string, (p: Plant) => void> = {
  BEAM: (p) => { const [a, b] = SPOTS.BEAM.boxes; beam(p, a); beam(p, b); p.lamp('BEAM', a[0] + 7, a[1] + 60, 28); p.lamp('BEAM', b[0] + 7, b[1] + 60, 28); },

  /** KDT-832: white, dark blue window, red line, table with a black and white roller. */
  KDT: (p) => {
    const k = p.kit, [x, z, w, d] = SPOTS.KDT.boxes[0], m = z + d / 2;
    k.box(C.white, x + w - 8, m, 15, d - 2, 2, 26, { r: 1.4 }); k.box(C.dark, x + w - 8, m, 14, d - 3, 0, 2); k.box(C.navy, x + w - 15.6, m, 0.5, d * 0.62, 15, 8, glass); k.box(C.red, x + w - 15.6, m, 0.4, d * 0.8, 24.6, 0.9); k.box(C.black, x + w - 15.6, m, 0.4, d * 0.8, 25.7, 0.5);
    k.box(C.navy, x + w - 8, z + d - 0.9, 9, 0.4, 15, 8, glass); k.box(C.red, x + w - 8, z + d - 0.9, 13, 0.4, 24.6, 0.9);
    k.slab(C.white, [x + 1, z + 4, 17.5, d - 8], 0, 8.4, { r: 1 }); k.slab(C.dark, [x + 1, z + 3, 18, d - 6], 8.4, 2); for (let i = 0; i < 12; i++) k.box(i % 2 ? C.black : C.white, x + 1.8 + i * 1.5, z + d - 2.4, 1.5, 2, 8.6, 2);
    for (let i = 0; i < 11; i++) k.tube(C.steel, x + 10, z + 8 + i * 6.7, 0.7, 16, 10.1, 'x', metal);
    k.at(x + 9, z + d - 0.8, 0, () => stripes(k, 0, 0, 16, 3)); panel(k, x + w + 2, z + d - 4, Math.PI / 2); for (const s of [0.3, 0.7]) k.tube(C.steel, x + w - 7, z + d * s, 2.2, 14, 28, 'y', metal);
    p.mover('KDT', x + 9.5, m, 0, (q) => { for (const s of [-9.6, 9.4]) q.box(C.white, s, 0, 2, 11, 8, 12, { r: 0.5 }); q.box(C.white, 0, 0, 21, 11, 17, 7, { r: 1 }); q.box(C.blue, 0, 5.6, 14, 0.4, 19, 3); q.box(C.blue, -10.7, 0, 0.3, 8, 19, 3); q.box(C.dark, 0, 0, 7, 6, 13.4, 4); }, (o, t) => { o.position.z = m + Math.sin(t * 0.9) * (d / 2 - 14); });
    p.lamp('KDT', x + w - 8, z + 8, 28); p.worker('KDT', x - 3, z + d - 14, 0); p.worker('KDT', x + 6, z + d + 5, -Math.PI / 2);
  },

  /** Biesse Rover A: white gantry with a bright green base, black pods on rails. */
  ROVER: (p) => {
    const k = p.kit, [x, z, w, d] = SPOTS.ROVER.boxes[0], bz = z + 42;
    k.slab(C.white, [x + 4, z + 32, w - 10, 21], 0, 5.5, { r: 1 }); k.slab(C.black, [x + 5, z + 33, w - 12, 19], 5.5, 1.2); for (let i = 0; i < 11; i++) { const px = x + 13 + i * 10.4; k.box(C.dark, px, bz, 3, 19, 6.7, 1.8, metal); for (const s of [-6, 0, 6]) k.box(C.black, px, bz + s, 4, 3.4, 8.5, 2.3, { r: 0.4 }); }
    k.slab(C.light, [x + 4, z + 27, w - 10, 3], 0, 9); k.box(C.white, x + 14, z + 11, 22, 14, 0, 24, { r: 1.2 }); k.box(C.green, x + 14, z + 18.2, 22, 0.4, 3, 3); k.box(C.dark, x + 34, z + 11, 12, 12, 0, 15, { r: 0.8 }); k.tube(C.steel, x + 34, z + 11, 3.5, 2, 15, 'y', metal);
    for (let i = 0; i <= 12; i++) k.box(C.yellow, x + 1 + i * ((w - 2) / 12), z + 1, 0.8, 0.8, 0, 17); for (const y of [2, 9, 16]) k.box(C.dark, x + w / 2, z + 1, w - 2, 0.35, y, 0.5); for (const y of [5.5, 12.5]) k.box(C.dark, x + w / 2, z + 1, w - 2, 0.2, y, 0.25);
    k.hose(C.black, [[x + 30, 24, z + 14], [x + 48, 34, z + 14], [x + w * 0.6, 34, z + 26]], 0.8); panel(k, x + w - 5, z + d + 1, Math.PI / 2);
    p.mover('ROVER', x + w * 0.62, bz, 0, (q) => { q.box(C.white, 0, -14.6, 22, 9, 1, 28, { r: 1.4 }); q.box(C.white, 0, -1, 22, 25, 18, 11, { r: 1.6 }); q.box(C.green, 0, 11.7, 22, 0.5, 19, 2.8); q.box(C.black, 5.5, 11.8, 9, 0.5, 22.6, 4.6, glass); q.box(C.green, -11.2, -1, 0.4, 24, 19, 2.8); q.box(C.black, -11.2, 2, 0.4, 12, 22.6, 4.6, glass); q.box(C.dark, 0, 1, 7, 7, 13.6, 5); q.tube(C.steel, 0, 1, 0.8, 3, 11.4, 'y', metal); q.box(C.black, 0, 11.4, 21, 0.8, 13.4, 5); }, (o, t) => { o.position.x = x + w * 0.62 + Math.sin(t * 0.8) * (w * 0.27); });
    p.lamp('ROVER', x + 8, z + 11, 24); p.worker('ROVER', x + w - 24, z + d + 5, -Math.PI / 2);
  },

  /** Two Bacci machines: the rotary copy shaper with its turning table, and the master machine with two tables. */
  BACCI: (p) => {
    const k = p.kit, [a, b] = SPOTS.BACCI.boxes; const cx = a[0] + 17, cz = a[1] + 66;
    k.box(C.light, cx, a[1] + 20, 32, 34, 0, 27, { r: 1.4 }); k.box(C.teal, cx, a[1] + 37.2, 26, 0.5, 11, 11, glass); k.box(C.teal, cx, a[1] + 37.2, 32, 0.4, 23.4, 1.6); k.box(C.dark, cx, a[1] + 20, 30, 32, 27, 1); k.tube(C.steel, cx - 7, a[1] + 14, 2.6, 14, 28, 'y', metal); k.tube(C.steel, cx + 7, a[1] + 14, 2.6, 14, 28, 'y', metal);
    k.tube(C.dark, cx, cz, 9, 6, 0); k.tube(C.light, cx, cz, 17, 1.4, 1, 'y', { seg: 28 }); k.box(C.teal, cx - 14, cz + 26, 8, 8, 0, 21, { r: 1 }); k.box(C.light, cx - 8, cz + 22, 15, 5, 20, 5, { r: 1 });
    k.slab(C.light, [a[0] + 33, a[1] + 8, 10.5, a[3] - 26], 9.4, 1.4); k.legs(C.grey, [a[0] + 33, a[1] + 8, 10.5, a[3] - 26], 9.4);
    p.mover('BACCI', cx, cz, 6, (q) => { q.tube(C.steel, 0, 0, 15.5, 2, 0, 'y', { ...metal, seg: 28 }); q.tube(C.dark, 0, 0, 4, 6, 2); for (let i = 0; i < 6; i++) q.at(0, 0, (i * Math.PI) / 3, () => { q.box(C.dark, 9.5, 0, 9, 3, 2, 1.6); q.box(i % 2 ? C.wood : C.wood3, 10, 0, 10, 2.2, 3.6, 2.2, { r: 0.8 }); q.box(C.red, 7, 0, 1.4, 3.6, 3.6, 3); }); }, (o, t) => { o.rotation.y = -t * 0.8; });
    const [x, z, w, d] = b, mx = x + w / 2; k.box(C.light, mx, z + 14, w - 2, 26, 0, 28, { r: 1.6 }); k.box(C.dark, mx, z + 14, w - 4, 25, 28, 1); k.box(C.teal, mx, z + 27.2, w - 8, 0.5, 23.4, 2); k.box('#33505a', mx, z + 27.2, w - 12, 0.5, 11, 11, glass);
    k.box(C.light, mx, z + 43, 42, 18, 0, 6, { r: 1 }); for (const s of [-10.5, 10.5]) { k.box(C.steel, mx + s, z + 43, 19, 16, 8.4, 2.2, metal); k.box(C.dark, mx + s, z + 43, 7, 7, 6, 2.6); } k.tube(C.steel, mx, z + 10, 3, 12, 29, 'y', metal); panel(k, x + w + 1, z + 44, 0);
    p.mover('BACCI', mx, z + 30, 0, (q) => { q.box(C.teal, 0, -1, 8, 7, 17, 7, { r: 0.8 }); q.tube(C.steel, 0, 1, 1, 4, 13.4, 'y', metal); }, (o, t) => { o.position.x = mx + Math.sin(t * 1.1) * 14; });
    p.lamp('BACCI', cx + 10, a[1] + 30, 28); p.lamp('BACCI', x + w - 6, z + 6, 28); p.worker('BACCI', a[0] + 50, a[1] + 58, Math.PI); p.worker('BACCI', x - 5, z + 48, 0);
  },

  /** CNC mortiser: white bed with a blue line, a row of clamps, head with an orange hose. */
  MORT: (p) => {
    const k = p.kit, [x, z, w, d] = SPOTS.MORT.boxes[0];
    k.slab(C.white, [x, z + 6, w, 13.5], 0, 7.4, { r: 1 }); k.box(C.blue, x + w / 2, z + d - 0.2, w - 4, 0.4, 3.4, 1.3); k.slab(C.dark, [x + 1, z + 7, w - 2, 11.5], 7.4, 1.2); for (let i = 0; i < 10; i++) { const px = x + 4 + i * 4.3; k.box(C.black, px, z + 12.6, 2, 10, 8.6, 1.8); k.box(C.steel, px, z + 8.6, 2.2, 2.2, 10, 2.8, metal); }
    k.box(C.white, x + w / 2 - 4, z + 2.6, w - 16, 5, 0, 15, { r: 0.8 }); panel(k, x + w + 5, z + 15, Math.PI / 2);
    p.mover('MORT', x + 15, z + 7, 0, (q) => { q.box(C.white, 0, 0, 9, 7, 12, 14, { r: 1 }); q.box(C.dark, 0, 3.7, 6, 0.4, 17, 6, glass); stripes(q, 0, 3.8, 9, 13); q.tube(C.steel, 0, 3, 0.8, 3, 10.4, 'y', metal); q.hose(C.orange, [[0, 26, 0], [3, 32, -2], [9, 34, -4], [15, 30, -5]], 1.7); }, (o, t) => { o.position.x = x + 15 + wave(t, 1.2) * 19; });
    p.lamp('MORT', x + 3, z + 3, 15); p.worker('MORT', x + 38, z + d + 5, -Math.PI / 2);
  },

  /** Tenon machine: dark green, two heads, yellow guard. */
  TENON: (p) => {
    const k = p.kit, [x, z, w, d] = SPOTS.TENON.boxes[0], m = x + w / 2;
    k.box(C.teal, m, z + 5, w, 9, 0, 19, { r: 1.2 }); k.slab(C.teal, [x + 0.5, z + 9, w - 1, d - 10], 0, 9, { r: 0.8 }); k.slab(C.steel, [x, z + 10, w, d - 10], 9, 1.6, metal); k.box(C.yellow, m, z + d + 0.4, w, 0.8, 6.6, 1.2); k.box(C.yellow, m, z + 9.8, 7, 0.4, 12, 5);
    p.mover('TENON', m, z + 11, 15, (q) => { for (const s of [-4, 4]) { q.box(C.dark, s, 0, 3.4, 3.4, 0, 5, { r: 0.4 }); q.tube(C.steel, s, 0, 0.8, 3.4, -3, 'y', metal); } }, (o, t) => { o.position.y = 15 - wave(t, 2.2) * 1.4; });
    p.lamp('TENON', x + 2, z + 3, 19); p.worker('TENON', m, z + d + 6, -Math.PI / 2);
  },

  /** Two sliding panel saws. */
  PS: (p) => {
    const k = p.kit;
    for (const [x, z, w, d] of SPOTS.PS.boxes) {
      const m = x + w / 2, c = z + d / 2; k.box(C.white, m + 4, c, 17, 18, 0, 9, { r: 1 }); k.box(C.dark, m + 4, c + 9.1, 7, 0.4, 3, 4.4); k.box(C.red, m + 9.6, c + 9.2, 1.4, 0.4, 6, 1.4); k.slab(C.steel, [x + 13, z + 6, w - 15, d - 12], 9, 1.6, metal);
      k.box(C.light, x + 6.5, c, 9, d - 2, 9, 1.8, metal); k.box(C.grey, x + 6.5, c, 4, d - 12, 3, 6); k.box(C.black, m + 2, z + 8, w - 10, 2, 10.6, 2); k.tube(C.steel, x + w - 2, c - 6, 1.1, 24, 0, 'y', metal); k.box(C.steel, m + 6, c - 6, 24, 2.2, 22, 2, metal); k.box(C.light, m - 4.5, c - 3, 3.4, 12, 15.4, 4, { r: 0.6 });
      p.mover('PS', m - 6, c, 10.4, (q) => saw(q, 4.4), (o, t) => { o.rotation.x = t * 9; }); p.mover('PS', x + 6.5, c, 10.8, (q) => { q.box(C.light, 2, -5, 16, 1.6, 0, 1.6, metal); q.box(C.wood3, 2.5, 1, 13, 10, 0, 1.2); }, (o, t) => { o.position.z = c + Math.sin(t) * 8; });
      p.lamp('PS', x + w - 3, z + 4, 10.6); p.worker('PS', x + 9, z + d + 2, -Math.PI / 2);
    }
  },

  /** Double miter saw: two green saw heads on one long table. */
  DMS: (p) => {
    const k = p.kit; k.slab(C.light, [461, 257, 21, 37], 8.8, 2, { r: 0.4 }); k.legs(C.grey, [462, 258, 19, 35], 8.8, 1.6); k.box(C.dark, 480.6, 275.5, 1.6, 37, 10.8, 2.4);
    for (const [i, z] of [263, 287].entries()) p.mover('DMS', 481, z, 18, (q) => { q.box(C.green, -4, 0, 9, 3, -0.6, 4, { r: 1.2 }); q.box(C.dark, 1, 3, 5, 4.4, -1.4, 4.4, { r: 0.8 }); q.box(C.black, -8.4, 0, 3, 1.4, 1.6, 1.4); q.at(-3.6, 0, Math.PI / 2, () => saw(q, 4.2)); }, (o, t) => { o.rotation.z = 0.1 + wave(t + i * 1.6, 1.8) * 0.36; });
    p.lamp('DMS', 484, 259, 11); p.worker('DMS', 456, 275, 0);
  },

  /** CNC lathes: white bed on dark green feet, the wood turns. */
  LATHE: (p) => {
    const k = p.kit;
    for (const [i, [x, z, w, d]] of SPOTS.LATHE.boxes.entries()) {
      const m = x + w / 2; k.box(C.teal, m, z + 4.5, w - 1, 9, 0, 16, { r: 1 }); k.box(C.teal, m, z + d - 5, w - 3, 8, 0, 6, { r: 0.8 }); k.box(C.white, m, z + d / 2 + 2, w - 5, d - 6, 6, 4, { r: 0.6 }); k.box(C.white, m, z + 8, w - 4, 6, 10, 9, { r: 0.8 }); k.box(C.white, m, z + d - 4, w - 6, 5, 10, 7, { r: 0.6 }); k.box(C.dark, m, z + d / 2, 1.2, d - 14, 10, 0.8, metal);
      const c = z + d / 2 + 3; p.mover('LATHE', m, c, 14.4, (q) => { const l = d - 18; q.tube(C.wood, 0, 0, 2.1, l * 0.3, 0, 'z', { seg: 8 }); q.tube(C.wood3, 0, -l * 0.32, 1.5, l * 0.36, 0, 'z', { seg: 8, r2: 2.4 }); q.tube(C.wood2, 0, l * 0.32, 2.4, l * 0.36, 0, 'z', { seg: 8, r2: 1.5 }); }, (o, t) => { o.rotation.z = t * 7; });
      const side = i ? 1 : -1; p.mover('LATHE', m + side * 3.6, c, 10, (q) => { q.box(C.white, 0, 0, 4, 6, 0, 13, { r: 0.6 }); q.box(C.teal, -side * 1.6, 0, 3, 3.6, 3, 2.6); q.box(C.dark, 0, 0, 2, 2, 13, 4); }, (o, t) => { o.position.z = c + Math.sin(t * 0.8) * 8; });
      p.lamp('LATHE', m, z + 3, 16); p.worker('LATHE', i ? x - 5 : x + w + 14, z + d / 2 + 4, i ? 0 : Math.PI);
    }
  },

  /** Spindle moulder: blue-green body, long steel table, fence. */
  SM: (p) => {
    const k = p.kit, [x, z, w, d] = SPOTS.SM.boxes[0], m = x + w / 2, c = z + d / 2;
    k.box(C.teal, m, c - 2, w - 0.5, 10, 0, 9, { r: 0.6 }); k.box(C.white, m, c + 5.4, w - 0.5, 5, 0, 9, { r: 0.6 }); k.box(C.steel, m - 3.5, c, w + 7, d, 9, 1.6, metal); for (const s of [-6.5, 6.5]) k.box(C.wood2, m + 2, c + s, 1.6, 9, 10.6, 4); k.box(C.dark, m + 4, c, 4, 7, 10.6, 9, { r: 0.8 }); k.box(C.red, m - 4.8, c - 3, 0.3, 1.6, 5, 1.6);
    p.mover('SM', m, c, 10.6, (q) => { q.tube(C.steel, 0, 0, 1.8, 3, 0, 'y', { ...metal, seg: 6 }); q.tube(C.dark, 0, 0, 0.6, 5, 0, 'y', metal); }, (o, t) => { o.rotation.y = t * 9; });
    p.lamp('SM', m + 3, z + 2, 10.6); p.worker('SM', m - 4, z + d + 5, -Math.PI / 2);
  },

  /** Pin router: an old grey column machine with a round table and an arm above it. */
  PR: (p) => {
    const k = p.kit, [x, z, w, d] = SPOTS.PR.boxes[0], m = x + w / 2, grey = '#8d8a84';
    k.box(grey, m - 1, z + 6, w - 1, 10, 0, 22, { r: 2 }); k.box(grey, m + 3, z + 8, 14, 6, 19, 5, { r: 1.6 }); k.box(grey, m + 7, z + 9, 6, 7, 0, 8.4, { r: 1.4 }); k.box(C.steel, m + 8, z + 11, 17, 15, 8.8, 1.8, { ...metal, r: 0.6 }); k.ring(C.dark, m + 2, z + 16.6, 2.6, 0.4, 6, metal);
    p.mover('PR', m + 8, z + 9, 13, (q) => { q.tube(C.dark, 0, 0, 2.2, 7, 2); q.tube(C.steel, 0, 0, 0.7, 3.4, -1.6, 'y', metal); }, (o, t) => { o.rotation.y = t * 9; o.position.y = 13 - wave(t, 1.6) * 0.8; });
    p.lamp('PR', m - 3, z + 3, 22); p.worker('PR', m + 21, z + 12, Math.PI); p.worker('PR', m + 8, z + 25, -Math.PI / 2);
  },

  /** Six small router tables: blue, black plate, yellow guards. */
  HR: (p) => {
    const k = p.kit; SPOTS.HR.boxes.forEach(([x, z, w, d], i) => {
      k.slab(C.blue, [x, z, w, d], 9, 1.6, { r: 0.4 }); k.legs(C.blue, [x + 0.6, z + 0.5, w - 1.2, d - 1], 9, 1.1, {}); k.box(C.black, x + w / 2, z + d / 2, 5.4, d - 0.6, 10.6, 0.2); k.box(C.dark, x + w / 2, z + 0.8, w - 2, 0.8, 10.6, 2.2); k.box(C.yellow, x + w / 2, z + 1.4, 3.6, 0.9, 10.8, 2.6);
      p.mover('HR', x + w / 2, z + d / 2, 10.6, (q) => { q.tube(C.steel, 0, 0, 0.7, 1.8, 0, 'y', { ...metal, seg: 6 }); q.box(C.dark, 0, 0, 3, 3, -5, 4); }, (o, t) => { o.rotation.y = t * 10; }); if (i % 2 === 0) p.worker('HR', x - 4, z + d / 2, 0);
    }); p.lamp('HR', 122.5, 304, 0); p.lamp('HR', 122.5, 377, 0);
  },

  /** V Tap: two drilling columns that make a thread. */
  VTAP: (p) => {
    const k = p.kit; k.slab(C.steel, [110.5, 273, 39, 10], 9, 1.6, metal); k.legs(C.grey, [111, 273.5, 38, 9], 9);
    for (const [x, z, w, d] of SPOTS.VTAP.boxes) { const m = x + w / 2; k.box(C.light, m, z + d / 2 + 0.6, w - 1, d - 1, 0, 10, { r: 0.6 }); k.tube(C.steel, m, z + 5, 1.3, 20, 4, 'y', metal); k.box(C.blue, m, z + 2, 5.4, 9.4, 20, 5, { r: 1 }); p.mover('VTAP', m, z - 1, 16, (q) => { q.tube(C.dark, 0, 0, 1.3, 3.4, 1); q.tube(C.steel, 0, 0, 0.5, 4, -3, 'y', { ...metal, seg: 6 }); }, (o, t) => { o.position.y = 16 - wave(t, 2.6) * 1.8; o.rotation.y = t * 6; }); }
    p.lamp('VTAP', 130, 286, 9); p.worker('VTAP', 118, 295, -Math.PI / 2); p.worker('VTAP', 141, 268, Math.PI / 2);
  },

  /** Pade: two dark green machines with spindles. */
  PADE: (p) => {
    const k = p.kit; k.slab(C.light, [173.8, 295, 9.4, 33], 9, 1.6); k.legs(C.grey, [174, 295.5, 9, 32], 9);
    for (const [x, z, w, d] of SPOTS.PADE.boxes) { const m = x + w / 2; k.slab(C.teal, [x, z, w, d], 0, 9, { r: 0.8 }); k.box(C.teal, m, z + 2, w - 3, 4, 9, 11, { r: 1 }); k.box(C.yellow, m, z + d + 0.2, w - 3, 0.6, 6.4, 1.1); p.mover('PADE', m, z + 5.4, 15, (q) => { for (const s of [-7, 0, 7]) { q.box(C.dark, s, 0, 3, 2.8, 0, 4, { r: 0.4 }); q.tube(C.steel, s, 0, 0.6, 3.4, -3, 'y', metal); } }, (o, t) => { o.position.y = 15 - wave(t, 2) * 1.6; }); }
    p.lamp('PADE', 152, 298, 20); p.worker('PADE', 161, 333, -Math.PI / 2);
  },

  /** Edge banding: long white machine with an open blue window. */
  EDGE: (p) => {
    const k = p.kit, [x, z, w, d] = SPOTS.EDGE.boxes[0], m = x + w / 2;
    k.slab(C.white, [x + 3, z, w - 6, d], 0, 9, { r: 1 }); k.box(C.blue, x + 8, z + d - 0.1, 4, 0.4, 2, 5); k.box(C.blue, x + w - 8, z + d - 0.1, 4, 0.4, 2, 5); k.box(C.dark, m, z + 5, w - 12, 8, 9, 6.4); for (let i = 0; i < 9; i++) k.box([C.steel, C.orange, C.dark, C.blue][i % 4], x + 11 + i * 6, z + 9.6, 3.4, 3, 9.4, 4 + (i % 3), metal);
    k.box(C.white, m, z + 3, w - 8, 7, 17, 7, { r: 1 }); k.box('#2b4a8f', m, z + 7.4, w - 16, 0.6, 16.4, 6.6, { ...glass, rx: -0.5 }); for (const s of [x + 5, x + w - 5]) k.box(C.white, s, z + 4, 3, 8, 8, 12, { r: 0.6 });
    k.slab(C.light, [x, z + d + 0.6, w, 9.4], 8.8, 1.8); k.legs(C.grey, [x + 2, z + d + 1, w - 4, 8.6], 8.8, 1.4); for (let i = 0; i < 16; i++) k.tube(C.steel, x + 3 + i * 4.3, z + d + 5.3, 0.6, 8.6, 10.4, 'z', metal);
    p.mover('EDGE', x + 3, z + 4, 13, (q) => { q.tube(C.wood, 0, 0, 5, 1.4, 0, 'y', { seg: 20 }); q.box(C.dark, 2.4, 0, 1.4, 1, 1.4, 0.4); q.box(C.dark, -2.4, 0, 1.4, 1, 1.4, 0.4); }, (o, t) => { o.rotation.y = t * 1.6; });
    p.lamp('EDGE', x + w - 8, z + 3, 24); p.worker('EDGE', x + w - 6, z + d + 14, -Math.PI / 2);
  },

  /** Hand saw: a bench with a vice. Its place is not on the drawing. */
  HS: (p) => {
    const k = p.kit, [x, z, w, d] = SPOTS.HS.boxes[0]; k.slab(C.wood2, [x, z + 6, w, d - 6], 9, 1.8, { r: 0.4 }); k.legs(C.wood2, [x + 1, z + 7, w - 2, d - 8], 9, 2, {}); k.box(C.navy, x + 3, z + d - 2, 4, 3, 10.8, 3, { r: 0.4 });
    k.box(C.wood2, x + w / 2, z + 5, w, 1, 9, 9); k.box(C.steel, x + 8, z + 5.8, 9, 0.3, 13, 2.6, metal); k.box(C.red, x + 14, z + 5.8, 3, 0.5, 13, 3); k.box(C.steel, x + 18, z + 5.8, 1, 0.4, 12, 5, metal);
    p.mover('HS', x + 13, z + 11, 13, (q) => { q.box(C.steel, 0, 0, 11, 0.3, -1.4, 2.4, metal); q.box(C.red, 6.5, 0, 3, 0.9, -1.6, 3, { r: 0.4 }); }, (o, t) => { o.position.x = x + 13 + Math.sin(t * 4) * 2.4; }); p.lamp('HS', x + 1, z + 6, 10.8); p.worker('HS', x + 13, z + d + 4, -Math.PI / 2);
  },

  /** Five assembly benches with a frame on each, tools hang above. */
  SA: (p) => {
    const k = p.kit; SPOTS.SA.boxes.forEach(([x, z, w, d], i) => {
      k.slab(C.wood2, [x, z, w, d], 9, 1.8, { r: 0.4 }); k.legs(C.purple, [x + 0.6, z + 0.6, w - 1.2, d - 1.2], 9, 1.5, {}); k.box(C.purple, x + 0.8, z + 2, 1.2, 1.2, 10.8, 13); k.box(C.purple, x + 0.8, z + d - 2, 1.2, 1.2, 10.8, 13); k.box(C.light, x + 0.8, z + d / 2, 1, d - 4, 18, 5.6); for (let j = 0; j < 5; j++) k.box([C.orange, C.dark, C.red][j % 3], x + 1.8, z + 5 + j * 5.6, 1, 1.8, 18.6, 3.4);
      const fx = x + 4.4, fz = z + d - 8; for (const [a, b] of [[-1.8, -4], [1.8, -4], [-1.8, 4], [1.8, 4]]) k.box(C.wood, fx + a, fz + b, 0.9, 0.9, 10.8, 5.6); k.box(C.wood3, fx, fz, 4.6, 9, 16.2, 0.9);
      p.mover('SA', x + 6, z + 8, 14, (q) => { q.box(C.orange, 0, 0, 2.4, 1.6, 0, 3, { r: 0.4 }); q.tube(C.steel, -0.6, 0, 0.3, 2.4, -2.2, 'y', metal); q.hose(C.dark, [[0, 3, 0], [-1, 8, 0], [-4.6, 10, 0]], 0.3); }, (o, t) => { o.position.y = 14 - wave(t + i, 3) * 1.6; o.position.z = z + 8 + wave(t + i, 0.6) * 9; }); p.worker('SA', x + w + 4, z + d * 0.45, Math.PI);
    }); p.lamp('SA', 339.8, 302, 23); p.lamp('SA', 273.8, 302, 23); p.lamp('SA', 203, 302, 23);
  },

  /** Packing conveyor: green frame, steel rollers, cartons at the end. */
  PACK: (p) => {
    const k = p.kit, [x, z, w, d] = SPOTS.PACK.boxes[0], g = '#2f9e5b'; for (const s of [z + 1, z + d - 1]) k.box(g, x + w / 2, s, w, 1.6, 7.6, 2.6); for (let i = 0; i < 7; i++) for (const s of [z + 1.4, z + d - 1.4]) k.box(g, x + 4 + i * ((w - 8) / 6), s, 1.6, 1.6, 0, 7.6); for (let i = 0; i < 34; i++) k.tube(C.steel, x + 2 + i * 3.3, z + d / 2, 0.95, d - 3, 8.8, 'z', metal);
    k.box(C.light, x + 74, z - 9, 18, 9, 9, 1.4); k.legs(C.grey, [x + 65, z - 13.5, 18, 9], 9); k.box(C.dark, x + 74, z - 11, 7, 1, 11.4, 5); k.box('#7cc7ff', x + 74, z - 10.4, 6, 0.2, 12.2, 3.6, light); k.box('#caa070', x + 69, z - 8, 4, 4, 10.4, 3);
    p.mover('PACK', x + 40, z + d / 2, 0, (q) => { q.box(C.white, 0, -8, 3, 2, 0, 21); q.box(C.white, 0, 8, 3, 2, 0, 21); q.box(C.white, 0, 0, 3.4, 18, 19, 3.4, { r: 0.6 }); q.box(C.red, 0, 0, 0.4, 14, 18.6, 0.5, light); }, () => {});
    p.lamp('PACK', x + 40, z - 0.4, 22); p.worker('PACK', x + 60, z + d + 5, -Math.PI / 2); p.worker('PACK', x + 96, z - 6, Math.PI / 2);
  },
};
export { stripes, panel, sheet, TOP };
