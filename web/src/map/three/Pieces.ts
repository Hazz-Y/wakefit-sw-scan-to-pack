/** The pieces in 3D: a board on a tray in the colour of its order. On the way they lie on a trolley that a person pushes. */
import { BoxGeometry, CircleGeometry, Color, type BufferGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3, type Material } from 'three';
import { Walk, type Dot, type MapPiece } from '../Walk';
import { Kit, MATERIALS } from './kit';

const UP = new Vector3(0, 1, 0), HIDE = new Matrix4().makeScale(0, 0, 0), WOODS = ['#e3b87c', '#d3a05f', '#eccb98', '#c99557'].map((c) => new Color(c)), LOST = new Color('#d3221f'), PALE = new Color('#a9a6b0');

export const SHIRTS = ['#6b4a8c', '#2c6fb3', '#e8762c'];
/** A simple person who looks to +x. */
export function person(k: Kit, shirt = SHIRTS[0], push = false) {
  k.box('#2e3040', 0, -1.1, 2.4, 1.8, 0, 9, { r: 0.6 }); k.box('#2e3040', 0, 1.1, 2.4, 1.8, 0, 9, { r: 0.6 }); k.box(shirt, 0, 0, 3.4, 5.4, 8.6, 8.4, { r: 1.2 }); k.box('#ffd23a', 0, 0, 3.6, 5.6, 11.6, 0.9);
  for (const s of [-3.2, 3.2]) { k.box(shirt, 0.8, s, 3.6, 1.5, 13, 1.7, { r: 0.5, rz: push ? -0.25 : -0.5 }); k.box('#b98a66', 3.2, s * 0.9, 2.6, 1.3, push ? 11.8 : 11.2, 1.4, { r: 0.5 }); }
  k.ball('#b98a66', 0, 0, 1.9, 19.4); k.tube('#f4f4f6', 0, 0, 2.1, 1.5, 19.7, 'y', { r2: 1.5 }); k.box('#f4f4f6', 1.6, 0, 1.6, 2.8, 19.7, 0.4);
}
const cart = () => { const k = new Kit(); k.box('#2f3a55', 0, 0, 10.4, 7, 3.4, 1, { r: 0.3 }); for (const x of [-4, 4]) for (const z of [-2.7, 2.7]) k.tube('#1d1d22', x, z, 1.4, 1, 1.4, 'z', { seg: 10 }); for (const z of [-2.9, 2.9]) k.box('#8e97a8', -5, z, 0.7, 0.7, 4, 8); k.box('#8e97a8', -5, 0, 0.7, 6.4, 11.6, 0.7); return k.geometry(); };
const pusher = () => { const k = new Kit(); person(k, SHIRTS[1], true); return k.geometry(); };

export class Pieces extends Walk {
  readonly group = new Group(); private size = 0; private tray!: InstancedMesh; private board!: InstancedMesh; private cart!: InstancedMesh; private man!: InstancedMesh; private shade!: InstancedMesh;
  private made = { tray: new BoxGeometry(7.2, 1.3, 5.8), board: new BoxGeometry(7.8, 1.5, 2.5), cart: cart(), man: pusher(), shade: new CircleGeometry(1, 16).rotateX(-Math.PI / 2) };
  private stuff = { tray: new MeshStandardMaterial({ roughness: 0.5 }), board: new MeshStandardMaterial({ roughness: 0.7 }), shade: new MeshBasicMaterial({ color: '#14101f', transparent: true, opacity: 0.32, depthWrite: false }) };
  private color: (o: number) => string = () => '#888888'; private only: number | null = null; private m = new Matrix4(); private q = new Quaternion(); private p = new Vector3(); private s = new Vector3(); private c = new Color();

  protected create(d: Dot) { return d; }
  protected moved() {}
  protected gone() {}

  private grow(n: number) {
    if (n <= this.size) return; this.size = Math.max(128, Math.ceil(n * 1.5)); this.group.children.forEach((c) => (c as InstancedMesh).dispose()); this.group.clear();
    const make = (g: BufferGeometry, m: Material) => { const x = new InstancedMesh(g, m, this.size); x.frustumCulled = false; x.instanceMatrix.setUsage(DynamicDrawUsage); x.receiveShadow = true; this.group.add(x); return x; };
    this.tray = make(this.made.tray, this.stuff.tray); this.board = make(this.made.board, this.stuff.board); this.cart = make(this.made.cart, MATERIALS.paint); this.man = make(this.made.man, MATERIALS.paint); this.shade = make(this.made.shade, this.stuff.shade);
  }
  update(pieces: MapPiece[], color: (o: number) => string, travel: number, only: number | null) { this.sync(pieces, travel); this.color = color; this.only = only; }

  private put(mesh: InstancedMesh, i: number, x: number, y: number, z: number, turn: number, size: number, wide = size) { this.q.setFromAxisAngle(UP, -turn); mesh.setMatrixAt(i, this.m.compose(this.p.set(x, y, z), this.q, this.s.set(size, size, wide))); }
  /** Writes the places of all pieces for this frame. */
  draw(now: number) {
    this.grow(this.dots.size); let i = 0;
    for (const d of this.dots.values()) {
      const [x, z] = d.at, dim = this.only !== null && d.piece.o !== this.only, lost = d.bye !== undefined && d.piece.st !== 'DONE', size = (dim ? 0.55 : d.walk ? 1.25 : 1) * (d.bye !== undefined ? Math.max(0.01, d.left) : 1), turn = d.turn, cos = Math.cos(turn), sin = Math.sin(turn);
      this.put(this.tray, i, x, d.high + 0.65, z, turn, size); this.put(this.board, i, x, d.high + 1.3 + 0.75 * size, z, turn, size);
      this.tray.setColorAt(i, lost ? LOST : dim ? PALE : this.c.set(this.color(d.piece.o))); this.board.setColorAt(i, lost ? LOST : dim ? PALE : WOODS[d.piece.id % WOODS.length]);
      if (d.walk) { const bob = Math.abs(Math.sin(now / 130 + d.piece.id)) * 0.7; this.put(this.cart, i, x, 0, z, turn, size); this.put(this.man, i, x - cos * 10.6, bob, z - sin * 10.6, turn, size); this.put(this.shade, i, x - cos * 2, 0.35, z - sin * 2, turn, 11, 6); }
      else { this.cart.setMatrixAt(i, HIDE); this.man.setMatrixAt(i, HIDE); this.shade.setMatrixAt(i, HIDE); }
      i++;
    }
    for (const mesh of this.group.children as InstancedMesh[]) { mesh.count = i; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
  }
  dispose() { this.clear(); for (const c of this.group.children) (c as InstancedMesh).dispose(); for (const x of [...Object.values(this.made), ...Object.values(this.stuff)]) x.dispose(); }
}
