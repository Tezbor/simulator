// The building kit: a set of mesh builders and the shapes landmarks, houses and street furniture are
// made of. A model is drawn round its own origin and then merged into the city turned and moved,
// so none of it depends on where it stands.
import * as THREE from 'three';
import { KIND, groundMaterial, kinds, paintMaterial, wallMaterial } from '../engine/surface';
import { Builder } from '../engine/geo';
import type { PaintAtlas, Strip, StripName, UV, WallAtlas } from '../engine/atlas';

/** A strip of facade and how many metres of wall it covers; `true` stretches one copy over that height. */
export type Row = [Strip, number, boolean?];

/**
 * Flat shadows on the ground. Every vertex remembers how high above the ground the thing casting
 * it is, and the shader slides it away from the sun by that much, so shadows follow the day.
 */
export class Shade {
  pos: number[] = [];
  lift: number[] = [];
  uv: number[] = [];
  idx: number[] = [];

  private v(x: number, z: number, lift: number, u = 0.5, w = 0.5): number {
    this.pos.push(x, 0, z);
    this.lift.push(lift);
    this.uv.push(u, w);
    return this.pos.length / 3 - 1;
  }

  /** A prism standing on the outline `pts` (x, z, x, z, …) from height h0 up to h1. */
  prism(pts: number[], h1: number, h0 = 0): void {
    const n = pts.length / 2;
    for (const h of h0 > 0 ? [h1, h0] : [h1]) {
      const a = this.v(pts[0], pts[1], h);
      let prev = this.v(pts[2], pts[3], h);
      for (let i = 2; i < n; i++) {
        const cur = this.v(pts[i * 2], pts[i * 2 + 1], h);
        this.idx.push(a, prev, cur);
        prev = cur;
      }
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = this.v(pts[i * 2], pts[i * 2 + 1], h0);
      const b = this.v(pts[j * 2], pts[j * 2 + 1], h0);
      const c = this.v(pts[j * 2], pts[j * 2 + 1], h1);
      const d = this.v(pts[i * 2], pts[i * 2 + 1], h1);
      this.idx.push(a, b, c, a, c, d);
    }
  }

  box(x0: number, z0: number, x1: number, z1: number, h1: number, h0 = 0): void {
    this.prism([x0, z0, x1, z0, x1, z1, x0, z1], h1, h0);
  }

  round(x: number, z: number, r: number, h1: number, h0 = 0, seg = 8): void {
    const pts: number[] = [];
    for (let j = 0; j < seg; j++) pts.push(x + Math.cos((j / seg) * Math.PI * 2) * r, z + Math.sin((j / seg) * Math.PI * 2) * r);
    this.prism(pts, h1, h0);
  }

  /** A round blot cast from height h: the crown of a tree. */
  blob(x: number, z: number, r: number, h: number): void {
    const a = this.v(x - r, z - r, h, 0, 0), b = this.v(x + r, z - r, h, 1, 0), c = this.v(x + r, z + r, h, 1, 1), d = this.v(x - r, z + r, h, 0, 1);
    this.idx.push(a, b, c, a, c, d);
  }

  merge(s: Shade, x: number, z: number, rot: number): void {
    const n0 = this.pos.length / 3;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    for (let i = 0; i < s.pos.length; i += 3) this.pos.push(x + s.pos[i] * cs + s.pos[i + 2] * sn, 0, z - s.pos[i] * sn + s.pos[i + 2] * cs);
    for (const l of s.lift) this.lift.push(l);
    for (const u of s.uv) this.uv.push(u);
    for (const i of s.idx) this.idx.push(i + n0);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('lift', new THREE.Float32BufferAttribute(this.lift, 1));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    return g;
  }
}

function mergeBuilder(dst: Builder, src: Builder, x: number, y: number, z: number, rot: number): void {
  const n0 = dst.pos.length / 3;
  const cs = Math.cos(rot), sn = Math.sin(rot);
  for (let i = 0; i < src.pos.length; i += 3) {
    dst.pos.push(x + src.pos[i] * cs + src.pos[i + 2] * sn, y + src.pos[i + 1], z - src.pos[i] * sn + src.pos[i + 2] * cs);
    dst.nor.push(src.nor[i] * cs + src.nor[i + 2] * sn, src.nor[i + 1], -src.nor[i] * sn + src.nor[i + 2] * cs);
  }
  for (const v of src.uv) dst.uv.push(v);
  for (const v of src.col) dst.col.push(v);
  for (const v of src.idx) dst.idx.push(v + n0);
}

export type Tone = number | ((j: number) => number);

/** How an ordinary building is dressed. */
export type FacadeStyle = 'panel' | 'grille' | 'brick' | 'new' | 'glass' | 'tower' | 'shops' | 'mahalla' | 'industrial' | 'hotel';

/** For each style: the ground-floor strip and its height, the strip above and the height of one floor. */
const FACADES: Record<FacadeStyle, [StripName, number, StripName, number]> = {
  panel: ['panelG', 3, 'panelM', 3],
  grille: ['panelG', 3, 'grilleM', 3],
  brick: ['brickG', 3, 'brickM', 3],
  new: ['shopA', 4, 'newM', 3],
  glass: ['glassG', 4.5, 'glassM', 3.4],
  tower: ['glassG', 4.5, 'tower', 3.6],
  shops: ['shopA', 4, 'shopU', 3],
  mahalla: ['mahalla', 4, 'brickwall', 4],
  industrial: ['ind', 8, 'ind', 8],
  hotel: ['glassG', 4.5, 'hotel', 3.2],
};

/** How tall a building of that style with that many floors (the ground floor counts) stands. */
export function facadeHeight(style: FacadeStyle, floors: number): number {
  const f = FACADES[style];
  return f[1] + Math.max(0, floors - 1) * f[3];
}

/** The strips for one wall of a building; `shop` puts shop windows on the ground floor of a block of flats. */
export function facadeRows(atlas: WallAtlas, style: FacadeStyle, floors: number, shop = false): Row[] {
  const f = FACADES[style];
  const ground: Row = shop && (style === 'panel' || style === 'grille' || style === 'brick') ? [atlas.s.shopA, 3, true] : [atlas.s[f[0]], f[1]];
  const rows: Row[] = [ground];
  if (floors > 1) rows.push([atlas.s[f[2]], (floors - 1) * f[3]]);
  return rows;
}

export class Kit {
  /** plain coloured solids */
  flat = new Builder();
  /** paint on the ground */
  decal = new Builder();
  /** walls that carry a strip of the facade atlas */
  tex = new Builder();
  /** unlit signs from the sign atlas */
  signs = new Builder();
  /** small lights that come on at night */
  glow = new Builder();
  shade = new Shade();
  private c = new THREE.Color();

  constructor(public atlas: WallAtlas, public paint: PaintAtlas, public quality: 'low' | 'medium' | 'high') {}

  get s(): WallAtlas['s'] {
    return this.atlas.s;
  }

  child(): Kit {
    return new Kit(this.atlas, this.paint, this.quality);
  }

  /** Add all that another kit drew, turned by `rot` about its origin and moved to (x, y, z). */
  merge(k: Kit, x: number, y: number, z: number, rot: number): void {
    mergeBuilder(this.flat, k.flat, x, y, z, rot);
    mergeBuilder(this.decal, k.decal, x, y, z, rot);
    mergeBuilder(this.tex, k.tex, x, y, z, rot);
    mergeBuilder(this.signs, k.signs, x, y, z, rot);
    mergeBuilder(this.glow, k.glow, x, y, z, rot);
    this.shade.merge(k.shade, x, z, rot);
  }

  // ---- plain solids ------------------------------------------------------------------------------

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number, opts: { top?: number | null; bottom?: boolean } = {}): void {
    this.flat.box(x0, y0, z0, x1, y1, z1, color, opts);
  }

  /**
   * A solid of revolution round a vertical axis: `prof` is [radius, height] pairs from the bottom
   * up. Round sideways always; `smooth` rounds it along the profile too (a dome rather than tiers).
   */
  lathe(x: number, y: number, z: number, prof: [number, number][], color: Tone, seg = 12, smooth = false, sx = 1, sz = 1, b: Builder = this.flat): void {
    const m = prof.length;
    const segN: [number, number][] = [];
    for (let i = 0; i < m - 1; i++) {
      const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1];
      const l = Math.hypot(dr, dy) || 1;
      segN.push([dy / l, -dr / l]);
    }
    const at = (i: number, side: 0 | 1): [number, number] => {
      if (!smooth) return segN[i];
      const v = i + side;
      const a = segN[Math.max(0, v - 1)], c = segN[Math.min(m - 2, v)];
      const nr = a[0] + c[0], ny = a[1] + c[1];
      const l = Math.hypot(nr, ny) || 1;
      return [nr / l, ny / l];
    };
    for (let i = 0; i < m - 1; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
      const n0 = at(i, 0), n1 = at(i, 1);
      for (let j = 0; j < seg; j++) {
        const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        this.c.setHex(typeof color === 'number' ? color : color(j));
        const n = b.pos.length / 3;
        b.pos.push(
          x + c0 * r0 * sx, y + y0, z + s0 * r0 * sz, x + c1 * r0 * sx, y + y0, z + s1 * r0 * sz,
          x + c1 * r1 * sx, y + y1, z + s1 * r1 * sz, x + c0 * r1 * sx, y + y1, z + s0 * r1 * sz,
        );
        b.nor.push(c0 * n0[0], n0[1], s0 * n0[0], c1 * n0[0], n0[1], s1 * n0[0], c1 * n1[0], n1[1], s1 * n1[0], c0 * n1[0], n1[1], s0 * n1[0]);
        b.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        for (let q = 0; q < 4; q++) b.col.push(this.c.r, this.c.g, this.c.b);
        if (r0 > 1e-4) b.idx.push(n + 1, n, n + 3);
        if (r1 > 1e-4) b.idx.push(n + 1, n + 3, n + 2);
      }
    }
  }

  /** A round column or cone from y0 up by h, with a lid unless it ends in a point. */
  cyl(x: number, y0: number, z: number, r0: number, r1: number, h: number, color: Tone, seg = 10, cap = true): void {
    const prof: [number, number][] = [[r0, 0], [r1, h]];
    if (cap && r1 > 1e-4) prof.push([0, h]);
    this.lathe(x, y0, z, prof, color, seg);
  }

  /** A dome on a circle of radius r, h high; `point` pulls the top up into a tip, as Timurid domes have. */
  dome(x: number, y: number, z: number, r: number, h: number, color: Tone, seg = 14, rings = 5, point = 0.15): void {
    const prof: [number, number][] = [];
    for (let k = 0; k <= rings; k++) {
      const t = k / rings, a = (t * Math.PI) / 2;
      prof.push([r * (Math.cos(a) * (1 - point) + (1 - t) * point), h * (Math.sin(a) * (1 - point) + t * point)]);
    }
    prof[rings][0] = 0;
    this.lathe(x, y, z, prof, color, seg, true);
  }

  ball(x: number, y: number, z: number, r: number, color: number, seg = 8, rings = 5, sx = 1, sy = 1, sz = 1): void {
    const prof: [number, number][] = [];
    for (let k = 0; k <= rings; k++) {
      const a = -Math.PI / 2 + (k / rings) * Math.PI;
      prof.push([k === 0 || k === rings ? 0 : r * Math.cos(a), r * Math.sin(a) * sy]);
    }
    this.lathe(x, y, z, prof, color, seg, true, sx, sz);
  }

  /** A straight bar between two points, r0 thick at the first and r1 at the second. */
  beam(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r0: number, r1: number, color: number, seg = 4): void {
    let dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l; dy /= l; dz /= l;
    // u = d × ref, v = d × u
    const rx = Math.abs(dx) > 0.9 ? 0 : 1, rz = Math.abs(dx) > 0.9 ? 1 : 0;
    let ux = -dy * rz, uy = dx * rz - dz * rx, uz = dy * rx;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux;
    const b = this.flat;
    for (let j = 0; j < seg; j++) {
      const a0 = ((j + 0.5) / seg) * Math.PI * 2, a1 = ((j + 1.5) / seg) * Math.PI * 2;
      const p0x = Math.cos(a0) * ux + Math.sin(a0) * vx, p0y = Math.cos(a0) * uy + Math.sin(a0) * vy, p0z = Math.cos(a0) * uz + Math.sin(a0) * vz;
      const p1x = Math.cos(a1) * ux + Math.sin(a1) * vx, p1y = Math.cos(a1) * uy + Math.sin(a1) * vy, p1z = Math.cos(a1) * uz + Math.sin(a1) * vz;
      b.quad(
        x0 + p0x * r0, y0 + p0y * r0, z0 + p0z * r0, x0 + p1x * r0, y0 + p1y * r0, z0 + p1z * r0,
        x1 + p1x * r1, y1 + p1y * r1, z1 + p1z * r1, x1 + p0x * r1, y1 + p0y * r1, z1 + p0z * r1, color,
      );
    }
  }

  /** A flat round patch on the ground (or an ellipse). */
  disc(x: number, y: number, z: number, r: number, color: number, seg = 18, sx = 1, sz = 1, b: Builder = this.decal): void {
    for (let j = 0; j < seg; j++) {
      const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
      b.tri(x, y, z, x + Math.cos(a1) * r * sx, y, z + Math.sin(a1) * r * sz, x + Math.cos(a0) * r * sx, y, z + Math.sin(a0) * r * sz, color);
    }
  }

  /** A flat rectangle of ground paint. */
  ground(x0: number, z0: number, x1: number, z1: number, color: number, y = 0.02): void {
    this.decal.floor(x0, z0, x1, z1, y, color);
  }

  /** A pool: a low rim, water, and jets if asked. */
  pool(x0: number, z0: number, x1: number, z1: number, jets = 0): void {
    this.box(x0, 0, z0, x1, 0.45, z1, 0xd8d3c8, { top: null });
    this.flat.floor(x0 + 0.4, z0 + 0.4, x1 - 0.4, z1 - 0.4, 0.34, 0x3f8fb0);
    this.flat.floor(x0, z0, x1, z1, 0.3, 0xd8d3c8);
    const along = x1 - x0 > z1 - z0;
    for (let j = 0; j < jets; j++) {
      const t = (j + 0.5) / jets;
      const jx = along ? x0 + (x1 - x0) * t : (x0 + x1) / 2, jz = along ? (z0 + z1) / 2 : z0 + (z1 - z0) * t;
      this.cyl(jx, 0.34, jz, 0.22, 0.03, 3.2, 0xeaf6ff, 5, false);
    }
  }

  /** A round fountain. */
  fountain(x: number, z: number, r: number, h = 4.5): void {
    this.lathe(x, 0, z, [[r, 0], [r, 0.55], [r - 0.45, 0.55], [r - 0.45, 0.38]], 0xd8d3c8, 16);
    this.disc(x, 0.38, z, r - 0.45, 0x3f8fb0, 16, 1, 1, this.flat);
    this.cyl(x, 0.38, z, 0.9, 0.7, 0.9, 0xcfc8b8, 8);
    this.cyl(x, 1.28, z, 0.34, 0.04, h, 0xeaf6ff, 6, false);
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * Math.PI * 2;
      this.cyl(x + Math.cos(a) * r * 0.55, 0.38, z + Math.sin(a) * r * 0.55, 0.18, 0.03, h * 0.5, 0xeaf6ff, 4, false);
    }
  }

  /** A bed of flowers in stripes. */
  bed(x0: number, z0: number, x1: number, z1: number, cols: number[] = [0xd8413a, 0xf2c230, 0xd8413a]): void {
    this.box(x0, 0, z0, x1, 0.22, z1, 0x6f5a44, { top: null });
    const along = x1 - x0 > z1 - z0;
    for (let k = 0; k < cols.length; k++) {
      const t0 = k / cols.length, t1 = (k + 1) / cols.length;
      if (along) this.flat.floor(x0, z0 + (z1 - z0) * t0, x1, z0 + (z1 - z0) * t1, 0.22 + (k % 2) * 0.06, cols[k]);
      else this.flat.floor(x0 + (x1 - x0) * t0, z0, x0 + (x1 - x0) * t1, z1, 0.22 + (k % 2) * 0.06, cols[k]);
    }
  }

  // ---- walls with a facade on them ---------------------------------------------------------------

  /**
   * A wall from A to B (A is on the left when you face it), built up from y0 as a stack of
   * facade strips. Returns the height it reached. `u0` is how far along the pattern A is, in
   * metres; left out, the pattern is centred on the wall (so a door sits in the middle).
   */
  wall(ax: number, az: number, bx: number, bz: number, y0: number, rows: Row[], tint = 0xffffff, u0?: number): number {
    const len = Math.hypot(bx - ax, bz - az);
    let y = y0;
    for (const [s, hh, stretch] of rows) {
      const ua = u0 === undefined ? 0.5 - len / 2 / s.mu : u0 / s.mu;
      const ub = ua + len / s.mu;
      let left = hh;
      while (left > 0.01) {
        const h = stretch ? left : Math.min(left, s.mv);
        const vt = stretch ? s.v1 : s.v0 + (s.v1 - s.v0) * (h / s.mv);
        this.tex.quad(ax, y, az, bx, y, bz, bx, y + h, bz, ax, y + h, az, tint, [ua, s.v0, ub, vt]);
        y += h;
        left -= h;
      }
    }
    return y;
  }

  /**
   * One wall of an ordinary building from A to B, seen from outside with A on the left: go round an
   * outline anticlockwise as drawn on a north-up map (the inside on your left). Returns the height
   * of its top. `along` is how far round the outline A is, in metres, so the windows run on evenly
   * from wall to wall; leave it out and the pattern is centred, the door in the middle.
   */
  facade(ax: number, az: number, bx: number, bz: number, y0: number, style: FacadeStyle, floors: number, opts: { tint?: number; shop?: boolean; along?: number } = {}): number {
    return this.wall(ax, az, bx, bz, y0, facadeRows(this.atlas, style, floors, opts.shop), opts.tint ?? 0xffffff, opts.along);
  }

  /** One picture cut out of a strip (u0…u1 across the texture) and stretched over a wall from A to B. */
  face(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, s: Strip, u0: number, u1: number, tint = 0xffffff): void {
    this.tex.quad(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az, tint, [u0, s.v0, u1, s.v1]);
  }

  /** Four walls round a rectangle. Returns the height reached; the roof is the caller's. */
  tbox(x0: number, z0: number, x1: number, z1: number, y0: number, rows: Row[], tint = 0xffffff): number {
    this.wall(x0, z1, x1, z1, y0, rows, tint);
    this.wall(x1, z0, x0, z0, y0, rows, tint);
    this.wall(x1, z1, x1, z0, y0, rows, tint);
    return this.wall(x0, z0, x0, z1, y0, rows, tint);
  }

  /** A round wall. */
  tcyl(x: number, z: number, r: number, y0: number, rows: Row[], tint = 0xffffff, seg = 16): number {
    const chord = 2 * r * Math.sin(Math.PI / seg);
    let top = y0;
    for (let j = 0; j < seg; j++) {
      const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
      top = this.wall(x + Math.cos(a1) * r, z + Math.sin(a1) * r, x + Math.cos(a0) * r, z + Math.sin(a0) * r, y0, rows, tint, (seg - 1 - j) * chord);
    }
    return top;
  }

  // ---- signs, lights, shadows --------------------------------------------------------------------

  /** A sign facing (nx, nz), centred on (cx, cy, cz). */
  sign(cx: number, cy: number, cz: number, nx: number, nz: number, w: number, h: number, uv: UV, both = false): void {
    const rx = nz, rz = -nx;
    const ax = cx - (rx * w) / 2, az = cz - (rz * w) / 2, bx = cx + (rx * w) / 2, bz = cz + (rz * w) / 2;
    const y0 = cy - h / 2, y1 = cy + h / 2;
    this.signs.quad(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az, 0xffffff, uv);
    if (both) {
      const e = 0.06;
      this.signs.quad(bx - nx * e, y0, bz - nz * e, ax - nx * e, y0, az - nz * e, ax - nx * e, y1, az - nz * e, bx - nx * e, y1, bz - nz * e, 0xffffff, uv);
    }
  }

  /** A point of light for the night, seen from every side. */
  lamp(x: number, y: number, z: number, r: number, color: number): void {
    const g = this.glow;
    g.quad(x - r, y - r, z, x + r, y - r, z, x + r, y + r, z, x - r, y + r, z, color);
    g.quad(x, y - r, z + r, x, y - r, z - r, x, y + r, z - r, x, y + r, z + r, color);
    g.quad(x - r, y, z + r, x + r, y, z + r, x + r, y, z - r, x - r, y, z - r, color);
  }
}

/**
 * Turn all a kit holds into meshes: five draw calls at most, six with shadows.
 * `setNight(k)` (0 day … 1 night) lights the windows and lamps and fades the shadows.
 */
const TABLE = new Map<number, number>([[0x3f4146, KIND.asphalt], [0x55575c, KIND.asphalt], [0xbfb9ad, KIND.paving], [0x9d978c, KIND.curb], [0xcfc6b4, KIND.plaza], [0x7da55a, KIND.grass], [0x3f8fb0, KIND.water]]);
for (const c of [0x8a867e, 0x77756f, 0x6c6862, 0x7e868e, 0x94897a]) TABLE.set(c, KIND.roof);
for (const c of [0x8c4b38, 0x9a5a42, 0x6f7b86]) TABLE.set(c, KIND.slate);

export function kitMeshes(kit: Kit, opts: { shadows?: boolean; far?: number } = {}): { group: THREE.Group; setNight(n: number): void; dispose(): void } {
  const look = kitLook(kit, opts), group = new THREE.Group(), all = look.dress(kit);
  // one kit is drawn whole; a city cut into several is drawn only where the camera looks
  for (const m of all) m.frustumCulled = false;
  if (all.length) group.add(...all);
  return {
    group,
    setNight(n: number): void { look.setNight(n); for (const q of all) if (q.renderOrder === 3) q.visible = n > 0.03; },
    dispose(): void { for (const m of all) m.geometry.dispose(); look.dispose(); },
  };
}

/** The materials of a kit, shared by all that is built with the same atlas. `dress` turns what one kit holds into meshes; the caller frees their geometry. */
export function kitLook(k: Kit, opts: { shadows?: boolean; far?: number } = {}): { dress(q: Kit): THREE.Mesh[]; setNight(n: number): void; dispose(): void } {
  const mats: THREE.Material[] = [], layers: [(q: Kit) => Builder, THREE.Material, number][] = [];
  const add = (get: (q: Kit) => Builder, m: THREE.Material, order = 0): void => { mats.push(m); layers.push([get, m, order]); };
  add((q) => q.flat, groundMaterial());
  add((q) => q.decal, paintMaterial(), 1);
  const wallMat = wallMaterial(k.atlas.map, k.atlas.glow);
  add((q) => q.tex, wallMat);
  const signMat = new THREE.MeshStandardMaterial({ map: k.paint.texture, vertexColors: true, alphaTest: 0.5, roughness: 0.45, emissive: 0xffffff, emissiveMap: k.paint.texture, emissiveIntensity: 0.12 });
  add((q) => q.signs, signMat, 2);
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, map: glowDot() });
  add((q) => q.glow, glowMat, 3);

  let shadeMat: THREE.ShaderMaterial | null = null, follow: THREE.Mesh['onBeforeRender'] | null = null;
  if (opts.shadows !== false) {
    shadeMat = new THREE.ShaderMaterial({
      uniforms: { uOff: { value: new THREE.Vector2(0.6, 0.4) }, uAlpha: { value: 0.3 }, uMid: { value: new THREE.Vector3() }, uR: { value: opts.far ?? 0 } },
      vertexShader: 'attribute float lift; uniform vec2 uOff; varying vec2 vUv; varying float vD; varying vec2 vAt; void main(){ vUv = uv; vec3 p = position; p.xz += uOff * lift; vAt = p.xz; p.y = 0.16; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); vD = gl_Position.w; }',
      // real shadows are drawn around the player; these take over where they end
      fragmentShader: 'uniform float uAlpha, uR; uniform vec3 uMid; varying vec2 vUv; varying float vD; varying vec2 vAt; void main(){ float d = length(vUv - 0.5) * 2.0; if (d > 1.0) discard; float far = uR > 0.0 ? step(uR * 0.97, max(abs(vAt.x - uMid.x), abs(vAt.y - uMid.z))) : 1.0; if (far < 0.5) discard; gl_FragColor = vec4(0.03, 0.05, 0.1, uAlpha * (1.0 - smoothstep(170.0, 560.0, vD))); }',
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide,
      // every pixel is darkened once however many shadows cross it
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    });
    mats.push(shadeMat);
    const mat = shadeMat;
    let sun: THREE.DirectionalLight | null = null;
    const d = new THREE.Vector3();
    follow = (_r, scene) => {
      if (!sun) scene.traverse((o) => { if (!sun && (o as THREE.DirectionalLight).isDirectionalLight) sun = o as THREE.DirectionalLight; });
      if (!sun) return;
      d.copy(sun.position).sub(sun.target.position).normalize();
      // a shadow is never longer than twice the height of what casts it
      const f = 1 / Math.max(d.y, 0.45);
      (mat.uniforms.uOff.value as THREE.Vector2).set(-d.x * f, -d.z * f);
      (mat.uniforms.uMid.value as THREE.Vector3).copy(sun.target.position);
    };
  }

  return {
    dress(q: Kit): THREE.Mesh[] {
      const out: THREE.Mesh[] = [];
      for (const [get, m, order] of layers) {
        const b = get(q);
        if (!b.idx.length) continue;
        const g = b.build();
        if (order === 0) kinds(g, TABLE);
        const mesh = new THREE.Mesh(g, m);
        mesh.receiveShadow = order < 3; mesh.castShadow = order === 0; mesh.renderOrder = order; mesh.visible = order < 3;
        out.push(mesh);
      }
      if (shadeMat && follow && q.shade.idx.length) {
        const g = q.shade.build();
        g.computeBoundingSphere();
        g.boundingSphere!.radius += 90; // shadows reach out of their own patch
        const mesh = new THREE.Mesh(g, shadeMat);
        mesh.renderOrder = 2; mesh.onBeforeRender = follow;
        out.push(mesh);
      }
      return out;
    },
    setNight(n: number): void {
      wallMat.emissiveIntensity = n * 1.25;
      signMat.emissiveIntensity = 0.12 + n * 0.75;
      glowMat.opacity = n;
      if (shadeMat) shadeMat.uniforms.uAlpha.value = 0.55 * (1 - n);
    },
    dispose(): void {
      for (const m of mats) m.dispose();
      glowMat.map?.dispose();
    },
  };
}

function glowDot(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
