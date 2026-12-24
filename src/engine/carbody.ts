// How a car body is made, with no model files: cross-sections are placed along the length and
// skinned (a loft), so the nose and tail narrow in plan, the cabin leans in and the corners are
// round. Windows, lamps, grilles and door gaps are then laid on the skin as thin patches that
// follow it exactly. Everything ends up in one indexed mesh per car.
//
// Two coordinate systems are used here. A model is described by `f`, metres behind the nose,
// and `y`, metres above the road. The finished mesh uses the car's own axes: +z forward,
// +x the car's LEFT, y up, origin on the road under the middle of the car.

export type V2 = [number, number];
type V3 = [number, number, number];

/** A colour: 0xRRGGBB, or a negative number for the car's paint times that much (−1 is plain paint). */
export type Col = number;
export const PAINT: Col = -1;
export const tint = (k: number): Col => -k;
/** Window glass: the builder shades it so that it seems to mirror the sky. */
export const GLASS: Col = 0x1000000;

const TYRE = 0x17181a;
const WELL = 0x0b0c0d;
const UNDER = 0x131416;

export type WheelStyle = 'steel' | 'cap' | 'alloy' | 'multi' | 'aero' | 'truck';

export interface Axle {
  f: number;
  /** wheel radius, when it differs from the model's */
  r?: number;
  /** centre of the wheel from the middle of the car, when the wheels stand outside the body */
  x?: number;
  /** false: no opening is cut in the body side */
  arch?: boolean;
  w?: number;
}

export interface Decal {
  /** seen from the Front, the Rear or the Side */
  v: 'F' | 'R' | 'S';
  /** F and R: [x, y] on the car's left half, mirrored to the right. S: [f, y], put on both sides. */
  p: V2[];
  c: Col;
  /** a higher layer lies on top */
  l?: number;
  /** F and R: drawn once as given, not mirrored */
  one?: boolean;
  /** S: only the car's left (1) or right (−1) */
  side?: 1 | -1;
  /** also goes into the mesh that lights up */
  lamp?: 'ind' | 'brake';
  /** only between these distances from the nose */
  fr?: V2;
  /** also allowed on surfaces that face up (a lamp that runs back over the wing) */
  up?: boolean;
}

export interface Win {
  /** bottom front, top front, top rear, bottom rear: distances from the nose */
  f: [number, number, number, number];
  /** how far the glass stops below the roof edge and above the shoulder */
  top?: number;
  bot?: number;
  c?: Col;
  side?: 1 | -1;
}

export interface BoxDef {
  x: V2;
  y: V2;
  f: V2;
  c: Col;
  /** also at −x */
  both?: boolean;
}

export interface Spec {
  L: number;
  W: number;
  H: number;
  /** wheel radius */
  R: number;
  /** side view: the top line down the middle, the underside and the shoulder line under the windows */
  top: V2[];
  bot: V2[];
  belt: V2[];
  /** plan view, [f, share of the half width]; without it the corners are rounded from `nose` and `tail` */
  plan?: V2[];
  /** [share of the width at the very end, length of the rounding, squareness (2 is an ellipse)] */
  nose: [number, number, number];
  tail: [number, number, number];
  /** where the windscreen and the rear window lie */
  ws: V2 | null;
  rw: V2 | null;
  lidGlass?: V2[];
  lidDark?: V2[];
  /** stretches of the body in another colour than the paint (a lorry's load) */
  zones?: { f: V2; c: Col }[];
  /** how much the cabin sides lean in, metres per metre of height */
  tumble: number;
  /** how far the shoulder stands in from the widest line */
  sh: number;
  /** width of the rounding between the side and the roof or bonnet */
  rail: number;
  crown: number;
  edge: number;
  /** height of the widest line */
  waist: number;
  /** extra narrowing of the roof, [f, metres] */
  inset?: V2[];
  axles: Axle[];
  wheel: WheelStyle;
  sill?: Col;
  /** colour of the body side around the wheel openings (black plastic on crossovers) */
  archCol?: Col;
  capF?: Col;
  capR?: Col;
  wins: Win[];
  /** door gaps */
  doors: number[];
  handles: V2[];
  handleCol?: Col;
  mirror: V2 | null;
  mirrorCol?: Col;
  decals: Decal[];
  /** heights of the number plates */
  plateF: number | null;
  plateR: number | null;
  /** height of a service stripe */
  stripe?: V2;
  /** where a roof sign or light bar sits */
  bar: number;
  boxes?: BoxDef[];
  /** extra cross-sections */
  cuts?: number[];
}

export interface BuildOpt {
  wheels: boolean;
  stripe?: number;
  /** a dark foot for the light bar */
  barBase?: boolean;
  taxi?: boolean;
  /** text patches from the atlas: [u0, v0, u1, v1] */
  sideText?: [number, number, number, number];
  taxiText?: [number, number, number, number];
}

export interface AxleOut {
  z: number;
  x: number;
  r: number;
  w: number;
}

export interface Template {
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  /** linear rgb; where `paint` is 1 it is a shade to multiply the paint by */
  base: Float32Array;
  paint: Uint8Array;
  /** 1 on the corners of a number plate, whose uv is moved to another plate of the atlas */
  plate: Uint8Array;
  index: Uint16Array;
  tris: number;
  lamps: { indL: Float32Array; indR: Float32Array; brake: Float32Array };
  axles: AxleOut[];
  wheelbase: number;
  wheel: WheelStyle;
  /** where the side sticker goes: centre z, height, half width at that place, free length */
  door: { z: number; y: number; x: number; len: number; hgt: number };
  barY: number;
  barZ: number;
  barW: number;
}

// ---- the atlas: number plates and a few words, on one small canvas --------------------------------

export const ATLAS_W = 512;
export const ATLAS_H = 256;
export const PLATE_COLS = 2;
export const PLATE_ROWS = 6;
export const PLATE_W = 168;
export const PLATE_H = 42;
/** a block that stays white: every corner that is not a plate or a word points here */
export const WHITE_PX: [number, number, number, number] = [352, 4, 40, 36];
const WU = (WHITE_PX[0] + WHITE_PX[2] / 2) / ATLAS_W;
const WV = 1 - (WHITE_PX[1] + WHITE_PX[3] / 2) / ATLAS_H;
export const TEXT_PX: Record<string, [number, number, number, number]> = {
  ypx: [344, 48, 164, 48],
  n103: [344, 100, 164, 48],
  taxi: [344, 152, 164, 48],
  n101: [344, 204, 164, 48],
};
export function uvOf(px: [number, number, number, number]): [number, number, number, number] {
  return [px[0] / ATLAS_W, 1 - (px[1] + px[3]) / ATLAS_H, (px[0] + px[2]) / ATLAS_W, 1 - px[1] / ATLAS_H];
}
/** uv of plate 0; plate n is `n % PLATE_COLS` cells to the right and `floor(n / PLATE_COLS)` down */
const PLATE0 = uvOf([2, 3, PLATE_W - 4, PLATE_H - 6]);
export const PLATE_DU = PLATE_W / ATLAS_W;
export const PLATE_DV = -PLATE_H / ATLAS_H;

// ---- small maths --------------------------------------------------------------------------------

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

function at(pl: V2[], f: number): number {
  if (f <= pl[0][0]) return pl[0][1];
  for (let i = 1; i < pl.length; i++) {
    if (f <= pl[i][0]) {
      const a = pl[i - 1], b = pl[i];
      return a[1] + (b[1] - a[1]) * ((f - a[0]) / Math.max(1e-6, b[0] - a[0]));
    }
  }
  return pl[pl.length - 1][1];
}

/** A rounded corner in plan: 0 at the very end of the car, 1 where the full width is reached. */
function corner(u: number, w0: number, pow: number): number {
  if (u >= 1) return 1;
  return w0 + (1 - w0) * Math.pow(1 - Math.pow(1 - Math.max(0, u), pow), 1 / pow);
}

function area2(p: V2[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a;
}

function convex(p: V2[]): boolean {
  let sign = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], c = p[(i + 2) % p.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) < 1e-9) continue;
    if (sign === 0) sign = Math.sign(cr);
    else if (Math.sign(cr) !== sign) return false;
  }
  return true;
}

/** Cut a polygon that never doubles back along its first coordinate into convex pieces. */
function slabs(poly: V2[]): V2[][] {
  if (convex(poly)) return [poly];
  const us = [...new Set(poly.map((p) => Math.round(p[0] * 1e4) / 1e4))].sort((a, b) => a - b);
  const out: V2[][] = [];
  for (let i = 0; i < us.length - 1; i++) {
    const ua = us[i], ub = us[i + 1], um = (ua + ub) / 2;
    let lo: [V2, V2] | null = null, hi: [V2, V2] | null = null, vlo = Infinity, vhi = -Infinity;
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length];
      const u0 = Math.min(a[0], b[0]), u1 = Math.max(a[0], b[0]);
      if (u1 - u0 < 1e-7 || um < u0 || um > u1) continue;
      const v = a[1] + (b[1] - a[1]) * ((um - a[0]) / (b[0] - a[0]));
      if (v < vlo) { vlo = v; lo = [a, b]; }
      if (v > vhi) { vhi = v; hi = [a, b]; }
    }
    if (!lo || !hi || vhi - vlo < 1e-5) continue;
    const ev = (e: [V2, V2], u: number): number => e[0][1] + (e[1][1] - e[0][1]) * ((u - e[0][0]) / (e[1][0] - e[0][0]));
    const piece: V2[] = [[ua, ev(lo, ua)], [ub, ev(lo, ub)], [ub, ev(hi, ub)], [ua, ev(hi, ua)]];
    out.push(piece);
  }
  return out;
}

/** The part of a triangle (6 numbers) inside a convex counter-clockwise polygon. */
function clip(t: number[], poly: V2[]): number[] {
  let pts = t;
  for (let e = 0; e < poly.length && pts.length >= 6; e++) {
    const a = poly[e], b = poly[(e + 1) % poly.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const next: number[] = [];
    const n = pts.length / 2;
    for (let i = 0; i < n; i++) {
      const px = pts[i * 2], py = pts[i * 2 + 1];
      const qx = pts[((i + 1) % n) * 2], qy = pts[((i + 1) % n) * 2 + 1];
      const dp = ex * (py - a[1]) - ey * (px - a[0]);
      const dq = ex * (qy - a[1]) - ey * (qx - a[0]);
      if (dp >= 0) next.push(px, py);
      if ((dp >= 0) !== (dq >= 0)) {
        const k = dp / (dp - dq);
        next.push(px + (qx - px) * k, py + (qy - py) * k);
      }
    }
    pts = next;
  }
  return pts.length >= 6 ? pts : [];
}

function fit(s: Spec, kf: number, kx: number, ky: number): Spec {
  if (Math.abs(kf - 1) < 1e-4 && Math.abs(kx - 1) < 1e-4 && Math.abs(ky - 1) < 1e-4) return s;
  const fy = (pl: V2[]): V2[] => pl.map(([f, y]) => [f * kf, y * ky]);
  const ff = (r: V2): V2 => [r[0] * kf, r[1] * kf];
  return {
    ...s,
    L: s.L * kf, W: s.W * kx, H: s.H * ky,
    top: fy(s.top), bot: fy(s.bot), belt: fy(s.belt),
    plan: s.plan?.map(([f, k]) => [f * kf, k]),
    nose: [s.nose[0], s.nose[1] * kf, s.nose[2]],
    tail: [s.tail[0], s.tail[1] * kf, s.tail[2]],
    ws: s.ws ? ff(s.ws) : null,
    rw: s.rw ? ff(s.rw) : null,
    lidGlass: s.lidGlass?.map(ff),
    lidDark: s.lidDark?.map(ff),
    zones: s.zones?.map((q) => ({ f: ff(q.f), c: q.c })),
    tumble: (s.tumble * kx) / ky,
    sh: s.sh * kx, rail: s.rail * kx, crown: s.crown * ky, edge: s.edge * ky, waist: s.waist * ky,
    inset: s.inset?.map(([f, x]) => [f * kf, x * kx]),
    axles: s.axles.map((a) => ({ ...a, f: a.f * kf, x: a.x === undefined ? undefined : a.x * kx })),
    wins: s.wins.map((w) => ({ ...w, f: [w.f[0] * kf, w.f[1] * kf, w.f[2] * kf, w.f[3] * kf], top: w.top === undefined ? undefined : w.top * ky, bot: w.bot === undefined ? undefined : w.bot * ky })),
    doors: s.doors.map((f) => f * kf),
    handles: fy(s.handles),
    mirror: s.mirror ? [s.mirror[0] * kf, s.mirror[1] * ky] : null,
    decals: s.decals.map((d) => ({ ...d, p: d.p.map(([a, y]) => [a * (d.v === 'S' ? kf : kx), y * ky] as V2), fr: d.fr ? ff(d.fr) : undefined })),
    plateF: s.plateF === null ? null : s.plateF * ky,
    plateR: s.plateR === null ? null : s.plateR * ky,
    stripe: s.stripe ? [s.stripe[0] * ky, s.stripe[1] * ky] : undefined,
    bar: s.bar * kf,
    boxes: s.boxes?.map((b) => ({ ...b, x: [b.x[0] * kx, b.x[1] * kx], y: [b.y[0] * ky, b.y[1] * ky], f: ff(b.f) })),
    cuts: s.cuts?.map((f) => f * kf),
  };
}

// ---- the finished mesh, corner by corner ---------------------------------------------------------

class Out {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  pf: number[] = [];
  uv: number[] = [];
  pl: number[] = [];
  /** height of the car and of the bottom of its glass, for the shading */
  H = 1.5;
  g0 = 0.9;

  put(x: number, y: number, z: number, nx: number, ny: number, nz: number, col: Col, u = WU, v = WV, plate = 0): void {
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    if (col < 0) {
      // paint: a little darker low down, as the road is mirrored there and the sky higher up
      const k = -col * (0.82 + 0.14 * clamp01((y - 0.2) / (this.H * 0.42)));
      this.c.push(k, k, k);
      this.pf.push(1);
    } else if (col === GLASS) {
      const t = clamp01(0.05 + Math.max(0, ny) * 0.55 + 0.5 * clamp01((y - this.g0) / Math.max(0.2, this.H - this.g0)));
      this.c.push(lerp(0.006, 0.075, t), lerp(0.009, 0.115, t), lerp(0.013, 0.165, t));
      this.pf.push(0);
    } else {
      this.c.push(lin(((col >> 16) & 255) / 255), lin(((col >> 8) & 255) / 255), lin((col & 255) / 255));
      this.pf.push(0);
    }
    this.uv.push(u, v);
    this.pl.push(plate);
  }

  /** A flat triangle that faces the way (hx, hy, hz) points. */
  tri(a: V3, b: V3, c: V3, hx: number, hy: number, hz: number, col: Col): void {
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-10) return;
    nx /= l; ny /= l; nz /= l;
    if (nx * hx + ny * hy + nz * hz < 0) {
      const t = b; b = c; c = t;
      nx = -nx; ny = -ny; nz = -nz;
    }
    this.put(a[0], a[1], a[2], nx, ny, nz, col);
    this.put(b[0], b[1], b[2], nx, ny, nz, col);
    this.put(c[0], c[1], c[2], nx, ny, nz, col);
  }

  /** A triangle with a normal of its own at each corner; turned to agree with the first. */
  smooth(a: V3, b: V3, c: V3, na: V3, nb: V3, nc: V3, col: Col): void {
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (nx * na[0] + ny * na[1] + nz * na[2] < 0) {
      let t = b; b = c; c = t;
      t = nb; nb = nc; nc = t;
    }
    this.put(a[0], a[1], a[2], na[0], na[1], na[2], col);
    this.put(b[0], b[1], b[2], nb[0], nb[1], nb[2], col);
    this.put(c[0], c[1], c[2], nc[0], nc[1], nc[2], col);
  }

  quad(a: V3, b: V3, c: V3, d: V3, hx: number, hy: number, hz: number, col: Col): void {
    this.tri(a, b, c, hx, hy, hz, col);
    this.tri(a, c, d, hx, hy, hz, col);
  }

  /** A box; `skip` lists faces to leave out: x X y Y z Z (small letter: the low side). */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: Col, skip = '', zCol?: Col): void {
    const q = (a: V3, b: V3, c: V3, d: V3, hx: number, hy: number, hz: number, cc: Col): void => this.quad(a, b, c, d, hx, hy, hz, cc);
    if (!skip.includes('X')) q([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], 1, 0, 0, col);
    if (!skip.includes('x')) q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0, col);
    if (!skip.includes('Y')) q([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], 0, 1, 0, col);
    if (!skip.includes('y')) q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0, col);
    if (!skip.includes('Z')) q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1, col);
    if (!skip.includes('z')) q([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], 0, 0, -1, zCol ?? col);
  }

  /** A rectangle that shows a piece of the atlas. `a` is its bottom left as it is read, `b` bottom right. */
  label(a: V3, b: V3, c: V3, d: V3, hx: number, hy: number, hz: number, col: Col, uv: [number, number, number, number], plate = 0): void {
    const us = [uv[0], uv[2], uv[2], uv[0]];
    const vs = [uv[1], uv[1], uv[3], uv[3]];
    const pts = [a, b, c, d];
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const flip = nx * hx + ny * hy + nz * hz < 0;
    if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    for (const k of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) this.put(pts[k][0], pts[k][1], pts[k][2], nx, ny, nz, col, us[k], vs[k], plate);
  }
}

const RIM: Record<WheelStyle, number> = { steel: 0x8f9398, cap: 0xc3c6ca, alloy: 0xb4b8bd, multi: 0xbfc3c8, aero: 0x9fa4aa, truck: 0xcfcfca };

/**
 * A wheel lying along x, its centre at (cx, cy, cz). `side` is +1 when its outer face looks to +x.
 * `fine` adds rounded shoulders and a dished rim, for the wheels that turn on the player's car.
 */
export function wheelInto(o: Out, cx: number, cy: number, cz: number, R: number, w: number, side: number, style: WheelStyle, fine: boolean): void {
  const n = fine ? 16 : 10;
  const xo = cx + (side * w) / 2, xi = cx - (side * w) / 2;
  const rr = R * (style === 'truck' ? 0.6 : 0.66);
  const sh = fine ? Math.min(0.028, w * 0.16) : 0;
  const P = (x: number, r: number, a: number): V3 => [x, cy + r * Math.sin(a), cz + r * Math.cos(a)];
  const ang = (k: number): number => (k / n) * Math.PI * 2;
  for (let k = 0; k < n; k++) {
    const a0 = ang(k), a1 = ang(k + 1);
    const s0 = Math.sin(a0), c0 = Math.cos(a0), s1 = Math.sin(a1), c1 = Math.cos(a1);
    // tread, shaded round
    const A = P(xi + side * sh, R, a0), B = P(xo - side * sh, R, a0), C = P(xo - side * sh, R, a1), D = P(xi + side * sh, R, a1);
    const n0: V3 = [0, s0, c0], n1: V3 = [0, s1, c1];
    o.smooth(A, B, C, n0, n0, n1, TYRE);
    o.smooth(A, C, D, n0, n1, n1, TYRE);
    if (fine) {
      // shoulders
      o.quad(P(xo - side * sh, R, a0), P(xo, R - sh, a0), P(xo, R - sh, a1), P(xo - side * sh, R, a1), side * 0.7, (s0 + s1) * 0.35, (c0 + c1) * 0.35, 0x1d1e21);
      o.quad(P(xi + side * sh, R, a0), P(xi, R - sh, a0), P(xi, R - sh, a1), P(xi + side * sh, R, a1), -side * 0.7, (s0 + s1) * 0.35, (c0 + c1) * 0.35, 0x1d1e21);
      // side wall, and the inner face
      o.quad(P(xo, R - sh, a0), P(xo, rr, a0), P(xo, rr, a1), P(xo, R - sh, a1), side, 0, 0, 0x202124);
      o.tri([xi, cy, cz], P(xi, R - sh, a0), P(xi, R - sh, a1), -side, 0, 0, 0x111214);
      // the rim: a lip, then a dark dish
      const xd = xo - side * 0.035;
      o.quad(P(xo, rr, a0), P(xd, rr * 0.9, a0), P(xd, rr * 0.9, a1), P(xo, rr, a1), side * 0.5, -(s0 + s1) * 0.4, -(c0 + c1) * 0.4, RIM[style]);
      o.tri([xd, cy, cz], P(xd, rr * 0.9, a0), P(xd, rr * 0.9, a1), side, 0, 0, style === 'steel' || style === 'cap' || style === 'truck' ? RIM[style] : 0x1c1d20);
    } else {
      o.tri([xo, cy, cz], P(xo, R, a0), P(xo, R, a1), side, 0, 0, 0x202124);
      o.tri([xi, cy, cz], P(xi, R, a0), P(xi, R, a1), -side, 0, 0, 0x111214);
      const xr = xo + side * 0.004;
      o.tri([xr, cy, cz], P(xr, rr, a0), P(xr, rr, a1), side, 0, 0, RIM[style]);
    }
  }
  // what is seen in the rim
  const xf = fine ? xo - side * 0.004 : xo + side * 0.009;
  const light = RIM[style];
  if (style === 'alloy' || style === 'multi' || style === 'aero') {
    const m = style === 'multi' ? 9 : 5;
    const half = style === 'multi' ? 0.19 : style === 'aero' ? 0.52 : 0.4;
    for (let k = 0; k < m; k++) {
      const a = (k / m) * Math.PI * 2 + 0.3;
      if (fine) {
        // spokes over the dark dish
        const b = a + Math.PI / m;
        const wd = style === 'multi' ? 0.11 : style === 'aero' ? 0.34 : 0.2;
        o.quad(P(xf, rr * 0.16, b - 0.5), P(xf, rr * 0.93, b - wd), P(xf, rr * 0.93, b + wd * (style === 'aero' ? 0.2 : 1)), P(xf, rr * 0.16, b + 0.5), side, 0, 0, light);
      } else {
        // dark windows in the bright disc
        o.tri(P(xf, rr * 0.3, a), P(xf, rr * 0.9, a - half), P(xf, rr * 0.9, a + half * (style === 'aero' ? 0.25 : 1)), side, 0, 0, 0x1a1b1e);
      }
    }
    if (fine) for (let k = 0; k < 6; k++) o.tri([xf + side * 0.004, cy, cz], P(xf + side * 0.004, rr * 0.2, (k / 6) * 6.2832), P(xf + side * 0.004, rr * 0.2, ((k + 1) / 6) * 6.2832), side, 0, 0, 0x8d9197);
  } else {
    // a pressed steel wheel or a plastic cover: small holes round the edge, a cap in the middle
    const m = style === 'truck' ? 6 : 8;
    for (let k = 0; k < m; k++) {
      const a = (k / m) * Math.PI * 2 + 0.2;
      o.tri(P(xf, rr * 0.62, a), P(xf, rr * 0.86, a - 0.17), P(xf, rr * 0.86, a + 0.17), side, 0, 0, 0x26272a);
    }
    const hub = style === 'steel' ? 0xc9ccd0 : style === 'truck' ? 0x55585c : 0x9a9ea3;
    for (let k = 0; k < 6; k++) o.tri([xf + side * 0.003, cy, cz], P(xf + side * 0.003, rr * (style === 'truck' ? 0.42 : 0.26), (k / 6) * 6.2832), P(xf + side * 0.003, rr * (style === 'truck' ? 0.42 : 0.26), ((k + 1) / 6) * 6.2832), side, 0, 0, hub);
  }
}

/** Merge equal corners and number them, so the mesh is sent to the graphics card once. */
function weld(o: Out): { pos: Float32Array; nor: Float32Array; uv: Float32Array; base: Float32Array; paint: Uint8Array; plate: Uint8Array; index: Uint16Array } {
  const n = o.p.length / 3;
  const map = new Map<string, number>();
  const idx = new Uint16Array(n);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], base: number[] = [], paint: number[] = [], plate: number[] = [];
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(o.p[i * 3] * 5000)},${Math.round(o.p[i * 3 + 1] * 5000)},${Math.round(o.p[i * 3 + 2] * 5000)},${Math.round(o.n[i * 3] * 60)},${Math.round(o.n[i * 3 + 1] * 60)},${Math.round(o.n[i * 3 + 2] * 60)},${Math.round(o.c[i * 3] * 500)},${Math.round(o.c[i * 3 + 1] * 500)},${Math.round(o.c[i * 3 + 2] * 500)},${o.pf[i]},${Math.round(o.uv[i * 2] * 2048)},${Math.round(o.uv[i * 2 + 1] * 2048)}`;
    let k = map.get(key);
    if (k === undefined) {
      k = pos.length / 3;
      map.set(key, k);
      pos.push(o.p[i * 3], o.p[i * 3 + 1], o.p[i * 3 + 2]);
      nor.push(o.n[i * 3], o.n[i * 3 + 1], o.n[i * 3 + 2]);
      uv.push(o.uv[i * 2], o.uv[i * 2 + 1]);
      base.push(o.c[i * 3], o.c[i * 3 + 1], o.c[i * 3 + 2]);
      paint.push(o.pf[i]);
      plate.push(o.pl[i]);
    }
    idx[i] = k;
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), base: new Float32Array(base), paint: new Uint8Array(paint), plate: new Uint8Array(plate), index: idx };
}

/** One wheel of radius 1, for the wheels that turn: scaled to size where it is used. */
export function wheelTemplate(style: WheelStyle, w: number, side: number): { pos: Float32Array; nor: Float32Array; uv: Float32Array; base: Float32Array; index: Uint16Array } {
  const o = new Out();
  // built at a real size so the details keep their proportions, then brought to radius 1
  const R = 0.32;
  wheelInto(o, 0, 0, 0, R, w, side, style, true);
  for (let i = 0; i < o.p.length; i += 3) { o.p[i + 1] /= R; o.p[i + 2] /= R; }
  const m = weld(o);
  return { pos: m.pos, nor: m.nor, uv: m.uv, base: m.base, index: m.index };
}

// ---- the body ------------------------------------------------------------------------------------

export function buildTemplate(src: Spec, len: number, wid: number, hgt: number, wheelR: number, opt: BuildOpt): Template {
  const s = fit(src, len / src.L, wid / src.W, hgt / src.H);
  const kr = wheelR / src.R;
  const L = s.L, hW = s.W / 2, H = s.H;
  const zOf = (f: number): number => L / 2 - f;
  const inAny = (r: V2[] | undefined, f: number): boolean => !!r && r.some((q) => f > q[0] && f < q[1]);

  const half = (f: number): number => (s.plan ? hW * at(s.plan, f) : hW * Math.min(corner(f / s.nose[1], s.nose[0], s.nose[2]), corner((L - f) / s.tail[1], s.tail[0], s.tail[2])));

  /** Half a cross-section, from the edge of the floor up to the middle of the roof: 9 points. */
  const ring = (f: number, X: number[], Y: number[]): void => {
    const yT = at(s.top, f);
    const yB = Math.min(at(s.bot, f), yT - 0.12);
    const hw = half(f);
    const tall = clamp01((yT - yB) / 0.4);
    const crown = s.crown * tall, edge = s.edge * tall;
    const yI = yT - crown;
    const yE = yI - edge;
    const yS = Math.min(at(s.belt, f), yE - 0.012);
    const yW = Math.min(s.waist, yB + (yS - yB) * 0.72);
    const yR = yB + Math.min(0.07, (yW - yB) * 0.45);
    const xS = hw - s.sh * clamp01((yS - yW) / 0.18);
    const xE = xS - s.tumble * (yE - yS) - (s.inset ? at(s.inset, f) : 0);
    const xI = Math.max(xE - s.rail, xE * 0.55);
    X[0] = hw - 0.075; Y[0] = yB;
    X[1] = hw - 0.012; Y[1] = yR;
    X[2] = hw; Y[2] = yW;
    X[3] = xS; Y[3] = yS;
    X[4] = xE; Y[4] = yE;
    X[5] = xE - (xE - xI) * 0.3; Y[5] = yE + edge * 0.68;
    X[6] = xI; Y[6] = yI;
    X[7] = xI * 0.5; Y[7] = yI + crown * 0.72;
    X[8] = 0; Y[8] = yT;
  };
  const tX: number[] = new Array(9), tY: number[] = new Array(9);
  /** How far out the body side is at a height, between the sill and the roof edge. */
  const sideX = (f: number, y: number): number => {
    ring(f, tX, tY);
    for (let k = 1; k < 4; k++) if (y <= tY[k + 1]) return lerp(tX[k], tX[k + 1], clamp01((y - tY[k]) / Math.max(1e-5, tY[k + 1] - tY[k])));
    return tX[4];
  };
  const shoulderY = (f: number): number => { ring(f, tX, tY); return tY[3]; };
  const edgeY = (f: number): number => { ring(f, tX, tY); return tY[4]; };

  // ---- where the cross-sections stand ----
  const raw: number[] = [0, L];
  for (const pl of [s.top, s.bot, s.belt]) for (const p of pl) raw.push(p[0]);
  if (s.plan) for (const p of s.plan) raw.push(p[0]);
  for (const c of s.cuts ?? []) raw.push(c);
  raw.sort((a, b) => a - b);
  const fs: number[] = [];
  for (const f of raw) if (f > -1e-6 && f < L + 1e-6 && (!fs.length || f - fs[fs.length - 1] > 0.008)) fs.push(f);
  const snap = (f: number): number => {
    let best = -1;
    for (let i = 0; i < fs.length; i++) if (Math.abs(fs[i] - f) < 0.055 && (best < 0 || Math.abs(fs[i] - f) < Math.abs(fs[best] - f))) best = i;
    if (best >= 0) return fs[best];
    fs.push(f);
    fs.sort((a, b) => a - b);
    return f;
  };
  interface Arch { f0: number; f1: number; r: number; w: number; fa: number }
  const arches: Arch[] = [];
  const axles: AxleOut[] = [];
  for (const a of s.axles) {
    const r = (a.r ?? s.R) * kr;
    const w = a.w ?? Math.max(0.14, Math.min(0.3, r * 0.64));
    if (a.arch !== false) {
      const ha = r + 0.07;
      arches.push({ f0: snap(a.f - ha), f1: snap(a.f + ha), r, w, fa: a.f });
    }
  }
  const ns = fs.length;
  const RX: number[][] = [], RY: number[][] = [];
  for (let i = 0; i < ns; i++) {
    const X: number[] = new Array(9), Y: number[] = new Array(9);
    ring(fs[i], X, Y);
    RX.push(X);
    RY.push(Y);
  }
  const pt = (i: number, j: number): V3 => (j <= 8 ? [RX[i][j], RY[i][j], zOf(fs[i])] : [-RX[i][16 - j], RY[i][16 - j], zOf(fs[i])]);

  // ---- the skin: triangles with a colour and a group (0 paint, 1 glass, 2 hidden dark parts) ----
  const sp: number[] = [];
  const sc: Col[] = [];
  const sg: number[] = [];
  const tri = (a: V3, b: V3, c: V3, col: Col, grp: number): void => {
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (nx * nx + ny * ny + nz * nz < 1e-14) return;
    sp.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    sc.push(col);
    sg.push(grp);
  };
  /** like `tri`, turned to face the way the hint points */
  const triH = (a: V3, b: V3, c: V3, hx: number, hy: number, hz: number, col: Col, grp: number): void => {
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (nx * hx + ny * hy + nz * hz < 0) tri(a, c, b, col, grp);
    else tri(a, b, c, col, grp);
  };
  const d2 = (a: V3, b: V3): number => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const quad = (a: V3, b: V3, c: V3, d: V3, col: Col, grp: number): void => {
    if (d2(a, c) <= d2(b, d)) { tri(a, b, c, col, grp); tri(a, c, d, col, grp); } else { tri(a, b, d, col, grp); tri(b, c, d, col, grp); }
  };

  const sill = s.sill ?? tint(0.6);
  for (let i = 0; i < ns - 1; i++) {
    const fm = (fs[i] + fs[i + 1]) / 2;
    const inArch = arches.some((a) => fm > a.f0 && fm < a.f1);
    const glass = (!!s.ws && fm > s.ws[0] && fm < s.ws[1]) || (!!s.rw && fm > s.rw[0] && fm < s.rw[1]) || inAny(s.lidGlass, fm);
    const dark = inAny(s.lidDark, fm);
    const zone = s.zones?.find((q) => fm > q.f[0] && fm < q.f[1]);
    for (let j = 0; j < 17; j++) {
      const hs = j < 8 ? j : j < 16 ? 15 - j : -1;
      if (inArch && (hs === 0 || hs === 1)) continue;
      let col: Col = zone ? zone.c : PAINT, grp = 0;
      if (hs < 0) { col = UNDER; grp = 2; }
      else if (hs === 0) col = sill;
      else if (hs >= 6) {
        if (glass) { col = GLASS; grp = 1; } else if (dark) { col = 0x1d1e20; grp = 2; }
      }
      const jn = (j + 1) % 17;
      quad(pt(i, j), pt(i + 1, j), pt(i + 1, jn), pt(i, jn), col, grp);
    }
  }
  for (let j = 1; j < 16; j++) {
    tri(pt(0, 0), pt(0, j), pt(0, j + 1), s.capF ?? PAINT, 0);
    tri(pt(ns - 1, 0), pt(ns - 1, j + 1), pt(ns - 1, j), s.capR ?? PAINT, 0);
  }

  // wheel openings: the side is filled round an arch, with a dark box behind it
  const lips: [V3, V3, V3, V3, number][] = [];
  for (const a of arches) {
    const i0 = fs.indexOf(a.f0), i1 = fs.indexOf(a.f1);
    const top = 2 * a.r + 0.045 + a.r * 0.06;
    let xmin = Infinity;
    for (let i = i0; i <= i1; i++) xmin = Math.min(xmin, RX[i][1]);
    const xw = xmin - 0.03 - a.w / 2;
    axles.push({ z: zOf(a.fa), x: xw, r: a.r, w: a.w });
    for (const sgn of [1, -1]) {
      const nA = 8;
      const arc: V3[] = [];
      for (let k = 0; k <= nA; k++) {
        const th = (Math.PI * k) / nA;
        const f = k === 0 ? a.f0 : k === nA ? a.f1 : (a.f0 + a.f1) / 2 - ((a.f1 - a.f0) / 2) * Math.cos(th);
        ring(f, tX, tY);
        if (k === 0 || k === nA) { arc.push([sgn * tX[1], tY[1], zOf(f)]); continue; }
        const b = lerp(RY[i0][1], RY[i1][1], (f - a.f0) / (a.f1 - a.f0));
        const y = Math.min(b + (top - b) * Math.pow(Math.sin(th), 0.85), tY[2] - 0.012);
        arc.push([sgn * lerp(tX[1], tX[2], clamp01((y - tY[1]) / (tY[2] - tY[1]))), y, zOf(f)]);
      }
      const up: V3[] = [];
      for (let i = i0; i <= i1; i++) up.push([sgn * RX[i][2], RY[i][2], zOf(fs[i])]);
      // fill between the arch and the widest line, always taking the shorter of the two possible cuts
      const fillCol = PAINT;
      let ai = 0, ti = 0;
      while (ai < arc.length - 1 || ti < up.length - 1) {
        const da = ai < arc.length - 1 ? d2(arc[ai + 1], up[ti]) : Infinity;
        const dt = ti < up.length - 1 ? d2(arc[ai], up[ti + 1]) : Infinity;
        if (da <= dt) { triH(arc[ai], arc[ai + 1], up[ti], sgn, 0, 0, fillCol, 0); ai++; } else { triH(arc[ai], up[ti + 1], up[ti], sgn, 0, 0, fillCol, 0); ti++; }
      }
      if (s.archCol !== undefined) {
        // a plastic lip round the opening
        const cz = zOf((a.f0 + a.f1) / 2), cy = (RY[i0][1] + RY[i1][1]) / 2;
        const grow = (p: V3): V3 => {
          const dz = p[2] - cz, dy = p[1] - cy, l = Math.hypot(dz, dy) || 1;
          return [p[0] + sgn * 0.006, p[1] + (dy / l) * 0.055, p[2] + (dz / l) * 0.055];
        };
        for (let k = 0; k < nA; k++) {
          const p0: V3 = [arc[k][0] + sgn * 0.006, arc[k][1], arc[k][2]], p1: V3 = [arc[k + 1][0] + sgn * 0.006, arc[k + 1][1], arc[k + 1][2]];
          lips.push([p0, p1, grow(arc[k + 1]), grow(arc[k]), sgn]);
        }
      }
      // the box
      const xin = sgn * (xmin - a.w - 0.1);
      const z0 = zOf(a.f0), z1 = zOf(a.f1);
      const yl = Math.min(RY[i0][0], RY[i1][0]) - 0.02, yh = top + 0.03;
      const x0 = sgn * sideX(a.f0, yh), x1 = sgn * sideX(a.f1, yh);
      triH([xin, yl, z0 + 0.05], [xin, yl, z1 - 0.05], [xin, yh, z1 - 0.05], sgn, 0, 0, WELL, 2);
      triH([xin, yl, z0 + 0.05], [xin, yh, z1 - 0.05], [xin, yh, z0 + 0.05], sgn, 0, 0, WELL, 2);
      triH([xin, yl, z0], [x0, yl, z0], [x0, yh, z0], 0, 0, -1, WELL, 2);
      triH([xin, yl, z0], [x0, yh, z0], [xin, yh, z0], 0, 0, -1, WELL, 2);
      triH([xin, yl, z1], [x1, yl, z1], [x1, yh, z1], 0, 0, 1, WELL, 2);
      triH([xin, yl, z1], [x1, yh, z1], [xin, yh, z1], 0, 0, 1, WELL, 2);
      triH([xin, yh, z0], [x0, yh, z0], [x1, yh, z1], 0, -1, 0, WELL, 2);
      triH([xin, yh, z0], [x1, yh, z1], [xin, yh, z1], 0, -1, 0, WELL, 2);
    }
  }
  // wheels that stand outside the body (a tractor)
  for (const a of s.axles) {
    if (a.arch !== false) continue;
    const r = (a.r ?? s.R) * kr;
    axles.push({ z: zOf(a.f), x: a.x ?? hW, r, w: a.w ?? r * 0.6 });
  }

  // ---- smooth shading with hard edges where the surface turns sharply ----
  const nt = sg.length;
  const fn = new Float32Array(nt * 3); // unit face normals
  const fa = new Float32Array(nt); // areas
  for (let t = 0; t < nt; t++) {
    const o = t * 9;
    const ux = sp[o + 3] - sp[o], uy = sp[o + 4] - sp[o + 1], uz = sp[o + 5] - sp[o + 2];
    const vx = sp[o + 6] - sp[o], vy = sp[o + 7] - sp[o + 1], vz = sp[o + 8] - sp[o + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    fn[t * 3] = nx / l; fn[t * 3 + 1] = ny / l; fn[t * 3 + 2] = nz / l;
    fa[t] = l;
  }
  const at3 = new Map<string, number[]>();
  const keys: string[] = new Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    for (let c = 0; c < 3; c++) {
      const o = t * 9 + c * 3;
      const key = `${Math.round(sp[o] * 4000)},${Math.round(sp[o + 1] * 4000)},${Math.round(sp[o + 2] * 4000)}`;
      keys[t * 3 + c] = key;
      const list = at3.get(key);
      if (list) list.push(t); else at3.set(key, [t]);
    }
  }
  const COS = Math.cos((44 * Math.PI) / 180);
  const sn = new Float32Array(nt * 9);
  for (let t = 0; t < nt; t++) {
    for (let c = 0; c < 3; c++) {
      let nx = 0, ny = 0, nz = 0;
      for (const o of at3.get(keys[t * 3 + c])!) {
        if (sg[o] !== sg[t]) continue;
        const d = fn[o * 3] * fn[t * 3] + fn[o * 3 + 1] * fn[t * 3 + 1] + fn[o * 3 + 2] * fn[t * 3 + 2];
        if (d < COS) continue;
        nx += fn[o * 3] * fa[o]; ny += fn[o * 3 + 1] * fa[o]; nz += fn[o * 3 + 2] * fa[o];
      }
      const l = Math.hypot(nx, ny, nz) || 1;
      sn[t * 9 + c * 3] = nx / l; sn[t * 9 + c * 3 + 1] = ny / l; sn[t * 9 + c * 3 + 2] = nz / l;
    }
  }

  const out = new Out();
  out.H = H;
  out.g0 = s.waist + 0.2;
  for (let t = 0; t < nt; t++) for (let c = 0; c < 3; c++) {
    const o = t * 9 + c * 3;
    out.put(sp[o], sp[o + 1], sp[o + 2], sn[o], sn[o + 1], sn[o + 2], sc[t]);
  }

  // ---- patches laid on the skin ----
  const lamps = { indL: [] as number[], indR: [] as number[], brake: [] as number[] };
  const t2 = [0, 0, 0, 0, 0, 0];
  const lay = (view: 'F' | 'R' | 'S', sgn: number, poly: V2[], col: Col, layer: number, lamp: 'ind' | 'brake' | undefined, fr: V2 | undefined, up: boolean): void => {
    if (area2(poly) < 0) poly = [...poly].reverse();
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of poly) { u0 = Math.min(u0, p[0]); u1 = Math.max(u1, p[0]); v0 = Math.min(v0, p[1]); v1 = Math.max(v1, p[1]); }
    const lift = 0.004 * layer;
    for (let t = 0; t < nt; t++) {
      if (sg[t] !== 0) continue;
      const nx = fn[t * 3], ny = fn[t * 3 + 1], nz = fn[t * 3 + 2];
      const facing = view === 'F' ? nz : view === 'R' ? -nz : nx * sgn;
      if (facing < 0.05 || (!up && ny > 0.86)) continue;
      const o = t * 9;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity, fc = 0;
      for (let c = 0; c < 3; c++) {
        const u = view === 'S' ? L / 2 - sp[o + c * 3 + 2] : sp[o + c * 3];
        const v = sp[o + c * 3 + 1];
        t2[c * 2] = u; t2[c * 2 + 1] = v;
        a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v);
        fc += (L / 2 - sp[o + c * 3 + 2]) / 3;
      }
      if (a1 < u0 || a0 > u1 || b1 < v0 || b0 > v1) continue;
      if (fr && (fc < fr[0] || fc > fr[1])) continue;
      const den = (t2[3] - t2[5]) * (t2[0] - t2[4]) + (t2[4] - t2[2]) * (t2[1] - t2[5]);
      if (Math.abs(den) < 1e-9) continue;
      const pts = clip(t2.slice(), poly);
      const m = pts.length / 2;
      if (m < 3) continue;
      const P: number[] = [], Nn: number[] = [];
      for (let k = 0; k < m; k++) {
        const u = pts[k * 2], v = pts[k * 2 + 1];
        const w0 = ((t2[3] - t2[5]) * (u - t2[4]) + (t2[4] - t2[2]) * (v - t2[5])) / den;
        const w1 = ((t2[5] - t2[1]) * (u - t2[4]) + (t2[0] - t2[4]) * (v - t2[5])) / den;
        const w2 = 1 - w0 - w1;
        let ax = sn[o] * w0 + sn[o + 3] * w1 + sn[o + 6] * w2;
        let ay = sn[o + 1] * w0 + sn[o + 4] * w1 + sn[o + 7] * w2;
        let az = sn[o + 2] * w0 + sn[o + 5] * w1 + sn[o + 8] * w2;
        const l = Math.hypot(ax, ay, az) || 1;
        ax /= l; ay /= l; az /= l;
        P.push(sp[o] * w0 + sp[o + 3] * w1 + sp[o + 6] * w2 + ax * lift, sp[o + 1] * w0 + sp[o + 4] * w1 + sp[o + 7] * w2 + ay * lift, sp[o + 2] * w0 + sp[o + 5] * w1 + sp[o + 8] * w2 + az * lift);
        Nn.push(ax, ay, az);
      }
      for (let k = 1; k < m - 1; k++) {
        let i1 = k, i2 = k + 1;
        const ex = P[i1 * 3] - P[0], ey = P[i1 * 3 + 1] - P[1], ez = P[i1 * 3 + 2] - P[2];
        const gx = P[i2 * 3] - P[0], gy = P[i2 * 3 + 1] - P[1], gz = P[i2 * 3 + 2] - P[2];
        const cx = ey * gz - ez * gy, cy = ez * gx - ex * gz, cz = ex * gy - ey * gx;
        if (cx * cx + cy * cy + cz * cz < 1e-13) continue;
        if (cx * nx + cy * ny + cz * nz < 0) { i1 = k + 1; i2 = k; }
        for (const q of [0, i1, i2]) out.put(P[q * 3], P[q * 3 + 1], P[q * 3 + 2], Nn[q * 3], Nn[q * 3 + 1], Nn[q * 3 + 2], col);
        if (lamp) {
          const list = lamp === 'brake' ? lamps.brake : (P[0] + P[i1 * 3] + P[i2 * 3] > 0 ? lamps.indL : lamps.indR);
          for (const q of [0, i1, i2]) list.push(P[q * 3] + Nn[q * 3] * 0.006, P[q * 3 + 1] + Nn[q * 3 + 1] * 0.006, P[q * 3 + 2] + Nn[q * 3 + 2] * 0.006);
        }
      }
    }
  };
  const decal = (d: Decal): void => {
    const layer = d.l ?? 1;
    for (const piece of slabs(d.p)) {
      if (d.v === 'S') {
        if (d.side !== -1) lay('S', 1, piece, d.c, layer, d.lamp, d.fr, !!d.up);
        if (d.side !== 1) lay('S', -1, piece, d.c, layer, d.lamp, d.fr, !!d.up);
      } else {
        lay(d.v, 1, piece, d.c, layer, d.lamp, d.fr, !!d.up);
        if (!d.one) lay(d.v, 1, piece.map(([x, y]) => [-x, y] as V2), d.c, layer, d.lamp, d.fr, !!d.up);
      }
    }
  };

  // side glass: between the shoulder and the roof edge, whatever shape those take
  for (const w of s.wins) {
    const gb = w.bot ?? 0.012, gt = w.top ?? 0.035;
    const lo = (f: number): number => shoulderY(f) + gb;
    const hi = (f: number): number => Math.max(edgeY(f) - gt, lo(f));
    const poly: V2[] = [];
    const [fb0, ft0, ft1, fb1] = w.f;
    poly.push([fb0, lo(fb0)]);
    for (const f of fs) if (f > fb0 + 0.01 && f < fb1 - 0.01) poly.push([f, lo(f)]);
    poly.push([fb1, lo(fb1)]);
    poly.push([ft1, hi(ft1)]);
    for (let i = fs.length - 1; i >= 0; i--) if (fs[i] > ft0 + 0.01 && fs[i] < ft1 - 0.01) poly.push([fs[i], hi(fs[i])]);
    poly.push([ft0, hi(ft0)]);
    decal({ v: 'S', p: poly, c: w.c ?? GLASS, l: 1, side: w.side });
  }
  for (const f of s.doors) {
    ring(f, tX, tY);
    decal({ v: 'S', p: [[f - 0.008, tY[1] + 0.015], [f + 0.008, tY[1] + 0.015], [f + 0.008, tY[3] + 0.004], [f - 0.008, tY[3] + 0.004]], c: tint(0.42), l: 1 });
  }
  if (opt.stripe !== undefined) {
    const y0 = s.stripe ? s.stripe[0] : s.waist + 0.03, y1 = s.stripe ? s.stripe[1] : s.waist + 0.17;
    decal({ v: 'S', p: [[L * 0.08, y0], [L * 0.94, y0], [L * 0.94, y1], [L * 0.08, y1]], c: opt.stripe, l: 2 });
  }
  for (const d of s.decals) decal(d);

  // ---- parts that stand off the body ----
  for (const [a, b, c, d, sgn] of lips) out.quad(a, b, c, d, sgn, 0, 0, s.archCol ?? PAINT);
  const hCol = s.handleCol ?? tint(0.82);
  for (const [f, y] of s.handles) {
    for (const sgn of [1, -1]) {
      const x = sideX(f, y);
      const xa = sgn * (x - 0.004), xb = sgn * (x + 0.022);
      out.box(Math.min(xa, xb), y - 0.013, zOf(f + 0.08), Math.max(xa, xb), y + 0.013, zOf(f - 0.08), hCol, sgn > 0 ? 'xzZ' : 'XzZ');
    }
  }
  if (s.mirror) {
    const [f, y] = s.mirror;
    for (const sgn of [1, -1]) {
      const x = sideX(f, y) - 0.02;
      const xa = sgn * x, xb = sgn * (x + 0.16);
      out.box(Math.min(xa, xb), y, zOf(f + 0.07), Math.max(xa, xb), y + 0.1, zOf(f - 0.02), s.mirrorCol ?? PAINT, sgn > 0 ? 'x' : 'X', 0x39424c);
    }
  }
  for (const b of s.boxes ?? []) {
    out.box(b.x[0], b.y[0], zOf(b.f[1]), b.x[1], b.y[1], zOf(b.f[0]), b.c);
    if (b.both) out.box(-b.x[1], b.y[0], zOf(b.f[1]), -b.x[0], b.y[1], zOf(b.f[0]), b.c);
  }

  /** Where a ray along the car's length at (x, y) meets the painted skin: the foremost or rearmost point. */
  const hitZ = (x: number, y: number, front: boolean): number | null => {
    let best: number | null = null;
    for (let t = 0; t < nt; t++) {
      if (sg[t] !== 0) continue;
      const o = t * 9;
      const den = (sp[o + 4] - sp[o + 7]) * (sp[o] - sp[o + 6]) + (sp[o + 6] - sp[o + 3]) * (sp[o + 1] - sp[o + 7]);
      if (Math.abs(den) < 1e-10) continue;
      const w0 = ((sp[o + 4] - sp[o + 7]) * (x - sp[o + 6]) + (sp[o + 6] - sp[o + 3]) * (y - sp[o + 7])) / den;
      const w1 = ((sp[o + 7] - sp[o + 1]) * (x - sp[o + 6]) + (sp[o] - sp[o + 6]) * (y - sp[o + 7])) / den;
      const w2 = 1 - w0 - w1;
      if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
      const z = sp[o + 2] * w0 + sp[o + 5] * w1 + sp[o + 8] * w2;
      if (best === null || (front ? z > best : z < best)) best = z;
    }
    return best;
  };
  const plate = (y: number, front: boolean): void => {
    const pw = 0.26, ph = 0.058;
    let zt: number | null = null, zb: number | null = null;
    for (const x of [-pw * 0.9, 0, pw * 0.9]) {
      const a = hitZ(x, y + ph, front), b = hitZ(x, y - ph, front);
      if (a !== null && (zt === null || (front ? a > zt : a < zt))) zt = a;
      if (b !== null && (zb === null || (front ? b > zb : b < zb))) zb = b;
    }
    if (zt === null || zb === null) return;
    // upright, at the point that sticks out most
    const za = (front ? Math.max(zt, zb) : Math.min(zt, zb)) + (front ? 0.012 : -0.012), zc = za;
    const dir = front ? 1 : -1;
    // as it is read: from the front the car's left is on the reader's right
    const xl = front ? -pw : pw, xr = front ? pw : -pw;
    out.label([xl, y - ph, zc], [xr, y - ph, zc], [xr, y + ph, za], [xl, y + ph, za], 0, 0, dir, 0xffffff, PLATE0, 1);
    // a dark frame behind it hides the gap to a curved bumper
    out.box(-pw - 0.012, y - ph - 0.012, front ? zc - 0.06 : zc + 0.003, pw + 0.012, y + ph + 0.012, front ? zc - 0.003 : zc + 0.06, 0x15161a, front ? 'z' : 'Z');
  };
  if (s.plateF !== null) plate(s.plateF, true);
  if (s.plateR !== null) plate(s.plateR, false);

  const barY = at(s.top, s.bar);
  if (opt.barBase) out.box(-hW * 0.5, barY - 0.03, zOf(s.bar + 0.13), hW * 0.5, barY + 0.045, zOf(s.bar - 0.13), 0x24262a);
  if (opt.taxi) {
    const z0 = zOf(s.bar + 0.07), z1 = zOf(s.bar - 0.07), y0 = barY - 0.03, y1 = barY + 0.14;
    out.box(-0.24, y0, z0, 0.24, y1, z1, 0xf2c318, 'zZ');
    if (opt.taxiText) {
      out.label([-0.24, y0, z1], [0.24, y0, z1], [0.24, y1, z1], [-0.24, y1, z1], 0, 0, 1, 0xf2c318, opt.taxiText);
      out.label([0.24, y0, z0], [-0.24, y0, z0], [-0.24, y1, z0], [0.24, y1, z0], 0, 0, -1, 0xf2c318, opt.taxiText);
    }
  }
  // the sticker and the lettering go on the doors, between the wheel openings
  let d0 = L * 0.28, d1 = L * 0.72;
  if (arches.length >= 2) { d0 = arches[0].f1 + 0.06; d1 = arches[arches.length - 1].f0 - 0.06; }
  const dm = (d0 + d1) / 2;
  const doorTop = shoulderY(dm);
  const doorBot = at(s.bot, dm) + 0.1;
  const door = { z: zOf(dm), y: lerp(doorBot, doorTop, 0.52), x: Math.max(sideX(dm, s.waist), sideX(d0, s.waist), sideX(d1, s.waist)), len: d1 - d0, hgt: doorTop - doorBot };
  if (opt.sideText) {
    const tw = Math.min(0.9, door.len * 0.5), th = (tw * 48) / 164;
    const y0 = (opt.stripe !== undefined ? (s.stripe ? s.stripe[0] : s.waist + 0.03) : door.y) - th - 0.03;
    for (const sgn of [1, -1]) {
      const fa0 = dm - (sgn * tw) / 2, fa1 = dm + (sgn * tw) / 2;
      // on the left side the text runs towards the tail, on the right towards the nose
      const x = sgn * (Math.max(sideX(fa0, y0), sideX(fa1, y0), sideX(dm, y0 + th)) + 0.008);
      out.label([x, y0, zOf(fa0)], [x, y0, zOf(fa1)], [x, y0 + th, zOf(fa1)], [x, y0 + th, zOf(fa0)], sgn, 0, 0, PAINT, opt.sideText);
    }
  }

  if (opt.wheels) for (const a of axles) for (const sgn of [1, -1]) wheelInto(out, sgn * a.x, a.r, a.z, a.r, a.w, sgn, s.wheel, false);

  const m = weld(out);
  const zs = axles.map((a) => a.z);
  return {
    ...m,
    tris: m.index.length / 3,
    lamps: { indL: new Float32Array(lamps.indL), indR: new Float32Array(lamps.indR), brake: new Float32Array(lamps.brake) },
    axles,
    wheelbase: zs.length >= 2 ? Math.max(...zs) - Math.min(...zs) : L * 0.58,
    wheel: s.wheel,
    door,
    barY,
    barZ: zOf(s.bar),
    barW: Math.min(hW * 0.9, sideX(s.bar, at(s.top, s.bar) - 0.1) * 1.0),
  };
}
