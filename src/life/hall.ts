// A wedding: the arch in the street with its flowers and drapes, and the hall behind it with the long tables, where
// the men of the neighbourhood eat osh in the morning.
import * as THREE from 'three';
import { FURN as F, Kit, PAINT, shade } from './kit';
import type { SetOf } from './stage';

const WHITE = 0xfbf8f1, GOLD = 0xd9b04c, PI = Math.PI;
const BLOOM = [0xfff8f4, 0xf6c3cf, 0xe8798f, 0xfdeef0, 0xcf3350, 0xf8f0dd, 0xf3a9b9];
const LEAF = [0x5d8a45, 0x7ba35a, 0x44713a];
const words = (g: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, color: string, weight = 800, font = 'Montserrat'): void => { g.fillStyle = color; g.font = `${weight} ${px}px ${font}, "Segoe UI", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };

/** Flowers along a line of points, `per` to the metre, in one mesh. */
export function garlands(k: Kit, lines: { pts: [number, number, number][]; r: number; per: number }[]): void {
  const at: { x: number; y: number; z: number; s: number; c: number }[] = [];
  for (const l of lines) for (let i = 1; i < l.pts.length; i++) {
    const a = l.pts[i - 1], b = l.pts[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * l.per * (k.few ? 0.5 : 1)));
    for (let j = 0; j < n; j++) {
      const u = (j + k.rnd()) / n, t = k.rnd() * 6.3, q = l.r * (0.45 + 0.6 * k.rnd()), leaf = k.rnd() < 0.24;
      at.push({ x: a[0] + (b[0] - a[0]) * u + Math.cos(t) * q, y: a[1] + (b[1] - a[1]) * u + Math.sin(t) * q, z: a[2] + (b[2] - a[2]) * u + (k.rnd() * 0.9 + 0.1) * l.r * (Math.abs(Math.cos(t * 2)) * 0.5 + 0.5), s: (leaf ? 0.06 : 0.05 + k.rnd() * 0.045) * (k.few ? 1.35 : 1), c: leaf ? LEAF[Math.floor(k.rnd() * 3)] : BLOOM[Math.floor(k.rnd() * BLOOM.length)] });
    }
  }
  const geo = k.own(new THREE.IcosahedronGeometry(1, 1)), mesh = new THREE.InstancedMesh(geo, k.own(new THREE.MeshStandardMaterial({ roughness: 0.85 })), at.length), m = new THREE.Matrix4(), c = new THREE.Color();
  at.forEach((q, i) => {
    const p = k.spot(q.x, q.y, q.z);
    m.makeRotationFromEuler(new THREE.Euler(i, i * 2.1, 0)); m.scale(new THREE.Vector3(q.s, q.s * 0.72, q.s)); m.setPosition(p);
    mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.setHex(q.c));
  });
  mesh.castShadow = true;
  k.root.add(mesh);
  k.own(mesh);
}
export const bow = (r: number, y: number, from = 0, to = PI, n = 14): [number, number, number][] => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [Math.cos(a) * r, y + Math.sin(a) * r, 0]; });

/** A look through the open door: long white tables down the hall, everybody in a doppi. Few pixels on purpose: it is
 *  out of focus from the street. */
function glimpse(g: CanvasRenderingContext2D, w: number, h: number): void {
  const f = w * 0.86, X = (x: number, z: number): number => w / 2 + (x / z) * f, Y = (y: number, z: number): number => h * 0.44 - ((y - 1.6) / z) * f;
  const poly = (c: string, ...q: [number, number, number][]): void => { g.fillStyle = c; g.beginPath(); for (const [x, y, z] of q) g.lineTo(X(x, z), Y(y, z)); g.fill(); };
  const near = 1.6, far = 17, W = 5.2, H = 4.2;
  poly('#e9d6b4', [-W, H, near], [W, H, near], [W, H, far], [-W, H, far]);
  for (const s of [-1, 1]) poly('#cfae7c', [s * W, H, near], [s * W, 0, near], [s * W, 0, far], [s * W, H, far]);
  poly('#a87c4c', [-W, 0, near], [W, 0, near], [W, 0, far], [-W, 0, far]);
  poly('#f0cdcf', [-W, 0, far], [W, 0, far], [W, H, far], [-W, H, far]);
  poly('#fff4e4', [-1.6, 0, far], [1.6, 0, far], [1.6, 2.6, far], [-1.6, 2.6, far]);
  const wear = ['#3b4660', '#f1ece0', '#7a3b35', '#2f5a72', '#d9d2bf', '#4b4a45'], skin = ['#c58f69', '#b57e58', '#d3a07a'];
  const sit = (x: number, z: number, i: number): void => {
    const r = (0.135 / z) * f;
    g.fillStyle = wear[i % 6]; g.beginPath(); g.ellipse(X(x, z), Y(0.9, z), r * 1.9, r * 2.6, 0, 0, 7); g.fill();
    g.fillStyle = skin[i % 3]; g.beginPath(); g.arc(X(x, z), Y(1.36, z), r, 0, 7); g.fill();
    g.fillStyle = '#17181c'; g.fillRect(X(x, z) - r * 0.95, Y(1.36, z) - r * 1.25, r * 1.9, r * 0.8);
  };
  for (const s of [-1, 1]) {
    for (let i = 13; i >= 0; i--) sit(s * 2.95, 3 + i, i * 5 + (s > 0 ? 2 : 0));
    poly('#d8ccb6', [s * 1.45, 0.76, 2.4], [s * 1.45, 0, 2.4], [s * 1.45, 0, 16], [s * 1.45, 0.76, 16]);
    poly('#fffaf0', [s * 1.45, 0.76, 2.4], [s * 2.5, 0.76, 2.4], [s * 2.5, 0.76, 16], [s * 1.45, 0.76, 16]);
    for (let z = 15; z > 2.6; z -= 0.8) { const r = (0.17 / z) * f; g.fillStyle = z % 1.6 < 0.8 ? '#2c62b8' : '#d9a441'; g.beginPath(); g.ellipse(X(s * 1.95, z), Y(0.8, z), r, r * 0.42, 0, 0, 7); g.fill(); }
  }
  for (const z of [14, 9.5, 6]) { const x = X(0, z), y = Y(3.7, z), r = (1.7 / z) * f, q = g.createRadialGradient(x, y, 1, x, y, r); q.addColorStop(0, 'rgba(255,250,228,1)'); q.addColorStop(0.35, 'rgba(255,226,160,0.6)'); q.addColorStop(1, 'rgba(255,214,140,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
}

/** An arch of flowers before the doors of a wedding house, which stand `back` metres behind it; the front looks along +z. */
export function weddingGate(k: Kit, deep: number, back: number): void {
  const W = 3.1, H = 3.28;
  k.stuff('drape', new THREE.MeshStandardMaterial({ map: k.paint(256, 64, (g, w, h) => { for (let x = 0; x < w; x++) { const v = 214 + Math.round(38 * Math.abs(Math.sin((x / w) * PI * 8))); g.fillStyle = `rgb(${v},${v - 3},${v - 9})`; g.fillRect(x, 0, 1, h); } }), roughness: 0.9, vertexColors: true }), 1.6);
  for (const s of [-1, 1]) k.box('drape', s < 0 ? -W : 1.2, 0, -0.2, s < 0 ? -1.2 : W, H, -0.06, 0xffffff);
  k.box('drape', -1.2, 2.5, -0.2, 1.2, H, -0.06, 0xffffff);
  // inside it is warm and everybody is already eating
  k.pic(k.paint(150, 177, glimpse, false), 0, 1.53, -back, 3.0, 3.04, { glow: true, dim: 0.72 });
  for (const s of [-1, 1]) {
    k.rod('satin', s * 1.16, 0, 0.04, s * 1.16, 2.5, 0.04, 0.055, WHITE); k.rod('satin', s * W, 0, 0, s * W, H + 0.7, 0, 0.07, WHITE);
    for (const y of [0.05, 2.5]) k.turned('satin', s * 1.16, y, 0.04, [[0.1, 0], [0.1, 0.05], [0.07, 0.09]], GOLD, 16);
    // drapes tied back with a gold band
    for (let i = 0; i < 6; i++) k.rod('cloth', s * (1.24 + i * 0.05), 2.46, 0.06, s * (1.32 + i * 0.02), 1.2, 0.08, 0.05, shade(WHITE, i % 2 ? 0.94 : 1), 0.035, 8);
    k.soft('satin', s * 1.36, 1.2, 0.09, 0.24, 0.07, 0.14, 0.03, GOLD);
  }
  k.box('satin', -1.2, 2.5, -0.04, 1.2, 2.58, 0.09, GOLD);
  // the board over it
  k.soft('satin', 0, H + 0.36, 0, W * 2 + 0.24, 0.86, 0.14, 0.03, GOLD);
  k.pic(k.paint(1536, 192, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#8a1630'); s.addColorStop(1, '#5e0d20'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    words(g, 'TO‘YLAR MUBORAK!', w / 2, h * 0.43, 104, '#ffe7ab', 900); words(g, 'Nahorgi oshga marhamat', w / 2, h * 0.84, 34, '#fff6e2', 700);
    for (const x of [90, w - 90]) { g.strokeStyle = '#e9c465'; g.lineWidth = 7; for (const d of [-15, 15]) { g.beginPath(); g.arc(x + d, h / 2, 30, 0, 7); g.stroke(); } }
  }, false), 0, H + 0.36, 0.075, W * 2 + 0.1, 0.74, { rough: 0.5 });
  garlands(k, [
    { pts: [[-1.32, 0.1, 0.14], [-1.3, 2.05, 0.14], ...bow(1.3, 2.05, PI, 0).map(([x, y]) => [x, 2.05 + (y - 2.05) * 0.72, 0.16] as [number, number, number]), [1.3, 2.05, 0.14], [1.32, 0.1, 0.14]], r: 0.19, per: 92 },
    { pts: [[-W, H + 0.86, 0.02], [W, H + 0.86, 0.02]], r: 0.11, per: 60 },
    ...[-1, 1].flatMap((s) => [1.05, deep - 0.55].map((z) => ({ pts: [[s * 1.28, 0.86, z - 0.12], [s * 1.28, 1.02, z - 0.1]] as [number, number, number][], r: 0.2, per: 460 }))),
  ]);
  for (const s of [-1, 1]) {
    for (const z of [1.05, deep - 0.55]) k.turned('satin', s * 1.28, 0, z, [[0, 0], [0.13, 0], [0.1, 0.05], [0.045, 0.14], [0.05, 0.6], [0.13, 0.8], [0.15, 0.84], [0, 0.8]], WHITE, 18);
    const puff = [0xf6c3cf, WHITE, GOLD, 0xe8798f, WHITE, 0xf6c3cf, GOLD];
    puff.forEach((c, i) => { const a = i * 2.4, q = i ? 0.24 : 0, y = 2.2 + Math.sin(a) * q + (i % 3) * 0.14; k.turned('gloss', s * (W - 0.12) + Math.cos(a) * q, y, 0.24 + (i % 2) * 0.12, [[0.012, 0], [0.09, 0.07], [0.135, 0.17], [0.13, 0.25], [0.08, 0.33], [0, 0.36]], c, 14); k.rod('matt', s * (W - 0.12), 1.0, 0.2, s * (W - 0.12) + Math.cos(a) * q, y, 0.24, 0.004, 0xe9e6dc, 0.004, 5); });
  }
  k.pic(k.paint(256, 440, PAINT.carpet('#a3182a', '#5e0d18', '#e2b457'), false), 0, 0.014, deep / 2 + 0.02, 1.9, deep, { rx: -PI / 2, rough: 0.95 });
}

/** Rice, carrots and meat on a blue dish; simpler where nobody looks closely. */
const osh = (k: Kit, x: number, y: number, z: number, near: boolean): void => {
  if (near) { F.plov(k, x, y, z, 0.2); return; }
  k.turned('gloss', x, y, z, [[0, 0.004], [0.1, 0], [0.19, 0.028], [0.2, 0.034], [0.186, 0.034], [0, 0.012]], 0x2c62b8, 18); k.turned('matt', x, y + 0.012, z, [[0, 0.085], [0.06, 0.078], [0.12, 0.045], [0.165, 0.012]], 0xdba94c, 14);
  for (let i = 0; i < 5; i++) k.soft('satin', x + Math.cos(i * 1.3) * 0.045, y + 0.1, z + Math.sin(i * 1.3) * 0.045, 0.045, 0.026, 0.035, 0.01, 0x6b3a22, 0, i);
};
/** A long table under a white cloth, with everything for a morning osh. */
function feast(k: Kit, w: number, near: boolean): void {
  k.dark(0, 0, w, 1.6, 0.4); k.solid(-w / 2, -0.95, w / 2, 0.95);
  k.soft('cloth', 0, 0.375, 0, w, 0.75, 0.92, 0.02, WHITE); k.box('satin', -w / 2 - 0.004, 0.752, -0.13, w / 2 + 0.004, 0.755, 0.13, GOLD);
  for (let x = -w / 2; x <= w / 2; x += 0.3) k.rod('cloth', x, 0.02, 0.462, x, 0.72, 0.458, 0.035, shade(WHITE, 0.96), 0.02, 6);
  const n = Math.round(w / 1.15);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / n, y = 0.757;
    osh(k, x, y, -0.02, near);
    if (near || i % 2 === 0) { F.non(k, x + 0.36, y, -0.15); F.non(k, x + 0.37, y + 0.032, -0.12); F.salad(k, x + 0.34, y, 0.16); }
    F.tea(k, x - 0.34, y, 0.06, near ? 3 : 2);
    k.turned('gloss', x - 0.36, y, -0.28, [[0, 0], [0.034, 0], [0.036, 0.15], [0.014, 0.2], [0.014, 0.235], [0, 0.235]], i % 2 ? 0x4f9a55 : 0xe08a2a, 14);
    if (near) { k.turned('gloss', x + 0.07, y, -0.33, [[0, 0.06], [0.03, 0.06], [0.03, 0], [0.05, 0], [0.13, 0.09], [0.12, 0.09], [0, 0.07]], 0xf4f1e8, 18); for (let j = 0; j < 9; j++) k.ball('gloss', x + 0.07 + Math.cos(j * 2.4) * 0.06, y + 0.105 + (j % 3) * 0.02, -0.33 + Math.sin(j * 2.4) * 0.06, 0.034, [0xc23a2a, 0x7fa83a, 0x6a2f5a][j % 3]); }
  }
}
const chair = (k: Kit, x: number, z: number, ry: number): void => k.at(x, z, ry, () => {
  k.soft('cloth', 0, 0.24, 0, 0.45, 0.47, 0.44, 0.03, WHITE); k.soft('cloth', 0, 0.72, -0.21, 0.43, 0.54, 0.06, 0.028, WHITE); k.soft('satin', 0, 0.7, -0.247, 0.45, 0.09, 0.02, 0.008, GOLD); k.soft('satin', 0, 0.7, -0.262, 0.16, 0.13, 0.02, 0.008, GOLD);
});

/** Where the guests of the hall sit, and which way they look. */
export const HALL = {
  /** the table at the front left: the far side looks at us */
  far: [-4.45, -3.55, -2.65, -1.75], near: [-4.45, -3.55], z: -0.62, back: 1.02,
  right: [1.55, 2.45, 3.35, 4.25], rightNear: [2.45, 4.25],
  rear: [-4.1, -3.1, 1.9, 2.9, 3.9], rearZ: -3.02,
};

export const toyxona: SetOf = (k) => {
  const W = 15, D = 10, H = 4.3;
  F.shell(k, W, D, H, { floor: k.paint(512, 512, PAINT.marble(0xc9b597)), per: 2.6, rough: 0.24, paper: k.paint(256, 256, PAINT.paper(0xdcc59a, 0xb8965a, 1)), paperPer: 1.3, skirt: 0xb8965a, glow: 0.2 });
  k.box('satin', -W / 2, 1.0, -D / 2, W / 2, 1.05, -D / 2 + 0.03, GOLD); k.box('satin', -W / 2, H - 0.22, -D / 2, W / 2, H - 0.1, -D / 2 + 0.07, GOLD);
  for (const x of [-6.6, -4.3, 4.3, 6.6]) { k.box('satin', x - 0.16, 0, -D / 2, x + 0.16, H - 0.2, -D / 2 + 0.07, WHITE); k.turned('satin', x, H - 0.42, -D / 2 + 0.06, [[0.1, 0], [0.24, 0.14], [0.24, 0.2]], GOLD, 16); }
  // the stage of the young couple, empty until the evening
  k.at(0, -D / 2 + 0.95, 0, () => {
    k.soft('satin', 0, 0.16, 0, 6.2, 0.32, 1.8, 0.02, WHITE); k.box('satin', -3.1, 0.3, 0.9, 3.1, 0.33, 0.915, GOLD); k.solid(-3.1, -0.9, 3.1, 0.9);
    k.stuff('drape', new THREE.MeshStandardMaterial({ map: k.paint(256, 64, (g, w, h) => { for (let x = 0; x < w; x++) { const v = 210 + Math.round(42 * Math.abs(Math.sin((x / w) * PI * 7))); g.fillStyle = `rgb(${v},${v - 6},${v - 14})`; g.fillRect(x, 0, 1, h); } }), roughness: 0.9, vertexColors: true }), 1.6);
    k.box('drape', -3.0, 0.32, -0.86, 3.0, 3.7, -0.8, 0xf2d3d6);
    k.pic(k.paint(1024, 256, (g, w, h) => { words(g, 'Baxtli bo‘ling!', w / 2, h / 2, 132, '#a8701a', 700, 'Georgia'); }, false), 0, 2.5, -0.74, 2.5, 0.63, { clear: true });
    F.sofa(k, 1.7, 0xf6e6e2, { pillow: 0xe8798f });
  });
  garlands(k, [
    { pts: bow(1.62, 2.0, -0.35, PI + 0.35, 20).map(([x, y]) => [x, y, -D / 2 + 0.26] as [number, number, number]), r: 0.19, per: 84 },
    ...[-2.75, 2.75].map((x) => ({ pts: [[x, 1.2, -D / 2 + 1.5], [x, 1.42, -D / 2 + 1.5]] as [number, number, number][], r: 0.25, per: 420 })),
  ]);
  for (const x of [-2.75, 2.75]) k.turned('satin', x, 0.32, -D / 2 + 1.5, [[0, 0], [0.16, 0], [0.06, 0.12], [0.05, 0.6], [0.17, 0.82], [0, 0.8]], WHITE, 18);
  // tables
  k.at(-3.1, 0.2, 0, () => feast(k, 3.8, true)); k.at(2.9, 0.2, 0, () => feast(k, 3.8, false));
  k.at(-3.6, -2.2, 0, () => feast(k, 3.0, false)); k.at(2.9, -2.2, 0, () => feast(k, 3.0, false));
  for (const x of HALL.far) chair(k, x, HALL.z - 0.02, 0); for (const x of HALL.right) chair(k, x, HALL.z - 0.02, 0);
  for (const x of [...HALL.near, -2.65, ...HALL.rightNear, 3.35]) chair(k, x, HALL.back + 0.02, PI);
  for (const x of HALL.rear) chair(k, x, HALL.rearZ - 0.02, 0);
  chair(k, -5.42, 0.2, PI / 2);
  // light
  for (const [x, z] of [[-3.1, -0.6], [2.9, -0.6], [0, -2.4]]) {
    k.rod('metal', x, 3.55, z, x, H, z, 0.012, GOLD);
    for (const [r, y, n] of [[0.52, 3.2, 12], [0.3, 3.46, 7]]) for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, q = x + Math.cos(a) * r, s = z + Math.sin(a) * r; k.rod('metal', x, y + 0.1, z, q, y, s, 0.008, GOLD, 0.008, 6); k.ball('glow', q, y + 0.05, s, 0.04, 0xfff0c8, 1.5); k.ball('gloss', q, y - 0.07, s, 0.022, 0xf6f8fa, 1.8); }
    k.turned('metal', x, 3.24, z, [[0, 0], [0.09, 0.05], [0.05, 0.2], [0.03, 0.34]], GOLD, 16);
  }
  k.lamp(-2.9, 2.75, 0.9, 0xffdca6, 11, 8.5); k.lamp(2.9, 2.75, 0.6, 0xffdca6, 8, 7.5); k.lamp(0, 2.7, -2.9, 0xffcfae, 8, 6);
  if (!k.few) for (const x of [-3.7, -2.5]) k.steam(x, 0.95, 0.18, 0.1, 0.6);
  return { cam: [0.3, 2.35, 6.9, -0.35, 1.05, -0.9], env: 0.3, sun: [1.6, 5, 3.6, 1.05, 0xffeccc], floor: [-W / 2, -D / 2, W / 2, D / 2] };
};
