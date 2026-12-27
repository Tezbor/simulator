// The houses one can own in the city: a family house with its yard and vine, a white villa with a garage and a pool, and a
// palace with columns and domes. Invented, like the wedding halls (saroy.ts), and drawn the same way: round the middle of
// the plot, the front towards +z, with room for the owner's car before the gate.
import type { Kit } from './kit';
import type { ModelDef } from './landmarks';
import type { HomeId } from '../life/data';

export type VillaId = Extract<HomeId, 'hovli' | 'villa' | 'saroy'>;
export interface VillaDef { id: VillaId; w: number; d: number; /** stands on the free plot nearest to this */ x: number; z: number; /** where the door is, metres from the front edge of the plot */ door: number }
export const VILLAS: VillaDef[] = [
  { id: 'hovli', w: 24, d: 22, x: 220, z: 420, door: 0.8 },
  { id: 'villa', w: 30, d: 26, x: -250, z: 250, door: 1 },
  { id: 'saroy', w: 40, d: 32, x: 380, z: -120, door: 1.2 },
];
const GOLD = 0xd9b24c, WHITE = 0xf7f4ee, GLASS = 0x4d6d86, WARM = 0xf6cf8c, WOOD = 0x7a4a24, STONE = 0xcfc6b4, GRASS = 0x5f8f3e;
const pane = (k: Kit, x0: number, x1: number, y0: number, y1: number, z: number, c: number, b = k.flat): void => b.quad(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z, c);
/** A window: the frame, the glass, and the light behind it in the evening. */
function win(k: Kit, x: number, y: number, z: number, w: number, h: number, frame: number): void {
  k.box(x - w / 2 - 0.12, y - 0.12, z - 0.02, x + w / 2 + 0.12, y + h + 0.12, z + 0.08, frame);
  pane(k, x - w / 2, x + w / 2, y, y + h, z + 0.09, GLASS); pane(k, x - w / 2, x + w / 2, y, y + h, z + 0.095, WARM, k.glow);
  k.box(x - 0.04, y, z + 0.08, x + 0.04, y + h, z + 0.13, frame, { top: null });
}
/** The wall round the plot with an opening for the gate; what a car cannot pass comes from `walls`. */
function fence(k: Kit, w: number, d: number, h: number, wall: number, cap: number, g0: number, g1: number): void {
  const X = w / 2, Z = d / 2, put = (x0: number, z0: number, x1: number, z1: number): void => { k.box(x0, 0, z0, x1, h, z1, wall); k.box(x0 - 0.06, h, z0 - 0.06, x1 + 0.06, h + 0.14, z1 + 0.06, cap); };
  put(-X, -Z, X, -Z + 0.3); put(-X, -Z, -X + 0.3, Z); put(X - 0.3, -Z, X, Z);
  put(-X, Z - 0.3, g0, Z); put(g1, Z - 0.3, X, Z);
}
const walls = (w: number, d: number, g0: number, g1: number): [number, number, number, number][] => { const X = w / 2, Z = d / 2; return [[-X, -Z, X, -Z + 0.3], [-X, -Z, -X + 0.3, Z], [X - 0.3, -Z, X, Z], [-X, Z - 0.3, g0, Z], [g1, Z - 0.3, X, Z]]; };

function hovli(v: VillaDef): ModelDef {
  const X = v.w / 2, Z = v.d / 2;
  return { w: v.w, d: v.d, solids: [[-X, -Z, X, -Z + 8], [-X, -Z, -X + 7, Z - 5], ...walls(v.w, v.d, 0, 0.01)], trees: [[7.6, 3.4, 0, 0.62], [4.2, -0.4, 0, 0.55]],
    build(k) {
      k.flat.floor(-X, -Z, X, Z, 0.012, STONE); k.ground(1.5, -2.2, 10.8, 6.4, GRASS, 0.03);
      // the house stands along two sides of the yard
      const brick = 0xe3c9a0, roof = 0x9c4a32;
      k.box(-X + 0.3, 0, -Z + 0.3, X - 0.3, 3.5, -Z + 8, brick, { top: null }); k.box(-X + 0.3, 0, -Z + 8, -X + 7, 3.5, Z - 5, brick, { top: null });
      for (const [x0, z0, x1, z1] of [[-X, -Z, X, -Z + 8.6], [-X, -Z + 8, -X + 7.6, Z - 4.6]]) { k.box(x0, 3.5, z0, x1, 3.7, z1, WHITE, { bottom: true });
        const mz = (z0 + z1) / 2, mx = (x0 + x1) / 2, wide = x1 - x0 > z1 - z0;
        if (wide) { k.flat.quad(x0, 3.7, z1, x1, 3.7, z1, x1, 5.6, mz, x0, 5.6, mz, roof); k.flat.quad(x1, 3.7, z0, x0, 3.7, z0, x0, 5.6, mz, x1, 5.6, mz, roof); k.flat.tri(x1, 3.7, z1, x1, 3.7, z0, x1, 5.6, mz, brick); k.flat.tri(x0, 3.7, z0, x0, 3.7, z1, x0, 5.6, mz, brick); }
        else { k.flat.quad(x1, 3.7, z1, x1, 3.7, z0, mx, 5.4, z0, mx, 5.4, z1, roof); k.flat.quad(x0, 3.7, z0, x0, 3.7, z1, mx, 5.4, z1, mx, 5.4, z0, roof); k.flat.tri(x0, 3.7, z1, x1, 3.7, z1, mx, 5.4, z1, brick); } }
      for (const x of [-2.6, 1.2, 5, 8.8]) win(k, x, 1, -Z + 8, 1.7, 1.7, 0x2c7fb8);
      // the ayvon: carved posts and a tapchan under the vine
      for (const x of [-4, 0, 4, 8, X - 0.6]) { k.box(x - 0.12, 0, -Z + 10.4, x + 0.12, 3.1, -Z + 10.64, WOOD); k.box(x - 0.3, 2.7, -Z + 10.38, x + 0.3, 3.1, -Z + 10.66, WOOD); }
      k.box(-4.2, 3.1, -Z + 8, X - 0.4, 3.26, -Z + 10.8, WOOD, { bottom: true });
      k.box(-1.8, 0.45, 0.6, 1, 0.6, 3, WOOD, { bottom: true }); for (const [x, z] of [[-1.7, 0.7], [0.9, 0.7], [-1.7, 2.9], [0.9, 2.9]]) k.box(x - 0.07, 0, z - 0.07, x + 0.07, 0.95, z + 0.07, WOOD);
      k.box(-1.65, 0.6, 0.75, 0.85, 0.7, 2.85, 0xa3283a); k.box(-0.8, 0.7, 1.4, 0, 0.98, 2.2, WOOD);
      for (let i = 0; i < 9; i++) k.ball(-2 + (i % 3) * 1.6, 2.9 + (i % 2) * 0.16, 0.7 + Math.floor(i / 3) * 1.2, 0.85, i % 2 ? 0x4e8a34 : 0x64a043, 7, 4, 1, 0.3, 1);
      fence(k, v.w, v.d, 2.5, 0xeadfca, 0xb9a584, -0.01, 0.01);
      // the blue gate, as everywhere in the mahalla
      k.box(2.2, 0, Z - 0.06, 6.6, 3, Z + 0.12, 0xb9a584); k.box(2.45, 0, Z + 0.1, 4.36, 2.7, Z + 0.2, 0x1c6fae); k.box(4.44, 0, Z + 0.1, 6.35, 2.7, Z + 0.2, 0x1c6fae);
      for (const x of [3.4, 5.4]) { k.disc(x, 1.7, Z + 0.21, 0.01, GOLD, 6); k.box(x - 0.45, 1.25, Z + 0.2, x + 0.45, 2.1, Z + 0.24, 0x2f8fd4); k.box(x - 0.06, 1, Z + 0.2, x + 0.06, 2.4, Z + 0.26, GOLD); }
      k.box(-1.5, 0, Z - 0.06, 0.1, 2.5, Z + 0.14, WOOD); k.lamp(-0.7, 3, Z + 0.3, 0.4, 0xffdf9e); k.lamp(4.4, 3.4, Z + 0.3, 0.4, 0xffdf9e);
      k.bed(-X + 0.6, Z + 0.1, -2.4, Z + 0.7);
      k.shade.box(-X, -Z, X, -Z + 8.4, 4.6); k.shade.box(-X, -Z + 8, -X + 7.4, Z - 4.6, 4.4); k.shade.box(-X, Z - 0.3, X, Z, 2.5); k.shade.box(X - 0.3, -Z, X, Z, 2.5);
    } };
}

function villa(v: VillaDef): ModelDef {
  const X = v.w / 2, Z = v.d / 2, F = 2.4;
  return { w: v.w, d: v.d, solids: [[-11, -10.5, 11, F], [-13.2, 5.2, -5.4, 9.8], ...walls(v.w, v.d, 4.2, 10.2)], trees: [[-13.4, 0, 2, 1], [-13.4, -5, 2, 1], [13.4, -3, 2, 1], [13.4, -8, 2, 1]],
    build(k) {
      k.flat.floor(-X, -Z, X, Z, 0.012, GRASS); k.ground(4, F, 10.4, Z, 0xb7b2a8, 0.03); k.ground(-2.4, F, 1.2, Z - 0.3, STONE, 0.03); k.ground(-14, 4.4, -4.6, 10.6, 0xe6dfcf, 0.026);
      k.box(-11, 0, -10.5, 11, 3.6, F, WHITE, { top: 0xd9d3c6 }); k.box(-11.4, 3.6, -10.9, 11.4, 3.95, F + 1.3, 0x3a3d42, { bottom: true });
      k.box(-9.6, 3.95, -9.6, 6.2, 7.3, F - 0.6, WHITE, { top: 0x8a867e }); k.box(-10.2, 7.3, -10.2, 6.8, 7.65, F + 0.4, 0x3a3d42, { bottom: true });
      // wood and glass
      k.box(-10.9, 0.1, F, -8.9, 3.5, F + 0.1, 0x9a6a3c); k.box(3, 3.95, F - 0.62, 6.1, 7.3, F - 0.5, 0x9a6a3c);
      pane(k, -8.6, -3, 0.25, 3.3, F + 0.03, GLASS); pane(k, -8.6, -3, 0.25, 3.3, F + 0.035, WARM, k.glow); for (const x of [-8.6, -6.7, -4.8, -3]) k.box(x - 0.05, 0.2, F, x + 0.05, 3.35, F + 0.12, 0x2b2d31);
      pane(k, -9, 2.6, 4.3, 7, F - 0.57, GLASS); pane(k, -9, 2.6, 4.3, 7, F - 0.565, WARM, k.glow); for (let x = -9; x <= 2.7; x += 2.32) k.box(x - 0.05, 4.2, F - 0.6, x + 0.05, 7.1, F - 0.45, 0x2b2d31);
      // a balcony with a glass rail
      k.box(-9.4, 3.95, F + 1.18, 2.9, 4.95, F + 1.24, 0x9fc3d8);
      k.box(-1.6, 0, F, 0.4, 2.9, F + 0.12, 0x2b2d31); k.box(-1.45, 0.05, F + 0.1, 0.25, 2.75, F + 0.18, WOOD); k.box(0, 1.1, F + 0.18, 0.08, 1.9, F + 0.26, GOLD);
      // the garage
      k.box(4.2, 0, F, 10.2, 3.1, F + 0.08, 0x2b2d31); for (let i = 0; i < 6; i++) k.box(4.4, 0.1 + i * 0.5, F + 0.06, 10, 0.55 + i * 0.5, F + 0.16, i === 4 ? GLASS : 0x74787f);
      // the pool, with two chairs beside it
      k.pool(-13.2, 5.2, -5.4, 9.8); for (const z of [5.9, 7.9]) { k.box(-4.6, 0.25, z, -3, 0.38, z + 0.7, WHITE, { bottom: true }); k.box(-3.2, 0.3, z, -3, 0.95, z + 0.7, WHITE); }
      fence(k, v.w, v.d, 1.5, WHITE, 0x3a3d42, 4.2, 10.2);
      for (const x of [4.05, 10.35]) { k.box(x - 0.28, 0, Z - 0.45, x + 0.28, 2.3, Z + 0.12, WHITE); k.ball(x, 2.55, Z - 0.16, 0.24, 0xfff3d6); k.lamp(x, 2.55, Z - 0.16, 0.5, 0xffe2a8); }
      k.bed(-X + 0.6, Z - 1.2, 3.4, Z - 0.5, [0xe8798f, 0xfbf3f0, 0xe8798f]);
      for (const x of [-9.8, -2.2, 2, 10.6]) k.lamp(x, 3.4, F + 0.7, 0.35, 0xffe2a8);
      k.shade.box(-11.4, -10.9, 11.4, F + 1.3, 3.9); k.shade.box(-10.2, -10.2, 6.8, F + 0.4, 7.6);
    } };
}

function palace(v: VillaDef): ModelDef {
  const X = v.w / 2, Z = v.d / 2, F = 0.5, H = 9.4;
  return { w: v.w, d: v.d, solids: [[-15, -14, 15, F], [-15, F, -4, F + 3], [4, F, 15, F + 3], [-2.6, 7.4, 2.6, 11.6], ...walls(v.w, v.d, -12.4, -6.4)], trees: [[-18, -12, 2, 1.2], [18, -12, 2, 1.2], [-18, -5, 2, 1.1], [18, -5, 2, 1.1], [-17.6, 8, 2, 0.9], [17.6, 8, 2, 0.9], [16.4, 12.4, 2, 0.8]],
    build(k) {
      k.flat.floor(-X, -Z, X, Z, 0.012, 0xdcd3c0); for (const s of [-1, 1]) k.ground(s > 0 ? 4.6 : -19.4, 5, s > 0 ? 19.4 : -13.6, 14.6, GRASS, 0.03);
      k.box(-15, 0, -14, 15, H, F, 0xf6ecd6, { top: 0xd6ccb8 }); k.box(-15.3, 0, -14.3, 15.3, 0.6, F + 0.12, 0xc9bda6);
      for (const [y, o, c] of [[4.7, 0.2, WHITE], [H - 0.6, 0.35, WHITE], [H - 0.2, 0.6, GOLD]] as const) k.box(-15 - o, y, -14 - o, 15 + o, y + 0.32, F + o, c, { bottom: true });
      // the porch: six columns through two floors and a pediment
      k.box(-7.6, 0, F, 7.6, 0.7, F + 4, WHITE); for (let i = 0; i < 3; i++) k.box(-3.4 - i * 0.3, 0, F + 4, 3.4 + i * 0.3, 0.52 - i * 0.17, F + 4.4 + i * 0.4, WHITE);
      for (const x of [-6.9, -4.2, -1.75, 1.75, 4.2, 6.9]) { k.cyl(x, 0.7, F + 3.4, 0.62, 0.54, 0.4, WHITE, 14); k.cyl(x, 1.1, F + 3.4, 0.44, 0.37, 7.1, WHITE, 14, false); k.lathe(x, 8.2, F + 3.4, [[0.37, 0], [0.66, 0.42], [0.66, 0.6], [0, 0.6]], GOLD, 14); }
      k.box(-7.8, 8.8, F, 7.8, 9.7, F + 4.2, WHITE, { bottom: true });
      k.flat.tri(-7.8, 9.7, F + 4.2, 7.8, 9.7, F + 4.2, 0, 12.4, F + 4.2, WHITE); k.flat.tri(-5.6, 10, F + 4.24, 5.6, 10, F + 4.24, 0, 11.8, F + 4.24, GOLD);
      k.flat.quad(-7.8, 9.7, F + 4.2, 0, 12.4, F + 4.2, 0, 12.4, F - 1, -7.8, 9.7, F - 1, 0x4f7f8c); k.flat.quad(0, 12.4, F + 4.2, 7.8, 9.7, F + 4.2, 7.8, 9.7, F - 1, 0, 12.4, F - 1, 0x4f7f8c);
      k.box(-1.5, 0.7, F, 1.5, 4.3, F + 0.14, GOLD); k.box(-1.3, 0.7, F + 0.12, -0.04, 4.1, F + 0.22, WOOD); k.box(0.04, 0.7, F + 0.12, 1.3, 4.1, F + 0.22, WOOD);
      for (const s of [-1, 1]) { for (const x of [4.2, 9.2, 12.8]) { win(k, s * x, 1.4, F, 1.5, 2.5, WHITE); win(k, s * x, 5.7, F, 1.5, 2.3, WHITE); k.box(s * x - 1, 5.2, F, s * x + 1, 5.36, F + 0.7, WHITE, { bottom: true }); }
        k.box(s > 0 ? 8 : -15, 0, F, s > 0 ? 15 : -8, 0.4, F + 3, 0xe9e2d2); k.bed(s > 0 ? 8.4 : -14.6, F + 0.5, s > 0 ? 14.6 : -8.4, F + 2.5, [0xc2275a, 0xfbf3f0, 0xf2c230]);
        k.cyl(s * 12.4, H, -6.5, 2.4, 2.4, 1.6, 0xf6ecd6, 16, false); k.dome(s * 12.4, H + 1.6, -6.5, 2.5, 2.7, 0x1ea5ab, 18, 6, 0.3); k.cyl(s * 12.4, H + 4.3, -6.5, 0.08, 0.02, 1.2, GOLD, 6, false); }
      win(k, 0, 5.7, F, 2.4, 2.5, GOLD);
      k.cyl(0, H, -7, 4.2, 4.2, 2.2, 0xf6ecd6, 24, false); k.cyl(0, H + 2.2, -7, 4.5, 4.5, 0.3, GOLD, 24); k.dome(0, H + 2.5, -7, 4.3, 5, 0x1ea5ab, 24, 7, 0.32); k.cyl(0, H + 7.4, -7, 0.12, 0.03, 2, GOLD, 6, false); k.ball(0, H + 8.2, -7, 0.26, GOLD);
      k.fountain(0, 9.5, 2.5, 3.4);
      fence(k, v.w, v.d, 1.1, WHITE, GOLD, -12.4, -6.4);
      for (let x = -X + 1; x < X; x += 0.42) if (x < -12.6 || x > -6.2) k.box(x - 0.025, 1.2, Z - 0.18, x + 0.025, 2.5, Z - 0.12, 0x23262b); k.box(-6.2, 2.5, Z - 0.2, X, 2.58, Z - 0.1, GOLD); k.box(-X, 2.5, Z - 0.2, -12.6, 2.58, Z - 0.1, GOLD);
      for (const x of [-12.75, -6.05, 6.5, 19.6]) { k.box(x - 0.36, 0, Z - 0.5, x + 0.36, 3.1, Z + 0.16, WHITE); k.box(x - 0.44, 3.1, Z - 0.58, x + 0.44, 3.24, Z + 0.24, GOLD); k.ball(x, 3.55, Z - 0.17, 0.32, 0xfff3d6); k.lamp(x, 3.55, Z - 0.17, 0.6, 0xffe2a8); }
      for (const x of [-13, -8.8, -3, 3, 8.8, 13]) k.lamp(x, 8.4, F + 1, 0.4, 0xffe2a8);
      k.shade.box(-15, -14, 15, F, H); k.shade.box(-7.8, F, 7.8, F + 4.2, 10); k.shade.box(-X, Z - 0.3, X, Z, 1.4);
    } };
}
export const villaModel = (v: VillaDef): ModelDef => (v.id === 'hovli' ? hovli(v) : v.id === 'villa' ? villa(v) : palace(v));
