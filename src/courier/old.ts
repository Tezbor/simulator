// The old buildings of Samarkand: colleges with a tall tiled gateway, two leaning minarets and blue domes, and mausoleums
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
