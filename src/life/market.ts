// The supermarket round the corner and the bakery café: shelves full of goods, cakes behind glass. No brand of anybody's.
import * as THREE from 'three';
import { FURN as F, Kit, PAINT, shade } from './kit';
import type { SetOf } from './stage';

const PI = Math.PI;
type C2 = CanvasRenderingContext2D;
const words = (g: C2, s: string, x: number, y: number, px: number, color: string, weight = 800, font = 'Montserrat'): void => { g.fillStyle = color; g.font = `${weight} ${px}px ${font}, "Segoe UI", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
const BRIGHT = [0xd8342c, 0xf2b21c, 0x2f7fd0, 0x3aa655, 0xf4f1e8, 0x7b3fa0, 0xe8712a, 0x1c9aa0, 0xf5d9c0, 0xc22f6a, 0x90c93c, 0x5a3a22];

/** Many of one kind, each in its own colour. */
class Heap {
  private at: { m: THREE.Matrix4; c: number }[] = [];
  constructor(private k: Kit, private geo: THREE.BufferGeometry, private map: THREE.Texture | null = null, private rough = 0.45) {}
  put(x: number, y: number, z: number, sx: number, sy: number, sz: number, c: number, ry = 0, rx = 0): void {
    const p = this.k.spot(x, y, z), o = this.k.spot(x, y, z + 1).sub(p);
    this.at.push({ m: new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, Math.atan2(o.x, o.z) + ry, 0)), new THREE.Vector3(sx, sy, sz)), c });
  }
  done(shadow = false): void {
    if (!this.at.length) return;
    const m = new THREE.InstancedMesh(this.k.own(this.geo), this.k.own(new THREE.MeshStandardMaterial({ map: this.map, roughness: this.rough })), this.at.length), c = new THREE.Color();
    this.at.forEach((q, i) => { m.setMatrixAt(i, q.m); m.setColorAt(i, c.setHex(q.c)); });
    m.castShadow = shadow; m.receiveShadow = true;
    this.k.root.add(m); this.k.own(m);
  }
}
const box = (): THREE.BufferGeometry => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const bottle = (n = 10): THREE.BufferGeometry => new THREE.LatheGeometry([[0, 0], [0.5, 0], [0.5, 0.6], [0.44, 0.7], [0.17, 0.84], [0.17, 0.95], [0.2, 0.95], [0.2, 1], [0, 1]].map(([r, y]) => new THREE.Vector2(r, y)), n);
/** A label that suits every packet: a band, a round picture, a few lines nobody can read. */
const label = (g: C2, w: number, h: number): void => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, h * 0.8, w, h * 0.2);
  g.fillStyle = 'rgba(255,255,255,1)'; g.fillRect(w * 0.1, h * 0.12, w * 0.8, h * 0.24); g.fillStyle = 'rgba(20,20,30,.8)'; g.fillRect(w * 0.17, h * 0.17, w * 0.66, h * 0.09); g.fillRect(w * 0.26, h * 0.29, w * 0.48, h * 0.03);
  g.fillStyle = 'rgba(90,50,20,.45)'; g.beginPath(); g.arc(w * 0.5, h * 0.58, w * 0.25, 0, 7); g.fill(); g.fillStyle = 'rgba(255,235,200,.75)'; g.beginPath(); g.arc(w * 0.45, h * 0.55, w * 0.14, 0, 7); g.fill();
};

/** What a shelf bay sells. */
export type Ware = 'drinks' | 'milk' | 'sweets' | 'tea' | 'fruit' | 'bread' | 'home' | 'toys';
export interface Bay { ware: Ware; x: number; z: number; at: { x: number; z: number } }
/** Where to stand for each kind of goods; the shoppers use the same places. */
export const BAYS: Bay[] = [
  { ware: 'fruit', x: -5.6, z: 1.6, at: { x: -5.6, z: 2.9 } }, { ware: 'bread', x: -7.6, z: -4.2, at: { x: -6.55, z: -4.2 } }, { ware: 'milk', x: 0, z: -9.0, at: { x: 0, z: -7.7 } },
  { ware: 'drinks', x: 7.7, z: -4.4, at: { x: 6.6, z: -4.4 } }, { ware: 'sweets', x: -1.6, z: -3.2, at: { x: -0.45, z: -3.2 } }, { ware: 'tea', x: 1.7, z: -4.6, at: { x: 0.45, z: -4.6 } }, { ware: 'home', x: 4.9, z: -5.4, at: { x: 5.95, z: -5.4 } }, { ware: 'toys', x: 4.9, z: -2.2, at: { x: 3.55, z: -2.2 } },
];
export const TILL = { x: 2.9, z: 4.5, stand: { x: 1.75, z: 4.35 }, clerk: { x: 3.62, z: 4.35 } };
/** the rows of shelves: where they stand, along z */
const ROWS = [-4.9, -1.6, 1.7, 4.9], Z0 = -7.0, Z1 = -0.9;

export const market: SetOf = (k) => {
  const W = 17.6, B = -10, H = 4.1, few = k.few, r = k.rnd;
  const pack = new Heap(k, box(), k.paint(64, 96, label, false)), glass = new Heap(k, bottle(few ? 7 : 11), null, 0.18), ball = new Heap(k, new THREE.IcosahedronGeometry(0.5, few ? 1 : 2), null, 0.6), loaf = new Heap(k, new THREE.SphereGeometry(0.5, few ? 10 : 16, few ? 7 : 10), null, 0.8);
  k.stuff('floor', new THREE.MeshStandardMaterial({ map: k.paint(512, 512, PAINT.tiles(0xe6e3dc, 0xdedad1, 4, '#c5c0b6')), roughness: 0.22, vertexColors: true }), 2.4, false);
  k.box('floor', -W / 2, -0.1, B, W / 2, 0, 9, 0xffffff);
  k.box('wall', -W / 2 - 0.2, 0, B, -W / 2, H, 9, 0xf3f0e8); k.box('wall', W / 2, 0, B, W / 2 + 0.2, H, 9, 0xf3f0e8); k.box('wall', -W / 2, 0, B - 0.2, W / 2, H, B, 0xf3f0e8);
  k.box('matt', -W / 2, H, B, W / 2, H + 0.1, 9, 0x4a4f55);
  // green and orange, as shops like this are painted; the names of the departments over the walls
  k.box('satin', -W / 2, 2.75, B, W / 2, 3.45, B + 0.06, 0x1b8a4b); for (const s of [-1, 1]) k.box('satin', s * (W / 2 - 0.03) - 0.03, 2.75, B, s * (W / 2 - 0.03) + 0.03, 3.45, 5, s < 0 ? 0xe8842a : 0x1b8a4b);
  const over = (s: string, x: number, z: number, ry: number, w = 3.2): void => { k.pic(k.paint(640, 120, (g, a, b) => { words(g, s, a / 2, b / 2 + 4, Math.min(74, 940 / s.length), '#ffffff', 900); }, false), x, 3.1, z, w, 0.6, { ry, clear: true }); };
  over('SUT · QATIQ · TVOROG', 0, B + 0.07, 0, 4.6); over('ISSIQ NON', -W / 2 + 0.07, -4.2, PI / 2); over('ICHIMLIKLAR', W / 2 - 0.07, -4.4, -PI / 2); over('GO‘SHT', -5.6, B + 0.07, 0, 2.6); over('MUZQAYMOQ', 5.7, B + 0.07, 0, 3);
  // light in long rows
  for (const x of [-6.6, -3.2, 0, 3.3, 6.6]) k.box('glow', x - 0.09, H - 0.06, B + 1, x + 0.09, H - 0.03, 6.5, 0xfffbf0);
  for (const z of [-6.5, 0, 5]) k.lamp(0, 3.7, z, 0xfff4e0, 26, 13);

  /** a wall or an island of shelves, facing +z of where it stands: `n` boards, goods by `draw` */
  const shelf = (w: number, h: number, n: number, back: number, draw: (x: number, y: number, room: number, lvl: number) => number): void => {
    k.box('satin', -w / 2, 0, -0.03, w / 2, h, 0, back); k.box('satin', -w / 2, 0, 0, w / 2, 0.14, 0.42, shade(back, 0.55));
    for (let i = 0; i < n; i++) {
      const y = 0.16 + (i * (h - 0.2)) / n, room = (h - 0.2) / n - 0.06;
      k.box('satin', -w / 2, y - 0.025, 0, w / 2, y, 0.42, 0xf4f4f2); k.box('satin', -w / 2, y - 0.055, 0.42, w / 2, y + 0.012, 0.432, i % 2 ? 0xf2b21c : 0xffffff);
      for (let x = -w / 2 + 0.06; x < w / 2 - 0.06; ) x += draw(x, y, room, i);
    }
  };
  const boxes = (cs: number[], wide = 0.15): ((x: number, y: number, room: number, lvl: number) => number) => {
    let left = 0, c = cs[0], ww = wide, hh = 1;
    return (x, y, room) => {
      if (left-- <= 0) { left = 3 + Math.floor(r() * 4); c = cs[Math.floor(r() * cs.length)]; ww = wide * (0.7 + r() * 0.7); hh = 0.6 + r() * 0.36; }
      if (r() < 0.05) return ww + 0.02;
      for (const z of few ? [0.33] : [0.33, 0.14]) pack.put(x + ww / 2, y, z, ww, room * hh, 0.15, c, (r() - 0.5) * 0.08);
      return ww + 0.014;
    };
  };
  const bottles = (cs: number[], fat = 0.09): ((x: number, y: number, room: number) => number) => {
    let left = 0, c = cs[0], hh = 1;
    return (x, y, room) => { if (left-- <= 0) { left = 4 + Math.floor(r() * 5); c = cs[Math.floor(r() * cs.length)]; hh = 0.78 + r() * 0.2; } if (r() > 0.04) for (const z of few ? [0.33] : [0.34, 0.21]) glass.put(x + fat / 2, y, z, fat, room * hh, fat, c); return fat + 0.018; };
  };
  // four rows of shelves, both sides, with a bright end towards the door
  const sort: ((x: number, y: number, room: number, lvl: number) => number)[] = [boxes([0xe8a13a, 0xf4e3b0, 0xd8342c, 0x8a5a2c]), boxes(BRIGHT), boxes([0xc22f6a, 0x7b3fa0, 0xf2b21c, 0x5a3a22, 0xd8342c], 0.12), boxes([0x2f6b3a, 0xb8862c, 0x8c2020, 0x1d3f6e], 0.11), boxes([0xf4f1e8, 0xe8712a, 0x3aa655], 0.17), boxes(BRIGHT, 0.24), boxes([0xf4f1e8, 0x2f7fd0, 0x1c9aa0, 0xc22f6a], 0.16), boxes([0x2f7fd0, 0xf4f1e8, 0x90c93c], 0.2)];
  ROWS.forEach((x, i) => {
    const l = Z1 - Z0, z = (Z0 + Z1) / 2;
    k.dark(x, z, 1.0, l, 0.5); k.solid(x - 0.46, Z0 - 0.05, x + 0.46, Z1 + 0.42);
    k.at(x, z, PI / 2, () => shelf(l, 1.62, 4, 0xd9dcdf, sort[i * 2 + 1])); k.at(x, z, -PI / 2, () => shelf(l, 1.62, 4, 0xd9dcdf, sort[i * 2]));
    k.at(x, Z1, 0, () => shelf(0.84, 1.5, 3, [0xe8842a, 0xd8342c, 0x1b8a4b, 0x2f7fd0][i], i === 1 ? bottles([0x3a1a12, 0xe8712a], 0.1) : boxes([BRIGHT[i * 3], BRIGHT[i * 3 + 1]], 0.2)));
    k.box('satin', x - 0.42, 1.62, Z0, x + 0.42, 1.66, Z1, 0xd9dcdf);
    // the number of the row hangs from the ceiling
    k.box('satin', x - 0.62, 3.42, -1.23, x + 0.62, 3.9, -1.17, 0x1b8a4b); k.rod('metal', x, 3.9, -1.2, x, H, -1.2, 0.012, 0x3a3d42);
    k.pic(k.paint(320, 124, (g, a, b) => { words(g, String(i + 1), a * 0.14, b / 2 + 4, 84, '#ffd24a', 900); words(g, ['Un · Guruch', 'Shirinlik · Choy', 'Pishiriq', 'O‘yinchoq'][i], a * 0.61, b / 2 + 3, 34, '#fff', 800); }, false), x, 3.66, -1.165, 1.2, 0.46, { clear: true });
  });
  // milk behind glass along the back wall, meat on the left of it, ice cream on the right
  const cold = (w: number, draw: (x: number, y: number, room: number, lvl: number) => number, back = 0xeaf3f7): void => {
    k.box('satin', -w / 2 - 0.06, 0, -0.06, w / 2 + 0.06, 2.35, 0, 0x30353b); k.at(0, 0.02, 0, () => shelf(w, 2.1, 5, back, draw));
    k.box('satin', -w / 2 - 0.06, 2.1, 0, w / 2 + 0.06, 2.35, 0.62, 0x30353b); k.box('glow', -w / 2, 2.06, 0.5, w / 2, 2.1, 0.56, 0xeaf6ff);
    for (let x = -w / 2; x <= w / 2 + 0.01; x += w / Math.round(w / 0.95)) k.rod('chrome', x, 0.15, 0.56, x, 2.1, 0.56, 0.014, 0xc9ccd0);
    k.box('glass', -w / 2, 0.15, 0.55, w / 2, 2.08, 0.56, 0xdff0f5); k.solid(-w / 2 - 0.06, -0.1, w / 2 + 0.06, 0.66);
  };
  k.at(0, B + 0.1, 0, () => cold(6.4, bottles([0xfbfaf4, 0xfbfaf4, 0xe3eef8, 0xf8dfe6, 0xf3e6c4], 0.1)));
  k.at(-5.9, B + 0.1, 0, () => cold(4.0, boxes([0xb23a35, 0xc9574c, 0xe9b3a6, 0xf2ded6], 0.2)));
  k.at(6.0, B + 0.1, 0, () => cold(4.2, boxes([0xf4f1e8, 0xf3a9c0, 0x8a5a2c, 0x9adfe8], 0.13), 0xd5e9f4));
  // drinks along the right wall
  k.at(W / 2 - 0.08, -3.9, -PI / 2, () => { cold(8.4, bottles([0x3a1a12, 0xe8712a, 0x7ac043, 0xd9eef8, 0xd9eef8, 0xf2d23c, 0xb01c28], 0.1)); });
  // bread on the left: flat round non on its stamp, loaves, buns, straight from the oven
  k.at(-W / 2 + 0.08, -4.2, PI / 2, () => {
    k.solid(-3.6, -0.1, 3.6, 0.72); k.box('wood', -3.6, 0, 0, 3.6, 2.2, 0.05, 0x8a5a34);
    for (let i = 0; i < 4; i++) {
      const y = 0.5 + i * 0.44, d = 0.62 - i * 0.05;
      k.box('wood', -3.6, y - 0.035, 0, 3.6, y, d, 0xb98553);
      for (let x = -3.4; x < 3.4; x += 0.3) { if (r() < 0.05) continue; const s = Math.floor((x + 3.6) / 1.8); if ((s + i) % 3 === 0) F.non(k, x, y + 0.02, d - 0.18, 0.13); else if ((s + i) % 3 === 1) loaf.put(x, y + 0.055, d - 0.2, 0.15, 0.13, 0.34, [0xc98a45, 0xb8742f, 0x8a5527][i % 3]); else for (const q of [-0.06, 0.07]) loaf.put(x + q, y + 0.045, d - 0.16 + q, 0.12, 0.1, 0.12, 0xd99a4c); }
    }
    for (const x of [-3.6, 0, 3.6]) k.box('wood', x - 0.04, 0, 0, x + 0.04, 2.3, 0.6, 0x7a4d2b);
  });
  // fruit in crates on a slope
  const fruit = [0xd8342c, 0xf08a1c, 0xf5cf2e, 0x86b93a, 0xb3202a, 0x5a2a5e, 0xe8602c, 0x3f8f3a];
  for (const [j, sx] of [-7.0, -4.4].entries()) k.at(sx, 1.1, 0, () => {
    k.dark(0, 0, 2.2, 1.5, 0.55); k.solid(-1.12, -0.72, 1.12, 0.78); k.box('wood', -1.1, 0, -0.7, 1.1, 0.55, 0.62, 0x9a6b3f);
    for (let i = 0; i < 4; i++) for (let row = 0; row < 2; row++) {
      const x = -0.82 + i * 0.55, z = 0.38 - row * 0.62, y = 0.62 + row * 0.26, c = fruit[(i + row * 4 + j * 3) % 8], s = c === 0x5a2a5e ? 0.045 : 0.082;
      k.box('wood', x - 0.26, y - 0.08, z - 0.29, x + 0.26, y - 0.04, z + 0.29, 0xc79a62); k.box('wood', x - 0.26, y - 0.08, z + 0.27, x + 0.26, y + 0.06, z + 0.29, 0xd4aa72); for (const q of [-0.26, 0.25]) k.box('wood', x + q, y - 0.08, z - 0.29, x + q + 0.012, y + 0.06, z + 0.29, 0xd4aa72);
      for (let n = 0; n < (few ? 14 : 34); n++) { const lay = n % 3 === 0 ? 1 : 0; ball.put(x + (r() - 0.5) * 0.42, y - 0.02 + s * 0.5 + lay * s * 0.8, z + (r() - 0.5) * 0.46, s, s * (0.88 + r() * 0.14), s, shade(c, 0.85 + r() * 0.3)); }
      k.pic(k.paint(120, 70, (g, a, b) => { g.fillStyle = '#fffbe8'; g.fillRect(0, 0, a, b); words(g, ['12 900', '18 500', '9 900', '24 000'][(i + row) % 4], a / 2, b * 0.55, 32, '#c4161c', 900); }, false), x, y + 0.1, z + 0.292, 0.2, 0.11, { rough: 0.8 });
    }
  });
  // watermelons in a pile, even in winter
  for (let i = 0; i < 10; i++) { const lay = i > 6 ? 1 : 0, a = i * 0.9; loaf.put(-7.6 + Math.cos(a) * (lay ? 0.2 : 0.46), 0.17 + lay * 0.24, 4.2 + Math.sin(a) * (lay ? 0.2 : 0.46), 0.36, 0.32, 0.36, [0x2f6b2e, 0x3f8038, 0x265526][i % 3], a); }
  k.solid(-8.3, 3.6, -6.95, 4.85);
  // two tills with a belt and a screen; the third is closed, as always
  for (const [i, x] of [TILL.x, 5.6, 8.0].entries()) k.at(x, TILL.z, 0, () => {
    k.dark(0, 0, 0.9, 2.5, 0.5); k.solid(-0.42, -1.2, 0.42, 1.2);
    k.soft('satin', 0, 0.42, 0, 0.8, 0.84, 2.4, 0.04, 0xeceff0); k.box('satin', -0.42, 0.5, -1.2, -0.405, 0.7, 1.2, 0x1b8a4b); k.box('matt', -0.3, 0.84, -1.12, 0.14, 0.855, 0.35, 0x1d1f22);
    k.soft('gloss', 0.18, 1.1, 0.62, 0.05, 0.28, 0.36, 0.015, 0x17191c, 0, 0, 0.12); k.rod('metal', 0.2, 0.84, 0.62, 0.2, 1.0, 0.62, 0.02, 0x33363b); k.box('glass', -0.16, 0.842, 0.45, 0.2, 0.85, 0.8, 0x203038);
    k.rod('chrome', 0.32, 0, -1.05, 0.32, 2.3, -1.05, 0.02, 0xb9bdc2); k.soft('satin', 0.32, 2.36, -1.05, 0.34, 0.28, 0.12, 0.05, i < 2 ? 0x1fae4b : 0x8a8f95); k.pic(k.paint(96, 84, (g, a, b) => words(g, String(i + 1), a / 2, b / 2 + 4, 70, '#fff', 900), false), 0.32, 2.36, -0.988, 0.28, 0.24, { clear: true, glow: true });
    for (let n = 0; n < 9; n++) pack.put(-0.52, 0.35 + Math.floor(n / 3) * 0.16, 0.5 + (n % 3) * 0.2, 0.08, 0.12, 0.16, BRIGHT[n]);
  });
  // baskets by the door, and trolleys
  for (let i = 0; i < 6; i++) k.soft('satin', -1.9, 0.1 + i * 0.075, 6.4, 0.46, 0.05, 0.32, 0.02, i % 2 ? 0xe8842a : 0xd97420); k.solid(-2.2, 6.2, -1.6, 6.6);
  for (let i = 0; i < 4; i++) k.at(-4.3 - i * 0.28, 6.4, PI / 2, () => trolley(k)); k.solid(-5.7, 6.05, -3.7, 6.75);
  // the season: a tree with lights, and a pile of tangerines
  k.at(7.4, 1.0, 0, () => { for (let i = 0; i < 4; i++) k.turned('matt', 0, 0.35 + i * 0.5, 0, [[0.82 - i * 0.19, 0], [0.1, 0.72], [0, 0.72]], [0x1f6b3a, 0x24773f][i % 2], 14); k.rod('wood', 0, 0, 0, 0, 0.5, 0, 0.07, 0x6b4a2c); for (let i = 0; i < 46; i++) { const u = i / 46, a = i * 2.4, q = (1 - u) * 0.78 + 0.05; ball.put(Math.cos(a) * q, 0.45 + u * 1.9, Math.sin(a) * q, 0.075, 0.075, 0.075, [0xd8342c, 0xf2b21c, 0x2f7fd0, 0xf4f1e8][i % 4]); } k.ball('glow', 0, 2.5, 0, 0.1, 0xffe07a); k.solid(-0.6, -0.6, 0.6, 0.6); });
  k.steam(-7.5, 1.4, -4.2, 1.2, 0.8, 0xffffff, 0.05);
  pack.done(); glass.done(); ball.done(); loaf.done(true);
  return {
    cam: [0, 3.2, 10, 0, 1, 0], env: 0.42, sun: [2, 7, 3.4, 1.0, 0xfff6e8], hemi: 0.5, floor: [-W / 2, B + 0.7, W / 2, 7.6], pace: 2.9, follow: { back: 4.7, up: 3.0, ahead: 2.4, end: 11.6 },
    // to another row round the end of the shelves
    way: (a, b) => { const lane = (x: number): number => ROWS.filter((q) => q < x).length, out: { x: number; z: number }[] = []; if (a.z < 0 && b.z < 0 && lane(a.x) !== lane(b.x) || a.z < 0 !== b.z < 0) { const by = a.z + b.z < -9.5 && b.z < -4 ? -7.75 : 0.05; if (a.z < by || by < -5) out.push({ x: a.x, z: by }); if (b.z < by || by < -5) out.push({ x: b.x, z: by }); else if (a.z >= 0) out.push({ x: b.x, z: by }); } out.push(b); return out; },
  };
};
/** A shopping trolley, seen from behind its handle at -z. */
export function trolley(k: Kit): void {
  const c = 0xb4b9be;
  for (const y of [0.55, 0.72, 0.9]) { for (const x of [-0.24, 0.24]) k.rod('chrome', x, y, -0.36, x * 0.86, y, 0.36, 0.008, c); k.rod('chrome', -0.21, y, 0.36, 0.21, y, 0.36, 0.008, c); }
  for (let i = -2; i <= 2; i++) k.rod('chrome', i * 0.1, 0.52, -0.36, i * 0.09, 0.52, 0.36, 0.006, c);
  for (const x of [-0.24, 0.24]) { k.rod('chrome', x, 0.14, -0.3, x, 1.0, -0.42, 0.013, c); k.rod('chrome', x, 0.14, -0.3, x * 0.86, 0.14, 0.34, 0.011, c); for (const z of [-0.3, 0.33]) k.ball('matt', x * 0.95, 0.06, z, 0.055, 0x202225, 1, 0.4); }
  k.rod('satin', -0.26, 1.0, -0.42, 0.26, 1.0, -0.42, 0.018, 0xe8842a);
}

// ---- the café -------------------------------------------------------------------------------------------

/** The tables: middle, and where the chairs are (relative), turned towards it. */
export const TABLES: [number, number][] = [[-4.5, -0.6], [-4.5, 2.2], [-1.6, 1.0], [-1.6, 3.8], [1.6, 2.2], [4.5, 0.6], [4.5, 3.4]];
export const seatOf = (n: number, side: 1 | -1): { x: number; z: number; h: number } => ({ x: TABLES[n][0] + side * 0.74, z: TABLES[n][1], h: side > 0 ? -PI / 2 : PI / 2 });
export const COUNTER = { x: 0, z: -3.35, stand: { x: -0.6, z: -2.35 }, clerk: { x: -0.6, z: -4.35 } };

export const bakery: SetOf = (k) => {
  const W = 13.4, B = -5.6, H = 3.6, few = k.few, r = k.rnd, CREAM = 0xf7ecd9, ROSE = 0xb5374a;
  const cake = new Heap(k, new THREE.CylinderGeometry(0.5, 0.5, 1, few ? 14 : 26).translate(0, 0.5, 0), null, 0.55), top = new Heap(k, new THREE.IcosahedronGeometry(0.5, 1), null, 0.4), bun = new Heap(k, new THREE.SphereGeometry(0.5, few ? 9 : 14, 8), null, 0.7), slice = new Heap(k, new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, false, 0, 0.9).translate(0, 0.5, 0), null, 0.6);
  F.shell(k, W, 9.4, H, { floor: k.paint(512, 512, PAINT.boards(0xa9764a, 8)), per: 2.2, rough: 0.4, paper: k.paint(256, 256, PAINT.paper(0xf6ead6, 0xe6cfae, 0)), paperPer: 1.1, skirt: 0xe9dcc4, glow: 0.3 });
  // the wall behind the counter: bread on oak boards, the board with the prices, cups
  k.box('wood', -W / 2, 0, -4.7, W / 2, 1.15, -4.66, 0x8a5a38);
  k.at(3.4, -4.66, 0, () => { for (let i = 0; i < 4; i++) { const y = 0.95 + i * 0.46; k.soft('wood', 0, y, 0.2, 4.4, 0.05, 0.42, 0.015, 0xa87444); for (let x = -2.05; x < 2.05; x += 0.25) if (r() > 0.06) { if (i === 0) F.non(k, x, y + 0.03, 0.22, 0.115); else if (i === 1) bun.put(x, y + 0.075, 0.2, 0.19, 0.13, 0.3, [0xc98a45, 0xb8742f][Math.floor(r() * 2)], 0.25); else if (i === 2) bun.put(x, y + 0.07, 0.2, 0.17, 0.12, 0.15, 0xdba257); else { cake.put(x, y + 0.025, 0.2, 0.17, 0.12, 0.17, 0xc9955a); bun.put(x, y + 0.15, 0.2, 0.2, 0.1, 0.2, 0xb87a3c); } } } });
  k.pic(k.paint(900, 560, (g, w, h) => {
    g.fillStyle = '#2a211d'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9a063'; g.lineWidth = 5; g.strokeRect(14, 14, w - 28, h - 28); words(g, 'Shirin', w / 2, 74, 78, '#f3dcae', 700, 'Georgia');
    [['Napoleon', '18 000'], ['Medovik', '19 000'], ['Ekler', '9 000'], ['Kruassan', '12 000'], ['Kofe', '15 000'], ['Limonli choy', '8 000']].forEach(([a, b], i) => { g.textAlign = 'left'; g.fillStyle = '#f7efe0'; g.font = '600 44px Montserrat, sans-serif'; g.fillText(a, 70, 168 + i * 62); g.textAlign = 'right'; g.fillStyle = '#e8b860'; g.fillText(b, w - 70, 168 + i * 62); });
  }, false), -3.1, 2.35, -4.63, 2.7, 1.68, { rough: 0.9 });
  k.at(-0.7, -4.6, 0, () => { k.soft('metal', 0, 1.3, 0.3, 0.8, 0.5, 0.45, 0.05, 0xb9bec4); k.box('matt', -0.32, 1.12, 0.5, 0.32, 1.16, 0.66, 0x25282c); for (const x of [-0.18, 0.18]) k.rod('chrome', x, 1.3, 0.52, x, 1.24, 0.66, 0.025, 0xd6d9dc); for (let i = 0; i < 6; i++) k.turned('gloss', -0.3 + i * 0.12, 1.55, 0.25, [[0, 0], [0.03, 0], [0.045, 0.07], [0.04, 0.07], [0.028, 0.01], [0, 0.01]], 0xffffff, 12); });
  k.steam(-0.7, 1.55, -4.0, 0.3, 0.6, 0xffffff, 0.12);
  k.box('wood', -4.6, 0, -4.66, 0.6, 1.05, -4.1, 0x6f452a);
  // the counter: cakes on three glass boards, lit from inside
  k.at(0.7, COUNTER.z, 0, () => {
    const w = 6.6;
    k.dark(0, 0, w, 0.9, 0.55); k.solid(-w / 2 - 0.05, -0.42, w / 2 + 0.05, 0.46);
    k.soft('wood', 0, 0.2, 0, w, 0.4, 0.8, 0.02, 0x6f452a); k.box('satin', -w / 2, 0.06, 0.4, w / 2, 0.36, 0.415, ROSE); k.box('satin', -w / 2, 1.28, -0.4, w / 2, 1.32, 0.3, CREAM);
    k.box('glass', -w / 2, 0.4, 0.385, w / 2, 1.28, 0.4, 0xe8f4f6); k.box('glow', -w / 2, 1.26, 0.3, w / 2, 1.28, 0.34, 0xfff0d0);
    for (const x of [-w / 2, -w / 6, w / 6, w / 2]) k.box('chrome', x - 0.012, 0.4, -0.4, x + 0.012, 1.3, 0.4, 0xc9b083);
    const icing = [0xfbf3e6, 0x4a2616, 0xf3b7c4, 0xe9c88a, 0xc62f3c, 0xfdf8ee, 0x8ec6a0];
    for (let lvl = 0; lvl < 2; lvl++) {
      const y = 0.42 + lvl * 0.42; if (lvl) k.box('glass', -w / 2, y - 0.012, -0.36, w / 2, y, 0.3, 0xe8f4f6);
      for (let i = 0, x = -w / 2 + 0.24; x < w / 2 - 0.2; x += 0.4, i++) {
        const c = icing[(i * 3 + lvl * 2) % 7], what = (i + lvl) % 4, z = 0.06;
        k.turned('satin', x, y, z, [[0, 0], [0.17, 0], [0.175, 0.012], [0, 0.012]], 0xffffff, 18);
        if (what < 2) { cake.put(x, y + 0.012, z, 0.29, 0.13, 0.29, c); cake.put(x, y + 0.05, z, 0.293, 0.018, 0.293, shade(c, 0.72)); for (let q = 0; q < 8; q++) { const a = (q * PI) / 4; top.put(x + Math.cos(a) * 0.11, y + 0.155, z + Math.sin(a) * 0.11, 0.04, 0.04, 0.04, what ? 0xc4202e : 0xfffaf0); } }
        else if (what === 2) for (let q = 0; q < 5; q++) { slice.put(x - 0.06 + (q % 2) * 0.1, y + 0.012, z - 0.16 + q * 0.075, 0.24, 0.09, 0.24, [0xe9c88a, 0xf4e6c8][q % 2], 2.6); }
        else for (let q = 0; q < 6; q++) bun.put(x - 0.07 + (q % 2) * 0.14, y + 0.045, z - 0.14 + Math.floor(q / 2) * 0.13, 0.12, 0.075, 0.1, q % 2 ? 0x4a2616 : 0xd99a4c, 0.3);
      }
    }
    // the till, and a wedding cake nobody has collected
    k.soft('gloss', -2.4, 1.48, -0.1, 0.3, 0.24, 0.04, 0.01, 0x17191c, -0.2); for (let i = 0; i < 3; i++) cake.put(2.5, 1.32 + i * 0.16, -0.05, 0.5 - i * 0.13, 0.15, 0.5 - i * 0.13, 0xfdf6ee); for (let i = 0; i < 18; i++) { const a = i * 1.1; top.put(2.5 + Math.cos(a) * (0.25 - (i % 3) * 0.065), 1.35 + (i % 3) * 0.16, -0.05 + Math.sin(a) * (0.25 - (i % 3) * 0.065), 0.05, 0.05, 0.05, 0xe88aa0); }
  });
  // tables, chairs, tea and cake on them
  TABLES.forEach(([x, z], n) => k.at(x, z, 0, () => {
    k.dark(0, 0, 0.8, 0.8, 0.45); k.solid(-0.38, -0.38, 0.38, 0.38);
    k.turned('metal', 0, 0, 0, [[0, 0], [0.24, 0], [0.24, 0.02], [0.03, 0.04], [0.03, 0.72], [0, 0.72]], 0x3a2a22, 22); k.turned('satin', 0, 0.72, 0, [[0, 0], [0.39, 0], [0.4, 0.015], [0.39, 0.03], [0, 0.03]], 0xf4ece0, 36);
    for (const s of [-1, 1] as const) k.at(s * 0.74, 0, s > 0 ? -PI / 2 : PI / 2, () => { F.chair(k, 0x5d3a24, ROSE); k.solid(-0.16, -0.2, 0.16, 0.16); });
    if (n % 3 !== 2) F.tea(k, 0.02, 0.75, 0.12, 2); for (const s of [-1, 1]) { k.turned('gloss', s * 0.2, 0.75, -0.06, [[0, 0], [0.075, 0], [0.09, 0.012], [0, 0.01]], 0xffffff, 18); slice.put(s * 0.2, 0.762, -0.06, 0.13, 0.055, 0.13, [0xe9c88a, 0x5a3018, 0xf3b7c4][(n + (s > 0 ? 1 : 0)) % 3], n); }
  }));
  // the wide window on the left, with the town in the snow behind it; pictures, plants, warm lamps
  k.at(-W / 2 + 0.02, 1.2, PI / 2, () => F.window(k, -2.6, 0.7, 2.6, 2.9, 0, k.paint(768, 384, PAINT.town(0.2), false), { frame: 0x5d3a24, curtain: ROSE, dim: 1 }));
  k.pic(k.paint(512, 360, (g, w, h) => { g.fillStyle = ROSE_CSS; g.fillRect(0, 0, w, h); words(g, 'Shirin', w / 2, h * 0.42, 120, '#fbe9cf', 700, 'Georgia'); words(g, 'non · tort · choy', w / 2, h * 0.7, 38, '#f0c98a', 600); }, false), W / 2 - 0.02, 2.1, 1.6, 2.6, 1.8, { ry: -PI / 2, rough: 0.8 });
  for (const [x, z] of [[-6.1, -3.6], [6.1, -1.5], [6.1, 4.0]]) k.at(x, z, 0, () => { F.plant(k, 1.35, 0xcdb58f); k.solid(-0.22, -0.22, 0.22, 0.22); });
  for (const [x, z] of [[-4.5, 0.8], [-1.6, 2.4], [1.6, 2.2], [4.5, 2.0], [-1.2, -2.9], [2.4, -2.9]]) k.at(x, z, 0, () => F.pendant(k, 2.35, 0xffd9a0, 0x7a2f3a));
  k.lamp(-3, 2.6, 1.4, 0xffdcae, 16, 8); k.lamp(3, 2.6, 1.6, 0xffdcae, 16, 8); k.lamp(0.8, 2.4, -2.6, 0xffe6c0, 13, 6);
  cake.done(true); top.done(); bun.done(true); slice.done();
  return {
    cam: [0, 2.9, 9.4, 0, 1, -1], env: 0.36, sun: [-3.4, 5, 3.2, 1.35, 0xffe6c4], hemi: 0.42, floor: [-W / 2, -4.0, W / 2, 5.4], pace: 2.5, follow: { back: 5.1, up: 2.5, ahead: 2.6, end: 10.2 },
  };
};
const ROSE_CSS = '#8f2436';
