// The big hall of a wedding house in the evening: round tables on both sides, the dance floor in the middle, the young
// couple on their platform, the singer next to them. One walks about in it; the picture goes with the player.
import * as THREE from 'three';
import { Builder, mat } from '../engine/geo';
import { FURN as F, Kit, PAINT, shade } from './kit';
import { bow, garlands } from './hall';
import type { SetOf } from './stage';

const WHITE = 0xfbf8f1, GOLD = 0xd9b04c, PI = Math.PI;
/** Whose evening it is: another couple in every hall. */
const COUPLES = ['Shahzod  Nilufar', 'Sardor  Malika', 'Jasur  Dilnoza', 'Bekzod  Gulnora'];
let names = COUPLES[0];
export const wedded = (hall: number): void => { names = COUPLES[hall % COUPLES.length]; };
export const BAZM = {
  w: 24, d: 18, h: 6,
  /** the middle of each table, those near the dance floor first */
  tables: [-3.6, -0.2, 3.2, 6.4].flatMap((z) => [[-6.5, z], [6.5, z]]).concat([-3.6, -0.2, 3.2, 6.4].flatMap((z) => [[-10, z], [10, z]])) as [number, number][],
  /** from the middle of the table to the seat */
  seat: 1.12, seats: 6,
  /** height of the couple's platform */
  up: 0.45,
  floor: { x: 3.9, z0: -5.3, z1: 1.3 },
};
/** Seat `i` of table `n`: where one sits, and which way one looks. */
export function seatAt(n: number, i: number): { x: number; z: number; h: number } {
  const [x, z] = BAZM.tables[n], a = (i / BAZM.seats) * PI * 2 + 0.52;
  return { x: x + Math.sin(a) * BAZM.seat, z: z + Math.cos(a) * BAZM.seat, h: a + PI };
}

/** A round table under a cloth to the ground, laid for six, with tall flowers in the middle. */
function tableGeometry(few: boolean): THREE.BufferGeometry {
  const b = new Builder(), put = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number): void => { b.add(g, m, c); g.dispose(); };
  const turn = (prof: [number, number][], x: number, y: number, z: number, c: number, n = 14): void => put(new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), n), mat(x, y, z), c);
  turn([[0.93, 0], [0.86, 0.3], [0.84, 0.74], [0.82, 0.76], [0, 0.762]], 0, 0, 0, WHITE, few ? 20 : 30);
  turn([[0.5, 0.004], [0.5, 0.006], [0, 0.007]], 0, 0.76, 0, 0xe9cf8d, 24);
  turn([[0, 0], [0.09, 0], [0.03, 0.05], [0.022, 0.42], [0.1, 0.5], [0, 0.48]], 0, 0.765, 0, GOLD, 12);
  const bloom = [0xfff8f4, 0xf6c3cf, 0xe8798f, 0xfdeef0, 0xf3a9b9, 0x7ba35a];
  for (let i = 0; i < (few ? 9 : 20); i++) { const a = i * 2.4, q = 0.2 * Math.sqrt((i % 10) / 10), y = 1.36 + 0.13 * Math.cos(i * 1.7); put(new THREE.IcosahedronGeometry(0.078, 0), mat(Math.cos(a) * q, y, Math.sin(a) * q, i, i, 0), bloom[i % 6]); }
  for (let i = 0; i < BAZM.seats; i++) {
    const a = (i / BAZM.seats) * PI * 2 + 0.52, s = Math.sin(a), c = Math.cos(a);
    turn([[0, 0.004], [0.08, 0], [0.12, 0.014], [0, 0.008]], s * 0.62, 0.766, c * 0.62, 0xffffff, 14);
    turn([[0, 0.03], [0.045, 0.024], [0.075, 0.006]].reverse() as [number, number][], s * 0.62, 0.774, c * 0.62, [0xdba94c, 0x9cc46a, 0xdba94c, 0xd9774f][i % 4], 10);
    turn([[0, 0], [0.03, 0], [0.034, 0.1]], s * 0.5 + c * 0.17, 0.766, c * 0.5 - s * 0.17, 0xcfe3ee, 8);
  }
  for (const [a, c] of [[0.2, 0x4f9a55], [2.3, 0xe08a2a], [4.3, 0x8c2230]] as const) turn([[0, 0], [0.036, 0], [0.038, 0.17], [0.014, 0.23], [0.014, 0.27], [0, 0.27]], Math.sin(a) * 0.33, 0.766, Math.cos(a) * 0.33, c, 10);
  for (const a of [1.2, 3.3, 5.3]) { turn([[0, 0.01], [0.09, 0], [0.13, 0.03], [0.1, 0.045], [0, 0.03]], Math.sin(a) * 0.32, 0.766, Math.cos(a) * 0.32, 0xc88a45, 12); turn([[0, 0.0], [0.06, 0], [0.085, 0.045], [0, 0.03]], Math.sin(a + 0.5) * 0.36, 0.766, Math.cos(a + 0.5) * 0.36, 0xd8483a, 10); }
  return b.build();
}
/** A chair in a white cover with a gold sash, from plain boxes: there are a hundred of them. */
function chairGeometry(): THREE.BufferGeometry {
  const b = new Builder();
  b.box(-0.22, 0, -0.2, 0.22, 0.47, 0.22, WHITE); b.box(-0.21, 0.47, -0.25, 0.21, 0.99, -0.19, WHITE); b.box(-0.222, 0.62, -0.262, 0.222, 0.73, -0.178, GOLD); b.box(-0.09, 0.5, -0.3, 0.09, 0.76, -0.258, shade(GOLD, 1.12));
  return b.build();
}

export const bazm: SetOf = (k) => {
  const { w: W, d: D, h: H } = BAZM, B = -D / 2;
  F.shell(k, W, D, H, { floor: k.paint(512, 512, PAINT.marble(0xbfa98a)), per: 3, rough: 0.2, paper: k.paint(256, 256, PAINT.paper(0xb58c86, 0x8f5f63, 0)), paperPer: 1.7, skirt: 0xcaa45a, glow: 0.12 });
  // walls: pilasters, a gold band, and light that climbs up between them
  for (const y of [1.1, H - 0.34]) { k.box('satin', -W / 2, y, B, W / 2, y + 0.07, B + 0.05, GOLD); for (const s of [-1, 1]) k.box('satin', s * W / 2 - 0.05, y, B, s * W / 2 + 0.05, y + 0.07, D / 2 + 5, GOLD); }
  for (const s of [-1, 1]) for (const z of [-7.4, -3.9, -0.4, 3.1, 6.6, 10.1]) {
    k.box('satin', s * W / 2 - 0.12, 0, z - 0.26, s * W / 2 + 0.12, H, z + 0.26, WHITE);
    k.soft('satin', s * (W / 2 - 0.14), H - 0.5, z, 0.3, 0.4, 0.76, 0.05, GOLD);
    if (z < 9) k.pic(k.paint(64, 128, (g, w, h) => { const q = g.createRadialGradient(w / 2, h, 2, w / 2, h, h); q.addColorStop(0, s < 0 ? 'rgba(255,120,190,0.85)' : 'rgba(150,130,255,0.85)'); q.addColorStop(1, 'rgba(255,120,190,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }, false), s * (W / 2 - 0.06), 1.95, z + 1.75, 2.2, 3.7, { ry: -s * PI / 2, glow: true, clear: true, dim: 0.7 });
  }
  // the platform of the young couple under a wall of flowers
  k.soft('satin', 0, BAZM.up / 2, B + 1.55, 11, BAZM.up, 3.1, 0.03, WHITE); k.box('satin', -5.5, BAZM.up - 0.05, B + 3.1, 5.5, BAZM.up, B + 3.12, GOLD);
  k.box('glow', -5.5, 0.03, B + 3.1, 5.5, 0.07, B + 3.115, 0xffc7dd);
  for (const y of [0.15, 0.3]) k.soft('satin', 0, y / 2, B + 3.1 + (0.45 - y), 2.6, y, 0.5, 0.02, WHITE);
  k.solid(-5.5, B, 5.5, B + 3.15); k.solid(-1.3, B + 3.1, 1.3, B + 3.65);
  k.stuff('drape', new THREE.MeshStandardMaterial({ map: k.paint(256, 64, (g, w, h) => { for (let x = 0; x < w; x++) { const v = 196 + Math.round(56 * Math.abs(Math.sin((x / w) * PI * 7))); g.fillStyle = `rgb(${v},${v - 5},${v - 8})`; g.fillRect(x, 0, 1, h); } }), roughness: 0.6, vertexColors: true }), 1.5);
  k.box('drape', -5.6, 0.4, B + 0.02, 5.6, H - 0.12, B + 0.1, 0xf4d6de);
  const heart = (g: CanvasRenderingContext2D, x: number, y: number, r: number): void => { g.beginPath(); g.moveTo(x, y + r * 0.9); g.bezierCurveTo(x - r * 1.5, y, x - r * 0.8, y - r, x, y - r * 0.3); g.bezierCurveTo(x + r * 0.8, y - r, x + r * 1.5, y, x, y + r * 0.9); g.fill(); };
  k.pic(k.paint(1024, 400, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#5a1440'); q.addColorStop(0.5, '#a3265f'); q.addColorStop(1, '#3a1a5c'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    const r = k.rnd; for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,${190 + r() * 60},${210 + r() * 40},${0.12 + r() * 0.3})`; heart(g, r() * w, r() * h, 5 + r() * 20); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#ffb3d0'; g.shadowBlur = 22; g.fillStyle = '#fff4d8'; let px = 118; const [a, b] = names.split('  '); do g.font = `italic 700 ${(px -= 4)}px Georgia, serif`; while (g.measureText(a + b).width > w - 190); const wa = g.measureText(a).width, wb = g.measureText(b).width, x0 = (w - wa - wb - 96) / 2; g.textAlign = 'left'; g.fillText(a, x0, h * 0.42); g.fillText(b, x0 + wa + 96, h * 0.42); g.textAlign = 'center'; g.fillStyle = '#ff5f8f'; heart(g, x0 + wa + 48, h * 0.42, 27);
    g.font = '700 44px Montserrat, sans-serif'; g.fillStyle = '#ffe1a3'; g.fillText('BAXTLI BO‘LINGLAR!', w / 2, h * 0.78);
  }, false), 0, 4.68, B + 0.16, 4.9, 1.88, { glow: true, dim: 0.86 });
  k.at(0, B + 1.0, 0, () => F.sofa(k, 1.9, 0xfaf3ec, { pillow: 0xe8798f }), BAZM.up);
  garlands(k, [
    { pts: bow(2.05, 1.62, -0.4, PI + 0.4, 22).map(([x, y]) => [x, y, B + 0.3] as [number, number, number]), r: 0.24, per: 84 },
    { pts: [[-5.4, H - 0.2, B + 0.2], [5.4, H - 0.2, B + 0.2]], r: 0.16, per: 34 },
    ...[-2.4, 2.4, -5.0].map((x) => ({ pts: [[x, BAZM.up + 0.95, B + 2.6], [x, BAZM.up + 1.2, B + 2.6]] as [number, number, number][], r: 0.27, per: 330 })),
  ]);
  for (const x of [-2.4, 2.4, -5.0]) k.turned('satin', x, BAZM.up, B + 2.6, [[0, 0], [0.17, 0], [0.06, 0.12], [0.05, 0.62], [0.18, 0.86], [0, 0.84]], WHITE, 18);
  // the singer's corner: loudspeakers, a stand with the microphone, a keyboard
  k.at(4.55, B + 1.0, -0.5, () => { k.soft('matt', 0, 0.86, 0, 1.15, 0.09, 0.34, 0.02, 0x17181c); k.box('gloss', -0.53, 0.9, 0.0, 0.53, 0.915, 0.15, 0xf2efe8); for (const s of [-1, 1]) k.rod('metal', s * 0.4, 0, 0, -s * 0.4, 0.84, 0, 0.018, 0x2a2c31); }, BAZM.up);
  for (const s of [-1, 1]) { k.soft('matt', s * 6.2, 0.75, B + 2.5, 0.62, 1.5, 0.55, 0.03, 0x15161a); for (const [y, r] of [[0.42, 0.24], [1.02, 0.17]]) k.ball('satin', s * 6.2, y, B + 2.76, r, 0x34363c, 1, 1, 0.22); k.solid(s * 6.2 - 0.33, B + 2.2, s * 6.2 + 0.33, B + 2.8); }
  k.rod('metal', 3.3, BAZM.up, B + 2.45, 3.3, BAZM.up + 1.42, B + 2.5, 0.014, 0x2a2c31); k.turned('metal', 3.3, BAZM.up, B + 2.45, [[0, 0], [0.16, 0], [0.14, 0.02], [0, 0.03]], 0x2a2c31, 16); k.ball('metal', 3.3, BAZM.up + 1.46, B + 2.53, 0.045, 0x7d8087);
  // the cake
  k.at(-4.55, B + 3.95, 0, () => { k.turned('cloth', 0, 0, 0, [[0.42, 0], [0.37, 0.72], [0, 0.73]], WHITE, 22); [[0.3, 0.2], [0.22, 0.18], [0.14, 0.16]].reduce((y, [r, h], i) => { k.turned('satin', 0, y, 0, [[0, 0], [r, 0], [r, h - 0.02], [r - 0.02, h], [0, h]], i % 2 ? 0xffe6ec : 0xfffaf4, 24); for (let j = 0; j < 10; j++) k.ball('satin', Math.cos(j * 0.63) * r, y + 0.02, Math.sin(j * 0.63) * r, 0.024, 0xe8798f); return y + h; }, 0.74); k.solid(-0.42, -0.42, 0.42, 0.42); });
  // tables and chairs
  const cloth = k.own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })), all = BAZM.tables;
  k.many(k.own(tableGeometry(k.few)), cloth, all.map(([x, z], i) => mat(x, 0, z, 0, i * 0.9, 0)));
  k.many(k.own(chairGeometry()), cloth, all.flatMap((_, n) => Array.from({ length: BAZM.seats }, (_q, i) => { const s = seatAt(n, i); return mat(s.x, 0, s.z, 0, s.h, 0); })));
  for (const [x, z] of all) { k.dark(x, z, 2.1, 2.1, 0.42); k.solid(x - 0.85, z - 0.85, x + 0.85, z + 0.85); }
  // the dance floor: panes that light up in turn
  const P = 0.98, nx = 8, nz = 7, pane = k.own(new THREE.PlaneGeometry(P - 0.05, P - 0.05).rotateX(-PI / 2)), led = k.own(new THREE.InstancedMesh(pane, k.own(new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.1, emissive: 0xffffff, emissiveIntensity: 1.25 })), nx * nz)), c = new THREE.Color(), at = (i: number, j: number): [number, number] => [(i - (nx - 1) / 2) * P, BAZM.floor.z0 + (j + 0.45) * 0.94];
  led.material.onBeforeCompile = (s: { fragmentShader: string }): void => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb;'); };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const [x, z] = at(i, j); led.setMatrixAt(i * nz + j, mat(x, 0.022, z)); led.setColorAt(i * nz + j, c.setHex(0x553049)); }
  led.receiveShadow = true; k.root.add(led);
  k.box('satin', -4.05, 0, BAZM.floor.z0 - 0.1, 4.05, 0.014, BAZM.floor.z1 + 0.1, 0x2a1c26);
  let step = -1;
  k.moving.push((t) => { const n = Math.floor(t / 0.465); if (n === step) return; step = n; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const q = (i * 3 + j * 5 + n) % 4; led.setColorAt(i * nz + j, c.setHSL([0.93, 0.8, 0.12, 0.55][(q + n) % 4], q ? 0.62 : 0.9, q ? 0.24 : 0.55)); } led.instanceColor!.needsUpdate = true; });
  // the way in: a carpet, balloons, the table for the presents
  k.pic(k.paint(256, 640, PAINT.carpet('#a3182a', '#5e0d18', '#e2b457'), false), 0, 0.016, 5.4, 2, 7.6, { rx: -PI / 2, rough: 0.95 });
  garlands(k, [-1.75, 1.75].map((x) => ({ pts: [[x, 0.1, 7.7], [x, 1.35, 7.7]] as [number, number, number][], r: 0.21, per: k.few ? 60 : 96 })));
  for (const x of [-1.75, 1.75]) k.solid(x - 0.2, 7.5, x + 0.2, 7.9);
  k.at(3.35, 6.9, -PI / 2, () => { k.soft('cloth', 0, 0.38, 0, 1.5, 0.76, 0.7, 0.02, WHITE); k.box('satin', -0.76, 0.755, -0.12, 0.76, 0.765, 0.12, GOLD); k.soft('gloss', -0.35, 0.93, 0, 0.4, 0.32, 0.3, 0.02, 0xa3182a); k.box('satin', -0.38, 0.768, -0.152, -0.32, 1.095, 0.152, GOLD); k.soft('gloss', 0.18, 0.88, 0.05, 0.34, 0.22, 0.26, 0.02, 0x2c62b8); k.soft('gloss', 0.5, 0.86, -0.1, 0.24, 0.18, 0.2, 0.02, 0xf0b429); k.solid(-0.75, -0.35, 0.75, 0.35); });
  // light: two great chandeliers over the middle and small ones over the tables
  const crown = (x: number, z: number, r: number, y: number): void => {
    k.rod('metal', x, y + r * 0.8, z, x, H, z, 0.016, GOLD);
    for (const [q, dy, n] of [[r, 0, k.few ? 10 : 18], [r * 0.62, 0.34 * r + 0.06, k.few ? 7 : 11]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q; k.rod('metal', x, y + dy + 0.12, z, px, y + dy, pz, 0.009, GOLD, 0.009, 5); k.rod('satin', px, y + dy, pz, px, y + dy + 0.1, pz, 0.014, WHITE, 0.014, 5); k.ball('glow', px, y + dy + 0.13, pz, 0.036, 0xffe9bd); }
    k.turned('metal', x, y - 0.12, z, [[0, 0], [0.13, 0.08], [0.07, 0.3], [0.04, r * 0.9]], GOLD, 16);
  };
  crown(0, -2, 0.95, 4.35); crown(0, 4.2, 0.8, 4.45); for (const s of [-1, 1]) for (const z of [-1.9, 3.2]) crown(s * 8.2, z, 0.5, 4.5);
  k.lamp(0, 4.1, -1.8, 0xffdfb0, 26, 12); k.lamp(0, 3.7, B + 3.6, 0xffc6d6, 15, 8);
  if (!k.few) k.lamp(0, 4.1, 5, 0xffdcae, 17, 11);
  k.lamp(-8.4, 3.7, 0.8, 0xffb8d8, 19, 10); k.lamp(8.4, 3.7, 0.8, 0xcabcff, 19, 10);

  return {
    cam: [0, 3.3, 9, 0, 1, -1.4], env: 0.3, sun: [0.8, 6, 4.2, 0.95, 0xffe4c8], floor: [-W / 2, B, W / 2, 7.9], follow: { back: 5.4, up: 3.0, ahead: 2.6, end: 13.2 },
    way: (a, b) => { const out: { x: number; z: number }[] = []; for (const q of [a, b]) if (Math.abs(q.x) > 4.9) out.push({ x: Math.sign(q.x) * 4.7, z: q.z }); out.push(b); return out; },
  };
};
