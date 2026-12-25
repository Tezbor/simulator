// The mountains around the pass. One piece of land instead of single peaks: it climbs from the strip of
// ground that the road brings with it to long ridges with gullies and snow, and falls away again behind them.
// It always stays under that strip and under every leg of the road, so no rock comes through the asphalt.

import * as THREE from 'three';
import { KIND } from '../engine/surface';
import type { Path } from './path';

const REACH = 660; // metres from the road to the far foot of the mountains
const BLOCK = 26; // cells per side of one drawn piece

export interface RangePiece {
  geometry: THREE.BufferGeometry;
  /** the stretch of road that this piece stands beside */
  s0: number;
  s1: number;
}

const step01 = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const dot = (x: number, z: number): number => {
  const t = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return t - Math.floor(t);
};
/** smooth noise on a plane, 0…1 */
function soft(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const a = dot(i, j), b = dot(i + 1, j), c = dot(i, j + 1), d = dot(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** sharp crests with side ridges running off them, 0…1; `x` and `z` in metres */
function crests(x: number, z: number): number {
  let sum = 0, amp = 0.54, w = 1, u = x / 390, v = z / 390;
  for (let o = 0; o < 5; o++) {
    let r = 1 - Math.abs(soft(u + 7.3 * o, v - 3.9 * o) * 2 - 1);
    r *= r;
    sum += r * amp * w;
    w = Math.min(1, 0.25 + r * 1.1);
    amp *= 0.47;
    // every finer layer is turned a little, or the ridges would all follow the grid
    const a = u * 1.66 - v * 1.24;
    v = u * 1.24 + v * 1.66;
    u = a;
  }
  return Math.min(1, sum);
}

/**
 * @param groundY height of the road's own land above the road, `d` metres to the left (negative: right)
 * @param reachOfStrip where that land is at its full height, metres from the centre line; beyond, only its edge hangs down
 */
export function buildRange(p: Path, groundY: (s: number, d: number) => number, reachOfStrip: number, cell: number): RangePiece[] {
  // the road, one point every dozen metres
  const every = Math.max(1, Math.round(12 / p.step));
  const q: { x: number; y: number; z: number; sin: number; cos: number; s: number; mt: number; l: number; r: number; low: number }[] = [];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < p.n; i += every) {
    const s = i * p.step, mt = p.mt[i];
    q.push({ x: p.x[i], y: p.y[i], z: p.z[i], sin: Math.sin(p.h[i]), cos: Math.cos(p.h[i]), s, mt, l: groundY(s, reachOfStrip), r: groundY(s, -reachOfStrip), low: Math.min(0, p.tl[i], p.tr[i]) * mt });
    if (mt < 0.3) continue;
    x0 = Math.min(x0, p.x[i]); x1 = Math.max(x1, p.x[i]); z0 = Math.min(z0, p.z[i]); z1 = Math.max(z1, p.z[i]);
  }
  if (x0 > x1) return [];
  x0 -= REACH; z0 -= REACH;
  const W = Math.ceil((x1 + REACH - x0) / cell) + 1, H = Math.ceil((z1 + REACH - z0) / cell) + 1, N = W * H;
  const at = new Float32Array(N * 3), col = new Float32Array(N * 3), near = new Float32Array(N), sAt = new Float32Array(N), base = new Float32Array(N);

  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    // corners sit a little off the grid, so no straight rows show on the slopes
    const x = x0 + (i + (dot(i, j) - 0.5) * 0.5) * cell, z = z0 + (j + (dot(j + 91, i) - 0.5) * 0.5) * cell;
    let best = Infinity, bestM = Infinity, bestS = 0, sw = 0, sj = 0, sm = 0, sv = 0, cap = Infinity;
    for (const o of q) {
      const dx = x - o.x, dz = z - o.z, d2 = dx * dx + dz * dz;
      if (d2 > 1.2e6) continue;
      if (d2 < best) { best = d2; bestS = o.s; }
      if (o.mt > 0.3 && d2 < bestM) bestM = d2;
      const side = dx * o.cos - dz * o.sin, w = 1 / ((d2 + 500) * (d2 + 500)), g = side >= 0 ? o.l : o.r;
      sw += w; sj += w * (o.y + g); sm += w * o.mt; sv += w * Math.max(0, -g);
      if (d2 < 6400) {
        const d = Math.sqrt(d2), h = d < 18 ? o.low * 0.75 - 12 : groundY(o.s, side >= 0 ? Math.min(d, reachOfStrip) : -Math.min(d, reachOfStrip)) - 3;
        cap = Math.min(cap, o.y + h + Math.max(0, d - reachOfStrip + 2) * 1.3);
      }
    }
    const d = Math.sqrt(best), dm = Math.sqrt(bestM), foot = sw ? sj / sw : 0, wild = sw ? step01(0.12, 0.75, sm / sw) : 0, valley = sw ? Math.min(1, sv / sw / 28) : 0;
    const up = step01(48 + valley * 46, 330 + valley * 70, d) * wild, c = crests(x, z), tall = 0.62 + soft(x / 820 + 5, z / 820) * 0.76;
    const rise = up * (26 + 262 * Math.pow(c, 1.12) * tall) + (soft(x / 34, z / 34) - 0.5) * 9 * step01(55, 130, d) * wild;
    const back = step01(430, REACH - 20, dm);
    const y = Math.min(foot - 1.5 + rise * (1 - back) - back * 110, cap);
    at[k * 3] = x; at[k * 3 + 1] = y; at[k * 3 + 2] = z;
    near[k] = d; sAt[k] = bestS; base[k] = foot;
    if (dm > REACH) near[k] = 1e4;
  }

  // nothing may stand on the asphalt: lower the corners around any spot that still does
  for (let i = 0; i < p.n; i++) {
    if (p.mt[i] < 0.02) continue;
    const sin = Math.sin(p.h[i]), cos = Math.cos(p.h[i]);
    for (const d of [-9, -5, 0, 5, 9]) {
      const a = Math.floor((p.x[i] + cos * d - x0) / cell), b = Math.floor((p.z[i] - sin * d - z0) / cell);
      for (let e = -1; e < 3; e++) for (let f = -1; f < 3; f++) {
        const u = a + e, v = b + f;
        if (u < 0 || v < 0 || u >= W || v >= H) continue;
        const k = v * W + u, far = Math.hypot(at[k * 3] - p.x[i], at[k * 3 + 2] - p.z[i]);
        if (far < cell * 1.5) at[k * 3 + 1] = Math.min(at[k * 3 + 1], p.y[i] - 3);
      }
    }
  }

  const blocks = new Map<number, { idx: number[]; s0: number; s1: number }>();
  const all: number[] = [];
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    const lo = Math.min(near[a], near[b], near[c], near[d]), hi = Math.max(near[a], near[b], near[c], near[d]);
    if (hi < 28 || lo >= 1e4) continue;
    // split each cell along the flatter diagonal: crests stay sharp
    const cross = Math.abs(at[a * 3 + 1] - at[d * 3 + 1]) < Math.abs(at[b * 3 + 1] - at[c * 3 + 1]);
    const tri = cross ? [a, c, d, a, d, b] : [a, c, b, b, c, d];
    const key = Math.floor(j / BLOCK) * 1000 + Math.floor(i / BLOCK);
    let bl = blocks.get(key);
    if (!bl) blocks.set(key, (bl = { idx: [], s0: Infinity, s1: -Infinity }));
    bl.idx.push(...tri);
    all.push(...tri);
    bl.s0 = Math.min(bl.s0, sAt[a], sAt[d]); bl.s1 = Math.max(bl.s1, sAt[a], sAt[d]);
  }

  const pos = new THREE.BufferAttribute(at, 3), whole = new THREE.BufferGeometry();
  whole.setAttribute('position', pos);
  whole.setIndex(all);
  whole.computeVertexNormals();
  const nor = whole.getAttribute('normal') as THREE.BufferAttribute;
  for (let k = 0; k < N; k++) {
    // snow lies high up and not on the steepest faces; below it bare stone, lighter and darker in turns
    const x = at[k * 3], y = at[k * 3 + 1], z = at[k * 3 + 2], high = y - base[k] + (soft(x / 46, z / 46) - 0.5) * 62 + (nor.getY(k) - 0.7) * 46;
    const snow = step01(104, 156, high), st = 0.25 + soft(x / 120 + 9, z / 120) * 0.1;
    col[k * 3] = st * 1.05 + (0.92 - st * 1.05) * snow;
    col[k * 3 + 1] = st + (0.95 - st) * snow;
    col[k * 3 + 2] = st * 0.92 + (0.99 - st * 0.92) * snow;
  }
  const colour = new THREE.BufferAttribute(col, 3), kind = new THREE.BufferAttribute(new Float32Array(N).fill(KIND.rock), 1);
  const out: RangePiece[] = [], v = new THREE.Vector3();
  for (const bl of blocks.values()) {
    const geometry = new THREE.BufferGeometry(), box = new THREE.Box3();
    geometry.setAttribute('position', pos);
    geometry.setAttribute('normal', nor);
    geometry.setAttribute('color', colour);
    geometry.setAttribute('kind', kind);
    geometry.setIndex(bl.idx);
    for (const k of bl.idx) box.expandByPoint(v.fromBufferAttribute(pos, k));
    geometry.boundingBox = box;
    geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    out.push({ geometry, s0: bl.s0, s1: bl.s1 });
  }
  return out;
}
