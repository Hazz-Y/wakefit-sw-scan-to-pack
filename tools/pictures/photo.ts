/**
 * The realistic picture: runs in the browser that tools/pictures.ts opens.
 * One picture is the average of many, each with the light from another direction. That gives soft shadows and smooth edges.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { product, single, type Body, type Product } from './models.ts';
import { dims } from './shapes.ts';

// ---------------------------------------------------------------- materials
/** kind: 0 one colour, 1 wood, 2 veneer, 3 plywood, 4 LVL, 5 board with a coloured face. strip: width of glued strips. */
interface Look { kind: number; light: string; mid: string; dark: string; ring: number; streak: number; strip?: number; rough: number; edge?: string }
const SHEESHAM: Look = { kind: 1, light: '#ab7a52', mid: '#855535', dark: '#45281b', ring: 8.5, streak: 1, rough: 0.62 }, TEAK: Look = { kind: 1, light: '#bd8d5c', mid: '#a17045', dark: '#6b452a', ring: 7, streak: 0.45, rough: 0.62 };
const LOOKS: Record<string, Look> = {
  sheesham: SHEESHAM, 'sheesham-glued': { ...SHEESHAM, strip: 62 }, 'sheesham-veneer': { ...SHEESHAM, kind: 2, strip: 190, rough: 0.55 }, teak: TEAK, 'teak-glued': { ...TEAK, strip: 62 },
  'plain-veneer': { kind: 3, light: '#cdb698', mid: '#baa07e', dark: '#947758', ring: 10, streak: 0.25, rough: 0.7 }, ply: { kind: 3, light: '#c9ad8a', mid: '#b2926c', dark: '#8a6a4c', ring: 13, streak: 0.4, rough: 0.8 }, lvl: { kind: 4, light: '#d0ba98', mid: '#bda27e', dark: '#927552', ring: 9, streak: 0.3, rough: 0.8 },
  mdf: { kind: 5, light: '#a98c6c', mid: '#a98c6c', dark: '#95785a', ring: 1, streak: 0, rough: 0.92, edge: '#9a7e60' }, grey: { kind: 5, light: '#9c9b99', mid: '#9c9b99', dark: '#949391', ring: 1, streak: 0, rough: 0.5, edge: '#8f8e8c' }, 'grey-one': { kind: 5, light: '#9c9b99', mid: '#9c9b99', dark: '#949391', ring: 1, streak: 0, rough: 0.5, edge: '#b08d62' },
  hole: { kind: 0, light: '#1d110a', mid: '', dark: '', ring: 1, streak: 0, rough: 1 }, inside: { kind: 0, light: '#5d3f2a', mid: '', dark: '', ring: 1, streak: 0, rough: 0.9 }, brass: { kind: 0, light: '#3a2f2a', mid: '', dark: '', ring: 1, streak: 0, rough: 0.3 },
  linen: { kind: 6, light: '#d9cdbb', mid: '', dark: '', ring: 1, streak: 0, rough: 1 }, cotton: { kind: 6, light: '#f1eeea', mid: '', dark: '', ring: 1, streak: 0, rough: 1 }, pillow: { kind: 6, light: '#f7f5f2', mid: '', dark: '', ring: 1, streak: 0, rough: 1 }, throw: { kind: 6, light: '#81758c', mid: '', dark: '', ring: 1, streak: 0, rough: 1 },
};
const GLSL = /* glsl */ `
varying vec3 vOwn; varying vec3 vFace; uniform float uKind, uRing, uStreak, uStrip, uSeed; uniform vec3 uLight, uMid, uDark, uEdge;
float h1(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), f.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), f.x), f.y), mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), f.x), mix(h1(i + vec3(0,1,1)), h1(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { return n3(p) * .5 + n3(p * 2.1 + 7.) * .27 + n3(p * 4.3 + 3.) * .15 + n3(p * 8.7) * .08; }
// Wood is solid: rings around the heart of the tree, so the ends show rings and the faces show grain.
vec3 timber(vec3 p, float s) {
  float a = h1(vec3(s, 3., 9.)), b = h1(vec3(s, 17., 2.)), t = h1(vec3(s, 5., 5.)); p.x += s * 731.;
  vec2 c = p.yz + vec2((a - .5) * 90., 38. + b * 70.); c += (p.x - s * 731.) * vec2(.02, .035) * (t - .5) * 2.4;
  c += vec2(n3(vec3(p.x * .0022, p.yz * .012)), n3(vec3(p.x * .0025 + 40., p.yz * .012))) * 46.;
  float r = length(c) / uRing + fbm(vec3(p.x * .004, p.yz * .05)) * 1.5, k = floor(r), f = fract(r), late = smoothstep(.25, .86, f) * (1. - smoothstep(.9, 1., f)), one = h1(vec3(k, s, 1.));
  float band = smoothstep(.42, .8, fbm(vec3(p.x * .0013, p.yz * .035) + s * 9.)); // broad dark streaks
  float fine = fbm(vec3(p.x * .018, p.yz * 1.1)), pore = smoothstep(.66, .86, n3(vec3(p.x * .07, p.yz * 1.9)));
  vec3 col = mix(uLight, uMid, clamp(late * (.45 + .55 * one) + (fine - .5) * .7, 0., 1.)); col = mix(col, uDark, clamp(band * uStreak * (.35 + .5 * one) * (.55 + .6 * late) + late * one * one * .28 * uStreak + pore * .3, 0., .92));
  return col * (.93 + .14 * t);
}
vec3 surface(out float rough) {
  vec3 p = vOwn, n = abs(vFace); float s = uSeed; rough = 1.;
  if (uKind < .5) return uLight;
  if (uKind > 5.5) { vec2 w = n.z > .5 ? p.xy : n.y > .5 ? p.xz : p.yz; return uLight * (.93 + .07 * sin(w.x * 2.1) * sin(w.y * 2.1) + .05 * (fbm(p * .02) - .5)); }
  if (uKind > 4.5) { vec3 col = n.z > .5 ? mix(uLight, uDark, fbm(p * vec3(.05, .05, .05)) * .8) : uEdge; float g = n3(p * 1.6); if (n.z <= .5 && uEdge.r > uEdge.b * 1.2) col *= .72 + .5 * g; else col *= .97 + .05 * g; return col; }
  if (uKind > 2.5) { // plywood and LVL: thin layers show on the edges
    if (n.z > .5) return timber(vec3(p.xy, 3.), s) * 1.04; float z = p.z + 200., ply = uKind > 3.5 ? 2.6 : 1.5, i = floor(z / ply), m = mod(i, 2.); vec3 q = n.y > .5 ? vec3(p.x, z, 1.) : vec3(p.y, z, 1.);
    vec3 col = mix(uLight * 1.05, uKind > 3.5 ? uMid : uDark, m * (uKind > 3.5 ? .75 : .8)) * (.86 + .28 * fbm(vec3(q.x * (m > .5 ? .6 : .03), i * 7., 1.))); return col * (.8 + .2 * smoothstep(0., .16, min(fract(z / ply), 1. - fract(z / ply)))); }
  if (uKind > 1.5) { vec3 q = n.z > .5 ? p : n.y > .5 ? vec3(p.x, p.z, 11.) : vec3(p.y, p.z, 23.); q.z = n.z > .5 ? 3. : q.z; float i = floor(q.y / uStrip + 100.5); return timber(vec3(q.x, q.y - (i - 100.) * uStrip * (n.z > .5 ? 1. : 0.), q.z), s + mod(i, 2.) * .13); }
  if (uStrip > 0.) { float i = floor(p.y / uStrip + 100.5), e = abs(fract(p.y / uStrip + 100.5) - .5); vec3 col = timber(vec3(p.x, p.y - (i - 100.) * uStrip, p.z), s + i * 3.7); return col * mix(1., .8, smoothstep(.492, .5, e)); }
  return timber(p, s);
}`;
const lin = (hex: string) => new THREE.Color(hex || '#000');
/** polished: the finished product, darker and with a little shine. A component is still raw wood. */
function material(name: string, seed: number, polished: boolean): THREE.Material {
  const l = LOOKS[name]; if (!l) throw new Error(`No look for ${name}`); const wood = l.kind >= 1 && l.kind <= 2;
  const m = new THREE.MeshPhysicalMaterial({ roughness: polished && wood ? 0.42 : l.rough, metalness: name === 'brass' ? 0.6 : 0, clearcoat: polished && wood ? 0.35 : 0, clearcoatRoughness: 0.3, envMapIntensity: name === 'brass' ? 1.4 : 0.55, side: THREE.DoubleSide });
  const tone = (c: THREE.Color) => (polished && wood ? c.multiply(new THREE.Color(0.78, 0.68, 0.63)) : c);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uKind: { value: l.kind }, uRing: { value: l.ring }, uStreak: { value: l.streak }, uStrip: { value: l.strip ?? 0 }, uSeed: { value: seed }, uLight: { value: tone(lin(l.light)) }, uMid: { value: tone(lin(l.mid)) }, uDark: { value: tone(lin(l.dark)) }, uEdge: { value: lin(l.edge ?? '') } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 own; attribute vec3 face; varying vec3 vOwn; varying vec3 vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = own; vFace = face;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}`).replace('#include <color_fragment>', 'float uRough; diffuseColor.rgb = surface(uRough);');
  };
  return m;
}
function mesh(b: Body, polished: boolean): THREE.Mesh {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.tris, 3)); g.setAttribute('own', new THREE.Float32BufferAttribute(b.own, 3)); const f: number[] = [], [u, v, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], p = b.own;
  for (let i = 0; i < p.length; i += 9) { n.crossVectors(u.set(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]), v.set(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2])).normalize(); for (let k = 0; k < 3; k++) f.push(n.x, n.y, n.z); } g.setAttribute('face', new THREE.Float32BufferAttribute(f, 3));
  const m = new THREE.Mesh(toCreasedNormals(g, 0.62), material(b.mat, b.seed, polished)); m.castShadow = b.mat !== 'hole'; m.receiveShadow = true; return m;
}

// ---------------------------------------------------------------- the studio
const gl = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; document.body.append(gl.domElement);
const env = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: THREE.ShaderMaterialParameters = {}) => { const m = new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, depthTest: false, depthWrite: false, ...more }); const s = new THREE.Scene(); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q); return s; };
const flatCam = new THREE.Camera();

function take(bodies: Body[], o: { w: number; h: number; polished: boolean; turn: number; tilt: number; fov: number; n: number; fill: number; key: number }): string {
  const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = 0.5; const thing = new THREE.Group(); for (const b of bodies) thing.add(mesh(b, o.polished)); const box = new THREE.Box3().setFromObject(thing); thing.position.y = -box.min.y; box.translate(thing.position); scene.add(thing);
  const mid = box.getCenter(new THREE.Vector3()), R = box.getSize(new THREE.Vector3()).length() / 2, floor = new THREE.Mesh(new THREE.PlaneGeometry(R * 80, R * 80), new THREE.MeshStandardMaterial({ color: '#e9e4e0', roughness: 0.95, envMapIntensity: 0.6 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  // The camera goes as near as the picture allows.
  const cam = new THREE.PerspectiveCamera(o.fov, o.w / o.h, 1, R * 60), a = (o.turn * Math.PI) / 180, t = (o.tilt * Math.PI) / 180, dir = new THREE.Vector3(Math.sin(a) * Math.cos(t), Math.sin(t), Math.cos(a) * Math.cos(t)), look = mid.clone(); const pts: THREE.Vector3[] = []; for (const b of bodies) for (let i = 0; i < b.tris.length; i += 3 * Math.max(1, Math.floor(b.tris.length / 6000))) pts.push(new THREE.Vector3(b.tris[i], b.tris[i + 1] + thing.position.y, b.tris[i + 2]));
  let far = R * 4; const v = new THREE.Vector3(); for (let i = 0; i < 40; i++) {
    cam.position.copy(look).addScaledVector(dir, far); cam.lookAt(look); cam.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of pts) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const half = far * Math.tan((o.fov * Math.PI) / 360); look.addScaledVector(v.set(1, 0, 0).applyQuaternion(cam.quaternion), ((x0 + x1) / 2) * half * cam.aspect * 0.8).addScaledVector(v.set(0, 1, 0).applyQuaternion(cam.quaternion), ((y0 + y1) / 2 + 0.02) * half * 0.8); far *= 1 + (Math.max(x1 - x0, y1 - y0) / 2 / o.fill - 1) * 0.7;
  }
  const lamp = () => { const l = new THREE.DirectionalLight('#fff', 1); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); const c = l.shadow.camera; c.left = c.bottom = -R * 1.08; c.right = c.top = R * 1.08; c.near = R * 0.5; c.far = R * 7; l.shadow.bias = -0.0006; l.shadow.normalBias = R * 0.0009; l.target.position.copy(mid); scene.add(l, l.target); return l; };
  const key = lamp(), sky = lamp(); key.color.set('#fff3e6'); sky.color.set('#eef3ff'); scene.add(new THREE.HemisphereLight('#fff', '#c9b8a6', 0.35));
  const size = [o.w, o.h] as const; gl.setSize(...size, false); gl.toneMapping = THREE.NoToneMapping; const shot = new THREE.WebGLRenderTarget(...size, { type: THREE.HalfFloatType }), sum = new THREE.WebGLRenderTarget(...size, { type: THREE.FloatType, depthBuffer: false });
  const add = quad('uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = vec4(min(texture2D(t, vUv).rgb, 6.), 1.); }', { t: { value: shot.texture } }, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  gl.setRenderTarget(sum); gl.setClearColor(0, 0); gl.clear(); const g = Math.PI * (3 - Math.sqrt(5)), toKey = new THREE.Vector3(-0.62, 0.9, 0.55).applyAxisAngle(new THREE.Vector3(0, 1, 0), a - 0.5).normalize(), [side, over] = [new THREE.Vector3().crossVectors(toKey, new THREE.Vector3(0, 1, 0)).normalize(), new THREE.Vector3()]; over.crossVectors(side, toKey);
  for (let i = 0; i < o.n; i++) {
    const q = (i + 0.5) / o.n, r = Math.sqrt(((i * 0.7548) % 1)) * 0.2, w = i * 2.39996; key.position.copy(toKey).addScaledVector(side, r * Math.cos(w)).addScaledVector(over, r * Math.sin(w)).normalize().multiplyScalar(R * 3.5).add(mid); key.intensity = o.key;
    const y = 0.06 + 0.94 * q, s = Math.sqrt(1 - y * y); sky.position.set(s * Math.cos(i * g), y, s * Math.sin(i * g)).multiplyScalar(R * 3.5).add(mid); sky.intensity = 2.5;
    cam.setViewOffset(...size, ((i * 0.618) % 1) - 0.5, ((i * 0.382) % 1) - 0.5, ...size); gl.setRenderTarget(shot); gl.setClearColor('#e9e4e0', 1); gl.clear(); gl.render(scene, cam); gl.setRenderTarget(sum); gl.autoClear = false; gl.render(add, flatCam); gl.autoClear = true;
  }
  const show = quad(`uniform sampler2D t; uniform float n; varying vec2 vUv; vec3 film(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main() { vec3 c = texture2D(t, vUv).rgb / n; vec2 d = vUv - .5; c *= 1. - dot(d, d) * .28; c = film(c * .62); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }`, { t: { value: sum.texture }, n: { value: o.n } });
  gl.setRenderTarget(null); gl.render(show, flatCam); const url = gl.domElement.toDataURL('image/jpeg', 0.86);
  scene.traverse((x) => { if (x instanceof THREE.Mesh) { x.geometry.dispose(); (x.material as THREE.Material).dispose(); } if (x instanceof THREE.DirectionalLight) x.dispose(); }); shot.dispose(); sum.dispose(); return url;
}

/** code: a component. Without it: the whole product. */
(window as any).picture = (x: Product, code: string | null, n = 96): string | null => {
  if (!code) { const all = product(x); return all && take(all, { w: 960, h: 720, polished: true, turn: 32, tilt: 17, fov: 24, n: n * 1.5, fill: 0.86, key: 2.5 }); }
  const p = x.parts.find((q) => q.code === code)!, [L, W, T] = dims(p), long = L / Math.max(W, T); // a long bar is seen more from its end
  if (/leg|top panel/i.test(p.name) && long > 6) return take(single(p), { w: 800, h: 600, polished: false, turn: 38, tilt: 33, fov: 22, n, fill: 0.88, key: 2.5 });
  return take(single(p), { w: 800, h: 600, polished: false, turn: long > 30 ? 66 : long > 12 ? 58 : long > 6 ? 46 : 34, tilt: long > 12 ? 24 : 33, fov: long > 12 ? 34 : 26, n, fill: 0.86, key: 2.5 });
};
(window as any).ready = true;
