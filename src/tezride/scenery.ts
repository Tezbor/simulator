// Turns the road plan into meshes: the ribbon of asphalt, the land beside it, the tunnel, and
// instanced trees. Everything is merged per 240 m chunk so a phone draws only what is near.
import * as THREE from 'three';
import { Builder, mat } from '../engine/geo';
import { SignAtlas, makeFacades, mountainTexture, type Facade } from '../engine/textures';
import { KIND, groundMaterial, kinds } from '../engine/surface';
import { BUSH, hasTrees, treeGeometry, treeMaterial } from '../engine/trees';
import type { Quality } from '../engine/world';
import { Billboards, type BoardSpot } from '../engine/billboards';
import { mulberry32 } from '../shared/dom';
import { ROAD, type FieldLook, type Region, type RouteDef } from './config';
import { poseAt, type Path, type Pose, type RoadPlan } from './path';
import { addProps, type Ctx, type Layer, type TreeKind } from './props';

const CH = 80; // samples per chunk
const EL = ROAD.lane + ROAD.shoulder; // paved half-width on the left
const FAR = ROAD.far;

export const COL = {
  asphalt: 0x3c3e43,
  bay: 0x4a4c51,
  mark: 0xf0f0ea,
  gravel: 0x9b9483,
  rock: 0x8d8679,
  rock2: 0xa09a8e,
  rockDark: 0x6f695f,
  alpine: 0x86906a,
  slope: 0x7a875f,
  rail: 0xc9ccd0,
  post: 0x7b8086,
  tunnel: 0x464a50,
  tunnel2: 0x53575e,
  ceil: 0x2b2d31,
  curb: 0xa7a196,
};

interface Palette {
  verge: number;
  near: number;
  far: number;
  alt: number;
}

const PAL: Record<string, Palette> = {
  city: { verge: 0xbfb9ad, near: 0x9aa387, far: 0x8f9a7c, alt: 0x9aa387 },
  village: { verge: 0xb7ab90, near: 0x8fa06a, far: 0x86a05e, alt: 0xa8a070 },
  wheat: { verge: 0xa9a36b, near: 0xd8ba60, far: 0xcbaa50, alt: 0x86a85a },
  steppe: { verge: 0xa9a070, near: 0xbbac7e, far: 0xa99d72, alt: 0xb1a273 },
  orchard: { verge: 0x86a85c, near: 0x76a052, far: 0x6a964a, alt: 0x8aa860 },
  cotton: { verge: 0x86a85c, near: 0x7f9a62, far: 0x74905a, alt: 0x8a6e4e },
  pass: { verge: 0x928b7e, near: 0x8d8679, far: 0x86906a, alt: 0x8d8679 },
};

function paletteOf(region: Region, look?: FieldLook): Palette {
  if (region === 'city') return PAL.city;
  if (region === 'village') return PAL.village;
  if (region === 'pass' || region === 'tunnel') return PAL.pass;
  return PAL[look ?? (region === 'steppe' ? 'steppe' : 'orchard')];
}

function mix(a: number, b: number, t: number): number {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * k;
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * k;
  const bl = (a & 255) + ((b & 255) - (a & 255)) * k;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}

function shade(c: number, k: number): number {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
}

/** what each painted colour is made of; land in every other colour is a field */
const GROUND = new Map<number, number>([[COL.asphalt, KIND.asphalt], [COL.bay, KIND.asphalt], [COL.curb, KIND.curb], [PAL.city.verge, KIND.paving], ...[COL.rail, COL.post, COL.tunnel, COL.tunnel2, COL.ceil].map((c) => [c, KIND.plain] as [number, number])]);

const _c = new THREE.Color();

/** A quad with a colour at each corner: counter-clockwise seen from the side it faces. */
function quadC(
  B: Builder,
  ax: number, ay: number, az: number, bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number, dx: number, dy: number, dz: number,
  ca: number, cb: number, cc: number, cd: number,
): void {
  const n = B.pos.length / 3;
  B.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
  const ux = bx - ax, uy = by - ay, uz = bz - az;
  const vx = dx - ax, vy = dy - ay, vz = dz - az;
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1;
  nx /= l; ny /= l; nz /= l;
  B.nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
  B.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
  _c.setHex(ca); B.col.push(_c.r, _c.g, _c.b);
  _c.setHex(cb); B.col.push(_c.r, _c.g, _c.b);
  _c.setHex(cc); B.col.push(_c.r, _c.g, _c.b);
  _c.setHex(cd); B.col.push(_c.r, _c.g, _c.b);
  B.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
}

/** Copy a piece built in road-local axes (x to the left, z forward) into the world. */
function merge(dst: Builder, src: Builder, ox: number, oy: number, oz: number, h: number): void {
  const n0 = dst.pos.length / 3;
  const c = Math.cos(h);
  const s = Math.sin(h);
  const sp = src.pos;
  const sn = src.nor;
  for (let i = 0; i < sp.length; i += 3) {
    const lx = sp[i], ly = sp[i + 1], lz = sp[i + 2];
    dst.pos.push(ox + lx * c + lz * s, oy + ly, oz - lx * s + lz * c);
    const nx = sn[i], nz = sn[i + 2];
    dst.nor.push(nx * c + nz * s, sn[i + 1], -nx * s + nz * c);
  }
  for (let i = 0; i < src.uv.length; i++) dst.uv.push(src.uv[i]);
  for (let i = 0; i < src.col.length; i++) dst.col.push(src.col[i]);
  for (let i = 0; i < src.idx.length; i++) dst.idx.push(src.idx[i] + n0);
}

interface Chunk {
  s0: number;
  s1: number;
  layers: Partial<Record<Layer, Builder>>;
  meshes: THREE.Object3D[];
}

export interface RoadScene {
  group: THREE.Group;
  /** show what is near the player, tint the lights for dusk and the tunnel */
  update(playerS: number, camera: THREE.Camera, night: number, time: number): void;
  /** metres from the centre line to where a car's side meets a kerb, rail or ditch */
  limitLeft(s: number): number;
  limitRight(s: number): number;
  /** 0 on asphalt, rising to 1 on the soft verge */
  dispose(): void;
}

const NOISE_SEED = 1337;
function hash(i: number): number {
  let t = (i * 374761393 + NOISE_SEED * 668265263) | 0;
  t = (t ^ (t >>> 13)) * 1274126177;
  return (((t ^ (t >>> 16)) >>> 0) % 10000) / 10000;
}
/** smooth 1D noise, −1…1 */
function noise(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return (hash(i) + (hash(i + 1) - hash(i)) * u) * 2 - 1;
}

export function buildRoadScene(plan: RoadPlan, route: RouteDef, quality: Quality): RoadScene {
  const p = plan.path;
  const n = p.n;
  const rnd = mulberry32(route.id.length * 977 + Math.round(p.length));
  const group = new THREE.Group();
  const disposables: { dispose(): void }[] = [];

  const sinH = new Float32Array(n);
  const cosH = new Float32Array(n);
  const cityW = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    sinH[i] = Math.sin(p.h[i]);
    cosH[i] = Math.cos(p.h[i]);
    cityW[i] = p.sections[p.sec[i]].region === 'city' ? 1 : 0;
  }
  // soften where the kerb begins
  for (let pass = 0; pass < 2; pass++) {
    let prev = cityW[0];
    for (let i = 1; i < n - 1; i++) {
      const cur = cityW[i];
      cityW[i] = (prev + cur * 2 + cityW[i + 1]) / 4;
      prev = cur;
    }
  }

  const chunkCount = Math.ceil((n - 1) / CH);
  const chunks: Chunk[] = [];
  for (let c = 0; c < chunkCount; c++) {
    chunks.push({ s0: c * CH * p.step, s1: Math.min(n - 1, (c + 1) * CH) * p.step, layers: {}, meshes: [] });
  }
  const layerOf = (s: number, layer: Layer): Builder => {
    const c = chunks[Math.max(0, Math.min(chunkCount - 1, Math.floor(s / p.step / CH)))];
    return c.layers[layer] ?? (c.layers[layer] = new Builder());
  };

  // ---- the land beside the road, as five rings per side ----
  const RINGS = 6;
  const off = new Float32Array(RINGS);
  const hh = new Float32Array(RINGS);
  const cc = new Int32Array(RINGS);
  const off2 = new Float32Array(RINGS);
  const hh2 = new Float32Array(RINGS);
  const cc2 = new Int32Array(RINGS);

  const profile = (i: number, side: number, o: Float32Array, hOut: Float32Array, cOut: Int32Array): void => {
    const edge = side > 0 ? EL : p.er[i];
    const T = side > 0 ? p.tl[i] : p.tr[i];
    const m = p.mt[i];
    const cw = cityW[i];
    const sec = p.sections[p.sec[i]];
    const pal = paletteOf(sec.region, sec.look);
    let o1 = edge + ROAD.verge, h1 = -0.04;
    let o2 = edge + 6.5, h2 = -0.5;
    let o3 = edge + 18, h3 = -0.2;
    let h4 = -0.5;
    if (m > 0.002) {
      let mo1: number, mh1: number, mo2: number, mh2: number, mo3: number, mh3: number;
      if (T >= 0) { mo1 = edge + 1.5; mh1 = 0.03; mo2 = edge + 3.6; mh2 = 1.5 + 0.13 * T; mo3 = edge + 15; mh3 = 0.54 * T; }
      else { mo1 = edge + 1.3; mh1 = -0.03; mo2 = edge + 5.5; mh2 = 0.25 * T; mo3 = edge + 17; mh3 = 0.63 * T; }
      o1 += (mo1 - o1) * m; h1 += (mh1 - h1) * m;
      o2 += (mo2 - o2) * m; h2 += (mh2 - h2) * m;
      o3 += (mo3 - o3) * m; h3 += (mh3 - h3) * m;
      h4 += (T - h4) * m;
    }
    if (cw > 0.002) {
      o1 += (edge + 0.22 - o1) * cw; h1 += (0.15 - h1) * cw;
      o2 += (edge + 4.4 - o2) * cw; h2 += (0.15 - h2) * cw;
      h3 += (0.06 - h3) * cw; h4 += (0 - h4) * cw;
    }
    const rough = 0.25 + m * 5;
    const ph = side > 0 ? 0 : 91.7;
    h3 += noise(i * 0.19 + ph) * rough * 0.7 * (1 - cw);
    h4 += noise(i * 0.13 + ph + 40) * rough * 1.6 * (1 - cw);
    if (m > 0.3 && T > 0) h2 += noise(i * 0.41 + ph + 7) * 0.9 * m;
    o[0] = edge; hOut[0] = 0;
    o[1] = o1; hOut[1] = h1;
    o[2] = o2; hOut[2] = h2;
    o[3] = o3; hOut[3] = h3;
    o[4] = FAR; hOut[4] = h4;
    o[5] = FAR + 18; hOut[5] = h4 - 3.2 - m * 8;
    // colours: fields in patches, rock in the mountains
    const block = Math.floor(i / 16) * (side > 0 ? 3 : 7) + p.sec[i] * 31;
    const patch = hash(block);
    const lit = 0.93 + hash(block + 5) * 0.14;
    let near = shade(patch < 0.28 ? pal.alt : pal.near, lit);
    let far = shade(patch < 0.28 ? pal.alt : pal.far, lit * 0.98);
    let verge = pal.verge;
    if (m > 0.002) {
      const up = T >= 0;
      verge = mix(verge, COL.gravel, m);
      near = mix(near, up ? shade(COL.rock, 0.92 + hash(i * 3) * 0.16) : COL.slope, m);
      far = mix(far, up ? (T > 22 ? mix(COL.alpine, COL.rock2, hash(block + 9)) : COL.alpine) : shade(COL.slope, 0.9), m);
    }
    cOut[0] = sec.region === 'city' ? mix(verge, COL.curb, cw) : verge;
    cOut[1] = cw > 0.5 ? pal.verge : verge;
    cOut[2] = cw > 0.5 ? pal.verge : mix(verge, near, 0.6);
    cOut[3] = near;
    cOut[4] = far;
    cOut[5] = far;
  };

  const groundY = (s: number, d: number): number => {
    const i = Math.max(0, Math.min(n - 1, Math.round(s / p.step)));
    const side = d >= 0 ? 1 : -1;
    const a = Math.abs(d);
    profile(i, side, off2, hh2, cc2);
    if (a <= off2[0]) return 0;
    for (let k = 1; k < RINGS; k++) {
      if (a <= off2[k]) return hh2[k - 1] + ((hh2[k] - hh2[k - 1]) * (a - off2[k - 1])) / Math.max(0.01, off2[k] - off2[k - 1]);
    }
    return hh2[RINGS - 1];
  };

  const isTunnelSeg = (i: number): boolean => p.tun[i] > 0.5 && p.tun[Math.min(n - 1, i + 1)] > 0.5;
  const wx = (i: number, d: number): number => p.x[i] + cosH[i] * d;
  const wz = (i: number, d: number): number => p.z[i] - sinH[i] * d;

  // the mountain over the tunnel
  const MOUND_D = [-FAR, -32, -17, -ROAD.tunnelWall, 0, ROAD.tunnelWall, 17, 32, FAR];
  const moundH = (d: number, i: number): number => 30 + 21 * (1 - (d / FAR) * (d / FAR)) + noise(i * 0.17 + d * 0.3) * 2.2;

  for (let i = 0; i < n - 1; i++) {
    const j = i + 1;
    const s = i * p.step;
    const flat = layerOf(s, 'flat');
    const decal = layerOf(s, 'decal');
    const yi = p.y[i];
    const yj = p.y[j];
    const tunnel = isTunnelSeg(i);

    // asphalt: right edge to left edge
    const eri = p.er[i];
    const erj = p.er[j];
    const lane = ROAD.lane + ROAD.shoulder;
    quadC(flat, wx(i, -lane), yi, wz(i, -lane), wx(j, -lane), yj, wz(j, -lane), wx(j, EL), yj, wz(j, EL), wx(i, EL), yi, wz(i, EL), COL.asphalt, COL.asphalt, COL.asphalt, COL.asphalt);
    if (eri > lane + 0.05 || erj > lane + 0.05) {
      quadC(flat, wx(i, -eri), yi, wz(i, -eri), wx(j, -erj), yj, wz(j, -erj), wx(j, -lane), yj, wz(j, -lane), wx(i, -lane), yi, wz(i, -lane), COL.bay, COL.bay, COL.bay, COL.bay);
    }

    // paint
    const py = 0.02;
    const line = (d0: number, d1: number, col: number): void => {
      quadC(decal, wx(i, d0), yi + py, wz(i, d0), wx(j, d0), yj + py, wz(j, d0), wx(j, d1), yj + py, wz(j, d1), wx(i, d1), yi + py, wz(i, d1), col, col, col, col);
    };
    line(-ROAD.lane - 0.02, -ROAD.lane + 0.13, COL.mark);
    line(ROAD.lane - 0.13, ROAD.lane + 0.02, COL.mark);
    if (tunnel) {
      line(-0.2, -0.07, COL.mark);
      line(0.07, 0.2, COL.mark);
    } else if (i % 4 < 2) line(-0.075, 0.075, COL.mark);

    if (tunnel) {
      const w = ROAD.tunnelWall;
      const H = ROAD.tunnelH;
      const wallC = i % 2 === 0 ? COL.tunnel : COL.tunnel2;
      for (const sd of [1, -1]) {
        const e = sd > 0 ? EL : eri;
        const ej = sd > 0 ? EL : erj;
        // kerb walkway between the road and the wall
        if (sd > 0) quadC(flat, wx(i, e), yi + 0.22, wz(i, e), wx(j, ej), yj + 0.22, wz(j, ej), wx(j, w), yj + 0.22, wz(j, w), wx(i, w), yi + 0.22, wz(i, w), COL.curb, COL.curb, COL.curb, COL.curb);
        else quadC(flat, wx(i, -w), yi + 0.22, wz(i, -w), wx(j, -w), yj + 0.22, wz(j, -w), wx(j, -ej), yj + 0.22, wz(j, -ej), wx(i, -e), yi + 0.22, wz(i, -e), COL.curb, COL.curb, COL.curb, COL.curb);
        const d = sd * w;
        // the wall, with a pale band at eye level that streams past
        const band = [0, 1.0, 1.5, H];
        const cols = [wallC, 0xd8d4c8, wallC];
        for (let k = 0; k < 3; k++) {
          const y0 = band[k], y1 = band[k + 1];
          if (sd > 0) quadC(flat, wx(i, d), yi + y0, wz(i, d), wx(j, d), yj + y0, wz(j, d), wx(j, d), yj + y1, wz(j, d), wx(i, d), yi + y1, wz(i, d), cols[k], cols[k], cols[k], cols[k]);
          else quadC(flat, wx(j, d), yj + y0, wz(j, d), wx(i, d), yi + y0, wz(i, d), wx(i, d), yi + y1, wz(i, d), wx(j, d), yj + y1, wz(j, d), cols[k], cols[k], cols[k], cols[k]);
        }
      }
      // ceiling
      quadC(flat, wx(i, w), yi + H, wz(i, w), wx(j, w), yj + H, wz(j, w), wx(j, -w), yj + H, wz(j, -w), wx(i, -w), yi + H, wz(i, -w), COL.ceil, COL.ceil, COL.ceil, COL.ceil);
      // lamps
      if (i % 3 === 0) {
        const glow = layerOf(s, 'glow');
        for (const d of [-2.2, 2.2]) {
          quadC(glow, wx(i, d + 0.5), yi + H - 0.06, wz(i, d + 0.5), wx(j, d + 0.5), yj + H - 0.06, wz(j, d + 0.5), wx(j, d - 0.5), yj + H - 0.06, wz(j, d - 0.5), wx(i, d - 0.5), yi + H - 0.06, wz(i, d - 0.5), 0xffe9b0, 0xffe9b0, 0xffe9b0, 0xffe9b0);
        }
      }
      // the mountain on top
      for (let k = 0; k < MOUND_D.length - 1; k++) {
        const d0 = MOUND_D[k], d1 = MOUND_D[k + 1];
        const c0 = Math.abs(d0) > 30 ? COL.alpine : COL.rock;
        const c1 = Math.abs(d1) > 30 ? COL.alpine : COL.rock;
        quadC(flat, wx(i, d0), yi + moundH(d0, i), wz(i, d0), wx(j, d0), yj + moundH(d0, j), wz(j, d0), wx(j, d1), yj + moundH(d1, j), wz(j, d1), wx(i, d1), yi + moundH(d1, i), wz(i, d1), c0, c0, c1, c1);
      }
      for (const sd of [1, -1]) {
        const d = sd * FAR;
        if (sd > 0) quadC(flat, wx(i, d), yi - 34, wz(i, d), wx(i, d), yi + moundH(d, i), wz(i, d), wx(j, d), yj + moundH(d, j), wz(j, d), wx(j, d), yj - 34, wz(j, d), COL.rockDark, COL.rock, COL.rock, COL.rockDark);
        else quadC(flat, wx(j, d), yj - 34, wz(j, d), wx(j, d), yj + moundH(d, j), wz(j, d), wx(i, d), yi + moundH(d, i), wz(i, d), wx(i, d), yi - 34, wz(i, d), COL.rockDark, COL.rock, COL.rock, COL.rockDark);
      }
      // portal faces at both mouths
      const mouthIn = !isTunnelSeg(i - 1);
      const mouthOut = !isTunnelSeg(j);
      for (const which of [mouthIn ? i : -1, mouthOut ? j : -1]) {
        if (which < 0) continue;
        const q = which;
        const yq = p.y[q];
        const facingBack = which === i; // the face looks back down the road at the entrance
        for (let k = 0; k < MOUND_D.length - 1; k++) {
          const d0 = MOUND_D[k], d1 = MOUND_D[k + 1];
          const inside = Math.abs(d0) <= ROAD.tunnelWall + 0.01 && Math.abs(d1) <= ROAD.tunnelWall + 0.01;
          const yb = inside ? ROAD.tunnelH : -34;
          const cTop = COL.rock2, cBot = inside ? 0xb9b4a8 : COL.rockDark;
          const a0 = facingBack ? d1 : d0, a1 = facingBack ? d0 : d1;
          quadC(flat, wx(q, a0), yq + yb, wz(q, a0), wx(q, a1), yq + yb, wz(q, a1), wx(q, a1), yq + moundH(a1, q), wz(q, a1), wx(q, a0), yq + moundH(a0, q), wz(q, a0), cBot, cBot, cTop, cTop);
        }
        // a concrete frame around the mouth
        const fr = layerOf(q * p.step, 'flat');
        const piece = new Builder();
        const w2 = ROAD.tunnelWall;
        const zf = facingBack ? -0.5 : 0;
        piece.box(-w2 - 1.1, 0, zf, -w2, ROAD.tunnelH + 1.2, zf + 0.5, 0xc9c4b8);
        piece.box(w2, 0, zf, w2 + 1.1, ROAD.tunnelH + 1.2, zf + 0.5, 0xc9c4b8);
        piece.box(-w2 - 1.1, ROAD.tunnelH, zf, w2 + 1.1, ROAD.tunnelH + 1.2, zf + 0.5, 0xc9c4b8);
        merge(fr, piece, p.x[q], yq, p.z[q], p.h[q]);
      }
      continue;
    }

    // open land: rings on both sides
    for (const side of [1, -1]) {
      profile(i, side, off, hh, cc);
      profile(j, side, off2, hh2, cc2);
      for (let k = 0; k < RINGS - 1; k++) {
        const a0 = side * off[k], a1 = side * off[k + 1];
        const b0 = side * off2[k], b1 = side * off2[k + 1];
        if (side > 0) {
          quadC(flat, wx(i, a0), yi + hh[k], wz(i, a0), wx(j, b0), yj + hh2[k], wz(j, b0), wx(j, b1), yj + hh2[k + 1], wz(j, b1), wx(i, a1), yi + hh[k + 1], wz(i, a1), cc[k], cc2[k], cc2[k + 1], cc[k + 1]);
        } else {
          quadC(flat, wx(i, a1), yi + hh[k + 1], wz(i, a1), wx(j, b1), yj + hh2[k + 1], wz(j, b1), wx(j, b0), yj + hh2[k], wz(j, b0), wx(i, a0), yi + hh[k], wz(i, a0), cc[k + 1], cc2[k + 1], cc2[k], cc[k]);
        }
      }
      // guard rail above a drop, marker posts on the plain
      const T = side > 0 ? p.tl[i] : p.tr[i];
      const m = p.mt[i];
      const edge = side > 0 ? EL : eri;
      const edgeJ = side > 0 ? EL : erj;
      if (m > 0.35 && T < 6) {
        const d0 = side * (edge + 0.55), d1 = side * (edgeJ + 0.55);
        const x0 = wx(i, d0), z0 = wz(i, d0), x1 = wx(j, d1), z1 = wz(j, d1);
        if (side > 0) quadC(flat, x0, yi + 0.42, z0, x1, yj + 0.42, z1, x1, yj + 0.74, z1, x0, yi + 0.74, z0, COL.rail, COL.rail, COL.rail, COL.rail);
        else quadC(flat, x1, yj + 0.42, z1, x0, yi + 0.42, z0, x0, yi + 0.74, z0, x1, yj + 0.74, z1, COL.rail, COL.rail, COL.rail, COL.rail);
        if (i % 2 === 0) flat.box(x0 - 0.07, yi - 0.1, z0 - 0.07, x0 + 0.07, yi + 0.74, z0 + 0.07, COL.post);
      } else if (m < 0.3 && cityW[i] < 0.3 && i % 8 === 0) {
        const d0 = side * (edge + 0.7);
        const x0 = wx(i, d0), z0 = wz(i, d0);
        flat.box(x0 - 0.06, yi - 0.1, z0 - 0.06, x0 + 0.06, yi + 0.85, z0 + 0.06, 0xf4f4f0);
        flat.box(x0 - 0.07, yi + 0.55, z0 - 0.07, x0 + 0.07, yi + 0.72, z0 + 0.07, side > 0 ? 0xf2f2f2 : 0xd63a2f);
      }
    }
  }

  // ---- instanced trees, bushes, rocks ----
  const trees: Record<TreeKind, { m: number[]; c: number[]; s: number[] }> = {
    poplar: { m: [], c: [], s: [] }, round: { m: [], c: [], s: [] }, bush: { m: [], c: [], s: [] },
    rock: { m: [], c: [], s: [] }, tuft: { m: [], c: [], s: [] }, peak: { m: [], c: [], s: [] },
  };
  const pose: Pose = { x: 0, y: 0, z: 0, h: 0, g: 0 };
  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const tmpE = new THREE.Euler();
  const tmpS = new THREE.Vector3();
  const tmpP = new THREE.Vector3();
  const tree = (kind: TreeKind, s: number, d: number, scale: number, tint = 0xffffff, yOff?: number, wide = 1): void => {
    poseAt(p, s, d, pose);
    const y = pose.y + (yOff ?? groundY(s, d));
    tmpE.set(0, rnd() * 6.283, 0);
    tmpQ.setFromEuler(tmpE);
    tmpP.set(pose.x, y, pose.z);
    tmpS.set(scale * wide, scale, scale * wide);
    tmpM.compose(tmpP, tmpQ, tmpS);
    const t = trees[kind];
    for (let k = 0; k < 16; k++) t.m.push(tmpM.elements[k]);
    _c.setHex(tint);
    t.c.push(_c.r, _c.g, _c.b);
    t.s.push(s);
  };

  // set pieces claim stretches of roadside where nothing should grow
  const keepOut: { s0: number; s1: number; side: number }[] = [];
  const blocked = (s: number, side: number): boolean => {
    for (const k of keepOut) if (s >= k.s0 && s <= k.s1 && (k.side === 0 || k.side === side)) return true;
    return false;
  };

  const atlas = new SignAtlas();
  const facades = makeFacades();
  const objects: { obj: THREE.Object3D; s: number }[] = [];
  const ctx: Ctx = {
    plan, path: p, route, rnd, quality, atlas,
    place(piece: Builder, s: number, layer: Layer = 'flat', d = 0): void {
      poseAt(p, s, d, pose);
      merge(layerOf(s, layer), piece, pose.x, pose.y, pose.z, pose.h);
    },
    tree,
    edgeR: (s: number) => p.er[Math.max(0, Math.min(n - 1, Math.round(s / p.step)))],
    groundY,
    reserve: (s0: number, s1: number, side: number) => { keepOut.push({ s0, s1, side }); },
    addObject(obj: THREE.Object3D, s: number): void {
      objects.push({ obj, s });
      group.add(obj);
    },
    kmLeft: (s: number) => Math.max(1, Math.round(route.km * (1 - s / p.length))),
  };
  addProps(ctx);

  // billboards where people live: mostly on the right, now and then across the road
  const spots: BoardSpot[] = [];
  for (let s = 240; s < p.length - 160; s += 45) {
    const i = Math.round(s / p.step), side = spots.length % 4 === 3 ? 1 : -1, d = side * ((side > 0 ? EL : p.er[i]) + 5.6), region = p.sections[p.sec[i]].region;
    if (p.tun[i] > 0 || p.mt[i] > 0.2 || [-45, -20, 0, 8].some((q) => blocked(s + q, side))) continue;
    poseAt(p, s, d, pose);
    spots.push({ x: pose.x, y: pose.y + groundY(s, d) - 0.15, z: pose.z, ry: pose.h + (side > 0 ? 0 : Math.PI) - 0.14, led: region === 'city' && spots.length % 3 === 1 });
    keepOut.push({ s0: s - 62, s1: s + 12, side });
    s += 330;
  }
  const boards = new Billboards(spots, quality, 560, 11);
  group.add(boards.group);

  const lean = quality === 'low' ? 0.55 : quality === 'medium' ? 0.8 : 1;
  for (let i = 2; i < n - 2; i++) {
    if (p.tun[i] > 0.3) continue;
    const s = i * p.step;
    const sec = p.sections[p.sec[i]];
    const m = p.mt[i];
    for (const side of [1, -1]) {
      if (blocked(s, side)) continue;
      const edge = side > 0 ? EL : p.er[i];
      const T = side > 0 ? p.tl[i] : p.tr[i];
      if (sec.region === 'valley') {
        if (i % 3 === 0 && rnd() < 0.9) tree('poplar', s + rnd() * 2, side * (edge + 8.5 + rnd() * 1.5), 0.85 + rnd() * 0.4, shade(0x6f9a4a, 0.88 + rnd() * 0.24));
        if (sec.look === 'orchard' && i % 2 === 0) {
          for (let r = 0; r < 4; r++) if (rnd() < 0.8 * lean) tree('round', s + rnd(), side * (edge + 15 + r * 7 + rnd()), 0.8 + rnd() * 0.35, shade(rnd() < 0.2 ? 0xa9b85a : 0x5f9440, 0.9 + rnd() * 0.2));
        } else if (sec.look === 'cotton') {
          for (let r = 0; r < 3; r++) if (rnd() < lean) tree('tuft', s + rnd() * 3, side * (edge + 11 + Math.floor(rnd() * 12) * 1.8), 0.8 + rnd() * 0.5, 0xffffff);
        } else if (sec.look === 'wheat' && i % 14 === 0 && rnd() < 0.6) tree('bush', s, side * (edge + 14 + rnd() * 24), 1.5, 0xd2b24e, undefined, 1.2);
      } else if (sec.region === 'steppe') {
        if (rnd() < 0.42 * lean) tree('bush', s, side * (edge + 5 + rnd() * 38), 0.6 + rnd() * 0.8, shade(sec.look === 'wheat' ? 0x7f9a50 : 0x8f9460, 0.85 + rnd() * 0.3));
        if (rnd() < 0.03) tree('rock', s, side * (edge + 8 + rnd() * 30), 0.6 + rnd() * 0.9, 0xb9b2a4);
        if (sec.look === 'wheat' && i % 5 === 0 && rnd() < 0.5) tree('poplar', s, side * (edge + 26 + rnd() * 16), 0.8 + rnd() * 0.4, 0x6f9a4a);
      } else if (m > 0.4) {
        if (rnd() < (T > 0 ? 0.5 : 0.22) * lean) tree('rock', s, side * (edge + 4.5 + rnd() * 38), 0.7 + rnd() * 1.9, shade(0xa9a296, 0.8 + rnd() * 0.35));
        if (rnd() < 0.25 * lean) tree('bush', s, side * (edge + 7 + rnd() * 36), 0.7 + rnd() * 0.7, shade(0x5f7a48, 0.8 + rnd() * 0.3));
      } else if (sec.region === 'village') {
        if (i % 4 === 0 && rnd() < 0.8) tree(rnd() < 0.5 ? 'poplar' : 'round', s, side * (edge + 4.2 + rnd() * 0.8), 0.8 + rnd() * 0.4, shade(0x6a9a48, 0.88 + rnd() * 0.24));
        if (rnd() < 0.3 * lean) tree('round', s, side * (edge + 24 + rnd() * 20), 0.9 + rnd() * 0.5, shade(0x5f9440, 0.9 + rnd() * 0.2));
      } else if (sec.region === 'city') {
        if (i % 5 === 2) tree('round', s, side * (edge + 2.3), 0.85 + rnd() * 0.25, shade(0x5f9440, 0.9 + rnd() * 0.2), 0.15);
      }
    }
  }

  // peaks beside the pass, kept clear of every leg of the road
  for (let i = 0; i < n; i += 9) {
    if (p.mt[i] < 0.6) continue;
    for (const side of [1, -1]) {
      const d = side * (95 + rnd() * 190);
      const x = wx(i, d), z = wz(i, d);
      let ok = true;
      for (let q = 0; q < n && ok; q += 5) {
        if (p.mt[q] < 0.05) continue;
        const dx = p.x[q] - x, dz = p.z[q] - z;
        if (dx * dx + dz * dz < 84 * 84) ok = false;
      }
      if (!ok) continue;
      const hgt = 55 + rnd() * 95;
      tmpE.set(0, rnd() * 6.283, 0);
      tmpQ.setFromEuler(tmpE);
      tmpP.set(x, p.y[i] - 30, z);
      tmpS.set(hgt * (0.75 + rnd() * 0.35), hgt + 30, hgt * (0.75 + rnd() * 0.35));
      tmpM.compose(tmpP, tmpQ, tmpS);
      for (let k = 0; k < 16; k++) trees.peak.m.push(tmpM.elements[k]);
      _c.setHex(shade(0xffffff, 0.86 + rnd() * 0.14));
      trees.peak.c.push(_c.r, _c.g, _c.b);
      trees.peak.s.push(i * p.step);
    }
  }

  // ---- materials and meshes ----
  const flatMat = groundMaterial();
  const decalMat = new THREE.MeshStandardMaterial({ roughness: 0.88, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
  const signMat = new THREE.MeshBasicMaterial({ map: atlas.texture, alphaTest: 0.5, color: 0xe6e6e6 });
  disposables.push(flatMat, decalMat, glowMat, signMat, atlas.texture);
  const wallMats: Record<string, THREE.MeshStandardMaterial> = {};
  for (const key of ['apart', 'shops', 'mahalla'] as const) {
    const f: Facade = facades[key];
    wallMats[key] = new THREE.MeshStandardMaterial({ roughness: 0.88, map: f.map, emissiveMap: f.glow, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true });
    disposables.push(wallMats[key]);
  }
  for (const f of Object.values(facades)) disposables.push(f.map, f.glow);

  const matOf = (layer: Layer): THREE.Material =>
    layer === 'flat' ? flatMat : layer === 'decal' ? decalMat : layer === 'glow' ? glowMat : layer === 'sign' ? signMat : wallMats[layer];

  for (const c of chunks) {
    for (const key of Object.keys(c.layers) as Layer[]) {
      const b = c.layers[key];
      if (!b || b.vertexCount === 0) continue;
      const geo = b.build();
      if (key === 'flat') kinds(geo, GROUND, KIND.field);
      disposables.push(geo);
      const mesh = new THREE.Mesh(geo, matOf(key));
      mesh.frustumCulled = true;
      mesh.receiveShadow = true;
      if (key === 'decal') mesh.renderOrder = 1;
      c.meshes.push(mesh);
      group.add(mesh);
    }
    c.layers = {};
  }
  atlas.texture.needsUpdate = true;

  // tree shapes
  const treeMat = new THREE.MeshStandardMaterial({ roughness: 0.88, vertexColors: true, flatShading: true });
  disposables.push(treeMat);
  const shapes: Record<TreeKind, THREE.BufferGeometry> = {
    poplar: (() => {
      const b = new Builder();
      // a Lombardy poplar: a tall, narrow spindle
      const trunk = new THREE.CylinderGeometry(0.16, 0.22, 2.4, 5);
      const skirt = new THREE.CylinderGeometry(0.92, 0.42, 2.8, 6);
      const crown = new THREE.ConeGeometry(0.92, 7.4, 6);
      b.add(trunk, mat(0, 1.2, 0), 0x6b5138);
      b.add(skirt, mat(0, 3.2, 0), 0xf2f2f2);
      b.add(crown, mat(0, 8.3, 0), 0xffffff);
      trunk.dispose(); skirt.dispose(); crown.dispose();
      return b.build();
    })(),
    round: (() => {
      const b = new Builder();
      const trunk = new THREE.CylinderGeometry(0.14, 0.2, 1.7, 5);
      const crown = new THREE.IcosahedronGeometry(1.75, 0);
      b.add(trunk, mat(0, 0.85, 0), 0x6b5138);
      b.add(crown, mat(0, 2.9, 0, 0, 0, 0, 1, 0.85, 1), 0xffffff);
      trunk.dispose(); crown.dispose();
      return b.build();
    })(),
    bush: (() => {
      const b = new Builder();
      const g = new THREE.IcosahedronGeometry(0.8, 0);
      b.add(g, mat(0, 0.35, 0, 0, 0, 0, 1, 0.62, 1), 0xffffff);
      g.dispose();
      return b.build();
    })(),
    rock: (() => {
      // a boulder half sunk into the slope
      const g = new THREE.SphereGeometry(0.95, 12, 8), at = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3(), n = at.count;
      for (let k = 0; k < n; k++) {
        v.fromBufferAttribute(at, k);
        const q = 0.78 + 0.2 * Math.sin(v.x * 3.1 + v.y * 1.7) * Math.cos(v.z * 2.7 - v.y) + 0.12 * Math.sin(v.y * 6.3 + v.z * 5.1);
        at.setXYZ(k, v.x * q * 1.2, Math.max(-0.7, v.y * q * 0.78 - 0.12), v.z * q);
      }
      g.computeVertexNormals();
      g.deleteAttribute('uv');
      g.setAttribute('color', new THREE.Float32BufferAttribute(new Array<number>(n * 3).fill(0.9), 3));
      g.setAttribute('kind', new THREE.Float32BufferAttribute(new Array<number>(n).fill(KIND.rock), 1));
      return g;
    })(),
    tuft: (() => {
      const b = new Builder();
      b.box(-0.5, 0, -0.4, 0.5, 0.55, 0.4, 0x5f8a4a, { bottom: false });
      b.box(-0.36, 0.5, -0.3, -0.06, 0.74, -0.02, 0xfafaf5);
      b.box(0.08, 0.52, 0.02, 0.36, 0.78, 0.3, 0xfafaf5);
      b.box(-0.2, 0.5, 0.12, 0.04, 0.7, 0.36, 0xf4f4ee);
      return b.build();
    })(),
    peak: (() => {
      // a mountain one unit tall and about as wide: ridges and gullies run down from the top, snow lies above
      const RI = 13, SE = 40, at: number[] = [], col: number[] = [], idx: number[] = [];
      const rid = (a: number, y: number): number => (1 - Math.abs(Math.sin(a * 2.5 + y * 1.4 + 0.6))) * 0.5 + (1 - Math.abs(Math.sin(a * 5.5 - y * 2.6 + 2.1))) * 0.3 + (1 - Math.abs(Math.sin(a * 12.5 + y * 5.2))) * 0.2;
      for (let r = 0; r <= RI; r++) for (let k = 0; k < SE; k++) {
        // the angle runs twice over a half circle's worth of ridges, so the seam closes
        const y = r / RI, a = (k / SE) * Math.PI * 2, q = rid(a <= Math.PI ? a : a - Math.PI, y), w = Math.pow(1 - y, 1.16) * 0.64 * (0.66 + q * 0.62) + 0.012;
        const lift = y + (q - 0.45) * 0.13 * Math.sin(y * Math.PI), sn = lift + (q - 0.5) * 0.16;
        at.push(Math.cos(a) * w, lift, Math.sin(a) * w * 0.94);
        if (sn > 0.66) col.push(0.9, 0.93, 0.97); else { const c = 0.24 + sn * 0.1; col.push(c * 1.04, c, c * 0.93); }
        if (r < RI) { const n0 = r * SE + k, n1 = r * SE + ((k + 1) % SE); idx.push(n0, n0 + SE, n1, n1, n0 + SE, n1 + SE); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('kind', new THREE.Float32BufferAttribute(new Array<number>(at.length / 3).fill(KIND.rock), 1));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    })(),
  };
  let leafMat: THREE.Material | null = null;
  if (hasTrees()) {
    // real trees out of the picture pack: poplars along the road, small round ones in the orchards
    leafMat = treeMaterial(quality === 'high');
    shapes.poplar.dispose(); shapes.round.dispose(); shapes.bush.dispose();
    shapes.poplar = treeGeometry(1, true);
    shapes.round = treeGeometry(4, true).scale(0.72, 0.68, 0.72);
    shapes.bush = treeGeometry(BUSH, true).scale(0.8, 0.72, 0.8);
    disposables.push(leafMat);
  }
  const barkOnly = (kind: TreeKind): boolean => !!leafMat && (kind === 'poplar' || kind === 'round' || kind === 'bush');
  for (const g of Object.values(shapes)) disposables.push(g);

  // one instanced mesh per kind per stretch of road, so far-away trees cost nothing
  const SPAN = 420;
  const groups: { mesh: THREE.InstancedMesh; s0: number; s1: number; far: boolean }[] = [];
  for (const kind of Object.keys(trees) as TreeKind[]) {
    const t = trees[kind];
    const count = t.s.length;
    if (!count) continue;
    const buckets = new Map<number, number[]>();
    for (let k = 0; k < count; k++) {
      const b = Math.floor(t.s[k] / SPAN);
      let list = buckets.get(b);
      if (!list) buckets.set(b, (list = []));
      list.push(k);
    }
    for (const [b, list] of buckets) {
      const mesh = new THREE.InstancedMesh(shapes[kind], kind === 'peak' || kind === 'rock' ? flatMat : barkOnly(kind) ? leafMat! : treeMat, list.length);
      mesh.castShadow = kind !== 'peak';
      const col = new Float32Array(list.length * 3);
      for (let q = 0; q < list.length; q++) {
        const k = list[q];
        tmpM.fromArray(t.m, k * 16);
        mesh.setMatrixAt(q, tmpM);
        // a photographed leaf has its own green: keep only a little of the painted one
        const w = !barkOnly(kind) ? 0 : kind === 'bush' ? 0.42 : 0.82;
        for (let e = 0; e < 3; e++) col[q * 3 + e] = t.c[k * 3 + e] + (1 - t.c[k * 3 + e]) * w;
      }
      mesh.instanceColor = new THREE.InstancedBufferAttribute(col, 3);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.frustumCulled = true;
      group.add(mesh);
      groups.push({ mesh, s0: b * SPAN, s1: (b + 1) * SPAN, far: kind === 'peak' });
    }
  }

  // ---- far ground and the mountains on the horizon ----
  const baseY = new Float32Array(n);
  {
    const low = new Float32Array(n);
    for (let i = 0; i < n; i++) low[i] = p.y[i] + Math.min(-2.4, Math.min(p.tl[i], p.tr[i]) * p.mt[i] - 6 * p.mt[i] - 2.4);
    const W = Math.round(760 / p.step);
    for (let i = 0; i < n; i += 4) {
      let mn = Infinity;
      const a = Math.max(0, i - W), b = Math.min(n - 1, i + W);
      for (let q = a; q <= b; q += 4) if (low[q] < mn) mn = low[q];
      for (let q = i; q < Math.min(n, i + 4); q++) baseY[q] = mn;
    }
  }
  const baseMat = new THREE.MeshStandardMaterial({ roughness: 0.95, color: 0x9aa070 });
  const baseGeo = new THREE.CircleGeometry(2300, 28).rotateX(-Math.PI / 2);
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.frustumCulled = false;
  base.renderOrder = -1;
  group.add(base);
  disposables.push(baseMat, baseGeo);

  const mtTex = mountainTexture();
  const mtMat = new THREE.MeshBasicMaterial({ map: mtTex, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const mtGeo = new THREE.CylinderGeometry(1500, 1500, 230, 40, 1, true);
  const ridge = new THREE.Mesh(mtGeo, mtMat);
  ridge.frustumCulled = false;
  ridge.renderOrder = -1;
  group.add(ridge);
  disposables.push(mtTex, mtMat, mtGeo);

  const baseTarget = new THREE.Color();
  const dayTint = new THREE.Color();
  let lastChunkS = -1e9;

  const limit = (i: number, side: number): number => {
    const edge = side > 0 ? EL : p.er[i];
    if (p.tun[i] > 0.5) return ROAD.tunnelWall - 0.15;
    const m = p.mt[i];
    const T = side > 0 ? p.tl[i] : p.tr[i];
    const hard = Math.max(cityW[i], m);
    const wild = edge + ROAD.verge + 1.6;
    const tight = cityW[i] >= m ? edge + 0.2 : T < 6 ? edge + 0.5 : edge + 1.4;
    return wild + (tight - wild) * Math.min(1, hard * 1.6);
  };

  return {
    group,
    update(playerS: number, camera: THREE.Camera, night: number, time: number): void {
      boards.setNight(night);
      boards.update(time, camera.position.x, camera.position.z);
      // which chunks and tree groups are worth drawing
      if (Math.abs(playerS - lastChunkS) > 12) {
        lastChunkS = playerS;
        const ahead = 640, behind = 170;
        for (const c of chunks) {
          const vis = c.s1 > playerS - behind && c.s0 < playerS + ahead;
          for (const m of c.meshes) m.visible = vis;
        }
        for (const g of groups) {
          g.mesh.visible = g.far ? g.s1 > playerS - 1100 && g.s0 < playerS + 2600 : g.s1 > playerS - behind && g.s0 < playerS + ahead;
        }
        for (const o of objects) o.obj.visible = o.s > playerS - 140 && o.s < playerS + 420;
        const i = Math.max(0, Math.min(n - 1, Math.round(playerS / p.step)));
        const sec = p.sections[p.sec[i]];
        baseTarget.setHex(mix(paletteOf(sec.region, sec.look).far, COL.slope, p.mt[i]));
      }
      const i = Math.max(0, Math.min(n - 1, Math.round(playerS / p.step)));
      base.position.set(camera.position.x, baseY[i], camera.position.z);
      ridge.position.set(camera.position.x, baseY[i] + 86, camera.position.z);
      dayTint.setScalar(1 - night * 0.72);
      baseMat.color.lerp(baseTarget, 0.04);
      mtMat.color.copy(dayTint);
      mtMat.opacity = 0.92 - night * 0.35;
      const glow = Math.max(0, Math.min(1, (night - 0.15) * 1.6));
      for (const key in wallMats) wallMats[key].emissiveIntensity = glow * 0.9;
    },
    limitLeft: (s: number) => limit(Math.max(0, Math.min(n - 1, Math.round(s / p.step))), 1),
    limitRight: (s: number) => limit(Math.max(0, Math.min(n - 1, Math.round(s / p.step))), -1),
    dispose(): void {
      for (const d of disposables) d.dispose();
      boards.dispose();
      for (const g of groups) g.mesh.dispose();
      group.removeFromParent();
    },
  };
}
