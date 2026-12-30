// Two machines the picture pack does not have, drawn in code: the racing car with open wheels, and the motorcycle with a
// rider that escorts whoever is first.
import * as THREE from 'three';
import { Builder, mat } from './geo';
import { RATIO, markTexture, type Brand } from './brand';
import type { CarDims, CarMesh, Tune } from './cars';

export const F1_DIMS: CarDims = { body: 'sedan', len: 5.35, wid: 1.96, hgt: 0.98, wheelR: 0.345, model: 'f1' };
const CARBON = 0x15171a, GREY = 0x3a3f46, SKIN = 0x2a2d33;
const F = 1.75, R = -1.72, WX = 0.8;

/** A tube of soft boxes along z: [z, half width, bottom, top, how square its corners are]. */
function loft(b: Builder, S: [number, number, number, number, number][], color: number, x = 0): void {
  const N = 14, ring = (s: (typeof S)[number]): [number, number][] => Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = 2 / s[4], w = Math.sign(c) * Math.abs(c) ** e, u = Math.sign(q) * Math.abs(q) ** e;
    return [x + w * s[1], (s[2] + s[3]) / 2 + (u * (s[3] - s[2])) / 2];
  });
  for (let k = 0; k + 1 < S.length; k++) {
    const p = ring(S[k]), q = ring(S[k + 1]), z = S[k][0], y = S[k + 1][0];
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; if (y > z) b.quad(p[j][0], p[j][1], z, p[i][0], p[i][1], z, q[i][0], q[i][1], y, q[j][0], q[j][1], y, color); else b.quad(p[i][0], p[i][1], z, p[j][0], p[j][1], z, q[j][0], q[j][1], y, q[i][0], q[i][1], y, color); }
  }
}

const box = new THREE.BoxGeometry(1, 1, 1);
const shapes = new Map<string, THREE.BufferGeometry>();
const shape = (key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => { let g = shapes.get(key); if (!g) shapes.set(key, (g = make())); return g; };
let paint: THREE.Material | null = null, gum: THREE.Material | null = null, amber: THREE.Material | null = null, red: THREE.Material | null = null, face: THREE.PlaneGeometry | null = null;
const coat = (): THREE.Material => (paint ??= new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.12, clearcoat: 0.9, clearcoatRoughness: 0.08, side: THREE.DoubleSide }));

function body(color: number): THREE.BufferGeometry {
  const b = new Builder(), dark = new THREE.Color(color).multiplyScalar(0.62).getHex();
  // floor and plank
  b.add(box, mat(0, 0.075, -0.25, 0, 0, 0, 1.46, 0.04, 3.1), CARBON);
  // nose, cell, engine cover down to the tail
  loft(b, [[2.62, 0.1, 0.2, 0.3, 2.4], [2.3, 0.14, 0.19, 0.38, 2.6], [1.6, 0.22, 0.16, 0.52, 3], [0.9, 0.31, 0.12, 0.62, 3.4], [0.35, 0.36, 0.1, 0.66, 3.6], [-0.35, 0.36, 0.1, 0.62, 3.4]], color);
  loft(b, [[-0.28, 0.2, 0.55, 0.96, 2.4], [-0.7, 0.21, 0.4, 0.97, 2.4], [-1.2, 0.17, 0.3, 0.82, 2.4], [-1.9, 0.09, 0.26, 0.56, 2.4], [-2.35, 0.05, 0.3, 0.42, 2.2]], color);
  // the pods on both sides, and what they breathe through
  for (const s of [-1, 1]) {
    loft(b, [[0.32, 0.27, 0.26, 0.6, 4], [-0.2, 0.3, 0.14, 0.6, 3.6], [-0.9, 0.24, 0.12, 0.5, 3], [-1.55, 0.1, 0.12, 0.34, 2.6]], color, s * 0.5);
    b.add(box, mat(s * 0.5, 0.44, 0.33, 0, 0, 0, 0.46, 0.24, 0.02), 0x050607);
    b.add(box, mat(s * 0.7, 0.13, -0.3, 0, 0, s * 0.12, 0.1, 0.05, 2.5), dark);
    // front wing: three planes, end plate
    b.add(box, mat(s * 0.52, 0.12, 2.5, 0.06, s * -0.08, 0, 0.92, 0.022, 0.3), CARBON);
    b.add(box, mat(s * 0.56, 0.17, 2.33, 0.3, s * -0.08, 0, 0.84, 0.02, 0.17), color);
    b.add(box, mat(s * 0.6, 0.23, 2.2, 0.5, s * -0.08, 0, 0.74, 0.02, 0.14), color);
    b.add(box, mat(s * 0.965, 0.19, 2.34, 0, s * 0.06, 0, 0.022, 0.2, 0.52), dark);
    // rear wing end plate, mirror
    b.add(box, mat(s * 0.5, 0.68, -2.36, 0, 0, 0, 0.022, 0.52, 0.46), dark);
    b.add(box, mat(s * 0.56, 0.7, 0.5, 0, 0, 0, 0.17, 0.08, 0.05), color); b.add(box, mat(s * 0.42, 0.65, 0.48, 0, 0, s * 0.4, 0.2, 0.016, 0.03), CARBON);
    // arms to the wheels
    for (const [z, y] of [[F, 0.42], [F, 0.24], [R, 0.42], [R, 0.24]] as const) for (const dz of [-0.17, 0.17]) b.add(box, mat(s * 0.42, y, z + dz * 0.55, 0, s * (dz > 0 ? 0.42 : -0.42), 0, 0.62, 0.02, 0.04), CARBON);
  }
  b.add(box, mat(0, 0.9, -2.36, -0.2, 0, 0, 1.0, 0.024, 0.28), color);
  b.add(box, mat(0, 0.82, -2.24, -0.08, 0, 0, 1.0, 0.024, 0.2), CARBON);
  b.add(box, mat(0, 0.46, -2.4, 0, 0, 0, 0.98, 0.02, 0.18), CARBON);
  b.add(box, mat(0, 0.62, -2.3, -0.1, 0, 0, 0.03, 0.5, 0.16), CARBON);
  // cockpit: the hole, the halo, the driver's helmet
  b.add(box, mat(0, 0.655, 0.22, 0, 0, 0, 0.44, 0.02, 0.72), 0x050607);
  const bar = new THREE.TorusGeometry(0.29, 0.026, 6, 20, Math.PI);
  b.add(bar, mat(0, 0.83, 0.2, Math.PI / 2, 0, 0, 1, 1.35, 1), GREY);
  b.add(box, mat(0, 0.74, 0.62, 0.5, 0, 0, 0.035, 0.24, 0.05), GREY);
  b.add(new THREE.SphereGeometry(0.145, 16, 12), mat(0, 0.8, 0.06, 0, 0, 0, 1, 1, 1.12), 0xf2f2ee);
  b.add(new THREE.SphereGeometry(0.147, 16, 6, 0, Math.PI * 2, 1.15, 0.5), mat(0, 0.8, 0.075, 0, 0, 0, 1, 1, 1.12), 0x0c0d10);
  b.add(new THREE.CylinderGeometry(0.04, 0.05, 0.2, 10), mat(0, 0.36, -2.4, Math.PI / 2, 0, 0, 1, 1, 1), GREY);
  return b.build();
}
function wheel(w: number): THREE.BufferGeometry {
  const b = new Builder(), g = new THREE.CylinderGeometry(0.345, 0.345, w, 28), rim = new THREE.CylinderGeometry(0.23, 0.23, w + 0.012, 20), r = Math.PI / 2;
  b.add(g, mat(0, 0, 0, 0, 0, r, 1, 1, 1), 0x141516);
  b.add(rim, mat(0, 0, 0, 0, 0, r, 1, 1, 1), SKIN);
  for (const s of [-1, 1]) { b.add(new THREE.TorusGeometry(0.29, 0.012, 4, 28), mat(s * (w / 2 + 0.002), 0, 0, 0, r, 0, 1, 1, 1), 0xe0252f); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; b.add(box, mat(s * (w / 2 + 0.008), Math.cos(a) * 0.12, Math.sin(a) * 0.12, a, 0, 0, 0.01, 0.2, 0.03), 0x8b929a); } }
  return b.build();
}

export function buildF1(shadow: () => THREE.Mesh, color: number, brand?: Brand, tune?: Tune): CarMesh {
  const group = new THREE.Group(), chassis = new THREE.Group(), d = F1_DIMS, blob = shadow();
  gum ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 });
  amber ??= new THREE.MeshBasicMaterial({ color: 0xffa21a }); red ??= new THREE.MeshBasicMaterial({ color: 0xff2020 }); face ??= new THREE.PlaneGeometry(1, 1);
  blob.scale.set(d.wid * 1.4, 1, d.len * 1.15); blob.position.y = 0.03;
  const hull = new THREE.Mesh(shape('f1|' + color, () => body(color)), coat());
  hull.castShadow = true;
  chassis.add(hull); group.add(chassis, blob);
  const own: THREE.Material[] = [];
  if (brand) {
    const lum = ((color >> 16) & 255) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11, m = new THREE.MeshBasicMaterial({ map: markTexture(brand, lum < 125), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    own.push(m);
    const put = (w: number, x: number, y: number, z: number, rx: number, ry: number): void => { const q = new THREE.Mesh(face!, m); q.scale.set(w, w / RATIO[brand], 1); q.rotation.set(rx, ry, 0, 'YXZ'); q.position.set(x, y, z); chassis.add(q); };
    for (const s of [-1, 1]) put(0.72, s * 0.803, 0.4, -0.42, 0, s * Math.PI / 2);
    put(0.8, 0, 0.9, -2.515, 0.2, Math.PI); put(0.36, 0, 0.61, 1.35, -1.35, 0);
  }
  if (tune?.neon !== undefined) { const m = new THREE.MeshBasicMaterial({ color: tune.neon, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }); own.push(m); const q = new THREE.Mesh(shape('f1glow', () => new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2)), m); q.scale.set(1.35, 1, 3); q.position.y = 0.05; group.add(q); }
  const wheels = [[WX, F, 0.33], [-WX, F, 0.33], [WX - 0.02, R, 0.42], [-WX + 0.02, R, 0.42]].map(([x, z, w]) => { const turn = new THREE.Group(), m = new THREE.Mesh(shape('f1w' + w, () => wheel(w)), gum!); m.castShadow = true; turn.position.set(x, 0.345, z); turn.add(m); group.add(turn); return { turn, m }; });
  const lamp = (x: number, z: number, m: THREE.Material, w = 0.09): THREE.Mesh => { const l = new THREE.Mesh(box, m); l.scale.set(w, 0.07, 0.03); l.position.set(x, 0.42, z); l.visible = false; chassis.add(l); return l; };
  return {
    group, chassis, wheels: [], dims: d, wheelbase: F - R, indL: lamp(0.36, -2.52, amber), indR: lamp(-0.36, -2.52, amber), brake: lamp(0, -2.52, red, 0.14),
    pose: (steer, f, r) => wheels.forEach((w, i) => { w.turn.rotation.y = i < 2 ? steer : 0; w.m.rotation.x = i < 2 ? f : r; }),
    free: () => { for (const m of own) m.dispose(); },
  };
}

/** The escort: a white motorcycle with its rider, blue lamps in front. `run` turns the wheels and leans it into a bend. */
export interface Moto { group: THREE.Group; run(roll: number, lean: number, time: number): void }
let blue: THREE.MeshBasicMaterial[] | null = null;
export function buildMoto(shadow: () => THREE.Mesh, color: number): Moto {
  const group = new THREE.Group(), tilt = new THREE.Group(), blob = shadow();
  blob.scale.set(1.3, 1, 2.9); blob.position.y = 0.03;
  gum ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 });
  blue ??= [new THREE.MeshBasicMaterial({ color: 0x2a6bff }), new THREE.MeshBasicMaterial({ color: 0x2a6bff })];
  const g = shape('moto|' + color, () => {
    const b = new Builder(), ball = new THREE.SphereGeometry(1, 14, 10);
    b.add(ball, mat(0, 0.86, 0.22, 0.2, 0, 0, 0.17, 0.2, 0.36), color); b.add(ball, mat(0, 0.86, 0.68, -0.4, 0, 0, 0.2, 0.3, 0.2), color);
    b.add(box, mat(0, 1.16, 0.74, -0.6, 0, 0, 0.34, 0.3, 0.015), 0x9fc3d6); b.add(box, mat(0, 0.8, -0.32, -0.06, 0, 0, 0.27, 0.1, 0.74), 0x15161a);
    b.add(ball, mat(0, 0.52, 0.06, 0, 0, 0, 0.19, 0.24, 0.34), 0x4a4f56);
    for (const s of [-1, 1]) { b.add(box, mat(s * 0.31, 0.68, -0.68, 0, 0, 0, 0.2, 0.32, 0.46), color); b.add(box, mat(s * 0.31, 0.68, -0.68, 0, 0, 0, 0.206, 0.09, 0.465), 0x1d53c9); b.add(box, mat(s * 0.09, 0.62, 0.78, -0.42, 0, 0, 0.04, 0.7, 0.05), 0x8b929a); b.add(box, mat(s * 0.27, 1.06, 0.5, 0, s * 0.3, 0, 0.26, 0.03, 0.03), 0x15161a); }
    // the rider: boots, legs, coat, arms, helmet
    for (const s of [-1, 1]) { b.add(ball, mat(s * 0.21, 0.72, 0.02, 1.25, 0, 0, 0.09, 0.27, 0.1), 0x1c2536); b.add(ball, mat(s * 0.23, 0.42, 0.14, 0.35, 0, 0, 0.075, 0.26, 0.085), 0x0f1013); b.add(ball, mat(s * 0.27, 1.22, 0.18, 1.05, 0, s * 0.2, 0.065, 0.3, 0.075), 0xc9e23a); b.add(ball, mat(s * 0.33, 1.06, 0.45, 0, 0, 0, 0.06, 0.055, 0.075), 0x0f1013); }
    b.add(ball, mat(0, 1.14, -0.12, 0.22, 0, 0, 0.23, 0.36, 0.17), 0xc9e23a); b.add(ball, mat(0, 1.05, -0.12, 0.22, 0, 0, 0.236, 0.06, 0.176), 0xe8eaed);
    b.add(ball, mat(0, 1.6, 0.0, 0, 0, 0, 0.15, 0.165, 0.175), 0xf4f4f0); b.add(new THREE.SphereGeometry(1, 14, 6, 0, Math.PI, 1.2, 0.6), mat(0, 1.6, 0.012, 0, 0, 0, 0.152, 0.167, 0.178), 0x0c0d10);
    return b.build();
  });
  const hull = new THREE.Mesh(g, gum); hull.castShadow = true;
  const wg = shape('motow', () => { const b = new Builder(); b.add(new THREE.TorusGeometry(0.27, 0.065, 8, 24), mat(0, 0, 0, 0, Math.PI / 2, 0, 1, 1, 1), 0x141516); b.add(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 16), mat(0, 0, 0, 0, 0, Math.PI / 2, 1, 1, 1), 0x5a6068); return b.build(); });
  const ws = [0.98, -0.72].map((z) => { const w = new THREE.Mesh(wg, gum!); w.position.set(0, 0.33, z); tilt.add(w); return w; });
  const lamps = [-1, 1].map((s, i) => { const l = new THREE.Mesh(box, blue![i]); l.scale.set(0.11, 0.08, 0.06); l.position.set(s * 0.17, 0.98, 0.86); tilt.add(l); const q = l.clone(); q.position.set(s * 0.31, 0.9, -0.9); tilt.add(q); return [l, q]; });
  tilt.add(hull); group.add(tilt, blob);
  return { group, run(roll, lean, time) { for (const w of ws) w.rotation.x = roll; tilt.rotation.z = lean; const k = Math.floor(time * 7) % 2; lamps.forEach((p, i) => p.forEach((l) => { l.visible = i === k; })); } };
}
