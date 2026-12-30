// What flies: a cargo drone, a helicopter, a private jet and a fighter. Drawn in code like the tank (tank.ts), and CarMeshes
// too, so that whoever draws or parks somebody else's car need not know that it has wings. +z is forward, +x its LEFT.
import * as THREE from 'three';
import { Builder, canvasTexture, mat } from './geo';
import { RATIO, markTexture, type Brand } from './brand';
import type { CarDims, CarMesh } from './cars';

export type CraftId = 'drone' | 'heli' | 'copheli' | 'jet' | 'mig' | 'liner';
export const CRAFT_DIMS: Record<CraftId, CarDims> = {
  drone: { body: 'truck', len: 2.2, wid: 2.2, hgt: 0.8, wheelR: 0.1, model: 'drone' },
  heli: { body: 'truck', len: 10.6, wid: 2.3, hgt: 3.3, wheelR: 0.3, model: 'heli' },
  copheli: { body: 'truck', len: 10.6, wid: 2.3, hgt: 3.3, wheelR: 0.3, model: 'copheli' },
  jet: { body: 'truck', len: 16.4, wid: 2.6, hgt: 4.6, wheelR: 0.3, model: 'jet' },
  mig: { body: 'truck', len: 16.2, wid: 3, hgt: 4.4, wheelR: 0.35, model: 'mig' },
  liner: { body: 'truck', len: 37, wid: 4, hgt: 11.6, wheelR: 0.5, model: 'liner' },
};
export const isCraft = (m: string | undefined): m is CraftId => !!m && m in CRAFT_DIMS;

/** What moves on it. */
export interface CraftMesh extends CarMesh {
  /** `k` 0–1: how fast the rotor turns, or how hard the engines burn */
  run(dt: number, k: number, burn?: number): void;
  /** wheels up or down, 0–1 */
  gear(down: number): void;
  /** its shadow on the ground, which stays there when it flies */
  blob: THREE.Mesh;
  /** the parcel under a drone */
  load?: THREE.Object3D;
}

type Ring = [z: number, y: number, rx: number, ry: number];
const c3 = new THREE.Color();
/** A round body along z through ellipses; `paint(i, a)`: the colour between ring i and i + 1 at the angle a (0 left, π/2 top). */
function loft(b: Builder, S: Ring[], paint: number | ((i: number, a: number) => number), seg = 18): void {
  const P = Math.PI * 2;
  for (let i = 0; i < S.length - 1; i++) {
    const [z0, y0, rx0, ry0] = S[i], [z1, y1, rx1, ry1] = S[i + 1], dz = z1 - z0 || 1e-3;
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * P, e = ((j + 1) / seg) * P, n = b.pos.length / 3, col = typeof paint === 'number' ? paint : paint(i, ((a + e) / 2) % P);
      c3.setHex(col);
      for (const [q, z, y, rx, ry] of [[a, z0, y0, rx0, ry0], [e, z0, y0, rx0, ry0], [e, z1, y1, rx1, ry1], [a, z1, y1, rx1, ry1]] as const) {
        const cs = Math.cos(q), sn = Math.sin(q);
        b.pos.push(cs * rx, y + sn * ry, z);
        const nx = cs * (ry0 + ry1), ny = sn * (rx0 + rx1), slope = -((rx1 - rx0) * Math.abs(cs) + (ry1 - ry0) * Math.abs(sn)) / dz, l = Math.hypot(nx, ny) || 1, m = Math.hypot(1, slope);
        b.nor.push(nx / l / m, ny / l / m, slope / m);
        b.uv.push(0, 0); b.col.push(c3.r, c3.g, c3.b);
      }
      if (z1 > z0) b.idx.push(n, n + 1, n + 2, n, n + 2, n + 3); else b.idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
    }
  }
}
/** A wing: its root and its tip as (x, y, front z, back z), `t0` and `t1` thick; mirrored to the other side too. */
function wing(b: Builder, r: [number, number, number, number], q: [number, number, number, number], t0: number, t1: number, color: number, both = true): void {
  for (const s of both ? [1, -1] : [1]) {
    const f = (A: number[], B: number[], C: number[], D: number[]): void => { if (s > 0) b.quad(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], D[0], D[1], D[2], color); else b.quad(-B[0], B[1], B[2], -A[0], A[1], A[2], -D[0], D[1], D[2], -C[0], C[1], C[2], color); };
    const [x0, y0, a0, e0] = r, [x1, y1, a1, e1] = q, m0 = a0 + (e0 - a0) * 0.3, m1 = a1 + (e1 - a1) * 0.3;
    const A = [x0, y0, a0], B = [x1, y1, a1], U0 = [x0, y0 + t0 / 2, m0], U1 = [x1, y1 + t1 / 2, m1], D0 = [x0, y0 - t0 / 2, m0], D1 = [x1, y1 - t1 / 2, m1], E = [x0, y0, e0], F = [x1, y1, e1];
    f(A, B, U1, U0); f(U0, U1, F, E); f(B, A, D0, D1); f(D1, D0, E, F);
    f(B, D1, F, U1);
  }
}
/** An upright fin: root and tip as (y, front z, back z), at x, leaning out by `lean`. */
function fin(b: Builder, x: number, r: [number, number, number], q: [number, number, number], t: number, lean: number, color: number): void {
  const [y0, a0, e0] = r, [y1, a1, e1] = q, m0 = (a0 + e0) / 2, m1 = (a1 + e1) / 2, X = x + lean;
  for (const s of [1, -1]) {
    const h = (t / 2) * s, f = (A: number[], B: number[], C: number[], D: number[]): void => { const o = s > 0 ? [A, B, C, D] : [B, A, D, C]; b.quad(o[0][0], o[0][1], o[0][2], o[1][0], o[1][1], o[1][2], o[2][0], o[2][1], o[2][2], o[3][0], o[3][1], o[3][2], color); };
    f([x + h, y0, m0], [x, y0, a0], [X, y1, a1], [X + h * 0.5, y1, m1]); f([x, y0, e0], [x + h, y0, m0], [X + h * 0.5, y1, m1], [X, y1, e1]);
  }
}

interface Shape { body: THREE.BufferGeometry; glass: THREE.BufferGeometry | null; gear: THREE.BufferGeometry | null; rotor?: THREE.BufferGeometry; tail?: THREE.BufferGeometry }
const shapes = new Map<CraftId, Shape>();
let mats: { paint: THREE.Material; glass: THREE.Material; disc: THREE.Material; flame: THREE.MeshBasicMaterial; navR: THREE.Material; navG: THREE.Material; white: THREE.Material } | null = null;
const M = (): NonNullable<typeof mats> => (mats ??= {
  paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.28, side: THREE.DoubleSide }),
  glass: new THREE.MeshStandardMaterial({ color: 0x18222d, roughness: 0.06, metalness: 0.75, envMapIntensity: 1.5 }),
  disc: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0, map: canvasTexture(256, 256, (g) => {
    const q = g.createRadialGradient(128, 128, 8, 128, 128, 127);
    q.addColorStop(0, 'rgba(30,32,36,0.1)'); q.addColorStop(0.85, 'rgba(30,32,36,0.22)'); q.addColorStop(0.94, 'rgba(250,214,90,0.35)'); q.addColorStop(1, 'rgba(30,32,36,0)');
    g.fillStyle = q; g.fillRect(0, 0, 256, 256);
  }, false) }),
  flame: new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }),
  navR: new THREE.MeshBasicMaterial({ color: 0xff2a2a }), navG: new THREE.MeshBasicMaterial({ color: 0x31ff6a }), white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
});

const RED = 0xd4141f, WHITE = 0xf3f2ee, DARK = 0x202329, STEEL = 0x767d86, GOLD = 0xd8b04a;
function box(b: Builder, x: number, y: number, z: number, w: number, h: number, d: number, color: number, rx = 0, ry = 0, rz = 0): void { b.add(BOX, mat(x, y, z, rx, ry, rz, w, h, d), color); }
const BOX = new THREE.BoxGeometry(1, 1, 1), TUBE = new THREE.CylinderGeometry(1, 1, 1, 14);
const tube = (b: Builder, x: number, y: number, z: number, r: number, l: number, color: number, rx = 0, rz = 0): void => b.add(TUBE, mat(x, y, z, rx, 0, rz, r, l, r), color);
const H = Math.PI / 2;

function heli(cop: boolean): Shape {
  const b = new Builder(), g = new Builder(), r = new Builder(), t = new Builder(), top = cop ? 0xf7f7f5 : RED, low = cop ? 0x1d53c9 : WHITE;
  // cabin, engine deck and boom; the lower half in the second colour with a line between them
  const S: Ring[] = [[2.75, 1.12, 0.05, 0.05], [2.55, 1.15, 0.45, 0.34], [2.1, 1.25, 0.8, 0.62], [1.4, 1.42, 1.02, 0.88], [0.5, 1.5, 1.1, 0.98], [-0.6, 1.52, 1.08, 0.96], [-1.5, 1.6, 0.86, 0.78], [-2.3, 1.78, 0.46, 0.46], [-3.2, 1.9, 0.26, 0.28], [-6.6, 2.12, 0.14, 0.15], [-6.9, 2.14, 0.02, 0.02]];
  loft(b, S.slice().reverse(), (i, a) => { const q = Math.sin(a); return q < -0.12 ? low : q < 0.02 && i > 1 ? GOLD : top; }, 20);
  // windows: a second skin a finger's width outside
  const o = 0.025;
  const skin = (from: number, to: number, a0: number, a1: number): void => {
    const R: Ring[] = S.slice(from, to + 1).reverse().map(([z, y, x, h]) => [z, y, x + o, h + o]);
    const k = new Builder(); loft(k, R, 0, 40);
    for (let i = 0; i < k.idx.length; i += 6) { const n = k.idx[i], x = (k.pos[n * 3] + k.pos[(n + 1) * 3]) / 2, y0 = k.pos[n * 3 + 1], z = k.pos[n * 3 + 2], ring = R.find((q) => q[0] === z)!, a = Math.atan2((y0 - ring[1]) / ring[3], Math.abs(x) / ring[2]); if (a > a0 && a < a1) { const m = g.pos.length / 3; for (let v = 0; v < 4; v++) { for (let c = 0; c < 3; c++) { g.pos.push(k.pos[(n + v) * 3 + c]); g.nor.push(k.nor[(n + v) * 3 + c]); } g.uv.push(0, 0); g.col.push(1, 1, 1); } g.idx.push(m, m + 1, m + 2, m, m + 2, m + 3); } }
  };
  skin(1, 3, -0.15, 1.6); skin(3, 4, 0.05, 1.05); skin(4, 5, 0.05, 1.0);
  box(b, 0, 2.46, -0.5, 0.95, 0.42, 2.0, top); box(b, 0, 2.42, 0.62, 0.8, 0.3, 0.5, DARK, -0.35); tube(b, 0.3, 2.5, -1.65, 0.16, 0.5, DARK, H); tube(b, -0.3, 2.5, -1.65, 0.16, 0.5, DARK, H);
  tube(b, 0, 2.95, -0.35, 0.09, 0.7, STEEL); tube(b, 0, 3.22, -0.35, 0.24, 0.12, DARK);
  fin(b, 0, [2.1, -5.7, -6.7], [3.3, -6.5, -7.15], 0.1, 0, top); fin(b, 0, [2.1, -6.0, -6.7], [1.35, -6.5, -6.95], 0.08, 0, low);
  wing(b, [0.1, 2.05, -4.9, -5.5], [1.15, 2.05, -5.1, -5.5], 0.09, 0.05, low);
  // skids
  for (const s of [1, -1]) { tube(b, s * 1.12, 0.07, 0.25, 0.055, 3.9, DARK, H); box(b, s * 1.12, 0.16, 2.3, 0.1, 0.07, 0.42, DARK, -0.5); for (const z of [1.15, -0.85]) box(b, s * 0.88, 0.38, z, 0.07, 0.72, 0.09, DARK, 0, 0, s * 0.62); }
  // rotors
  for (let i = 0; i < 4; i++) { const a = i * H; box(r, Math.sin(a) * 2.75, Math.abs(Math.sin(a * 2)) * 0.01, Math.cos(a) * 2.75, 0.3, 0.035, 5.1, DARK, 0, a, 0.05); box(r, Math.sin(a) * 5.1, 0, Math.cos(a) * 5.1, 0.31, 0.04, 0.42, GOLD, 0, a, 0.05); }
  tube(r, 0, 0, 0, 0.2, 0.16, STEEL);
  for (let i = 0; i < 2; i++) box(t, 0, 0, 0, 0.04, 1.75, 0.16, i ? DARK : STEEL, i * H);
  if (cop) { box(b, 0, 0.62, 1.75, 0.3, 0.26, 0.3, DARK); tube(b, 0, 0.5, 1.95, 0.16, 0.16, 0xfff3c8, H); }
  return { body: b.build(), glass: g.build(), gear: null, rotor: r.build(), tail: t.build() };
}

function jet(): Shape {
  const b = new Builder(), g = new Builder(), w = new Builder();
  const S: Ring[] = [[-8.1, 2.65, 0.05, 0.05], [-7.2, 2.5, 0.42, 0.4], [-5.4, 2.18, 0.82, 0.8], [-3.2, 1.98, 1.04, 1.04], [3.6, 1.95, 1.06, 1.06], [5.4, 1.88, 0.98, 0.98], [6.7, 1.72, 0.72, 0.7], [7.7, 1.55, 0.38, 0.36], [8.15, 1.48, 0.04, 0.04]];
  loft(b, S, (i, a) => { const q = Math.sin(a); return q < -0.62 ? 0xd9d6cd : q < -0.34 && i > 0 ? RED : q < -0.24 && i > 0 ? GOLD : WHITE; }, 24);
  for (const s of [1, -1]) for (let i = 0; i < 7; i++) { const z = 3.1 - i * 0.95; g.add(TUBE, mat(s * 1.035, 2.18, z, 0, 0, H - s * 0.22, 0.24, 0.05, 0.2), 0xffffff); }
  // the windscreen
  const pane = (s: number, p: number[][]): void => { const q = s > 0 ? p : p.map(([x, y, z]) => [-x, y, z]).reverse(); g.quad(q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2], q[2][0], q[2][1], q[2][2], q[3][0], q[3][1], q[3][2], 0xffffff); };
  for (const s of [1, -1]) { pane(s, [[0.03, 2.26, 6.68], [0.5, 2.2, 6.52], [0.52, 2.74, 5.72], [0.03, 2.9, 5.78]]); pane(s, [[0.55, 2.2, 6.48], [0.86, 2.1, 5.95], [0.86, 2.5, 5.45], [0.57, 2.74, 5.66]]); }
  wing(b, [0.7, 1.15, 1.7, -2.0], [7.0, 1.55, -1.7, -2.75], 0.34, 0.09, 0xe9e7e0);
  // the ends of the wings turn up
  for (const s of [1, -1]) fin(b, s * 7.0, [1.55, -1.7, -2.75], [2.55, -2.45, -3.0], 0.07, s * 0.28, RED);
  fin(b, 0, [2.6, -5.0, -7.7], [5.0, -7.1, -8.5], 0.2, 0, RED); wing(b, [0.02, 4.92, -7.0, -8.4], [2.6, 5.0, -7.9, -8.6], 0.12, 0.06, WHITE);
  for (const s of [1, -1]) { const E: Ring[] = [[-6.1, 0, 0.26, 0.26], [-5.6, 0, 0.44, 0.44], [-3.9, 0, 0.5, 0.5], [-3.5, 0, 0.44, 0.44]], k = new Builder(); loft(k, E, (i) => (i === 0 ? STEEL : WHITE), 16); for (let i = 0; i < k.pos.length; i += 3) { k.pos[i] += s * 1.48; k.pos[i + 1] += 2.45; } const n = b.pos.length / 3; b.pos.push(...k.pos); b.nor.push(...k.nor); b.uv.push(...k.uv); b.col.push(...k.col); b.idx.push(...k.idx.map((v) => v + n)); tube(b, s * 1.48, 2.45, -3.56, 0.4, 0.04, DARK, H); box(b, s * 1.05, 2.4, -4.7, 0.6, 0.14, 1.2, WHITE); }
  for (const [x, z] of [[0, 5.2], [1.35, -1.1], [-1.35, -1.1]]) { tube(w, x, 0.75, z, 0.06, 0.9, STEEL); for (const s of [-0.12, 0.12]) tube(w, x + s, 0.3, z, 0.3, 0.14, DARK, 0, H); }
  return { body: b.build(), glass: g.build(), gear: w.build() };
}

function mig(): Shape {
  const b = new Builder(), g = new Builder(), w = new Builder(), A = 0x7f8b97, L = 0xaeb8c1, D = 0x5b6672;
  const S: Ring[] = [[-6.2, 1.95, 1.25, 0.62], [-4.0, 1.98, 1.35, 0.7], [-1.0, 2.0, 1.2, 0.74], [1.6, 2.02, 0.86, 0.72], [3.6, 1.98, 0.6, 0.62], [5.6, 1.88, 0.42, 0.44], [7.4, 1.76, 0.16, 0.17], [8.0, 1.72, 0.02, 0.02]];
  loft(b, S, (i, a) => (i >= 5 ? D : Math.sin(a) < -0.2 ? L : i % 2 ? A : 0x74808c), 20);
  const K: Ring[] = [[0.6, 2.55, 0.05, 0.05], [1.4, 2.62, 0.38, 0.38], [2.5, 2.6, 0.46, 0.56], [3.6, 2.42, 0.4, 0.46], [4.5, 2.24, 0.1, 0.12]];
  loft(g, K, 0xffffff, 16);
  // strakes, wings in the red of the house at their tips, tails, twin fins
  wing(b, [0.75, 2.0, 4.3, 0.8], [1.7, 1.95, 1.0, 0.7], 0.12, 0.06, A);
  wing(b, [1.0, 1.95, 1.6, -3.9], [4.3, 1.9, -1.65, -4.05], 0.26, 0.1, A); wing(b, [4.3, 1.9, -1.65, -4.05], [5.35, 1.88, -2.7, -4.1], 0.1, 0.05, RED);
  wing(b, [1.15, 1.9, -4.6, -7.0], [3.3, 1.88, -6.4, -7.6], 0.14, 0.05, D);
  for (const s of [1, -1]) {
    fin(b, s * 1.35, [2.3, -3.6, -6.6], [4.5, -5.6, -7.0], 0.13, s * 0.42, A); fin(b, s * 1.62, [3.75, -4.95, -6.88], [4.5, -5.6, -7.0], 0.15, s * 0.145, RED);
    box(b, s * 0.98, 1.55, 0.7, 0.72, 0.86, 3.9, L); box(b, s * 0.98, 1.58, 2.68, 0.6, 0.7, 0.08, DARK, 0.25);
    tube(b, s * 0.62, 1.95, -6.7, 0.52, 1.1, D, H); tube(b, s * 0.62, 1.95, -7.27, 0.44, 0.06, DARK, H);
    // it carries no arms: tanks for the coloured smoke under the wings
    const T: Ring[] = [[-3.4, 0, 0.03, 0.03], [-2.8, 0, 0.2, 0.2], [-0.4, 0, 0.22, 0.22], [0.6, 0, 0.02, 0.02]], k = new Builder(); loft(k, T, s > 0 ? 0x2a7fc0 : 0x1fa254, 12);
    for (let i = 0; i < k.pos.length; i += 3) { k.pos[i] += s * 3.1; k.pos[i + 1] += 1.42; } const n = b.pos.length / 3; b.pos.push(...k.pos); b.nor.push(...k.nor); b.uv.push(...k.uv); b.col.push(...k.col); b.idx.push(...k.idx.map((v) => v + n)); box(b, s * 3.1, 1.72, -1.6, 0.08, 0.3, 1.1, D);
  }
  for (const [x, z, r] of [[0, 3.9, 0.28], [1.35, -2.1, 0.36], [-1.35, -2.1, 0.36]]) { tube(w, x, 0.85, z, 0.07, 1.2, STEEL); tube(w, x, r, z, r, 0.2, DARK, 0, H); }
  return { body: b.build(), glass: g.build(), gear: w.build() };
}

function drone(): Shape {
  const b = new Builder(), r = new Builder();
  const S: Ring[] = [[-0.55, 0.52, 0.05, 0.03], [-0.42, 0.52, 0.22, 0.1], [0, 0.54, 0.3, 0.14], [0.42, 0.52, 0.22, 0.1], [0.55, 0.52, 0.05, 0.03]];
  loft(b, S, (_, a) => (Math.sin(a) > 0.1 ? RED : DARK), 14);
  tube(b, 0, 0.44, 0.44, 0.07, 0.08, 0x9fd0ff, H);
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) { box(b, sx * 0.42, 0.55, sz * 0.42, 0.05, 0.05, 1.1, DARK, 0, (sx * sz * Math.PI) / 4); tube(b, sx * 0.8, 0.58, sz * 0.8, 0.075, 0.14, STEEL); }
    tube(b, sx * 0.33, 0.03, 0, 0.022, 0.95, DARK, H); for (const z of [0.25, -0.25]) box(b, sx * 0.27, 0.24, z, 0.03, 0.46, 0.03, DARK, 0, 0, sx * 0.24);
  }
  for (let i = 0; i < 2; i++) box(r, 0, 0, 0, 0.07, 0.012, 0.98, 0x3a3f47, 0, i * H);
  return { body: b.build(), glass: null, gear: null, rotor: r.build() };
}

/** The Fargo cargo plane: stands on the apron and is only looked at. */
function liner(): Shape {
  const b = new Builder(), g = new Builder(), w = new Builder();
  const S: Ring[] = [[-18.4, 5.0, 0.1, 0.1], [-16.5, 4.75, 0.75, 0.75], [-11.5, 4.1, 1.75, 1.8], [-7, 3.8, 1.98, 2.02], [11.5, 3.8, 1.98, 2.02], [14.6, 3.65, 1.7, 1.75], [16.9, 3.35, 1.0, 1.0], [18.3, 3.1, 0.12, 0.12]];
  loft(b, S, (i, a) => (i < 2 ? RED : Math.sin(a) < -0.55 ? 0xc9cdd2 : WHITE), 28);
  for (const s of [1, -1]) { const p = [[0.05, 4.18, 16.6], [0.8, 4.05, 16.3], [0.85, 4.75, 15.3], [0.05, 4.98, 15.35]], q = s > 0 ? p : p.map(([x, y, z]) => [-x, y, z]).reverse(); g.quad(q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2], q[2][0], q[2][1], q[2][2], q[3][0], q[3][1], q[3][2], 0xffffff); }
  wing(b, [1.5, 2.6, 5.6, -2.6], [16.8, 4.0, -5.2, -7.0], 0.8, 0.16, 0xdfe2e4);
  fin(b, 0, [5.5, -11.5, -17.6], [11.5, -16.4, -18.9], 0.4, 0, RED); wing(b, [0.6, 5.0, -14.2, -17.6], [6.4, 5.5, -17.2, -18.6], 0.3, 0.1, 0xdfe2e4);
  for (const s of [1, -1]) { tube(b, s * 5.8, 1.95, 2.6, 1.05, 3.4, WHITE, H); tube(b, s * 5.8, 1.95, 4.32, 0.94, 0.08, DARK, H); tube(b, s * 5.8, 1.95, 0.6, 0.62, 0.9, STEEL, H); box(b, s * 5.75, 2.9, 1.3, 0.22, 0.7, 2.6, 0xdfe2e4); }
  for (const [x, z] of [[0, 13.4], [2.9, -1.4], [-2.9, -1.4]]) { tube(w, x, 1.3, z, 0.14, 1.6, STEEL); for (const s of [-0.32, 0.32]) tube(w, x + s, 0.52, z, 0.52, 0.34, DARK, 0, H); }
  return { body: b.build(), glass: g.build(), gear: w.build() };
}
const MAKE: Record<CraftId, () => Shape> = { drone, heli: () => heli(false), copheli: () => heli(true), jet, mig, liner };

export function buildCraft(id: CraftId, shadow: () => THREE.Mesh, brand: Brand = 'fargo'): CraftMesh {
  let s = shapes.get(id);
  if (!s) shapes.set(id, (s = MAKE[id]()));
  const m = M(), d = CRAFT_DIMS[id], group = new THREE.Group(), chassis = new THREE.Group(), blob = shadow();
  blob.scale.set(d.wid * 1.5, 1, d.len * 1.1);
  group.add(chassis, blob);
  const add = (g: THREE.BufferGeometry, q: THREE.Material, to: THREE.Object3D = chassis): THREE.Mesh => { const o = new THREE.Mesh(g, q); o.castShadow = !q.transparent; to.add(o); return o; };
  add(s.body, m.paint);
  if (s.glass) add(s.glass, m.glass);
  const wheels = s.gear ? add(s.gear, m.paint) : null, spin: { o: THREE.Object3D; axis: 'x' | 'y'; k: number }[] = [], discs: THREE.Mesh[] = [];
  if (s.rotor) for (const [x, y, z, r, dir] of (id === 'drone' ? [[0.8, 0.67, 0.8, 0.52, 1], [-0.8, 0.67, 0.8, 0.52, -1], [0.8, 0.67, -0.8, 0.52, -1], [-0.8, 0.67, -0.8, 0.52, 1]] : [[0, 3.3, -0.35, 5.4, 1]])) {
    const o = add(s.rotor, m.paint); o.position.set(x, y, z); spin.push({ o, axis: 'y', k: 38 * dir });
    const disc = add(DISC, m.disc.clone()); disc.scale.set(r, 1, r); disc.position.set(x, y + 0.02, z); disc.renderOrder = 5; disc.visible = false; discs.push(disc);
  }
  if (s.tail) { const o = add(s.tail, m.paint); o.position.set(0.24, 2.35, -6.62); spin.push({ o, axis: 'x', k: 60 }); }
  const flames: THREE.Mesh[] = [];
  if (id === 'mig') for (const x of [0.62, -0.62]) { const f = add(FLAME, m.flame.clone()); f.position.set(x, 1.95, -7.25); f.visible = false; flames.push(f); }
  // the house's mark
  if (id === 'heli' || id === 'jet' || id === 'liner' || id === 'mig') {
    const q = new THREE.MeshBasicMaterial({ map: markTexture(brand, false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const [x, y, z, w] = id === 'heli' ? [1.02, 1.0, -0.35, 1.7] : id === 'jet' ? [1.075, 2.5, -2.4, 2.2] : id === 'mig' ? [0, 0, 0, 0] : [2.0, 4.35, 3.4, 9.5];
    if (w) for (const k of [1, -1]) { const o = add(FACE, q); o.scale.set(w, w / RATIO[brand], 1); o.rotation.y = k * H; o.rotation.order = 'YXZ'; o.rotation.x = id === 'heli' ? 0.42 : id === 'jet' ? -0.55 : -0.24; o.position.set(k * x, y, z); }
  }
  const lamp = (x: number, y: number, z: number, q: THREE.Material): THREE.Mesh => { const o = add(LAMP, q); o.position.set(x, y, z); o.visible = false; o.castShadow = false; return o; };
  const [lx, ly, lz] = id === 'heli' || id === 'copheli' ? [1.15, 2.05, -5.3] : id === 'jet' ? [7.05, 1.6, -2.2] : id === 'mig' ? [5.35, 1.9, -3.4] : id === 'liner' ? [16.8, 4.05, -6] : [0.8, 0.5, 0.8];
  const indL = lamp(lx, ly, lz, m.navR), indR = lamp(-lx, ly, lz, m.navG), brake = lamp(0, id === 'liner' ? 5.9 : id === 'drone' ? 0.7 : ly + 0.35, id === 'liner' ? 0 : -1.2, m.white);
  let load: THREE.Object3D | undefined;
  if (id === 'drone') { load = add(BOX, new THREE.MeshStandardMaterial({ color: 0xb98a54, roughness: 0.9 })); load.scale.set(0.42, 0.32, 0.42); load.position.y = 0.24; load.visible = false; }
  let turn = 0;
  return {
    group, chassis, blob, wheels: [], indL, indR, brake, dims: d, wheelbase: d.len * 0.4, load,
    run(dt, k, burn = 0) {
      turn += dt * k;
      for (const q of spin) q.o.rotation[q.axis] += dt * q.k * k * (k > 0.6 ? 0.55 : 1);
      for (const q of discs) { q.visible = k > 0.25; (q.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (k - 0.25) * 1.5); }
      for (const f of flames) { f.visible = burn > 0.05; f.scale.set(0.8 + 0.2 * burn, 0.8 + 0.2 * burn, burn * (2.6 + Math.random() * 0.9)); (f.material as THREE.MeshBasicMaterial).color.setHex(burn > 0.8 ? 0x8fb4ff : 0xff8a30); }
      const on = k > 0.05, t = (performance.now() / 1000) % 1.4;
      indL.visible = indR.visible = on; brake.visible = on && t < 0.09;
    },
    gear(k) { if (wheels) { wheels.visible = k > 0.02; wheels.position.y = (1 - k) * 0.9; wheels.scale.y = Math.max(0.05, k); } },
    pose: () => undefined,
    free: () => { for (const q of [...discs, ...flames]) (q.material as THREE.Material).dispose(); if (load) ((load as THREE.Mesh).material as THREE.Material).dispose(); },
  };
}
const DISC = new THREE.CircleGeometry(1, 40).rotateX(-H), FLAME = new THREE.ConeGeometry(0.42, 1, 12, 1, true).rotateX(-H).translate(0, 0, -0.5), FACE = new THREE.PlaneGeometry(1, 1), LAMP = new THREE.SphereGeometry(0.09, 8, 6);
