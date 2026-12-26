// The places a courier's life is made of, from a bed in a room for five to a home in Tashkent City,
// and the rooms where it is decided: the Fargo office, the bank, the teahouse at noon.
import * as THREE from 'three';
import { MODEL_DIMS, buildCar } from '../engine/cars';
import { hasTrees, treeDepth, treeGeometry, treeMaterial } from '../engine/trees';
import { FURN as F, Kit, PAINT, shade } from './kit';
import { toyxona } from './hall';
import { bazm } from './bazm';
import { podyezd } from './podyezd';
import type { Layout, SetOf } from './stage';

export type SetId = 'shared' | 'dark' | 'grey' | 'wheel' | 'studio' | 'one' | 'own' | 'house' | 'bank' | 'office' | 'police' | 'choyxona' | 'toyxona' | 'bazm' | 'cabin' | 'podyezd';
const PI = Math.PI;
const IKAT = [['#7a1f4d', '#e8b53a', '#1f7a5c', '#f3ead2', '#b8262e'], ['#1d3f8c', '#e9d27a', '#c22f3a', '#f6f0dd', '#2d8f86'], ['#b5262b', '#f0d9a0', '#1d6d57', '#e9a13b', '#2a2350']];

/** A picture painted on the spot, in a frame. */
function framed(k: Kit, x: number, y: number, z: number, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, frame = 0x2b2622): void {
  k.soft('satin', x, y, z + 0.012, w + 0.05, h + 0.05, 0.024, 0.006, frame);
  k.pic(k.paint(Math.round(w * 400), Math.round(h * 400), draw, false), x, y, z + 0.0255, w, h, { rough: 0.6 });
}
const words = (g: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, color: string, weight = 800): void => { g.fillStyle = color; g.font = `${weight} ${px}px Montserrat, "Segoe UI", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
const pitch = (g: CanvasRenderingContext2D, w: number, h: number): void => {
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#3f8f45' : '#4a9d50'; g.fillRect((i * w) / 8, 0, w / 8 + 1, h); }
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3; g.strokeRect(14, h * 0.24, w - 28, h * 0.7); g.beginPath(); g.moveTo(w / 2, h * 0.24); g.lineTo(w / 2, h * 0.94); g.stroke(); g.beginPath(); g.ellipse(w / 2, h * 0.59, w * 0.1, h * 0.12, 0, 0, 7); g.stroke();
  for (let i = 0; i < 20; i++) { const x = w * (0.1 + ((i * 37) % 80) / 100), y = h * (0.32 + ((i * 53) % 55) / 100); g.fillStyle = i % 2 ? '#1d4fb8' : '#f3f3f3'; g.fillRect(x, y, 7, 13); g.fillStyle = '#d9a37a'; g.fillRect(x + 1, y - 6, 5, 6); }
  g.fillStyle = 'rgba(10,14,20,0.85)'; g.fillRect(14, 12, 190, 34); words(g, 'O‘ZB 2 : 1   78’', 108, 30, 18, '#fff', 700);
};

/** A foil bag, a cup, a carton: what stands about on a poor table. */
function litter(k: Kit, x: number, y: number, z: number): void {
  k.soft('gloss', x, y + 0.03, z, 0.14, 0.05, 0.18, 0.02, 0xd8542a, 0.1, 0.5); k.soft('satin', x + 0.18, y + 0.012, z + 0.08, 0.15, 0.022, 0.1, 0.004, 0x2d5fa8, 0, -0.3);
  k.turned('gloss', x - 0.16, y, z + 0.06, [[0, 0], [0.032, 0], [0.036, 0.09], [0.033, 0.09], [0.03, 0.01], [0, 0.01]], 0x37618f, 16);
}

/** The room for five; `night` with the lights out. */
const five = (night: boolean): SetOf => (k) => {
  const W = 5.6, D = 4.7, H = 2.75, silk = k.paint(256, 256, PAINT.ikat(IKAT[1]));
  k.stuff('silk', new THREE.MeshStandardMaterial({ map: silk, roughness: 0.9, vertexColors: true }), 0.7);
  F.shell(k, W, D, H, { floor: k.paint(512, 512, PAINT.boards(0x8a6a48)), per: 2.1, rough: 0.6, paper: k.paint(256, 256, PAINT.paper(0xd8cdab, 0xa58c58, 0)), paperPer: 0.8, holes: [[0.1, 0.95, 1.6, 2.2]], skirt: 0x7b5a3a, glow: night ? 0.004 : 0.3 });
  F.window(k, 0.1, 0.95, 1.6, 2.2, -D / 2, k.paint(768, 512, PAINT.town(night ? 1 : 0), false), { curtain: 0xa9835a, frame: 0xe4ddcd, dim: night ? 0.5 : 1 });
  k.at(0.85, -D / 2, 0, () => F.radiator(k, 1.2));
  k.at(-0.92, -D / 2, 0, () => F.door(k, 0x7c5636));
  // two bunks, and a mattress for the fifth
  const cover = [0x6f86a6, 0x9c4a45, 0x5d7a5a, 0xb08a4c];
  [-1, 1].forEach((s, i) => k.at(s * 2.24, -1.2, 0, () => {
    F.bed(k, 0.88, { metal: true, frame: 0x4d5866, blanket: cover[i], messy: true });
    F.bed(k, 0.88, { metal: true, frame: 0x4d5866, blanket: cover[i + 2], messy: i === 0, high: 1.55 });
    for (const x of [-0.44, 0.44]) for (const z of [-1, 1]) k.rod('metal', x, 0.8, z, x, 1.97, z, 0.02, 0x4d5866);
    for (let y = 0.5; y < 1.6; y += 0.27) k.rod('metal', -s * 0.46, y, 0.62, -s * 0.46, y, 0.96, 0.012, 0x4d5866);
    k.rod('metal', -s * 0.46, 0.2, 0.62, -s * 0.46, 1.75, 0.62, 0.014, 0x4d5866);
  }));
  k.at(-1.75, 1.45, PI / 2, () => { k.dark(0, 0, 0.8, 1.7, 0.5); k.soft('silk', 0, 0.06, 0, 0.78, 0.11, 1.75, 0.05, 0xffffff); k.soft('cloth', 0, 0.16, -0.62, 0.5, 0.12, 0.34, 0.055, 0xe9e2d2, 0, 0.15); k.soft('cloth', 0.06, 0.135, 0.3, 0.74, 0.07, 0.95, 0.03, 0x73604c, 0, 0.12); });
  // the table: everything happens here
  k.at(0.78, -1.55, 0, () => {
    F.table(k, 1.25, 0.68, 0.74, 0x7b5a3a, 0xc9d8c4);
    k.soft('satin', -0.36, 0.78, 0, 0.3, 0.07, 0.3, 0.02, 0xe9e7e2); k.turned('metal', -0.36, 0.815, 0, [[0, 0.003], [0.1, 0.003], [0.105, 0]], 0x3b3c3f); F.pan(k, -0.36, 0.82, 0, 0.115, 0x8d9aa5); k.turned('satin', -0.36, 0.87, 0, [[0, 0.022], [0.1, 0.02]], 0xe0b25a);
    for (let i = 0; i < 5; i++) F.bowl(k, 0.02 + (i % 3) * 0.17, 0.763, -0.16 + Math.floor(i / 3) * 0.17, 0.07, [0xf2efe6, 0x9cc0d4, 0xe8c9a0, 0xf2efe6, 0xb9d3b0][i]);
    litter(k, 0.44, 0.763, 0.15); k.soft('satin', 0.42, 0.775, -0.2, 0.3, 0.018, 0.21, 0.006, 0x34373c, 0, 0.25); k.soft('satin', 0.45, 0.87, -0.31, 0.3, 0.2, 0.012, 0.005, 0x1b1d21, -0.25, 0.25);
    k.steam(-0.36, 0.95, 0, 0.09, 0.55);
  });
  k.at(1.62, -0.28, -0.7, () => F.chair(k, 0x8a6239, 0x8d4a3c));
  k.at(2.42, 0.62, -PI / 2, () => { F.fridge(k, 1.32, 0xe6e4da); k.soft('matt', -0.05, 1.43, 0, 0.36, 0.22, 0.28, 0.01, 0xc59a63); k.turned('gloss', 0.18, 1.32, 0.05, [[0, 0], [0.07, 0], [0.075, 0.2], [0.03, 0.27], [0, 0.27]], 0x5f9c62); for (const [x, y, c] of [[-0.12, 1.1, 0xd63a2e], [0.02, 1.0, 0x2f6bb8], [0.1, 1.14, 0xf0c02f]]) k.soft('gloss', x, y, 0.317, 0.06, 0.05, 0.012, 0.005, c); });
  // washing on a line from wall to wall: socks, a vest, a towel
  const line = (x: number): number => 2.28 - 0.16 * (1 - ((x / (W / 2)) ** 2));
  for (let i = 0; i < 12; i++) { const a = -W / 2 + (W * i) / 12, b = a + W / 12; k.rod('matt', a, line(a), 0.32, b, line(b), 0.32, 0.004, 0xe9e4d6); }
  const sock = (x: number, z: number, y: number, c: number, r: number): void => { k.soft('cloth', x, y - 0.1, z, 0.075, 0.21, 0.02, 0.009, c, r * 0.5); k.soft('cloth', x, y - 0.21, z + 0.045, 0.075, 0.07, 0.13, 0.02, c, r); k.soft('cloth', x, y - 0.015, z, 0.079, 0.045, 0.024, 0.009, shade(c, 0.75)); k.box('wood', x - 0.006, y - 0.02, z - 0.015, x + 0.006, y + 0.04, z + 0.015, 0xd9b98a); };
  [[-2.1, 0xd9d2c0], [-1.95, 0xd9d2c0], [-1.62, 0x39424e], [-1.47, 0x5a3b34], [-0.72, 0x7e8a5a], [-0.56, 0x7e8a5a], [0.62, 0xc9c2b2], [0.78, 0x39424e], [1.5, 0xa44a3d], [1.65, 0xa44a3d], [2.1, 0xd9d2c0]].forEach(([x, c], i) => sock(x, 0.32, line(x), c, 0.08 * ((i % 3) - 1)));
  k.soft('cloth', -1.05, line(-1.05) - 0.25, 0.32, 0.34, 0.5, 0.022, 0.01, 0xf0eee6); k.soft('cloth', 0.12, line(0.12) - 0.17, 0.32, 0.46, 0.32, 0.02, 0.009, 0x4e7ea0); k.box('cloth', -0.11, line(0.12) - 0.3, 0.309, 0.35, line(0.12) - 0.255, 0.331, 0xe9e4d6);
  // and more of them on the floor
  for (const [x, z, r, c] of [[-1.35, -0.25, 0.4, 0xd9d2c0], [-1.2, -0.02, 2.1, 0x39424e], [-0.55, 0.95, 1.2, 0x7e8a5a], [1.3, 0.75, 2.7, 0xa44a3d], [0.2, 1.45, 0.2, 0xd9d2c0]]) { k.soft('cloth', x, 0.022, z, 0.09, 0.035, 0.24, 0.014, c, 0, r); k.soft('cloth', x + Math.cos(r) * 0.07, 0.022, z - Math.sin(r) * 0.07, 0.13, 0.036, 0.08, 0.014, shade(c, 0.93), 0, r); }
  k.at(1.75, 1.7, 0.4, () => { for (let i = 0; i < 6; i++) k.soft('satin', (i % 2) * 0.02, 0.02 + i * 0.036, 0, 0.21, 0.032, 0.29, 0.004, [0x2f5f8f, 0xc7a13c, 0x8a3b3b, 0x3c7a5a, 0xdad4c6, 0x5a4a8a][i], 0, i * 0.12); });
  k.at(-0.2, 1.9, 0.6, () => { k.soft('cloth', 0, 0.2, 0, 0.32, 0.4, 0.18, 0.08, 0x2a3140); k.soft('cloth', 0, 0.14, 0.1, 0.24, 0.2, 0.07, 0.03, 0x39424f); });
  k.at(W / 2 - 0.02, 1.62, -PI / 2, () => k.pic(k.paint(640, 440, PAINT.carpet(), false), 0, 1.6, 0.006, 1.35, 0.95, { rough: 1 }));
  k.at(-W / 2 + 0.02, 1.35, PI / 2, () => { const g = (c: CanvasRenderingContext2D, w: number, h: number): void => { pitch(c, w, h); c.fillStyle = 'rgba(10,14,30,0.55)'; c.fillRect(0, h * 0.8, w, h * 0.2); words(c, 'O‘ZBEKISTON', w / 2, h * 0.9, w * 0.11, '#fff'); }; framed(k, 0, 1.62, 0, 0.62, 0.86, g, 0xcac4b6); });
  k.at(0, 0.6, 0, () => F.pendant(k, 2.35, night ? 0x2a2620 : 0xffd9a0));
  const cam: Layout['cam'] = [0.15, 2.0, 5.3, 0.05, 1.0, -0.6], floor: Layout['floor'] = [-W / 2, -D / 2, W / 2, D / 2];
  if (!night) {
    k.lamp(0, 2.2, 0.6, 0xffc98c, 9, 6.5); k.lamp(0.85, 1.7, -1.5, 0xdceaff, 5, 4.5);
    return { cam, env: 0.3, sun: [1.6, 5, 3.4, 1.5, 0xffe6c4], floor, back: 0x1b1611 };
  }
  // the moon and a street lamp at the window, light from the corridor under the door, a telephone that does not sleep
  k.box('glow', -1.33, 0.004, -D / 2 + 0.07, -0.5, 0.024, -D / 2 + 0.085, 0xffc070);
  for (const x of [-1.02, -0.86]) k.box('satin', x, 0.002, -D / 2 + 0.08, x + 0.075, 0.03, -D / 2 + 0.096, 0x050404);
  k.lamp(-0.92, 0.12, -2.1, 0xffb060, 1.5, 2.6); k.lamp(0.85, 1.75, -1.9, 0x86a4ff, 5.2, 6.5);
  return { cam, env: 0.06, hemi: 0.1, sun: [1.1, 2.6, -3.4, 0.42, 0x9db4ff], floor, back: 0x05060a };
};
const shared = five(false), dark = five(true);

/** Where a salary is earned: grey walls, a tube that flickers, and the boss at the far end. */
const grey: SetOf = (k) => {
  const W = 7.6, D = 5.6, H = 2.7, z = -D / 2, tube = new THREE.MeshBasicMaterial({ color: 0xeaf2ff, toneMapped: false });
  F.shell(k, W, D, H, { floor: k.paint(512, 512, PAINT.tiles(0x8d8d86, 0x82827c, 4, '#6d6d66')), per: 2.4, rough: 0.5, wall: 0x9ba09a, skirt: 0x565a56, holes: [[-3.3, 1.0, -1.9, 2.15]], glow: 0.12, door: 0x747b76 });
  F.window(k, -3.3, 1.0, -1.9, 2.15, z, k.paint(512, 340, (g, w, h) => { PAINT.town(0)(g, w, h); g.fillStyle = 'rgba(120,128,136,0.72)'; g.fillRect(0, 0, w, h); }, false), { frame: 0xbdbdb4, dim: 0.75 });
  k.at(-2.6, z, 0, () => F.radiator(k, 1.2));
  // a computer from the last century, papers, a mug
  const post = (x: number, zz: number, ry: number, seed: number): void => k.at(x, zz, ry, () => {
    F.desk(k, 1.35, 0x8f8676, false);
    k.soft('satin', -0.3, 0.98, -0.02, 0.42, 0.38, 0.4, 0.03, 0xc9c5b6); k.soft('satin', -0.3, 0.785, -0.02, 0.26, 0.04, 0.24, 0.01, 0xb8b4a5);
    k.at(-0.3, -0.225, PI, () => k.pic(k.paint(256, 200, (g, w, h) => { g.fillStyle = '#0d2016'; g.fillRect(0, 0, w, h); g.fillStyle = '#58c47c'; for (let r = 0; r < 14; r++) for (let c = 0; c < 5; c++) g.fillRect(10 + c * 48, 10 + r * 13, 14 + ((r * 7 + c * 13 + seed) % 26), 5); }, false), 0, 0.99, 0, 0.32, 0.27, { glow: true, dim: 0.8 }));
    k.soft('satin', -0.28, 0.775, -0.3, 0.4, 0.025, 0.13, 0.006, 0xb8b4a5);
    for (let i = 0; i < 7; i++) k.soft('matt', 0.36 + (i % 2) * 0.02, 0.775 + i * 0.034, 0.04, 0.23, 0.032, 0.31, 0.004, [0xd9d4c4, 0x6f7a86, 0x8a5a4a, 0xcfcabb][(i + seed) % 4], 0, i * 0.09 - 0.2);
    k.turned('gloss', 0.12, 0.762, -0.2, [[0, 0], [0.036, 0], [0.04, 0.09], [0.036, 0.09], [0.033, 0.01], [0, 0.01]], [0x7a8a92, 0xa85a3a][seed % 2], 16);
  });
  post(-2.3, 0.35, PI, 1); post(-0.35, 1.45, PI, 4); post(-2.3, 2.1, PI, 7);
  for (const [x, zz] of [[-2.3, 1.06], [-0.35, 2.16]]) k.at(x, zz, PI, () => F.chair(k, 0x4a4d50, 0x5f646a));
  // the boss: a wider desk, a higher chair, his own tea
  k.at(1.75, -1.35, 0, () => { F.desk(k, 2.0, 0x5a3520, false); F.tea(k, 0.55, 0.762, 0.05, 2); k.soft('gloss', -0.62, 0.79, 0.12, 0.34, 0.05, 0.11, 0.01, 0x2b1a10); k.pic(k.paint(300, 80, (g, w, h) => { g.fillStyle = '#c9a24a'; g.fillRect(0, 0, w, h); words(g, 'BOSHLIQ', w / 2, h / 2 + 3, 46, '#2b1a10', 900); }, false), -0.62, 0.79, 0.178, 0.3, 0.07, { rough: 0.3 }); for (let i = 0; i < 3; i++) k.soft('satin', 0.05, 0.768 + i * 0.008, -0.05, 0.21, 0.008, 0.3, 0.002, 0xf4f1e6, 0, i * 0.12); });
  k.at(1.75, -2.15, 0, () => { k.soft('gloss', 0, 0.5, 0, 0.62, 0.12, 0.56, 0.05, 0x1c1a19); k.soft('gloss', 0, 1.05, -0.29, 0.62, 1.05, 0.13, 0.06, 0x1c1a19, -0.08); for (const s of [-1, 1]) k.soft('gloss', s * 0.33, 0.7, 0, 0.09, 0.08, 0.44, 0.03, 0x1c1a19); k.rod('metal', 0, 0.06, 0, 0, 0.45, 0, 0.03, 0x8a8d90); });
  // five to nine, for ever; and a word of comfort from the management
  k.pic(k.paint(256, 256, (g, w) => { const c = w / 2; g.clearRect(0, 0, w, w); g.fillStyle = '#2c2f33'; g.beginPath(); g.arc(c, c, c - 2, 0, 7); g.fill(); g.fillStyle = '#f2f0e8'; g.beginPath(); g.arc(c, c, c - 14, 0, 7); g.fill(); g.strokeStyle = '#2c2f33'; g.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = (i * PI) / 6; g.lineWidth = i % 3 ? 4 : 9; g.beginPath(); g.moveTo(c + Math.sin(a) * 88, c - Math.cos(a) * 88); g.lineTo(c + Math.sin(a) * 102, c - Math.cos(a) * 102); g.stroke(); } for (const [a, l, q] of [[(8.92 / 12) * 2 * PI, 54, 12], [(55 / 60) * 2 * PI, 82, 7]]) { g.lineWidth = q; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(a) * l, c - Math.cos(a) * l); g.stroke(); } }, false), 0.15, 2.05, z + 0.03, 0.42, 0.42, { clear: true });
  k.at(W / 2 - 0.02, -0.6, -PI / 2, () => framed(k, 0, 1.6, 0, 1.3, 0.8, (g, w, h) => { g.fillStyle = '#5b6b78'; g.fillRect(0, 0, w, h); words(g, 'SABR QILING.', w / 2, h * 0.36, h * 0.17, '#fff', 900); words(g, 'OYLIK KELADI.', w / 2, h * 0.6, h * 0.17, '#fff', 900); words(g, 'Rahbariyat', w / 2, h * 0.84, h * 0.09, '#cdd6dd', 600); }, 0x3a3d40));
  k.at(-W / 2 + 0.02, 1.95, PI / 2, () => framed(k, 0, 1.5, 0, 0.62, 0.8, (g, w, h) => { g.fillStyle = '#f0eee6'; g.fillRect(0, 0, w, h); g.fillStyle = '#7d8790'; g.fillRect(0, 0, w, h * 0.2); for (let i = 0; i < 31; i++) words(g, String(i + 1), w * (0.12 + (i % 7) * 0.127), h * (0.32 + Math.floor(i / 7) * 0.14), h * 0.07, '#4b5258', 700); g.strokeStyle = '#d3222b'; g.lineWidth = 6; g.beginPath(); g.arc(w * (0.12 + 4 * 0.127), h * 0.315, h * 0.065, 0, 7); g.stroke(); }, 0x8a8d90));
  k.at(3.45, -2.4, 0, () => { k.turned('satin', 0, 0, 0, [[0, 0], [0.13, 0], [0.17, 0.3], [0.15, 0.3], [0, 0.27]], 0x7a5a44); for (let i = 0; i < 6; i++) { const a = i * 1.05; k.rod('matt', 0, 0.28, 0, Math.cos(a) * 0.12, 0.62, Math.sin(a) * 0.12, 0.006, 0x7a6a3a); k.soft('matt', Math.cos(a) * 0.2, 0.56, Math.sin(a) * 0.2, 0.09, 0.01, 0.2, 0.004, 0x8f7a3a, 0.9, PI / 2 - a); } });
  k.stuff('tube', tube, 1, false);
  for (const x of [-1.9, 1.5]) { k.box('satin', x - 0.7, H - 0.07, -0.42, x + 0.7, H, -0.1, 0xc9ccc8); k.box('tube', x - 0.64, H - 0.1, -0.34, x + 0.64, H - 0.07, -0.18, 0xffffff); }
  k.lamp(0.9, 1.75, -1.75, 0xeaf0ff, 2.6, 4.2); // the window behind the boss, on the faces of those who come to him
  const a = k.lamp(-1.9, 2.45, -0.25, 0xdfeaff, 7, 6.5), b = k.lamp(1.5, 2.45, -0.25, 0xdfeaff, 7, 6.5);
  let bad = 0, on = 1;
  k.moving.push((_t, dt) => { bad -= dt; if (bad <= 0) { on = on < 1 ? 1 : 0.35 + Math.random() * 0.3; bad = on < 1 ? 0.03 + Math.random() * 0.08 : Math.random() < 0.6 ? 0.05 + Math.random() * 0.1 : 0.8 + Math.random() * 2.2; } a.intensity = 7 * on; b.intensity = 7 * (0.75 + 0.25 * on); tube.color.setScalar(0.72 + 0.28 * on); });
  return { cam: [0.3, 1.9, 5.4, 0.1, 1.05, -0.8], env: 0.2, hemi: 0.2, sun: [-1.2, 4, 3.0, 0.7, 0xdfe8f4], floor: [-W / 2, -D / 2, W / 2, D / 2], back: 0x15171a };
};

/** The station of the district: a desk, a safe, a window with bars and a great many folders. Tea, but no sugar. */
const police: SetOf = (k) => {
  const W = 7.4, D = 5.6, H = 2.8, z = -D / 2, OIL = 0x7d9bb5, LINE = 0x35516f;
  F.shell(k, W, D, H, { floor: k.paint(512, 512, PAINT.boards(0x9a7148)), per: 2.2, rough: 0.5, wall: 0xe4e8ea, skirt: LINE, holes: [[1.5, 1.0, 2.9, 2.2]], door: 0x55708a });
  // oil paint up to the elbow, as in every office of this kind
  k.box('satin', -W / 2, 0.08, z, W / 2, 0.97, z + 0.012, OIL); k.box('satin', -W / 2, 0.97, z, W / 2, 0.995, z + 0.016, LINE);
  for (const s of [-1, 1]) { const x = (s * W) / 2; k.box('satin', Math.min(x, x - s * 0.012), 0.08, z, Math.max(x, x - s * 0.012), 0.97, -z + 5, OIL); k.box('satin', Math.min(x, x - s * 0.016), 0.97, z, Math.max(x, x - s * 0.016), 0.995, -z + 5, LINE); }
  F.window(k, 1.5, 1.0, 2.9, 2.2, z, k.paint(512, 440, PAINT.town(0), false), { frame: 0xdfe2e3, dim: 0.9 });
  for (let i = 1; i < 9; i++) k.rod('metal', 1.5 + i * 0.1556, 1.0, z + 0.03, 1.5 + i * 0.1556, 2.2, z + 0.03, 0.009, 0x3c4248);
  for (const y of [1.36, 1.82]) k.rod('metal', 1.5, y, z + 0.03, 2.9, y, z + 0.03, 0.009, 0x3c4248);
  k.at(2.2, z, 0, () => F.radiator(k, 1.25));
  // the captain's desk: a heap of reports, a telephone with a cord, tea, and a bowl with one lonely lump of sugar
  k.at(0, -0.92, 0, () => {
    F.desk(k, 2.05, 0x6b4426, false); F.tea(k, 0.52, 0.762, 0.06, 2); F.bowl(k, 0.24, 0.762, 0.22, 0.05, 0xf4f1e8); k.soft('gloss', 0.24, 0.782, 0.22, 0.016, 0.014, 0.02, 0.003, 0xffffff, 0, 0.6);
    for (let i = 0; i < 8; i++) k.soft('matt', -0.72 + (i % 3) * 0.012, 0.778 + i * 0.03, 0.02, 0.24, 0.028, 0.32, 0.004, [0xd8b98a, 0x9fb4c4, 0xc98f7a, 0xe4dfd0][i % 4], 0, ((i * 37) % 10) * 0.03 - 0.14);
    k.soft('satin', -0.18, 0.766, 0.02, 0.22, 0.008, 0.3, 0.002, 0xfdfcf8, 0, 0.08); k.rod('gloss', -0.12, 0.777, 0.1, -0.02, 0.777, -0.03, 0.005, 0x1d3f8c);
    k.soft('gloss', 0.84, 0.795, -0.05, 0.22, 0.06, 0.18, 0.02, 0x8c1f1f); k.soft('gloss', 0.84, 0.845, -0.05, 0.24, 0.035, 0.05, 0.016, 0x8c1f1f); for (const s of [-1, 1]) k.ball('gloss', 0.84 + s * 0.1, 0.835, -0.05, 0.03, 0x8c1f1f, 0.8);
    for (let i = 0; i < 9; i++) k.rod('gloss', 0.95 + Math.cos(i * 1.6) * 0.012, 0.78, 0.03 + i * 0.012, 0.95 + Math.cos(i * 1.6 + 1.6) * 0.012, 0.78, 0.042 + i * 0.012, 0.004, 0x5c1414);
    k.soft('gloss', -0.28, 0.785, 0.28, 0.3, 0.05, 0.07, 0.008, 0x2b1a10); k.pic(k.paint(300, 60, (g, w, h) => { g.fillStyle = '#c9a24a'; g.fillRect(0, 0, w, h); words(g, 'KAPITAN', w / 2, h / 2 + 2, 38, '#2b1a10', 900); }, false), -0.28, 0.786, 0.3165, 0.28, 0.04, { rough: 0.4 });
  });
  k.at(0, -1.76, 0, () => { k.soft('cloth', 0, 0.5, 0, 0.56, 0.1, 0.52, 0.04, 0x2a2622); k.soft('cloth', 0, 0.98, -0.27, 0.54, 0.82, 0.1, 0.045, 0x2a2622, -0.1); k.rod('metal', 0, 0.08, 0, 0, 0.46, 0, 0.028, 0x9a9da1); for (let i = 0; i < 5; i++) { const a = i * 1.257; k.rod('metal', 0, 0.09, 0, Math.sin(a) * 0.28, 0.05, Math.cos(a) * 0.28, 0.016, 0x9a9da1); } });
  k.at(0.05, 0.66, PI, () => F.chair(k, 0x6b4a2c, 0x7a5a3a)); k.at(-1.25, 0.95, PI - 0.3, () => F.chair(k, 0x6b4a2c, 0x7a5a3a));
  // the safe, and on it the mugs: one for everybody who comes often
  k.at(-3.15, z + 0.36, 0, () => {
    k.soft('satin', 0, 0.62, 0, 0.72, 1.22, 0.6, 0.02, 0x56665c); k.soft('satin', 0, 0.62, 0.305, 0.6, 1.08, 0.02, 0.01, 0x617268); k.at(0.16, 0.32, 0, () => { k.rod('chrome', 0, 0.72, 0, 0, 0.72, 0.03, 0.045, 0xc9ccce, 0.045, 24); k.rod('chrome', -0.2, 0.62, 0.02, -0.2, 0.78, 0.02, 0.012, 0xc9ccce); });
    for (const [x, c] of [[-0.22, 0x2f5f9c], [-0.05, 0xf2efe6]]) { k.turned('gloss', x, 1.23, 0.02, [[0, 0], [0.036, 0], [0.04, 0.09], [0.036, 0.09], [0.033, 0.01], [0, 0.01]], c, 18); }
    const mug = new THREE.Group(); mug.name = 'mug';
    const was = k.root.children.length;
    k.pic(k.paint(256, 128, (g, w, h) => { g.fillStyle = '#e52a2f'; g.fillRect(0, 0, w, h); words(g, 'KURYER', w / 2, h / 2 + 3, 58, '#fff', 900); }, false), 0.19, 1.285, 0.075, 0.13, 0.065, { rough: 0.3 });
    const label = k.root.children[was]; const at = k.spot(0.19, 1.285, 0.03), cup = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.12, 22), new THREE.MeshStandardMaterial({ color: 0xe52a2f, roughness: 0.2 }));
    cup.position.copy(at); cup.castShadow = true; mug.add(cup, label); label.position.z += 0.004; k.root.add(mug);
  });
  // folders up to the ceiling
  k.at(-1.75, z + 0.2, 0, () => {
    k.box('wood', -0.82, 0, -0.18, 0.82, 0.04, 0.18, 0x7a5230); for (const x of [-0.82, 0.79]) k.box('wood', x, 0, -0.18, x + 0.03, 2.25, 0.18, 0x7a5230);
    for (let r = 0; r < 5; r++) { const y = 0.04 + r * 0.44; k.box('wood', -0.82, y + 0.4, -0.18, 0.82, y + 0.43, 0.18, 0x7a5230); let x = -0.76; for (let i = 0; x < 0.7; i++) { const w = 0.045 + ((i * 7 + r * 3) % 5) * 0.012, hh = 0.3 + ((i * 5 + r) % 4) * 0.02; if ((i * 13 + r * 5) % 11 !== 0) k.soft('matt', x + w / 2, y + 0.005 + hh / 2, 0.02, w - 0.004, hh, 0.26, 0.004, [0x2f4f7a, 0x7a2f2f, 0x3f6b4a, 0xb08a4a, 0x4a4d55][(i + r * 2) % 5]); x += w; } }
  });
  // wanted: sugar, a pen, and a courier in a hurry
  k.at(-W / 2 + 0.02, 0.05, PI / 2, () => framed(k, 0, 1.62, 0, 1.9, 1.05, (g, w, h) => {
    g.fillStyle = '#b98b5a'; g.fillRect(0, 0, w, h); g.fillStyle = '#8c1f1f'; g.fillRect(0, 0, w, h * 0.17); words(g, 'QIDIRILMOQDA', w / 2, h * 0.095, h * 0.11, '#fff', 900);
    const card = (i: number, name: string, note: string, draw: (x: number, y: number, s: number) => void): void => { const x = w * (0.04 + i * 0.32), y = h * 0.24, cw = w * 0.28, ch = h * 0.7; g.save(); g.translate(x + cw / 2, y + ch / 2); g.rotate((i - 1) * 0.03); g.translate(-cw / 2, -ch / 2); g.fillStyle = '#f6f1e4'; g.fillRect(0, 0, cw, ch); g.fillStyle = '#d8d2c2'; g.fillRect(cw * 0.1, ch * 0.08, cw * 0.8, ch * 0.52); draw(cw / 2, ch * 0.34, cw * 0.26); words(g, name, cw / 2, ch * 0.72, ch * 0.12, '#2a2622', 900); words(g, note, cw / 2, ch * 0.87, ch * 0.075, '#6b6458', 700); g.fillStyle = '#c22f2f'; g.beginPath(); g.arc(cw / 2, ch * 0.03, ch * 0.03, 0, 7); g.fill(); g.restore(); };
    card(0, 'QAND', 'Kechadan beri yo‘q', (x, y, s) => { g.fillStyle = '#fff'; for (const [a, b] of [[-0.6, 0.3], [0.45, 0.35], [-0.05, -0.45]]) { g.fillRect(x + a * s - s * 0.42, y + b * s - s * 0.36, s * 0.84, s * 0.72); g.strokeStyle = '#a8a396'; g.lineWidth = 3; g.strokeRect(x + a * s - s * 0.42, y + b * s - s * 0.36, s * 0.84, s * 0.72); } });
    card(1, 'RUCHKA', 'Kim oldi, qaytarsin', (x, y, s) => { g.save(); g.translate(x, y); g.rotate(-0.6); g.fillStyle = '#1d3f8c'; g.fillRect(-s * 1.1, -s * 0.13, s * 1.8, s * 0.26); g.beginPath(); g.moveTo(s * 0.7, -s * 0.13); g.lineTo(s * 1.15, 0); g.lineTo(s * 0.7, s * 0.13); g.fill(); g.restore(); });
    card(2, 'KURYER', 'Doim shoshadi', (x, y, s) => { g.fillStyle = '#e52a2f'; g.beginPath(); g.arc(x, y - s * 0.1, s * 0.86, PI, 0); g.lineTo(x + s * 0.86, y + s * 0.62); g.lineTo(x - s * 0.86, y + s * 0.62); g.fill(); g.fillStyle = '#23262c'; g.fillRect(x - s * 0.66, y - s * 0.22, s * 1.32, s * 0.44); });
  }, 0x6b4426));
  // what a driver ought to know
  k.at(W / 2 - 0.02, -0.7, -PI / 2, () => framed(k, 0, 1.65, 0, 1.5, 1.0, (g, w, h) => {
    g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, w, h); words(g, 'YO‘L QOIDALARI', w / 2, h * 0.11, h * 0.11, '#1d3f6e', 900);
    const c = (i: number, j: number): [number, number] => [w * (0.17 + i * 0.22), h * (0.38 + j * 0.37)], r = h * 0.13;
    for (const [i, j, s] of [[0, 0, '60'], [1, 0, '40'], [2, 0, '']] as [number, number, string][]) { const [x, y] = c(i, j); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#d32f2f'; g.lineWidth = r * 0.24; g.stroke(); if (s) words(g, s, x, y + 3, r * 0.95, '#1c1d20', 900); }
    for (const [i, j] of [[3, 0], [0, 1]]) { const [x, y] = c(i, j); g.fillStyle = '#fff'; g.strokeStyle = '#d32f2f'; g.lineWidth = r * 0.22; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 1.05, y + r * 0.8); g.lineTo(x - r * 1.05, y + r * 0.8); g.closePath(); g.fill(); g.stroke(); words(g, '!', x, y + r * 0.22, r * 1.1, '#1c1d20', 900); }
    { const [x, y] = c(1, 1); g.fillStyle = '#d32f2f'; g.beginPath(); for (let q = 0; q < 8; q++) g.lineTo(x + Math.cos(PI / 8 + (q * PI) / 4) * r * 1.1, y + Math.sin(PI / 8 + (q * PI) / 4) * r * 1.1); g.fill(); words(g, 'STOP', x, y + 3, r * 0.62, '#fff', 900); }
    for (const [i, s] of [[2, 'P'], [3, 'H']] as [number, string][]) { const [x, y] = c(i, 1); g.fillStyle = '#1f5fb0'; g.fillRect(x - r, y - r, r * 2, r * 2); words(g, s, x, y + 4, r * 1.4, '#fff', 900); }
  }));
  // 102, the number everybody knows
  k.pic(k.paint(520, 200, (g, w, h) => { g.fillStyle = '#1d3f6e'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(8, 8, w - 16, h - 16); g.fillStyle = '#1d3f6e'; g.fillRect(14, 14, w - 28, h - 28); words(g, '102', w / 2, h / 2 + 6, 128, '#fff', 900); }, false), 0.25, 2.2, z + 0.02, 1.0, 0.385, { rough: 0.5 });
  k.at(3.3, z + 0.35, 0, () => F.plant(k, 1.0, 0x7a5a44));
  k.lamp(-1.4, 2.5, 0.1, 0xfff1dc, 7, 6.5); k.lamp(1.5, 2.5, 0.1, 0xfff1dc, 7, 6.5); k.lamp(0.9, 1.9, -1.5, 0xe8f0ff, 2.2, 4);
  for (const x of [-1.4, 1.5]) { k.rod('satin', x, H - 0.05, 0.1, x, H, 0.1, 0.19, 0xf2f2ee, 0.19, 24); k.rod('glow', x, H - 0.09, 0.1, x, H - 0.05, 0.1, 0.17, 0xfff6e2, 0.17, 24); }
  return { cam: [1.7, 1.95, 4.3, -0.1, 0.98, -0.7], env: 0.26, hemi: 0.26, sun: [1.6, 4, 3.2, 1.1, 0xfff0dc], floor: [-W / 2, -D / 2, W / 2, D / 2], back: 0x191c20 };
};

const studio: SetOf = (k) => {
  const W = 5.2, D = 4.3, H = 2.7;
  F.shell(k, W, D, H, { floor: k.paint(512, 512, PAINT.boards(0xb48d62)), per: 2.2, paper: k.paint(256, 256, PAINT.paper(0xece6d8, 0xd5c9ae, 1)), paperPer: 0.9, holes: [[0.05, 0.9, 1.65, 2.2]] });
  F.window(k, 0.05, 0.9, 1.65, 2.2, -D / 2, k.paint(768, 512, PAINT.town(0), false), { curtain: 0xdcd3c0 });
  k.at(0.85, -D / 2, 0, () => F.radiator(k, 1.1));
  k.at(-1.55, -D / 2, 0, () => F.kitchen(k, 1.8, { front: 0xeae4d6, top: 0x8d6b48, tiles: k.paint(512, 160, PAINT.tiles(0xe8efe9, 0xb9d4cf, 8, '#c9cfc9'), false) }));
  k.at(-0.32, -D / 2 + 0.33, 0, () => F.fridge(k, 1.55, 0xf1f0ec));
  k.at(1.82, 0.1, 0, () => F.bed(k, 1.3, { frame: 0x9c7a54, blanket: 0x8aa4b8 }));
  k.at(-W / 2 + 0.001, 1.15, PI / 2, () => F.door(k, 0xd9cdb8));
  k.at(-0.85, 0.35, 0, () => { F.table(k, 0.86, 0.66, 0.74, 0xb48d62); F.tea(k, -0.05, 0.762, 0, 2); F.non(k, 0.25, 0.762, 0.12, 0.11); });
  k.at(-0.85, -0.2, 0, () => F.chair(k, 0xb48d62, 0x6f8b7a)); k.at(-0.2, 0.42, -PI / 2, () => F.chair(k, 0xb48d62, 0x6f8b7a));
  k.at(0.35, 0.9, 0, () => F.rug(k, k.paint(512, 340, PAINT.carpet('#3c5a78', '#1d2636', '#d9c79a'), false), 1.5, 1));
  k.at(2.38, 1.55, 0, () => F.plant(k, 0.55));
  k.at(W / 2 - 0.02, -0.2, -PI / 2, () => framed(k, 0, 1.62, 0, 0.8, 0.55, PAINT.town(1)));
  k.at(-0.85, 0.35, 0, () => F.pendant(k, 2.1, 0xffe4b8, 0x33586b));
  k.lamp(-0.85, 1.85, 0.35, 0xffd9a8, 6, 5.5); k.lamp(0.85, 1.7, -1.3, 0xe2efff, 6, 4.5);
  return { cam: [0.1, 1.95, 5.0, 0, 0.95, -0.5], env: 0.42, sun: [1.8, 5, 3.6, 1.9, 0xfff0d8], floor: [-W / 2, -D / 2, W / 2, D / 2] };
};

const one: SetOf = (k) => {
  const W = 6.8, D = 4.8, H = 2.75, z = -D / 2;
  F.shell(k, W, D, H, { floor: k.paint(512, 512, PAINT.boards(0xa47c54, 5)), per: 2.2, paper: k.paint(256, 256, PAINT.paper(0xe4e2dc, 0xcfccc2, 2)), paperPer: 0.7, holes: [[-0.4, 0, 0.46, 2.03], [1.2, 0.85, 3.0, 2.2]] });
  F.window(k, 1.2, 0.85, 3.0, 2.2, z, k.paint(768, 512, PAINT.town(0), false), { curtain: 0xb9b2a2, bars: 3 });
  // the bedroom behind its own door
  k.box('matt', -1.3, 0, z - 2.9, 1.3, 0.001, z, 0x9c7852);
  for (const [x0, y0, z0, x1, y1, z1] of [[-1.35, 0, z - 2.9, -1.3, 2.7, z - 0.1], [1.3, 0, z - 2.9, 1.35, 2.7, z - 0.1], [-1.3, 0, z - 2.95, 1.3, 2.7, z - 2.9], [-1.3, 0, z - 0.1, -0.4, 2.7, z - 0.02], [0.46, 0, z - 0.1, 1.3, 2.7, z - 0.02], [-1.3, 2.69, z - 2.9, 1.3, 2.7, z]]) k.box('matt', x0, y0, z0, x1, y1, z1, 0xdcd3e0);
  k.at(0.05, z - 1.75, 0, () => { F.bed(k, 1.5, { frame: 0x6b4a3a, blanket: 0x7b5f8c }); }); k.lamp(0.1, 2.0, z - 1.2, 0xffd2a0, 5, 4);
  k.at(0.03, z - 0.0, 0, () => F.door(k, 0xf0ece2, 1.9));
  k.at(-2.05, z, 0, () => F.kitchen(k, 2.4, { front: 0x5d7a78, top: 0xe6e0d4, tiles: k.paint(640, 160, PAINT.tiles(0xf4f1e8, 0xe6e0d0, 10, '#d5cfc0'), false) }));
  k.at(-3.02, -0.95, PI / 2, () => F.fridge(k, 1.82, 0xb9bec2));
  k.at(1.95, -1.45, 0, () => F.sofa(k, 2.1, 0x7d8a86, { pillow: 0xc7803f }));
  k.at(1.95, 0.05, 0, () => { F.rug(k, k.paint(640, 420, PAINT.carpet('#7a2a2c', '#22202c', '#d8b56a'), false), 2.3, 1.5); F.table(k, 0.95, 0.5, 0.4, 0x7a5636); F.tea(k, -0.1, 0.422, 0, 3); });
  k.at(-1.9, 0.35, 0, () => { F.table(k, 1.2, 0.8, 0.75, 0xa47c54); F.salad(k, 0.2, 0.772, 0.1); F.non(k, -0.2, 0.772, 0.05); });
  for (const [x, zz, r] of [[-1.9, -0.32, 0], [-1.9, 1.02, PI], [-1.02, 0.35, -PI / 2]]) k.at(x, zz, r, () => F.chair(k, 0xa47c54, 0xc9b48e));
  k.at(W / 2 - 0.03, 0.15, -PI / 2, () => { F.tv(k, 1.1, k.paint(512, 290, pitch, false), 1.35); k.soft('wood', 0, 0.3, 0.2, 1.5, 0.34, 0.36, 0.015, 0x7a5636); k.solid(-0.75, 0, 0.75, 0.38); });
  k.at(-W / 2 + 0.001, 1.45, PI / 2, () => F.door(k, 0x8a6a4c));
  k.at(0.78, -2.0, 0, () => F.plant(k, 0.8));
  k.at(-1.9, 0.35, 0, () => F.pendant(k, 2.05, 0xffe4b8, 0xb5572e));
  k.lamp(-1.9, 1.8, 0.35, 0xffd9a8, 7, 5.5); k.lamp(2, 1.7, -1.3, 0xe2efff, 7, 5);
  return { cam: [0.15, 2.05, 5.9, 0.05, 0.95, -0.7], env: 0.42, sun: [1.8, 5, 3.6, 1.9, 0xfff0d8], floor: [-W / 2, -D / 2, W / 2, D / 2] };
};

const own: SetOf = (k) => {
  const W = 8.4, D = 5.8, H = 2.95, z = -D / 2;
  F.shell(k, W, D, H, { floor: k.paint(512, 512, PAINT.boards(0xc7a680, 8)), per: 2.4, rough: 0.35, wall: 0xf1ede5, holes: [[-0.3, 0.28, 3.7, 2.55]] });
  F.window(k, -0.3, 0.28, 3.7, 2.55, z, k.paint(1280, 720, PAINT.town(0, true), false), { bars: 4, frame: 0x2c2e31, curtain: 0xe9e4da });
  k.box('wood', -4.2, 0, z, -0.75, 2.95, z + 0.02, 0x9a7048);
  k.at(-2.5, z + 0.02, 0, () => F.kitchen(k, 3, { front: 0xf3f1ec, top: 0x2f3134, gloss: true, tiles: k.paint(768, 160, PAINT.marble(0xf0ede6), false) }));
  k.at(-2.5, -0.75, 0, () => { k.dark(0, 0, 2, 0.85, 0.55); k.solid(-1, -0.42, 1, 0.42); k.soft('satin', 0, 0.44, 0, 1.9, 0.86, 0.72, 0.015, 0x9a7048); k.soft('gloss', 0, 0.9, 0, 2.06, 0.045, 0.9, 0.012, 0xf2efe8); F.salad(k, 0.5, 0.925, 0); F.tea(k, -0.4, 0.925, 0.05, 2); });
  for (const x of [-3.1, -2.5, -1.9]) k.at(x, 0.0, 0, () => { k.rod('metal', 0, 0, 0, 0, 0.66, 0, 0.022, 0x2c2e31); k.turned('metal', 0, 0, 0, [[0, 0.016], [0.19, 0.01], [0.2, 0]], 0x2c2e31); k.soft('cloth', 0, 0.69, 0, 0.38, 0.07, 0.36, 0.03, 0xb98f5e); });
  k.at(2.0, -0.05, 0, () => F.rug(k, k.paint(512, 340, (g, w, h) => { g.fillStyle = '#d8d0c2'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,105,85,0.5)'; g.lineWidth = 3; for (let i = -h; i < w; i += 34) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); } }, false), 3, 2));
  k.at(1.55, -1.45, 0, () => F.sofa(k, 2.7, 0xb9ab97, { corner: true, pillow: 0x33586b }));
  k.at(1.6, 0.25, 0, () => { k.dark(0, 0, 1, 0.6, 0.5); k.soft('gloss', 0, 0.36, 0, 1.05, 0.04, 0.6, 0.015, 0xf2efe8); for (const s of [-0.4, 0.4]) k.box('metal', s - 0.02, 0, -0.24, s + 0.02, 0.34, 0.24, 0x2c2e31); k.soft('satin', 0.2, 0.39, 0.05, 0.26, 0.025, 0.2, 0.006, 0x7d2f38, 0, 0.3); });
  k.at(W / 2 - 0.03, 0.4, -PI / 2, () => { F.tv(k, 1.6, k.paint(640, 362, pitch, false), 1.4); k.soft('wood', 0, 0.34, 0.2, 2.2, 0.3, 0.36, 0.015, 0x9a7048); k.solid(-1.1, 0, 1.1, 0.38); });
  k.at(-W / 2 + 0.001, 1.6, PI / 2, () => F.door(k, 0x2c2e31));
  k.at(3.75, -2.3, 0, () => F.plant(k, 1.25, 0x2c2e31)); k.at(-0.55, -2.45, 0, () => F.plant(k, 0.9));
  k.at(-W / 2 + 0.02, -0.4, PI / 2, () => framed(k, 0, 1.65, 0, 1.1, 0.8, PAINT.ikat(IKAT[0]), 0x1d1d1f));
  for (const x of [-3.0, -2.0]) k.at(x, -0.75, 0, () => F.pendant(k, 2.0, 0xffe4b8, 0x1d1d1f));
  k.lamp(-2.5, 1.8, -0.75, 0xffdcae, 8, 6); k.lamp(1.8, 1.9, -1.6, 0xe6f1ff, 11, 7);
  return { cam: [0.2, 2.1, 6.9, 0.1, 1.0, -0.8], env: 0.5, sun: [2, 5, 3.4, 2.1, 0xfff2dc], floor: [-W / 2, -D / 2, W / 2, D / 2] };
};

const house: SetOf = (k) => {
  const W = 11.5, D = 7.4, H = 3.7, z = -D / 2;
  F.shell(k, W, D, H, { floor: k.paint(1024, 1024, PAINT.marble(0xe9e3d8)), per: 1.5, rough: 0.12, wall: 0xf4efe6, skirt: 0xd8b98a, holes: [[-3.4, 0.06, 5.2, 3.3]] });
  F.window(k, -3.4, 0.06, 5.2, 3.3, z, k.paint(2048, 900, PAINT.town(1, true), false), { bars: 6, frame: 0x24211e, curtain: 0x8c7a5e, sill: false, dim: 1.15 });
  k.at(1.4, -0.4, 0, () => { F.rug(k, k.paint(1024, 640, PAINT.carpet('#23344f', '#151a26', '#d9b56a'), false), 4.4, 2.8); });
  k.at(0.9, -1.75, 0, () => F.sofa(k, 3.2, 0xe6ddcc, { corner: true, pillow: 0xb0863c }));
  k.at(1.0, 0.15, 0, () => { k.dark(0, 0, 1.4, 0.8, 0.5); k.soft('gloss', 0, 0.38, 0, 1.4, 0.05, 0.8, 0.02, 0x1b1a19); for (const x of [-0.5, 0.5]) k.turned('chrome', x, 0, 0, [[0, 0], [0.16, 0], [0.05, 0.05], [0.05, 0.3], [0.16, 0.355]], 0xd9b56a); F.tea(k, -0.2, 0.406, 0, 3); F.bowl(k, 0.35, 0.406, 0.1, 0.13, 0xd9b56a, 0xc7402e); });
  k.at(4.35, 0.5, -PI / 2, () => { k.soft('gloss', 0, 1.6, -1.28, 2.9, 1.9, 0.12, 0.02, 0x24211e); k.at(0, -1.2, 0, () => F.tv(k, 2.3, k.paint(768, 434, pitch, false), 1.65)); });
  // the island and a table for ten
  k.at(-3.9, -1.6, 0, () => { k.dark(0, 0, 2.6, 1.1, 0.5); k.solid(-1.3, -0.55, 1.3, 0.55); k.soft('gloss', 0, 0.46, 0, 2.5, 0.9, 1, 0.02, 0x2b2824); k.soft('gloss', 0, 0.94, 0, 2.7, 0.06, 1.15, 0.015, 0xf2ece0); F.salad(k, 0.6, 0.972, 0.1); F.plov(k, -0.3, 0.972, 0.05, 0.24); });
  for (const x of [-4.7, -3.9, -3.1]) k.at(x, -0.72, 0, () => { k.rod('chrome', 0, 0, 0, 0, 0.68, 0, 0.024, 0xd9b56a); k.turned('chrome', 0, 0, 0, [[0, 0.016], [0.2, 0.01], [0.21, 0]], 0xd9b56a); k.soft('cloth', 0, 0.72, 0, 0.42, 0.08, 0.4, 0.035, 0x5a2f34); });
  // a chandelier like a golden rain
  k.at(1.2, -0.2, 0, () => { k.turned('chrome', 0, 3.62, 0, [[0, 0], [0.4, 0], [0.42, 0.06], [0, 0.07]], 0xd9b56a); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 0.05 + 0.36 * Math.sqrt(i / 46), y = 2.35 + r * 1.3 + (i % 5) * 0.06; k.rod('chrome', Math.cos(a) * r, 3.62, Math.sin(a) * r, Math.cos(a) * r, y, Math.sin(a) * r, 0.0022, 0xd9b56a, 0.0022, 4); k.ball('glow', Math.cos(a) * r, y, Math.sin(a) * r, 0.026, 0xffe6b8); } });
  for (const x of [-5.3, 5.35]) k.turned('gloss', x, 0, z + 0.45, [[0, 0], [0.34, 0], [0.34, 0.1], [0.25, 0.16], [0.23, 3.4], [0.33, 3.5], [0.33, H], [0, H]], 0xf0e8da, 32);
  k.at(-W / 2 + 0.02, 0.6, PI / 2, () => framed(k, 0, 1.8, 0, 1.7, 1.15, PAINT.ikat(IKAT[2]), 0xc9a15a));
  k.at(-W / 2 + 0.001, 2.45, PI / 2, () => F.door(k, 0x3a2a20));
  k.at(4.9, 1.9, 0, () => F.plant(k, 1.5, 0xd9b56a)); k.at(-2.3, -3.2, 0, () => F.plant(k, 1.3, 0xd9b56a));
  k.lamp(1.2, 2.5, -0.2, 0xffd9a0, 26, 9); k.lamp(-3.9, 2.3, -1.2, 0xffd9a0, 14, 7); k.lamp(3.8, 1.8, 1.4, 0xffc890, 8, 6);
  return { cam: [0.3, 2.3, 8.9, 0.2, 1.15, -0.9], env: 0.36, sun: [2.4, 5, 3, 1.1, 0xffdcb4], floor: [-W / 2, -D / 2, W / 2, D / 2], back: 0x0d0b0a };
};

const bank: SetOf = (k) => {
  const W = 8, D = 6, H = 3.2, z = -D / 2;
  F.shell(k, W, D, H, { floor: k.paint(512, 512, PAINT.tiles(0xe2e0da, 0xd6d3cb, 3, '#b9b5ac')), per: 2.4, rough: 0.16, wall: 0xf3f4f2, skirt: 0x20695c, holes: [], door: 0x2b7a6c });
  k.box('satin', -4, 0, z, 4, 3.2, z + 0.03, 0x1f6b5d); k.box('satin', -4, 2.2, z + 0.03, 4, 2.24, z + 0.05, 0xd9b56a);
  k.pic(k.paint(1024, 200, (g, w, h) => { words(g, 'BANK', w / 2, h / 2, 170, '#f6f1e2', 900); }, false), -1.5, 2.66, z + 0.04, 2.7, 0.53, { clear: true });
  k.pic(k.paint(700, 460, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#1b8a72'); q.addColorStop(1, '#0f4f45'); g.fillStyle = q; g.fillRect(0, 0, w, h); words(g, 'IPOTEKA', w / 2, h * 0.24, 92, '#fff', 900); words(g, '15 yil', w / 2, h * 0.52, 110, '#ffd873', 900); words(g, 'boshlang‘ich to‘lov 20%', w / 2, h * 0.8, 46, '#e6fff6', 700); }, false), 2.35, 1.7, z + 0.05, 1.75, 1.15, { glow: true, dim: 0.95 });
  // the counter, with glass, and a clerk's desk in front
  k.at(-1.5, -1.55, 0, () => {
    k.dark(0, 0, 3.6, 0.8, 0.6); k.solid(-1.8, -0.5, 1.8, 0.45);
    k.soft('satin', 0, 0.52, 0.28, 3.6, 1.04, 0.08, 0.015, 0xf2f1ec); k.box('satin', -1.8, 0.62, 0.322, 1.8, 0.7, 0.326, 0x1f6b5d); k.soft('wood', 0, 1.05, 0.12, 3.7, 0.045, 0.62, 0.012, 0xa9835a);
    k.at(0.4, -0.35, 0, () => { k.soft('satin', -0.5, 1.02, 0.1, 0.5, 0.32, 0.03, 0.01, 0x17181b, 0, PI - 0.4); });
    for (const x of [-1.8, -0.6, 0.6, 1.8]) k.rod('metal', x, 1.06, 0.3, x, 2.0, 0.3, 0.014, 0xc9ccce);
    k.box('glass', -1.8, 1.22, 0.29, 1.8, 1.98, 0.3, 0xcfe9e2);
    k.soft('satin', 0.9, 1.085, 0.2, 0.22, 0.012, 0.3, 0.003, 0xfbfaf5, 0, 0.1); k.rod('gloss', 1.12, 1.08, 0.1, 1.12, 1.08, 0.26, 0.005, 0x1f4f9c);
  });
  // posts and a rope, chairs that nobody leaves, the machine with the numbers
  const post = (x: number, zz: number): void => { k.turned('chrome', x, 0, zz, [[0, 0], [0.15, 0], [0.15, 0.02], [0.02, 0.05], [0.02, 0.92], [0.035, 0.95], [0, 0.98]], 0xd9b56a); };
  for (const x of [0.75, 1.75, 2.75]) post(x, -0.2);
  for (const x of [0.75, 1.75]) for (let i = 0; i < 8; i++) { const f = (q: number) => 0.86 - 0.16 * Math.sin((q / 8) * PI); k.rod('cloth', x + i / 8, f(i), -0.2, x + (i + 1) / 8, f(i + 1), -0.2, 0.016, 0x8f1f2c); }
  k.at(3.45, 1.0, -PI / 2, () => { for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.6; k.soft('satin', x, 0.45, 0, 0.52, 0.05, 0.46, 0.02, 0x20695c); k.soft('satin', x, 0.74, -0.24, 0.52, 0.5, 0.05, 0.02, 0x20695c, -0.14); k.solid(x - 0.27, -0.27, x + 0.27, 0.24); } k.box('metal', -0.95, 0.38, -0.05, 0.95, 0.42, 0.05, 0x9a9da1); for (const x of [-0.8, 0.8]) k.box('metal', x - 0.03, 0, -0.2, x + 0.03, 0.4, 0.2, 0x9a9da1); k.dark(0, 0, 1.8, 0.5, 0.5); });
  k.at(-3.5, 0.9, PI / 2, () => { k.dark(0, 0, 0.5, 0.45, 0.5); k.solid(-0.25, -0.2, 0.25, 0.2); k.soft('satin', 0, 0.7, 0, 0.48, 1.4, 0.4, 0.03, 0xf2f1ec); k.pic(k.paint(256, 300, (g, w, h) => { g.fillStyle = '#0f4f45'; g.fillRect(0, 0, w, h); words(g, 'Navbat', w / 2, 60, 44, '#fff', 800); words(g, 'B 247', w / 2, 170, 74, '#ffd873', 900); words(g, 'kutish: abadiy', w / 2, 260, 28, '#d8f3ea', 600); }, false), 0, 1.12, 0.202, 0.34, 0.4, { glow: true, dim: 0.9 }); });
  k.soft('gloss', 2.35, 2.72, z + 0.16, 1.05, 0.3, 0.24, 0.05, 0xf8f8f6); k.box('satin', 1.95, 2.58, z + 0.24, 2.75, 2.6, z + 0.285, 0x3a3d40);
  k.at(-3.55, -1.0, 0, () => F.plant(k, 1.2)); k.at(3.6, -2.4, 0, () => F.plant(k, 1.1));
  k.at(-W / 2 + 0.02, 2.0, PI / 2, () => framed(k, 0, 1.7, 0, 1.2, 0.8, PAINT.town(0, true), 0xd9b56a));
  for (const x of [-2, 0, 2]) { k.box('glow', x - 0.45, 3.185, -0.6, x + 0.45, 3.19, -0.3, 0xffffff); }
  k.lamp(-1.5, 2.7, -0.4, 0xf4fbff, 13, 7); k.lamp(2.2, 2.7, 0.3, 0xf4fbff, 11, 7);
  return { cam: [0.2, 2.1, 6.6, -0.1, 1.15, -0.8], env: 0.5, sun: [1.6, 5, 3.6, 1.7, 0xffffff], floor: [-W / 2, -D / 2, W / 2, D / 2] };
};

const office: SetOf = (k) => {
  const W = 9.4, D = 6.4, H = 3.1, z = -D / 2;
  F.shell(k, W, D, H, { floor: k.paint(512, 512, PAINT.tiles(0xcfcdc8, 0xc6c4bf, 2, '#a8a6a0')), per: 2, rough: 0.25, wall: 0xf6f5f2, skirt: 0xe52a2f, holes: [[2.2, 0.9, 4.3, 2.4]], door: 0xd9322f });
  F.window(k, 2.2, 0.9, 4.3, 2.4, z, k.paint(1024, 720, PAINT.town(0), false), { bars: 3 });
  k.box('satin', -2.35, 0, z, 1.75, H, z + 0.03, 0xffffff); k.box('satin', -2.35, 0.32, z + 0.03, 1.75, 0.4, z + 0.045, 0xe52a2f);
  k.pic(k.paint(1400, 250, PAINT.fargo(), false), -0.3, 2.28, z + 0.05, 2.9, 0.52, { clear: true, rough: 0.4 });
  k.pic(k.paint(900, 90, (g, w, h) => words(g, 'Tez. Ishonchli. Har bir eshikkacha.', w / 2, h / 2, 46, '#55585c', 700), false), -0.3, 1.86, z + 0.05, 2.6, 0.26, { clear: true });
  // the director's desk, with tea before everything else
  k.at(-0.3, -1.45, 0, () => {
    F.desk(k, 2.1, 0xb98f5e); F.tea(k, 0.32, 0.762, 0.02, 3); k.soft('satin', 0.78, 0.766, 0.12, 0.21, 0.01, 0.3, 0.002, 0xfdfcf8, 0, 0.12); k.soft('satin', 0.8, 0.774, 0.1, 0.21, 0.008, 0.3, 0.002, 0xf7f5ee, 0, -0.06); k.rod('gloss', 0.66, 0.78, 0.02, 0.72, 0.78, 0.16, 0.005, 0x1f4f9c);
    k.rod('chrome', 0.93, 0.76, -0.2, 0.93, 1.08, -0.2, 0.005, 0xd9b56a); for (const [y, c] of [[1.04, 0x2a9fd0], [1.0, 0xf6f6f4], [0.96, 0x2fa04a]]) k.box('cloth', 0.935, y - 0.018, -0.203, 1.09, y + 0.018, -0.197, c);
    F.bowl(k, -0.05, 0.762, 0.18, 0.09, 0xf4f1e8, 0xb98f3a);
  });
  k.at(-0.3, -2.25, 0, () => { k.soft('cloth', 0, 0.5, 0, 0.56, 0.1, 0.52, 0.04, 0x24262a); k.soft('cloth', 0, 0.98, -0.27, 0.54, 0.82, 0.1, 0.045, 0x24262a, -0.1); k.rod('metal', 0, 0.08, 0, 0, 0.46, 0, 0.028, 0x9a9da1); for (let i = 0; i < 5; i++) { const a = (i * 2 * PI) / 5; k.rod('metal', 0, 0.09, 0, Math.cos(a) * 0.28, 0.05, Math.sin(a) * 0.28, 0.018, 0x3a3d40); } });
  for (const x of [-1.05, 0.55]) k.at(x, -0.4, PI, () => F.chair(k, 0x3a3d40, 0xe52a2f));
  // parcels on their way
  k.at(-W / 2 + 0.32, -0.9, PI / 2, () => F.parcels(k, 3.4, 2.3, 4)); k.at(-3.25, z + 0.32, 0, () => F.parcels(k, 1.7, 2.3, 4));
  k.at(-3.35, 1.65, 0.3, () => { k.dark(0, 0, 0.9, 0.6, 0.5); k.soft('satin', 0, 0.16, 0, 0.95, 0.05, 0.6, 0.02, 0x2f5f9c); for (const x of [-0.38, 0.38]) for (const y of [-0.22, 0.22]) k.ball('matt', x, 0.07, y, 0.065, 0x1b1c1e); k.rod('metal', -0.45, 0.18, -0.25, -0.62, 1.0, -0.25, 0.015, 0x9a9da1); k.rod('metal', -0.45, 0.18, 0.25, -0.62, 1.0, 0.25, 0.015, 0x9a9da1); k.rod('metal', -0.62, 1.0, -0.25, -0.62, 1.0, 0.25, 0.015, 0x9a9da1); for (const [x, y, q, w, h, d] of [[-0.15, 0.34, 0, 0.5, 0.3, 0.42], [0.25, 0.3, 0.02, 0.26, 0.22, 0.34], [-0.1, 0.6, 0, 0.36, 0.22, 0.3]]) { k.soft('matt', x, y, q, w, h, d, 0.006, 0xc59a63); k.box('satin', x - 0.03, y - h / 2, q - d / 2 - 0.002, x + 0.03, y + h / 2 + 0.002, q + d / 2 + 0.002, 0xe52a2f); } k.solid(-0.5, -0.3, 0.5, 0.3); });
  // the developer's corner: two screens and no daylight
  k.at(3.3, -0.55, -PI / 2, () => {
    F.desk(k, 1.9, 0x3a3d42, false);
    const code = k.paint(512, 300, (g, w, h) => { g.fillStyle = '#12151c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 20; i++) { let x = 14 + ((i * 7) % 4) * 14; for (let j = 0; j < 5; j++) { const l = 14 + ((i * 31 + j * 47) % 70); g.fillStyle = ['#7fd1ff', '#ffb86b', '#9be28a', '#d6d9e0', '#e98ad0'][(i + j * 3) % 5]; g.fillRect(x, 12 + i * 14, l, 6); x += l + 8; } } }, false);
    for (const [x, r] of [[-0.42, 0.22], [0.42, -0.22]]) { k.at(x, -0.16, r, () => { k.soft('gloss', 0, 1.08, 0, 0.78, 0.46, 0.03, 0.008, 0x0f1013); k.pic(code, 0, 1.08, 0.016, 0.74, 0.42, { glow: true, dim: 0.9 }); k.rod('metal', 0, 0.76, -0.03, 0, 0.9, -0.03, 0.02, 0x9a9da1); }); }
    k.soft('satin', 0, 0.772, 0.17, 0.44, 0.02, 0.15, 0.006, 0xe8e8e6); k.turned('gloss', 0.62, 0.762, 0.12, [[0, 0], [0.036, 0], [0.04, 0.09], [0.036, 0.09], [0.033, 0.01], [0, 0.01]], 0xe52a2f, 18); k.soft('gloss', -0.7, 0.8, 0.12, 0.16, 0.07, 0.12, 0.02, 0xd8a03a, 0.1, 0.5);
  });
  // a map of the country with a pin for every city
  k.at(W / 2 - 0.02, 1.7, -PI / 2, () => framed(k, 0, 1.75, 0, 1.7, 1.1, (g, w, h) => {
    g.fillStyle = '#eef3f6'; g.fillRect(0, 0, w, h);
    const p = [[0.03, 0.2], [0.17, 0.08], [0.3, 0.2], [0.42, 0.3], [0.52, 0.34], [0.6, 0.46], [0.7, 0.42], [0.76, 0.3], [0.85, 0.36], [0.97, 0.42], [0.92, 0.5], [0.8, 0.5], [0.72, 0.58], [0.66, 0.7], [0.68, 0.9], [0.58, 0.88], [0.5, 0.66], [0.36, 0.6], [0.26, 0.48], [0.16, 0.42], [0.06, 0.46]];
    g.fillStyle = '#fff'; g.strokeStyle = '#e52a2f'; g.lineWidth = 5; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h))); g.closePath(); g.fill(); g.stroke();
    for (const [x, y] of [[0.12, 0.3], [0.2, 0.36], [0.4, 0.48], [0.47, 0.56], [0.55, 0.6], [0.58, 0.76], [0.64, 0.84], [0.66, 0.54], [0.75, 0.4], [0.86, 0.44], [0.92, 0.46]]) { g.fillStyle = '#e52a2f'; g.beginPath(); g.arc(x * w, y * h, 8, 0, 7); g.fill(); }
    words(g, '120 shahar', w * 0.24, h * 0.8, 44, '#1d1d1f', 900);
  }));
  k.at(1.95, -2.7, 0, () => F.plant(k, 1.1, 0xe9e9e6)); k.at(4.2, 2.3, 0, () => F.plant(k, 0.8, 0xe9e9e6));
  k.at(4.35, -2.85, -0.6, () => { k.turned('satin', 0, 0, 0, [[0, 0], [0.17, 0], [0.17, 0.95], [0.15, 1.0], [0, 1.0]], 0xf2f2f0); k.turned('gloss', 0, 1.0, 0, [[0.05, 0], [0.14, 0.06], [0.14, 0.32], [0, 0.36]], 0x8fc3e6); k.dark(0, 0, 0.35, 0.35, 0.5); });
  for (const x of [-2.4, 0, 2.4]) k.box('glow', x - 0.6, H - 0.012, -0.5, x + 0.6, H - 0.008, -0.2, 0xffffff);
  k.lamp(-0.3, 2.6, -0.6, 0xfff6ea, 14, 7.5); k.lamp(3.2, 2.5, -0.2, 0xf0f6ff, 9, 6); k.lamp(-3.4, 2.5, 0, 0xfff6ea, 9, 6);
  return { cam: [0.2, 2.15, 7.0, 0, 1.1, -0.9], env: 0.5, sun: [1.8, 5, 3.6, 1.8, 0xfffaf0], floor: [-W / 2, -D / 2, W / 2, D / 2] };
};

/** The teahouse at noon: fire under the pot, smoke over the skewers, and nobody in the queue. */
const choyxona: SetOf = (k) => {
  const pave = k.paint(512, 512, (g, w, h) => { g.fillStyle = '#8f8a80'; g.fillRect(0, 0, w, h); const n = 8, s = w / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = 168 + ((x * 37 + y * 91) % 34); g.fillStyle = `rgb(${v},${v - 8},${v - 22})`; g.fillRect(x * s + 1.5 + (y % 2 ? s / 2 : 0) - (x === n - 1 && y % 2 ? w : 0), y * s + 1.5, s - 3, s - 3); if (x === n - 1 && y % 2) g.fillRect(x * s + 1.5 + s / 2, y * s + 1.5, s - 3, s - 3); } });
  k.stuff('floor', new THREE.MeshStandardMaterial({ map: pave, roughness: 0.9, vertexColors: true }), 2.4, false);
  k.stuff('silkA', new THREE.MeshStandardMaterial({ map: k.paint(256, 256, PAINT.ikat(IKAT[0])), roughness: 0.75, vertexColors: true }), 0.8);
  k.stuff('silkB', new THREE.MeshStandardMaterial({ map: k.paint(256, 256, PAINT.ikat(IKAT[1])), roughness: 0.75, vertexColors: true }), 0.8);
  k.stuff('majolica', new THREE.MeshStandardMaterial({ map: k.paint(512, 512, PAINT.majolica), roughness: 0.25, vertexColors: true }), 1.2);
  k.box('floor', -14, -0.1, -9, 14, 0, 12, 0xffffff);
  // a clay wall with a tiled top round the yard, pots of basil and roses along it
  k.stuff('clay', new THREE.MeshStandardMaterial({ map: k.paint(256, 256, (g, w, h) => { g.fillStyle = '#c9ab7d'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${i % 2 ? '120,90,50' : '240,220,180'},${0.05 + (i % 5) * 0.02})`; g.fillRect((i * 97) % w, (i * 57) % h, 3 + (i % 9), 2 + (i % 4)); } }), roughness: 1, vertexColors: true }), 1.6);
  for (const [a, b, c, d] of [[-11.6, -7.6, -11.2, 9.6], [11.2, -7.6, 11.6, 9.6], [-11.6, 9.2, 11.6, 9.6], [-11.6, -7.6, -8, -7.2], [8, -7.6, 11.6, -7.2]]) { k.box('clay', a, 0, b, c, 2.15, d, 0xffffff); k.box('wood', a - 0.08, 2.15, b - 0.08, c + 0.08, 2.27, d + 0.08, 0x8a4a34); }
  for (let i = 0; i < 26; i++) {
    const side = i % 3, u = (Math.floor(i / 3) - 4) * 1.9 + 0.4, x = side === 0 ? -10.85 : side === 1 ? 10.85 : u, z = side < 2 ? u * 0.85 + 0.8 : 8.85, r = 0.16 + (i % 3) * 0.03;
    k.turned('brick', x, 0, z, [[0, 0], [r * 0.75, 0], [r, 0.26], [r * 1.12, 0.28], [r * 1.05, 0.3], [0, 0.26]], 0xd98a5a, 16);
    for (let j = 0; j < (k.few ? 7 : 14); j++) { const a = j * 2.4, q = 0.17 * Math.sqrt(k.rnd()); k.ball('matt', x + Math.cos(a) * q, 0.36 + k.rnd() * 0.26, z + Math.sin(a) * q, 0.075 + k.rnd() * 0.03, j % 5 === 4 ? [0xd8324a, 0xf0c040, 0xf2f0ea][i % 3] : shade(0x4f7f34, 0.75 + k.rnd() * 0.5), 0.8); }
  }
  // the house: brick, carved posts, blue tiles, arches with the kitchen's dark behind them
  k.box('brick', -8, 0, -7.4, 8, 4.4, -6.2, 0xffffff); k.box('majolica', -8, 3.55, -6.2, 8, 4.15, -6.16, 0xffffff); k.box('wood', -8.3, 4.4, -7.4, 8.3, 4.6, -5.6, 0x6b4427); k.box('majolica', -8, 0, -6.2, 8, 0.55, -6.15, 0xffffff);
  for (const x of [-6.2, -3.4, 3.4, 6.2]) { k.box('matt', x - 0.75, 0.55, -6.21, x + 0.75, 2.5, -6.18, 0x1a1512); k.soft('matt', x, 2.5, -6.2, 1.5, 0.9, 0.05, 0.02, 0x1a1512); for (const s of [-0.38, 0.38]) k.box('glow', x + s - 0.32, 0.75, -6.175, x + s + 0.32, 2.45, -6.17, 0x7a4a1e); for (const s of [-0.75, 0, 0.75]) k.box('wood', x + s - 0.035, 0.55, -6.18, x + s + 0.035, 2.9, -6.13, 0x7a4f2c); }
  k.at(0, -6.2, 0, () => F.door(k, 0x7a4f2c));
  k.box('satin', -2.3, 2.6, -6.2, 2.3, 3.4, -6.08, 0x14463f); k.pic(k.paint(1200, 200, (g, w, h) => words(g, 'CHOYXONA', w / 2, h / 2 + 6, 150, '#ffe3a0', 900), false), 0, 3.0, -6.07, 4.2, 0.7, { clear: true, glow: true });
  // a pergola with vines
  for (const x of [-5.4, -1.9, 1.9, 5.4]) for (const z of [-4.6, 1.3]) { k.soft('wood', x, 0.12, z, 0.34, 0.24, 0.34, 0.02, 0xcbbfa8); k.turned('wood', x, 0.24, z, [[0.13, 0], [0.09, 0.12], [0.115, 0.6], [0.075, 1.1], [0.07, 2.5], [0.13, 2.72], [0.13, 2.8]], 0x7a4f2c, 18); }
  for (const z of [-4.6, 1.3]) k.box('wood', -5.8, 3.04, z - 0.09, 5.8, 3.24, z + 0.09, 0x6b4427);
  for (let x = -5.6; x <= 5.61; x += 0.7) k.box('wood', x - 0.045, 3.24, -5.0, x + 0.045, 3.36, 1.75, 0x7a4f2c);
  vine(k);
  // the kazan on its fire
  k.at(-4.0, -3.1, 0.25, () => {
    k.dark(0, 0, 1.6, 1.6, 0.6); k.solid(-0.75, -0.75, 0.75, 0.75);
    k.turned('brick', 0, 0, 0, [[0.74, 0], [0.74, 0.62], [0.68, 0.68], [0.56, 0.68]], 0xffffff, 32); k.box('matt', -0.22, 0.04, 0.6, 0.22, 0.34, 0.755, 0x14100d);
    for (let i = 0; i < 5; i++) k.ball('glow', -0.12 + i * 0.06, 0.08 + (i % 2) * 0.03, 0.7, 0.04, [0xff7a1e, 0xffc04a, 0xff5a10][i % 3]);
    k.turned('metal', 0, 0.42, 0, [[0, 0], [0.3, 0.05], [0.54, 0.25], [0.62, 0.46], [0.65, 0.47], [0.62, 0.48], [0.5, 0.26], [0, 0.1]], 0x3a3836, 40);
    k.turned('matt', 0, 0.42, 0, [[0, 0.52], [0.24, 0.47], [0.42, 0.38], [0.56, 0.3]], 0xd8a648, 30);
    for (let i = 0; i < 260; i++) { const a = i * 2.4, q = 0.54 * Math.sqrt(k.rnd()), h = 0.42 + 0.53 - 0.23 * (q / 0.56) ** 1.5; k.ball('matt', Math.cos(a) * q, h, Math.sin(a) * q, 0.015, i % 4 ? 0xe9bf62 : 0xd9761f, 0.6, 1.5); }
    for (let i = 0; i < 16; i++) { const a = i * 0.9, q = 0.32 * k.rnd(); k.soft('satin', Math.cos(a) * q, 0.96 - q * 0.22, Math.sin(a) * q, 0.09, 0.05, 0.07, 0.015, shade(0x6b3a22, 0.85 + k.rnd() * 0.4), k.rnd(), k.rnd() * 3); }
    for (const s of [-1, 1]) k.rod('metal', s * 0.62, 0.9, -0.1, s * 0.62, 0.9, 0.1, 0.02, 0x3a3836);
    k.steam(0, 1.0, 0, 0.4, 1.5, 0xffffff, 0.2); const fire = k.lamp(0, 0.3, 0.95, 0xff8a3a, 3, 3); k.moving.push((t) => { fire.intensity = 2.6 + Math.sin(t * 13) * 0.5 + Math.sin(t * 29) * 0.4; });
  });
  // the grill
  k.at(4.35, -3.2, -0.3, () => {
    k.dark(0, 0, 1.9, 0.5, 0.6); k.solid(-0.95, -0.25, 0.95, 0.25);
    k.box('metal', -0.95, 0.72, -0.2, 0.95, 0.9, -0.17, 0x33312f); k.box('metal', -0.95, 0.72, 0.17, 0.95, 0.9, 0.2, 0x33312f); k.box('metal', -0.95, 0.7, -0.2, 0.95, 0.73, 0.2, 0x33312f); for (const x of [-0.95, 0.92]) k.box('metal', x, 0.72, -0.2, x + 0.03, 0.9, 0.2, 0x33312f);
    for (const x of [-0.85, 0.85]) for (const z of [-0.16, 0.16]) k.rod('metal', x, 0, z, x, 0.72, z, 0.018, 0x33312f);
    for (let i = 0; i < 90; i++) k.ball(i % 3 ? 'matt' : 'glow', -0.88 + k.rnd() * 1.76, 0.77 + k.rnd() * 0.03, -0.13 + k.rnd() * 0.26, 0.03, i % 3 ? 0x2a2624 : [0xff6a1a, 0xffa030, 0xd8400c][i % 9 / 3 | 0]);
    for (let i = 0; i < 14; i++) { const x = -0.86 + i * 0.13; k.box('chrome', x - 0.004, 0.912, -0.34, x + 0.004, 0.916, 0.42, 0xc9ccce); for (let j = 0; j < 5; j++) k.soft('satin', x, 0.92, -0.14 + j * 0.068, 0.045, 0.036, 0.056, 0.012, j % 2 && i % 3 === 0 ? 0xf0dfc0 : shade(0x8a4426, 0.8 + k.rnd() * 0.45)); }
    k.steam(0, 0.95, 0, 0.55, 1.9, 0xd8d8d8, 0.2, k.few ? 9 : 20);
  });
  // the counter everybody wants to be at
  k.at(0.0, -2.9, 0, () => {
    k.dark(0, 0, 2.3, 0.9, 0.6); k.solid(-1.15, -0.42, 1.15, 0.42);
    k.soft('wood', 0, 0.45, 0, 2.2, 0.88, 0.78, 0.02, 0x7a4f2c); k.box('majolica', -1.08, 0.12, 0.39, 1.08, 0.78, 0.4, 0xffffff); k.soft('gloss', 0, 0.91, 0, 2.36, 0.05, 0.92, 0.014, 0xe9e3d6);
    k.turned('satin', -0.62, 0.935, 0, [[0, 0.01], [0.24, 0], [0.27, 0.04], [0.27, 0.34], [0.25, 0.34], [0.25, 0.05], [0, 0.03]], 0xc3c6c8, 34); k.turned('satin', -0.62, 0.935, 0, [[0, 0.27], [0.25, 0.26]], 0xa8401e, 26); for (let i = 0; i < 40; i++) { const a = i * 2.4, q = 0.23 * Math.sqrt(k.rnd()); k.soft('satin', -0.62 + Math.cos(a) * q, 1.205, Math.sin(a) * q, 0.04, 0.012, 0.025, 0.005, [0xd8542a, 0x6a9a3a, 0xe0a04a, 0x8a3a20][i % 4], 0, k.rnd() * 3); }
    k.steam(-0.62, 1.25, 0, 0.24, 1.1, 0xffffff, 0.22);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.turned('gloss', 0.95, 0.935 + i * 0.03, -0.24 + j * 0.23, [[0, 0.004], [0.05, 0], [0.1, 0.05], [0.096, 0.05], [0, 0.012]], j % 2 ? 0x2c62b8 : 0xf4f1e8, 18);
    for (let i = 0; i < 3; i++) lagmon(k, 0.12 + (i % 2) * 0.28, 0.935, -0.2 + i * 0.2);
  });
  // where one sits with friends
  k.at(-3.75, 0.05, 0.0, () => F.tapchan(k, 'silkA', { w: 2.8 })); k.at(3.95, 0.1, 0, () => F.tapchan(k, 'silkB', { w: 2.8 }));
  // lanterns, melons, a samovar
  for (const [x, z] of [[-3.6, -1.6], [0, -1.6], [3.6, -1.6]]) { k.rod('matt', x, 2.72, z, x, 3.24, z, 0.006, 0x222222); k.turned('chrome', x, 2.42, z, [[0, 0], [0.05, 0.02], [0.13, 0.12], [0.12, 0.22], [0.04, 0.3], [0, 0.32]], 0xc98f3a, 8); k.ball('glow', x, 2.55, z, 0.05, 0xffe0a0); }
  k.at(6.6, -4.6, 0, () => { for (const [x, z, y, r] of [[0, 0, 0, 0.17], [0.34, 0.06, 0, 0.16], [0.15, 0.3, 0, 0.18], [0.17, 0.12, 0.25, 0.16], [-0.3, 0.2, 0, 0.15]]) k.ball(y ? 'satin' : 'gloss', x, y + r, z, r, y ? 0xe5b93a : 0x2f6a2e, 0.94); k.dark(0.1, 0.12, 1, 0.8, 0.5); });
  trees(k);
  return { cam: [0.4, 2.35, 7.2, 0, 1.15, -2.2], env: 0.8, sun: [3.6, 6.2, 4.4, 3.2, 0xfff0d4], floor: [-8, -5.6, 8, 5], sky: true, ground: () => 0 };
};

function lagmon(k: Kit, x: number, y: number, z: number): void {
  F.bowl(k, x, y, z, 0.115, 0x2c62b8, 0xb8532a);
  for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 0.03 + (i % 3) * 0.017; k.rod('satin', x + Math.cos(a) * r, y + 0.066, z + Math.sin(a) * r, x + Math.cos(a + 1.6) * r * 1.5, y + 0.068 + (i % 2) * 0.006, z + Math.sin(a + 1.6) * r * 1.5, 0.006, 0xf0dca8, 0.006, 6); }
  for (let i = 0; i < 8; i++) { const a = i * 2.4, r = 0.055 * Math.sqrt((i + 1) / 8); k.soft('satin', x + Math.cos(a) * r, y + 0.076, z + Math.sin(a) * r, 0.026, 0.012, 0.018, 0.004, [0x7a3a20, 0x4f8a3a, 0xd8401e][i % 3], 0, a); }
}

/** Leaves over the beams: cards with a painted sprig on them. */
function vine(k: Kit): void {
  const leaf = k.paint(256, 256, (g) => { g.clearRect(0, 0, 256, 256); for (let i = 0; i < 26; i++) { const x = 28 + ((i * 71) % 200), y = 28 + ((i * 113) % 200), r = 16 + (i % 4) * 5; g.save(); g.translate(x, y); g.rotate(i * 1.3); g.fillStyle = ['#3f6f2a', '#5a8a34', '#74a443', '#4d7c2e'][i % 4]; g.beginPath(); for (let j = 0; j < 10; j++) { const a = (j * PI) / 5, q = j % 2 ? r * 0.62 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill(); g.strokeStyle = 'rgba(210,230,150,0.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-r * 0.7, 0); g.lineTo(r * 0.7, 0); g.stroke(); g.restore(); } }, false);
  const m = new THREE.MeshStandardMaterial({ map: leaf, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7 }), n = k.few ? 110 : 260, q = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.95, 0.95), m, n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) { const x = -5.7 + k.rnd() * 11.4, low = k.rnd() < 0.16 && Math.abs(x) > 2.5; o.position.set(x, low ? 2.95 - k.rnd() * 0.5 : 3.36 + k.rnd() * 0.22, low ? (k.rnd() < 0.5 ? 1.5 : -4.8) + k.rnd() * 0.2 : -5 + k.rnd() * 6.8); o.rotation.set(low ? k.rnd() * 0.6 : -PI / 2 + (k.rnd() - 0.5) * 0.9, k.rnd() * 6, k.rnd() * 6); o.updateMatrix(); q.setMatrixAt(i, o.matrix); }
  q.castShadow = q.receiveShadow = true;
  k.root.add(q);
  k.moving.push((t) => { q.position.x = Math.sin(t * 0.7) * 0.012; });
}

/** Real trees behind the wall, when there are any. */
function trees(k: Kit): void {
  if (!hasTrees()) return;
  for (const [x, z, kind, s] of [[-9.5, -5.5, 3, 1.1], [9.8, -5, 0, 1], [-10.5, 2, 0, 0.95], [11, 2.5, 3, 1], [-4, -11, 1, 1.2], [4.5, -11.5, 1, 1.25], [0.5, -12, 0, 1.2], [-6, 13, 0, 1.05], [0.5, 14, 3, 1.1], [7, 12.8, 1, 1.15], [-14, -1.5, 1, 1.2], [14.5, -1, 1, 1.1], [-14.5, 8, 3, 1], [15, 8.5, 0, 1]]) {
    const m = new THREE.Mesh(treeGeometry(kind, k.few), treeMaterial(!k.few));
    m.position.set(x, 0, z); m.rotation.y = x * 1.7; m.scale.setScalar(s); m.castShadow = true; m.customDepthMaterial = treeDepth();
    k.root.add(m);
  }
}

/** Inside the car, seen from the dashboard: for telephone calls, and at night for a film. The driver sits at the origin. */
const inside = (night: boolean): SetOf => (k) => {
  const cloth = 0x53565c, dark = 0x26282c, trim = 0xc9c5bb;
  for (const x of [0, -0.74]) k.at(x, 0, 0, () => {
    k.soft('cloth', 0, 0.43, 0.06, 0.52, 0.17, 0.54, 0.06, cloth); k.soft('cloth', 0, 0.86, -0.25, 0.5, 0.74, 0.17, 0.075, cloth, -0.15);
    for (const s of [-1, 1]) { k.soft('cloth', s * 0.22, 0.85, -0.2, 0.1, 0.62, 0.17, 0.045, shade(cloth, 0.82), -0.15); k.rod('chrome', s * 0.07, 1.16, -0.32, s * 0.07, 1.3, -0.345, 0.007, 0xb9bdc0); }
    k.soft('cloth', 0, 1.36, -0.345, 0.27, 0.19, 0.11, 0.05, cloth, -0.1);
  });
  k.soft('cloth', -0.37, 0.8, -1.28, 1.34, 0.72, 0.17, 0.07, shade(cloth, 0.8), -0.2); k.soft('cloth', -0.37, 0.42, -1.02, 1.34, 0.2, 0.52, 0.07, shade(cloth, 0.8));
  // the street behind the glass, brighter than anything inside
  const town = k.paint(1024, 420, night ? wetGlass : PAINT.town(0), false), glass = { glow: true, dim: night ? 0.8 : 1.05 };
  k.pic(town, -0.37, 1.32, -2.0, 2.0, 0.82, glass);
  k.at(0.74, -0.2, -PI / 2, () => k.pic(town, 0, 1.36, 0, 2.6, 0.86, glass)); k.at(-1.5, -0.2, PI / 2, () => k.pic(town, 0, 1.36, 0, 2.6, 0.86, glass));
  for (const s of [-1, 1]) {
    const x = s > 0 ? 0.46 : -1.2, o = s * 0.05;
    k.soft('satin', x + o, 0.62, 0.0, 0.09, 0.68, 2.6, 0.03, dark); k.soft('cloth', x, 0.72, 0.1, 0.05, 0.24, 0.8, 0.02, shade(cloth, 0.9)); k.soft('gloss', x + o, 0.965, 0.0, 0.1, 0.025, 2.6, 0.01, 0x151618);
    // pillars, and the frame under the roof
    k.rod('satin', x + o, 0.95, -0.42, x + o * 0.2, 1.56, -0.5, 0.055, trim); k.rod('satin', x + o, 0.95, -1.35, x + o * 0.2, 1.56, -1.0, 0.07, trim); k.rod('satin', x + o * 0.2, 1.56, 0.8, x + o * 0.2, 1.56, -1.1, 0.05, trim);
  }
  k.box('cloth', -1.35, 1.57, -1.3, 0.62, 1.62, 1.0, trim); k.box('satin', -1.3, 0.9, -1.62, 0.56, 0.95, -1.36, dark); k.box('satin', -1.3, 1.5, -1.5, 0.56, 1.6, -1.2, trim);
  // the belt that the inspector always asks about
  for (let i = 0; i < 9; i++) { const a = i / 9, b = (i + 1.05) / 9, p = (q: number): [number, number, number] => [0.19 - 0.34 * q, 1.13 - 0.52 * q, 0.05 + Math.sin(Math.min(1, q * 1.25) * PI * 0.62) * 0.135]; const [x0, y0, z0] = p(a), [x1, y1, z1] = p(b); k.rod('cloth', x0, y0, z0, x1, y1, z1, 0.021, 0x1a1b1e); }
  if (night) {
    // one street lamp after another goes over the face; the dashboard glows from below
    const over = [k.lamp(0.9, 1.5, 1.2, 0xffc27a, 0, 3.4), k.lamp(-1.2, 1.5, 1.2, 0xffc27a, 0, 3.4)], blue = k.lamp(0.02, 0.86, 0.62, 0x7fb4ff, 0.32, 1.5);
    k.moving.push((t) => { over.forEach((l, i) => { const q = (t * 0.86 + i * 0.5) % 1; l.position.set(i ? -1.0 : 0.72, 1.62, 1.9 - 3.4 * q); l.intensity = 4.6 * Math.max(0, Math.sin(q * PI)) ** 3; }); blue.intensity = 0.3 + 0.05 * Math.sin(t * 9); });
    return { cam: [0.34, 1.3, 1.62, 0.02, 1.13, 0], env: 0.03, hemi: 0.05, sun: [1.4, 2.6, 3.2, 0.1, 0x9db4ff], floor: [-1, -1, 1, 1], back: 0x05070c };
  }
  k.lamp(0.1, 1.45, 0.9, 0xfff1de, 2.2, 3);
  return { cam: [0.34, 1.3, 1.62, 0.02, 1.13, 0], env: 0.75, sun: [1.4, 2.6, 3.2, 2.1, 0xfff0da], floor: [-1, -1, 1, 1], back: 0xbfd3e2 };
};

const cabin = inside(false), wheel = inside(true);
/** The lamps of a street at night through a window with rain on it. */
function wetGlass(g: CanvasRenderingContext2D, w: number, h: number): void {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#05070d'); sky.addColorStop(0.62, '#101624'); sky.addColorStop(1, '#0a0c12');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const rnd = (i: number): number => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 46; i++) { const x = rnd(i) * w, y = h * (0.34 + rnd(i + 90) * 0.38), r = 7 + rnd(i + 40) * 26, c = ['255,190,110', '255,90,60', '255,236,200', '120,170,255', '90,220,140'][Math.floor(rnd(i + 7) * 5)], q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c},0.55)`); q.addColorStop(0.75, `rgba(${c},0.34)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 420; i++) { const x = rnd(i + 200) * w, y = rnd(i + 700) * h, r = 0.7 + rnd(i + 300) * 2.2; g.fillStyle = 'rgba(8,10,16,0.55)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = 'rgba(230,238,255,0.65)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.35, r * 0.36, 0, 7); g.fill(); }
}

export const ROOMS: Record<SetId, SetOf> = { shared, dark, grey, wheel, studio, one, own, house, bank, office, police, choyxona, toyxona, bazm, cabin, podyezd: podyezd({ storeys: 5, at: 2, door: 2, first: 16, lift: false, night: 0, seed: 4 }) };
/** A car on a set. */
export function carOn(id: string, x: number, z: number, heading: number, color?: number): THREE.Group {
  const c = buildCar(MODEL_DIMS[id as keyof typeof MODEL_DIMS], { color: color ?? 0x15171b });
  c.group.position.set(x, 0, z); c.group.rotation.y = heading;
  return c.group;
}
export type { Layout };
