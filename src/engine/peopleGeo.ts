// The body of a person as one skinned mesh: rounded rings lofted into a trunk, limbs, a head,
// clothes and headwear, with weights for an eleven-bone skeleton. Low-poly on purpose (about
// 500 triangles), but smooth-shaded and with human proportions.
import * as THREE from 'three';
import { CELLS, CHOPON_COUNT, FLORAL_COUNT, IKAT_COUNT, WHITE_U, WHITE_V, type Cell } from './peopleAtlas';

export type Outfit = 'shirt' | 'tshirt' | 'suit' | 'jacket' | 'chopon' | 'dress' | 'atlas' | 'skirt' | 'school' | 'coat';
export type Hat = 'doppi' | 'cap' | 'scarf' | 'police' | 'none' | 'hijab' | 'helmet';
export type Age = 'child' | 'adult' | 'elder';
export type Build = 'slim' | 'medium' | 'heavy';
export type HairStyle = 'short' | 'bald' | 'balding' | 'long' | 'bun' | 'braids';
export type Beard = 'none' | 'moustache' | 'short' | 'full';

/** A look with every choice made: what the mesh is built from. */
export interface Spec {
  female: boolean;
  age: Age;
  build: Build;
  outfit: Outfit;
  sleeves: 'short' | 'long';
  shirt: number;
  pants: number;
  skin: number;
  hair: number;
  shoes: number;
  hat: Hat;
  hatColor: number;
  hairStyle: HairStyle;
  beard: Beard;
  beardColor: number;
  /** which print or weave; −1 for plain cloth */
  pattern: number;
  vest: number | null;
  vestStripe: number | null;
}

export const HIPS = 0, CHEST = 1, HEAD = 2, ARML = 3, FOREL = 4, ARMR = 5, FORER = 6, LEGL = 7, SHINL = 8, LEGR = 9, SHINR = 10;
export const BONE_PARENT = [-1, HIPS, CHEST, CHEST, ARML, CHEST, ARMR, HIPS, LEGL, HIPS, LEGR];

export interface RigDef {
  /** where each bone's joint is in the rest pose, in the body's own metres */
  joints: [number, number, number][];
  thigh: number;
  shin: number;
  /** top of the head in the rest pose, before the person's own height is applied */
  height: number;
}

const rad = (d: number): number => (d * Math.PI) / 180;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const sm = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const spow = (v: number, p: number): number => Math.sign(v) * Math.pow(Math.abs(v), p);

interface Pt { x: number; y: number; z: number; w: number[]; t: number }
type Ring = Pt[];

interface Paint {
  c: number;
  cell?: Cell;
  /** texture v at the lower and the upper ring, 0..1 inside the cell */
  vA?: number;
  vB?: number;
  /** the part of the cell's width used, and how many times it mirrors round the ring */
  uA?: number;
  uB?: number;
  rep?: number;
  /** extra light or dark */
  s?: number;
  grp?: number;
}

const _c = new THREE.Color();
const colCache = new Map<number, [number, number, number]>();
function rgb(hex: number): [number, number, number] {
  let v = colCache.get(hex);
  if (!v) { _c.setHex(hex); v = [_c.r, _c.g, _c.b]; colCache.set(hex, v); }
  return v;
}

class SB {
  pos: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  grp: number[] = [];
  idx: number[] = [];
  // the current part's placement: p' = t + (p − pivot) · s
  s = 1; px = 0; py = 0; pz = 0; tx = 0; ty = 0; tz = 0;
  /** the ambient gradient: clothes are a little darker towards the ground */
  grad = true;

  part(s: number, px = 0, py = 0, pz = 0, tx = 0, ty = 0, tz = 0): void {
    this.s = s; this.px = px; this.py = py; this.pz = pz; this.tx = tx; this.ty = ty; this.tz = tz;
  }

  v(p: Pt, u: number, v: number, color: number, light = 1, grp = 0): number {
    const n = this.pos.length / 3;
    this.pos.push(this.tx + (p.x - this.px) * this.s, this.ty + (p.y - this.py) * this.s, this.tz + (p.z - this.pz) * this.s);
    this.uv.push(u, v);
    const k = light * (this.grad ? 0.84 + 0.16 * sm(0, 1.4, p.y) : 1);
    const c = rgb(color);
    this.col.push(c[0] * k, c[1] * k, c[2] * k);
    const w = p.w;
    let sum = 0;
    for (let i = 1; i < w.length; i += 2) sum += w[i];
    for (let i = 0; i < 4; i++) {
      const has = i * 2 + 1 < w.length && w[i * 2 + 1] > 0;
      this.si.push(has ? w[i * 2] : 0);
      this.sw.push(has ? w[i * 2 + 1] / sum : 0);
    }
    this.grp.push(grp);
    return n;
  }

  tri(a: number, b: number, c: number): void { this.idx.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number): void { this.idx.push(a, b, c, a, c, d); }

  get tris(): number { return this.idx.length / 3; }

  build(): THREE.BufferGeometry {
    const n = this.pos.length / 3;
    const nor = new Float32Array(n * 3);
    // smooth normals: every vertex at the same place (in the same group) shares one
    const acc = new Map<string, [number, number, number]>();
    const P = this.pos;
    const keys: string[] = new Array(n);
    for (let i = 0; i < n; i++) keys[i] = this.grp[i] + '|' + Math.round(P[i * 3] * 4000) + '|' + Math.round(P[i * 3 + 1] * 4000) + '|' + Math.round(P[i * 3 + 2] * 4000);
    for (let t = 0; t < this.idx.length; t += 3) {
      const a = this.idx[t] * 3, b = this.idx[t + 1] * 3, c = this.idx[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (let q = 0; q < 3; q++) {
        const key = keys[this.idx[t + q]];
        let e = acc.get(key);
        if (!e) { e = [0, 0, 0]; acc.set(key, e); }
        e[0] += nx; e[1] += ny; e[2] += nz;
      }
    }
    for (let i = 0; i < n; i++) {
      const e = acc.get(keys[i]);
      if (!e) { nor[i * 3 + 1] = 1; continue; }
      const l = Math.hypot(e[0], e[1], e[2]) || 1;
      nor[i * 3] = e[0] / l; nor[i * 3 + 1] = e[1] / l; nor[i * 3 + 2] = e[2] / l;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
    return g;
  }
}

type WFn = (px: number, pz: number) => number[];

/** A ring of points round a centre: a (super)ellipse with its own front and back depth. */
function ring(n: number, cx: number, y: number, cz: number, rx: number, rzF: number, rzB: number, w: number[] | WFn, e = 2, angles?: number[]): Ring {
  const out: Ring = [];
  for (let k = 0; k < n; k++) {
    const a = angles ? angles[k] : (k / n) * Math.PI * 2;
    const px = spow(Math.sin(a), 2 / e), pz = spow(Math.cos(a), 2 / e);
    out.push({ x: cx + rx * px, y, z: cz + (pz >= 0 ? rzF : rzB) * pz, w: typeof w === 'function' ? w(px, pz) : w, t: a / (Math.PI * 2) });
  }
  return out;
}

function uvOf(p: Paint, t: number, top: boolean): [number, number] {
  if (!p.cell) return [WHITE_U, WHITE_V];
  // mirrored round the ring: the cell's left edge is the front, its right edge the back
  const f = t * (p.rep ?? 1);
  const m = 1 - Math.abs(1 - 2 * (f - Math.floor(f)));
  const u = lerp(p.uA ?? 0, p.uB ?? 1, m);
  const v = top ? p.vB ?? 1 : p.vA ?? 0;
  return [lerp(p.cell.u0, p.cell.u1, u), lerp(p.cell.v0, p.cell.v1, v)];
}

/** Skin between rings, lowest first. One paint per band; the last one repeats. */
function loft(m: SB, rings: Ring[], paints: Paint[], open = false): void {
  for (let i = 0; i < rings.length - 1; i++) {
    const p = paints[Math.min(i, paints.length - 1)];
    const A = rings[i], B = rings[i + 1];
    const n = A.length;
    const cnt = open ? n : n + 1;
    const ia: number[] = [], ib: number[] = [];
    for (let k = 0; k < cnt; k++) {
      const a = A[k % n], b = B[k % n];
      const ua = uvOf(p, k === n ? 1 : a.t, false), ub = uvOf(p, k === n ? 1 : b.t, true);
      ia.push(m.v(a, ua[0], ua[1], p.c, p.s ?? 1, p.grp ?? 0));
      ib.push(m.v(b, ub[0], ub[1], p.c, p.s ?? 1, p.grp ?? 0));
    }
    for (let k = 0; k < cnt - 1; k++) m.quad(ia[k], ia[k + 1], ib[k + 1], ib[k]);
  }
}

/** Close a ring with a point: above it (`up`) or below. */
function fan(m: SB, r: Ring, apex: Pt, p: Paint, up: boolean): void {
  const n = r.length;
  for (let k = 0; k < n; k++) {
    const a = r[k], b = r[(k + 1) % n];
    const ua = uvOf(p, a.t, !up), ub = uvOf(p, k === n - 1 ? 1 : b.t, !up), uc = uvOf(p, a.t, up);
    const i0 = m.v(a, ua[0], ua[1], p.c, p.s ?? 1, p.grp ?? 0);
    const i1 = m.v(b, ub[0], ub[1], p.c, p.s ?? 1, p.grp ?? 0);
    const i2 = m.v(apex, uc[0], uc[1], p.c, p.s ?? 1, p.grp ?? 0);
    if (up) m.tri(i0, i1, i2); else m.tri(i1, i0, i2);
  }
}

/** A flat piece from loose points, turned to face (nx, ny, nz). `uvs` are 0..1 inside the cell. */
function facet(m: SB, pts: Pt[], order: number[], p: Paint, nx: number, ny: number, nz: number, uvs?: [number, number][], both = false): void {
  const ids = pts.map((q, i) => {
    let u = WHITE_U, v = WHITE_V;
    if (p.cell && uvs) { u = lerp(p.cell.u0, p.cell.u1, uvs[i][0]); v = lerp(p.cell.v0, p.cell.v1, uvs[i][1]); }
    return m.v(q, u, v, p.c, p.s ?? 1, p.grp ?? 0);
  });
  const back = both ? pts.map((q) => m.v(q, WHITE_U, WHITE_V, p.c, (p.s ?? 1) * 0.7, (p.grp ?? 0) + 50)) : null;
  for (let t = 0; t < order.length; t += 3) {
    const a = pts[order[t]], b = pts[order[t + 1]], c = pts[order[t + 2]];
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
    const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    const d = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz;
    const i0 = order[t], i1 = d >= 0 ? order[t + 1] : order[t + 2], i2 = d >= 0 ? order[t + 2] : order[t + 1];
    m.tri(ids[i0], ids[i1], ids[i2]);
    if (back) m.tri(back[i0], back[i2], back[i1]);
  }
}

const pt = (x: number, y: number, z: number, w: number[]): Pt => ({ x, y, z, w, t: 0 });

function tone(hex: number, k: number): number {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * k)), g = Math.min(255, Math.round(((hex >> 8) & 255) * k)), b = Math.min(255, Math.round((hex & 255) * k));
  return (r << 16) | (g << 8) | b;
}

// ---- the person -----------------------------------------------------------------------------------

export function buildPersonGeometry(sp: Spec): { geo: THREE.BufferGeometry; rig: RigDef; tris: number } {
  const m = new SB();
  const f = sp.female;
  const child = sp.age === 'child';
  const elder = sp.age === 'elder';
  const bw = (sp.build === 'slim' ? 0.93 : sp.build === 'heavy' ? 1.14 : 1) * (child ? 1.04 : 1);
  const lw = (sp.build === 'slim' ? 0.92 : sp.build === 'heavy' ? 1.1 : 1) * (child ? 1.1 : elder ? 0.95 : 1);
  const belly = sp.build === 'heavy' ? 1.28 : elder && !f ? 1.12 : 1;
  const bodyS = child ? 0.74 : 1;
  const headS = child ? 0.95 : f ? 1.02 : 1.05;
  const sx = (f ? 0.166 : child ? 0.176 : 0.192) * (0.6 + 0.4 * bw);
  const NECK: [number, number, number] = [0, 1.47, 0.004];

  m.part(bodyS);

  // ---- the trunk ----
  // [y, half width, depth to the front, depth to the back]
  const T: number[][] = f
    ? [[0.8, 0.105, 0.08, 0.09], [0.92, 0.172, 0.1, 0.12], [1.01, 0.142, 0.094, 0.097], [1.1, 0.13, 0.09, 0.088], [1.26, 0.15, 0.122, 0.092], [1.37, 0.15, 0.1, 0.092], [1.425, 0.108, 0.07, 0.08], [1.455, 0.058, 0.052, 0.058]]
    : [[0.8, 0.105, 0.08, 0.09], [0.92, 0.165, 0.1, 0.115], [1.01, 0.155, 0.1, 0.1], [1.1, 0.15, 0.098, 0.095], [1.26, 0.172, 0.115, 0.1], [1.37, 0.172, 0.105, 0.1], [1.425, 0.125, 0.075, 0.085], [1.455, 0.064, 0.058, 0.062]];
  const tdim = (y: number): [number, number, number] => {
    let i = 0;
    while (i < T.length - 2 && y > T[i + 1][0]) i++;
    const a = T[i], b = T[i + 1];
    const k = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
    const mid = sm(0.86, 1.02, y) * (1 - sm(1.1, 1.3, y));
    const g = lerp(bw, 1, sm(1.38, 1.44, y));
    return [lerp(a[1], b[1], k) * g, lerp(a[2], b[2], k) * g * lerp(1, belly, mid), lerp(a[3], b[3], k) * g];
  };
  const wTor = (y: number): number[] => { const c = sm(1.0, 1.24, y); return [HIPS, 1 - c, CHEST, c]; };
  const tor = (y: number, infl = 0): Ring => { const d = tdim(y); return ring(8, 0, y, 0, d[0] + infl, d[1] + infl, d[2] + infl, wTor(y), 2.5); };
  /** how far forward the chest is at (x, y): for pieces laid on it */
  const frontZ = (x: number, y: number, infl = 0): number => { const d = tdim(y); const k = clamp(Math.abs(x) / (d[0] + infl), 0, 1); return (d[1] + infl) * Math.pow(1 - Math.pow(k, 2.5), 1 / 2.5); };
  const backZ = (x: number, y: number, infl = 0): number => { const d = tdim(y); const k = clamp(Math.abs(x) / (d[0] + infl), 0, 1); return -(d[2] + infl) * Math.pow(1 - Math.pow(k, 2.5), 1 / 2.5); };

  const o = sp.outfit;
  // a skirt or the lower half of a robe: the sides follow the legs
  const flare = o === 'chopon' || o === 'coat' ? 0.028 : o === 'suit' ? 0 : 0.05;
  const skr = (y: number, infl = 0): Ring => {
    const h = tdim(0.92);
    const k = clamp((0.93 - y) / 0.66, 0, 1);
    const share = 0.1 + 0.72 * Math.pow(k, 0.8);
    const shin = y < 0.47;
    const w: WFn = (px) => {
      const l = 0.5 + 0.5 * clamp(px * 1.4, -1, 1);
      return [HIPS, 1 - share, shin ? SHINL : LEGL, share * l, shin ? SHINR : LEGR, share * (1 - l)];
    };
    return ring(8, 0, y, 0, h[0] + 0.014 + flare * k + infl, h[1] + 0.016 + flare * 1.1 * k + infl, h[2] + 0.01 + flare * 0.9 * k + infl, w, 2.4);
  };

  const pat = Math.max(0, Math.floor(sp.pattern));
  const beltCol = 0x2a2018;
  const robe = o === 'chopon' ? CELLS.chopon[pat % CHOPON_COUNT] : null;
  const ik = o === 'atlas' ? CELLS.ikat[pat % IKAT_COUNT] : null;
  const fl = o === 'dress' && sp.pattern >= 0 ? CELLS.floral[pat % FLORAL_COUNT] : null;
  const WHITE = 0xffffff;
  const DARK = 0x1a1512;

  // what the sleeves are made of
  let sleeve: Paint = { c: sp.shirt };
  let sleeveFat = 0.004;
  let longSleeves = sp.sleeves === 'long';
  let lower: 'trousers' | 'long' | 'knee' | 'robe' | 'coat' = 'trousers';

  if (o === 'shirt' || o === 'school') {
    const c = sp.shirt;
    const plaid = o === 'shirt' && sp.pattern === 1 ? CELLS.plaid : null;
    loft(m, [tor(0.8), tor(0.92), tor(1.012)], [{ c: sp.pants }]);
    loft(m, [tor(0.992, 0.005), tor(1.03, 0.005)], [{ c: beltCol }]);
    const cellS = plaid ?? CELLS.shirt;
    const vv = plaid ? [0.02, 0.2, 0.52, 0.74, 0.85, 0.91] : [0, 0.2, 0.56, 0.8, 0.93, 1];
    const rr = [tor(1.012, 0.003), tor(1.1, 0.005), tor(1.26, 0.005), tor(1.37, 0.004), tor(1.425, 0.004), tor(1.455, 0.006)];
    loft(m, rr, rr.slice(1).map((_, i) => ({ c, cell: cellS, vA: vv[i], vB: vv[i + 1], rep: plaid ? 2 : 1 })));
    if (plaid) sleeve = { c, cell: plaid, uA: 0, uB: 0.6 };
  } else if (o === 'tshirt' || o === 'jacket' || o === 'suit') {
    const jacket = o !== 'tshirt';
    const c = sp.shirt;
    const fat = jacket ? 0.012 : 0.004;
    const hem = o === 'suit' ? 0.85 : jacket ? 0.89 : 0.9;
    if (o === 'suit' && f) {
      lower = 'knee';
      loft(m, [skr(0.5), skr(0.7), tor(0.92, 0.012)], [{ c: sp.pants, s: 0.94 }, { c: sp.pants }]);
      fan(m, skr(0.5), pt(0, 0.52, 0, [HIPS, 1]), { c: DARK, grp: 3 }, false);
    } else {
      loft(m, [tor(0.8), tor(sp.vest === null ? hem + 0.012 : 0.94)], [{ c: sp.pants }]);
    }
    if (sp.vest === null) {
      const cellS = o === 'suit' ? CELLS.jacket : o === 'jacket' ? CELLS.zip : undefined;
      const ys = [hem, 1.01, 1.1, 1.26, 1.37, 1.425, o === 'tshirt' ? 1.448 : 1.455];
      const infl = [fat + 0.012, fat + 0.008, fat + 0.005, fat + 0.003, fat + 0.002, fat, o === 'tshirt' ? 0.014 : 0.008];
      const vv = [0, 0.22, 0.38, 0.66, 0.85, 0.95, 1];
      const rr = ys.map((y, i) => tor(y, infl[i]));
      loft(m, rr, rr.slice(1).map((_, i) => ({ c, cell: cellS, vA: vv[i], vB: vv[i + 1] })));
    } else {
      // a sleeveless vest over the top: its own colour, a reflective band, the shirt at the neck
      const vc = sp.vest;
      const st = sp.vestStripe;
      const vy = [0.93, 1.1, 1.155, 1.2, 1.26, 1.37, 1.425, 1.455];
      const vi = [0.02, 0.017, 0.016, 0.016, 0.014, 0.012, 0.01, 0.008];
      const z = CELLS.zip;
      loft(m, vy.map((y, i) => tor(y, vi[i])), [
        { c: vc, cell: z, vA: 0, vB: 0.36 }, { c: vc, cell: z, vA: 0.36, vB: 0.46 }, st !== null ? { c: st } : { c: vc, cell: z, vA: 0.46, vB: 0.54 },
        { c: vc, cell: z, vA: 0.54, vB: 0.66 }, { c: vc, cell: z, vA: 0.66, vB: 0.86 }, { c: vc, cell: z, vA: 0.86, vB: 0.96 }, { c },
      ]);
    }
    if (jacket) sleeveFat = 0.01;
  } else if (o === 'chopon' || o === 'coat') {
    lower = o === 'chopon' ? 'robe' : 'coat';
    const hem = o === 'chopon' ? 0.42 : 0.6;
    const c = robe ? WHITE : sp.shirt;
    const cellS = robe ?? CELLS.shirt;
    const fat = o === 'chopon' ? 0.02 : 0.01;
    const rr = [skr(hem, fat * 0.4), skr(0.72, fat * 0.4), tor(0.93, fat + 0.014), tor(1.1, fat + 0.012), tor(1.26, fat * 0.7), tor(1.37, fat * 0.5), tor(1.425, fat * 0.4), tor(1.455, 0.01)];
    const vv = [0, 0.24, 0.42, 0.56, 0.72, 0.86, 0.95, 1];
    loft(m, rr, rr.slice(1).map((_, i) => ({ c, cell: cellS, vA: vv[i], vB: vv[i + 1] })));
    fan(m, rr[0], pt(0, hem + 0.03, 0, [HIPS, 1]), { c: DARK, grp: 3 }, false);
    sleeve = robe ? { c: WHITE, cell: robe, uA: 0.12, uB: 0.7 } : { c: sp.shirt };
    sleeveFat = o === 'chopon' ? 0.014 : 0.008;
    longSleeves = true;
    if (o === 'chopon') {
      // the sash: a bright kerchief tied round the waist, a corner hanging at the side
      const sc = CELLS.sash[pat % CELLS.sash.length];
      loft(m, [tor(1.0, fat + 0.02), tor(1.075, fat + 0.02)], [{ c: WHITE, cell: sc, vA: 0, vB: 1, rep: 4 }]);
      const zx = 0.09;
      const kz = frontZ(zx, 1.03, fat + 0.024);
      facet(m, [pt(zx - 0.03, 1.02, kz + 0.004, wTor(1.0)), pt(zx + 0.03, 1.02, kz + 0.002, wTor(1.0)), pt(zx + 0.008, 0.88, frontZ(zx, 0.9, fat + 0.03) + 0.006, [HIPS, 1])], [0, 1, 2], { c: WHITE, cell: sc, grp: 4 }, 0, 0, 1, [[0, 1], [1, 1], [0.5, 0]]);
    }
  } else {
    // a long dress, an ikat dress, or a blouse with a long skirt; girls wear them to the knee
    lower = child ? 'knee' : 'long';
    const hem = child ? 0.44 : 0.27;
    const loose = o === 'atlas' ? 0.024 : o === 'dress' ? 0.012 : 0.004;
    const cellS = ik ?? fl ?? undefined;
    const top = cellS ? WHITE : sp.shirt;
    const bot = cellS ? WHITE : o === 'skirt' ? sp.pants : sp.shirt;
    const upper = [tor(0.93, 0.018), tor(1.1, loose), tor(1.26, 0.004 + loose * 0.3), tor(1.37, 0.004), tor(1.425, 0.004), tor(1.452, 0.01)];
    const rr = child ? [skr(hem), skr(0.72), ...upper] : [skr(hem), skr(0.5), skr(0.72), ...upper];
    const vUp = ik ? [0.5, 0.04, 0.36, 0.6, 0.72, 0.78] : [1, 0.1, 0.9, 0.3, 0.05, 0];
    const vv = child ? [0.35, ik ? 1 : 0, ...vUp] : [0, ik ? 0.5 : 1, ik ? 1 : 0, ...vUp];
    const low = child ? 2 : 3;
    loft(m, rr, rr.slice(1).map((_, i) => ({ c: i < low ? bot : top, cell: cellS, vA: vv[i], vB: vv[i + 1], rep: 2 })));
    fan(m, rr[0], pt(0, hem + 0.03, 0, [HIPS, 1]), { c: DARK, grp: 3 }, false);
    if (o === 'skirt') loft(m, [tor(1.085, 0.008), tor(1.115, 0.008)], [{ c: tone(sp.pants, 0.78) }]);
    sleeve = cellS ? { c: WHITE, cell: cellS, uA: 0, uB: ik ? 0.62 : 1, rep: ik ? 1 : 2 } : { c: sp.shirt };
  }

  // ---- collars and what shows in an open front ----
  const collar = (c: number, r0: number, r1: number, h: number): void => {
    const w = [CHEST, 0.8, HEAD, 0.2];
    loft(m, [ring(8, 0, 1.448, 0.002, r0, r0, r0, w), ring(8, 0, 1.448 + h, 0.004, r1, r1, r1 * 0.96, w)], [{ c }]);
  };
  const vPatch = (yTop: number, yBot: number, wTop: number, p: Paint, infl: number): void => {
    const ym = lerp(yTop, yBot, 0.45);
    const z = (x: number, y: number): number => frontZ(x, y, infl) + 0.004;
    const pts = [
      pt(-wTop, yTop, z(wTop, yTop), wTor(yTop)), pt(wTop, yTop, z(wTop, yTop), wTor(yTop)),
      pt(-wTop * 0.56, ym, z(wTop * 0.56, ym), wTor(ym)), pt(wTop * 0.56, ym, z(wTop * 0.56, ym), wTor(ym)),
      pt(0, yBot, z(0, yBot), wTor(yBot)), pt(0, yTop - 0.004, z(0, yTop) + 0.002, wTor(yTop)), pt(0, ym, z(0, ym) + 0.001, wTor(ym)),
    ];
    const uv: [number, number][] = [[0, 1], [1, 1], [0.22, 0.55], [0.78, 0.55], [0.5, 0], [0.5, 1], [0.5, 0.55]];
    facet(m, pts, [0, 2, 5, 2, 6, 5, 5, 6, 1, 6, 3, 1, 2, 4, 6, 6, 4, 3], { ...p, grp: 5 }, 0, 0, 1, uv);
  };
  if (o === 'suit') {
    vPatch(1.443, 1.17, 0.058, { c: WHITE, cell: f ? CELLS.open : pat % 2 === 0 ? CELLS.tie : CELLS.tieNavy }, 0.02);
    collar(0xf4f4f0, 0.062, 0.066, 0.03);
  } else if (o === 'chopon') {
    vPatch(1.443, 1.13, 0.05, { c: sp.shirt }, 0.024);
  } else if (o === 'shirt' || o === 'school' || o === 'coat') {
    collar(tone(sp.shirt, 0.94), f ? 0.058 : 0.064, f ? 0.066 : 0.074, 0.028);
  } else if (o === 'jacket') {
    collar(tone(sp.shirt, 0.9), 0.066, 0.072, 0.036);
  }
  if (sp.hat === 'police') {
    // shoulder boards
    for (const s of [-1, 1]) {
      const x0 = s * 0.085, x1 = s * (sx - 0.022);
      facet(m, [pt(x0, 1.44, 0.03, [CHEST, 1]), pt(x1, 1.42, 0.03, [CHEST, 1]), pt(x1, 1.42, -0.03, [CHEST, 1]), pt(x0, 1.44, -0.03, [CHEST, 1])], [0, 1, 2, 0, 2, 3], { c: 0x1d2c4a, grp: 6 }, 0, 1, 0);
    }
  }
  if (o === 'school') {
    // a satchel on the back
    const c = f ? 0xb23a6a : 0x2f5fa8;
    const w = [CHEST, 1];
    const x = 0.115, y0 = 1.06, y1 = 1.36, z0 = backZ(0, 1.2) - 0.005, z1 = z0 - 0.1;
    const P = [pt(-x, y0, z0, w), pt(x, y0, z0, w), pt(x, y1, z0, w), pt(-x, y1, z0, w), pt(-x, y0 + 0.01, z1, w), pt(x, y0 + 0.01, z1, w), pt(x, y1 - 0.03, z1, w), pt(-x, y1 - 0.03, z1, w)];
    const q = [0, 1, 2, 0, 2, 3];
    facet(m, [P[4], P[5], P[6], P[7]], q, { c, grp: 7 }, 0, 0, -1);
    facet(m, [P[3], P[2], P[6], P[7]], q, { c, s: 1.1, grp: 8 }, 0, 1, 0);
    facet(m, [P[1], P[5], P[6], P[2]], q, { c, s: 0.85, grp: 9 }, 1, 0, 0);
    facet(m, [P[0], P[4], P[7], P[3]], q, { c, s: 0.85, grp: 10 }, -1, 0, 0);
    for (const s of [-1, 1]) {
      const xs = s * 0.1;
      facet(m, [pt(xs - 0.016, 1.43, 0.02, w), pt(xs + 0.016, 1.43, 0.02, w), pt(xs + 0.016, 1.3, frontZ(xs, 1.3, 0.008), w), pt(xs - 0.016, 1.3, frontZ(xs, 1.3, 0.008), w)], q, { c, s: 0.85, grp: 12 }, 0, 0, 1);
    }
  }

  // ---- the neck ----
  if (sp.hat !== 'hijab') {
    const nr = f || child ? 0.046 : 0.054;
    loft(m, [ring(6, 0, 1.43, 0, nr + 0.006, nr + 0.004, nr + 0.006, [CHEST, 1]), ring(6, 0, 1.52, 0.008, nr - 0.004, nr - 0.002, nr - 0.002, [HEAD, 1])], [{ c: sp.skin, s: 0.9 }]);
  }

  // ---- arms ----
  const arm = (s: 1 | -1): void => {
    const A = s > 0 ? ARML : ARMR, F = s > 0 ? FOREL : FORER;
    const ax = (y: number): number => s * (sx + 0.03 * sm(1.4, 0.8, y));
    const thin = f ? 0.86 : 1;
    const rA = 0.045 * lw * thin, rE = 0.037 * lw * thin, rW = 0.026 * (f ? 0.9 : 1);
    const wA = [A, 1], wF = [F, 1], wE = [A, 0.5, F, 0.5];
    const r6 = (y: number, rx: number, rz: number, w: number[], dz = 0): Ring => ring(6, ax(y), y, dz, rx, rz, rz, w);
    const skin: Paint = { c: sp.skin };
    // the hand: a mitten, palm to the thigh
    const palm = r6(0.798, 0.021, 0.037, wF, 0.012), wrist = r6(0.878, rW * 0.9, rW * 1.05, wF, 0.004);
    fan(m, palm, pt(ax(0.77), 0.77, 0.014, wF), skin, false);
    const sv = (a: number, b: number): Paint => ({ ...sleeve, vA: a, vB: b });
    const fat = sleeveFat;
    const top = r6(1.378, 0.052 + fat, 0.056 + fat, wA);
    if (longSleeves) {
      loft(m, [palm, wrist], [skin]);
      const wide = o === 'chopon' ? 0.012 : 0;
      const cuff = r6(0.872, rW + 0.006 + fat + wide, rW + 0.008 + fat + wide, wF);
      loft(m, [cuff, r6(1.125, rE + fat + wide * 0.6, rE + 0.002 + fat + wide * 0.6, wE), r6(1.3, rA + fat, rA + 0.003 + fat, wA), top], [sv(0, 0.45), sv(0.45, 0.8), sv(0.8, 1)]);
      fan(m, cuff, pt(ax(0.88), 0.885, 0.002, wF), { c: DARK, grp: 3 }, false);
    } else {
      loft(m, [palm, wrist, r6(1.125, rE, rE + 0.002, wE), r6(1.285, rA - 0.002, rA, wA)], [skin]);
      loft(m, [r6(1.262, rA + 0.007 + fat, rA + 0.01 + fat, wA), top], [sv(0.6, 1)]);
    }
    const dome = ring(6, s * (sx - 0.006), 1.408 + fat * 0.5, 0, 0.034 + fat * 0.6, 0.038 + fat * 0.6, 0.038 + fat * 0.6, wA);
    loft(m, [top, dome], [sv(1, 1)]);
    fan(m, dome, pt(s * (sx - 0.012), 1.42 + fat * 0.6, 0, wA), sv(1, 1), true);
  };
  arm(1);
  arm(-1);

  // ---- legs and shoes ----
  const LX = 0.092;
  const leg = (s: 1 | -1, yTop: number, kind: 'pants' | 'skin' | 'lozim'): void => {
    const L = s > 0 ? LEGL : LEGR, S = s > 0 ? SHINL : SHINR;
    const bare = kind === 'skin';
    const thin = bare ? 0.8 : kind === 'lozim' ? 0.9 : 1;
    const prof: number[][] = [[0.9, 0.084, 0.092], [0.5, 0.056, 0.06], [0.36, bare ? 0.056 : 0.051, 0.056], [0.1, bare ? 0.036 : 0.044, bare ? 0.04 : 0.05]];
    const dim = (y: number): [number, number] => {
      let i = 0;
      while (i < prof.length - 2 && y < prof[i + 1][0]) i++;
      const a = prof[i], b = prof[i + 1];
      const k = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
      return [lerp(a[1], b[1], k) * lw * thin, lerp(a[2], b[2], k) * lw * thin];
    };
    const lr = (y: number): Ring => { const d = dim(y); const ws = 1 - sm(0.44, 0.56, y); return ring(6, s * (LX + 0.004 * sm(0.5, 0.9, y)), y, 0, d[0], d[1], d[1], [L, 1 - ws, S, ws]); };
    const ys = [0.1, 0.36, 0.5, 0.9].filter((y) => y < yTop - 0.03);
    ys.push(yTop);
    const paint: Paint = kind === 'lozim' && ik ? { c: WHITE, cell: ik, uA: 0, uB: 0.6, vA: 0, vB: 0.5 } : { c: bare ? sp.skin : sp.pants };
    loft(m, ys.map(lr), [paint]);
    // the shoe
    const wS = [S, 1];
    const cx = s * LX;
    const small = f || child ? 0.92 : 1;
    const sole = (y: number, k: number): Ring => [
      pt(cx, y, 0.172 * small * k, wS), pt(cx + 0.047 * k, y, 0.105 * small, wS), pt(cx + 0.043 * k, y, -0.045, wS),
      pt(cx, y, -0.068 * k, wS), pt(cx - 0.043 * k, y, -0.045, wS), pt(cx - 0.047 * k, y, 0.105 * small, wS),
    ].map((p, i) => ({ ...p, t: i / 6 }));
    const upper = sole(0.05, 0.9);
    upper[0].y = 0.034; upper[1].y = 0.046; upper[5].y = 0.046; upper[2].y = 0.07; upper[4].y = 0.07; upper[3].y = 0.075;
    const ank = ring(6, cx, 0.105, 0, 0.04, 0.046, 0.046, wS);
    ank[0].z = 0.04;
    loft(m, [sole(0, 1), upper, ank], [{ c: tone(sp.shoes, 0.7), grp: 20 }, { c: sp.shoes, grp: 20 }]);
    fan(m, sole(0, 1), pt(cx, 0, 0.05, wS), { c: 0x141210, grp: 21 }, false);
  };
  for (const s of [1, -1] as const) {
    if (lower === 'trousers') leg(s, 0.9, 'pants');
    else if (lower === 'robe' || lower === 'coat') leg(s, lower === 'robe' ? 0.5 : 0.66, 'pants');
    else if (lower === 'knee') leg(s, child ? 0.5 : 0.56, 'skin');
    else leg(s, 0.36, o === 'atlas' ? 'lozim' : 'skin');
  }

  // ---- the head ----
  m.part(headS, NECK[0], NECK[1], NECK[2], NECK[0] * bodyS, NECK[1] * bodyS, NECK[2] * bodyS);
  m.grad = false;
  const wH = [HEAD, 1];
  const ANG = [0, 50, 90, 135, 180, 225, 270, 310].map(rad);
  const jaw = f || child ? 0.93 : 1;
  const HR: number[][] = [
    [1.493, 0.034 * jaw, 0.05, 0.03, 0.018],
    [1.535, 0.06 * jaw, 0.078, 0.06, 0.012],
    [1.578, 0.07, 0.088, 0.082, 0.01],
    [1.622, 0.075, 0.087, 0.094, 0.008],
    [1.668, 0.074, 0.082, 0.094, 0.006],
    [1.708, 0.056, 0.058, 0.07, 0.002],
  ];
  const grid: Ring[] = HR.map((r) => ring(8, 0, r[0], r[4], r[1], r[2], r[3], wH, 2.2, ANG));
  grid[2][0].z += 0.012; // the nose
  grid[1][0].z += 0.004;
  grid[0][0].z += 0.004;
  const crown = pt(0, 1.729, -0.004, wH);
  const HC = [0, 1.62, 0.004];
  const push = (p: Pt, d: number): Pt => {
    const dx = p.x - HC[0], dy = p.y - HC[1], dz = p.z - HC[2];
    const l = Math.hypot(dx, dy, dz) || 1;
    return { ...p, x: p.x + (dx / l) * d, y: p.y + (dy / l) * d, z: p.z + (dz / l) * d };
  };
  /** a point on the head at any height, at one of the eight angles */
  const headAt = (k: number, y: number, d = 0): Pt => {
    let i = 0;
    while (i < grid.length - 2 && y > grid[i + 1][0].y) i++;
    const a = grid[i][k], b = grid[i + 1][k];
    const q = clamp((y - a.y) / (b.y - a.y), 0, 1);
    return push({ x: lerp(a.x, b.x, q), y, z: lerp(a.z, b.z, q), w: wH, t: a.t }, d);
  };
  const segOf = (k: number): 'f' | 'c' | 's' | 'b' => (k === 0 || k === 7 ? 'f' : k === 1 || k === 6 ? 'c' : k === 2 || k === 5 ? 's' : 'b');
  const hs = sp.hairStyle;
  const longHair = hs === 'long' || hs === 'bun' || hs === 'braids';
  const hairQ = (b: number, k: number): boolean => {
    const g = segOf(k);
    if (hs === 'bald') return false;
    if (hs === 'balding') return (b === 3 && g !== 'f') || (b === 2 && (g === 's' || g === 'b')) || (b === 1 && g === 'b');
    if (b >= 4) return true;
    if (b === 3) return g !== 'f';
    if (b === 2) return g === 's' || g === 'b';
    if (b === 1) return g === 'b' || (longHair && g === 's');
    return false;
  };
  const hat = sp.hat;
  const clothQ = (b: number, k: number): boolean => {
    const g = segOf(k);
    if (hat === 'scarf') return b >= 4 || (b === 3 && g !== 'f') || (b === 2 && g !== 'f') || (b === 1 && (g === 's' || g === 'b'));
    if (hat === 'hijab') return !(g === 'f' && b >= 1 && b <= 3);
    if (hat === 'cap') return b >= 4;
    if (hat === 'helmet') return b >= 4 || (b === 3 && g !== 'f');
    return false;
  };
  const noCrown = hat === 'police' || hat === 'helmet';
  // 0 skin, 1 hair, 2 cloth
  const typeQ = (b: number, k: number): number => (clothQ(b, k) ? 2 : hairQ(b, k) ? 1 : 0);
  const touchesSkin = (i: number, k: number): boolean => {
    for (const b of [i - 1, i]) for (const kk of [(k + 7) % 8, k]) if (b >= 0 && b <= 5 && typeQ(b, kk) === 0) return true;
    return false;
  };
  const faceCell = child ? CELLS.faceC : elder ? CELLS.faceE : f ? CELLS.faceF : sp.beard === 'moustache' ? CELLS.faceMm : CELLS.faceM;
  const hairOff = longHair ? 0.012 : 0.008;
  const clothCol = sp.hatColor;
  const hv = (p: Pt, i: number, k: number, ty: number, facey: boolean): number => {
    let q = p;
    if (ty === 1) q = push(p, touchesSkin(i, k) ? 0 : hairOff);
    else if (ty === 2) {
      let d = touchesSkin(i, k) ? 0 : hat === 'scarf' ? 0.017 : 0.012;
      if (hat === 'scarf' && k >= 3 && k <= 5 && (i === 2 || i === 3)) d += 0.014;
      q = push(p, d);
    }
    let u = WHITE_U, v = WHITE_V;
    if (ty === 0 && facey) {
      u = lerp(faceCell.u0, faceCell.u1, 0.5 + p.x / 0.16);
      v = lerp(faceCell.v0, faceCell.v1, (p.y - 1.49) / 0.24);
    }
    const c = ty === 0 ? sp.skin : ty === 1 ? sp.hair : clothCol;
    const s = ty === 0 ? (i === 0 ? 0.84 : 1) : i >= 5 ? 1.1 : 1;
    return m.v(q, u, v, c, s, 0);
  };
  for (let b = 0; b < 5; b++) {
    for (let k = 0; k < 8; k++) {
      const ty = typeQ(b, k);
      const g = segOf(k);
      const facey = g === 'f' || g === 'c';
      const k1 = (k + 1) % 8;
      m.quad(hv(grid[b][k], b, k, ty, facey), hv(grid[b][k1], b, k1, ty, facey), hv(grid[b + 1][k1], b + 1, k1, ty, facey), hv(grid[b + 1][k], b + 1, k, ty, facey));
    }
  }
  if (!noCrown) {
    for (let k = 0; k < 8; k++) {
      const ty = typeQ(5, k);
      const k1 = (k + 1) % 8;
      const cp = ty === 0 ? crown : push(crown, ty === 1 ? hairOff : 0.012);
      const c = ty === 0 ? sp.skin : ty === 1 ? sp.hair : clothCol;
      m.tri(hv(grid[5][k], 5, k, ty, false), hv(grid[5][k1], 5, k1, ty, false), m.v(cp, WHITE_U, WHITE_V, c, ty === 0 ? 1 : 1.1, 0));
    }
  }
  // under the chin
  fan(m, grid[0], pt(0, 1.487, 0.012, wH), { c: sp.skin, s: 0.8 }, false);

  // ears
  if (hat !== 'scarf' && hat !== 'hijab' && hat !== 'helmet' && (!longHair || hs === 'bun')) {
    for (const s of [-1, 1]) {
      facet(m, [pt(s * 0.073, 1.634, 0.004, wH), pt(s * 0.09, 1.624, -0.014, wH), pt(s * 0.074, 1.584, -0.002, wH)], [0, 1, 2], { c: sp.skin, s: 0.94, grp: 31 + s }, s * 0.3, 0, 1, undefined, true);
    }
  }

  // beard
  if (sp.beard === 'short' || sp.beard === 'full') {
    const full = sp.beard === 'full';
    const d = full ? 0.012 : 0.006;
    const ks = [6, 7, 0, 1, 2];
    const topY = [1.6, 1.556, 1.526, 1.556, 1.6];
    const top: Ring = ks.map((k, i) => headAt(k, topY[i], i === 0 || i === 4 ? 0.002 : d * 0.6));
    const midY = full ? 1.492 : 1.5;
    const mid: Ring = ks.map((k, i) => { const up = i === 0 || i === 4 ? 0.04 : i === 1 || i === 3 ? 0.012 : 0; const p = headAt(k, Math.max(1.5, midY + up), d); return { ...p, y: midY + up }; });
    const tip = pt(0, full ? 1.432 : 1.476, full ? 0.07 : 0.066, wH);
    const bp: Paint = { c: sp.beardColor, grp: 33 };
    loft(m, [mid, top], [bp], true);
    for (let i = 0; i < 4; i++) facet(m, [mid[i], mid[i + 1], tip], [0, 1, 2], bp, mid[i].x + mid[i + 1].x, -0.5, 1);
    // moustache
    const my = 1.558;
    const side = headAt(1, my);
    const mz = (x: number): number => lerp(headAt(0, my).z, side.z, Math.abs(x) / side.x) + 0.004;
    facet(m, [pt(-0.03, my - 0.012, mz(0.03), wH), pt(0, my - 0.004, mz(0) + 0.002, wH), pt(0.03, my - 0.012, mz(0.03), wH), pt(0, my + 0.008, mz(0) + 0.003, wH)], [0, 1, 3, 1, 2, 3], { c: sp.beardColor, grp: 34 }, 0, 0, 1);
  }

  // hair that hangs
  if (hat !== 'hijab') {
    const hc = sp.hair;
    if (hs === 'long' && hat !== 'scarf') {
      const ks = [2, 3, 4, 5, 6];
      const top: Ring = ks.map((k) => headAt(k, 1.6, 0.012));
      const sh = ring(8, 0, 1.47, -0.004, 0.09, 0.05, 0.094, [HEAD, 0.6, CHEST, 0.4], 2.2, ANG);
      const lo = ring(8, 0, 1.33, 0, 0.1, 0.05, 0.118, [CHEST, 1], 2.2, ANG);
      loft(m, [ks.map((k) => lo[k]), ks.map((k) => sh[k]), top], [{ c: hc, s: 0.92, grp: 35 }, { c: hc, grp: 35 }], true);
    }
    if (hs === 'bun') {
      const c0 = [0, hat === 'scarf' ? 1.64 : 1.665, -0.108], r = 0.038;
      const P = [pt(c0[0], c0[1] + r, c0[2], wH), pt(c0[0] + r, c0[1], c0[2], wH), pt(c0[0], c0[1], c0[2] - r, wH), pt(c0[0] - r, c0[1], c0[2], wH), pt(c0[0], c0[1], c0[2] + r, wH), pt(c0[0], c0[1] - r, c0[2], wH)];
      const bc: Paint = { c: hat === 'scarf' ? clothCol : hc, grp: 36 };
      for (const [a, b, c2] of [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1], [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4]]) {
        facet(m, [P[a], P[b], P[c2]], [0, 1, 2], bc, (P[a].x + P[b].x + P[c2].x) / 3 - c0[0], (P[a].y + P[b].y + P[c2].y) / 3 - c0[1], (P[a].z + P[b].z + P[c2].z) / 3 - c0[2]);
      }
    }
    if (hs === 'braids') {
      for (const s of [-1, 1]) {
        const t3 = (x: number, y: number, z: number, r: number, w: number[]): Ring => ring(3, x, y, z, r, r, r, w);
        const end = t3(s * 0.08, 1.17, -0.118, 0.014, [CHEST, 1]);
        loft(m, [end, t3(s * 0.075, 1.4, -0.105, 0.019, [HEAD, 0.4, CHEST, 0.6]), t3(s * 0.05, 1.575, -0.088, 0.02, wH)], [{ c: hc, s: 0.95, grp: 37 }]);
        fan(m, end, pt(s * 0.08, 1.12, -0.118, [CHEST, 1]), { c: 0xd9d4c8, grp: 37 }, false);
      }
    }
  }

  // ---- headwear ----
  if (hat === 'doppi') {
    const y0 = 1.688, cz = -0.012, tilt = -0.1;
    const rot = (x: number, y: number, z: number): Pt => { const dy = y - y0, dz = z - cz; return pt(x, y0 + dy * Math.cos(tilt) - dz * Math.sin(tilt), cz + dy * Math.sin(tilt) + dz * Math.cos(tilt), wH); };
    const sq = (y: number, rx: number, rz: number): Pt[] => [rot(0, y, cz + rz), rot(rx, y, cz), rot(0, y, cz - rz), rot(-rx, y, cz)];
    const base = sq(y0 - 0.006, 0.094, 0.103), topR = sq(y0 + 0.034, 0.083, 0.09);
    const ap = rot(0, y0 + 0.06, cz);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const nx = base[i].x + base[j].x, nz = base[i].z + base[j].z - 2 * cz;
      facet(m, [base[i], base[j], topR[j], topR[i]], [0, 1, 2, 0, 2, 3], { c: WHITE, cell: CELLS.doppiBand, grp: 40 + i }, nx, 0.1, nz, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      facet(m, [topR[i], topR[j], ap], [0, 1, 2], { c: WHITE, cell: CELLS.doppiPanel, grp: 44 + i }, nx, 1.2, nz, [[0, 0], [1, 0], [0.5, 1]]);
    }
  } else if (hat === 'cap') {
    const y = 1.666;
    const L = headAt(1, y, 0.006), C = headAt(0, y, 0.006), R = headAt(7, y, 0.006);
    const Lo = pt(0.058, y - 0.014, 0.158, wH), Co = pt(0, y - 0.018, 0.18, wH), Ro = pt(-0.058, y - 0.014, 0.158, wH);
    facet(m, [L, C, R, Lo, Co, Ro], [0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2], { c: clothCol, s: 0.92, grp: 48 }, 0, 1, 0.1, undefined, true);
  } else if (hat === 'police' || hat === 'helmet') {
    const c = clothCol;
    if (hat === 'police') {
      const r0 = ring(8, 0, 1.662, 0.004, 0.083, 0.092, 0.102, wH, 2.2);
      const r1 = ring(8, 0, 1.694, 0.004, 0.084, 0.093, 0.103, wH, 2.2);
      const r2 = ring(8, 0, 1.728, 0.004, 0.112, 0.124, 0.118, wH, 2.1);
      for (const p of r2) p.y += 0.014 * sm(-0.12, 0.12, p.z);
      loft(m, [r0, r1, r2], [{ c: tone(c, 0.6) }, { c }]);
      fan(m, r2, pt(0, 1.744, 0.01, wH), { c, s: 1.08 }, true);
      // the peak, and a badge above it
      facet(m, [r0[1], r0[0], r0[7], pt(0.062, 1.648, 0.15, wH), pt(0, 1.642, 0.168, wH), pt(-0.062, 1.648, 0.15, wH)], [0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2], { c: 0x15161a, grp: 48 }, 0, 1, 0.1, undefined, true);
      facet(m, [pt(-0.014, 1.7, 0.101, wH), pt(0.014, 1.7, 0.101, wH), pt(0.014, 1.726, 0.114, wH), pt(-0.014, 1.726, 0.114, wH)], [0, 1, 2, 0, 2, 3], { c: 0xe0b040, grp: 49 }, 0, 0, 1);
    } else {
      const r0 = ring(8, 0, 1.64, 0.004, 0.083, 0.092, 0.102, wH, 2.2);
      const r1 = ring(8, 0, 1.7, 0.002, 0.074, 0.08, 0.088, wH, 2.1);
      const brim = ring(8, 0, 1.632, 0.004, 0.108, 0.118, 0.14, wH, 2.1);
      loft(m, [r0, r1], [{ c }]);
      fan(m, r1, pt(0, 1.748, -0.002, wH), { c, s: 1.1 }, true);
      loft(m, [brim, r0], [{ c, s: 0.85, grp: 48 }]);
      fan(m, brim, pt(0, 1.64, 0, wH), { c: tone(c, 0.5), grp: 49 }, false);
    }
  } else if (hat === 'scarf') {
    // the knot at the nape and the corner hanging down the back
    const zb = backZ(0, 1.34) - 0.012;
    facet(m, [headAt(3, 1.548, 0.014), headAt(5, 1.548, 0.014), pt(0, 1.3, zb, [CHEST, 1]), pt(0, 1.46, -0.085, [HEAD, 0.5, CHEST, 0.5])], [0, 3, 2, 3, 1, 2, 0, 1, 3], { c: clothCol, s: 0.93, grp: 50 }, 0, 0.2, -1);
  } else if (hat === 'hijab') {
    const c = clothCol;
    const a = ring(8, 0, 1.532, 0.01, 0.07, 0.082, 0.078, wH, 2.2);
    const b = ring(8, 0, 1.45, 0.004, 0.108, 0.088, 0.092, [HEAD, 0.5, CHEST, 0.5], 2.2);
    const c3 = ring(8, 0, 1.345, 0, sx - 0.006, 0.122, 0.112, [CHEST, 1], 2.3);
    loft(m, [c3, b, a], [{ c, s: 0.95, grp: 51 }, { c, s: 0.9, grp: 51 }]);
  }

  const geo = m.build();
  const J = (x: number, y: number, z: number): [number, number, number] => [x * bodyS, y * bodyS, z * bodyS];
  const joints: [number, number, number][] = [
    J(0, 0.95, 0), J(0, 1.14, 0), J(NECK[0], NECK[1], NECK[2]),
    J(sx, 1.405, 0), J(sx + 0.02, 1.125, 0), J(-sx, 1.405, 0), J(-sx - 0.02, 1.125, 0),
    J(LX, 0.93, 0), J(LX, 0.5, 0), J(-LX, 0.93, 0), J(-LX, 0.5, 0),
  ];
  const height = NECK[1] * bodyS + (1.729 - NECK[1]) * headS;
  return { geo, rig: { joints, thigh: 0.43 * bodyS, shin: 0.42 * bodyS, height }, tris: m.tris };
}
