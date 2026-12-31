// Wheels for the detailed cars: a tyre with a bulging side wall, an alloy or steel rim and a brake
// disc, drawn four at a time. Axis along x, the outside looks towards +x, radius 1 (scaled per car).
import * as THREE from 'three';
import { coarse } from './coarse';
import type { Axles, Rim } from './bodies';

const TAU = Math.PI * 2;

class Shape {
  p: number[] = []; n: number[] = []; c: number[] = []; m: number[] = []; i: number[] = [];

  private v(x: number, y: number, z: number, nx: number, ny: number, nz: number, col: number, metal: number, rough: number): number {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(col, col, col); this.m.push(metal, rough);
    return this.p.length / 3 - 1;
  }

  /** Turn a profile [x, r] round the axis. Neighbouring pieces share a smooth normal unless `hard`. */
  turn(prof: [number, number][], seg: number, col: number, metal: number, rough: number, hard = false): void {
    const N = prof.length, dn: [number, number][] = [];
    for (let k = 0; k < N - 1; k++) {
      const dx = prof[k + 1][0] - prof[k][0], dr = prof[k + 1][1] - prof[k][1], l = Math.hypot(dx, dr) || 1;
      dn.push([-dr / l, dx / l]);
    }
    const row = (k: number, a: [number, number]): number => {
      const first = this.p.length / 3;
      for (let j = 0; j <= seg; j++) {
        const t = (j / seg) * TAU, cs = Math.cos(t), sn = Math.sin(t);
        this.v(prof[k][0], prof[k][1] * cs, prof[k][1] * sn, a[0], a[1] * cs, a[1] * sn, col, metal, rough);
      }
      return first;
    };
    const join = (a: number, b: number): void => { for (let j = 0; j < seg; j++) this.i.push(a + j, a + j + 1, b + j, b + j, a + j + 1, b + j + 1); };
    if (hard) { for (let k = 0; k < N - 1; k++) join(row(k, dn[k]), row(k + 1, dn[k])); return; }
    let prev = -1;
    for (let k = 0; k < N; k++) {
      const a = dn[Math.max(0, k - 1)], b = dn[Math.min(N - 2, k)], l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
      const cur = row(k, [(a[0] + b[0]) / l, (a[1] + b[1]) / l]);
      if (prev >= 0) join(prev, cur);
      prev = cur;
    }
  }

  quad(a: number[], b: number[], c: number[], d: number[], col: number, metal: number, rough: number): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = [a, b, c, d].map((q) => this.v(q[0], q[1], q[2], nx, ny, nz, col, metal, rough));
    this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
  }

  /** A bar on the face of the wheel from radius r0 to r1 at angle t: x is how far out its face lies. */
  bar(t0: number, t1: number, r0: number, r1: number, w0: number, w1: number, x0: number, x1: number, deep: number, col: number, metal: number, rough: number): void {
    const at = (t: number, r: number, side: number, x: number): number[] => [x, r * Math.cos(t) - side * Math.sin(t), r * Math.sin(t) + side * Math.cos(t)];
    const a = at(t0, r0, -w0, x0), b = at(t0, r0, w0, x0), c = at(t1, r1, w1, x1), d = at(t1, r1, -w1, x1);
    const back = (q: number[]): number[] => [q[0] - deep, q[1], q[2]];
    this.quad(a, d, c, b, col, metal, rough);
    this.quad(b, c, back(c), back(b), col * 0.8, metal, rough);
    this.quad(d, a, back(a), back(d), col * 0.8, metal, rough);
  }
}

const cache = new Map<string, THREE.BufferGeometry>();

function wheelGeometry(rim: Rim, w: number, R: number, fine: boolean): THREE.BufferGeometry {
  const key = [rim.n, rim.twin, rim.steel, rim.dark, w.toFixed(3), R.toFixed(2), fine].join('|');
  const hit = cache.get(key);
  if (hit) return hit;
  const s = new Shape(), h = w / 2, seg = fine ? 40 : 18;
  const rb = rim.steel ? 0.63 : R > 0.36 ? 0.72 : R > 0.32 ? 0.69 : 0.65; // where the tyre meets the rim
  const mid = (rb + 1) / 2;
  const tyre: [number, number][] = [[-h * 0.86, rb], [-h * 1.02, mid], [-h * 0.97, 0.93], [-h * 0.8, 0.988], [-h * 0.74, 1]];
  if (fine) for (const g of [-0.42, 0, 0.42]) tyre.push([h * (g - 0.07), 1], [h * (g - 0.05), 0.978], [h * (g + 0.05), 0.978], [h * (g + 0.07), 1]);
  tyre.push([h * 0.74, 1], [h * 0.8, 0.988], [h * 0.97, 0.93], [h * 1.02, mid], [h * 0.86, rb]);
  s.turn(tyre, seg, 0.022, 0, 0.86);
  const face = rim.dark ? 0.045 : 0.62, mt = rim.dark ? 0.7 : 0.95, ro = rim.dark ? 0.32 : 0.27;
  if (rim.steel) {
    // a pressed steel wheel with a grey plastic cover
    s.turn([[h * 0.86, rb], [h * 0.8, rb * 0.97], [h * 0.82, rb * 0.86], [h * 0.7, rb * 0.5], [h * 0.8, rb * 0.24], [h * 0.82, 0.001]], seg, 0.42, 0.35, 0.42);
    for (let k = 0; k < rim.n; k++) { const t = (k / rim.n) * TAU; s.bar(t, t, rb * 0.6, rb * 0.82, 0.035, 0.055, h * 0.755, h * 0.835, 0.002, 0.012, 0, 0.8); }
  } else {
    s.turn([[h * 0.88, rb], [h * 0.93, rb * 0.985], [h * 0.9, rb * 0.955], [h * 0.72, rb * 0.93]], seg, rim.dark ? 0.5 : face, mt, 0.2);
    s.turn([[h * 0.72, rb * 0.93], [-h * 0.7, rb * 0.9]], seg, 0.1, 0.8, 0.5);
    const hub = 0.15;
    for (let k = 0; k < rim.n; k++) {
      const t = (k / rim.n) * TAU;
      if (rim.twin) {
        const off = (TAU / rim.n) * 0.2;
        for (const q of [-1, 1]) s.bar(t + q * off * 0.62, t + q * off, hub * 0.8, rb * 0.95, 0.05, 0.036, h * 0.72, h * 0.86, h * 0.34, face, mt, ro);
      } else {
        const wide = Math.min(0.075, 0.42 / rim.n);
        s.bar(t, t, hub * 0.8, rb * 0.95, wide * 1.15, wide * 0.8, h * 0.72, h * 0.86, h * 0.34, face, mt, ro);
      }
    }
    s.turn([[h * 0.72, hub * 1.35], [h * 0.8, hub], [h * 0.82, hub * 0.6], [h * 0.84, 0.001]], fine ? 24 : 10, face, mt, ro);
    if (fine) for (let k = 0; k < 5; k++) { const t = ((k + 0.5) / 5) * TAU; s.bar(t, t, hub * 0.72, hub * 0.98, 0.016, 0.016, h * 0.83, h * 0.83, 0.02, 0.3, 0.9, 0.35); }
    // the brake disc behind the spokes
    s.turn([[h * 0.2, rb * 0.74], [h * 0.2, rb * 0.3]], seg, 0.34, 0.9, 0.34, true);
    s.turn([[h * 0.12, rb * 0.92], [h * 0.12, 0.001]], seg, 0.015, 0.2, 0.9, true);
  }
  // the back of the wheel, seen under the car
  s.turn([[-h * 0.5, 0.001], [-h * 0.5, rb]], seg, 0.02, 0.1, 0.9, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(s.c, 3));
  g.setAttribute('finish', new THREE.Float32BufferAttribute(s.m, 2));
  g.setIndex(s.i);
  g.computeBoundingSphere();
  cache.set(key, g);
  return g;
}

let mat: THREE.MeshStandardMaterial | null = null;
/** One material for every wheel: colour, metal and shine come from the vertices. */
export function finishMaterial(): THREE.MeshStandardMaterial {
  if (mat) return mat;
  mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.customProgramCacheKey = () => 'finish-1';
  mat.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec2 finish;varying vec2 vFinish;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish=finish;');
    s.fragmentShader = 'varying vec2 vFinish;\n' + s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vFinish.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vFinish.x;');
  };
  return mat;
}

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();

/** The four wheels of a car: front left, front right, rear left, rear right. */
/** The same wheel with coloured metal: whatever is bright and shines is the rim, the rest is rubber. */
function painted(ax: Axles, fine: boolean, rims: number): THREE.BufferGeometry {
  const key = 'paint|' + [ax.rim, ax.ww, ax.wr, fine, rims].join();
  let g = cache.get(key);
  if (g) return g;
  g = wheelGeometry(ax.rim, ax.ww, ax.wr, fine).clone();
  const c = g.getAttribute('color').array as Float32Array, f = g.getAttribute('finish').array as Float32Array, to = new THREE.Color(rims);
  for (let i = 0; i < c.length / 3; i++) if (f[i * 2] > 0.45 && c[i * 3] > 0.05) { const l = Math.min(1.15, 0.55 + c[i * 3] * 0.8); c[i * 3] = to.r * l; c[i * 3 + 1] = to.g * l; c[i * 3 + 2] = to.b * l; f[i * 2] = 0.55; }
  cache.set(key, g);
  return g;
}

export class WheelSet {
  mesh: THREE.InstancedMesh;
  /** how far each wheel hangs above or below its place, metres */
  drop = [0, 0, 0, 0];
  private fine: THREE.BufferGeometry;
  far(on: boolean): void { this.mesh.geometry = on ? coarse(this.fine, 0.22) : this.fine; }
  constructor(private ax: Axles, fine: boolean, rims?: number) {
    this.mesh = new THREE.InstancedMesh(rims === undefined ? wheelGeometry(ax.rim, ax.ww, ax.wr, fine) : painted(ax, fine, rims), finishMaterial(), 4);
    this.mesh.castShadow = true;
    // the whole car: its wheels are never seen where it is not
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.4, (ax.f + ax.r) / 2), (ax.f - ax.r) / 2 + 1.6);
    this.fine = this.mesh.geometry;
    this.pose(0, 0, 0);
  }

  /** `spinF` and `spinR` are how far the front and the rear wheels have turned, radians. */
  pose(steer: number, spinF: number, spinR: number): void {
    const a = this.ax;
    for (let i = 0; i < 4; i++) {
      const left = i % 2 === 0, front = i < 2, spin = front ? spinF : spinR;
      _e.set(left ? spin : -spin, (front ? steer : 0) + (left ? 0 : Math.PI), 0, 'YXZ');
      _p.set((left ? 1 : -1) * (a.x + (left ? 0 : 0)), a.wr + this.drop[i], front ? a.f : a.r);
      this.mesh.setMatrixAt(i, _m.compose(_p, _q.setFromEuler(_e), _s.set(1, a.wr, a.wr)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export function disposeWheels(): void {
  for (const g of cache.values()) g.dispose();
  cache.clear();
  mat?.dispose();
  mat = null;
}
