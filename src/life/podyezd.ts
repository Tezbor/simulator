// The stairwell of a block of flats, seen as if its front wall had been taken away: doors on the left, the stairs, and
// a window half a storey up on the right. It is as high as the house is, so it is made anew for every visit.
//
//   left ── landing ── land ── flight ── turn ── half landing ── right      z > 0: the flight up from a landing
//                                                                            z < 0: the flight on up to the next one
import * as THREE from 'three';
import { mulberry32 } from '../shared/dom';
import { canvasTexture, type Builder } from '../engine/geo';
import { FURN as F, Kit, PAINT, shade } from './kit';
import type { Layout, SetOf } from './stage';

export interface House {
  /** storeys that are built, the ground floor included */
  storeys: number;
  /** where the parcel goes: storey (0 is the ground floor) and which of its doors */
  at: number;
  door: number;
  /** the number on the first door of this entrance */
  first: number;
  lift: boolean;
  /** 0 by day, 1 by night */
  night: number;
  seed: number;
}

export const STAIR = { H: 2.8, left: -3.3, land: -0.95, turn: 1.55, right: 2.95, back: -1.25, front: 1.25 };
const { H, left: L, land: A, turn: T, right: R, back: B, front: E } = STAIR, HALF = H / 2, RUN = T - A, N = 9, RISE = HALF / N, GO = RUN / N, PI = Math.PI;
/** the doors of a landing: on the left wall, then two at the back; a lift takes the place of the last */
const DOORS: { x: number; z: number; ry: number }[] = [{ x: L, z: -0.1, ry: PI / 2 }, { x: -2.72, z: B, ry: 0 }, { x: -1.46, z: B, ry: 0 }];
export const perStorey = (lift: boolean): number => (lift ? 2 : 3);
/** which doors a storey has: on the ground floor only one, next to the letter boxes */
export const doorsOf = (n: number, lift: boolean): number[] => (n === 0 ? [1] : lift ? [0, 1] : [0, 1, 2]);
export const numberOf = (h: { first: number; lift: boolean }, n: number, door: number): number => (n === 0 ? h.first : h.first + 1 + (n - 1) * perStorey(h.lift) + door);
/** Where one stands to ring, and who opens. */
export const standAt = (door: number): { x: number; z: number; inX: number; inZ: number } => { const d = DOORS[door]; return door === 0 ? { x: d.x + 0.85, z: d.z, inX: d.x - 0.35, inZ: d.z } : { x: d.x + 0.1, z: d.z + 0.98, inX: d.x, inZ: d.z - 0.3 }; };

/** How high the floor is under a point, for somebody who is about `y` high already. */
export function heightAt(x: number, z: number, y = 0): number {
  const near = (h: number): number => h + Math.max(h >= H ? -1 : 0, Math.round((y - h) / H)) * H;
  if (x <= A) return near(0);
  if (x >= T) return near(HALF);
  const k = (x - A) / RUN, up = Math.min(HALF, k * HALF + RISE * 0.5 * Math.min(1, k * N));
  return z > 0 ? near(up) : near(H - (HALF - Math.min(HALF, (1 - k) * HALF + RISE * 0.5 * Math.min(1, (1 - k) * N))));
}
/** From a landing to the next one up. */
export const wayUp = (): { x: number; z: number }[] => [{ x: A - 0.1, z: 0.62 }, { x: T + 0.42, z: 0.62 }, { x: T + 0.42, z: -0.62 }, { x: A - 0.45, z: -0.62 }];

// ---- pictures on the walls, all on one sheet --------------------------------------------------------------

interface Note { x: number; y: number; z: number; ry?: number; w: number; h: number; px: number; draw: (g: CanvasRenderingContext2D, w: number, h: number) => void }
function notes(k: Kit, list: Note[]): void {
  const W = 1024, at: { x: number; y: number }[] = [];
  let x = 0, y = 0, row = 0;
  for (const n of list) { const w = Math.ceil(n.w * n.px) + 2, h = Math.ceil(n.h * n.px) + 2; if (x + w > W) { x = 0; y += row; row = 0; } at.push({ x, y }); x += w; row = Math.max(row, h); }
  const tall = Math.max(4, y + row), t = k.own(canvasTexture(W, tall, (g) => list.forEach((n, i) => { g.save(); g.translate(at[i].x + 1, at[i].y + 1); g.beginPath(); g.rect(0, 0, n.w * n.px, n.h * n.px); g.clip(); g.scale(n.px, n.px); n.draw(g, n.w, n.h); g.restore(); }), false));
  t.anisotropy = 8;
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  list.forEach((n, i) => {
    const c = Math.cos(n.ry ?? 0), s = Math.sin(n.ry ?? 0), u0 = (at[i].x + 1) / W, u1 = u0 + (n.w * n.px) / W, v1 = 1 - (at[i].y + 1) / tall, v0 = v1 - (n.h * n.px) / tall;
    for (const [a, b, u, v] of [[-0.5, -0.5, u0, v0], [0.5, -0.5, u1, v0], [0.5, 0.5, u1, v1], [-0.5, 0.5, u0, v1]]) { pos.push(n.x + a * n.w * c, n.y + b * n.h, n.z - a * n.w * s); uv.push(u, v); nor.push(s, 0, c); }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = k.own(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, k.own(new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })));
  m.receiveShadow = true; m.renderOrder = 1;
  k.root.add(m);
}
const type = (g: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, color: string, weight = 700, font = 'Montserrat, "Segoe UI", sans-serif'): void => { g.fillStyle = color; g.font = `${weight} ${px}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
const plate = (n: number): Note['draw'] => (g, w, h) => { g.fillStyle = '#e9e6da'; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, 7); g.fill(); g.strokeStyle = '#27457c'; g.lineWidth = 0.006; g.stroke(); type(g, String(n), w / 2, h * 0.54, h * 0.62, '#27457c', 800); };
const paper = (lines: string[], tint = '#f7f5ec', ink = '#23262d'): Note['draw'] => (g, w, h) => { g.fillStyle = tint; g.fillRect(0, 0, w, h); lines.forEach((s, i) => type(g, s, w / 2, (h * (i + 0.8)) / (lines.length + 0.6), Math.min(h * 0.17, (w * 1.55) / Math.max(6, s.length)), i ? ink : '#b3261e', i ? 600 : 800)); };

/** What the neighbours are doing next door: seen on a wide screen only, and in the half-dark. */
function nextDoor(kind: number): (g: CanvasRenderingContext2D, w: number, h: number) => void {
  return (g, w, h) => {
    const wall = ['#54483c', '#3f4a52', '#584150', '#46503f'][kind % 4], X = w / 100, Y = h / 80;
    const box = (x: number, y: number, a: number, b: number, c: string): void => { g.fillStyle = c; g.fillRect(x * X, y * Y, a * X, b * Y); };
    const round = (x: number, y: number, r: number, c: string, sy = 1): void => { g.fillStyle = c; g.beginPath(); g.ellipse(x * X, y * Y, r * X, r * X * sy, 0, 0, 7); g.fill(); };
    const glow = (x: number, y: number, r: number, c: string): void => { const q = g.createRadialGradient(x * X, y * Y, 0, x * X, y * Y, r * X); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); };
    box(0, 0, 100, 80, wall); box(0, 74, 100, 6, '#2d2620');
    if (kind % 4 === 0) {
      // plov on the stove, and whoever cannot wait
      box(6, 44, 60, 30, '#75695a'); for (let i = 0; i < 4; i++) box(7.5 + i * 15, 47, 12.5, 25, '#8a7d6b'); box(5, 41, 62, 3, '#38332e'); box(6, 10, 60, 16, '#8a7d6b');
      round(26, 38, 11, '#1b1a19', 0.45); round(26, 35.5, 10, '#c98d3c', 0.3); glow(26, 36, 30, 'rgba(255,170,70,0.35)');
      box(77, 40, 11, 34, '#a3523f'); round(82.5, 33, 5.5, '#b98964'); box(76, 27, 13, 5, '#e6dccb'); glow(50, 4, 60, 'rgba(255,214,150,0.4)');
    } else if (kind % 4 === 1) {
      // football, and a sofa that has seen every match
      box(60, 24, 34, 22, '#0d1116'); box(61.5, 25.5, 31, 19, '#3b8a4a'); box(76.5, 25.5, 0.7, 19, '#e8f3e8'); round(77, 35, 4, 'rgba(232,243,232,0.35)'); glow(77, 35, 62, 'rgba(120,200,255,0.42)'); box(58, 48, 38, 26, '#32291f');
      box(4, 48, 40, 26, '#5f3b36'); box(2, 40, 9, 34, '#6d4540'); round(24, 38, 5.6, '#a67a58'); box(17, 44, 15, 16, '#34506e'); box(31, 47, 14, 4, '#a67a58');
    } else if (kind % 4 === 2) {
      // a child who should be asleep by now
      box(48, 56, 44, 18, '#6c5c6e'); box(48, 51, 44, 7, '#c7a7b0'); box(90, 40, 4, 34, '#4b3d4c'); round(66, 28, 5, '#b98964'); box(61.5, 33, 9, 14, '#d9b23c'); box(55, 30, 7, 3, '#b98964'); box(70, 28, 7, 3, '#b98964'); box(62, 47, 3, 5, '#35415c'); box(67, 46, 3, 5, '#35415c');
      box(10, 14, 22, 26, '#22304a'); round(24, 22, 3, '#f5edc9'); glow(24, 22, 36, 'rgba(170,190,255,0.35)'); box(9, 60, 24, 14, '#51465a');
    } else {
      // tea, and the telephone
      box(8, 12, 36, 30, '#7a2626'); box(10.5, 14.5, 31, 25, '#9c3a30'); box(14, 18, 24, 18, '#3a2432'); round(26, 27, 6, '#c98d3c');
      box(46, 58, 34, 3, '#7b5a3a'); box(49, 61, 2, 13, '#5a412a'); box(75, 61, 2, 13, '#5a412a'); round(58, 55, 4, '#2c5fa8', 0.8); round(68, 56.5, 2, '#e9e6dc');
      box(84, 44, 11, 30, '#5b6f5a'); round(89, 38, 5.4, '#b98964'); box(83.5, 32, 11, 5, '#2b2b30'); glow(62, 6, 58, 'rgba(255,210,140,0.42)');
    }
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(8,7,10,0.25)'); q.addColorStop(1, 'rgba(8,7,10,0.6)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  };
}

// ---- the whole of it ---------------------------------------------------------------------------------------

/** What moves in it afterwards. */
export interface Hall { layout: Layout; open(on: boolean, now?: boolean): void }

export function podyezd(o: House, out?: (h: Hall) => void): SetOf {
  return (k) => {
    const rnd = mulberry32(o.seed), top = o.storeys - 1, oil = [0x7fa392, 0x86a3bd, 0xc7ad82, 0x8fae7c][Math.floor(rnd() * 4)], lime = 0xf3efe4, rail = [0x7a3b2e, 0x3d5a80, 0x5c4a38][Math.floor(rnd() * 3)];
    const M = (p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ vertexColors: true, ...p });
    const grit = k.paint(256, 256, PAINT.noise(226, 5)), speck = k.paint(256, 256, (g, w, h) => {
      g.fillStyle = '#e6e1d6'; g.fillRect(0, 0, w, h);
      const r = mulberry32(3);
      for (let i = 0; i < 900; i++) { g.fillStyle = ['#8d8578', '#b9ae9c', '#6f675c', '#f7f4ec', '#a08c74'][Math.floor(r() * 5)]; g.beginPath(); g.ellipse(r() * w, r() * h, 0.8 + r() * 2.4, 0.7 + r() * 1.6, r() * 3, 0, 7); g.fill(); }
    });
    k.stuff('oil', M({ map: grit, roughness: 0.46 }), 1.6, false);
    k.stuff('lime', M({ map: grit, roughness: 0.95 }), 1.1, false);
    k.stuff('stone', M({ map: speck, roughness: 0.55 }), 0.9);
    // the flights in front can be made to vanish: each has a paint of its own
    const flights: THREE.MeshStandardMaterial[] = [];
    for (let n = 0; n < top; n++) k.stuff('A' + n, (flights[n] = M({ map: speck, roughness: 0.7, transparent: true })), 0.9);
    const lot = (key: string): Builder => (k as unknown as { lot(n: string): Builder }).lot(key);
    const quad = (key: string, color: number, p: [number, number][], z = B): void => lot(key).quad(p[0][0], p[0][1], z, p[1][0], p[1][1], z, p[2][0], p[2][1], z, p[3][0], p[3][1], z, color);
    const BAND = 1.42, cut = 0xa7a094, line = shade(oil, 0.62), hole = DOORS[o.door];
    const list: Note[] = [];

    // ---- the wall at the back, a storey at a time ----
    for (let n = 0; n <= top; n++) {
      const y = n * H, h = y + HALF, there = n === o.at && o.door > 0, x0 = hole.x - 0.44, x1 = hole.x + 0.44;
      for (const [a, b] of there ? [[L, x0], [x1, A]] : [[L, A]]) { quad('oil', oil, [[a, y], [b, y], [b, y + BAND], [a, y + BAND]]); quad('lime', lime, [[a, y + BAND], [b, y + BAND], [b, y + H], [a, y + H]]); k.box('satin', a, y + BAND - 0.012, B, b, y + BAND + 0.012, B + 0.004, line); }
      if (there) quad('lime', lime, [[x0, y + 2.05], [x1, y + 2.05], [x1, y + H], [x0, y + H]]);
      // behind the flight that comes up to this landing
      if (n) { quad('oil', oil, [[A, y], [T, y - HALF], [T, y - HALF + BAND], [A, y + BAND]]); k.rod('satin', A, y + BAND, B + 0.002, T, y - HALF + BAND, B + 0.002, 0.012, line, 0.012, 4); quad('lime', lime, [[A, y + BAND], [T, y - HALF + BAND], [T, y + HALF], [A, y + H]].slice(0, 2).concat([[T, n === top ? y + H : y + HALF], [A, y + H]]) as [number, number][]); } else quad('oil', shade(oil, 0.5), [[A, 0], [T, 0], [T, HALF], [A, H]]);
      if (n === top) { quad('lime', lime, [[T, h], [R, h], [R, y + H], [T, y + H]]); k.box('lime', R, h, B, R + 0.01, y + H, E - 0.02, lime); continue; }
      // the half landing with its window
      const w0 = T + 0.24, w1 = R - 0.24, s0 = h + 0.92, s1 = h + 2.1;
      quad('oil', oil, [[T, h], [R, h], [R, s0], [T, s0]]); quad('oil', oil, [[T, s0], [w0, s0], [w0, h + BAND], [T, h + BAND]]); quad('oil', oil, [[w1, s0], [R, s0], [R, h + BAND], [w1, h + BAND]]);
      quad('lime', lime, [[T, h + BAND], [w0, h + BAND], [w0, s1], [T, s1]]); quad('lime', lime, [[w1, h + BAND], [R, h + BAND], [R, s1], [w1, s1]]); quad('lime', lime, [[T, s1], [R, s1], [R, h + H], [T, h + H]]);
      const f = 0xe9e6dc;
      k.box('satin', w0, s0, B - 0.12, w1, s0 + 0.05, B + 0.01, f); k.box('satin', w0, s1 - 0.05, B - 0.12, w1, s1, B + 0.01, f);
      for (const x of [w0, (w0 + w1) / 2 - 0.025, w1 - 0.05]) k.box('satin', x, s0, B - 0.12, x + 0.05, s1, B + 0.01, f);
      k.box('glass', w0, s0, B - 0.07, w1, s1, B - 0.066, 0xcfe6f2);
      k.soft('satin', (w0 + w1) / 2, s0 - 0.015, B + 0.09, w1 - w0 + 0.12, 0.035, 0.24, 0.012, f);
      k.at((w0 + w1) / 2, B, 0, () => F.radiator(k, 0.72), h);
      // what stands on the sill
      const q = Math.floor(rnd() * 4), sy = s0 + 0.003;
      if (q === 0) for (const [x, c] of [[w0 + 0.16, 0xb4553a], [w1 - 0.2, 0xd9d4ca]]) { k.turned('matt', x, sy, B + 0.1, [[0, 0], [0.05, 0], [0.07, 0.11], [0.062, 0.11], [0.05, 0.09], [0, 0.09]], c, 14); for (let i = 0; i < 9; i++) k.ball('matt', x + Math.cos(i * 2.4) * 0.05, sy + 0.16 + (i % 4) * 0.045, B + 0.1 + Math.sin(i * 2.4) * 0.05, 0.045, i % 4 ? 0x4c7a3d : 0xd9456a, 0.7); }
      else if (q === 1) { k.turned('metal', w0 + 0.2, sy, B + 0.1, [[0, 0], [0.045, 0], [0.045, 0.1], [0.04, 0.1], [0.04, 0.02], [0, 0.02]], 0xb9a25e, 16); k.rod('matt', w0 + 0.2, sy + 0.05, B + 0.1, w0 + 0.24, sy + 0.12, B + 0.12, 0.004, 0xf2efe6); } else if (q === 2) cat(k, w1 - 0.24, sy, B + 0.1, [0xc9803a, 0x4a4642, 0xe9e2d4][Math.floor(rnd() * 3)]);
      else for (const x of [w0 + 0.16, w0 + 0.32]) { k.turned('glass', x, sy, B + 0.1, [[0, 0], [0.055, 0], [0.055, 0.17], [0.04, 0.19], [0.04, 0.22]], 0xffffff, 16); k.turned('satin', x, sy + 0.005, B + 0.1, [[0, 0], [0.05, 0], [0.05, 0.15], [0, 0.15]], x < w0 + 0.2 ? 0x8a9a3a : 0xb83a24, 16); k.turned('satin', x, sy + 0.21, B + 0.1, [[0, 0.02], [0.043, 0.02], [0.043, 0]], 0xd9b04c, 16); }
    }
    const view = k.paint(384, 320, PAINT.town(o.night, true), false);
    for (let n = 0; n < top; n++) k.pic(view, (T + R) / 2, n * H + HALF + 1.6, B - 0.75, 2.3, 1.9, { glow: true, dim: o.night > 0.5 ? 0.7 : 1 });

    // ---- floors, flights and rails ----
    const slab = (x0: number, x1: number, y: number): void => { k.box('stone', x0, y - 0.03, B, x1, y, E, 0xd8d2c5); k.box('lime', x0, y - 0.2, B, x1, y - 0.03, E - 0.004, lime); k.box('matt', x0, y - 0.2, E - 0.004, x1, y - 0.03, E, cut); };
    for (let n = 0; n <= top; n++) slab(L, A, n * H);
    for (let n = 0; n < top; n++) slab(T, R, n * H + HALF);
    k.box('lime', L, o.storeys * H - 0.2, B, R, o.storeys * H, E, lime);
    const len = Math.hypot(RUN, HALF), lean = Math.atan2(HALF, RUN);
    const flight = (key: string, y: number, z0: number, z1: number, up: 1 | -1, color: number): void => {
      const X = (i: number): number => (up > 0 ? A + i * GO : T - i * GO), rz = up * lean, inner = up > 0 ? z0 + 0.05 : z1 - 0.05, hand = 0.86;
      k.soft(key, (A + T) / 2 + up * 0.03, y + HALF / 2 - 0.085, (z0 + z1) / 2, len, 0.13, z1 - z0, 0.004, shade(color, 0.86), 0, 0, rz);
      for (let i = 0; i < N; i++) { const a = X(i), b = X(i + 1), t = y + (i + 1) * RISE; k.box(key, Math.min(a, b), t - RISE - 0.03, z0, Math.max(a, b), t, z1, color); k.box(key, up > 0 ? a - 0.004 : a - 0.03, t - 0.03, z0, up > 0 ? a + 0.03 : a + 0.004, t + 0.002, z1, shade(color, 0.72)); }
      for (let i = 0; i < N; i++) k.rod(key, (X(i) + X(i + 1)) / 2, y + (i + 1) * RISE, inner, (X(i) + X(i + 1)) / 2, y + (i + 0.5) * RISE + hand, inner, 0.009, 0x55585c, 0.009, 6);
      k.soft(key, (A + T) / 2, y + HALF / 2 + hand + 0.01, inner, len + 0.05, 0.045, 0.06, 0.018, rail, 0, 0, rz);
    };
    for (let n = 0; n < top; n++) { flight('A' + n, n * H, 0.05, E, 1, 0xcfc8ba); flight('stone', n * H + HALF, B, -0.05, -1, 0xcfc8ba); k.soft('satin', T + 0.03, n * H + HALF + 0.87, 0, 0.055, 0.05, 0.25, 0.02, rail); k.soft('satin', A - 0.03, (n + 1) * H + 0.87, 0, 0.055, 0.05, 0.25, 0.02, rail); }
    // the last landing ends at a rail, the first has nothing below it but the cellar
    k.soft('satin', A - 0.03, top * H + 0.87, E / 2, 0.055, 0.05, E, 0.02, rail);
    for (let z = 0.1; z < E; z += 0.16) k.rod('metal', A - 0.03, top * H, z, A - 0.03, top * H + 0.86, z, 0.009, 0x55585c, 0.009, 6);
    quad('oil', oil, [[A + 0.22, 0], [T, 0], [T, HALF - 0.14], [A + 0.24, 0.02]], E - 0.06); quad('oil', oil, [[T, 0], [R, 0], [R, HALF - 0.2], [T, HALF - 0.2]], E - 0.06);
    k.box('metal', T + 0.32, 0, E - 0.06, T + 1.0, 1.02, E - 0.03, 0x6d6457); for (let i = 0; i < 6; i++) k.rod('metal', T + 0.4 + i * 0.104, 0.06, E - 0.02, T + 0.4 + i * 0.104, 0.96, E - 0.02, 0.008, 0x4a443b, 0.008, 6);
    list.push({ x: T + 0.66, y: 1.1, z: E - 0.05, w: 0.42, h: 0.1, px: 300, draw: (g, w, h) => type(g, 'PODVAL', w / 2, h / 2, h * 0.8, '#5d2a22', 800) });

    // ---- the outer walls, cut through, and who lives behind them ----
    k.stuff('bricks', M({ map: k.paint(256, 256, PAINT.brick(0xb98563, '#8f7d68')), roughness: 0.95 }), 0.9, false);
    const high = o.storeys * H;
    for (let n = 0; n <= top; n++) {
      const y = n * H, h = y + HALF, z1 = E - 0.02;
      k.box('oil', L - 0.01, y, B, L, y + BAND, z1, oil); k.box('lime', L - 0.01, y + BAND, B, L, y + H, z1, lime); k.box('satin', L - 0.01, y + BAND - 0.012, B, L + 0.004, y + BAND + 0.012, z1, line);
      if (n < top) { k.box('oil', R, h, B, R + 0.01, h + BAND, z1, oil); k.box('lime', R, h + BAND, B, R + 0.01, h + H, z1, lime); k.box('satin', R - 0.004, h + BAND - 0.012, B, R + 0.01, h + BAND + 0.012, z1, line); }
    }
    for (const [a, b] of [[L - 0.34, L - 0.01], [R + 0.01, R + 0.34]]) { k.box('bricks', a, 0, B, b, high, E, 0xffffff); }
    k.box('matt', L - 5.4, -0.3, B - 1, R + 5.4, -0.03, E + 0.03, 0x4a4640); k.box('matt', L - 5.4, -3.4, B - 1, R + 5.4, -0.3, E - 0.02, 0x2c2822);
    if (!k.few) {
      const homes = [0, 1, 2, 3].map((i) => k.paint(400, 320, nextDoor(i), false));
      for (let n = 0; n < o.storeys; n++) for (const s of [0, 1]) { k.pic(homes[(n * 2 + s * 3 + o.seed) % 4], s ? R + 2.04 : L - 2.04, n * H + 1.3, E - 0.35, 3.4, 2.6, { glow: true, dim: 0.62 }); k.box('matt', s ? R + 0.34 : L - 3.74, n * H + 2.6, E - 0.5, s ? R + 3.74 : L - 0.34, n * H + H, E, shade(cut, 0.55)); }
      for (const x of [L - 3.9, R + 3.74]) k.box('bricks', x, 0, E - 0.5, x + 0.16, high, E, 0x8a8078);
    }

    // ---- doors ----
    const skins = [0x6b3f28, 0x4a3226, 0x7c5636, 0x5a6470, 0x3c4a42, 0x8a6a4a];
    for (let n = 0; n <= top; n++) {
      for (const d of doorsOf(n, o.lift)) {
        const q = DOORS[d], y = n * H, mine = n === o.at && d === o.door, face = skins[Math.floor(rnd() * skins.length)], sill = 0.1 + Math.floor(rnd() * 3);
        k.at(q.x, q.z, q.ry, () => {
          if (!mine) { F.door(k, face); if (face === 0x4a3226) for (let i = 0; i < 5; i++) for (let j = 0; j < 9; j++) k.ball('metal', -0.3 + i * 0.15, 0.24 + j * 0.2, 0.052, 0.008, 0xd9b04c); }
          k.soft('cloth', 0, 0.008, 0.36, 0.62, 0.016, 0.38, 0.006, [0x6b4a3a, 0x3f5a48, 0x4a4f63][Math.floor(sill)]);
          k.soft('satin', 0.6, 1.16, 0.02, 0.05, 0.08, 0.025, 0.008, 0xf2efe6); k.ball('satin', 0.6, 1.16, 0.036, 0.011, mine ? 0xd8322b : 0x2b2c2e);
          // who lives here leaves his things in front of the door, as everywhere
          const s = rnd();
          if (s < 0.4) for (const e of [-1, 1]) k.soft('satin', -0.18 + e * 0.05, 0.05, 0.3, 0.085, 0.07, 0.25, 0.03, [0x1f1d1c, 0x7c2f2a, 0x2f4a7a][Math.floor(s * 7.4)], 0, e * 0.06);
          else if (s < 0.52 && d === 2) { k.ball('cloth', 0.62, 0.17, 0.2, 0.18, 0xc7a978, 1.05); for (let i = 0; i < 6; i++) k.ball('satin', 0.62 + Math.cos(i * 2.1) * 0.09, 0.35, 0.2 + Math.sin(i * 2.1) * 0.08, 0.045, 0xb5672a); }
        }, y);
        const lx = d === 0 ? q.x + 0.012 : q.x, lz = d === 0 ? q.z : q.z + 0.008;
        list.push({ x: lx, y: y + 2.24, z: lz, ry: q.ry, w: 0.23, h: 0.15, px: 420, draw: plate(numberOf(o, n, d)) });
      }
      // the number of the storey, painted by hand
      list.push({ x: n ? -2.09 : -1.2, y: n * H + (n ? 2.22 : 2.02), z: B + 0.006, w: 0.26, h: 0.28, px: 260, draw: (g, w, h) => type(g, String(n + 1), w / 2, h * 0.55, h * 1.05, n === o.at ? '#c4302b' : '#6b655a', 800) });
      // a lamp under the ceiling of every landing
      k.turned('glow', -2.05, n * H + 2.47, 0.35, [[0, 0], [0.06, 0.015], [0.085, 0.06], [0.06, 0.1], [0, 0.1]], 0xffe9bf, 16); k.rod('matt', -2.05, n * H + 2.56, 0.35, -2.05, n * H + 2.6, 0.35, 0.09, 0x4b4742);
      if (o.lift) k.at(-1.46, B, 0, () => {
        k.box('satin', -0.5, 0, 0, 0.5, 2.12, 0.03, 0x8f8a80); k.box('metal', -0.42, 0.02, 0.03, -0.006, 2.02, 0.045, 0x9ba1a5); k.box('metal', 0.006, 0.02, 0.03, 0.42, 2.02, 0.045, 0x9ba1a5); k.box('matt', -0.006, 0.02, 0.03, 0.006, 2.02, 0.032, 0x17181a);
        k.soft('satin', 0.6, 1.12, 0.02, 0.09, 0.16, 0.025, 0.01, 0x3a3d42); k.ball('glow', 0.6, 1.12, 0.036, 0.016, 0xff6a3a);
      }, n * H);
    }
    // the ground floor: the iron door with daylight in its crack, letter boxes, a notice board, somebody's bicycle
    k.at(L, 0.35, PI / 2, () => { k.box('satin', -0.52, 0, 0, 0.52, 2.16, 0.05, 0x3d4147); k.box('metal', -0.44, 0.02, 0.05, 0.44, 2.06, 0.075, 0x5b626b); k.box('glow', 0.44, 0.02, 0.05, 0.452, 2.06, 0.078, o.night > 0.5 ? 0x5a6a9a : 0xfff6dc); k.rod('chrome', 0.34, 0.95, 0.12, 0.34, 1.25, 0.12, 0.012, 0xc9ccce); });
    if (!o.lift) k.at(-1.5, B, 0, () => {
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { const x = -0.42 + c * 0.28, y = 1.02 + r * 0.24; k.box('satin', x - 0.13, y, 0, x + 0.13, y + 0.22, 0.13, 0x4a6f9c); k.box('matt', x - 0.08, y + 0.16, 0.13, x + 0.08, y + 0.175, 0.132, 0x15181d); list.push({ x: -1.5 + x, y: y + 0.075, z: B + 0.134, w: 0.1, h: 0.07, px: 300, draw: (g, w, h) => type(g, String(o.first + r * 4 + c), w / 2, h / 2, h * 0.95, '#f3efe2', 700) }); }
    });
    list.push(
      { x: o.lift ? -2.09 : -1.72, y: o.lift ? 1.66 : 2.04, z: B + 0.012, w: 0.24, h: 0.32, px: 420, draw: paper(['E’LON', 'Ertaga soat', '10 dan 17 gacha', 'issiq suv', 'bo‘lmaydi!']) },
      { x: A + 0.9, y: H + 0.62, z: B + 0.012, w: 0.62, h: 0.2, px: 260, draw: (g, w, h) => { g.save(); g.translate(w / 2, h / 2); g.rotate(-0.04); type(g, 'Bobur + Aziza', 0, 0, h * 0.62, 'rgba(47,74,122,0.75)', 700, '"Segoe Print", "Bradley Hand", cursive'); g.restore(); } },
      { x: -2.09, y: H + 1.7, z: B + 0.012, w: 0.21, h: 0.28, px: 420, draw: paper(['INTERNET', '100 Mbit', 'ertaga', 'ulaymiz!'], '#ffe9a8') },
    );
    if (o.lift) list.push({ x: -1.46, y: 1.62, z: B + 0.052, w: 0.34, h: 0.24, px: 420, draw: paper(['LIFT', 'ISHLAMAYDI'], '#fbf8ee', '#b3261e') });
    if (o.storeys > 2) list.push({ x: -2.09, y: 2 * H + 1.7, z: B + 0.012, w: 0.24, h: 0.28, px: 420, draw: paper(['Qo‘shnilar!', 'Kechasi soat 11 dan', 'keyin parmalamaylik.', '12-xonadon'], '#eef3f7') });
    if (!o.lift) bicycle(k, -1.52, B + 0.2);
    notes(k, list);

    // ---- the flat the parcel is for: a hall with a carpet on the wall, behind a door that opens ----
    const pivot = new THREE.Group();
    if (o.door > 0) {
      const y = o.at * H, d = 1.15, x0 = hole.x - 0.62, x1 = hole.x + 0.62, z0 = B - 0.02 - d, warm = new THREE.MeshStandardMaterial({ map: k.paint(128, 128, PAINT.paper(0xe2cfa2, 0xb08c54, 0)), roughness: 0.95, vertexColors: true, emissive: 0xffc98a, emissiveIntensity: 0.16 });
      k.stuff('home', warm, 0.6, false);
      k.box('home', x0, y, z0 - 0.02, x1, y + 2.4, z0, 0xffffff); k.box('home', x0 - 0.02, y, z0, x0, y + 2.4, B - 0.02, 0xffffff); k.box('home', x1, y, z0, x1 + 0.02, y + 2.4, B - 0.02, 0xffffff); k.box('wood', x0, y - 0.02, z0, x1, y + 0.002, B, 0xa9794c); k.box('home', x0, y + 2.4, z0, x1, y + 2.42, B - 0.02, 0xffffff);
      k.pic(k.paint(256, 320, PAINT.carpet(), false), hole.x + 0.1, y + 1.45, z0 + 0.012, 0.86, 1.06, { rough: 1 });
      for (let i = 0; i < 3; i++) k.soft('cloth', x0 + 0.06, y + 1.32, z0 + 0.25 + i * 0.26, 0.1, 0.72, 0.2, 0.05, [0x3b4660, 0x8b3a34, 0x4c5a40][i]);
      for (const e of [-1, 1]) k.soft('cloth', hole.x + 0.3 + e * 0.05, y + 0.035, B - 0.34, 0.08, 0.05, 0.22, 0.024, 0xb8354a, 0, e * 0.08);
      k.box('satin', hole.x - 0.5, y, B - 0.02, hole.x - 0.43, y + 2.1, B + 0.05, 0x8a5a38); k.box('satin', hole.x + 0.43, y, B - 0.02, hole.x + 0.5, y + 2.1, B + 0.05, 0x8a5a38); k.box('satin', hole.x - 0.5, y + 2.03, B - 0.02, hole.x + 0.5, y + 2.1, B + 0.05, 0x8a5a38);
      const leaf = new Kit(k.few);
      leaf.box('wood', 0, 0.01, -0.02, 0.86, 2.03, 0.02, 0x7a4a2c); for (const [a, b] of [[0.2, 0.92], [1.08, 1.86]]) { leaf.box('wood', 0.13, a, 0.02, 0.73, b, 0.028, shade(0x7a4a2c, 0.86)); leaf.box('wood', 0.17, a + 0.04, 0.028, 0.69, b - 0.04, 0.035, shade(0x7a4a2c, 1.08)); }
      leaf.rod('chrome', 0.78, 1.0, 0.02, 0.78, 1.0, 0.07, 0.011, 0xd8d6d0); leaf.rod('chrome', 0.78, 1.0, 0.07, 0.67, 1.0, 0.07, 0.009, 0xd8d6d0); leaf.ball('gloss', 0.43, 1.52, 0.022, 0.014, 0x15161a);
      leaf.done(); k.own(leaf);
      pivot.add(leaf.root); pivot.position.set(hole.x - 0.43, y + 0.01, B + 0.01);
      k.root.add(pivot);
      k.lamp(hole.x, y + 2.0, B - 0.5, 0xffc98a, 2.6, 3.4);
    }
    let want = 0;
    k.moving.push((_t, dt) => { pivot.rotation.y += (want - pivot.rotation.y) * Math.min(1, dt * 5.5); });

    // light from the storey the player is on, whatever that is
    const bulb = k.lamp(-1.6, 2.3, 0.9, 0xffe2b4, 5.5, 7.5);
    let fadeN = -1;
    const layout: Layout = {
      cam: [-0.4, 2.2, 6.6, -0.4, 1.2, 0], floor: [L, B, R, E], sun: [1.6, 5.2, 7.5, o.night > 0.5 ? 1.0 : 1.9, o.night > 0.5 ? 0xffe0b8 : 0xfff3e0], env: o.night > 0.5 ? 0.34 : 0.5, hemi: 0.42, back: 0x100e0d, pace: 3.1,
      ground: heightAt,
      view: (m, tall) => { const y = m.p.group.position.y, x = m.x; return tall ? [x * 0.72 - 0.1, y + 2.5, 6.7, x * 0.8 - 0.1, y + 1.32, 0] : [x * 0.4 - 0.1, y + 2.1, 6.7, x * 0.46 - 0.1, y + 1.2, 0]; },
      // the stairs lead the feet: "ahead" is up, "back" is down, whichever way the flight goes
      steer: (x, z, vx, vz) => {
        const v = Math.hypot(vx, vz);
        if (Math.abs(vz) < Math.abs(vx) * 0.9 || x <= A + 0.04) return [vx, vz];
        const up = vz < 0;
        if (x < T) return [(z > 0) === up ? v : -v, 0];
        return up ? (z < -0.55 ? [-v, 0] : [vx, vz]) : z > 0.55 ? [-v, 0] : [vx, vz];
      },
      hold: (m) => {
        const y = m.p.group.position.y;
        // no way into the cellar, and none on to the roof
        if (y < 0.4 && m.z < 0.34 && m.x > A - 0.26 && m.x < T) m.x = A - 0.26;
        if (y > top * H - 0.3 && m.z > -0.1 && m.x > A - 0.28) m.x = A - 0.28;
      },
    };
    k.moving.push((_t, dt) => {
      const m = layout.who?.();
      if (!m) return;
      const y = m.p.group.position.y, n = Math.floor((y + 0.05) / H);
      bulb.position.y += (y + 2.35 - bulb.position.y) * Math.min(1, dt * 4);
      // on the flight at the back the one in front of him, half a storey higher, would hide his head
      fadeN = m.x > A - 0.5 && m.x < T + 0.7 && m.z < 0.15 ? Math.round((y - HALF * 0.5) / H + 0.25) : -1;
      for (let i = 0; i < flights.length; i++) { const f = flights[i], to = i === fadeN && i > n ? 0.12 : 1; f.opacity += (to - f.opacity) * Math.min(1, dt * 9); f.depthWrite = f.opacity > 0.6; }
    });
    out?.({ layout, open: (on, now) => { want = on ? -1.75 : 0; if (now) pivot.rotation.y = want; } });
    return layout;
  };
}

/** Asleep, and not to be disturbed. */
function cat(k: Kit, x: number, y: number, z: number, c: number): void {
  k.ball('matt', x, y + 0.06, z, 0.1, c, 0.62, 1.25, 0.95); k.ball('matt', x - 0.1, y + 0.075, z + 0.04, 0.055, c, 0.9);
  for (const e of [-1, 1]) k.rod('matt', x - 0.1 + e * 0.03, y + 0.11, z + 0.03, x - 0.1 + e * 0.036, y + 0.15, z + 0.03, 0.016, shade(c, 0.85), 0.002, 6);
  k.soft('matt', x + 0.05, y + 0.02, z + 0.09, 0.2, 0.03, 0.03, 0.014, shade(c, 0.8), 0, 0.25);
}
/** Chained to nothing in particular. */
function bicycle(k: Kit, x: number, z: number): void {
  k.at(x, z, 0.06, () => {
    const c = 0x2f7a5a, ring = (cx: number): void => { for (let i = 0; i < 18; i++) { const a = (i / 18) * PI * 2, b = ((i + 1) / 18) * PI * 2, r = 0.3; k.rod('matt', cx + Math.cos(a) * r, 0.32 + Math.sin(a) * r, 0, cx + Math.cos(b) * r, 0.32 + Math.sin(b) * r, 0, 0.018, 0x1b1c1e, 0.018, 6); if (i % 3 === 0) k.rod('chrome', cx, 0.32, 0, cx + Math.cos(a) * r, 0.32 + Math.sin(a) * r, 0, 0.003, 0xc9ccce, 0.003, 4); } };
    ring(-0.5); ring(0.5);
    for (const [a, b, p, q] of [[-0.5, 0.32, -0.12, 0.36], [-0.5, 0.32, -0.2, 0.74], [-0.12, 0.36, -0.22, 0.86], [-0.12, 0.36, 0.36, 0.76], [-0.2, 0.74, 0.34, 0.78], [0.5, 0.32, 0.33, 0.94]]) k.rod('satin', a, b, 0, p, q, 0, 0.016, c, 0.016, 8);
    k.soft('matt', -0.24, 0.88, 0, 0.24, 0.05, 0.12, 0.024, 0x1b1c1e); k.rod('chrome', 0.33, 0.94, -0.24, 0.33, 0.94, 0.24, 0.012, 0xc9ccce, 0.012, 8);
  });
}
