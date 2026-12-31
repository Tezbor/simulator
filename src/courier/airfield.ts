// The airport of every city: it lies south of the last streets, as the real one of Tashkent does. A road leads out of town
// to the car park, one walks through the hall (tickets, security, gate) and comes out on the apron, and behind it is the runway.
// Everything here is measured from the middle of the road in front of it: x to the east, z to the south.
import type { Place } from '../../server/src/wire';
import type { Kit } from './kit';
import type { ModelDef, R4 } from './landmarks';
import { RATIO } from '../engine/brand';

/** which street of the town leads there (its end near this x), and how far east of it the hall stands */
export const WAY: Record<Place, [number, number]> = { toshkent: [56, 704], samarqand: [-1037, 260], buxoro: [775, 230], namangan: [531, 230], andijon: [81, 230], fargona: [-178, 265] };
/** where the highway begins: a big street on the way out, and which way it leads (heading); and where one comes in from it */
export const GATE: Record<Place, { out: [number, number, number]; in: [number, number, number] }> = {
  toshkent: { out: [-656, 2090, -2.47], in: [-354, 2363, 2.38] }, samarqand: { out: [-1643, 1198, -2.16], in: [-1846, 1483, 2.42] }, buxoro: { out: [-409, 1393, -1.93], in: [-465, 1883, 2.7] },
  namangan: { out: [-223, 554, -1.08], in: [-725, 1690, 3.01] }, andijon: { out: [-652, 936, -2.37], in: [-1571, 1683, -2.38] }, fargona: { out: [-753, 1222, -0.16], in: [-964, 1682, 2.99] },
};
/** the depot, east of the car park: the yard, the ramps along its south side (x of each), where a lorry stands before a trailer */
export const YARD = { x0: 68, x1: 190, z0: 12.3, z1: 72, ramps: [96, 110, 124, 138, 152], bay: 168, hitch: 61.1, stop: 50, lorry: [84, 26], car: [76, 40] } as const;
const NAME: Record<Place, string> = { toshkent: 'TOSHKENT', samarqand: 'SAMARQAND', buxoro: 'BUXORO', namangan: 'NAMANGAN', andijon: 'ANDIJON', fargona: 'FARG‘ONA' };

export const HALL = { x: 34, z0: 62, z1: 98, h: 8.6, door: 3.2, gate: 2.6, line: 82, arch: 1.5 };
export const RUN = { x0: -500, x1: 760, z0: 240, z1: 285, mid: 262.5 };
/** where the machines stand: x, z, which way they look */
export const STAND = { heli: [-86, 150, 0], heli2: [-122, 150, 0], jet: [-14, 146, 0], mig: [34, 146, 0], liner: [112, 172, -Math.PI / 2], line: [-430, RUN.mid, Math.PI / 2] } as const;
/** in the hall: the ticket desk, the queue, the scanner, seats */
export const SPOT = { desk: [-13, 74.6], scan: [0, HALL.line], gate: [0, 97.4] } as const;

const PI = Math.PI, PAVE = 0xbfb9ad, ASPH = 0x3f4146, GRASS = 0x7da55a, WHITE = 0xf4f1ea, YEL = 0xf2c230, RED = 0xd4141f, GLASS = 0x7fa6c0, DARK = 0x2b2f36, STEEL = 0xb4bdc5, WOOD = 0x9c7347;

/** A part with its own middle, drawn in the measures of the whole field. */
export interface Piece { x: number; z: number; def: ModelDef }
const piece = (x0: number, z0: number, x1: number, z1: number, solids: R4[], draw: (k: Kit) => void, tops: number[][] = []): Piece => {
  const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  return { x, z, def: { w: x1 - x0, d: z1 - z0, solids: solids.map((r) => [r[0] - x, r[1] - z, r[2] - x, r[3] - z]), tops: tops.map((q) => [q[0] - x, q[1] - z, q[2] - x, q[3] - z, q[4]]), build(k) { const c = k.child(); draw(c); k.merge(c, -x, 0, -z, 0); } } };
};

const text = (k: Kit, key: string, w: number, h: number, bg: string, fg: string, lines: string[], font = 800, align: CanvasTextAlign = 'center') => k.paint.rect('air:' + key, w, h, (g) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.textAlign = align; g.textBaseline = 'middle';
  const row = h / lines.length;
  let px = row * 0.66; const f = (n: number): string => `${font} ${n}px "Montserrat Variable", Montserrat, Arial, sans-serif`;
  g.font = f(px); while (lines.some((l) => g.measureText(l).width > w * 0.92) && px > 8) { px -= 1; g.font = f(px); }
  lines.forEach((l, i) => g.fillText(l, align === 'center' ? w / 2 : w * 0.04, row * (i + 0.53)));
});

function fence(k: Kit, x0: number, x1: number, z: number): void {
  for (let x = x0; x <= x1 + 0.1; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 4))) k.box(x - 0.05, 0, z - 0.05, x + 0.05, 2.5, z + 0.05, STEEL);
  for (const y of [0.35, 1.0, 1.65, 2.3]) k.box(x0, y, z - 0.025, x1, y + 0.05, z + 0.025, STEEL, { bottom: true });
}

/** The hall: glass all round, one can see through it from the car park to the machines. */
function hall(k: Kit, town: string): void {
  const { x: X, z0, z1, h: H, door, gate, line, arch } = HALL;
  k.flat.floor(-X, z0, X, z1, 0.025, 0xd9d4c8);
  for (let x = -X + 4; x < X; x += 4) k.ground(x - 0.02, z0, x + 0.02, z1, 0xbfb8a8, 0.03);
  for (let z = z0 + 4; z < z1; z += 4) k.ground(-X, z - 0.02, X, z + 0.02, 0xbfb8a8, 0.03);
  // the roof: a wide flat wing on slim columns, light underneath
  k.box(-X - 2.5, H, z0 - 5, X + 2.5, H + 0.5, z1 + 3, 0xf0eee8, { top: 0x8a867e, bottom: true });
  k.box(-X - 2.6, H + 0.5, z0 - 5.1, X + 2.6, H + 0.75, z1 + 3.1, RED, { top: 0x8a867e });
  for (const x of [-30, -18, -6, 6, 18, 30]) for (const z of [z0 - 3.4, z0 + 9.5, z1 - 9.5]) k.cyl(x, 0, z, 0.28, 0.2, H, 0xe4e2dc, 10, false);
  for (const x of [-24, -12, 0, 12, 24]) for (const z of [z0 + 6, z0 + 18, z0 + 30]) { k.box(x - 1.6, H - 0.1, z - 0.18, x + 1.6, H - 0.02, z + 0.18, 0xfffbea, { bottom: true }); k.lamp(x, H - 0.3, z, 0.5, 0xfff3d6); }
  // mullions and sills instead of panes: the open space between them reads as clean glass
  const front = (z: number, gap: number, out: number): void => {
    for (let x = -X; x <= X + 0.01; x += 2.125) if (Math.abs(x) > gap - 0.2) k.box(x - 0.05, 0, z - 0.09, x + 0.05, H, z + 0.09, DARK, { top: null });
    for (const s of [-1, 1]) for (const y of [0.0, 2.9, 5.8]) k.box(s < 0 ? -X : gap, y, z - 0.1, s < 0 ? -gap : X, y + (y ? 0.09 : 0.3), z + 0.1, DARK, { bottom: true });
    k.box(-gap - 0.15, 2.9, z - 0.16, gap + 0.15, 3.25, z + 0.16, RED, { bottom: true });
    for (const s of [-1, 1]) k.box(s * gap - 0.1, 0, z - 0.16, s * gap + 0.1, 2.9, z + 0.16, RED, { top: null });
    k.sign(0, 4.2, z + out * 0.2, 0, out, 6, 0.9, text(k, 'n' + out, 384, 60, out < 0 ? '#c4161f' : '#1f2630', '#ffffff', [out < 0 ? 'KIRISH' : 'XUSH KELIBSIZ']));
  };
  front(z0, door, -1); front(z1, gate, 1);
  for (const s of [-1, 1]) {
    for (let z = z0; z <= z1 + 0.01; z += 3) k.box(s * X - 0.09, 0, z - 0.05, s * X + 0.09, H, z + 0.05, DARK, { top: null });
    for (const y of [0, 2.9, 5.8]) k.box(s * X - 0.1, y, z0, s * X + 0.1, y + (y ? 0.09 : 0.3), z1, DARK, { bottom: true });
  }
  // the name of the town over the entrance, to be read from the road
  k.box(-13.2, H + 0.75, z0 - 4.9, 13.2, H + 3.5, z0 - 4.6, 0xffffff);
  k.sign(0, H + 2.12, z0 - 4.94, 0, -1, 26, 2.5, text(k, 'name' + town, 1024, 98, '#ffffff', '#c4161f', [town + ' AEROPORTI'], 900));
  k.box(-13.2, H + 0.75, z1 + 2.6, 13.2, H + 3.5, z1 + 2.9, 0xffffff);
  k.sign(0, H + 2.12, z1 + 2.94, 0, 1, 26, 2.5, text(k, 'name' + town, 1024, 98, '#ffffff', '#c4161f', [town + ' AEROPORTI'], 900));
  // tickets: three desks with a board over them
  for (const x of [-25, -19, -13, -7]) {
    k.box(x - 2.1, 0, 71.4, x + 2.1, 1.08, 72.2, 0xe8e4da, { top: DARK }); k.box(x - 2.1, 0.86, 72.2, x + 2.1, 1.02, 72.26, RED);
    k.box(x - 0.7, 1.08, 71.6, x - 0.1, 1.5, 71.66, DARK); k.box(x + 1.2, 0.02, 71.2, x + 2.0, 0.42, 72.0, STEEL);
  }
  k.box(-28, 0, 69.4, -4, 3.4, 69.6, 0xc4161f);
  k.sign(-16, 2.75, 69.64, 0, 1, 12, 0.95, text(k, 'desk', 640, 50, '#c4161f', '#ffffff', ['CHIPTALAR · БИЛЕТЫ · TICKETS']));
  k.sign(-16, 2.75, 69.36, 0, -1, 12, 0.95, text(k, 'desk2', 640, 50, '#c4161f', '#ffffff', ['CHIPTALAR · БИЛЕТЫ · TICKETS']));
  // flights
  const rows = ['SAMARQAND     09:40   1-CHIQISH', 'BUXORO        10:15   1-CHIQISH', 'NAMANGAN      11:05   2-CHIQISH', 'ANDIJON       11:50   KECHIKADI', 'FARG‘ONA      12:20   1-CHIQISH', 'VERTOLYOT     HAR DOIM   VIP'];
  k.box(8, 3.4, 73.4, 20, 6.6, 73.55, DARK); for (const x of [8.4, 19.6]) k.box(x - 0.08, 0, 73.38, x + 0.08, 3.4, 73.54, DARK);
  for (const s of [-1, 1]) k.sign(14, 5, s < 0 ? 73.38 : 73.57, 0, s, 11.6, 3.0, k.paint.rect('air:fly', 512, 136, (g, w, h) => { g.fillStyle = '#10151c'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; rows.forEach((r, i) => { g.fillStyle = r.includes('KECH') ? '#ff6a5a' : i === 5 ? '#8ad0ff' : '#ffd24a'; g.font = '700 17px ui-monospace, Menlo, Consolas, monospace'; g.fillText(r, 14, 14 + i * 21.5); }); }));
  // security: a wall across the hall, one arch in the middle, the belt for the bags beside it
  for (const s of [-1, 1]) {
    k.box(s < 0 ? -X : arch + 4.4, 0, line - 0.08, s < 0 ? -arch - 0.3 : X, 1.1, line + 0.08, 0xdedacf); k.box(s < 0 ? -X : arch + 4.4, 2.5, line - 0.06, s < 0 ? -arch - 0.3 : X, 2.7, line + 0.06, STEEL, { bottom: true });
    for (let x = arch + 0.3; x < X; x += 3.2) if (s < 0 || x > arch + 4) k.box(s * x - 0.05, 1.1, line - 0.05, s * x + 0.05, 2.5, line + 0.05, STEEL, { top: null });
    k.box(s * (arch - 0.32) - 0.16, 0, line - 0.45, s * (arch - 0.32) + 0.16, 2.55, line + 0.45, 0x4a5563);
    k.box(s * (arch - 0.5) - 0.02, 0.2, line - 0.35, s * (arch - 0.5) + 0.02, 2.3, line + 0.35, 0x7fd0ff);
  }
  k.box(-arch - 0.02, 2.55, line - 0.45, arch + 0.02, 2.95, line + 0.45, 0x4a5563, { bottom: true });
  k.sign(0, 2.75, line - 0.47, 0, -1, 2.4, 0.3, text(k, 'sec', 256, 32, '#4a5563', '#ffffff', ['XAVFSIZLIK']));
  k.box(2.4, 0.5, line - 3.4, 3.6, 0.78, line + 3.4, DARK); for (const z of [-3, -1.2, 1.2, 3]) for (const x of [2.5, 3.5]) k.box(x - 0.04, 0, line + z - 0.04, x + 0.04, 0.5, line + z + 0.04, STEEL);
  k.box(2.2, 0.78, line - 0.9, 3.8, 1.85, line + 0.9, 0xe4e2dc); k.box(3.9, 1.1, line - 0.4, 4.5, 1.6, line - 0.3, DARK); k.box(3.95, 0, line - 0.6, 5.6, 1.1, line - 0.1, 0xdedacf);
  for (const [z, c] of [[-2.6, 0x2a7fc0], [-1.6, 0xb07a3a], [2.1, 0x3a8a4c]] as const) k.box(2.7, 0.78, line + z - 0.28, 3.3, 1.12, line + z + 0.28, c);
  // seats on both sides of the wall
  for (const [x0, x1, z] of SEATS) { k.box(x0, 0.4, z - 0.26, x1, 0.48, z + 0.26, DARK); k.box(x0, 0.48, z + 0.22, x1, 0.98, z + 0.3, RED); for (let x = x0 + 0.4; x < x1; x += 2.4) k.box(x - 0.05, 0, z - 0.2, x + 0.05, 0.4, z + 0.2, STEEL); }
  // a little coffee bar and plants
  k.box(22, 0, 88.5, 30, 1.1, 89.3, WOOD, { top: 0x4a3524 }); k.box(22, 2.7, 86, 30, 3.3, 86.15, 0x3a2a1c); k.box(22, 0, 86, 30, 2.7, 86.1, 0x5a4030); k.sign(26, 3.0, 86.2, 0, 1, 7, 0.55, text(k, 'cafe', 320, 28, '#3a2a1c', '#ffe2a8', ['QAHVA · CHOY · SOMSA']));
  for (const [x, z] of [[-31, 65], [31, 65], [-31, 95], [31, 80]] as const) { k.cyl(x, 0, z, 0.42, 0.5, 0.7, 0xf4f1ea, 10); k.ball(x, 1.35, z, 0.72, 0x4f8a45, 8, 5); k.ball(x + 0.2, 1.9, z, 0.42, 0x5f9a50, 8, 5); }
  // the private flights have their own sign over the gate
  k.sign(0, 4.25, z1 - 0.2, 0, -1, 7.5, 0.9, text(k, 'gate', 512, 62, '#1f6fb0', '#ffffff', ['1-CHIQISH → SAMOLYOTLAR']));
  k.shade.box(-X - 2.5, z0 - 5, X + 2.5, z1 + 3, H);
}
export const SEATS: readonly (readonly [number, number, number])[] = [[-27, -17, 78.4], [10, 20, 78.4], [-27, -15, 91], [-27, -15, 94], [8, 18, 91]];

function forecourt(k: Kit): void {
  k.flat.floor(-66, 13, 66, 62, 0.01, PAVE);
  k.flat.floor(-62, 17, 62, 47, 0.018, 0x55575c);
  for (let x = -60; x <= 60; x += 3) { if (Math.abs(x) < 6) continue; for (const [a, b] of [[17.4, 22.4], [28.4, 38], [42, 46.6]]) k.ground(x - 0.06, a, x + 0.06, b, 0xf2f2ee, 0.03); }
  k.ground(-60, 33.1, -6, 33.24, 0xf2f2ee, 0.03); k.ground(6, 33.1, 60, 33.24, 0xf2f2ee, 0.03);
  for (let z = 48; z < 57; z += 1.1) k.ground(-3, z, 3, z + 0.55, 0xf2f2ee, 0.03);
  for (const s of [-1, 1]) {
    k.bed(s < 0 ? -30 : 8, 49, s < 0 ? -8 : 30, 51.4, [RED, WHITE, RED]);
    for (const x of [16, 38, 58]) { k.cyl(s * x, 0, 25.6, 0.14, 0.08, 9, 0x4a4d52, 8, false); k.box(s * x - 1.3, 8.9, 25.4, s * x + 1.3, 9.05, 25.8, 0x9aa0a6, { bottom: true }); k.lamp(s * x, 8.8, 25.6, 0.7, 0xffe2a8); }
    k.box(s * 6 - 0.4, 0, 14, s * 6 + 0.4, 1.15, 16.4, 0xe8e4da); k.box(s * 3.2 - 2.7, 0.95, 15.1, s * 3.2 + 2.7, 1.05, 15.2, RED, { bottom: true });
  }
  // the three flags of the forecourt: the house's own colours
  for (const [x, c] of [[-9.5, RED], [9.5, 0x1f98a6], [-12, WHITE], [12, YEL]] as const) { k.cyl(x, 0, 47.8, 0.07, 0.05, 9.5, STEEL, 6, false); k.box(x, 7.7, 47.77, x + 2.3, 9.2, 47.83, c, { bottom: true }); }
}

/** Where the long lorries are loaded: ramps, a dispatcher, containers. The lorries and trailers themselves are freight.ts. */
function depot(k: Kit): void {
  const { x0, x1, z1, ramps, bay } = YARD, all = [...ramps, bay];
  k.flat.floor(x0, 12.3, x1, 94, 0.01, 0x505257);
  for (const x of all) { for (const s of [-1, 1]) k.ground(x + s * 2.4 - 0.08, 46, x + s * 2.4 + 0.08, z1, x === bay ? 0x48d07a : YEL, 0.03); k.ground(x - 2.4, 45.9, x + 2.4, 46.1, x === bay ? 0x48d07a : YEL, 0.03); }
  for (let x = x0 + 8; x < x1 - 20; x += 9) k.ground(x, 34, x + 4, 34.16, WHITE, 0.03);
  // the hall with its gates
  k.box(84, 0, z1, 184, 9, 92, 0xe9e6df, { top: 0x8a867e }); k.box(83.8, 7.4, z1 - 0.12, 184.2, 8.6, 92.1, RED, { top: 0x8a867e, bottom: true }); k.box(84, 0, z1 - 0.1, 184, 1.15, z1, 0x6d7076);
  all.forEach((x, i) => {
    k.box(x - 1.7, 1.15, z1 - 0.14, x + 1.7, 4.4, z1 - 0.02, i % 2 ? 0x9aa6b0 : 0xb4bdc5); for (let y = 1.7; y < 4.3; y += 0.55) k.box(x - 1.7, y, z1 - 0.18, x + 1.7, y + 0.05, z1 - 0.1, 0x7f8a94);
    for (const s of [-1, 1]) k.box(x + s * 1.95 - 0.22, 1.0, z1 - 0.5, x + s * 1.95 + 0.22, 4.7, z1, DARK); k.box(x - 2.17, 4.4, z1 - 0.5, x + 2.17, 4.8, z1, DARK, { bottom: true });
    k.sign(x, 5.7, z1 - 0.16, 0, -1, 1.5, 1.5, text(k, 'ramp' + i, 64, 64, x === bay ? '#1c9a4b' : '#1f2630', '#ffffff', [x === bay ? '↓' : String(i + 1)], 900));
  });
  k.box(108, 9, z1 + 0.4, 160, 12.4, z1 + 0.8, WHITE); k.sign(134, 10.7, z1 + 0.36, 0, -1, 51, 2.7, text(k, 'depot', 1024, 54, '#ffffff', '#c4161f', ['FARGO · YUK TERMINALI'], 900));
  // the dispatcher
  k.box(70, 0, 59, 81, 3.6, 70, 0xf4f1ea, { top: 0x77756f }); k.box(69.8, 3.6, 58.6, 81.3, 3.95, 70.2, RED, { bottom: true }); k.box(74, 0, 58.9, 75.4, 2.3, 59, WOOD);
  for (const x of [71, 77]) k.box(x, 1.1, 58.93, x + 2.4, 2.4, 59, GLASS);
  k.sign(75.6, 2.95, 58.9, 0, -1, 7, 0.75, text(k, 'disp', 384, 42, '#1f2630', '#ffffff', ['DISPETCHER']));
  // containers, two high
  for (const [x, z, y, c] of [[173, 17, 0, 0x2d5fa8], [173, 20.2, 0, 0xc4161f], [173, 23.4, 0, 0x2f8f5a], [173, 26.6, 0, 0xd07a22], [173, 18.6, 2.6, 0x7d858e], [173, 23.4, 2.6, 0xc4161f]] as const) { k.box(x, y, z, x + 12, y + 2.55, z + 2.6, c); for (let i = 1; i < 12; i++) k.box(x + i - 0.04, y + 0.12, z - 0.03, x + i + 0.04, y + 2.45, z, DARK); }
  for (const x of [90, 131, 178]) { k.cyl(x, 0, 14, 0.16, 0.09, 11, 0x4a4d52, 8, false); k.box(x - 1.2, 10.9, 14, x + 1.2, 11.1, 15, 0x9aa0a6, { bottom: true }); k.lamp(x, 10.7, 14.6, 0.9, 0xffe2a8); }
  k.box(98, 0, 13, 98.3, 5.4, 13.3, STEEL); k.box(113.7, 0, 13, 114, 5.4, 13.3, STEEL); k.box(97.6, 5.4, 12.9, 114.4, 7, 13.4, RED);
  for (const s of [-1, 1]) k.sign(106, 6.2, s < 0 ? 12.86 : 13.44, 0, s, 16, 1.3, text(k, 'yard' + s, 640, 52, '#c4161f', '#ffffff', [s < 0 ? 'FURALAR · ФУРЫ · TRUCKS' : 'TRASSAGA ←']));
  k.shade.box(84, z1, 184, 92, 9); k.shade.box(70, 59, 81, 70, 3.6); k.shade.box(173, 17, 185, 30, 5);
}
/** The frame over the street where the highway begins. Its middle is the middle of the road, z the way out. */
export function gantry(to: string[], half: number): ModelDef {
  const w = half + 1.5;
  return { w: w * 2 + 1, d: 2, solids: [[-w - 0.3, -0.3, -w + 0.3, 0.3], [w - 0.3, -0.3, w + 0.3, 0.3]], tops: [[-w, -0.4, w, 0.4, 8.6]], build(k) {
    for (const s of [-1, 1]) k.box(s * w - 0.22, 0, -0.22, s * w + 0.22, 8.2, 0.22, STEEL);
    k.box(-w - 0.2, 5.9, -0.15, w + 0.2, 8.5, 0.15, 0x1a7a45, { bottom: true });
    k.sign(0, 7.2, -0.18, 0, -1, w * 2, 2.3, text(k, 'gate' + to.join(), 640, 640 * 1.15 / w, '#1a7a45', '#ffffff', to));
    k.sign(0, 7.2, 0.18, 0, 1, w * 2, 2.3, text(k, 'gateIn', 640, 640 * 1.15 / w, '#1a7a45', '#ffffff', ['XUSH KELIBSIZ!']));
  } };
}

const pad = (k: Kit, x: number, z: number): void => {
  k.disc(x, 0.022, z, 9, 0x4a4d52, 30); k.disc(x, 0.028, z, 8.4, WHITE, 30); k.disc(x, 0.034, z, 7.9, 0x4a4d52, 30);
  for (const s of [-1, 1]) k.ground(x + s * 2.6 - 0.55, z - 4, x + s * 2.6 + 0.55, z + 4, WHITE, 0.042);
  k.ground(x - 2.6, z - 0.55, x + 2.6, z + 0.55, WHITE, 0.042);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; k.lamp(x + Math.cos(a) * 9, 0.2, z + Math.sin(a) * 9, 0.22, 0x8affb0); }
};

function apron(k: Kit): void {
  k.flat.floor(-170, 98, 170, 236, -0.012, GRASS);
  k.flat.floor(-150, 100, 160, 206, 0.004, 0x55575c);
  for (let x = -150; x < 160; x += 10) k.ground(x - 0.05, 100, x + 0.05, 206, 0x46484d, 0.008);
  for (let z = 110; z < 206; z += 10) k.ground(-150, z - 0.05, 160, z + 0.05, 0x46484d, 0.008);
  // the way from the hall to the stands, green under the feet
  k.ground(-1.6, 101, 1.6, 122, 0x2f8f5a, 0.02); k.ground(-88, 120.4, 38, 123.6, 0x2f8f5a, 0.02);
  for (let x = -84; x < 36; x += 6) k.ground(x, 121.8, x + 3, 122.2, WHITE, 0.026);
  pad(k, STAND.heli[0], STAND.heli[1]); pad(k, STAND.heli2[0], STAND.heli2[1]);
  for (const [x, z] of [[STAND.jet[0], STAND.jet[1]], [STAND.mig[0], STAND.mig[1]]] as const) { k.ground(x - 0.14, z + 4, x + 0.14, 206, YEL, 0.03); k.ground(x - 2, z + 8.4, x + 2, z + 8.8, YEL, 0.03); }
  k.ground(-140, 199.8, 150, 200.1, YEL, 0.03);
  fence(k, -170, -HALL.x, 98); fence(k, HALL.x, 170, 98);
  // the control tower
  const tx = -58, tz = 108;
  k.box(tx - 6, 0, tz - 5, tx + 6, 4.2, tz + 5, 0xe8e4da, { top: 0x8a867e });
  k.cyl(tx, 4.2, tz, 2.6, 2.2, 20, WHITE, 14, false); k.lathe(tx, 24, tz, [[2.2, 0], [4.8, 2.2]], 0xd9d5cb, 14);
  k.lathe(tx, 26.2, tz, [[4.8, 0], [5.4, 3.2]], GLASS, 14); k.cyl(tx, 29.4, tz, 5.8, 5.4, 0.7, RED, 14); k.cyl(tx, 30.1, tz, 0.12, 0.04, 5, STEEL, 6, false); k.lamp(tx, 35.2, tz, 0.4, 0xff3a2a);
  for (const y of [9, 14, 19]) k.lathe(tx, y, tz, [[2.62, 0], [2.6, 0.6]], RED, 14);
  // the hangar: a half round of steel
  const hx = 136, hz = 122, R = 17, n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI, b = ((i + 1) / n) * PI, q = (t: number): [number, number] => [hx + Math.cos(t) * R, Math.sin(t) * R * 0.72], [ax, ay] = q(a), [bx, by] = q(b), c = i % 2 ? 0xbcc4ca : 0xaab3ba;
    k.flat.quad(ax, ay, hz + 14, ax, ay, hz - 16, bx, by, hz - 16, bx, by, hz + 14, c); k.flat.quad(bx, by, hz + 14, bx, by, hz - 16, ax, ay, hz - 16, ax, ay, hz + 14, 0x59636b);
    k.flat.tri(hx, 0, hz - 16, bx, by, hz - 16, ax, ay, hz - 16, 0x8f999f); k.flat.tri(hx, 0, hz - 15.9, ax, ay, hz - 15.9, bx, by, hz - 15.9, 0x4d565d);
  }
  k.flat.floor(hx - R, hz - 16, hx + R, hz + 14, 0.014, 0x6d7076);
  k.sign(hx, 9.4, hz + 14.1, 0, 1, 12, 12 / RATIO.fargo * 1.5, text(k, 'hangar', 512, 124, '#c4161f', '#ffffff', ['ANGAR'], 900));
  // a steps car, a tug and the sock that shows the wind
  k.box(92, 0.5, 160, 95, 1.1, 166, WHITE); for (let i = 0; i < 9; i++) k.box(92.2, 1.1 + i * 0.33, 160.4 + i * 0.5, 94.8, 1.43 + i * 0.33, 160.9 + i * 0.5, STEEL);
  k.box(60, 0.35, 128, 63.2, 1.3, 130, YEL); k.box(60.2, 1.3, 128.2, 61.6, 2.1, 129.8, DARK); for (const x of [60.7, 62.5]) for (const z of [128, 130]) k.cyl(x, 0.02, z, 0.34, 0.34, 0.6, DARK, 10);
  k.cyl(-150, 0, 215, 0.09, 0.06, 7, WHITE, 6, false); k.beam(-150, 6.8, 215, -146.6, 6.3, 215.6, 0.42, 0.18, 0xff6a1f, 8);
  k.shade.box(tx - 6, tz - 5, tx + 6, tz + 5, 4.2); k.shade.box(tx - 2.5, tz - 2.5, tx + 2.5, tz + 2.5, 26); k.shade.box(hx - R, hz - 16, hx + R, hz + 14, 10);
}

function runway(k: Kit, x0: number, x1: number): void {
  const { z0, z1, mid } = RUN;
  k.flat.floor(x0, 236 - (x0 >= -180 && x1 <= 190 ? 0 : 30), x1, 306, -0.012, GRASS);
  k.flat.floor(Math.max(x0, RUN.x0), z0, Math.min(x1, RUN.x1), z1, 0.004, ASPH);
  for (const z of [z0 + 1, z1 - 1.6]) k.ground(Math.max(x0, RUN.x0), z, Math.min(x1, RUN.x1), z + 0.6, WHITE, 0.02);
  for (let x = Math.ceil(x0 / 50) * 50; x < x1; x += 50) if (x > RUN.x0 + 90 && x < RUN.x1 - 110) k.ground(x, mid - 0.45, x + 28, mid + 0.45, WHITE, 0.02);
  for (let x = Math.ceil(x0 / 60) * 60; x < x1; x += 60) if (x >= RUN.x0 && x <= RUN.x1) for (const z of [z0 - 1, z1 + 1]) { k.box(x - 0.12, 0, z - 0.12, x + 0.12, 0.35, z + 0.12, YEL); k.lamp(x, 0.5, z, 0.4, 0xfff1c0); }
  const end = (x: number, s: number, no: string): void => {
    for (let i = 0; i < 8; i++) { const z = z0 + 4 + i * 5; k.ground(Math.min(x, x + s * 26), z, Math.max(x, x + s * 26), z + 2.6, WHITE, 0.02); }
    // the number lies on the asphalt and is read when coming in
    const uv = text(k, 'no' + no, 128, 128, '#66686a', '#f4f1ea', [no], 800), a = x + s * 34, b = x + s * 50, w = 9;
    if (s > 0) k.signs.quad(a, 0.03, mid - w, a, 0.03, mid + w, b, 0.03, mid + w, b, 0.03, mid - w, 0xffffff, [uv[0], uv[1], uv[2], uv[3]]); else k.signs.quad(a, 0.03, mid + w, a, 0.03, mid - w, b, 0.03, mid - w, b, 0.03, mid + w, 0xffffff, [uv[0], uv[1], uv[2], uv[3]]);
  };
  if (x0 <= RUN.x0) end(RUN.x0 + 6, 1, '08');
  if (x1 >= RUN.x1) end(RUN.x1 - 6, -1, '26');
  if (x0 < -60 && x1 > -60) { k.flat.floor(-75, 206, -51, z0, 0.004, 0x55575c); k.ground(-63.15, 200, -62.85, z0 + 8, YEL, 0.03); }
  if (x0 < 60 && x1 > 60) { k.flat.floor(48, 206, 72, z0, 0.004, 0x55575c); k.ground(59.85, 200, 60.15, z0 + 8, YEL, 0.03); }
}

/** The road from the end of the street at (nx, nz) to the car park; both measured like everything else here. */
function road(nx: number, nz: number, x0: number, x1: number, first: boolean): Piece {
  const a = Math.min(x0, first ? nx - 7 : x0);
  return piece(a, first ? Math.min(nz, 0) : 0, x1, 13, [], (k) => {
    if (first) { k.flat.floor(nx - 8, nz - 4, nx + 8, 0.5, 0.004, ASPH); k.flat.floor(nx - 14, -9, nx + 14, 0.5, 0.004, ASPH); for (let z = nz; z < -3; z += 9) k.ground(nx - 0.07, z, nx + 0.07, z + 3.2, 0xf2f2ee, 0.03); }
    k.flat.floor(a, 0, x1, 12, 0.004, ASPH);
    k.box(a, 0, -0.3, x1, 0.14, 0, 0x9d978c, { top: 0x9d978c }); k.box(a, 0, 12, x1, 0.14, 12.3, 0x9d978c, { top: 0x9d978c });
    for (let x = Math.ceil(a / 9) * 9; x < x1 - 3; x += 9) k.ground(x, 5.93, x + 3.2, 6.07, 0xf2f2ee, 0.03);
    for (let x = Math.ceil(a / 45) * 45; x < x1; x += 45) { k.cyl(x, 0, 13, 0.12, 0.07, 7.4, 0x4a4d52, 6, false); k.box(x - 0.2, 7.3, 11, x + 0.2, 7.44, 13, 0x9aa0a6, { bottom: true }); k.lamp(x, 7.2, 11.4, 0.55, 0xffe2a8); }
    if (first) for (const [z, n] of [[-2.5, -1], [-2.3, 1]] as const) k.sign(nx + 19.5, 4.4, z, 0, n, 5.4, 1.5, text(k, 'way' + n, 320, 88, '#1f6fb0', '#ffffff', n < 0 ? ['✈ AEROPORT →'] : ['← SHAHAR']));
    if (first) { k.box(nx + 17.4, 0, -2.5, nx + 17.6, 5.2, -2.3, STEEL); k.box(nx + 21.4, 0, -2.5, nx + 21.6, 5.2, -2.3, STEEL); }
  });
}

export function pieces(town: Place, nx: number, nz: number): Piece[] {
  const { x: X, z0, z1, door, gate, line, arch } = HALL, w = 0.2, out: Piece[] = [];
  // first the road, in stretches
  const from = Math.min(nx, 66), to = Math.max(nx, YARD.x1), n = Math.max(1, Math.round((to - from) / 220));
  for (let i = 0; i < n; i++) out.push(road(nx, nz, from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n, nx < 0 ? i === 0 : i === n - 1));
  out.push(piece(-66, 13, 66, 62, [[-6.4, 14, -5.6, 16.4], [5.6, 14, 6.4, 16.4], [-30, 49, -8, 51.4], [8, 49, 30, 51.4], ...[-58, -38, -16, 16, 38, 58].map((x): R4 => [x - 0.15, 25.45, x + 0.15, 25.75])], forecourt));
  out.push(piece(YARD.x0, 12, YARD.x1, 94, [[84, 72, 184, 92], [70, 59, 81, 70], [173, 17, 185, 30]], depot, [[84, 72, 184, 92, 9.4], [70, 59, 81, 70, 3.9], [173, 17, 185, 30, 5.2]]));
  const counters = [-25, -19, -13, -7].map((x): R4 => [x - 2.1, 71.3, x + 2.1, 72.3]), seats = SEATS.map(([a, b, z]): R4 => [a, z - 0.1, b, z + 0.35]);
  out.push(piece(-X, z0, X, z1, [
    [-X, z0 - w, -door, z0 + w], [door, z0 - w, X, z0 + w], [-X, z1 - w, -gate, z1 + w], [gate, z1 - w, X, z1 + w], [-X - w, z0, -X + w, z1], [X - w, z0, X + w, z1],
    [-X, line - 0.15, -arch + 0.15, line + 0.15], [arch - 0.15, line - 0.15, X, line + 0.15], [2.2, line - 3.4, 3.8, line + 3.4], [-28, 69.3, -4, 69.7], ...counters, ...seats, [22, 88.3, 30, 89.4],
    ...[-30, -18, -6, 6, 18, 30].flatMap((x) => [z0 + 9.5, z1 - 9.5, z0 - 3.4].map((z): R4 => [x - 0.25, z - 0.25, x + 0.25, z + 0.25])),
  ], (k) => hall(k, NAME[town]), [[-X, z0, X, z1, 9.3]]));
  out.push(piece(-170, 98, 170, 236, [[-170, 97.8, -X, 98.2], [X, 97.8, 170, 98.2], [-64, 103, -52, 113], [118.5, 106, 120, 136], [152, 106, 153.5, 136], [119, 105.6, 153, 106.4], [92, 160, 95, 166], [60, 128, 63.2, 130]], apron, [[-63, 104, -53, 112, 4.4], [-61, 105, -55, 111, 30.5], [120, 106, 152, 135, 12.4]]));
  const cut = [-530, -290, -170, 170, 400, 600, 790];
  for (let i = 0; i < cut.length - 1; i++) out.push(piece(cut[i], 206, cut[i + 1], 306, [], (k) => runway(k, cut[i], cut[i + 1])));
  return out;
}
