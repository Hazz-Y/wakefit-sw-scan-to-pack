/** The SW area in 3D: camera, light, and what happens in each frame. It knows nothing about React. */
import { ACESFilmicToneMapping, AdditiveBlending, Box3, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, MOUSE, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points, PointsMaterial, Quaternion, Ray, Raycaster, Scene, SphereGeometry, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, BoxGeometry, ConeGeometry } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Row } from '../../lib/api';
import { SPOTS, VIEW, type Box, type Point } from '../layout';
import { still, type MapPiece } from '../Walk';
import { floorPicture, HALL, hall, OTHERS } from './hall';
import { Kit, MATERIALS, Plant } from './kit';
import { MACHINES } from './machines';
import { person, Pieces, SHIRTS } from './Pieces';

export type Hit = { station: string } | { other: number } | { piece: number };
/** From a place in the hall to the screen: x, y in pixels. */
export type Project = (x: number, z: number, y: number) => Point;
export interface Events { hover: (h: Hit | null) => void; pick: (h: Hit | null) => void; frame: (p: Project) => void }

const MID: Point = [VIEW[0] + VIEW[2] / 2, VIEW[1] + VIEW[3] / 2], AZ = -0.13, EL = 0.98;
/** Where the name of a machine stands: above its main part. */
export const HEADS: Record<string, [x: number, z: number, y: number]> = { BEAM: [706, 392, 32], KDT: [530, 262, 36], ROVER: [500, 390, 32], BACCI: [196, 120, 34], MORT: [582, 288, 32], TENON: [412, 440, 28], PS: [374, 484, 22], DMS: [474, 268, 26], LATHE: [758, 258, 26], SM: [362, 428, 26], PR: [524, 224, 30], HR: [116, 340, 22], VTAP: [124, 284, 30], PADE: [164, 308, 28], EDGE: [590, 232, 32], HS: [184, 346, 26], SA: [280, 312, 32], PACK: [686, 172, 28] };
const LAMP = { off: '#8b8794', work: '#22d36b', wait: '#ffb020', bad: '#ff2a2a' };

/** The box around everything of a machine, to find it under the mouse. */
const around = (boxes: Box[], high: number) => boxes.map(([x, z, w, d]) => new Box3(new Vector3(x - 1, 0, z - 1), new Vector3(x + w + 1, high, z + d + 1)));
const AREAS = Object.entries(SPOTS).map(([id, s]) => ({ hit: { station: id } as Hit, boxes: around([...s.boxes, ...(id === 'PACK' ? [] : s.on)], Math.max(12, HEADS[id][2] - 5)) }));
const PLACES3 = OTHERS.map((o, i) => ({ hit: { other: i } as Hit, boxes: around([o.box], o.high) }));

/** The corners of a machine, to keep its photo beside it. */
export const corners = (id: string | number): [number, number, number][] => (typeof id === 'string' ? (id === 'BACCI' || id === 'LATHE' || id === 'SA' ? SPOTS[id].boxes : SPOTS[id].boxes.slice(0, 1)) : [OTHERS[id].box]).flatMap(([x, z, w, d]) => [[x, z, 0], [x + w, z, 0], [x, z + d, 0], [x + w, z + d, 0], [x + w, z, 28], [x, z, 28]] as [number, number, number][]);

export class Scene3D {
  private gl: WebGLRenderer; private scene = new Scene(); private world = new Group(); private cam = new PerspectiveCamera(30, 1, 10, 6000); private controls: OrbitControls; private pieces = new Pieces(); private plant = new Plant();
  private frame = 0; private last = 0; private dirty = true; private level: Record<string, number> = {}; private time: Record<string, number> = {}; private stations: Record<string, Row> = {}; private alarm = new Set<string>(); private hovered: string | null = null; private station: string | null = null; private chosen: number | null = null;
  private lamps: InstancedMesh; private glow: Points; private crew: InstancedMesh[] = []; private frames: Record<string, Mesh> = {}; private pin = new Mesh(new ConeGeometry(3.6, 8, 4), new MeshBasicMaterial({ color: '#ff3d8b' })); private route: Group | null = null;
  private flight: { p0: Vector3; t0: Vector3; p1: Vector3; t1: Vector3; at: number; ms: number } | null = null; private far = 1500; private follow = false; private slow = 0; private ratio: number; private seen: ResizeObserver; private w = 1; private h = 1; private down: Point | null = null; private mouse: Point | null = null; private box = new Vector3(); private home = true;
  private host: HTMLElement; private ev: Events; private stop = new AbortController();

  /** force: also on a computer without a graphics card, where it is slow. Throws when 3D is not possible. */
  constructor(host: HTMLElement, ev: Events, force: boolean) {
    this.host = host; this.ev = ev; const gl = (this.gl = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !force }));
    this.ratio = Math.min(devicePixelRatio, 2); gl.setPixelRatio(this.ratio); gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 0.98; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap; gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = true;
    gl.domElement.className = 'absolute inset-0 size-full touch-none outline-none'; gl.domElement.setAttribute('aria-hidden', 'true'); host.prepend(gl.domElement);
    const room = new PMREMGenerator(gl); this.scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.34; room.dispose();
    this.world.position.set(-MID[0], 0, -MID[1]); this.scene.add(this.world);
    this.scene.add(new HemisphereLight('#eef2ff', '#6f6485', 0.62)); const sun = new DirectionalLight('#ffeed6', 2.5); sun.position.set(-330, 620, 380); sun.castShadow = true; sun.shadow.mapSize.setScalar(Math.min(4096, gl.capabilities.maxTextureSize)); Object.assign(sun.shadow.camera, { left: -500, right: 500, top: 420, bottom: -420, near: 100, far: 1500 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.7; sun.shadow.intensity = 0.85; sun.shadow.radius = 2.2; this.scene.add(sun);

    this.building(); hall(this.plant); for (const id of Object.keys(SPOTS)) { MACHINES[id](this.plant); this.level[id] = 0; this.time[id] = 0; }
    this.world.add(this.plant.kit.build(), this.pieces.group); for (const m of this.plant.movers) { m.go(m.o, 0); this.world.add(m.o); }
    this.lamps = new InstancedMesh(new SphereGeometry(1.9, 12, 8), new MeshBasicMaterial({ toneMapped: false }), this.plant.lamps.length); this.lamps.frustumCulled = false; this.plant.lamps.forEach((l, i) => this.lamps.setMatrixAt(i, new Matrix4().makeTranslation(l.x, l.y, l.z)));
    const n = this.plant.lamps.length, g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.plant.lamps.flatMap((l) => [l.x, l.y, l.z])), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(n * 3), 3)); this.glow = new Points(g, new PointsMaterial({ size: 30, map: halo(), vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false })); this.glow.frustumCulled = false; this.world.add(this.lamps, this.glow);
    SHIRTS.forEach((c, s) => { const list = this.plant.crew.filter((_, i) => i % SHIRTS.length === s), k = new Kit(); person(k, c); const m = new InstancedMesh(k.geometry(), MATERIALS.paint, list.length); m.castShadow = true; m.frustumCulled = false; m.userData.list = list; this.crew.push(m); this.world.add(m); }); this.people(0, true);
    for (const [id, s] of Object.entries(SPOTS)) { const k = new Kit(); for (const [x, z, w, d] of s.boxes) { for (const e of [z - 4, z + d + 4]) k.box('#ffffff', x + w / 2, e, w + 9.6, 1.6, 0.5, 0.5); for (const e of [x - 4, x + w + 4]) k.box('#ffffff', e, z + d / 2, 1.6, d + 9.6, 0.5, 0.5); } const m = new Mesh(k.geometry(), new MeshBasicMaterial({ toneMapped: false })); m.visible = false; this.frames[id] = m; this.world.add(m); }
    this.pin.rotation.x = Math.PI; this.pin.visible = false; this.world.add(this.pin);

    const c = (this.controls = new OrbitControls(this.cam, gl.domElement)); Object.assign(c, { enableDamping: !still(), dampingFactor: 0.12, minDistance: 130, maxPolarAngle: 1.38, screenSpacePanning: false, zoomToCursor: true, rotateSpeed: 0.6 }); c.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }; c.addEventListener('start', () => { this.flight = null; this.home = false; this.follow = false; }); c.addEventListener('change', () => { this.dirty = true; });
    const el = gl.domElement, on = { signal: this.stop.signal };
    el.addEventListener('wheel', (e) => { if (e.deltaY > 0 && !e.ctrlKey && this.cam.position.distanceTo(c.target) > this.far * 0.97) e.stopImmediatePropagation(); }, { ...on, capture: true }); // the whole hall is in view: the page scrolls
    el.addEventListener('pointerdown', (e) => { this.down = [e.offsetX, e.offsetY]; }, on); el.addEventListener('pointerleave', () => { this.mouse = null; this.over(null); }, on); el.addEventListener('pointermove', (e) => { this.mouse = [e.offsetX, e.offsetY]; if (e.buttons) { if (this.down && Math.hypot(e.offsetX - this.down[0], e.offsetY - this.down[1]) > 5) { this.down = null; this.over(null); } } else this.over(this.find(e.offsetX, e.offsetY)); }, on);
    el.addEventListener('pointerup', (e) => { if (this.down && e.button === 0) this.ev.pick(this.find(e.offsetX, e.offsetY)); this.down = null; }, on);
    this.seen = new ResizeObserver(() => this.resize()); this.seen.observe(host); this.resize(); if (!still()) { this.cam.position.multiplyScalar(1.5).add(new Vector3(-260, 240, 0)); this.whole(1700); }
    this.frame = requestAnimationFrame(this.tick);
  }
  dispose() {
    cancelAnimationFrame(this.frame); this.stop.abort(); this.seen.disconnect(); this.controls.dispose(); this.pieces.dispose(); const kept = new Set<unknown>(Object.values(MATERIALS));
    this.scene.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); for (const x of [m.material ?? []].flat()) if (!kept.has(x)) { (x as MeshStandardMaterial).map?.dispose(); x.dispose(); } }); this.scene.environment?.dispose(); this.gl.dispose(); this.gl.domElement.remove();
  }

  // ---------------------------------------------------------------- building
  private building() {
    const [x, z, w, d] = VIEW, max = this.gl.capabilities.maxTextureSize; const floor = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: floorPicture(Math.min(4.4, (max * 0.99) / w)), roughness: 0.62, metalness: 0.04 })); floor.position.set(x + w / 2, 0, z + d / 2); floor.receiveShadow = true; this.world.add(floor);
    void document.fonts?.load('700 20px "Space Grotesk Variable"').then(() => { if (this.stop.signal.aborted) return; const m = floor.material; m.map?.dispose(); m.map = floorPicture(Math.min(4.4, (max * 0.99) / w)); this.dirty = true; });
    const slab = new Mesh(new BoxGeometry(w + 10, 12, d + 10), new MeshStandardMaterial({ color: '#4d3a63', roughness: 0.8 })); slab.position.set(x + w / 2, -6.3, z + d / 2); this.world.add(slab);
    // Walls are drawn only from the inside, so the camera always looks into the hall.
    const [hx, hz, hw, hd] = HALL, wall = (len: number, name: string, px: number, pz: number, turn: number, high: number) => { const m = new Mesh(new PlaneGeometry(len, high), new MeshStandardMaterial({ map: wallPicture(len, high, name), roughness: 0.85 })); m.position.set(px, high / 2, pz); m.rotation.y = turn; m.receiveShadow = true; this.world.add(m); };
    wall(hw, 'SOLID WOOD AREA', hx + hw / 2, hz, 0, 46); wall(hd, '', hx, hz + hd / 2, Math.PI / 2, 46); wall(hd, '', hx + hw, hz + hd / 2, -Math.PI / 2, 46); wall(hw, '', hx + hw / 2, hz + hd, Math.PI, 46);
  }

  // ---------------------------------------------------------------- what is shown
  setData(stations: Row[], alarm: Set<string>, pieces: MapPiece[], color: (o: number) => string, travel: number, only: number | null) { this.stations = Object.fromEntries(stations.map((s) => [s.id, s])); this.alarm = alarm; this.pieces.update(pieces, color, travel, only); this.dirty = true; }
  setStation(id: string | null) { this.station = id; this.dirty = true; if (id) { this.home = false; const [x, z] = HEADS[id], s = SPOTS[id].boxes[0]; const at = id === 'SA' || id === 'BACCI' || id === 'LATHE' || id === 'PACK' ? [x, z] : [s[0] + s[2] / 2, s[1] + s[3] / 2]; this.fly(new Vector3(at[0] - MID[0], 6, at[1] - MID[1]), 380); } else if (!this.chosen) this.whole(); }
  setHover(id: string | null) { this.hovered = id; this.dirty = true; }
  setPiece(id: number | null, path: { points: Point[]; done: boolean }[] | null) {
    const fresh = id !== null && id !== this.chosen; this.chosen = id; if (this.route) { this.route.traverse((o) => (o as Mesh).geometry?.dispose()); this.world.remove(this.route); this.route = null; } this.dirty = true; if (id === null) { this.follow = false; return; }
    if (path) { const k = new Kit(); for (const { points, done } of path) for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), turn = Math.atan2(b[1] - a[1], b[0] - a[0]); if (len < 0.5) continue; const step = done ? len : 11, n = Math.max(1, Math.round(len / step)); for (let j = 0; j < n; j++) { const f = (j + 0.5) / n, l = done ? len + 2.6 : Math.min(6, len); k.box('#ffffff', a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, l + 1.6, 4.4, 0.5, 0.35, { m: 'light', ry: -turn }); k.box('#ff3d8b', a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, l, 2.6, 0.8, 0.4, { m: 'light', ry: -turn }); } } this.route = k.build(false); this.world.add(this.route); }
    if (fresh) this.whole();
  }
  setFollow(on: boolean) { this.follow = on; if (on) { this.flight = null; this.home = false; } else this.whole(); }

  // ---------------------------------------------------------------- camera
  private resize() { this.w = Math.max(1, this.host.clientWidth); this.h = Math.max(1, this.host.clientHeight); this.gl.setSize(this.w, this.h, false); this.cam.aspect = this.w / this.h; this.cam.updateProjectionMatrix(); this.dirty = true; if (this.home) { const v = this.fit(AZ, EL); this.cam.position.copy(v.p); this.controls.target.copy(v.t); this.cam.lookAt(v.t); this.far = v.p.distanceTo(v.t); this.controls.maxDistance = this.far * 1.12; } if (this.frame) this.gl.render(this.scene, this.cam); }
  /** The nearest camera place from which the whole hall is seen. */
  private fit(az: number, el: number) {
    const c = this.cam.clone(), t = new Vector3(), dir = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); let far = 1500; const v = new Vector3(), side = new Vector3(), up = new Vector3(), half = Math.tan((c.fov * Math.PI) / 360);
    for (let i = 0; i < 14; i++) {
      c.position.copy(t).addScaledVector(dir, far); c.lookAt(t); c.updateMatrixWorld(); let [x0, x1, y0, y1] = [9, -9, 9, -9];
      for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [-12, z < 0 || x < 0 ? 50 : 6]) { v.set((x * VIEW[2]) / 2, y, (z * VIEW[3]) / 2).project(c); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      side.setFromMatrixColumn(c.matrixWorld, 0).setY(0).normalize(); t.addScaledVector(side, ((x0 + x1) / 2) * far * half * c.aspect); t.addScaledVector(up.set(-dir.x, 0, -dir.z).normalize(), (((y0 + y1) / 2) * far * half) / Math.max(0.35, Math.sin(el))); far *= Math.max((x1 - x0) / 1.95, (y1 - y0) / 1.94);
    }
    return { p: t.clone().addScaledVector(dir, far), t };
  }
  private go(p1: Vector3, t1: Vector3, ms = 900) { this.dirty = true; if (still()) { this.cam.position.copy(p1); this.controls.target.copy(t1); this.controls.update(); return; } this.flight = { p0: this.cam.position.clone(), t0: this.controls.target.clone(), p1, t1, at: performance.now(), ms }; }
  private fly(t: Vector3, far: number) { const az = -0.42, el = 0.68, dir = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); this.go(t.clone().addScaledVector(dir, far), t); }
  whole(ms = 900) { this.follow = false; const v = this.fit(AZ, EL); this.far = v.p.distanceTo(v.t); this.controls.maxDistance = this.far * 1.12; this.go(v.p, v.t, ms); this.home = true; }
  top() { this.follow = false; this.home = false; const v = this.fit(0, 1.5607); this.controls.maxDistance = Math.max(this.controls.maxDistance, v.p.distanceTo(v.t) * 1.05); this.go(v.p, v.t); }
  zoom(f: number) { this.home = false; const t = this.controls.target, v = this.cam.position.clone().sub(t); v.setLength(Math.max(this.controls.minDistance, Math.min(this.controls.maxDistance, v.length() * f))); this.go(t.clone().add(v), t.clone(), 280); }

  // ---------------------------------------------------------------- mouse
  private project: Project = (x, z, y) => { const v = this.box.set(x - MID[0], y, z - MID[1]).project(this.cam); return [((v.x + 1) / 2) * this.w, ((1 - v.y) / 2) * this.h]; };
  private find(x: number, y: number): Hit | null {
    let best = 81, hit: Hit | null = null; for (const d of this.pieces.dots.values()) { if (d.bye !== undefined) continue; const [px, py] = this.project(d.at[0], d.at[1], d.high + 1), q = (px - x) ** 2 + (py - y) ** 2; if (q < best) { best = q; hit = { piece: d.piece.id }; } } if (hit) return hit;
    const r = new Raycaster(); r.setFromCamera(new Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.cam); const ray = new Ray(r.ray.origin.clone().add(new Vector3(MID[0], 0, MID[1])), r.ray.direction), at = new Vector3(); let near = Infinity;
    for (const a of [...AREAS, ...PLACES3]) for (const b of a.boxes) if (ray.intersectBox(b, at)) { const far = at.distanceTo(ray.origin); if (far < near) { near = far; hit = a.hit; } } return hit;
  }
  private was = 'null';
  private over(h: Hit | null) { const k = JSON.stringify(h); if (k === this.was) return; this.was = k; this.gl.domElement.style.cursor = h ? 'pointer' : 'grab'; this.ev.hover(h); }

  // ---------------------------------------------------------------- one frame
  private people(now: number, all = false) { const q = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1), m = new Matrix4(); for (const c of this.crew) { let any = false; (c.userData.list as Plant['crew']).forEach((w, i) => { const l = w.station ? this.level[w.station] : 0; if (!all && l < 0.01) return; any = true; c.setMatrixAt(i, m.compose(new Vector3(w.x, Math.abs(Math.sin(now / 420 + i)) * 0.5 * l, w.z), q.setFromAxisAngle(up, -w.turn + Math.sin(now / 520 + i * 2) * 0.22 * l), one)); }); if (any) c.instanceMatrix.needsUpdate = true; } }
  private lights(now: number) { const c = new Color(), g = this.glow.geometry.attributes.color as BufferAttribute; this.plant.lamps.forEach((l, i) => { const s = this.stations[l.station], bad = this.alarm.has(l.station), k = bad ? 'bad' : s?.working ? 'work' : s?.coming ? 'wait' : 'off'; c.set(LAMP[k]); this.lamps.setColorAt(i, c); const f = k === 'off' ? 0 : bad && !still() ? 0.5 + 0.5 * Math.sin(now / 110) : 0.62; g.setXYZ(i, c.r * f, c.g * f, c.b * f); }); if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true; g.needsUpdate = true; for (const [id, m] of Object.entries(this.frames)) { const bad = this.alarm.has(id); m.visible = bad || id === this.hovered || id === this.station; if (m.visible) (m.material as MeshBasicMaterial).color.set(bad ? '#ff2a2a' : id === this.station ? '#ff3d8b' : '#ffffff'); } }
  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick); const gap = now - this.last, dt = Math.min(0.1, gap / 1000); this.last = now; let busy = this.pieces.step(now); const calm = still();
    for (const id in this.level) { const to = this.stations[id]?.working && !calm ? 1 : 0; this.level[id] += (to - this.level[id]) * Math.min(1, dt * 3); if (this.level[id] < 0.004 && !to) this.level[id] = 0; else { this.time[id] += dt * this.level[id]; busy = true; } }
    if (busy) { for (const m of this.plant.movers) if (this.level[m.station]) m.go(m.o, this.time[m.station]); this.people(now); } if (this.alarm.size && !calm) busy = true;
    if (this.flight) { const f = this.flight, x = Math.min(1, (now - f.at) / f.ms), e = x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; this.cam.position.lerpVectors(f.p0, f.p1, e); this.controls.target.lerpVectors(f.t0, f.t1, e); if (x === 1) this.flight = null; busy = true; }
    const d = this.chosen === null ? undefined : this.pieces.dots.get(this.chosen); this.pin.visible = !!d; if (d) { this.pin.position.set(d.at[0], d.high + 13 + (calm ? 0 : Math.sin(now / 220) * 1.8), d.at[1]); if (!calm) { this.pin.rotation.y = now / 500; busy = true; } if (this.follow) { const t = new Vector3(d.at[0] - MID[0], 6, d.at[1] - MID[1]), move = t.sub(this.controls.target).multiplyScalar(Math.min(1, dt * 3.5)); this.controls.target.add(move); this.cam.position.add(move); const v = this.cam.position.clone().sub(this.controls.target); v.setLength(v.length() + (300 - v.length()) * Math.min(1, dt * 2)); this.cam.position.copy(this.controls.target).add(v); } }
    const t = this.controls.target; t.set(Math.max(-VIEW[2] / 2, Math.min(VIEW[2] / 2, t.x)), Math.max(0, Math.min(30, t.y)), Math.max(-VIEW[3] / 2, Math.min(VIEW[3] / 2, t.z))); this.controls.update();
    if (!busy && !this.dirty) return; this.dirty = false;
    // A slow computer gets fewer pixels, so that it stays smooth. Before drawing: a new size empties the picture.
    if (busy && gap < 400) { this.slow = this.slow * 0.95 + gap * 0.05; if (this.slow > 42 && this.ratio > 0.8) { this.ratio = Math.max(0.75, this.ratio - 0.35); this.gl.setPixelRatio(this.ratio); this.gl.setSize(this.w, this.h, false); this.slow = 16; } }
    this.pieces.draw(now); this.lights(now); this.gl.render(this.scene, this.cam); this.ev.frame(this.project);
  };
}

function halo() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, s = g.createRadialGradient(32, 32, 0, 32, 32, 32); s.addColorStop(0, 'rgba(255,255,255,.95)'); s.addColorStop(0.25, 'rgba(255,255,255,.4)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, 0, 64, 64); return new CanvasTexture(c); }
function wallPicture(len: number, high: number, name: string) {
  const s = Math.min(3, 4000 / len), c = document.createElement('canvas'); c.width = len * s; c.height = high * s; const g = c.getContext('2d')!; g.scale(s, s); g.fillStyle = '#e9e7ee'; g.fillRect(0, 0, len, high); g.fillStyle = 'rgba(80,70,100,.10)'; for (let x = 0; x < len; x += 4) g.fillRect(x, 0, 0.8, high); g.fillStyle = '#5a4176'; g.fillRect(0, high - 13, len, 13); g.fillStyle = '#f2b90c'; g.fillRect(0, high - 14.4, len, 1.4);
  for (let x = 18; x < len - 40; x += 59.4) { if (name && Math.abs(x + 20 - len / 2) < 130) continue; const sky = g.createLinearGradient(0, 6, 0, 24); sky.addColorStop(0, '#bfe0ff'); sky.addColorStop(1, '#eef7ff'); g.fillStyle = sky; g.fillRect(x, 6, 42, 17); g.strokeStyle = '#ffffff'; g.lineWidth = 1.4; g.strokeRect(x, 6, 42, 17); g.beginPath(); g.moveTo(x + 14, 6); g.lineTo(x + 14, 23); g.moveTo(x + 28, 6); g.lineTo(x + 28, 23); g.stroke(); }
  if (name) { g.fillStyle = '#49345f'; g.font = '700 21px "Space Grotesk Variable", "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, len / 2, 17); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}
