// Lorries drawn in code: the tow truck of the city (courier/trades.ts) and the long one of the highway (truck/road.ts), whose
// trailer is a body of its own and follows the hitch.
import * as THREE from 'three';
import { Builder, canvasTexture, mat } from './geo';
import { RATIO, markTexture } from './brand';
import type { CarDims, CarMesh } from './cars';

export const TOW_DIMS: CarDims = { body: 'truck', len: 7.3, wid: 2.3, hgt: 2.5, wheelR: 0.42, model: 'evak' };
export const RIG_DIMS: CarDims = { body: 'truck', len: 5.9, wid: 2.5, hgt: 3.5, wheelR: 0.52, model: 'rig' };
/** where a car stands on the tow truck: height of the platform and its middle */
export const BED = { y: 1.06, z: -1.35 };
/** the hitch behind the middle of the tractor, and the trailer from there back */
export const HITCH = 1.7, TRAILER = 11.4;
const GLASS = 0x18222b, BLACK = 0x17191c, STEEL = 0x4a5058, RIM = 0xb9bdc2, LAMP = 0xfff3cf;

const paint = (): THREE.MeshStandardMaterial => (body ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.16 }));
let body: THREE.MeshStandardMaterial | null = null;
let lamps: { amber: THREE.Material; red: THREE.Material; geo: THREE.BufferGeometry } | null = null;
const lampSet = (): NonNullable<typeof lamps> => (lamps ??= { amber: new THREE.MeshBasicMaterial({ color: 0xffa21a }), red: new THREE.MeshBasicMaterial({ color: 0xff2a2a }), geo: new THREE.BoxGeometry(0.26, 0.13, 0.06) });
const box = new THREE.BoxGeometry(1, 1, 1), tube = new THREE.CylinderGeometry(1, 1, 1, 18);

/** A side view (z forward, y up) pulled `w` wide across, with rounded edges. */
function slab(b: Builder, pts: [number, number][], w: number, color: number, round = 0.07): void {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - round * 2, bevelEnabled: round > 0, bevelSize: round, bevelThickness: round, bevelSegments: 2 });
  b.add(g, mat(w / 2 - round, 0, 0, 0, -Math.PI / 2, 0), color);
  g.dispose();
}
const wheels = new Map<string, THREE.BufferGeometry>();
function wheel(r: number, w: number): THREE.BufferGeometry {
  const k = r + '/' + w;
  let g = wheels.get(k);
  if (!g) {
    const b = new Builder(), z = Math.PI / 2;
    b.add(tube, mat(0, 0, 0, 0, 0, z, r, w, r), 0x16171a);
    b.add(tube, mat(0, 0, 0, 0, 0, z, r * 0.6, w + 0.02, r * 0.6), RIM);
    b.add(tube, mat(0, 0, 0, 0, 0, z, r * 0.24, w + 0.1, r * 0.24), 0x6c7178);
    for (let i = 0; i < 6; i++) b.add(box, mat(0, Math.cos((i * Math.PI) / 3) * r * 0.42, Math.sin((i * Math.PI) / 3) * r * 0.42, 0, 0, 0, w + 0.05, 0.07, 0.07), 0x6c7178);
    wheels.set(k, (g = b.build()));
  }
  return g;
}
/** The cab: `f` is its nose, `d` its depth, `y0`–`y1` from the step to the roof. */
function cab(b: Builder, f: number, d: number, w: number, y0: number, y1: number, color: number, trim: number): void {
  const k = y1 - y0, belt = y0 + k * 0.5, r = f - d;
  slab(b, [[f, y0], [f, belt - 0.06], [f - 0.16, belt + 0.02], [f - 0.52, y1 - 0.06], [f - 0.72, y1], [r, y1], [r, y0]], w, color);
  // windscreen, side windows, grille, bumper, lamps, mirrors, steps
  const a = Math.atan2(0.36, y1 - belt - 0.08), mid = (belt + y1) / 2 - 0.02;
  b.add(box, mat(0, mid, f - 0.31, -a, 0, 0, w - 0.3, (y1 - belt) * 0.92, 0.09), GLASS);
  for (const s of [-1, 1]) {
    b.add(box, mat(s * (w / 2 - 0.005), mid, f - 1.02, 0, 0, 0, 0.05, (y1 - belt) * 0.74, 0.8), GLASS);
    b.add(box, mat(s * (w / 2 + 0.005), belt - 0.16, f - 1.32, 0, 0, 0, 0.05, 0.05, 0.22), STEEL);
    b.add(box, mat(s * (w / 2 + 0.17), mid + 0.02, f - 0.42, 0, 0, 0, 0.14, 0.52, 0.12), BLACK);
    b.add(box, mat(s * (w / 2 + 0.07), mid + 0.24, f - 0.42, 0, 0, 0, 0.18, 0.05, 0.06), BLACK);
    b.add(box, mat(s * (w / 2 - 0.34), y0 + 0.24, f + 0.045, 0, 0, 0, 0.46, 0.2, 0.08), LAMP);
    b.add(box, mat(s * (w / 2 - 0.12), y0 - 0.16, f - 1.1, 0, 0, 0, 0.3, 0.08, 0.56), STEEL);
  }
  b.add(box, mat(0, y0 + 0.02, f + 0.06, 0, 0, 0, w + 0.02, 0.3, 0.2), trim);
  b.add(box, mat(0, belt - 0.28, f + 0.02, 0, 0, 0, w * 0.56, 0.34, 0.08), BLACK);
  for (let i = 0; i < 3; i++) b.add(box, mat(0, belt - 0.18 - i * 0.1, f + 0.065, 0, 0, 0, w * 0.52, 0.03, 0.03), RIM);
}
function finish(d: CarDims, geo: THREE.BufferGeometry, wheelbase: number, at: { x: number; z: number; r: number; w: number; steer?: boolean }[], shadow: () => THREE.Mesh, extra: THREE.Object3D[], lampZ: [number, number, number]): CarMesh {
  const group = new THREE.Group(), chassis = new THREE.Group(), blob = shadow(), m = paint(), L = lampSet();
  blob.scale.set(d.wid * 1.5, 1, d.len * 1.25);
  group.add(chassis, blob);
  const hull = new THREE.Mesh(geo, m);
  hull.castShadow = true;
  chassis.add(hull, ...extra);
  const spin: THREE.Object3D[] = [], turn: THREE.Object3D[] = [];
  for (const q of at) {
    const pivot = new THREE.Group(), w = new THREE.Mesh(wheel(q.r, q.w), m);
    pivot.position.set(q.x, q.r, q.z); pivot.add(w); group.add(pivot);
    spin.push(w); if (q.steer) turn.push(pivot);
  }
  const lamp = (x: number, y: number, z: number, mt: THREE.Material): THREE.Mesh => { const l = new THREE.Mesh(L.geo, mt); l.position.set(x, y, z); l.visible = false; chassis.add(l); return l; };
  const [front, back, y] = lampZ, w = d.wid / 2 - 0.12;
  const indL = lamp(w, y, front, L.amber), indR = lamp(-w, y, front, L.amber), brake = lamp(w - 0.1, 0.82, back, L.red);
  for (const [l, x, z] of [[indL, 0, back - front], [indR, 0, back - front], [brake, -2 * (w - 0.1), 0]] as const) { const c = l.clone(); c.visible = true; c.position.set(x, 0, z); l.add(c); }
  return { group, chassis, wheels: [], indL, indR, brake, dims: d, wheelbase, pose: (steer, f) => { for (const p of turn) p.rotation.y = steer; for (const q of spin) q.rotation.x = f; } };
}

let towGeo: THREE.BufferGeometry | null = null, towSign: THREE.Material | null = null;
/** The tow truck: a yellow cab and a flat bed with a winch. */
export function buildTow(shadow: () => THREE.Mesh): CarMesh {
  if (!towGeo) {
    const b = new Builder(), Y = 0xf2b61c;
    cab(b, 3.6, 1.85, 2.2, 0.62, 2.42, Y, BLACK);
    b.add(box, mat(0, 0.6, -0.4, 0, 0, 0, 0.9, 0.26, 6.6), BLACK);
    // the bed, its rims, the ramps folded up at the back, the winch behind the cab
    b.add(box, mat(0, 0.96, -1.2, 0, 0, 0, 2.3, 0.14, 4.95), STEEL);
    for (let i = 0; i < 9; i++) b.add(box, mat(0, 1.035, -3.4 + i * 0.55, 0, 0, 0, 1.9, 0.012, 0.1), 0x646b74);
    for (const s of [-1, 1]) {
      b.add(box, mat(s * 1.12, 1.08, -1.2, 0, 0, 0, 0.08, 0.14, 4.95), Y);
      b.add(box, mat(s * 1.15, 0.72, -0.1, 0, 0, 0, 0.05, 0.36, 2.1), Y);
      b.add(box, mat(s * 0.72, 1.34, -3.62, 0.22, 0, 0, 0.44, 0.75, 0.08), 0x646b74);
      for (let i = 0; i < 8; i++) b.add(box, mat(s * 1.165, 0.96, -3.4 + i * 0.62, 0, 0, 0, 0.02, 0.12, 0.3), i % 2 ? BLACK : 0xf4f4f0);
    }
    b.add(box, mat(0, 1.45, 1.42, 0, 0, 0, 2.16, 1.0, 0.09), STEEL);
    b.add(box, mat(0, 1.95, 1.42, 0, 0, 0, 2.2, 0.08, 0.14), Y);
    b.add(tube, mat(0, 1.2, 1.18, 0, 0, Math.PI / 2, 0.15, 0.8, 0.15), 0x7d858e);
    b.add(box, mat(0, 2.5, 2.75, 0, 0, 0, 1.3, 0.1, 0.26), BLACK);
    for (const s of [-1, 1]) b.add(tube, mat(s * 0.46, 2.6, 2.75, 0, 0, 0, 0.13, 0.17, 0.13), 0xff9d1c);
    towGeo = b.build();
  }
  if (!towSign) towSign = new THREE.MeshBasicMaterial({ map: canvasTexture(512, 96, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#17191c'; g.font = '800 72px "Montserrat Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EVAKUATOR', w / 2, h / 2 + 4, w - 20); }, false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const signs = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.3), towSign!); m.rotation.y = (s * Math.PI) / 2; m.position.set(s * 1.18, 0.73, -0.1); return m; });
  return finish(TOW_DIMS, towGeo, 4.3, [...[-1, 1].map((s) => ({ x: s * 0.98, z: 2.55, r: 0.42, w: 0.28, steer: true })), ...[-1, 1].map((s) => ({ x: s * 0.9, z: -1.95, r: 0.42, w: 0.46 }))], shadow, signs, [3.66, -3.7, 0.55]);
}

const rigs = new Map<number, THREE.BufferGeometry>();
/** The tractor of a long lorry. */
export function buildRig(color: number, shadow: () => THREE.Mesh, mark = true): CarMesh {
  let g = rigs.get(color);
  if (!g) {
    const b = new Builder();
    cab(b, 2.95, 2.35, 2.46, 0.72, 3.3, color, BLACK);
    // the roof with its spoiler, tanks at the sides, the frame and the plate the trailer sits on
    slab(b, [[2.05, 3.3], [1.5, 3.72], [0.62, 3.86], [0.62, 3.3]], 2.2, color, 0.05);
    b.add(box, mat(0, 0.72, -1.2, 0, 0, 0, 0.95, 0.26, 3.7), BLACK);
    b.add(tube, mat(0, 0.96, -HITCH, 0, 0, 0, 0.52, 0.12, 0.52), STEEL);
    for (const s of [-1, 1]) {
      b.add(tube, mat(s * 0.98, 0.66, 0.1, Math.PI / 2, 0, 0, 0.32, 1.1, 0.32), RIM);
      b.add(tube, mat(s * 1.08, 2.35, 0.48, 0, 0, 0, 0.08, 2.9, 0.08), RIM);
      b.add(box, mat(s * 0.98, 1.12, -1.75, 0, 0, 0, 0.5, 0.06, 1.5), BLACK);
    }
    for (let i = 0; i < 5; i++) b.add(box, mat(-0.8 + i * 0.4, 3.4, 2.06, 0, 0, 0, 0.14, 0.08, 0.1), 0xffb84a);
    rigs.set(color, (g = b.build()));
  }
  const extra: THREE.Object3D[] = [];
  if (mark) for (const s of [-1, 1]) { const m = face(1.15, true); m.rotation.y = (s * Math.PI) / 2; m.position.set(s * 1.245, 1.5, 1.5); extra.push(m); }
  return finish(RIG_DIMS, g, 3.7, [...[-1, 1].map((s) => ({ x: s * 1.05, z: 1.95, r: 0.52, w: 0.32, steer: true })), ...[-1, 1].map((s) => ({ x: s * 0.94, z: -1.75, r: 0.52, w: 0.58 }))], shadow, extra, [3.0, -3.0, 0.6]);
}
const faces = new Map<boolean, THREE.Material>();
function face(w: number, white: boolean): THREE.Mesh {
  let m = faces.get(white);
  if (!m) faces.set(white, (m = new THREE.MeshBasicMaterial({ map: markTexture('fargo', white), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })));
  return new THREE.Mesh(new THREE.PlaneGeometry(w, w / RATIO.fargo), m);
}

/** The boxes there are, by what is in them. */
export interface Box { color: number; white: boolean; open?: boolean }
export const BOXES: Record<string, Box> = {
  melon: { color: 0x2d5fa8, white: true, open: true }, fargo: { color: 0xc4161f, white: true }, glass: { color: 0xf1ede2, white: false },
  phones: { color: 0x20242b, white: true }, osh: { color: 0x1f7a4a, white: true }, secret: { color: 0x3c4038, white: true },
};
const boxes = new Map<string, THREE.BufferGeometry>();
function boxGeo(color: number, open: boolean, still: boolean): THREE.BufferGeometry {
  const key = [color, open, still].join();
  const had = boxes.get(key);
  if (had) return had;
  const b = new Builder(), z0 = 0.9, z1 = z0 - TRAILER, mid = (z0 + z1) / 2;
  b.add(box, mat(0, 1.05, mid, 0, 0, 0, 2.5, 0.16, TRAILER), 0x2a2d31);
  if (open) {
    // boards at the sides and a heap of melons
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.add(box, mat(s * 1.21, 1.35 + i * 0.36, mid, 0, 0, 0, 0.07, 0.28, TRAILER), color);
    for (const z of [z0, z1]) for (let i = 0; i < 3; i++) b.add(box, mat(0, 1.35 + i * 0.36, z, 0, 0, 0, 2.48, 0.28, 0.07), color);
    const ball = new THREE.SphereGeometry(0.42, 9, 7);
    for (let i = 0; i < 96; i++) { const col = i % 4, row = Math.floor(i / 4), x = (col - 1.5) * 0.54 + (row % 2 ? 0.12 : -0.12); b.add(ball, mat(x, 1.86 + (1 - Math.abs(x)) * 0.42 + ((i * 7) % 5) * 0.035, z0 - 0.5 - row * ((TRAILER - 1) / 23), 0, i, 0.4, 0.92, 0.86, 1.05), (i * 5) % 7 < 3 ? 0x2f6b34 : (i * 5) % 7 < 5 ? 0x5c8f45 : 0xd9b23a); }
    ball.dispose();
  } else {
    slab(b, [[z0, 1.14], [z0, 3.86], [z1, 3.86], [z1, 1.14]], 2.5, color, 0.05);
    for (const s of [-1, 1]) { b.add(box, mat(s * 1.262, 1.2, mid, 0, 0, 0, 0.02, 0.1, TRAILER - 0.1), 0xf4f4f0); for (let i = 0; i < 9; i++) b.add(box, mat(s * 1.262, 1.2, z0 - 0.7 - i * 1.24, 0, 0, 0, 0.03, 0.1, 0.5), 0xd4212b); }
    b.add(box, mat(0, 2.5, z1 - 0.055, 0, 0, 0, 0.04, 2.5, 0.03), 0x2a2d31);
    for (const s of [-1, 1]) b.add(tube, mat(s * 0.28, 2.5, z1 - 0.07, 0, 0, 0, 0.025, 2.4, 0.025), RIM);
  }
  for (const s of [-1, 1]) {
    b.add(box, mat(s * 1.0, 0.92, z1 - 0.03, 0, 0, 0, 0.34, 0.14, 0.05), 0xd4212b);
    b.add(box, mat(s * 1.2, 0.72, mid + 1.2, 0, 0, 0, 0.05, 0.34, 4.2), 0x5a6068);
    b.add(box, mat(s * 0.8, 0.62, z0 - 2.6, 0, 0, 0, 0.12, 0.84, 0.12), STEEL);
  }
  // seen from a car in the town nobody can tell whether they turn
  if (still) for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.add(wheel(0.48, 0.5), mat(s * 0.95, 0.48, z1 + 1.3 + i * 1.12), 0xffffff);
  const g = b.build();
  boxes.set(key, g);
  return g;
}

/** What it pulls. The middle of the group is the hitch; the load lies behind it. `still`: its wheels do not turn. */
export function buildTrailer(color: number, white: boolean, shadow: () => THREE.Mesh, open = false, still = false): { group: THREE.Group; spin(a: number): void } {
  const group = new THREE.Group(), z0 = 0.9, z1 = z0 - TRAILER, mid = (z0 + z1) / 2, blob = shadow();
  const hull = new THREE.Mesh(boxGeo(color, open, still), paint());
  hull.castShadow = true;
  blob.scale.set(3.7, 1, TRAILER * 1.2); blob.position.z = mid;
  group.add(hull, blob);
  if (!open) {
    for (const s of [-1, 1]) { const m = face(6.6, white); m.rotation.y = (s * Math.PI) / 2; m.position.set(s * 1.272, 2.62, mid); group.add(m); }
    const m = face(2.0, white); m.rotation.y = Math.PI; m.position.set(0, 3.2, z1 - 0.09); group.add(m);
  }
  const ws = still ? [] : [0, 1, 2].flatMap((i) => [-1, 1].map((s) => { const w = new THREE.Mesh(wheel(0.48, 0.5), paint()); w.position.set(s * 0.95, 0.48, z1 + 1.3 + i * 1.12); group.add(w); return w; }));
  return { group, spin: (a) => { for (const w of ws) w.rotation.x = a; } };
}

// ---- in the streets of a town (../courier): the trailer hangs on the lorry and follows it ----

/** from the hitch to the wheels of the trailer */
export const ARM = TRAILER - 2.8;
/** The place of a trailer in the town, for whoever could run into it. */
export interface Tail { x: number; z: number; heading: number; len: number; wid: number; mass: number; v: number; vx: number; vz: number; w: number; loose: boolean; flat?: boolean; mesh: { dims: { hgt: number }; group: THREE.Object3D } }
export interface Tow {
  /** which box: a key of BOXES */
  box: string;
  tail: Tail;
  /** the lorry has moved: the wheels go where the hitch pulls them. `push` keeps the box out of the houses */
  follow(dt: number, push?: (p: { x: number; z: number }, r: number) => void): void;
  /** straight behind the lorry */
  straight(): void;
}
/** What a model called `rig:<box>` or just `rig` is pulled by, and what it pulls. */
export const boxOf = (model: string | undefined): string => (model?.startsWith('rig:') ? model.slice(4) : '');
const turnOf = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export function buildLorry(model: string, color: number, shadow: () => THREE.Mesh): CarMesh & { tow?: Tow } {
  const m: CarMesh & { tow?: Tow } = buildRig(color, shadow), id = boxOf(model), kind = BOXES[id];
  m.dims = { ...RIG_DIMS, model };
  if (!kind) return m;
  const cart = buildTrailer(kind.color, kind.white, shadow, kind.open, true).group, lorry = m.group, a = { x: 0, z: 0 }, last = { x: 1e9, z: 1e9 };
  cart.position.z = -HITCH;
  lorry.add(cart);
  const tail: Tail = { x: 0, z: 0, heading: 0, len: TRAILER, wid: 2.5, mass: 16_000, v: 0, vx: 0, vz: 0, w: 0, loose: false, mesh: { dims: { hgt: 3.9 }, group: cart } };
  const set = (th: number, hx: number, hz: number): void => {
    a.x = hx - Math.sin(th) * ARM; a.z = hz - Math.cos(th) * ARM;
    cart.rotation.y = turnOf(th - lorry.rotation.y);
    const k = 0.9 - TRAILER / 2;
    tail.x = hx + Math.sin(th) * k; tail.z = hz + Math.cos(th) * k; tail.heading = th;
  };
  m.tow = {
    box: id, tail,
    straight() { last.x = 1e9; this.follow(0); },
    follow(dt, push) {
      const h = lorry.rotation.y, fx = Math.sin(h), fz = Math.cos(h), hx = lorry.position.x - fx * HITCH, hz = lorry.position.z - fz * HITCH, dx = hx - last.x, dz = hz - last.z, x0 = tail.x, z0 = tail.z;
      last.x = hx; last.z = hz;
      if (Math.abs(dx) + Math.abs(dz) > 9) { set(h, hx, hz); tail.vx = tail.vz = tail.v = 0; return; }
      let th = Math.atan2(hx - a.x, hz - a.z), fold = turnOf(th - h);
      // pushed backwards a trailer wants to fold up: here it helps him and comes straight
      const go = dx * fx + dz * fz;
      if (go < -1e-4) fold *= Math.exp(go * 0.55);
      th = h + Math.max(-1.2, Math.min(1.2, fold));
      set(th, hx, hz);
      if (push) {
        let moved = false;
        for (const k of [0.45, 0.75, 1.05]) {
          const p = { x: hx - Math.sin(th) * ARM * k, z: hz - Math.cos(th) * ARM * k }, px = p.x, pz = p.z;
          push(p, 1.2);
          if (p.x !== px || p.z !== pz) { a.x += (p.x - px) / k; a.z += (p.z - pz) / k; moved = true; }
        }
        if (moved) { th = h + Math.max(-1.35, Math.min(1.35, turnOf(Math.atan2(hx - a.x, hz - a.z) - h))); set(th, hx, hz); }
      }
      if (dt > 0) { const e = 1 / dt; tail.vx = (tail.x - x0) * e; tail.vz = (tail.z - z0) * e; if (Math.hypot(tail.vx, tail.vz) > 60) tail.vx = tail.vz = 0; tail.v = tail.vx * Math.sin(th) + tail.vz * Math.cos(th); }
    },
  };
  m.tow.straight();
  return m;
}
/** Three round places along it, for the others to keep away from. */
export function roundsOf(t: Tail, put: (x: number, z: number, r: number) => void): void { for (const k of [-0.36, 0, 0.36]) put(t.x + Math.sin(t.heading) * t.len * k, t.z + Math.cos(t.heading) * t.len * k, 1.75); }
