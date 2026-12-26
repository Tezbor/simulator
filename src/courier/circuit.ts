// The closed track of the races: a ring of its own on open ground, some four hundred metres outside the town, so that no
// traffic, nobody on foot and no street ever comes near it. Everybody who races works out the very same ring.
import * as THREE from 'three';
import { Builder, canvasTexture } from '../engine/geo';
import { RATIO, paintMark, type Brand } from '../engine/brand';
import { KIND, groundMaterial, kinds, paintMaterial } from '../engine/surface';
import { hasTrees, treeGeometry, treeMaterial } from '../engine/trees';
import { mulberry32 } from '../shared/dom';
import { polyOf, type Solid } from '../engine/solid';
import type { Quality } from '../engine/world';

export const LAPS = 2;
/** half the width of the road */
export const HALF = 6.6;
/** where it lies: south of the last street, and within what the line between the games can say (±2048 m) */
const CX = -120, CZ = 1660, SCALE = 0.82, STEP = 4;
/** the ring, corner by corner; it starts in the long straight */
const SHAPE = [[-150, -95], [-70, -97], [30, -97], [105, -92], [150, -62], [150, -18], [108, 2], [58, -8], [14, -34], [-34, -36], [-58, -4], [-30, 30], [30, 34], [88, 46], [118, 82], [88, 116], [20, 118], [-70, 112], [-150, 104], [-192, 66], [-196, 0], [-190, -62]];
/** the line, as a share of the first point's way round */
const LINE = 118;

/** A place on the ring: its middle, the way ahead, and how sharp the road bends there (to the right: more than 0). */
export interface Spot { x: number; z: number; tx: number; tz: number; bend: number }

function trace(): { pts: Spot[]; len: number; step: number } {
  const n = SHAPE.length, raw: [number, number][] = [], at = (i: number): number[] => SHAPE[(i + n) % n];
  const mid = (a: number, b: number, c: number, d: number, t: number): number => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n; i++) for (let k = 0; k < 40; k++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    raw.push([CX + SCALE * mid(a[0], b[0], c[0], d[0], k / 40), CZ + SCALE * mid(a[1], b[1], c[1], d[1], k / 40)]);
  }
  const way = [0];
  for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length]; way.push(way[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const len = way[raw.length], N = Math.round(len / STEP), step = len / N, pts: Spot[] = [];
  for (let i = 0; i < N; i++) {
    const s = (i * step + LINE) % len;
    let j = 0;
    while (way[j + 1] < s) j++;
    const k = (s - way[j]) / (way[j + 1] - way[j]), a = raw[j], b = raw[(j + 1) % raw.length];
    pts.push({ x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, tx: 0, tz: 0, bend: 0 });
  }
  for (let i = 0; i < N; i++) { const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z); pts[i].tx = (b.x - a.x) / l; pts[i].tz = (b.z - a.z) / l; }
  for (let i = 0; i < N; i++) { const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N]; pts[i].bend = (a.tx * b.tz - a.tz * b.tx) / (2 * step); }
  return { pts, len, step };
}
const RING = trace();
export const RINGLEN = RING.len;
export const spots: readonly Spot[] = RING.pts;
const N = RING.pts.length;

/** Where somebody is on the ring: the piece, metres from the line, and metres to the right of the middle. */
export interface OnRing { i: number; s: number; off: number }
/** `near`: the piece he was at a moment ago; without it the whole ring is looked through. */
export function whereOn(x: number, z: number, near = -1): OnRing {
  let best = 1e9, i = 0;
  const from = near < 0 ? 0 : near - 12, to = near < 0 ? N : near + 13;
  for (let k = from; k < to; k++) { const p = RING.pts[(k + N) % N], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; i = (k + N) % N; } }
  if (near >= 0 && best > 900) return whereOn(x, z);
  const p = RING.pts[i], dx = x - p.x, dz = z - p.z;
  return { i, s: (i * RING.step + dx * p.tx + dz * p.tz + RING.len) % RING.len, off: -dx * p.tz + dz * p.tx };
}
/** A place `s` metres past the line and `off` metres to the right of the middle. */
export function placeAt(s: number, off = 0): { x: number; z: number; heading: number; bend: number } {
  const q = (((s % RING.len) + RING.len) % RING.len) / RING.step, i = Math.floor(q) % N, k = q - Math.floor(q), a = RING.pts[i], b = RING.pts[(i + 1) % N];
  const tx = a.tx + (b.tx - a.tx) * k, tz = a.tz + (b.tz - a.tz) * k, l = Math.hypot(tx, tz);
  return { x: a.x + (b.x - a.x) * k - (tz / l) * off, z: a.z + (b.z - a.z) * k + (tx / l) * off, heading: Math.atan2(tx, tz), bend: a.bend };
}
/** The n-th place at the start, two by two, each a little behind the one before. */
export const grid = (n: number): { s: number; off: number } => ({ s: -(7 + n * 6.5), off: n % 2 ? 2.9 : -2.9 });

/** The walls on both sides, piece by piece. They reach far out, so that nobody ever gets through. */
const WALLS: Solid[] = [];
for (let i = 0; i < N; i++) for (const side of [-1, 1]) {
  const a = RING.pts[i], b = RING.pts[(i + 1) % N], q = (p: Spot, o: number): [number, number] => [p.x - p.tz * o * side, p.z + p.tx * o * side];
  WALLS.push(polyOf([...q(a, HALF), ...q(b, HALF), ...q(b, HALF + 5), ...q(a, HALF + 5)]));
}
export function wallsNear(i: number, out: Solid[]): Solid[] {
  out.length = 0;
  for (let k = i - 3; k <= i + 3; k++) { const j = ((k + N) % N) * 2; out.push(WALLS[j], WALLS[j + 1]); }
  return out;
}

const C = { road: 0x3f4146, grass: 0x7da55a, sand: 0xa7a48f, white: 0xf2f2ee, red: 0xd8262d, wall: 0xc9c6bf, dark: 0x2b2f36, steel: 0x7d838b, blue: 0x2f6fd0 };
const TABLE = new Map<number, number>([[C.road, KIND.asphalt], [C.grass, KIND.grass], [C.sand, KIND.soil]]);

export interface CircuitMesh { group: THREE.Group; lights: (n: number) => void; dispose: () => void }

/** Road, kerbs, walls with the marks of the house, the gate over the line, an empty stand and some trees. */
export function buildCircuit(quality: Quality): CircuitMesh {
  const group = new THREE.Group(), trash: { dispose: () => void }[] = [], P = RING.pts, rnd = mulberry32(4711);
  const put = (g: THREE.BufferGeometry, m: THREE.Material, cast = false): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = cast; group.add(o); trash.push(g, m); return o; };
  const strip = (b: Builder, i: number, o0: number, o1: number, y: number, col: number): void => {
    const p = P[i], q = P[(i + 1) % N];
    b.quad(p.x - p.tz * o1, y, p.z + p.tx * o1, q.x - q.tz * o1, y, q.z + q.tx * o1, q.x - q.tz * o0, y, q.z + q.tx * o0, p.x - p.tz * o0, y, p.z + p.tx * o0, col);
  };
  const land = new Builder(), road = new Builder(), mark = new Builder(), solid = new Builder();
  land.floor(CX - 330, CZ - 215, CX + 330, CZ + 330, -0.012, C.grass);
  put(kinds(land.build(), TABLE), groundMaterial({ polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));

  for (let i = 0; i < N; i++) {
    strip(road, i, -HALF, HALF, 0.005, C.road);
    strip(road, i, HALF, HALF + 1.5, 0.004, C.sand); strip(road, i, -HALF - 1.5, -HALF, 0.004, C.sand);
    const sharp = Math.max(...[-3, 0, 3].map((k) => Math.abs(P[(i + k + N) % N].bend))) > 0.012;
    for (const side of [-1, 1]) {
      const a = side < 0 ? -HALF : HALF - 0.85, b = side < 0 ? -HALF + 0.85 : HALF;
      // red and white where the road bends, a plain white line where it does not
      if (sharp) strip(mark, i, a, b, 0.02, i % 2 ? C.red : C.white); else strip(mark, i, side < 0 ? a + 0.3 : b - 0.48, side < 0 ? a + 0.48 : b - 0.3, 0.02, C.white);
      const p = P[i], q = P[(i + 1) % N], o = side * (HALF + 0.05), w = side * (HALF + 0.5), col = i % 4 < 2 ? C.wall : i % 8 < 4 ? C.red : C.white, h0 = 0.95;
      const [ax, az, bx, bz] = [p.x - p.tz * o, p.z + p.tx * o, q.x - q.tz * o, q.z + q.tx * o], [cx, cz, dx, dz] = [q.x - q.tz * w, q.z + q.tx * w, p.x - p.tz * w, p.z + p.tx * w];
      const face = (x0: number, z0: number, x1: number, z1: number): void => solid.quad(x0, 0, z0, x1, 0, z1, x1, h0, z1, x0, h0, z0, col);
      if (side > 0) { face(bx, bz, ax, az); face(dx, dz, cx, cz); solid.quad(ax, h0, az, bx, h0, bz, cx, h0, cz, dx, h0, dz, col); }
      else { face(ax, az, bx, bz); face(cx, cz, dx, dz); solid.quad(dx, h0, dz, cx, h0, cz, bx, h0, bz, ax, h0, az, col); }
    }
  }
  // the line: a chessboard across the road, and the places behind it
  const at = placeAt(0), fx = Math.sin(at.heading), fz = Math.cos(at.heading), spot = (f: number, r: number): [number, number] => [at.x + fx * f - fz * r, at.z + fz * f + fx * r];
  const tile = (f0: number, f1: number, r0: number, r1: number, col: number): void => { const [ax, az] = spot(f0, r1), [bx, bz] = spot(f1, r1), [cx, cz] = spot(f1, r0), [dx, dz] = spot(f0, r0); mark.quad(ax, 0.024, az, bx, 0.024, bz, cx, 0.024, cz, dx, 0.024, dz, col); };
  for (let r = 0; r < 14; r++) for (let f = 0; f < 3; f++) tile(-1.4 + f * 0.93, -0.47 + f * 0.93, -6.58 + r * 0.94, -5.64 + r * 0.94, (r + f) % 2 ? C.white : 0x111214);
  for (let n = 0; n < 10; n++) { const g = grid(n), q = placeAt(g.s + 2.9, g.off), [qx, qz] = [Math.sin(q.heading), Math.cos(q.heading)]; for (const [f0, f1, r0, r1] of [[0, 0.16, -1.2, 1.2], [-1.6, 0, -1.2, -1.04], [-1.6, 0, 1.04, 1.2]]) { const u = (f: number, r: number): [number, number] => [q.x + qx * f - qz * r, q.z + qz * f + qx * r], [ax, az] = u(f0, r1), [bx, bz] = u(f1, r1), [cx, cz] = u(f1, r0), [dx, dz] = u(f0, r0); mark.quad(ax, 0.024, az, bx, 0.024, bz, cx, 0.024, cz, dx, 0.024, dz, C.white); } }
  put(kinds(road.build(), TABLE), groundMaterial());
  put(mark.build(), paintMaterial());

  // things that stand: boxes turned with the road
  const box = new THREE.BoxGeometry(1, 1, 1), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const block = (s: number, off: number, y: number, w: number, h: number, d: number, col: number): void => { const p = placeAt(s, off); solid.add(box, m4.compose(new THREE.Vector3(p.x, y, p.z), q4.setFromAxisAngle(up, p.heading), new THREE.Vector3(w, h, d)), col); };
  for (const o of [-HALF - 1.1, HALF + 1.1]) block(0, o, 3.2, 0.45, 6.4, 0.45, C.dark);
  block(0, 0, 6.3, HALF * 2 + 2.7, 0.35, 0.6, C.dark);
  // an empty stand: nobody walks about here
  for (let i = 0; i < 6; i++) { block(-34, HALF + 7 + i * 1.25, 0.4 + i * 0.42, 1.25, 0.8 + i * 0.84, 46, C.steel); for (let k = 0; k < 15; k++) block(-55.5 + k * 3.05, HALF + 6.9 + i * 1.25, 1.02 + i * 0.84, 0.5, 0.42, 2.7, [C.red, C.white, C.blue][(k + (i >> 1)) % 3]); }
  for (const s of [-56, -34, -12]) block(s, HALF + 15, 4.6, 0.3, 9.2, 0.3, C.dark);
  block(-34, HALF + 11, 9.3, 9.6, 0.2, 48, C.white);
  box.dispose();
  put(solid.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), true);

  // the gate says what the line is, with four lamps before the start
  const board = canvasTexture(1024, 96, (g, w, h) => {
    g.fillStyle = '#12151b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) if ((i + k) % 2) { g.fillStyle = '#fff'; g.fillRect(i * 24, k * 24, 24, 24); g.fillRect(w - 24 - i * 24, k * 24, 24, 24); }
    paintMark(g, 'fargo', true, w / 2 - 210, h / 2 - 34, 420, () => undefined);
  }, false);
  const bm = new THREE.MeshBasicMaterial({ map: board }), bg = new THREE.PlaneGeometry(HALF * 2, 1.24);
  for (const back of [0, 1]) { const b = put(bg, bm), p = placeAt(back ? 0.35 : -0.35); b.position.set(p.x, 5.4, p.z); b.rotation.y = p.heading + (back ? 0 : Math.PI); }
  const lampG = new THREE.CircleGeometry(0.34, 20), lamps = [0, 1, 2, 3].map((i) => { const l = put(lampG, new THREE.MeshBasicMaterial({ color: 0x2a0d0d })), p = placeAt(-0.4, (i - 1.5) * 1.2); l.position.set(p.x, 4.3, p.z); l.rotation.y = p.heading + Math.PI; return l; });

  // the marks of the house along the walls
  const marks: Brand[] = ['fargo', 'tezbor', 'tezride'];
  const cloth = marks.map((b) => { const t: THREE.CanvasTexture = canvasTexture(1024, 128, (g, w, h) => { g.fillStyle = b === 'fargo' ? '#ffffff' : b === 'tezbor' ? '#fff4e2' : '#eaf4ff'; g.fillRect(0, 0, w, h); const mw = Math.min(330, 84 * RATIO[b]); for (let i = 0; i < 2; i++) paintMark(g, b, false, w * (0.25 + i * 0.5) - mw / 2, h / 2 - mw / RATIO[b] / 2, mw, () => { t.needsUpdate = true; }); }, false); const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }); trash.push(t, m); return m; });
  const sheet = new THREE.PlaneGeometry(9.6, 1.2);
  trash.push(sheet, board);
  let last = -9;
  for (let i = 0; i < N; i++) {
    if (Math.abs(P[i].bend) > 0.004 || i - last < 6 || i < 3 || i > N - 3) continue;
    last = i;
    for (const side of [-1, 1]) { const p = placeAt(i * RING.step, side * (HALF + 0.75)), o = new THREE.Mesh(sheet, cloth[(i + (side > 0 ? 1 : 0)) % 3]); o.position.set(p.x, 1.25, p.z); o.rotation.y = p.heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2); group.add(o); }
  }

  if (hasTrees()) {
    const mat = treeMaterial(quality === 'high'), spotsFor: [number, number, number][][] = [[], [], []];
    trash.push(mat);
    for (let k = 0, n = 0; k < 900 && n < (quality === 'low' ? 50 : 110); k++) {
      const x = CX + (rnd() - 0.5) * 520, z = CZ + (rnd() - 0.42) * 380, w = whereOn(x, z), p = placeAt(w.s);
      const far = Math.hypot(x - p.x, z - p.z);
      if (far < HALF + 9 || (far < HALF + 24 && (w.s > RING.len - 75 || w.s < 6))) continue;
      spotsFor[n++ % 3].push([x, z, 0.8 + rnd() * 0.5]);
    }
    spotsFor.forEach((l, i) => {
      const g = treeGeometry([0, 1, 3][i], quality === 'low'), o = new THREE.InstancedMesh(g, mat, l.length);
      l.forEach(([x, z, s], n) => o.setMatrixAt(n, m4.compose(new THREE.Vector3(x, 0, z), q4.setFromAxisAngle(up, x * 7), new THREE.Vector3(s, s, s))));
      o.computeBoundingSphere(); o.castShadow = true; group.add(o); trash.push(g, o);
    });
  }
  return {
    group,
    /** How many of the four are red; −1: all green. */
    lights: (n) => lamps.forEach((l, i) => (l.material as THREE.MeshBasicMaterial).color.setHex(n < 0 ? 0x2cff6a : i < n ? 0xff2a22 : 0x2a0d0d)),
    dispose: () => { for (const t of trash) t.dispose(); },
  };
}
