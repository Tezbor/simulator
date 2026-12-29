// The sights of Tashkent as stand-alone models. Each one is drawn round its own origin with its
// front towards +z, says how much ground it takes and which parts are solid, and knows nothing
// about streets: the city decides where it stands and which way it faces.
// Original low-poly work, drawn from memory of the real places; nothing here is a copy.
import type { Kit, Row } from './kit';

export type LandmarkKind =
  | 'tvtower' | 'mosque' | 'hazrati' | 'bazaar' | 'madrasah' | 'circus' | 'independence' | 'chimes' | 'museum'
  | 'forums' | 'square' | 'hotel' | 'theatre' | 'towers' | 'friendship' | 'funpark' | 'hub';

/** x0, z0, x1, z1 in the model's own coordinates */
export type R4 = [number, number, number, number];

export interface ModelDef {
  /** ground taken, metres: w across the front, d from front to back, centred on the origin */
  w: number;
  d: number;
  /** what a car or a person cannot pass through */
  solids: R4[];
  /** Ground projections of authored collision meshes, as flat local x/z pairs. */
  solidFootprints?: readonly (readonly number[])[];
  /** trees that belong to it: x, z, kind (0 plane, 1 poplar, 2 juniper), size */
  trees?: [number, number, number, number][];
  /** Optional authored model, with the same origin and front as the procedural fallback. */
  glb?: { url: string; height: number; scaleX?: number; lod?: readonly [medium: string, distant: string] };
  build(k: Kit): void;
}

export interface LandmarkDef extends ModelDef {
  /** short and stable: saved on the player's device once the sight is found */
  id: string;
  kind: LandmarkKind;
  /** o‘zbekcha, русский, English */
  name: [string, string, string];
  /** what the ground round it is: lawns and trees, or an open paved place */
  ground: 'park' | 'plaza';
}

export interface Box { x0: number; x1: number; z0: number; z1: number }

/** A model's rectangle turned by `rot` and moved to (x, z): the box that holds it. */
export function placeRect(r: R4, x: number, z: number, rot: number): Box {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [lx, lz] of [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]) {
    const wx = x + lx * cs + lz * sn, wz = z - lx * sn + lz * cs;
    x0 = Math.min(x0, wx); x1 = Math.max(x1, wx); z0 = Math.min(z0, wz); z1 = Math.max(z1, wz);
  }
  return { x0, x1, z0, z1 };
}

/** The solid parts of a model standing at (x, z) with its front towards (sin rot, cos rot). */
export function solidsOf(def: ModelDef, x: number, z: number, rot: number): Box[] {
  return def.solids.map((r) => placeRect(r, x, z, rot));
}

/** All the ground a model takes. */
export function footprintOf(def: ModelDef, x: number, z: number, rot: number): Box {
  return placeRect([-def.w / 2, -def.d / 2, def.w / 2, def.d / 2], x, z, rot);
}

/** A model's own point (lx, lz) in the world. */
export function placePoint(lx: number, lz: number, x: number, z: number, rot: number): [number, number] {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  return [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
}

/** Draw a model into the city's kit at (x, z), its front towards (sin rot, cos rot), standing on height y. */
export function placeModel(k: Kit, def: ModelDef, x: number, z: number, rot = 0, y = 0): void {
  const c = k.child();
  def.build(c);
  k.merge(c, x, y, z, rot);
}

export const C = {
  white: 0xf4f1ea, marble: 0xece8df, turq: 0x1ea5ab, turq2: 0x27b9bd, blue: 0x2a7fc0, gold: 0xd9b24c, bronze: 0x6d5a3a,
  granite: 0x8a8078, stone: 0xcfc8b8, sand: 0xe3d2ad, brick: 0xd2b783, lawn: 0x86ad62, plaza: 0xd9d0bd, pave: 0xc6bca8,
  glass: 0x7fa6c0, red: 0xd43a3a, dark: 0x2b2f36, steel: 0xb4bdc5, roof: 0x7b756c, wood: 0x7a5632, cream: 0xe9dcb8,
};

/** Three boxes that stand in for a round building. */
function roundSolid(x: number, z: number, r: number): R4[] {
  const a = r * 0.42, b = r * 0.76;
  return [[x - r, z - a, x + r, z + a], [x - a, z - r, x + a, z + r], [x - b, z - b, x + b, z + b]];
}

export function finial(k: Kit, x: number, y: number, z: number, h: number): void {
  k.cyl(x, y, z, h * 0.07, 0.03, h, C.gold, 5, false);
  k.ball(x, y + h * 0.35, z, h * 0.13, C.gold, 6, 4);
}

/** A drum with a band of blue tiles and a turquoise dome on it. */
export function domed(k: Kit, x: number, z: number, r: number, y0: number, drum: number, domeH: number, wall: number, tone: number | ((j: number) => number) = C.turq, seg = 16): void {
  k.cyl(x, y0, z, r, r, drum, wall, seg, false);
  k.tcyl(x, z, r + 0.05, y0 + drum - Math.min(2, drum * 0.5), [[k.s.tile, Math.min(2, drum * 0.5), true]], 0xffffff, seg);
  k.dome(x, y0 + drum, z, r * 1.03, domeH, tone, seg, 5, 0.2);
  finial(k, x, y0 + drum + domeH - 0.2, z, Math.max(1.6, r * 0.32));
  k.shade.round(x, z, r, y0 + drum + domeH * 0.6, y0);
}

export function minaret(k: Kit, x: number, z: number, r: number, h: number, wall: number): void {
  k.cyl(x, 0, z, r, r * 0.76, h, wall, 8, false);
  k.tcyl(x, z, r * 0.93, h * 0.42, [[k.s.tile, 1.8, true]], 0xffffff, 8);
  k.tcyl(x, z, r * 0.81, h * 0.84, [[k.s.tile, 1.8, true]], 0xffffff, 8);
  k.lathe(x, h, z, [[r * 0.76, 0], [r * 1.25, 0.7], [r * 1.25, 1.5], [0, 1.5]], wall, 8);
  k.cyl(x, h + 1.5, z, r * 0.62, r * 0.58, h * 0.12, wall, 8, false);
  k.dome(x, h + 1.5 + h * 0.12, z, r * 0.74, r * 1.3, C.turq, 8, 4, 0.3);
  finial(k, x, h + 1.3 + h * 0.12 + r * 1.3, z, 1.8);
  k.lamp(x, h + 0.9, z, 0.9, 0xffe2a8);
  k.shade.round(x, z, r, h + h * 0.12 + 2, 0, 6);
}

/** A row of square columns from (x0, z0) to (x1, z1). */
function columns(k: Kit, x0: number, z0: number, x1: number, z1: number, n: number, h: number, half: number, color: number, y0 = 0): void {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
    k.box(x - half, y0, z - half, x + half, y0 + h, z + half, color, { top: null });
  }
}

/** A glass tower on an eight-sided plan. */
function glassTower(k: Kit, cx: number, cz: number, hw: number, hd: number, ch: number, y0: number, rows: Row[], tint: number): number {
  const p = [-hw + ch, hd, hw - ch, hd, hw, hd - ch, hw, -hd + ch, hw - ch, -hd, -hw + ch, -hd, -hw, -hd + ch, -hw, hd - ch];
  let top = y0;
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    top = k.wall(cx + p[i * 2], cz + p[i * 2 + 1], cx + p[j * 2], cz + p[j * 2 + 1], y0, rows, tint, i * 7);
  }
  return top;
}

function octRoof(k: Kit, cx: number, cz: number, hw: number, hd: number, ch: number, y: number, color: number): void {
  k.flat.floor(cx - hw + ch, cz - hd, cx + hw - ch, cz + hd, y, color);
  k.flat.floor(cx - hw, cz - hd + ch, cx - hw + ch, cz + hd - ch, y, color);
  k.flat.floor(cx + hw - ch, cz - hd + ch, cx + hw, cz + hd - ch, y, color);
}

// ---- Hotel Uzbekistan ------------------------------------------------------------------------------

const H_RF = 110, H_RB = 124, H_ZC = 104, H_A = (26 * Math.PI) / 180, H_N = 12, H_TOP = 57.6;
const hArc = (r: number, i: number): [number, number] => {
  const t = -H_A + (2 * H_A * i) / H_N;
  return [r * Math.sin(t), H_ZC - r * Math.cos(t)];
};
const HOTEL_PARTS: R4[] = [];
for (let i = 0; i < H_N; i += 2) {
  const p = [hArc(H_RF, i), hArc(H_RF, i + 2), hArc(H_RB, i), hArc(H_RB, i + 2)];
  HOTEL_PARTS.push([Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]);
}

const hotel: LandmarkDef = {
  id: 'hotel', kind: 'hotel', ground: 'park', w: 112, d: 44,
  name: ['“O‘zbekiston” mehmonxonasi', 'Гостиница «Узбекистан»', 'Hotel Uzbekistan'],
  solids: [...HOTEL_PARTS, [-30, -6, 30, 8]],
  build(k) {
    k.ground(-40, 6, 40, 22, C.plaza);
    // the slab, bent like an open book, every floor a row of concrete cells
    const seg = (2 * H_RF * H_A) / H_N;
    for (let i = 0; i < H_N; i++) {
      const f0 = hArc(H_RF, i), f1 = hArc(H_RF, i + 1), b0 = hArc(H_RB, i), b1 = hArc(H_RB, i + 1);
      k.wall(f0[0], f0[1], f1[0], f1[1], 0, [[k.s.hotel, H_TOP]], 0xffffff, i * seg);
      k.wall(b1[0], b1[1], b0[0], b0[1], 0, [[k.s.hotel, H_TOP]], 0xf2ece0, (H_N - 1 - i) * seg * 1.12);
      k.flat.quad(f0[0], H_TOP, f0[1], f1[0], H_TOP, f1[1], b1[0], H_TOP, b1[1], b0[0], H_TOP, b0[1], C.roof);
      if (i % 2 === 0) {
        const f2 = hArc(H_RF, i + 2), b2 = hArc(H_RB, i + 2);
        k.shade.prism([f0[0], f0[1], f2[0], f2[1], b2[0], b2[1], b0[0], b0[1]], H_TOP);
      }
    }
    const l0 = hArc(H_RF, 0), l1 = hArc(H_RB, 0), r0 = hArc(H_RF, H_N), r1 = hArc(H_RB, H_N);
    k.flat.quad(l1[0], 0, l1[1], l0[0], 0, l0[1], l0[0], H_TOP, l0[1], l1[0], H_TOP, l1[1], C.sand);
    k.flat.quad(r0[0], 0, r0[1], r1[0], 0, r1[1], r1[0], H_TOP, r1[1], r0[0], H_TOP, r0[1], C.sand);
    k.box(-16, H_TOP, -17, 16, H_TOP + 3, -9, 0xd8c9a6);
    k.sign(0, H_TOP + 2.6, -5.6, 0, 1, 34, 4.2, k.paint.sign({ text: 'O‘ZBEKISTON', bg: '#1450a8', fg: '#ffffff' }));
    // the lobby block at its foot
    k.tbox(-30, -5, 30, 8, 0, [[k.s.glassG, 4.5], [k.s.shopU, 3]]);
    k.flat.floor(-30, -5, 30, 8, 7.5, C.roof);
    k.box(-9, 4.2, 8, 9, 4.8, 13.5, C.white, { bottom: true });
    for (const x of [-8, 8]) k.box(x - 0.25, 0, 12.8, x + 0.25, 4.2, 13.3, C.white, { top: null });
    k.bed(-26, 12, -12, 16);
    k.bed(12, 12, 26, 16);
    k.shade.box(-30, -5, 30, 8, 7.5);
    for (let i = 0; i < 5; i++) k.lamp(-24 + i * 12, 6, 8.6, 1.2, 0xffe9b8);
  },
};

// ---- Amir Temur Square -----------------------------------------------------------------------------

const square: LandmarkDef = {
  id: 'square', kind: 'square', ground: 'park', w: 46, d: 46,
  name: ['Amir Temur xiyoboni', 'Сквер Амира Темура', 'Amir Temur Square'],
  solids: [[-3.3, -4.7, 3.3, 4.7]],
  trees: [[-19, -19, 2, 1], [19, -19, 2, 1], [-19, 19, 2, 1], [19, 19, 2, 1]],
  build(k) {
    k.disc(0, 0.03, 0, 22.5, C.plaza, 28);
    k.disc(0, 0.05, 0, 17.5, C.lawn, 24);
    k.disc(0, 0.07, 0, 12.5, 0xcabfa8, 24);
    for (let j = 0; j < 8; j++) {
      const a = (j / 8) * Math.PI * 2 + 0.39;
      k.disc(Math.cos(a) * 15, 0.09, Math.sin(a) * 15, 1.8, j % 2 ? 0xd8413a : 0xf2c230, 8);
    }
    k.ground(-2.5, 12, 2.5, 23, 0xcabfa8, 0.08);
    k.ground(-2.5, -23, 2.5, -12, 0xcabfa8, 0.08);
    k.ground(12, -2.5, 23, 2.5, 0xcabfa8, 0.08);
    k.ground(-23, -2.5, -12, 2.5, 0xcabfa8, 0.08);
    // the pedestal
    k.box(-3.3, 0, -4.7, 3.3, 1, 4.7, 0x7a6f68);
    k.box(-2.5, 1, -3.7, 2.5, 6.4, 3.7, 0x8f7b70);
    k.box(-2.8, 6.4, -4, 2.8, 7, 4, 0x7a6f68);
    // the horse, one foreleg lifted, and the rider with his hand raised
    const B = C.bronze;
    k.ball(0, 9.5, 0, 1, B, 8, 5, 0.85, 1, 2.3);
    k.beam(0, 9.9, 1.7, 0, 11.9, 2.9, 0.6, 0.4, B, 5);
    k.beam(0, 11.9, 2.9, 0, 11.4, 4, 0.38, 0.22, B, 5);
    for (const sx of [-0.5, 0.5]) k.beam(sx, 9.1, -1.6, sx, 7, -1.8, 0.3, 0.17, B, 4);
    k.beam(0.5, 9.1, 1.6, 0.5, 7, 1.7, 0.28, 0.16, B, 4);
    k.beam(-0.5, 9.1, 1.7, -0.5, 8.2, 2.7, 0.28, 0.2, B, 4);
    k.beam(-0.5, 8.2, 2.7, -0.5, 7.5, 2.4, 0.2, 0.14, B, 4);
    k.beam(0, 9.9, -2.2, 0, 8.1, -3, 0.24, 0.08, B, 4);
    k.beam(0, 10.1, -0.1, 0, 12.3, 0, 0.6, 0.46, B, 6);
    k.beam(0, 12.1, -0.3, 0, 10.1, -1.5, 0.5, 0.85, B, 4);
    k.ball(0, 12.85, 0.05, 0.38, B, 6, 4);
    k.cyl(0, 13.1, 0.05, 0.3, 0.36, 0.3, B, 6);
    k.beam(-0.55, 12, 0.1, -1.6, 13, 1, 0.17, 0.12, B, 4);
    k.beam(0.55, 12, 0.1, 0.6, 10.9, 1.2, 0.17, 0.12, B, 4);
    k.shade.box(-2.5, -3.7, 2.5, 3.7, 7);
    k.shade.box(-0.9, -2.6, 0.9, 3.6, 12.5, 7.4);
    for (const [x, z] of [[-6, 0], [6, 0]]) k.lamp(x, 3, z, 1.4, 0xffe2a8);
  },
};

// ---- the Tashkent Chimes ---------------------------------------------------------------------------

const chimes: LandmarkDef = {
  id: 'chimes', kind: 'chimes', ground: 'plaza', w: 44, d: 22,
  name: ['Toshkent kurantlari', 'Ташкентские куранты', 'Tashkent Chimes'],
  solids: [[-16.4, -3.4, -9.6, 3.4], [9.6, -3.4, 16.4, 3.4]],
  build(k) {
    k.ground(-22, -11, 22, 11, C.plaza);
    k.bed(-6, -2.5, 6, 2.5, [0xd8413a, 0xf2c230, 0xf2e8d0, 0xf2c230, 0xd8413a]);
    const clock = k.paint.picto('clock');
    for (const tx of [-13, 13]) {
      k.box(tx - 3.4, 0, -3.4, tx + 3.4, 3.6, 3.4, 0xb9ad98);
      k.box(tx - 2.6, 3.6, -2.6, tx + 2.6, 17, 2.6, C.cream, { top: null });
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(tx + sx * 2.7 - 0.35, 3.6, sz * 2.7 - 0.35, tx + sx * 2.7 + 0.35, 17, sz * 2.7 + 0.35, 0xf6eed8, { top: null });
      // a tall niche on each side
      k.flat.quad(tx - 1.2, 6, 2.63, tx + 1.2, 6, 2.63, tx + 1.2, 14.5, 2.63, tx - 1.2, 14.5, 2.63, 0x8a6f4a);
      k.flat.quad(tx + 1.2, 6, -2.63, tx - 1.2, 6, -2.63, tx - 1.2, 14.5, -2.63, tx + 1.2, 14.5, -2.63, 0x8a6f4a);
      k.flat.quad(tx + 2.63, 6, 1.2, tx + 2.63, 6, -1.2, tx + 2.63, 14.5, -1.2, tx + 2.63, 14.5, 1.2, 0x8a6f4a);
      k.flat.quad(tx - 2.63, 6, -1.2, tx - 2.63, 6, 1.2, tx - 2.63, 14.5, 1.2, tx - 2.63, 14.5, -1.2, 0x8a6f4a);
      k.box(tx - 3.2, 17, -3.2, tx + 3.2, 17.8, 3.2, 0xf6eed8, { bottom: true });
      k.box(tx - 2.5, 17.8, -2.5, tx + 2.5, 22.8, 2.5, C.cream, { top: null });
      k.sign(tx, 20.3, 2.54, 0, 1, 3.8, 3.8, clock);
      k.sign(tx, 20.3, -2.54, 0, -1, 3.8, 3.8, clock);
      k.sign(tx + 2.54, 20.3, 0, 1, 0, 3.8, 3.8, clock);
      k.sign(tx - 2.54, 20.3, 0, -1, 0, 3.8, 3.8, clock);
      k.box(tx - 2.9, 22.8, -2.9, tx + 2.9, 23.5, 2.9, 0xf6eed8, { bottom: true });
      // the open belfry and the spire
      k.cyl(tx, 23.5, 0, 1.2, 1.2, 3.6, 0x5a4a36, 8, false);
      for (let j = 0; j < 8; j++) k.cyl(tx + Math.cos(j * 0.785 + 0.39) * 2, 23.5, Math.sin(j * 0.785 + 0.39) * 2, 0.22, 0.22, 3.6, 0xf6eed8, 4, false);
      k.lathe(tx, 27.1, 0, [[2.5, 0], [2.5, 0.5], [0, 0.5]], 0xf6eed8, 8);
      k.dome(tx, 27.6, 0, 2.2, 2.8, 0x6f93ad, 8, 4, 0.3);
      k.cyl(tx, 30.2, 0, 0.2, 0.04, 4.2, C.gold, 5, false);
      k.ball(tx, 32.2, 0, 0.4, C.gold, 6, 4);
      k.shade.box(tx - 2.9, -2.9, tx + 2.9, 2.9, 23.5);
      k.shade.round(tx, 0, 2, 30, 23.5, 6);
    }
  },
};

// ---- the Palace of International Forums ------------------------------------------------------------

const forums: LandmarkDef = {
  id: 'forums', kind: 'forums', ground: 'plaza', w: 76, d: 64,
  name: ['Xalqaro anjumanlar saroyi', 'Дворец международных форумов', 'Palace of International Forums'],
  solids: [[-36, -30, 36, 30]],
  build(k) {
    k.ground(-38, -32, 38, 32, 0xe2ddd0);
    k.box(-36, 0, -30, 36, 1.2, 30, 0xe4e0d6);
    k.box(-20, 0, 30, 20, 0.6, 31.6, 0xe4e0d6);
    k.tbox(-30, -24, 30, 24, 1.2, [[k.s.marble, 16, true]]);
    // a colonnade of slender white columns all the way round, under a wide flat roof
    for (let i = 0; i < 12; i++) {
      const x = -33.5 + i * 6.09;
      k.cyl(x, 1.2, 27.5, 0.7, 0.62, 16, C.white, 8, false);
      k.cyl(x, 1.2, -27.5, 0.7, 0.62, 16, C.white, 6, false);
    }
    for (let i = 1; i < 9; i++) {
      const z = -27.5 + i * 6.11;
      k.cyl(-33.5, 1.2, z, 0.7, 0.62, 16, C.white, 6, false);
      k.cyl(33.5, 1.2, z, 0.7, 0.62, 16, C.white, 6, false);
    }
    k.box(-36, 17.2, -30, 36, 19.4, 30, C.white, { bottom: true });
    k.box(-26, 19.4, -20, 26, 21.4, 20, 0xe6e2d8);
    k.dome(0, 21.4, 0, 13, 6.5, 0x8fc0dc, 20, 5, 0.04);
    finial(k, 0, 27.6, 0, 3);
    for (let i = 0; i < 6; i++) k.lamp(-30 + i * 12, 9, 30.4, 1.2, 0xffe9b8);
    k.shade.box(-30, -24, 30, 24, 17.2);
    k.shade.box(-36, -30, 36, 30, 19.4, 17.2);
  },
};

// ---- the Amir Temur museum -------------------------------------------------------------------------

const museum: LandmarkDef = {
  id: 'museum', kind: 'museum', ground: 'plaza', w: 56, d: 60,
  name: ['Temuriylar tarixi muzeyi', 'Музей истории Темуридов', 'Amir Temur Museum'],
  solids: [...roundSolid(0, -3, 20.5), [-4.2, 21.8, 4.2, 30.2]],
  build(k) {
    k.ground(-28, -30, 28, 30, C.plaza);
    k.disc(0, 0.04, -3, 25, C.pave, 28);
    // a round white hall on a low base, ringed with slim columns under a crown of battlements
    k.cyl(0, 0, -3, 20.5, 20.5, 1.2, 0xe4e0d6, 24);
    k.tcyl(0, -3, 16.5, 1.2, [[k.s.marble, 11, true]], 0xffffff, 24);
    for (let j = 0; j < 24; j++) {
      const a = ((j + 0.5) / 24) * Math.PI * 2;
      k.cyl(Math.cos(a) * 19, 1.2, -3 + Math.sin(a) * 19, 0.5, 0.42, 11, C.white, 6, false);
    }
    k.lathe(0, 12.2, -3, [[16.5, 0], [20.4, 0.2], [20.4, 1.6], [16.9, 1.6]], C.white, 24);
    k.tcyl(0, -3, 20.45, 12.5, [[k.s.tile, 1.1, true]], 0xffffff, 24);
    for (let j = 0; j < 24; j++) {
      const a = (j / 24) * Math.PI * 2;
      const x = Math.cos(a) * 19.8, z = -3 + Math.sin(a) * 19.8;
      k.flat.tri(x + Math.sin(a) * 1.1, 13.8, z - Math.cos(a) * 1.1, x - Math.sin(a) * 1.1, 13.8, z + Math.cos(a) * 1.1, x, 16, z, C.white);
      k.flat.tri(x - Math.sin(a) * 1.1, 13.8, z + Math.cos(a) * 1.1, x + Math.sin(a) * 1.1, 13.8, z - Math.cos(a) * 1.1, x, 16, z, C.white);
    }
    k.flat.floor(-16.9, -19.9, 16.9, 13.9, 13.8, 0xd9d5cb);
    // the drum with its tile band and the ribbed blue dome
    k.cyl(0, 13.8, -3, 11, 11, 5.2, C.white, 24, false);
    k.tcyl(0, -3, 11.06, 16.6, [[k.s.tile, 2.4, true]], 0xffffff, 24);
    k.dome(0, 19, -3, 11.5, 11, (j) => (j % 2 ? 0x1f79c4 : 0x2c8fd6), 24, 6, 0.16);
    finial(k, 0, 29.6, -3, 3.4);
    // the door under a small arch, steps, a fountain before it
    k.box(-4, 0, 16, 4, 12, 17.9, C.white);
    k.face(-4, 17.92, 4, 17.92, 0, 12, k.s.portal, 0.376, 0.749);
    for (let s = 0; s < 3; s++) k.box(-7 + s, 0, 17.9, 7 - s, 1.2 - s * 0.4, 19.4 + s * 1.2, C.stone);
    k.fountain(0, 26, 4.2, 3.6);
    k.lamp(0, 25, -3, 2.4, 0x8fc8ff);
    for (let j = 0; j < 8; j++) k.lamp(Math.cos(j * 0.785) * 20.8, 6, -3 + Math.sin(j * 0.785) * 20.8, 1, 0xffe9b8);
    k.shade.round(0, -3, 20.4, 13.8, 0, 12);
    k.shade.round(0, -3, 11, 27, 13.8, 10);
  },
};

// ---- the Navoi theatre -----------------------------------------------------------------------------

const theatre: LandmarkDef = {
  id: 'theatre', kind: 'theatre', ground: 'plaza', w: 72, d: 108,
  name: ['Alisher Navoiy teatri', 'Театр имени Алишера Навои', 'Alisher Navoi Theatre'],
  solids: [[-34, -50, 34, 20], [-10.5, 25.5, 10.5, 46.5]],
  trees: [[-30, 30, 2, 1], [30, 30, 2, 1], [-30, 44, 2, 1], [30, 44, 2, 1]],
  build(k) {
    k.ground(-36, -54, 36, 54, C.plaza);
    k.ground(-18, 20, 18, 54, 0xcfc4ad, 0.04);
    // the fountain shaped like an opening cotton boll
    k.lathe(0, 0, 36, [[10, 0], [10, 0.6], [9.5, 0.6], [9.5, 0.4]], 0xd8d3c8, 20);
    k.disc(0, 0.4, 36, 9.5, 0x3f8fb0, 20, 1, 1, k.flat);
    k.cyl(0, 0.4, 36, 2.2, 1.6, 1.2, 0xe9e2d0, 10);
    for (let j = 0; j < 8; j++) {
      const a = (j / 8) * Math.PI * 2;
      k.beam(Math.cos(a) * 1.2, 1.4, 36 + Math.sin(a) * 1.2, Math.cos(a) * 4.4, 3.6, 36 + Math.sin(a) * 4.4, 1.0, 0.16, 0xf3eee0, 4);
      k.cyl(Math.cos(a) * 7, 0.4, 36 + Math.sin(a) * 7, 0.18, 0.03, 2.6, 0xeaf6ff, 4, false);
    }
    k.cyl(0, 1.6, 36, 0.4, 0.04, 6, 0xeaf6ff, 6, false);
    k.bed(-17, 26, -13, 46);
    k.bed(13, 26, 17, 46);
    // the house: yellow brick, arched windows, a tall stage tower behind
    const wallRows: Row[] = [[k.s.brickwall, 4], [k.s.arcade, 7], [k.s.brickwall, 4]];
    k.tbox(-24, -40, 24, 14, 0, wallRows);
    k.flat.floor(-24, -40, 24, 14, 15, 0xb9b3a6);
    k.box(-16, 15, -30, 16, 18, 8, 0xb9b3a6);
    k.tbox(-17, -50, 17, -26, 0, [[k.s.brickwall, 26]]);
    k.flat.floor(-17, -50, 17, -26, 26, 0xa9a398);
    for (const s of [-1, 1]) {
      k.tbox(s < 0 ? -34 : 24, -30, s < 0 ? -24 : 34, 6, 0, [[k.s.brickwall, 4], [k.s.arcade, 7]]);
      k.flat.floor(s < 0 ? -34 : 24, -30, s < 0 ? -24 : 34, 6, 11, 0xb9b3a6);
    }
    // the portico: three tall arches between two towers
    k.box(-17, 0, 14, 17, 19, 20, 0xdcc691);
    for (let i = 0; i < 3; i++) k.face(-15 + i * 10, 20.03, -5 + i * 10, 20.03, 0.3, 15.6, k.s.portal, 0.752, 0.999);
    k.box(-17.6, 19, 13.6, 17.6, 20.1, 20.6, 0xefe3c4, { bottom: true });
    for (const s of [-1, 1]) {
      k.box(s < 0 ? -21 : 17, 0, 14, s < 0 ? -17 : 21, 22.5, 20.4, 0xdcc691);
      k.lathe(s * 19, 22.5, 17.2, [[3.1, 0], [0, 3.2]], 0xb9b3a6, 4);
    }
    k.box(-17, 0, 20, 17, 0.5, 23, C.stone);
    for (let i = 0; i < 3; i++) k.lamp(-10 + i * 10, 5, 20.8, 1.6, 0xffd98a);
    k.shade.box(-24, -40, 24, 14, 15);
    k.shade.box(-34, -30, 34, 6, 11);
    k.shade.box(-17, -50, 17, -26, 26);
    k.shade.box(-21, 14, 21, 20.4, 20);
  },
};

// ---- Independence Square ---------------------------------------------------------------------------

const independence: LandmarkDef = {
  id: 'independence', kind: 'independence', ground: 'park', w: 110, d: 104,
  name: ['Mustaqillik maydoni', 'Площадь Независимости', 'Independence Square'],
  solids: [[-49.5, 37, -4, 39.2], [4, 37, 49.5, 39.2], [-4, 0, 4, 8], [-2, 11, 2, 15], [14, 14, 44, 30], [-44, 14, -14, 30], [-42, -50, 42, -28.5]],
  trees: [[-13, -20, 2, 1], [13, -20, 2, 1], [-13, -8, 2, 1], [13, -8, 2, 1], [-50, 8, 2, 1.1], [50, 8, 2, 1.1], [-50, -14, 0, 1], [50, -14, 0, 1], [-30, 46, 2, 0.9], [30, 46, 2, 0.9]],
  build(k) {
    k.ground(-55, -52, 55, 52, C.lawn);
    k.ground(-9, -28, 9, 52, C.plaza, 0.04);
    k.ground(-55, 33, 55, 44, C.plaza, 0.04);
    k.ground(-46, 10, 46, 33, 0xcfc6b2, 0.05);
    // the arch of good and noble aspirations: sixteen columns and the storks above the middle
    for (let i = 0; i < 16; i++) {
      const x = -48 + i * 6.4;
      k.box(x - 0.85, 0, 37.2, x + 0.85, 12, 38.9, 0xeeeae2, { top: null });
    }
    k.box(-49.5, 12, 36.8, 49.5, 14, 39.3, 0xe2dfd8, { bottom: true });
    k.box(-49.5, 14, 36.8, 49.5, 14.4, 39.3, 0xb9c2c9);
    for (let j = 0; j < 8; j++) {
      const a0 = (j / 8) * Math.PI, a1 = ((j + 1) / 8) * Math.PI;
      k.beam(Math.cos(a0) * 9.4, 14.4 + Math.sin(a0) * 7, 38, Math.cos(a1) * 9.4, 14.4 + Math.sin(a1) * 7, 38, 0.8, 0.8, 0xdfe3e6, 4);
    }
    for (const [x, y, s] of [[0, 22.3, 1], [-2.6, 21.2, 0.8], [2.6, 21.2, 0.8]]) {
      k.ball(x, y + 0.9 * s, 38, 0.8 * s, C.white, 6, 4, 1.6, 0.7, 0.8);
      k.beam(x + 0.9 * s, y + 1.1 * s, 38, x + 1.9 * s, y + 2.5 * s, 38, 0.2 * s, 0.14 * s, C.white, 4);
      k.flat.tri(x - 0.4 * s, y + 1.1 * s, 38, x - 2.6 * s, y + 3 * s, 39.2, x + 0.6 * s, y + 1.2 * s, 38.3, C.white);
      k.flat.tri(x - 0.4 * s, y + 1.1 * s, 38, x + 0.6 * s, y + 1.2 * s, 37.7, x - 2.6 * s, y + 3 * s, 36.8, C.white);
      k.flat.tri(x - 0.4 * s, y + 1.1 * s, 38, x + 0.6 * s, y + 1.2 * s, 38.3, x - 2.6 * s, y + 3 * s, 39.2, C.white);
      k.flat.tri(x - 0.4 * s, y + 1.1 * s, 38, x - 2.6 * s, y + 3 * s, 36.8, x + 0.6 * s, y + 1.2 * s, 37.7, C.white);
    }
    k.shade.box(-49.5, 36.8, 49.5, 39.3, 14.4, 12);
    for (let i = 0; i < 16; i += 3) k.shade.box(-48.85 + i * 6.4, 37.2, -47.15 + i * 6.4, 38.9, 12);
    // the monument: a golden globe on a pillar, the mother and child before it
    k.box(-4, 0, 0, 4, 2, 8, C.granite);
    k.box(-3.1, 2, 0.9, 3.1, 14, 7.1, 0x7d6a62);
    k.ball(0, 18, 4, 4, C.gold, 12, 8);
    k.box(-2, 0, 11, 2, 1.6, 15, C.granite);
    k.box(-0.9, 1.6, 12.3, 0.9, 4.1, 13.7, C.bronze);
    k.ball(0, 4.7, 13, 0.6, C.bronze, 6, 4);
    k.ball(0.4, 3.2, 13.9, 0.45, C.bronze, 6, 4);
    k.lamp(0, 18, 4, 3, 0xffd76a);
    k.shade.box(-3.1, 0.9, 3.1, 7.1, 14);
    k.shade.round(0, 4, 3.6, 21.5, 14.5);
    k.pool(14, 14, 44, 30, 5);
    k.pool(-44, 14, -14, 30, 5);
    k.bed(-8, 20, -5, 34);
    k.bed(5, 20, 8, 34);
    // the white Senate at the far end
    k.tbox(-42, -50, 42, -32, 0, [[k.s.marble, 11, true], [k.s.marble, 11, true]]);
    k.flat.floor(-42, -50, 42, -32, 22, 0xd9d5cb);
    for (let i = 0; i < 8; i++) k.cyl(-14 + i * 4, 0, -29.6, 0.75, 0.68, 16, C.white, 8, false);
    k.box(-16, 16, -32, 16, 18.2, -28.6, C.white, { bottom: true });
    k.cyl(0, 22, -41, 5, 5, 3, C.white, 14, false);
    k.dome(0, 25, -41, 5.2, 5, 0x7fb2cc, 14, 4, 0.1);
    k.shade.box(-42, -50, 42, -32, 22);
  },
};

// ---- the TV tower ----------------------------------------------------------------------------------

const tvtower: LandmarkDef = {
  id: 'tvtower', kind: 'tvtower', ground: 'park', w: 58, d: 58,
  name: ['Toshkent teleminorasi', 'Ташкентская телебашня', 'Tashkent TV Tower'],
  solids: [[-10.5, -10.5, 10.5, 10.5], [-2.5, 16.5, 2.5, 21.5], [-19, -12, -14, -7], [14, -12, 19, -7]],
  trees: [[-24, 24, 2, 1], [24, 24, 2, 1], [-24, -24, 2, 1], [24, -24, 2, 1]],
  build(k) {
    k.disc(0, 0.03, 0, 28, C.plaza, 28);
    k.disc(0, 0.05, 0, 20, C.pave, 24);
    // the hall round the foot
    k.cyl(0, 0, 0, 10.5, 10.5, 4.6, 0xdfe3e6, 18, false);
    k.cyl(0, 1.3, 0, 10.56, 10.56, 2.1, 0x4d6779, 18, false);
    k.lathe(0, 4.6, 0, [[10.5, 0], [11.4, 0.1], [11.4, 0.7], [0, 0.7]], 0x8d99a3, 18);
    // three legs, each a braced strut leaning on the shaft
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i / 3) * Math.PI * 2;
      const cx = Math.cos(a), cz = Math.sin(a);
      const tx = -cz, tz = cx;
      k.beam(cx * 19, 0, cz * 19, cx * 2.6, 46, cz * 2.6, 1.7, 0.95, C.steel, 4);
      for (const s of [-1, 1]) k.beam(cx * 19 + tx * s * 2.2, 0, cz * 19 + tz * s * 2.2, cx * 2.4, 43, cz * 2.4, 0.42, 0.3, 0x9aa5ae, 3);
      for (const y of [11, 21, 31]) {
        const r = 19 - (16.4 * y) / 46;
        k.beam(cx * r, y, cz * r, cx * 2.6, y, cz * 2.6, 0.3, 0.3, 0x9aa5ae, 3);
        k.beam(cx * r, y, cz * r, cx * 2.6, y + 9, cz * 2.6, 0.24, 0.24, 0x9aa5ae, 3);
      }
    }
    k.cyl(0, 0, 0, 3.0, 2.6, 46, 0xc9d0d6, 10, false);
    // the pod with its two rows of windows
    k.lathe(0, 46, 0, [[2.6, 0], [7.9, 3], [8.5, 4], [8.5, 7.2], [7.3, 8.4], [7.3, 10.6], [5, 12], [3.2, 12.6], [3.2, 16]], 0xd8c79a, 16);
    k.cyl(0, 50.5, 0, 8.56, 8.56, 2, 0x2f4458, 16, false);
    k.cyl(0, 54.8, 0, 7.36, 7.36, 1.4, 0x2f4458, 16, false);
    // the lattice trunk
    for (let i = 0; i < 3; i++) {
      const a0 = (i / 3) * Math.PI * 2 + 0.5, a1 = ((i + 1) / 3) * Math.PI * 2 + 0.5;
      k.beam(Math.cos(a0) * 3.1, 62, Math.sin(a0) * 3.1, Math.cos(a0) * 1.3, 104, Math.sin(a0) * 1.3, 0.34, 0.24, C.steel, 3);
      for (let m = 0; m < 7; m++) {
        const y = 62 + m * 6, r0 = 3.1 - (1.8 * m) / 7, r1 = 3.1 - (1.8 * (m + 1)) / 7;
        k.beam(Math.cos(a0) * r0, y, Math.sin(a0) * r0, Math.cos(a1) * r0, y, Math.sin(a1) * r0, 0.14, 0.14, C.steel, 3);
        k.beam(Math.cos(a0) * r0, y, Math.sin(a0) * r0, Math.cos(a1) * r1, y + 6, Math.sin(a1) * r1, 0.12, 0.12, C.steel, 3);
      }
    }
    k.cyl(0, 62, 0, 0.9, 0.7, 42, 0xc9d0d6, 6, false);
    k.cyl(0, 104, 0, 2.3, 2.3, 3, 0xd8c79a, 10);
    for (let m = 0; m < 8; m++) k.cyl(0, 107 + m * 7, 0, 1.0 - m * 0.105, 0.9 - m * 0.105, 7, m % 2 ? 0xf2f2f2 : C.red, 6, false);
    k.cyl(0, 163, 0, 0.14, 0.05, 6, C.red, 4, false);
    for (const y of [60, 106, 135, 163]) k.lamp(0, y, 0, 1.6, 0xff3b30);
    for (let j = 0; j < 8; j++) k.lamp(Math.cos(j * 0.785) * 8.7, 51.5, Math.sin(j * 0.785) * 8.7, 1.1, 0xffe2a8);
    k.shade.round(0, 0, 10.5, 5.3);
    k.shade.round(0, 0, 2.8, 62, 5.3, 6);
    k.shade.round(0, 0, 8, 58, 49);
    k.shade.round(0, 0, 1.2, 165, 62, 4);
  },
};

// ---- Minor mosque ----------------------------------------------------------------------------------

const mosque: LandmarkDef = {
  id: 'mosque', kind: 'mosque', ground: 'plaza', w: 66, d: 76,
  name: ['Minor masjidi', 'Мечеть Минор', 'Minor Mosque'],
  solids: [[-29, -34, 29, 6], [-7.5, 6, 7.5, 10], [-20, 7, -16, 11], [16, 7, 20, 11], [-5.2, 20.8, 5.2, 31.2]],
  trees: [[-31, 14, 2, 1], [-31, 24, 2, 1], [-31, 34, 2, 1], [31, 14, 2, 1], [31, 24, 2, 1], [31, 34, 2, 1]],
  build(k) {
    k.ground(-33, -38, 33, 38, 0xe9e4d8);
    k.ground(-12, 10, 12, 38, 0xdcd6c8, 0.04);
    // the prayer hall in white marble, a band of blue tiles under the roof
    k.tbox(-22, -34, 22, 6, 0, [[k.s.marble, 10.5, true], [k.s.tile, 1.5, true]]);
    k.flat.floor(-22, -34, 22, 6, 12, 0xe6e2d8);
    k.cyl(0, 12, -16, 10.5, 10.5, 6, C.white, 20, false);
    k.tcyl(0, -16, 10.56, 16, [[k.s.tile, 2, true]], 0xffffff, 20);
    k.dome(0, 18, -16, 10.9, 11.5, C.turq, 20, 6, 0.18);
    finial(k, 0, 29.2, -16, 3.6);
    for (const [x, z] of [[-19, -31], [19, -31], [-19, 3], [19, 3]]) k.dome(x, 12, z, 2.6, 3, C.turq, 10, 3, 0.2);
    // the gateway and its two minarets
    k.box(-7.5, 0, 6, 7.5, 19, 9.95, C.white);
    k.face(-7.5, 9.97, 7.5, 9.97, 0, 19, k.s.portal, 0.376, 0.749);
    for (const x of [-18, 18]) minaret(k, x, 9, 1.9, 31, C.white);
    // open galleries down both sides
    for (const s of [-1, 1]) {
      k.box(s < 0 ? -29 : 22, 5.2, -30, s < 0 ? -22 : 29, 5.8, 6, C.white, { bottom: true });
      columns(k, s * 28.5, -29.5, s * 28.5, 5.5, 7, 5.2, 0.3, C.white);
    }
    k.fountain(0, 26, 5);
    k.bed(-22, 14, -14, 34);
    k.bed(14, 14, 22, 34);
    k.lamp(0, 24, -16, 2.4, 0x9fe8ec);
    k.shade.box(-22, -34, 22, 6, 12);
    k.shade.round(0, -16, 10.5, 26, 12);
    k.shade.box(-7.5, 6, 7.5, 10, 19);
    k.shade.box(-29, -30, -22, 6, 5.8, 5.2);
    k.shade.box(22, -30, 29, 6, 5.8, 5.2);
  },
};

// ---- Hazrati Imam ----------------------------------------------------------------------------------

const hazrati: LandmarkDef = {
  id: 'hazrati', kind: 'hazrati', ground: 'plaza', w: 104, d: 100,
  name: ['Hazrati Imom majmuasi', 'Комплекс Хазрати Имам', 'Hazrati Imam Complex'],
  solids: [[-30, -44, 30, -17], [-39, -18, -33, -12], [33, -18, 39, -12], [-48, -12, -18.5, 34], [26, 2, 46, 22]],
  trees: [[-8, 30, 2, 1], [8, 30, 2, 1], [-8, 42, 2, 1], [8, 42, 2, 1], [20, 40, 2, 1.1], [36, 36, 0, 1], [14, -6, 2, 0.9], [-14, -6, 2, 0.9]],
  build(k) {
    k.ground(-52, -50, 52, 50, 0xdccfb2);
    k.ground(-14, -12, 22, 26, C.lawn, 0.04);
    k.ground(-3, -17, 3, 50, 0xcbbd9d, 0.06);
    // the Friday mosque: a long hall, two blue domes, a porch on wooden columns, two tall minarets
    k.tbox(-30, -44, 30, -22, 0, [[k.s.arcade, 7], [k.s.brickwall, 4]]);
    k.flat.floor(-30, -44, 30, -22, 11, 0xc7b68f);
    for (const x of [-15, 15]) domed(k, x, -33, 6.3, 11, 4, 7.5, C.brick);
    k.box(-30, 7.6, -22, 30, 8.2, -17, 0xc9b58a, { bottom: true });
    columns(k, -27, -17.6, 27, -17.6, 10, 7.6, 0.28, C.wood);
    for (const x of [-36, 36]) minaret(k, x, -15, 2.7, 44, C.brick);
    k.shade.box(-30, -44, 30, -22, 11);
    k.shade.box(-30, -22, 30, -17, 8.2, 7.6);
    // Barak-khan madrasah, its gateway looking across the square
    k.tbox(-48, -12, -22, 34, 0, [[k.s.arcade, 7], [k.s.brickwall, 2]]);
    k.flat.floor(-48, -12, -22, 34, 9, 0xc7b68f);
    k.box(-22, 0, 4, -18.5, 17, 18, C.brick);
    k.face(-18.48, 18, -18.48, 4, 0, 17, k.s.portal, 0.001, 0.374);
    for (const z of [-3, 25]) domed(k, -35, z, 4.4, 9, 3, 5.4, C.brick, C.blue, 12);
    k.shade.box(-48, -12, -22, 34, 9);
    k.shade.box(-22, 4, -18.5, 18, 17);
    // the small library with the old Qur'an
    k.tbox(26, 2, 46, 22, 0, [[k.s.brickwall, 4], [k.s.brickwall, 4]]);
    k.flat.floor(26, 2, 46, 22, 8, 0xc7b68f);
    domed(k, 36, 12, 6, 8, 3, 6.5, C.brick);
    k.shade.box(26, 2, 46, 22, 8);
    k.bed(-12, 30, -5, 46, [0xd8413a, 0xf2e8d0, 0xd8413a]);
    k.bed(5, 30, 12, 46, [0xd8413a, 0xf2e8d0, 0xd8413a]);
  },
};

// ---- Chorsu bazaar ---------------------------------------------------------------------------------

const STALLS = [0xc2452f, 0x2f6fb0, 0xe0b23a, 0x3f8a57, 0xf0ece2];

const bazaar: LandmarkDef = {
  id: 'bazaar', kind: 'bazaar', ground: 'plaza', w: 70, d: 92,
  name: ['Chorsu bozori', 'Базар Чорсу', 'Chorsu Bazaar'],
  solids: [...roundSolid(0, 10, 33), [-33, -35.2, 33, -30.8], [-33, -43.2, 33, -38.8]],
  build(k) {
    k.ground(-35, -46, 35, 46, C.plaza);
    // the great dome over the market hall
    k.tcyl(0, 10, 28, 0, [[k.s.arcade, 7]], 0xffffff, 24);
    k.tcyl(0, 10, 28.15, 7, [[k.s.tile, 2, true]], 0xffffff, 24);
    k.dome(0, 9, 10, 28, 15, (j) => (j % 2 ? C.turq : C.turq2), 24, 6, 0.05);
    k.cyl(0, 23.6, 10, 3.6, 3.6, 2.2, 0xdccba6, 10, false);
    k.dome(0, 25.8, 10, 3.9, 3, 0x157d82, 10, 3, 0.2);
    finial(k, 0, 28.6, 10, 2.4);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.39;
      const x = Math.cos(a) * 30.6, z = 10 + Math.sin(a) * 30.6;
      k.cyl(x, 0, z, 3.5, 3.5, 5.2, 0xcdbb94, 10, false);
      k.dome(x, 5.2, z, 3.7, 3, C.turq, 10, 3, 0.15);
    }
    k.shade.round(0, 10, 28, 9, 0, 12);
    k.shade.round(0, 10, 19, 21, 9, 10);
    // rows of stalls under coloured awnings
    for (const z of [-33, -41]) {
      for (let i = 0; i < 12; i++) {
        const x = -30.3 + i * 5.5;
        k.box(x - 2.4, 2.5, z - 1.9, x + 2.4, 2.72, z + 1.9, STALLS[(i + (z < -35 ? 2 : 0)) % STALLS.length], { bottom: true });
        k.box(x - 2.1, 0, z - 1.1, x + 2.1, 0.95, z + 1.1, 0x9a7a55, { top: [0xe07b2a, 0x7fae3f, 0xc9372c, 0xe8c84a][i % 4] });
        k.box(x - 2.3, 0, z + 1.7, x - 2.15, 2.5, z + 1.85, 0x6c7177, { top: null });
        k.box(x + 2.15, 0, z + 1.7, x + 2.3, 2.5, z + 1.85, 0x6c7177, { top: null });
      }
      k.shade.box(-33, z - 1.9, 33, z + 1.9, 2.7, 2.5);
    }
  },
};

// ---- Kukeldash madrasah ----------------------------------------------------------------------------

const madrasah: LandmarkDef = {
  id: 'madrasah', kind: 'madrasah', ground: 'plaza', w: 54, d: 44,
  name: ['Ko‘kaldosh madrasasi', 'Медресе Кукельдаш', 'Kukeldash Madrasah'],
  solids: [[-25, -20, 25, 16], [-6.5, 16, 6.5, 19.5], [-27.3, 13.7, -22.7, 18.3], [22.7, 13.7, 27.3, 18.3]],
  build(k) {
    k.ground(-27, -22, 27, 22, 0xdccfb2);
    const rows: Row[] = [[k.s.arcade, 7], [k.s.brickwall, 2.5]];
    // four wings round a courtyard
    k.tbox(-25, 7, 25, 16, 0, rows);
    k.tbox(-25, -20, 25, -11, 0, rows);
    k.tbox(-25, -11, -15, 7, 0, rows);
    k.tbox(15, -11, 25, 7, 0, rows);
    for (const r of [[-25, 7, 25, 16], [-25, -20, 25, -11], [-25, -11, -15, 7], [15, -11, 25, 7]]) k.flat.floor(r[0], r[1], r[2], r[3], 9.5, 0xc7b68f);
    k.ground(-15, -11, 15, 7, C.lawn, 0.04);
    // the tall gateway, tiled in blue
    k.box(-6.5, 0, 16, 6.5, 20, 19.5, C.brick);
    k.face(-6.5, 19.52, 6.5, 19.52, 0, 20, k.s.portal, 0.001, 0.374);
    for (const [x, z] of [[-25, 16], [25, 16], [-25, -20], [25, -20]]) {
      k.cyl(x, 0, z, 2.3, 2.1, 11.5, C.brick, 8, false);
      k.tcyl(x, z, 2.2, 9, [[k.s.tile, 1.6, true]], 0xffffff, 8);
      k.dome(x, 11.5, z, 2.2, 2.6, C.turq, 8, 3, 0.25);
    }
    for (const x of [-11, 11]) domed(k, x, 11.5, 4.1, 9.5, 3, 5.2, C.brick, C.blue, 12);
    k.box(-8, 0, 19.5, 8, 0.4, 21.5, C.stone);
    k.shade.box(-25, -20, 25, 16, 9.5);
    k.shade.box(-6.5, 16, 6.5, 19.5, 20);
  },
};

// ---- the circus ------------------------------------------------------------------------------------

const circus: LandmarkDef = {
  id: 'circus', kind: 'circus', ground: 'plaza', w: 62, d: 70,
  name: ['Toshkent sirki', 'Ташкентский цирк', 'Tashkent Circus'],
  solids: [...roundSolid(0, -4, 24.5), [-4, 25.5, 4, 33.5]],
  build(k) {
    k.ground(-31, -35, 31, 35, C.plaza);
    k.disc(0, 0.04, -4, 29.5, C.pave, 28);
    // a ring of tall windows, a wide brim, and the ribbed dome like a skullcap
    k.tcyl(0, -4, 23, 0, [[k.s.marble, 7, true]], 0xffffff, 24);
    k.lathe(0, 7, -4, [[23, 0], [27.6, 0.5], [27.6, 1.5], [23.6, 1.6]], 0xece6d6, 24);
    k.tcyl(0, -4, 23.6, 8.6, [[k.s.tile, 2.6, true]], 0xffffff, 24);
    for (let j = 0; j < 24; j++) {
      const a0 = (j / 24) * Math.PI * 2, a1 = ((j + 1) / 24) * Math.PI * 2, am = (a0 + a1) / 2;
      const x0 = Math.cos(a0) * 24, z0 = -4 + Math.sin(a0) * 24, x1 = Math.cos(a1) * 24, z1 = -4 + Math.sin(a1) * 24;
      const xm = Math.cos(am) * 23.4, zm = -4 + Math.sin(am) * 23.4;
      k.flat.tri(x1, 11.2, z1, x0, 11.2, z0, xm, 14.6, zm, 0xf3ecd8);
    }
    k.dome(0, 11.2, -4, 23.2, 11, (j) => (j % 2 ? 0xd9c9a0 : 0xe9ddb9), 24, 6, 0.06);
    k.cyl(0, 21.8, -4, 3, 2.4, 2, 0xf3ecd8, 10);
    k.cyl(0, 23.8, -4, 1.2, 0.1, 4, C.gold, 6, false);
    for (let s = 0; s < 3; s++) k.box(-11 + s, 0, 19, 11 - s, 0.9 - s * 0.3, 21.5 + s * 1.6, C.stone);
    k.sign(0, 8, 23.7, 0, 1, 10, 2, k.paint.sign({ text: 'SIRK', bg: '#b3261e', fg: '#ffffff' }));
    k.fountain(0, 29.5, 3.8, 3.5);
    for (let j = 0; j < 12; j++) k.lamp(Math.cos(j * 0.524) * 27.8, 8.2, -4 + Math.sin(j * 0.524) * 27.8, 0.9, 0xffe2a8);
    k.shade.round(0, -4, 23.4, 11, 0, 12);
    k.shade.round(0, -4, 27.6, 8.6, 7, 12);
    k.shade.round(0, -4, 15, 20, 11, 10);
  },
};

// ---- Tashkent City ---------------------------------------------------------------------------------

const towers: LandmarkDef = {
  id: 'towers', kind: 'towers', ground: 'park', w: 118, d: 120,
  name: ['Tashkent City', 'Ташкент Сити', 'Tashkent City'],
  solids: [[-46, 22, -20, 42], [23, 24, 43, 44], [27, -43, 45, -17], [-50, -46, -10, -30], [-20, -12, 20, 12]],
  trees: [[-30, 8, 0, 0.8], [30, 6, 0, 0.8], [-34, -14, 0, 0.8], [30, -8, 2, 0.9], [0, 22, 2, 0.9], [-8, -24, 0, 0.8], [10, 50, 0, 0.8], [-10, 52, 0, 0.8], [52, 4, 2, 0.9], [-54, 4, 2, 0.9]],
  build(k) {
    k.ground(-59, -60, 59, 60, C.lawn);
    k.disc(0, 0.04, 0, 30, C.plaza, 24, 1, 0.66);
    k.ground(-4, 14, 4, 60, C.plaza, 0.04);
    k.ground(-59, 46, 59, 60, C.plaza, 0.045);
    // the lake with its fountains
    k.disc(0, 0.07, 0, 24, 0xd8d3c8, 24, 1, 0.62);
    k.disc(0, 0.1, 0, 23, 0x3f8fb0, 24, 1, 0.6);
    for (let j = -2; j <= 2; j++) k.cyl(j * 7, 0.1, 0, 0.3, 0.04, 5 - Math.abs(j), 0xeaf6ff, 5, false);
    // the tallest tower, stepping in towards a crown
    const T = k.s.tower;
    let y = glassTower(k, -33, 32, 13, 10, 4, 0, [[k.s.glassG, 4.5], [T, 97.2]], 0xffffff);
    octRoof(k, -33, 32, 13, 10, 4, y, C.dark);
    y = glassTower(k, -33, 32, 10.5, 8, 3.4, y, [[T, 14.4]], 0xeaf4ff);
    octRoof(k, -33, 32, 10.5, 8, 3.4, y, C.dark);
    y = glassTower(k, -33, 32, 7.5, 5.6, 2.6, y, [[T, 10.8]], 0xdcebff);
    octRoof(k, -33, 32, 7.5, 5.6, 2.6, y, 0xdfe6ea);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.beam(-33 + sx * 11, 0, 32 + sz * 8, -33 + sx * 5.2, y + 3, 32 + sz * 3.6, 0.35, 0.2, 0xf2f4f6, 4);
    k.cyl(-33, y, 32, 0.3, 0.06, 9, 0xf2f4f6, 5, false);
    k.lamp(-33, y + 9, 32, 1.6, 0xff3b30);
    k.shade.box(-46, 22, -20, 42, 101);
    k.shade.box(-40.5, 26.4, -25.5, 37.6, y, 101);
    // three more towers of glass
    y = k.tbox(23, 24, 43, 44, 0, [[k.s.glassG, 4.5], [T, 64.8]], 0xe2d2b4);
    k.flat.floor(23, 24, 43, 44, y, C.dark);
    k.box(22.4, y, 23.4, 43.6, y + 1.2, 44.6, 0xe9e2d2, { top: null });
    for (const [x, z] of [[23, 24], [43, 24], [23, 44], [43, 44]]) k.box(x - 0.5, y, z - 0.5, x + 0.5, y + 5, z + 0.5, 0xe9e2d2);
    k.shade.box(23, 24, 43, 44, y);
    y = k.tbox(27, -43, 45, -17, 0, [[k.s.glassG, 4.5], [k.s.glassM, 51]], 0xc9ecd9);
    k.flat.floor(27, -43, 45, -17, y, C.dark);
    k.box(31, y, -38, 41, y + 3, -22, 0xcfd5d9);
    k.shade.box(27, -43, 45, -17, y);
    y = k.tbox(-50, -46, -10, -30, 0, [[k.s.shopA, 4], [k.s.newM, 36]]);
    k.flat.floor(-50, -46, -10, -30, y, C.roof);
    k.shade.box(-50, -46, -10, -30, y);
  },
};

// ---- the Palace of Peoples' Friendship -------------------------------------------------------------

const friendship: LandmarkDef = {
  id: 'friendship', kind: 'friendship', ground: 'plaza', w: 84, d: 100,
  name: ['Xalqlar do‘stligi saroyi', 'Дворец Дружбы народов', 'Palace of Peoples’ Friendship'],
  solids: [[-38, -44, 38, 29], [10, 32, 36, 42], [-36, 32, -10, 42], [-4, 33, 4, 41]],
  trees: [[-39, 46, 2, 1], [39, 46, 2, 1], [-39, 36, 2, 1], [39, 36, 2, 1]],
  build(k) {
    k.ground(-42, -50, 42, 50, C.plaza);
    // a wide platform and steps
    k.box(-38, 0, -44, 38, 2.2, 22, 0xd8d2c6);
    k.box(-30, 0, 22, 30, 1.5, 25, 0xd8d2c6);
    k.box(-30, 0, 25, 30, 0.75, 28.5, 0xd8d2c6);
    // dark glass below; above it the great box wrapped in a white ornamental screen
    k.tbox(-29, -36, 29, 14, 2.2, [[k.s.glassG, 6.8, true]]);
    k.box(-33, 9, -40, 33, 9.6, 18, 0xe9e5dc, { bottom: true, top: null });
    k.tbox(-33, -40, 33, 18, 9.6, [[k.s.panjara, 14, true]]);
    k.flat.floor(-33, -40, 33, 18, 23.6, 0x8f8a80);
    k.box(-18, 23.6, -28, 18, 26.6, 6, 0xd9d3c6);
    columns(k, -31, 16, 31, 16, 12, 6.8, 0.4, 0xe9e5dc, 2.2);
    k.pool(10, 32, 36, 42, 5);
    k.pool(-36, 32, -10, 42, 5);
    // the blacksmith's family who took in fifteen orphans
    k.box(-4, 0, 33, 4, 1.4, 41, C.granite);
    for (const [x, h] of [[-2.4, 2.2], [-1.2, 3.1], [0, 4], [1.3, 3.4], [2.5, 2.4]]) {
      k.beam(x, 1.4, 37, x, 1.4 + h, 37, 0.5, 0.36, C.bronze, 5);
      k.ball(x, 1.75 + h, 37, 0.36, C.bronze, 6, 4);
    }
    for (let i = 0; i < 6; i++) k.lamp(-27.5 + i * 11, 6, 18.6, 1.3, 0xffe9b8);
    k.shade.box(-33, -40, 33, 18, 23.6, 9);
    k.shade.box(-29, -36, 29, 14, 9);
  },
};

// ---- the amusement park ----------------------------------------------------------------------------

const CABINS = [0xd8413a, 0xf2c230, 0x2f6fb0, 0x3f8a57, 0xe07b2a, 0x8e4a8a];
const PASTEL = [0xf2c9c9, 0xc9e2f2, 0xf2e6b8, 0xcfe8c9, 0xe8cdf0, 0xf5d9b0];

const funpark: LandmarkDef = {
  id: 'funpark', kind: 'funpark', ground: 'park', w: 124, d: 118,
  name: ['Ertaklar bog‘i', 'Парк сказок', 'Fairy-tale Park'],
  solids: [[-35, 33, -9, 47], [19, 5, 41, 15], [-42, -33, -2, -11], [-50, -54, 22, -42], [30, -44, 46, -28]],
  trees: [[-52, 20, 0, 1], [-50, 0, 0, 1], [52, -10, 0, 1], [52, 34, 2, 1], [0, 30, 2, 0.9], [8, -30, 0, 1], [-54, -30, 0, 1], [54, 52, 0, 0.9], [0, 52, 2, 0.9], [-56, 50, 0, 1]],
  build(k) {
    k.ground(-62, -59, 62, 59, C.lawn);
    k.ground(-26, 47, -18, 59, C.plaza, 0.04);
    k.ground(-26, -8, -18, 33, C.plaza, 0.04);
    k.ground(-50, -42, 46, -36, C.plaza, 0.04);
    k.ground(-18, 6, 30, 12, C.plaza, 0.04);
    // the castle gate
    k.box(-30, 0, 35, -14, 15, 45, 0xf3ead8);
    k.face(-27, 45.03, -17, 45.03, 0, 12, k.s.portal, 0.376, 0.749);
    for (let i = 0; i < 8; i++) k.box(-30 + i * 2.1, 15, 44, -29 + i * 2.1, 16.2, 45, 0xf3ead8);
    for (const [x, z, r, h, c] of [[-32, 44, 2.6, 20, 0xf7f0e2], [-12, 44, 2.6, 23, 0xf7f0e2], [-30, 36, 2.2, 17, 0xf1c9cf], [-14, 36, 2.2, 26, 0xf1c9cf], [-22, 40, 3.2, 30, 0xf7f0e2]]) {
      k.cyl(x, 0, z, r, r, h, c, 10, false);
      k.lathe(x, h, z, [[r, 0], [r * 1.25, 0.4], [r * 1.25, 1.2], [r * 1.1, 1.2]], c, 10);
      k.cyl(x, h + 1.2, z, r * 1.2, 0, r * 3, 0x2f6fc0, 10, false);
      k.ball(x, h + 1.2 + r * 3, z, 0.3, C.gold, 5, 3);
      k.shade.round(x, z, r, h + r * 2, 0, 6);
    }
    k.shade.box(-30, 35, -14, 45, 15);
    // the big wheel
    const WX = 30, WZ = 10, WY = 26, R = 22;
    for (const dz of [-1.7, 1.7]) {
      for (let j = 0; j < 24; j++) {
        const a0 = (j / 24) * Math.PI * 2, a1 = ((j + 1) / 24) * Math.PI * 2;
        k.beam(WX + Math.cos(a0) * R, WY + Math.sin(a0) * R, WZ + dz, WX + Math.cos(a1) * R, WY + Math.sin(a1) * R, WZ + dz, 0.24, 0.24, 0xf2f4f6, 3);
        if (j % 2 === 0) k.beam(WX, WY, WZ + dz, WX + Math.cos(a0) * R, WY + Math.sin(a0) * R, WZ + dz, 0.13, 0.13, 0xdfe6ea, 3);
      }
      for (const sx of [-1, 1]) k.beam(WX + sx * 10, 0, WZ + dz * 2.6, WX, WY, WZ + dz * 1.15, 0.55, 0.38, 0x2f6fc0, 4);
    }
    k.beam(WX, WY, WZ - 2.2, WX, WY, WZ + 2.2, 1.3, 1.3, 0xd8413a, 8);
    for (let j = 0; j < 24; j++) {
      const a = (j / 24) * Math.PI * 2;
      const x = WX + Math.cos(a) * R, y = WY + Math.sin(a) * R;
      k.beam(x, y, WZ - 1.7, x, y, WZ + 1.7, 0.12, 0.12, 0xdfe6ea, 3);
      k.box(x - 0.85, y - 2.3, WZ - 0.8, x + 0.85, y - 0.5, WZ + 0.8, CABINS[j % CABINS.length], { bottom: true });
      k.lamp(x, y, WZ, 0.9, j % 2 ? 0xffd76a : 0xff6fb0);
    }
    k.shade.box(WX - R, WZ - 0.6, WX + R, WZ + 0.6, WY + 2, WY - 2);
    k.shade.box(WX - 1, WZ - 0.6, WX + 1, WZ + 0.6, WY + R, 0);
    // a lake, a street of little coloured houses, a striped tent
    k.disc(-22, 0.06, -22, 21, 0xd8d3c8, 22, 1, 0.56);
    k.disc(-22, 0.09, -22, 20, 0x3f8fb0, 22, 1, 0.54);
    k.cyl(-22, 0.09, -22, 0.3, 0.04, 6, 0xeaf6ff, 5, false);
    for (let i = 0; i < 6; i++) {
      const x0 = -50 + i * 12, h = 7 + (i % 3) * 3;
      const rows: Row[] = [[k.s.shopA, 4], [k.s.shopU, h - 4]];
      k.tbox(x0, -54, x0 + 12, -42, 0, rows, PASTEL[i]);
      const roof = i % 2 ? 0x8c4b38 : 0x5d6b7a;
      k.flat.quad(x0, h, -42, x0 + 12, h, -42, x0 + 12, h + 3, -48, x0, h + 3, -48, roof);
      k.flat.quad(x0 + 12, h, -54, x0, h, -54, x0, h + 3, -48, x0 + 12, h + 3, -48, roof);
      k.flat.tri(x0 + 12, h, -42, x0 + 12, h, -54, x0 + 12, h + 3, -48, PASTEL[i]);
      k.flat.tri(x0, h, -54, x0, h, -42, x0, h + 3, -48, PASTEL[i]);
      k.shade.box(x0, -54, x0 + 12, -42, h + 1.5);
    }
    k.lathe(38, 0, -36, [[8, 0], [8, 3.2], [0.5, 8.4]], (j) => (j % 2 ? 0xd8413a : 0xf4f1ea), 16);
    k.cyl(38, 8.4, -36, 0.1, 0.1, 2.4, 0x6c7177, 4, false);
    k.shade.round(38, -36, 8, 5.5);
  },
};

/** Every sight by id; the first eight stand inside the mapped centre. */
export const LANDMARKS: Record<string, LandmarkDef> = {
  hotel, square, chimes, forums, museum, theatre, independence,
  tvtower, mosque, hazrati, bazaar, madrasah, circus, towers, friendship, funpark,
};

// ---- street furniture ------------------------------------------------------------------------------

/** A way down to the metro: stairs behind a parapet, a glass roof, the blue M on a mast. `name` is the station. */
export function metroEntrance(name: string): ModelDef {
  return {
    w: 4.8, d: 9,
    solids: [[-1.7, -3.8, 1.7, 3.8]],
    build(k) {
      k.box(-1.7, 0, -3.8, -1.45, 1.05, 3.8, 0x9aa0a6);
      k.box(1.45, 0, -3.8, 1.7, 1.05, 3.8, 0x9aa0a6);
      k.box(-1.7, 0, -3.8, 1.7, 1.05, -3.55, 0x9aa0a6);
      k.ground(-1.45, -3.55, 1.45, 3.8, 0x33363b, 0.03);
      for (let s = 0; s < 4; s++) k.ground(-1.45, 2.6 - s * 1.5, 1.45, 3.0 - s * 1.5, 0x6c7177, 0.05);
      for (const [x, z] of [[-1.58, -3.6], [1.58, -3.6], [-1.58, 3.6], [1.58, 3.6]]) k.box(x - 0.07, 1.05, z - 0.07, x + 0.07, 2.9, z + 0.07, 0x5b6470, { top: null });
      k.box(-1.9, 2.9, -4, 1.9, 3.06, 4, 0x8fc0dc, { bottom: true });
      k.box(-1.9, 3.06, 3.7, 1.9, 3.7, 4, 0x1450a8, { bottom: true });
      k.sign(0, 3.38, 4.02, 0, 1, 3.6, 0.56, k.paint.sign({ text: name, bg: '#1450a8', fg: '#ffffff' }, 384, 64));
      k.box(-2.35, 0, 4.3, -2.19, 5.2, 4.46, 0x5b6470);
      const m = k.paint.picto('metro');
      k.sign(-2.27, 5.9, 4.5, 0, 1, 1.5, 1.5, m, true);
      k.sign(-2.2, 5.9, 4.38, 1, 0, 1.5, 1.5, m, true);
      k.lamp(-2.27, 5.9, 4.38, 1.1, 0x9fc8ff);
      k.shade.box(-1.9, -4, 1.9, 4, 3.06, 2.9);
    },
  };
}

/** A bus shelter, open towards +z. */
export const busStop: ModelDef = {
  w: 6.4, d: 1.6,
  solids: [[-2.5, -0.75, 2.5, -0.45]],
  build(k) {
    k.box(-2.6, 2.5, -0.8, 2.6, 2.64, 0.8, 0x2f6fb0, { bottom: true });
    k.box(-2.5, 0.35, -0.72, 2.5, 2.3, -0.66, 0x9fc3d8);
    for (const x of [-2.5, 2.5]) k.box(x - 0.06, 0, -0.75, x + 0.06, 2.5, -0.63, 0x4a4d52, { top: null });
    k.box(-1.6, 0.42, -0.55, 1.6, 0.5, -0.15, 0x8a6a48);
    for (const x of [-1.4, 1.4]) k.box(x - 0.04, 0, -0.4, x + 0.04, 0.42, -0.3, 0x4a4d52, { top: null });
    k.box(3.0, 0, 0.3, 3.1, 3.1, 0.4, 0x4a4d52);
    k.sign(3.05, 2.65, 0.42, 1, 0, 0.9, 0.9, k.paint.picto('bus'), true);
    k.shade.box(-2.6, -0.8, 2.6, 0.8, 2.64, 2.5);
  },
};
