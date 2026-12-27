// The old buildings of Samarkand, Bukhara and the valley: colleges with a tall tiled gateway, two leaning minarets and blue domes, and mausoleums
// under a ribbed dome. In the model's own coordinates +z is the front.
import type { Kit, Row } from './kit';
import { C, domed, finial, minaret, type ModelDef, type R4 } from './landmarks';

interface College {
  w: number; d: number;
  /** height of the wings, the gateway (half its width, height) and the minarets; without a height there are none */
  wing: number; gate: [number, number]; minaret: number;
  /** domes over the front wing: x, radius, colour */
  domes: [number, number, number][];
  /** a second hall with a great dome at the back */
  hall?: { r: number; col: number };
}
const SAND = 0xdccfb2, ROOF = 0xc7b68f, TURQ = 0x1ea5ab, LIGHT = 0x3fb7c9;

/** Four wings round a courtyard. The gateway is `C.brick` with the tiled arch of the atlas on both faces. */
export function college(o: College): ModelDef {
  const x = o.w / 2 - 2, z = o.d / 2 - 4, deep = Math.min(13, o.d * 0.2), side = Math.min(11, o.w * 0.17), [gw, gh] = o.gate;
  const solids: R4[] = [[-x, z - deep, x, z], [-x, -z, x, -z + deep], [-x, -z + deep, -x + side, z - deep], [x - side, -z + deep, x, z - deep], [-gw, z, gw, z + 3.4]];
  if (o.minaret) for (const s of [-1, 1]) solids.push([s * x - 2.4, z - 2.4, s * x + 2.4, z + 2.4]);
  return {
    w: o.w, d: o.d, solids,
    build(k: Kit) {
      k.ground(-o.w / 2, -o.d / 2, o.w / 2, o.d / 2, SAND);
      const rows: Row[] = [[k.s.arcade, o.wing * 0.42], [k.s.arcade, o.wing * 0.42], [k.s.tile, o.wing * 0.16, true]];
      for (const r of solids.slice(0, 4)) { k.tbox(r[0], r[1], r[2], r[3], 0, rows); k.flat.floor(r[0], r[1], r[2], r[3], o.wing, ROOF); k.shade.box(r[0], r[1], r[2], r[3], o.wing); }
      k.ground(-x + side, -z + deep, x - side, z - deep, 0xcbbd9d, 0.04);
      const gate = (z0: number, z1: number, face: number, hh: number, hw: number): void => {
        k.box(-hw, 0, Math.min(z0, z1), hw, hh, Math.max(z0, z1), C.brick);
        if (face > 0) k.face(-hw, z1 + 0.03, hw, z1 + 0.03, 0, hh, k.s.portal, 0.001, 0.374); else k.face(hw, z0 - 0.03, -hw, z0 - 0.03, 0, hh, k.s.portal, 0.001, 0.374);
        k.shade.box(-hw, Math.min(z0, z1), hw, Math.max(z0, z1), hh);
      };
      gate(z - 3, z + 3.4, 1, gh, gw);
      gate(-z + deep - 0.4, -z + deep + 2, 1, gh * 0.72, gw * 0.8);
      if (o.minaret) for (const s of [-1, 1]) minaret(k, s * x, z, 2.5, o.minaret, C.brick);
      for (const s of [-1, 1]) { k.cyl(s * x, 0, -z, 1.9, 1.6, o.wing + 3, C.brick, 8, false); k.dome(s * x, o.wing + 3, -z, 1.8, 2, TURQ, 8, 3, 0.25); }
      for (const [dx, r, col] of o.domes) domed(k, dx, z - deep / 2, r, o.wing, r * 0.95, r * 1.25, C.brick, (j) => (j % 2 ? col : TURQ), 20);
      if (o.hall) { const h = o.hall; k.box(-h.r - 2, 0, -z, h.r + 2, gh * 0.62, -z + h.r * 2 + 4, C.brick); domed(k, 0, -z + h.r + 2, h.r, gh * 0.62, h.r * 0.7, h.r * 1.3, C.brick, (j) => (j % 2 ? h.col : TURQ), 28); }
      k.box(-gw - 1.5, 0, z + 3.4, gw + 1.5, 0.35, z + 5, C.stone);
      for (const s of [-1, 1]) k.lamp(s * (gw + 2), 1.4, z + 4, 3, 0xffd9a0);
      k.lamp(0, 5, z + 5, 5, 0xffd9a0);
    },
  };
}

/** A tomb under one great ribbed dome, with a gateway standing before it. */
export function tomb(o: { w: number; d: number; r: number; h: number; dome: number; gate: number; minarets?: number }): ModelDef {
  const gz = o.d / 2 - 5, dz = -o.d / 2 + o.r + 6, b = o.r * 1.12;
  return {
    w: o.w, d: o.d, solids: [[-b, dz - b, b, dz + b], [-7, gz - 1.6, -3, gz + 1.6], [3, gz - 1.6, 7, gz + 1.6], ...(o.minarets ? [[-b - 7, dz + b - 2, -b - 3, dz + b + 2], [b + 3, dz + b - 2, b + 7, dz + b + 2]] as R4[] : [])],
    trees: [[-o.w / 2 + 5, gz - 6, 2, 0.9], [o.w / 2 - 5, gz - 6, 2, 0.9]],
    build(k: Kit) {
      k.ground(-o.w / 2, -o.d / 2, o.w / 2, o.d / 2, SAND);
      k.ground(-2.6, dz + b, 2.6, o.d / 2, 0xf0e8d6, 0.05);
      // eight walls, a drum with a band of writing, and the dome with its ribs
      k.tcyl(0, dz, b, 0, [[k.s.tile, 1.2, true], [k.s.arcade, o.h - 2.6], [k.s.tile, 1.4, true]], 0xffffff, 8);
      k.disc(0, o.h, dz, b, ROOF, 8, 1, 1, k.flat);
      k.cyl(0, o.h, dz, o.r * 0.86, o.r * 0.86, o.r * 0.8, C.brick, 28, false);
      k.tcyl(0, dz, o.r * 0.87, o.h + o.r * 0.16, [[k.s.tile, o.r * 0.42, true]], 0xffffff, 28);
      k.dome(0, o.h + o.r * 0.8, dz, o.r * 0.98, o.dome, (j) => (j % 2 ? 0x1b8fb0 : LIGHT), 36, 8, 0.12);
      finial(k, 0, o.h + o.r * 0.8 + o.dome - 0.3, dz, 2.6);
      if (o.minarets) for (const s of [-1, 1]) minaret(k, s * (b + 5), dz + b, 1.9, o.minarets, C.brick);
      // the gateway: open in the middle
      for (const s of [-1, 1]) k.box(Math.min(s * 3, s * 7), 0, gz - 1.6, Math.max(s * 3, s * 7), o.gate, gz + 1.6, C.brick);
      k.box(-3, o.gate * 0.68, gz - 1.6, 3, o.gate, gz + 1.6, C.brick, { bottom: true });
      for (const s of [-1, 1]) for (const f of [1, -1]) k.face(f > 0 ? Math.min(s * 3, s * 7) : Math.max(s * 3, s * 7), gz + f * 1.63, f > 0 ? Math.max(s * 3, s * 7) : Math.min(s * 3, s * 7), gz + f * 1.63, 0, o.gate, k.s.tile, 0, 1.2);
      k.shade.round(0, dz, b, o.h, 0, 8); k.shade.round(0, dz, o.r * 0.9, o.h + o.r * 0.8 + o.dome * 0.8, o.h, 14); k.shade.box(-7, gz - 1.6, 7, gz + 1.6, o.gate);
      k.lamp(0, 4, dz + b + 1, 4, 0xffd9a0); for (const s of [-1, 1]) k.lamp(s * (b + 1), 2, dz + b, 3, 0x9fdcff);
    },
  };
}

/** A lane of small tombs going up a hill: one blue dome after the other. */
export const street = (w: number, d: number, n: number): ModelDef => {
  const at = Array.from({ length: n }, (_, i) => ({ s: i % 2 ? 1 : -1, z: d / 2 - 12 - (i * (d - 22)) / Math.max(1, n - 1), r: 3.4 + (i % 3) * 0.7 }));
  return {
    w, d, solids: [...at.map(({ s, z, r }): R4 => [s * 9 - r - 1.4, z - r - 1.4, s * 9 + r + 1.4, z + r + 1.4]), [-7, d / 2 - 4, -3, d / 2 - 1], [3, d / 2 - 4, 7, d / 2 - 1]],
    trees: [[-w / 2 + 4, d / 2 - 8, 2, 1], [w / 2 - 4, d / 2 - 8, 2, 1], [-w / 2 + 4, 0, 2, 1.1], [w / 2 - 4, -d / 4, 2, 1]],
    build(k: Kit) {
      k.ground(-w / 2, -d / 2, w / 2, d / 2, 0xcabb98);
      k.ground(-3, -d / 2 + 4, 3, d / 2, 0xe2d8c2, 0.05);
      for (const s of [-1, 1]) k.box(Math.min(s * 3, s * 7), 0, d / 2 - 4, Math.max(s * 3, s * 7), 13, d / 2 - 1, C.brick);
      k.box(-3, 9, d / 2 - 4, 3, 13, d / 2 - 1, C.brick, { bottom: true });
      at.forEach(({ s, z, r }, i) => {
        const b = r + 1.2, hh = 6 + (i % 3);
        k.box(s * 9 - b, 0, z - b, s * 9 + b, hh, z + b, C.brick);
        // the front with its tiles looks at the lane
        if (s < 0) k.face(s * 9 + b + 0.03, z + b, s * 9 + b + 0.03, z - b, 0, hh + 1.6, k.s.portal, 0.001, 0.374); else k.face(s * 9 - b - 0.03, z - b, s * 9 - b - 0.03, z + b, 0, hh + 1.6, k.s.portal, 0.001, 0.374);
        domed(k, s * 9, z, r, hh, r * 0.6, r * 1.2, C.brick, i % 3 === 1 ? (j) => (j % 2 ? 0x2a7fc0 : TURQ) : TURQ, 16);
        k.shade.box(s * 9 - b, z - b, s * 9 + b, z + b, hh);
      });
      k.lamp(0, 3, d / 2 - 6, 5, 0xffd9a0); k.lamp(0, 3, 0, 5, 0xffd9a0);
    },
  };
};

/** An open square between the great buildings: a pattern in the paving, a low pool with a fountain, and light in the evening. */
export const square = (w: number, d: number): ModelDef => ({
  w, d, solids: [[-7, d / 2 - 37, 7, d / 2 - 23]],
  build(k: Kit) {
    k.ground(-w / 2, -d / 2, w / 2, d / 2, 0xd9c9a4);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) if ((i + j) % 2) k.ground(-w / 2 + 5 + (i * (w - 10)) / 6, -d / 2 + 4 + (j * (d - 8)) / 9, -w / 2 + 5 + ((i + 1) * (w - 10)) / 6, -d / 2 + 4 + ((j + 1) * (d - 8)) / 9, 0xcab68b, 0.03);
    k.fountain(0, d / 2 - 30, 6, 4);
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++) { const z = -d / 2 + 14 + j * ((d - 28) / 3), x = s * (w / 2 - 4); k.box(x - 0.3, 0, z - 0.3, x + 0.3, 1.1, z + 0.3, C.brick); k.lamp(x, 1.5, z, 3, 0xffd9a0); }
  },
});

// ---- Bukhara and the valley -----------------------------------------------------------------------------------------------

/** One great brick tower standing by itself: rings of patterned brick, and a lantern with arches on top. */
export const tower = (r: number, h: number): ModelDef => ({
  w: r * 4, d: r * 4, solids: [[-r, -r, r, r]],
  build(k: Kit) {
    k.ground(-r * 2, -r * 2, r * 2, r * 2, SAND);
    k.cyl(0, 0, 0, r * 1.12, r * 1.08, 1.6, C.stone, 16, false);
    k.cyl(0, 1.6, 0, r, r * 0.68, h * 0.84, C.brick, 20, false);
    for (let i = 0; i < 9; i++) { const u = 0.08 + i * 0.1, q = r * (1 - 0.32 * u); k.cyl(0, 1.6 + h * 0.84 * u, 0, q + 0.12, q + 0.1, i === 7 ? 1.7 : 0.8, i === 7 ? TURQ : i % 2 ? 0xbf9c66 : 0xe0c795, 20, false); }
    k.lathe(0, h * 0.84 + 1.6, 0, [[r * 0.68, 0], [r * 1.02, 1.8], [r * 1.02, 2.3], [r * 0.8, 2.3]], C.brick, 16);
    k.tcyl(0, 0, r * 0.8, h * 0.84 + 3.9, [[k.s.arcade, h * 0.09]], 0xffffff, 16);
    k.lathe(0, h * 0.93 + 3.9, 0, [[r * 0.8, 0], [r * 1.05, 1.2], [r * 1.05, 1.6], [r * 0.5, 2.6], [r * 0.2, 4.6], [0, 5.2]], C.brick, 16);
    k.shade.round(0, 0, r, h + 5, 0, 12);
    k.lamp(0, h * 0.88 + 3, 0, 6, 0xffd9a0); for (const s of [-1, 1]) k.lamp(s * (r + 1), 1.5, r + 1, 5, 0xffd9a0);
  },
});

/** The citadel: a hill behind bulging mud walls with ribs, and a gate between two round towers. */
export function fortress(w: number, d: number, h: number): ModelDef {
  const x = w / 2 - 7, z = d / 2 - 14;
  return {
    w, d, solids: [[-x, -z, x, z], [-11, z, -5, z + 6], [5, z, 11, z + 6]],
    build(k: Kit) {
      k.ground(-w / 2, -d / 2, w / 2, d / 2, SAND);
      const MUD = 0xcdb084, rib = 0xb99a6d;
      k.box(-x, 0, -z, x, h, z, MUD, { top: 0xbfa678 });
      // round ribs lean out of the wall every few metres, and teeth stand on top
      const side = (ax: number, az: number, bx: number, bz: number): void => {
        const L = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(L / 9));
        for (let i = 0; i <= n; i++) { const u = i / n, px = ax + (bx - ax) * u, pz = az + (bz - az) * u; if (pz === z && Math.abs(px) < 12) continue; k.cyl(px, 0, pz, 3.4, 2, h + 0.6, i % 2 ? rib : MUD, 8); }
        const m = Math.round(L / 3.2);
        for (let i = 0; i < m; i++) { const u = (i + 0.5) / m, px = ax + (bx - ax) * u, pz = az + (bz - az) * u; k.box(px - 0.8, h, pz - 0.8, px + 0.8, h + 1.7, pz + 0.8, MUD); }
      };
      side(-x, z, x, z); side(x, z, x, -z); side(x, -z, -x, -z); side(-x, -z, -x, z);
      for (const s of [-1, 1]) { k.cyl(s * 8, 0, z + 2.5, 3.6, 3, h * 1.18, C.brick, 14); k.cyl(s * 8, h * 1.18, z + 2.5, 2.6, 2.6, 3, C.wood, 8, false); k.dome(s * 8, h * 1.18 + 3, z + 2.5, 3, 1.6, C.brick, 10, 3); }
      k.box(-5, 0, z, 5, h * 0.98, z + 2.6, C.brick); k.face(-3.6, z + 2.64, 3.6, z + 2.64, 0, h * 0.8, k.s.portal, 0.001, 0.374);
      k.box(-7, h * 0.98, z + 0.4, 7, h * 0.98 + 3.4, z + 2.2, C.cream); for (let i = -2; i <= 2; i++) k.box(i * 2.6 - 0.9, h + 0.4, z + 2.2, i * 2.6 + 0.9, h + 2.4, z + 2.3, C.wood);
      // the old halls behind the wall
      for (const [a, b, q, t] of [[-0.45, -0.3, 13, 7], [0.4, 0.25, 11, 6], [0.1, -0.45, 16, 5]]) { k.box(a * x - q, h, b * z - q * 0.6, a * x + q, h + t, b * z + q * 0.6, C.brick, { top: ROOF }); }
      domed(k, -0.45 * x, -0.3 * z, 5, h + 7, 2, 5, C.brick, TURQ);
      // the ramp up to the gate
      k.box(-3.4, 0, z + 2.6, 3.4, 0.5, d / 2 - 2, C.stone);
      k.shade.box(-x, -z, x, z, h); for (const s of [-1, 1]) { k.shade.round(s * 8, z + 2.5, 3.4, h * 1.18 + 4, 0); k.lamp(s * 12, 1.5, z + 5, 6, 0xffcf8a); }
      k.lamp(0, 5, z + 5, 6, 0xffcf8a); for (let i = -3; i <= 3; i++) if (i) k.lamp(i * w * 0.13, 1.2, z + 5, 5, 0xffb870);
    },
  };
}

/** Four thick little towers under blue domes, and a hall in their middle. */
export const four = (): ModelDef => ({
  w: 26, d: 24, solids: [[-5.5, -5.5, 5.5, 5.5], ...[-1, 1].flatMap((a) => [-1, 1].map((b): R4 => [a * 5.6 - 2.2, b * 5.6 - 2.2, a * 5.6 + 2.2, b * 5.6 + 2.2]))],
  trees: [[-10, 8, 2, 0.9], [10, 8, 2, 0.9]],
  build(k: Kit) {
    k.ground(-13, -12, 13, 12, SAND);
    k.box(-5.5, 0, -5.5, 5.5, 9, 5.5, C.brick, { top: ROOF }); k.face(-2.6, 5.54, 2.6, 5.54, 0, 7.2, k.s.portal, 0.001, 0.374);
    k.dome(0, 9, 0, 4, 2.6, C.brick, 16, 4);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      k.cyl(a * 5.6, 0, b * 5.6, 2.3, 2, 13.5, C.brick, 14, false); k.tcyl(a * 5.6, b * 5.6, 2.12, 11.4, [[k.s.tile, 1.5, true]], 0xffffff, 14);
      k.dome(a * 5.6, 13.5, b * 5.6, 2.3, 3.2, (j) => (j % 2 ? LIGHT : TURQ), 16, 6, 0.2); finial(k, a * 5.6, 16.5, b * 5.6, 1.7); k.shade.round(a * 5.6, b * 5.6, 2.2, 16, 0);
      k.lamp(a * 8.4, 1, b * 8.4, 3, 0xffd9a0);
    }
    k.shade.box(-5.5, -5.5, 5.5, 5.5, 9);
  },
});

/** The tomb of the Samanids: a cube of woven brick, a dome, and four small ones on the corners. */
export const cube = (): ModelDef => ({
  w: 44, d: 44, solids: [[-6.4, -6.4, 6.4, 6.4]],
  trees: [[-17, 14, 0, 1], [17, 14, 0, 1], [-17, -14, 0, 1.1], [17, -14, 0, 1.1]],
  build(k: Kit) {
    k.ground(-22, -22, 22, 22, C.lawn); k.ground(-11, -11, 11, 11, SAND, 0.04); k.ground(-2.4, 6, 2.4, 22, 0xe2d8c2, 0.05);
    k.box(-6, 0, -6, 6, 10.4, 6, C.brick, { top: ROOF });
    for (const s of [-1, 1]) for (const f of [-1, 1]) k.cyl(s * 5.9, 0, f * 5.9, 1.1, 0.8, 10.6, 0xbf9c66, 10, false);
    for (let i = 0; i < 13; i++) k.box(-6.07, 0.6 + i * 0.62, -6.07, 6.07, 0.82 + i * 0.62, 6.07, i % 2 ? 0xc3a26c : 0xe0c795);
    for (let i = -4; i <= 4; i++) for (const f of [-1, 1]) { k.box(i * 1.25 - 0.32, 8.9, f * 6.1 - 0.1, i * 1.25 + 0.32, 10, f * 6.1 + 0.1, 0x6f5a3a); k.box(f * 6.1 - 0.1, 8.9, i * 1.25 - 0.32, f * 6.1 + 0.1, 10, i * 1.25 + 0.32, 0x6f5a3a); }
    for (const f of [1, -1]) k.face(-2.2 * f, f * 6.14, 2.2 * f, f * 6.14, 0, 6.6, k.s.portal, 0.001, 0.374, 0xe8d3a8);
    k.dome(0, 10.4, 0, 5, 4.6, C.brick, 24, 6, 0.05);
    for (const s of [-1, 1]) for (const f of [-1, 1]) k.dome(s * 4.9, 10.4, f * 4.9, 1, 1.6, C.brick, 10, 3);
    k.shade.box(-6, -6, 6, 6, 10.4); k.shade.round(0, 0, 4.6, 14.4, 10.4);
    for (const s of [-1, 1]) for (const f of [-1, 1]) k.lamp(s * 9, 0.6, f * 9, 4, 0xffd9a0);
  },
});

/** A mosque with a veranda on tall carved wooden columns; `domes`: over the hall behind. */
export function veranda(o: { w: number; d: number; h: number; domes?: number; minaret?: number; pool?: boolean }): ModelDef {
  const x = o.w / 2 - 3, z1 = o.d / 2 - (o.pool ? 24 : 5), deep = Math.min(11, o.d * 0.28), z0 = -o.d / 2 + 3, n = Math.max(4, Math.round((o.w - 6) / 5.4));
  return {
    w: o.w, d: o.d, solids: [[-x, z0, x, z1 - deep], ...(o.minaret ? [[x - 1, z1 + 1, x + 3, z1 + 5] as R4] : []), ...(o.pool ? [[-9, z1 + 5, 9, o.d / 2 - 3] as R4] : [])],
    trees: [[-o.w / 2 + 2.5, o.d / 2 - 4, 0, 0.9], [o.w / 2 - 2.5, -o.d / 2 + 2, 0, 0.9]],
    build(k: Kit) {
      k.ground(-o.w / 2, -o.d / 2, o.w / 2, o.d / 2, SAND);
      k.tbox(-x, z0, x, z1 - deep, 0, [[k.s.arcade, o.h - 1.2], [k.s.tile, 1.2, true]]); k.flat.floor(-x, z0, x, z1 - deep, o.h, ROOF);
      k.face(-3, z1 - deep + 0.05, 3, z1 - deep + 0.05, 0, o.h * 0.85, k.s.portal, 0.001, 0.374);
      k.box(-x, 0, z1 - deep, x, 0.5, z1, C.stone);
      for (let i = 0; i <= n; i++) for (const q of deep > 7 ? [0.6, deep * 0.5] : [0.6]) { const px = -x + 0.8 + (i * (2 * x - 1.6)) / n; k.cyl(px, 0.5, z1 - q, 0.5, 0.5, 0.7, C.stone, 6); k.cyl(px, 1.2, z1 - q, 0.34, 0.2, o.h - 2.4, C.wood, 7, false); k.cyl(px, o.h - 1.2, z1 - q, 0.22, 0.8, 1.2, 0x9b6b3a, 7, false); }
      k.box(-x - 0.6, o.h, z1 - deep, x + 0.6, o.h + 1.1, z1 + 0.8, 0x8a5f35, { top: ROOF, bottom: true });
      for (let i = 0; i < n; i++) k.box(-x + 0.6 + (i * (2 * x - 1.2)) / n, o.h + 0.25, z1 + 0.8, -x + 0.2 + ((i + 1) * (2 * x - 1.2)) / n, o.h + 0.85, z1 + 0.86, i % 2 ? TURQ : 0xd9b24c);
      const m = o.domes ?? 0;
      for (let i = 0; i < m; i++) { const r = i === (m - 1) / 2 ? 5.4 : 3.6; domed(k, (i - (m - 1) / 2) * (o.w / (m + 0.6)), (z0 + z1 - deep) / 2, r, o.h, r * 0.6, r * 1.2, C.brick, (j) => (j % 2 ? LIGHT : TURQ), 18); }
      if (o.minaret) minaret(k, x + 1, z1 + 3, 1.8, o.minaret, C.brick);
      if (o.pool) k.pool(-9, z1 + 5, 9, o.d / 2 - 3);
      k.shade.box(-x, z0, x, z1, o.h); k.lamp(0, 3.5, z1 - 3, 6, 0xffd9a0); for (const s of [-1, 1]) k.lamp(s * x * 0.7, 3.5, z1 - 3, 5, 0xffd9a0);
    },
  };
}

/** A covered bazaar: rows of stalls under one long roof, and a blue dome over the crossing. */
export const bazaar = (w: number, d: number, r = 13): ModelDef => ({
  w, d, solids: [[-w / 2 + 4, -d / 2 + 5, w / 2 - 4, d / 2 - 14]],
  build(k: Kit) {
    const x = w / 2 - 4, z0 = -d / 2 + 5, z1 = d / 2 - 14, m = (z0 + z1) / 2;
    k.ground(-w / 2, -d / 2, w / 2, d / 2, C.plaza);
    k.tbox(-x, z0, x, z1, 0, [[k.s.arcade, 5.4], [k.s.tile, 1, true]]); k.flat.floor(-x, z0, x, z1, 6.4, 0xb9c4c9);
    k.cyl(0, 6.4, m, r, r, 3, C.brick, 24, false); k.tcyl(0, m, r + 0.05, 7, [[k.s.tile, 2, true]], 0xffffff, 24); k.dome(0, 9.4, m, r * 1.05, r * 0.62, (j) => (j % 2 ? LIGHT : TURQ), 32, 6, 0.05); finial(k, 0, 9.2 + r * 0.62, m, 3);
    k.box(-6, 0, z1, 6, 9.5, z1 + 2, C.brick); k.face(-4.4, z1 + 2.05, 4.4, z1 + 2.05, 0, 8.4, k.s.portal, 0.001, 0.374);
    // stalls in the open
    const COL = [0xd8413a, 0xf2c230, 0x2f8f5b, 0x2a7fc0, 0xe67a2e], n = Math.floor((w - 24) / 7);
    for (let i = 0; i < n; i++) { const a = -((n - 1) * 7) / 2 + i * 7; if (Math.abs(a) < 7) continue; k.box(a - 2.3, 0, z1 + 5, a + 2.3, 1, z1 + 7.4, C.wood); k.box(a - 2.7, 2.6, z1 + 4.4, a + 2.7, 2.8, z1 + 8.2, COL[i % 5], { bottom: true }); for (const s of [-1, 1]) k.box(a + s * 2.5 - 0.06, 0, z1 + 8, a + s * 2.5 + 0.06, 2.6, z1 + 8.12, C.steel); for (let j = 0; j < 4; j++) k.ball(a - 1.6 + j * 1.05, 1.25, z1 + 6.2, 0.42, COL[(i + j) % 5], 6, 4); }
    k.shade.box(-x, z0, x, z1, 6.4); k.shade.round(0, m, r, 9.4 + r * 0.5, 6.4); k.lamp(0, 4, z1 + 5, 7, 0xffe0b0); for (const s of [-1, 1]) k.lamp(s * w * 0.3, 3, z1 + 6, 6, 0xffe0b0);
  },
});

/** Somebody famous on a high stone, with flowers round him. */
export const statue = (robe = C.bronze): ModelDef => ({
  w: 34, d: 34, solids: [[-3, -3, 3, 3]], trees: [[-13, -13, 2, 1], [13, -13, 2, 1]],
  build(k: Kit) {
    k.ground(-17, -17, 17, 17, C.plaza); for (const s of [-1, 1]) k.bed(Math.min(s * 5, s * 13), -8, Math.max(s * 5, s * 13), 8);
    k.box(-4, 0, -4, 4, 0.7, 4, C.stone); k.box(-2.6, 0.7, -2.6, 2.6, 6.4, 2.6, C.granite); k.box(-3, 6.4, -3, 3, 7, 3, C.stone);
    k.lathe(0, 7, 0, [[1.7, 0], [1.4, 1.6], [1.15, 3.4], [1.35, 4.6], [0.5, 5.3]], robe, 12, true, 1, 0.8);
    k.beam(1.1, 11.4, 0.1, 1.5, 9.6, 1.1, 0.34, 0.26, robe, 6); k.beam(-1.1, 11.4, 0.1, -1, 9.7, 1.2, 0.34, 0.26, robe, 6); k.box(-0.9, 9.4, 1, 1.2, 10.4, 1.4, 0x8d7546);
    k.ball(0, 12.9, 0.05, 0.72, robe, 10, 8); k.lathe(0, 13.1, 0, [[0.95, 0], [1.05, 0.5], [0.7, 1.05], [0, 1.2]], robe, 12, true);
    k.shade.round(0, 0, 2.4, 13, 0); for (const s of [-1, 1]) k.lamp(s * 4.4, 0.8, 4.4, 4, 0xffe0b0);
  },
});
