// Set pieces along the road: towns, the taxi stand, the Tezride point, the choyxona, melon
// stalls, the gas station, the police post, cameras and every road sign. Each piece is built in
// road-local axes (x to the left of travel, z forward, origin on the centre line) and merged in.
import * as THREE from 'three';
import { Builder, mat } from '../engine/geo';
import { SIGNS, type SignAtlas, type SignStyle } from '../engine/textures';
import { SERVICE, TRAFFIC_COLORS, buildCar } from '../engine/cars';
import type { Quality } from '../engine/world';
import { CITIES, ROAD, type RouteDef } from './config';
import { poseAt, type Path, type PathSection, type RoadPlan } from './path';

export type Layer = 'flat' | 'decal' | 'glow' | 'sign' | 'apart' | 'shops' | 'mahalla';
export type TreeKind = 'poplar' | 'round' | 'bush' | 'rock' | 'tuft';

export interface Ctx {
  plan: RoadPlan;
  path: Path;
  route: RouteDef;
  rnd: () => number;
  quality: Quality;
  atlas: SignAtlas;
  /** merge a piece built in local axes at distance `s` along the road */
  place(piece: Builder, s: number, layer?: Layer, d?: number): void;
  tree(kind: TreeKind, s: number, d: number, scale: number, tint?: number, yOff?: number, wide?: number): void;
  edgeR(s: number): number;
  groundY(s: number, d: number): number;
  /** keep trees off a stretch of roadside: side 1 left, −1 right, 0 both */
  reserve(s0: number, s1: number, side: number): void;
  /** a whole object (a parked car) shown only when the player is near */
  addObject(obj: THREE.Object3D, s: number): void;
  kmLeft(s: number): number;
}

const EL = ROAD.lane + ROAD.shoulder;
const TEZ_BLUE = 0x0c73fe;
const TEZ_AMBER = 0xfbab0e;

const STYLE = {
  blue: (text: string): SignStyle => ({ text, bg: '#1d5fb8', fg: '#ffffff' }),
  white: (text: string): SignStyle => ({ text, bg: '#f7f7f2', fg: '#17130f' }),
  brown: (text: string): SignStyle => ({ text, bg: '#7a4a22', fg: '#fff3d6' }),
  taxi: (text: string): SignStyle => ({ text, bg: '#f2c318', fg: '#1c1c1c' }),
  tez: (text: string): SignStyle => ({ text, bg: '#0c73fe', fg: '#ffffff', accent: '#fbab0e' }),
  teal: (text: string): SignStyle => ({ text, bg: '#0f6f73', fg: '#fff3d6', accent: '#e0b354' }),
  melon: (text: string): SignStyle => ({ text, bg: '#2f7d32', fg: '#fff7c2', accent: '#f0c93a' }),
  shop: (text: string): SignStyle => ({ text, bg: '#a3331f', fg: '#fff3d6' }),
  arch: (text: string): SignStyle => ({ text, bg: '#fbf7ec', fg: '#0f6f73', accent: '#1ea5ab' }),
};

type UV = [number, number, number, number];

/** A board facing the driver who is coming along +z (its face looks back down the road). */
function boardBack(sign: Builder, flat: Builder, cx: number, y0: number, z: number, w: number, h: number, uv: UV, backing = true): void {
  sign.quad(cx + w / 2, y0, z, cx - w / 2, y0, z, cx - w / 2, y0 + h, z, cx + w / 2, y0 + h, z, 0xffffff, uv);
  if (backing) flat.box(cx - w / 2 - 0.04, y0 - 0.04, z + 0.02, cx + w / 2 + 0.04, y0 + h + 0.04, z + 0.1, 0x8a8f95);
}

/** A board on the right-hand side that faces the road. */
function boardRoad(sign: Builder, flat: Builder, x: number, y0: number, cz: number, w: number, h: number, uv: UV): void {
  sign.quad(x, y0, cz + w / 2, x, y0, cz - w / 2, x, y0 + h, cz - w / 2, x, y0 + h, cz + w / 2, 0xffffff, uv);
  flat.box(x - 0.1, y0 - 0.04, cz - w / 2 - 0.04, x - 0.02, y0 + h + 0.04, cz + w / 2 + 0.04, 0x8a8f95);
}

/** A person who only stands or sits there: six boxes, no animation. */
function figure(b: Builder, x: number, y: number, z: number, shirt: number, pants: number, sit = false, hat?: number): void {
  const skin = 0xd6a47a;
  if (sit) {
    b.box(x - 0.2, y, z - 0.14, x + 0.2, y + 0.55, z + 0.14, shirt);
    b.box(x - 0.2, y, z + 0.14, x + 0.2, y + 0.16, z + 0.5, pants);
    b.box(x - 0.1, y + 0.6, z - 0.1, x + 0.1, y + 0.83, z + 0.1, skin);
    if (hat !== undefined) b.box(x - 0.11, y + 0.82, z - 0.11, x + 0.11, y + 0.9, z + 0.11, hat);
    return;
  }
  b.box(x - 0.17, y, z - 0.09, x - 0.02, y + 0.84, z + 0.09, pants);
  b.box(x + 0.02, y, z - 0.09, x + 0.17, y + 0.84, z + 0.09, pants);
  b.box(x - 0.21, y + 0.84, z - 0.12, x + 0.21, y + 1.44, z + 0.12, shirt);
  b.box(x - 0.31, y + 0.9, z - 0.07, x - 0.21, y + 1.42, z + 0.07, shirt);
  b.box(x + 0.21, y + 0.9, z - 0.07, x + 0.31, y + 1.42, z + 0.07, shirt);
  b.box(x - 0.11, y + 1.49, z - 0.11, x + 0.11, y + 1.73, z + 0.11, skin);
  b.box(x - 0.115, y + 1.68, z - 0.115, x + 0.115, y + 1.76, z + 0.115, hat ?? 0x17120f);
}

const SHIRTS = [0xf2f2ee, 0x2d4a7a, 0x7a1420, 0x3a6b4a, 0xd9a441, 0x5a5f66, 0x8e4a8a, 0x2f8f9d];

export function addProps(ctx: Ctx): void {
  const { path: p, plan, route, rnd, atlas } = ctx;
  const secs = p.sections;
  const from = CITIES[route.from];
  const to = CITIES[route.to];

  // ---- art that the sign atlas cannot write: round limits and warning triangles ----
  const artCell = (key: string): { uv: UV; px: number; py: number } => {
    const uv = atlas.cell({ text: '', bg: '#000000' + key, fg: '#000000' }) as UV;
    const px = Math.floor(uv[0] * 1024 / 512) * 512;
    const py = Math.floor(((1 - uv[3]) * 2048) / 128) * 128;
    atlas.ctx.clearRect(px, py, 512, 128);
    return { uv, px, py };
  };
  const sub = (cell: { uv: UV }, k: number): UV => {
    const w = (cell.uv[2] - cell.uv[0]) / 4;
    return [cell.uv[0] + w * k + 0.001, cell.uv[1], cell.uv[0] + w * (k + 1) - 0.001, cell.uv[3]];
  };
  const g = atlas.ctx;
  const limits = artCell('a');
  const LIMIT_IDX: Record<number, number> = { 60: 0, 70: 1, 100: 2 };
  [60, 70, 100].forEach((v, k) => {
    const cx = limits.px + k * 128 + 64, cy = limits.py + 64;
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(cx, cy, 60, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#d42027'; g.lineWidth = 14;
    g.beginPath(); g.arc(cx, cy, 52, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#17130f';
    g.font = `800 ${v >= 100 ? 50 : 62}px "Montserrat Variable", Montserrat, Arial, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(v), cx, cy + 3);
  });
  {
    // a camera plate
    const x = limits.px + 3 * 128, y = limits.py;
    g.fillStyle = '#f7f7f2'; g.fillRect(x + 6, y + 22, 116, 84);
    g.strokeStyle = '#17130f'; g.lineWidth = 5; g.strokeRect(x + 8, y + 24, 112, 80);
    g.fillStyle = '#17130f'; g.fillRect(x + 30, y + 48, 50, 32);
    g.beginPath(); g.moveTo(x + 80, y + 58); g.lineTo(x + 100, y + 46); g.lineTo(x + 100, y + 82); g.lineTo(x + 80, y + 70); g.fill();
    g.fillStyle = '#f7f7f2'; g.beginPath(); g.arc(x + 55, y + 64, 9, 0, Math.PI * 2); g.fill();
  }
  const warns = artCell('b');
  const triangle = (k: number, draw: (cx: number, cy: number) => void): void => {
    const x = warns.px + k * 128, y = warns.py;
    g.fillStyle = '#d42027';
    g.beginPath(); g.moveTo(x + 64, y + 4); g.lineTo(x + 124, y + 122); g.lineTo(x + 4, y + 122); g.closePath(); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(x + 64, y + 28); g.lineTo(x + 104, y + 110); g.lineTo(x + 24, y + 110); g.closePath(); g.fill();
    g.fillStyle = '#17130f'; g.strokeStyle = '#17130f';
    draw(x + 64, y + 84);
  };
  triangle(0, (cx, cy) => {
    // winding road
    g.lineWidth = 8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - 10, cy + 20); g.bezierCurveTo(cx - 10, cy, cx + 14, cy + 4, cx + 10, cy - 14); g.bezierCurveTo(cx + 8, cy - 24, cx - 6, cy - 22, cx - 4, cy - 34); g.stroke();
  });
  triangle(1, (cx, cy) => {
    // a sheep
    g.beginPath(); g.ellipse(cx, cy, 20, 12, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(cx + 20, cy - 8, 7, 0, Math.PI * 2); g.fill();
    g.fillRect(cx - 14, cy + 8, 5, 14); g.fillRect(cx + 8, cy + 8, 5, 14);
  });
  triangle(2, (cx, cy) => {
    g.font = '800 58px "Montserrat Variable", Montserrat, Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('!', cx, cy - 2);
  });
  {
    // the Tezride pin: a blue drop with a bolt
    const x = warns.px + 3 * 128, y = warns.py;
    g.fillStyle = '#0c73fe';
    g.beginPath(); g.arc(x + 64, y + 50, 40, Math.PI * 0.85, Math.PI * 0.15); g.lineTo(x + 64, y + 124); g.closePath(); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x + 64, y + 50, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fbab0e';
    g.beginPath(); g.moveTo(x + 72, y + 28); g.lineTo(x + 52, y + 54); g.lineTo(x + 62, y + 54); g.lineTo(x + 56, y + 74); g.lineTo(x + 78, y + 46); g.lineTo(x + 67, y + 46); g.closePath(); g.fill();
  }
  atlas.texture.needsUpdate = true;

  // ---- small builders ----
  const post = (b: Builder, x: number, z: number, h: number, r = 0.07, color = 0x6c7177): void => {
    b.box(x - r, -0.3, z - r, x + r, h, z + r, color);
  };

  /** A text board on posts, right of the road unless `left`. */
  const textSign = (s: number, style: SignStyle, w: number, h: number, y0 = 2.3, out = 2.3, left = false): void => {
    const flat = new Builder();
    const sign = new Builder();
    const cx = left ? EL + out + w / 2 - 1 : -(ctx.edgeR(s) + out + w / 2 - 1);
    post(flat, cx - w * 0.32, 0.06, y0 + h);
    post(flat, cx + w * 0.32, 0.06, y0 + h);
    // the board hangs in front of its posts
    boardBack(sign, flat, cx, y0, -0.17, w, h, atlas.cell(style) as UV);
    ctx.place(flat, s, 'flat');
    ctx.place(sign, s, 'sign');
  };

  const artSign = (s: number, uv: UV, size = 1.05, y0 = 2.0, out = 1.25, extra?: UV): void => {
    const flat = new Builder();
    const sign = new Builder();
    const cx = -(ctx.edgeR(s) + out);
    post(flat, cx, 0.05, y0 + size);
    boardBack(sign, flat, cx, y0, -0.07, size, size, uv, false);
    if (extra) boardBack(sign, flat, cx, y0 - 0.74, -0.07, size * 0.9, size * 0.7, extra, false);
    ctx.place(flat, s, 'flat');
    ctx.place(sign, s, 'sign');
  };

  const lamp = (s: number, side: number, h = 7): void => {
    const flat = new Builder();
    const glow = new Builder();
    const x = side > 0 ? EL + 0.9 : -(ctx.edgeR(s) + 0.9);
    post(flat, x, 0, h, 0.08, 0x5a5d62);
    const ax = x - side * 1.6;
    flat.box(Math.min(x, ax), h - 0.12, -0.06, Math.max(x, ax), h, 0.06, 0x5a5d62);
    glow.box(ax - 0.28, h - 0.2, -0.16, ax + 0.28, h - 0.1, 0.16, 0xfff0c4, { bottom: true });
    ctx.place(flat, s, 'flat');
    ctx.place(glow, s, 'glow');
  };

  const parked = (s: number, d: number, yaw: number, dims = SERVICE.police.dims, look = SERVICE.police.look): void => {
    const car = buildCar(dims, look);
    const o = poseAt(p, s, d, { x: 0, y: 0, z: 0, h: 0, g: 0 });
    car.group.position.set(o.x, o.y, o.z);
    car.group.rotation.y = o.h + yaw;
    ctx.addObject(car.group, s);
  };

  // ---- limits, names and distances, section by section ----
  let prevLimit = 0;
  secs.forEach((sec: PathSection, k: number) => {
    const s0 = sec.s0;
    if (sec.limit !== prevLimit && sec.region !== 'tunnel') {
      const at = k === 0 ? plan.startS + 46 : s0 + 16;
      artSign(at, sub(limits, LIMIT_IDX[sec.limit] ?? 1));
      if (sec.s1 - s0 > 500) artSign(s0 + (sec.s1 - s0) * 0.55, sub(limits, LIMIT_IDX[sec.limit] ?? 1));
      prevLimit = sec.limit;
    }
    if ((sec.region === 'village' || (sec.region === 'city' && k > 0)) && sec.name) {
      textSign(s0 + 6, STYLE.white(sec.name.toUpperCase()), 3.8, 0.95, 1.5, 1.9);
    }
    if (sec.region === 'steppe' || sec.region === 'valley') {
      textSign(s0 + 70, STYLE.blue(`${to.sign}  ${ctx.kmLeft(s0 + 70)} km`), 5.6, 1.4, 2.5, 2.6);
    }
    if (sec.region === 'pass' && (k === 0 || secs[k - 1].region !== 'pass') && secs.slice(0, k).every((q) => q.region !== 'pass')) {
      textSign(s0 + 34, STYLE.brown('QAMCHIQ DOVONI · 2268 m'), 6.2, 1.5, 2.5, 2.8);
    }
  });
  // warning before every tight bend
  for (let i = 2; i < p.n - 2; i++) {
    if (Math.abs(p.k[i]) > 1 / 140 && Math.abs(p.k[i - 1]) <= 1 / 140 && p.tun[i] < 0.5) {
      const s = i * p.step - 46;
      if (s > 0) artSign(s, sub(warns, 0), 1.2, 1.9);
    }
  }

  // ---- towns ----
  const TINT = [0xffffff, 0xf3e9d2, 0xe6ecef, 0xf2ddd0, 0xe4e9d8, 0xf7efc9];
  const pitak = plan.features.find((f) => f.kind === 'pitak');
  const building = (s: number, side: number, w: number, depth: number, h: number, kind: 'apart' | 'shops' | 'mahalla', gap = 7.4): void => {
    const walls = new Builder();
    const flat = new Builder();
    const x0 = side > 0 ? EL + gap : -(ctx.edgeR(s) + gap + depth);
    const tiles = kind === 'apart' ? [12, 12] : kind === 'shops' ? [10, 14] : [12, 6];
    walls.box(x0, 0.1, -w / 2, x0 + depth, h, w / 2, TINT[Math.floor(rnd() * TINT.length)], { top: null, tileU: tiles[0], tileV: tiles[1] });
    if (kind === 'mahalla') {
      // a pitched roof with its ridge along the road
      const xm = x0 + depth / 2, hr = h + 2.1, e = 0.45;
      const col = rnd() < 0.5 ? 0x8c4b38 : 0x7e868e;
      flat.quad(x0 + depth + e, h, w / 2 + e, x0 + depth + e, h, -w / 2 - e, xm, hr, -w / 2 - e, xm, hr, w / 2 + e, col);
      flat.quad(x0 - e, h, -w / 2 - e, x0 - e, h, w / 2 + e, xm, hr, w / 2 + e, xm, hr, -w / 2 - e, col);
      for (const z of [-w / 2, w / 2]) {
        flat.tri(x0, h, z, x0 + depth, h, z, xm, hr, z, 0xe9dfca);
        flat.tri(x0 + depth, h, z, x0, h, z, xm, hr, z, 0xe9dfca);
      }
    } else {
      flat.box(x0 - 0.25, h, -w / 2 - 0.25, x0 + depth + 0.25, h + 0.5, w / 2 + 0.25, 0x5b5f66);
      if (rnd() < 0.5) flat.box(x0 + depth * 0.3, h + 0.5, -1.5, x0 + depth * 0.6, h + 2.2, 1.5, 0x8a8f95);
    }
    ctx.place(walls, s, kind);
    ctx.place(flat, s, 'flat');
  };

  for (const sec of secs) {
    if (sec.region === 'city') {
      for (const side of [1, -1]) {
        let z = sec.s0 + 14;
        while (z < sec.s1 - 14) {
          const shops = rnd() < 0.42;
          const w = shops ? 20 : 24 + Math.floor(rnd() * 2) * 12;
          const h = shops ? 14 : 12 + Math.floor(rnd() * 3) * 6;
          const mid = z + w / 2;
          if (mid + w / 2 < sec.s1 - 4) building(mid, side, w, 12, h, shops ? 'shops' : 'apart');
          z += w + 5 + rnd() * 9;
        }
        for (let s = sec.s0 + 20; s < sec.s1 - 10; s += 36) lamp(s + (side > 0 ? 0 : 18), side);
      }
    } else if (sec.region === 'village') {
      let mosque = false;
      for (const side of [1, -1]) {
        let z = sec.s0 + 16;
        while (z < sec.s1 - 16) {
          const mid = z + 6;
          const edge = side > 0 ? EL : ctx.edgeR(mid);
          if (side > 0 && !mosque && z > sec.s0 + (sec.s1 - sec.s0) * 0.45) {
            mosque = true;
            const b = new Builder();
            const x0 = EL + 12;
            b.box(x0, 0, -5, x0 + 10, 6.4, 5, 0xf1ead9);
            b.box(x0 - 0.2, 6.4, -5.2, x0 + 10.2, 6.9, 5.2, 0x1ea5ab);
            const dome = new THREE.SphereGeometry(3.3, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2);
            b.add(dome, mat(x0 + 5, 6.9, 0), 0x1ea5ab);
            dome.dispose();
            const tower = new THREE.CylinderGeometry(0.7, 0.85, 14, 8);
            b.add(tower, mat(x0 + 1.2, 7, -6.6), 0xf1ead9);
            tower.dispose();
            const cap = new THREE.ConeGeometry(1.0, 2.2, 8);
            b.add(cap, mat(x0 + 1.2, 15.1, -6.6), 0x1ea5ab);
            cap.dispose();
            b.box(x0 - 0.05, 0, -1.1, x0 + 0.05, 3.2, 1.1, 0x1f6f8f);
            ctx.place(b, mid + 4, 'flat');
            z += 26;
            continue;
          }
          if (rnd() < 0.8) building(mid, side, 12, 9, 5.6, 'mahalla', 9.5);
          // clay wall with a gate along the lane
          const wall = new Builder();
          const wx0 = side > 0 ? edge + 6.2 : -(edge + 6.6);
          wall.box(wx0, -0.3, -11, wx0 + 0.4, 2.0, -1.6, 0xc9b48f);
          wall.box(wx0, -0.3, 1.6, wx0 + 0.4, 2.0, 11, 0xc9b48f);
          wall.box(wx0 + 0.1, -0.3, -1.6, wx0 + 0.3, 2.3, 1.6, 0x1f6f8f);
          ctx.place(wall, mid, 'flat');
          if (rnd() < 0.3) {
            const f = new Builder();
            const fx = side > 0 ? edge + 3.6 : -(edge + 3.6);
            figure(f, fx, ctx.groundY(mid, fx), 0, SHIRTS[Math.floor(rnd() * SHIRTS.length)], 0x2c3a52, false, rnd() < 0.5 ? 0x1b1c1f : undefined);
            ctx.place(f, mid + 4, 'flat');
          }
          z += 23 + rnd() * 6;
        }
      }
      // a shop with a painted board in the middle of the village
      const ms = sec.s0 + (sec.s1 - sec.s0) * 0.7;
      const shop = new Builder();
      const sgn = new Builder();
      const sx = -(ctx.edgeR(ms) + 5.6);
      shop.box(sx - 6, 0, -4, sx, 3.4, 4, 0xe9dfca);
      shop.box(sx - 6.3, 3.4, -4.3, sx + 1.6, 3.7, 4.3, 0x8c4b38);
      shop.box(sx - 0.02, 0.5, -3, sx + 0.04, 2.6, 3, 0x51626f);
      boardRoad(sgn, shop, sx + 0.12, 2.75, 0, 5.4, 0.62, atlas.cell(STYLE.shop(rnd() < 0.5 ? 'NON · SOMSA' : 'OZIQ-OVQAT')) as UV);
      ctx.place(shop, ms, 'flat');
      ctx.place(sgn, ms, 'sign');
      lamp(sec.s0 + 30, 1, 6.2);
      lamp(sec.s1 - 40, -1, 6.2);
    } else if (sec.region === 'steppe') {
      // a power line marching along the left
      for (let s = sec.s0 + 20; s < sec.s1; s += 66) {
        const b = new Builder();
        const x = EL + 12.5;
        const y = ctx.groundY(s, x);
        b.box(x - 0.13, y - 0.5, -0.13, x + 0.13, y + 9, 0.13, 0x6b5a48);
        b.box(x - 1.5, y + 8, -0.07, x + 1.5, y + 8.16, 0.07, 0x6b5a48);
        b.box(x - 1.1, y + 7.2, -0.06, x + 1.1, y + 7.34, 0.06, 0x6b5a48);
        ctx.place(b, s, 'flat');
      }
    }
  }

  // ---- the gate of the city of arrival, and a farewell board when leaving ----
  {
    const s = plan.enterS + 52;
    const b = new Builder();
    const sg = new Builder();
    const span = EL + 1.3;
    const er = ctx.edgeR(s) + 1.3;
    b.box(span, 0, -0.7, span + 1.5, 8.6, 0.7, 0xfbf7ec);
    b.box(-er - 1.5, 0, -0.7, -er, 8.6, 0.7, 0xfbf7ec);
    b.box(-er - 1.5, 6.4, -0.75, span + 1.5, 8.6, 0.75, 0xfbf7ec);
    b.box(-er - 1.7, 8.6, -0.9, span + 1.7, 9.0, 0.9, 0x1ea5ab);
    b.box(-er - 1.5, 6.2, -0.8, span + 1.5, 6.4, 0.8, 0x1ea5ab);
    for (const x of [span + 0.75, -er - 0.75]) {
      const dome = new THREE.SphereGeometry(0.95, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
      b.add(dome, mat(x, 9.0, 0), 0x1ea5ab);
      dome.dispose();
    }
    const mid = (span - er) / 2;
    boardBack(sg, b, mid, 6.95, -0.78, 9.4, 1.55, atlas.cell(STYLE.arch(to.sign)) as UV, false);
    boardBack(sg, b, mid, 6.5, -0.78, 5.2, 0.5, atlas.cell({ text: 'XUSH KELIBSIZ', bg: '#1ea5ab', fg: '#ffffff' }) as UV, false);
    ctx.place(b, s, 'flat');
    ctx.place(sg, s, 'sign');
    ctx.reserve(s - 6, s + 6, 0);
    textSign(plan.leaveS - 34, { text: 'OQ YO‘L!', bg: '#f7f7f2', fg: '#1d5fb8', accent: '#1d5fb8' }, 5, 1.4, 2.6, 2.4);
  }

  // ---- the taxi stand ----
  if (pitak) {
    const s = pitak.s;
    ctx.reserve(s - 70, s + 84, -1);
    const er = ctx.edgeR(s);
    const b = new Builder();
    const sg = new Builder();
    // a yellow board over the pavement at the head of the rank
    const bx = -(er + 2.6);
    post(b, bx - 2.9, -44, 5.2, 0.09);
    post(b, bx + 2.9, -44, 5.2, 0.09);
    boardBack(sg, b, bx, 3.5, -44.1, 6.6, 1.6, atlas.cell(STYLE.taxi(`PITAK · ${to.sign}`)) as UV);
    // a tea and somsa kiosk, bags, a bench
    const kx = -(er + 4.2);
    b.box(kx - 3.2, 0.15, 6, kx, 2.7, 10, 0xe9dfca);
    b.box(kx - 3.5, 2.7, 5.6, kx + 1.6, 2.95, 10.4, 0xc2452f);
    b.box(kx - 0.02, 1.0, 6.6, kx + 0.05, 2.0, 9.4, 0x51626f);
    boardRoad(sg, b, kx + 0.1, 2.1, 8, 3.4, 0.5, atlas.cell(STYLE.shop('SOMSA · CHOY')) as UV);
    for (let k = 0; k < 7; k++) {
      const zx = -30 + rnd() * 52, xx = -(er + 0.9 + rnd() * 1.6);
      const w = 0.3 + rnd() * 0.25;
      b.box(xx - w, 0.15, zx - 0.2, xx + w, 0.15 + 0.35 + rnd() * 0.3, zx + 0.2, [0x7a1420, 0x2d4a7a, 0x3a6b4a, 0x23262b, 0xc99a5b][k % 5]);
    }
    b.box(kx - 0.4, 0.15, 14, kx, 0.6, 17, 0x7a5a3a);
    figure(b, kx - 0.2, 0.6, 15, 0x5a5f66, 0x23262b, true, 0x1b1c1f);
    figure(b, kx - 0.2, 0.6, 16.2, 0x3a6b4a, 0x23262b, true);
    ctx.place(b, s, 'flat');
    ctx.place(sg, s, 'sign');
  }

  // ---- Tezride points: where passengers wait and where they get out ----
  for (const f of plan.features) {
    if (f.kind !== 'pickup' && f.kind !== 'drop') continue;
    const s = f.s;
    ctx.reserve(s - 16, s + 16, -1);
    const er = ctx.edgeR(s);
    const b = new Builder();
    const sg = new Builder();
    const dc = new Builder();
    // a painted bay
    const xi = -(EL + 0.5), xo = -(er - 0.5);
    const t = 0.16;
    dc.floor(xo, -7, xi, -7 + t, 0.025, TEZ_BLUE);
    dc.floor(xo, 7 - t, xi, 7, 0.025, TEZ_BLUE);
    dc.floor(xo, -7, xo + t, 7, 0.025, TEZ_BLUE);
    dc.floor(xi - t, -7, xi, 7, 0.025, TEZ_BLUE);
    for (let k = -2; k <= 2; k++) dc.floor(xo + 0.9, k * 2.6 - 0.25, xi - 0.9, k * 2.6 + 0.25, 0.025, k % 2 === 0 ? TEZ_AMBER : TEZ_BLUE);
    // the sign: pin above, name below
    const px = -(er + 1.5);
    post(b, px, 8.2, 4.4, 0.08, 0x2a3140);
    boardBack(sg, b, px, 3.2, 8.15, 1.15, 1.15, sub(warns, 3), false);
    boardBack(sg, b, px, 2.45, 8.15, 2.5, 0.62, atlas.cell(STYLE.tez('TEZRIDE')) as UV);
    if (f.idx === 0) {
      // a small shelter with a bench
      const hx = -(er + 2.6);
      b.box(hx - 1.5, 0.15, -3, hx - 1.38, 2.5, 3, 0x2a3140);
      b.box(hx - 1.6, 2.5, -3.2, hx + 0.5, 2.62, 3.2, TEZ_BLUE);
      b.box(hx - 1.3, 0.55, -2.4, hx - 0.8, 0.65, 2.4, 0x7a5a3a);
      b.box(hx - 1.3, 0.15, -2.3, hx - 1.2, 0.55, -2.2, 0x2a3140);
      b.box(hx - 1.3, 0.15, 2.2, hx - 1.2, 0.55, 2.3, 0x2a3140);
    }
    ctx.place(b, s, 'flat');
    ctx.place(sg, s, 'sign');
    ctx.place(dc, s, 'decal');
  }

  // ---- the stop passengers may ask for ----
  const stop = plan.stop;
  if (stop && stop.kind === 'choyxona') {
    const s = stop.s;
    ctx.reserve(s - 44, s + 44, -1);
    const er = ctx.edgeR(s);
    const b = new Builder();
    const sg = new Builder();
    const x1 = -(er + 7.5), x0 = x1 - 9;
    const y = 0;
    b.box(x0 - 3, -0.6, -15, -(er + 0.2), y + 0.02, 15, 0xb7ab90); // a yard of packed earth
    b.box(x0, y, -8, x1, 4.2, 8, 0xf1ead9);
    b.box(x0 - 0.3, 4.2, -8.3, x1 + 0.3, 4.6, 8.3, 0x8c4b38);
    for (const z of [-5, 0, 5]) b.box(x1 - 0.02, 1.1, z - 1.2, x1 + 0.05, 2.9, z + 1.2, 0x1f6f8f);
    // the veranda and two tapchans
    b.box(x1, 3.3, -8, x1 + 5.2, 3.5, 8, 0x7a5a3a);
    for (const z of [-7.7, -2.6, 2.6, 7.7]) post(b, x1 + 5, z, 3.3, 0.09, 0x7a5a3a);
    for (const z of [-4.6, 4.6]) {
      const tx = x1 + 2.6;
      b.box(tx - 1.5, y + 0.02, z - 1.5, tx + 1.5, 0.5, z + 1.5, 0x7a5a3a);
      b.box(tx - 1.4, 0.5, z - 1.4, tx + 1.4, 0.6, z + 1.4, z < 0 ? 0xb23a48 : 0x2f6f73);
      b.box(tx - 1.5, 0.5, z - 1.5, tx - 1.42, 1.0, z + 1.5, 0x7a5a3a);
      b.box(tx - 1.5, 0.5, z + 1.42, tx + 1.5, 1.0, z + 1.5, 0x7a5a3a);
      b.box(tx - 0.4, 0.6, z - 0.4, tx + 0.4, 0.86, z + 0.4, 0x9a7a52);
      b.box(tx - 0.1, 0.86, z - 0.1, tx + 0.1, 1.02, z + 0.1, 0xf4f1ea);
      figure(b, tx - 0.9, 0.6, z - 0.6, SHIRTS[(z < 0 ? 1 : 3)], 0x23262b, true, 0x1b1c1f);
      figure(b, tx + 0.9, 0.6, z + 0.1, SHIRTS[(z < 0 ? 4 : 0)], 0x2c3a52, true);
    }
    // samovar and a tandir for somsa
    const sam = new THREE.CylinderGeometry(0.3, 0.36, 1.0, 8);
    b.add(sam, mat(x1 + 0.9, 1.3, 0), 0xd9a441);
    sam.dispose();
    b.box(x1 + 0.5, 0, -0.5, x1 + 1.3, 0.8, 0.5, 0x7a5a3a);
    const tandir = new THREE.SphereGeometry(0.9, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
    b.add(tandir, mat(x1 + 4.2, 0, 10.5), 0xc9a37c);
    tandir.dispose();
    boardRoad(sg, b, x1 + 5.24, 3.55, 0, 8, 1.3, atlas.cell(SIGNS.choyxona) as UV);
    ctx.place(b, s, 'flat');
    ctx.place(sg, s, 'sign');
    textSign(s - 300, STYLE.teal('CHOYXONA · 300 m'), 4.6, 1.15, 2.3, 2.3);
    for (const z of [-11, 12]) ctx.tree('round', s + z, -(er + 5), 1.3, 0x5f9440, 0);
    parked(s + 16, -(er - 2.4), 0, { body: 'sedan', len: 4.48, wid: 1.74, hgt: 1.51, wheelR: 0.31 }, { color: 0xf5f5f2 });
  }
  const melons = (s: number, withSign: boolean): void => {
    ctx.reserve(s - 22, s + 22, -1);
    const er = ctx.edgeR(s);
    const b = new Builder();
    const sg = new Builder();
    const cx = -(er + 3.6);
    const y = ctx.groundY(s, cx);
    b.box(cx - 3, y - 0.5, -4.5, cx + 3.2, y + 0.04, 4.5, 0xb7ab90);
    for (const [px, pz] of [[cx - 1.8, -2.6], [cx + 1.8, -2.6], [cx - 1.8, 2.6], [cx + 1.8, 2.6]]) post(b, px, pz, y + 2.5, 0.06, 0x7a5a3a);
    b.box(cx - 2.1, y + 2.5, -3, cx + 2.1, y + 2.6, 3, 0xf0b532);
    b.box(cx - 2.1, y + 2.38, -3, cx + 2.1, y + 2.5, -2.9, 0xfbf7ec);
    b.box(cx + 0.2, y, -2.3, cx + 1.2, y + 0.8, 2.3, 0x9a7a52);
    const ball = new THREE.SphereGeometry(1, 7, 5);
    for (let k = 0; k < 9; k++) b.add(ball, mat(cx + 0.45 + (k % 2) * 0.5, y + 0.98, -2 + k * 0.5, 0, rnd() * 3, 0, 0.2, 0.19, 0.3), k % 3 === 0 ? 0xd9b23a : 0xe8cf5a);
    // a heap of watermelons on the ground
    const heap: [number, number, number][] = [[0, 0, 0], [0.6, 0, 0], [0.3, 0, 0.55], [0.3, 0.48, 0.2], [-0.5, 0, 0.6], [0.95, 0, 0.6]];
    for (const [hx, hy, hz] of heap) b.add(ball, mat(cx - 1.2 + hx, y + 0.3 + hy, 1.2 + hz, 0, rnd() * 3, 0, 0.31, 0.3, 0.33), rnd() < 0.5 ? 0x2f6b34 : 0x3b7d3a);
    ball.dispose();
    figure(b, cx - 0.5, y, -0.6, 0xf2f2ee, 0x2c3a52, false, 0x1b1c1f);
    if (withSign) boardBack(sg, b, cx, y + 2.7, -3.05, 4.2, 0.9, atlas.cell(STYLE.melon('QOVUN · TARVUZ')) as UV);
    ctx.place(b, s, 'flat');
    ctx.place(sg, s, 'sign');
  };
  for (const f of plan.features) if (f.kind === 'stall') melons(f.s, true);
  if (stop && stop.kind === 'stall') textSign(stop.s - 300, STYLE.melon('QOVUN · 300 m'), 4.2, 1.15, 2.3, 2.3);

  // ---- the gas station ----
  if (plan.metan) {
    const s = plan.metan.s;
    ctx.reserve(s - 46, s + 46, -1);
    const er = ctx.edgeR(s);
    const b = new Builder();
    const sg = new Builder();
    const xo = -(er + 9), xi = -(EL + 0.8);
    b.box(xo - 12, -0.6, -18, -(er + 0.1), 0.02, 18, 0x55575a);
    b.box(xo, 5.2, -8, xi, 5.8, 8, 0xf4f4f0);
    b.box(xo - 0.1, 5.15, -8.1, xi + 0.1, 5.5, 8.1, 0x0b6fb8);
    for (const [px, pz] of [[-(er + 0.7), -6], [-(er + 0.7), 6], [xo + 0.8, -6], [xo + 0.8, 6]]) b.box(px - 0.22, 0, pz - 0.22, px + 0.22, 5.2, pz + 0.22, 0xe9e9e4);
    for (const pz of [-4, 4]) {
      const ix = -(er + 1.6);
      b.box(ix - 0.5, 0, pz - 1.8, ix + 0.5, 0.18, pz + 1.8, 0xa7a196);
      b.box(ix - 0.3, 0.18, pz - 0.4, ix + 0.3, 1.8, pz + 0.4, 0x0b6fb8);
      b.box(ix - 0.31, 1.2, pz - 0.3, ix + 0.31, 1.6, pz + 0.3, 0xf4f4f0);
    }
    b.box(xo - 9, 0, -5, xo - 2, 3.6, 5, 0xf1ead9);
    b.box(xo - 9.2, 3.6, -5.2, xo - 1.8, 3.9, 5.2, 0x0b6fb8);
    // the tall sign
    const tx = -(er + 2.2);
    b.box(tx - 0.16, 0, -21.16, tx + 0.16, 8.5, -20.84, 0xe9e9e4);
    boardBack(sg, b, tx, 6.6, -21.2, 4.4, 1.5, atlas.cell(plan.diesel ? { ...SIGNS.methane, text: 'DIZEL' } : SIGNS.methane) as UV);
    ctx.place(b, s, 'flat');
    ctx.place(sg, s, 'sign');
    textSign(s - 300, { text: plan.diesel ? 'DIZEL · 300 m' : 'METAN · 300 m', bg: '#0b6fb8', fg: '#ffffff', accent: '#6fd0ff' }, 4.4, 1.15, 2.3, 2.3);
    parked(s - 4, -(er + 3.4), 0, { body: 'sedan', len: 4.33, wid: 1.69, hgt: 1.5, wheelR: 0.3 }, { color: TRAFFIC_COLORS[3] });
    parked(s - 11, -(er + 3.4), 0, { body: 'van', len: 3.49, wid: 1.4, hgt: 1.92, wheelR: 0.27 }, { color: 0xf5f5f5 });
  }

  // ---- the police post, cameras, sheep warning ----
  for (const f of plan.features) {
    const s = f.s;
    if (f.kind === 'ypx') {
      ctx.reserve(s - 30, s + 30, -1);
      const er = ctx.edgeR(s);
      const b = new Builder();
      const sg = new Builder();
      const x1 = -(er + 1.2), x0 = x1 - 3.6;
      b.box(x0, 0, -2, x1, 3.0, 2, 0xf4f4f0);
      b.box(x0 - 0.02, 1.0, -2.02, x1 + 0.02, 1.5, 2.02, 0x1d53c9);
      b.box(x0 - 0.3, 3.0, -2.3, x1 + 0.6, 3.25, 2.3, 0x1d2c4a);
      b.box(x1 - 0.01, 1.6, -1.4, x1 + 0.05, 2.6, 1.4, 0x51626f);
      boardBack(sg, b, (x0 + x1) / 2, 3.3, -2.32, 3.2, 0.9, atlas.cell({ text: 'YPX', bg: '#1d53c9', fg: '#ffffff' }) as UV);
      // cones along the bay
      const cone = new THREE.ConeGeometry(0.2, 0.6, 6);
      for (let k = 0; k < 4; k++) b.add(cone, mat(-(EL + 0.5), 0.3, -9 + k * 2.2), 0xf26a1b);
      cone.dispose();
      ctx.place(b, s, 'flat');
      ctx.place(sg, s, 'sign');
      parked(s + 9, -(er - 2.2), 0);
      artSign(s - 90, sub(limits, 0), 1.05, 2.0, 1.25, sub(warns, 2));
    } else if (f.kind === 'camera') {
      const er = ctx.edgeR(s);
      const b = new Builder();
      const px = -(er + 1.1);
      post(b, px, 0, 6.4, 0.1, 0x8a8f95);
      b.box(px, 6.1, -0.08, 1.0, 6.3, 0.08, 0x8a8f95);
      for (const lx of [-ROAD.lane / 2, ROAD.lane / 2 - 1.2]) {
        b.box(lx - 0.28, 5.72, -0.3, lx + 0.28, 6.1, 0.22, 0x23262b);
        b.box(lx - 0.12, 5.8, -0.36, lx + 0.12, 6.0, -0.3, 0x9fd0ff);
      }
      ctx.place(b, s, 'flat');
      artSign(s - 130, sub(limits, 1), 1.05, 2.0, 1.25, sub(limits, 3));
    } else if (f.kind === 'sheep') {
      artSign(s - 170, sub(warns, 1), 1.25, 1.9);
    }
  }
}
