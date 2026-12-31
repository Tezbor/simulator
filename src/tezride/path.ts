// The road as numbers: a centre line sampled every few metres, with its heading, slope and the
// land beside it. No drawing here, so it can be checked without a browser.
import { LIMIT, ROAD, type FieldLook, type Region, type RouteDef, type SectionDef } from './config';

export interface PathSection {
  index: number;
  region: Region;
  s0: number;
  s1: number;
  limit: number;
  name?: string;
  look?: FieldLook;
}

export interface Path {
  n: number;
  step: number;
  length: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  /** heading of travel: 0 faces +z, a larger heading turns left */
  h: Float32Array;
  /** curvature, 1/m, positive to the left */
  k: Float32Array;
  /** slope, metres up per metre forward */
  g: Float32Array;
  /** height of the land 45 m to the left and right, relative to the road */
  tl: Float32Array;
  tr: Float32Array;
  /** 0 on the plain, 1 in the mountains */
  mt: Float32Array;
  /** 1 inside the tunnel */
  tun: Float32Array;
  /** paved half-width on the right: wider at lay-bys */
  er: Float32Array;
  sec: Uint8Array;
  sections: PathSection[];
}

const EASE = 0.3; // share of an arc spent turning in and out

function smooth(u: number): number {
  const c = u < 0 ? 0 : u > 1 ? 1 : u;
  return c * c * (3 - 2 * c);
}

interface Run {
  s0: number;
  len: number;
  /** peak curvature */
  k: number;
}

function runsOf(sections: SectionDef[]): { runs: Run[]; secLen: number[]; total: number } {
  const runs: Run[] = [];
  const secLen: number[] = [];
  let s = 0;
  for (const sec of sections) {
    const from = s;
    for (const p of sec.pieces) {
      if (p.a !== undefined && p.r) {
        const th = (p.a * Math.PI) / 180;
        const len = (Math.abs(th) * p.r) / (1 - EASE);
        runs.push({ s0: s, len, k: Math.sign(th) / p.r });
        s += len;
      } else {
        const len = p.s ?? 0;
        runs.push({ s0: s, len, k: 0 });
        s += len;
      }
    }
    secLen.push(s - from);
  }
  return { runs, secLen, total: s };
}

function blur(a: Float32Array, r: number, passes = 2): void {
  const n = a.length;
  const tmp = new Float32Array(n);
  for (let p = 0; p < passes; p++) {
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += a[Math.min(n - 1, Math.max(0, i))];
    for (let i = 0; i < n; i++) {
      tmp[i] = sum / (2 * r + 1);
      sum += a[Math.min(n - 1, i + r + 1)] - a[Math.max(0, i - r)];
    }
    a.set(tmp);
  }
}

export function buildPath(route: RouteDef): Path {
  const defs = route.plan;
  const { runs, secLen, total } = runsOf(defs);
  const step = ROAD.step;
  const n = Math.floor(total / step) + 1;
  const p: Path = {
    n, step, length: (n - 1) * step,
    x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n),
    h: new Float32Array(n), k: new Float32Array(n), g: new Float32Array(n),
    tl: new Float32Array(n), tr: new Float32Array(n), mt: new Float32Array(n), tun: new Float32Array(n),
    er: new Float32Array(n), sec: new Uint8Array(n), sections: [],
  };

  // sections along s
  let s0 = 0;
  const y0: number[] = [];
  let yy = 0;
  for (let i = 0; i < defs.length; i++) {
    const d = defs[i];
    p.sections.push({ index: i, region: d.region, s0, s1: s0 + secLen[i], limit: LIMIT[d.region], name: d.name, look: d.look });
    y0.push(yy);
    yy += d.rise ?? 0;
    s0 += secLen[i];
  }
  p.sections[p.sections.length - 1].s1 = p.length;

  // integrate the centre line in half-metre steps
  const SUB = 6;
  const ds = step / SUB;
  let x = 0, z = 0, h = 0;
  let ri = 0;
  let si = 0;
  const curv = (s: number): number => {
    while (ri < runs.length - 1 && s >= runs[ri].s0 + runs[ri].len) ri++;
    const r = runs[ri];
    if (r.k === 0 || r.len <= 0) return 0;
    const u = s - r.s0;
    const ramp = r.len * EASE;
    return r.k * smooth(Math.min(u / ramp, (r.len - u) / ramp, 1));
  };
  for (let i = 0; i < n; i++) {
    const s = i * step;
    while (si < p.sections.length - 1 && s >= p.sections[si].s1) si++;
    const sec = p.sections[si];
    const d = defs[si];
    const u = (s - sec.s0) / Math.max(1, sec.s1 - sec.s0);
    const rise = d.rise ?? 0;
    p.x[i] = x;
    p.z[i] = z;
    p.h[i] = h;
    p.k[i] = curv(s);
    p.y[i] = y0[si] + rise * smooth(u);
    p.g[i] = (rise * 6 * Math.max(0, Math.min(1, u)) * (1 - Math.max(0, Math.min(1, u)))) / Math.max(1, sec.s1 - sec.s0);
    p.sec[i] = si;
    const mountain = d.region === 'pass' || d.region === 'tunnel';
    p.mt[i] = mountain ? 1 : 0;
    p.tun[i] = d.region === 'tunnel' ? 1 : 0;
    p.tl[i] = d.terr ? d.terr[0] : d.region === 'tunnel' ? 30 : 0;
    p.tr[i] = d.terr ? d.terr[1] : d.region === 'tunnel' ? 30 : 0;
    p.er[i] = ROAD.lane + ROAD.shoulder;
    for (let k = 0; k < SUB; k++) {
      const sm = s + (k + 0.5) * ds;
      h += curv(sm) * ds;
      x += Math.sin(h) * ds;
      z += Math.cos(h) * ds;
    }
  }
  blur(p.tl, 12);
  blur(p.tr, 12);
  blur(p.mt, 10);
  return route.reverse ? reversed(p) : p;
}

function reversed(a: Path): Path {
  const n = a.n;
  const rev = (src: Float32Array, sign = 1, add = 0): Float32Array => {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = src[n - 1 - i] * sign + add;
    return out;
  };
  const sec = new Uint8Array(n);
  const count = a.sections.length;
  for (let i = 0; i < n; i++) sec[i] = count - 1 - a.sec[n - 1 - i];
  const sections = a.sections
    .map((s, i) => ({ ...s, index: count - 1 - i, s0: a.length - s.s1, s1: a.length - s.s0 }))
    .reverse();
  sections[0].s0 = 0;
  return {
    n, step: a.step, length: a.length,
    x: rev(a.x), y: rev(a.y), z: rev(a.z),
    h: rev(a.h, 1, Math.PI), k: rev(a.k, -1), g: rev(a.g, -1),
    tl: rev(a.tr), tr: rev(a.tl), mt: rev(a.mt), tun: rev(a.tun), er: rev(a.er),
    sec, sections,
  };
}

// ---- Reading the road -------------------------------------------------------------------------------

export interface Pose {
  x: number;
  y: number;
  z: number;
  h: number;
  g: number;
}

/** The point `d` metres to the left of the centre line at distance `s`. */
export function poseAt(p: Path, s: number, d: number, out: Pose): Pose {
  const f = Math.max(0, Math.min(p.n - 1.001, s / p.step));
  const i = Math.floor(f);
  const t = f - i;
  const h = p.h[i] + (p.h[i + 1] - p.h[i]) * t;
  out.h = h;
  out.x = p.x[i] + (p.x[i + 1] - p.x[i]) * t + Math.cos(h) * d;
  out.z = p.z[i] + (p.z[i + 1] - p.z[i]) * t - Math.sin(h) * d;
  out.y = p.y[i] + (p.y[i + 1] - p.y[i]) * t;
  out.g = p.g[i] + (p.g[i + 1] - p.g[i]) * t;
  return out;
}

export interface Spot {
  /** distance along the road */
  s: number;
  /** metres to the left of the centre line (negative: right) */
  d: number;
  i: number;
}

/** Where a point is on the road, searching near the last known sample. */
export function locate(p: Path, x: number, z: number, hint: number, out: Spot, reach = 10): Spot {
  let best = hint;
  let bd = Infinity;
  const lo = Math.max(0, hint - reach);
  const hi = Math.min(p.n - 1, hint + reach);
  for (let i = lo; i <= hi; i++) {
    const dx = x - p.x[i];
    const dz = z - p.z[i];
    const dd = dx * dx + dz * dz;
    if (dd < bd) { bd = dd; best = i; }
  }
  let i = best;
  let dx = x - p.x[i];
  let dz = z - p.z[i];
  let along = dx * Math.sin(p.h[i]) + dz * Math.cos(p.h[i]);
  if (along < 0 && i > 0) {
    i--;
    dx = x - p.x[i];
    dz = z - p.z[i];
    along = dx * Math.sin(p.h[i]) + dz * Math.cos(p.h[i]);
  }
  const t = Math.max(0, Math.min(1, along / p.step));
  const j = Math.min(p.n - 1, i + 1);
  const h = p.h[i] + (p.h[j] - p.h[i]) * t;
  const px = p.x[i] + (p.x[j] - p.x[i]) * t;
  const pz = p.z[i] + (p.z[j] - p.z[i]) * t;
  out.i = i;
  out.s = (i + t) * p.step;
  out.d = (x - px) * Math.cos(h) - (z - pz) * Math.sin(h);
  return out;
}

export function sectionAt(p: Path, s: number): PathSection {
  const i = Math.max(0, Math.min(p.n - 1, Math.round(s / p.step)));
  return p.sections[p.sec[i]];
}

export function sample(a: Float32Array, p: Path, s: number): number {
  const f = Math.max(0, Math.min(p.n - 1.001, s / p.step));
  const i = Math.floor(f);
  return a[i] + (a[i + 1] - a[i]) * (f - i);
}

// ---- What stands along the road ---------------------------------------------------------------------

export type FeatureKind = 'pitak' | 'pickup' | 'drop' | 'choyxona' | 'stall' | 'metan' | 'ypx' | 'camera' | 'sheep' | 'tractor';

export interface Feature {
  kind: FeatureKind;
  s: number;
  /** which pickup or drop-off point */
  idx?: number;
}

export interface RoadPlan {
  path: Path;
  features: Feature[];
  startS: number;
  /** where the city ends and the open road begins, and where the last city starts */
  leaveS: number;
  enterS: number;
  /** the stop a passenger may ask for: a choyxona on the long road, a melon stall in the valley */
  stop: Feature | null;
  metan: Feature | null;
  /** the lorries' road: the station sells diesel */
  diesel?: boolean;
}

export function layby(p: Path, s0: number, s1: number): void {
  const taper = 14;
  for (let i = 0; i < p.n; i++) {
    const s = i * p.step;
    if (s < s0 - taper || s > s1 + taper) continue;
    const k = smooth(Math.min((s - (s0 - taper)) / taper, (s1 + taper - s) / taper, 1));
    p.er[i] = Math.max(p.er[i], ROAD.lane + ROAD.shoulder + ROAD.layby * k);
  }
}

export function planRoad(route: RouteDef): RoadPlan {
  const path = buildPath(route);
  const secs = path.sections;
  const f: Feature[] = [];
  const first = secs[0];
  const last = secs[secs.length - 1];

  // leaving: the taxi stand with the shared point right after it, then a second point at a house
  f.push({ kind: 'pitak', s: first.s0 + 176 });
  f.push({ kind: 'pickup', s: first.s0 + 232, idx: 0 });
  layby(path, first.s0 + 128, first.s0 + 252);
  f.push({ kind: 'pickup', s: first.s0 + 352, idx: 1 });
  layby(path, first.s0 + 332, first.s0 + 372);

  // arriving
  f.push({ kind: 'drop', s: last.s1 - 190, idx: 0 });
  layby(path, last.s1 - 212, last.s1 - 168);
  f.push({ kind: 'drop', s: last.s1 - 84, idx: 1 });
  layby(path, last.s1 - 106, last.s1 - 62);

  let stop: Feature | null = null;
  let metan: Feature | null = null;
  const firstPass = secs.findIndex((s) => s.region === 'pass');
  let lastPass = -1;
  secs.forEach((s, i) => { if (s.region === 'pass') lastPass = i; });
  const open = secs.filter((s) => s.region === 'steppe' || s.region === 'valley');

  for (const s of secs) {
    if (s.region === 'village') f.push({ kind: 'camera', s: s.s0 + (s.s1 - s.s0) * 0.52 });
  }
  if (firstPass > 0) {
    // the long road: tea before the climb, the police post at its foot, gas after the descent
    const before = secs[firstPass - 1];
    stop = { kind: 'choyxona', s: before.s0 + (before.s1 - before.s0) * 0.56 };
    f.push({ kind: 'ypx', s: secs[firstPass].s0 + 64 });
    layby(path, secs[firstPass].s0 + 40, secs[firstPass].s0 + 88);
    const after = secs[lastPass + 1];
    if (after) {
      metan = { kind: 'metan', s: after.s0 + (after.s1 - after.s0) * 0.42 };
      f.push(metan);
      layby(path, metan.s - 30, metan.s + 30);
    }
    const tail = open[open.length - 1];
    f.push({ kind: 'sheep', s: tail.s0 + (tail.s1 - tail.s0) * 0.33 });
    f.push({ kind: 'tractor', s: tail.s0 + (tail.s1 - tail.s0) * 0.62 });
  } else {
    const mid = open[Math.min(1, open.length - 1)];
    stop = { kind: 'stall', s: mid.s0 + (mid.s1 - mid.s0) * 0.6 };
    f.push({ kind: 'sheep', s: mid.s0 + (mid.s1 - mid.s0) * 0.2 });
    const tail = open[open.length - 1];
    if (tail !== mid) f.push({ kind: 'tractor', s: tail.s0 + (tail.s1 - tail.s0) * 0.3 });
    else f.push({ kind: 'tractor', s: open[0].s0 + (open[0].s1 - open[0].s0) * 0.5 });
  }
  if (stop) {
    f.push(stop);
    layby(path, stop.s - 30, stop.s + 30);
  }
  // a second, purely decorative melon stall in a valley village
  const village = secs.filter((s) => s.region === 'village').pop();
  if (village && stop?.kind !== 'stall') f.push({ kind: 'stall', s: village.s0 + (village.s1 - village.s0) * 0.25 });

  f.sort((a, b) => a.s - b.s);
  return { path, features: f, startS: first.s0 + 30, leaveS: first.s1, enterS: last.s0, stop, metan };
}

/** The closest the road comes to itself: used by the self-check, the pass must never fold over. */
export function selfClearance(p: Path, apart = 180): number {
  let best = Infinity;
  const skip = Math.round(apart / p.step);
  for (let i = 0; i < p.n; i += 4) {
    for (let j = i + skip; j < p.n; j += 4) {
      const d = Math.hypot(p.x[i] - p.x[j], p.z[i] - p.z[j]);
      if (d < best) best = d;
    }
  }
  return best;
}
