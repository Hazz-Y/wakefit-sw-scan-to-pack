/** A small box of building parts. Everything is put together from boxes and round parts, and drawn in very few steps. */
import { BoxGeometry, BufferAttribute, type BufferGeometry, Color, CylinderGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Euler, SphereGeometry, TorusGeometry, Vector3, type Material, type Object3D } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Box } from '../layout';

export type Finish = 'paint' | 'metal' | 'glass' | 'light';
/** Shared by everything, colours are in the geometry. */
export const MATERIALS: Record<Finish, Material> = {
  paint: new MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.02 }),
  metal: new MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.75 }),
  glass: new MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.4 }),
  light: new MeshBasicMaterial({ vertexColors: true }),
};
interface Opt { m?: Finish; /** rounded edges */ r?: number; ry?: number; rx?: number; rz?: number }
const one = new Vector3(1, 1, 1);

export class Kit {
  private parts: Record<Finish, BufferGeometry[]> = { paint: [], metal: [], glass: [], light: [] };
  private m = new Matrix4();

  /** Everything built inside fn is placed at x, z (numbers of the drawing), turned by ry. */
  at(x: number, z: number, ry: number, fn: () => void, y = 0) { const was = this.m; this.m = was.clone().multiply(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, ry, 0)), one)); fn(); this.m = was; }
  private add(g: BufferGeometry, c: string, x: number, y: number, z: number, o: Opt) {
    const s = g.index ? g.toNonIndexed() : g; s.deleteAttribute('uv'); const n = s.attributes.position.count, col = new Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    s.setAttribute('color', new BufferAttribute(a, 3)); s.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), one)); s.applyMatrix4(this.m); this.parts[o.m ?? 'paint'].push(s);
  }
  /** x, z: the middle. y: the underside. */
  box(c: string, x: number, z: number, w: number, d: number, y: number, h: number, o: Opt = {}) { this.add(o.r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(o.r, w / 2.01, h / 2.01, d / 2.01)) : new BoxGeometry(w, h, d), c, x, y + h / 2, z, o); }
  /** The same, with the corner and size of a box of the drawing. inset: smaller by this on all sides. */
  slab(c: string, [x, z, w, d]: Box, y: number, h: number, o: Opt & { inset?: number } = {}) { const i = o.inset ?? 0; this.box(c, x + w / 2, z + d / 2, w - i * 2, d - i * 2, y, h, o); }
  /** A round part. axis: the way it points. y: the underside, or the middle when it lies down. */
  tube(c: string, x: number, z: number, r: number, h: number, y: number, axis: 'x' | 'y' | 'z' = 'y', o: Opt & { r2?: number; seg?: number } = {}) { this.add(new CylinderGeometry(o.r2 ?? r, r, h, o.seg ?? 16), c, x, axis === 'y' ? y + h / 2 : y, z, { ...o, rx: axis === 'z' ? Math.PI / 2 : o.rx, rz: axis === 'x' ? Math.PI / 2 : o.rz }); }
  ball(c: string, x: number, z: number, r: number, y: number, o: Opt = {}) { this.add(new SphereGeometry(r, 12, 8), c, x, y, z, o); }
  ring(c: string, x: number, z: number, r: number, thick: number, y: number, o: Opt = {}) { this.add(new TorusGeometry(r, thick, 6, 20), c, x, y, z, o); }
  /** A hose or a pipe through points [x, y, z]. */
  hose(c: string, points: [number, number, number][], r: number, o: Opt = {}) {
    for (let i = 1; i < points.length; i++) { const a = new Vector3(...points[i - 1]), b = new Vector3(...points[i]), dir = b.clone().sub(a), len = dir.length(); const g = new CylinderGeometry(r, r, len, 8); g.applyMatrix4(new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize()))); const mid = a.add(b).multiplyScalar(0.5); this.add(g, c, mid.x, mid.y, mid.z, o); if (i > 1) this.ball(c, points[i - 1][0], points[i - 1][2], r, points[i - 1][1], o); }
  }
  /** Four legs under a table. */
  legs(c: string, [x, z, w, d]: Box, h: number, t = 1.1, o: Opt = { m: 'metal' }) { for (const [a, b] of [[t, t], [w - t, t], [t, d - t], [w - t, d - t]]) this.box(c, x + a, z + b, t, t, 0, h, o); }

  geometry(m: Finish = 'paint') { return mergeGeometries(this.parts[m]); }
  build(shadows = true): Group {
    const g = new Group();
    for (const m of Object.keys(this.parts) as Finish[]) if (this.parts[m].length) { const mesh = new Mesh(mergeGeometries(this.parts[m]), MATERIALS[m]); for (const p of this.parts[m]) p.dispose(); mesh.castShadow = shadows && m !== 'light'; mesh.receiveShadow = m !== 'light'; mesh.matrixAutoUpdate = false; g.add(mesh); }
    return g;
  }
}
/** A part that moves while its machine works. go: called each frame with the working time of the machine. */
export interface Mover { station: string; o: Object3D; go: (o: Object3D, t: number) => void }
export interface Crew { station: string | null; x: number; z: number; turn: number }
export interface Lamp { station: string; x: number; y: number; z: number }
export class Plant {
  kit = new Kit(); movers: Mover[] = []; crew: Crew[] = []; lamps: Lamp[] = [];
  /** x, z, y: the point the part turns around. */
  mover(station: string, x: number, z: number, y: number, build: (k: Kit) => void, go: Mover['go']) { const k = new Kit(); build(k); const o = k.build(false); o.position.set(x, y, z); this.movers.push({ station, o, go }); }
  worker(station: string | null, x: number, z: number, turn = 0) { this.crew.push({ station, x, z, turn }); }
  /** The light on a pole that every machine has. */
  lamp(station: string, x: number, z: number, y: number) { this.kit.box('#5d5a63', x, z, 0.9, 0.9, y, 7, { m: 'metal' }); this.lamps.push({ station, x, y: y + 9, z }); }
}
