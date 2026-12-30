// Turns the city data into meshes. The city is cut into square patches so that a phone draws only
// the streets around the player: a handful of merged meshes and instanced trees and lamps per patch.
import * as THREE from 'three';
import { mulberry32 } from '../shared/dom';
import { Builder, canvasTexture } from '../engine/geo';
import { Billboards, type BoardSpot } from '../engine/billboards';
import { crownGeometry, leafMaterial, leafTexture } from '../engine/foliage';
import { glowMaterial, glowPoints } from '../engine/nightlights';
import { KIND, groundMaterial, kinds } from '../engine/surface';
import { BUSH, CROWN, TREE_KINDS, hasTrees, treeGeometry, treeMaterial } from '../engine/trees';
import { SHADOW_R } from '../engine/world';
import { insideSolid, type Solid } from '../engine/solid';
import { PaintAtlas, horizonTexture, makeWallAtlas } from '../engine/atlas';
import { SIGNS, shopSign, type SignStyle } from '../engine/textures';
import { LANE_W, turnAngle, type Building, type City, type Node, type Segment, type Station } from './city';
import { SIDEWALK } from './config';
import { OUT } from './place';
import { Kit, kitLook, type FacadeStyle } from './kit';
import { type Heights, type ModelDef, placePoint } from './landmarks';
import { besideLine, stopOffset, type LanePoint } from './traffic';

export const CURB_H = 0.14;
export type Quality = 'low' | 'medium' | 'high';

export interface CityMesh {
  /** walls that come and go: a helicopter that stands there */
  extra: Solid[];
  /** how far one sees, 1 on the ground */
  reach(k: number): void;
  group: THREE.Group;
  setNight(k: number): void;
  /** 1: so late that most windows are dark, and the lamps light the wet road themselves (see rain.ts) */
  late: number;
  updateSignals(time: number): void;
  /** hide patches that are lost in the haze, keep the mountains on the horizon */
  update(x: number, z: number, time: number, y?: number): void;
  /** where the billboards stand */
  boards: BoardSpot[];
  /** the heads of the street lamps that stand around */
  lamps(): { x: number; y: number; z: number }[];
  /** builds at once all that can be seen from a point: behind the loading screen, or when the player is suddenly somewhere else */
  fill(x: number, z: number): void;
  /** adds the trunks, lamp posts and board legs around a point to the list */
  posts(x: number, z: number, out: Solid[]): Solid[];
  dispose(): void;
}

const C = {
  asphalt: 0x3f4146, land: 0xa7a48f, pavement: 0xbfb9ad, curb: 0x9d978c, grass: 0x7da55a, plaza: 0xcfc6b4, pitch: 0xb08a5c, water: 0x3f8fb0,
  mark: 0xf2f2ee, pad: 0x55575c, white: 0xf4f1ea, pole: 0x4a4d52, door: 0x5a4030,
};
const ROOFS = [0x8a867e, 0x77756f, 0x6c6862, 0x7e868e, 0x94897a];
const ROOFS_LOW = [0x8c4b38, 0x7e868e, 0x9a5a42, 0x6f7b86, 0x8a867e];
const TINTS = [0xffffff, 0xf3e9d2, 0xe9ecee, 0xf2ddd0, 0xeae6d2, 0xf7efc9, 0xe6dccb];
const LAND = new Map<number, number>([[C.land, KIND.soil], [C.plaza, KIND.plaza], [C.grass, KIND.grass], [C.pitch, KIND.pitch], [C.water, KIND.water]]);
const PATCH = 380;
const SEE = 640;

interface Tree { x: number; z: number; s: number; type: number }
interface Pole { x: number; z: number; ry: number }
/** A square of the town: what has to be drawn in it, and the meshes while it is near. */
interface Part { x: number; z: number; jobs: (() => void)[]; done: number; kit: Kit | null; trees: Tree[]; poles: Pole[]; meshes: { mesh: THREE.Mesh | THREE.InstancedMesh | THREE.Points; x: number; z: number; r: number; own: boolean }[]; posts: Map<number, Solid[]>; live: boolean }

/** How high a model is in every square of four metres. For those who fly into it. */
function profile(def: ModelDef, k: Kit): Heights {
  const c = 4, w = Math.max(1, Math.ceil(def.w / c)), d = Math.max(1, Math.ceil(def.d / c)), out: Heights = { x0: (-w * c) / 2, z0: (-d * c) / 2, w, d, c, h: new Float32Array(w * d), top: 0 };
  const put = (x0: number, z0: number, x1: number, z1: number, y: number): void => {
    if (y < 1.6) return;
    out.top = Math.max(out.top, y);
    for (let j = Math.max(0, Math.floor((z0 - out.z0) / c)); j <= Math.min(d - 1, Math.floor((z1 - out.z0) / c)); j++) for (let i = Math.max(0, Math.floor((x0 - out.x0) / c)); i <= Math.min(w - 1, Math.floor((x1 - out.x0) / c)); i++) out.h[j * w + i] = Math.max(out.h[j * w + i], y);
  };
  if (def.tops) { for (const q of def.tops) put(q[0], q[1], q[2], q[3], q[4]); return out; }
  for (const { pos: p, idx } of [k.flat, k.tex]) for (let i = 0; i < idx.length; i += 3) {
    const A = idx[i] * 3, B = idx[i + 1] * 3, D = idx[i + 2] * 3;
    put(Math.min(p[A], p[B], p[D]), Math.min(p[A + 2], p[B + 2], p[D + 2]), Math.max(p[A], p[B], p[D]), Math.max(p[A + 2], p[B + 2], p[D + 2]), Math.max(p[A + 1], p[B + 1], p[D + 1]));
  }
  return out;
}

export function buildCityMesh(city: City, quality: Quality): CityMesh {
  const group = new THREE.Group();
  const rnd = mulberry32(77);
  const disposables: { dispose(): void }[] = [];
  const low = quality === 'low';
  const B = city.bounds;

  const atlas = makeWallAtlas(low);
  const paint = new PaintAtlas(2048, low ? 0.5 : 1);
  // a phone cannot hold a whole city: every street and house is a job of the square it stands in, done when the player comes near
  const parts = new Map<string, Part>();
  const at = (x: number, z: number, job: () => void): void => {
    const px = Math.floor(x / PATCH), pz = Math.floor(z / PATCH), key = px + ',' + pz;
    let p = parts.get(key);
    if (!p) parts.set(key, (p = { x: (px + 0.5) * PATCH, z: (pz + 0.5) * PATCH, jobs: [], done: 0, kit: null, trees: [], poles: [], meshes: [], posts: new Map(), live: false }));
    p.jobs.push(job);
  };
  const midOf = (seg: Segment): [number, number] => { besideLine(city, seg, seg.len / 2, 0, p0); return [p0.x, p0.z]; };
  /** the square being built and its kit */
  let now!: Part, kit!: Kit;

  // ---- open ground, parks and water ----
  const land = new Builder();
  const FAR = 3200;
  land.floor(B.x0 - FAR, B.z0 - FAR, B.x1 + FAR, Math.max(B.z1, OUT) + FAR, -0.06, C.land);
  const ground = new Builder();
  const fill = (b: Builder, pts: number[], y: number, color: number) => {
    const v: THREE.Vector2[] = [];
    for (let i = 0; i < pts.length; i += 2) v.push(new THREE.Vector2(pts[i], pts[i + 1]));
    for (const [p, q, r] of THREE.ShapeUtils.triangulateShape(v, [])) {
      const up = (v[q].x - v[p].x) * (v[r].y - v[p].y) - (v[q].y - v[p].y) * (v[r].x - v[p].x) < 0;
      const [m, n] = up ? [q, r] : [r, q];
      b.tri(v[p].x, y, v[p].y, v[m].x, y, v[m].y, v[n].x, y, v[n].y, color);
    }
  };
  const LAYER = { p: [-0.045, C.plaza], g: [-0.035, C.grass], s: [-0.03, C.pitch], w: [-0.02, C.water] } as const;
  for (const a of city.areas) fill(ground, a.poly.pts, LAYER[a.kind][0], LAYER[a.kind][1]);
  for (const r of city.rivers) {
    for (let i = 2; i < r.length; i += 2) {
      const dx = r[i] - r[i - 2], dz = r[i + 1] - r[i - 1], l = Math.hypot(dx, dz) || 1;
      const ox = (-dz / l) * 6, oz = (dx / l) * 6, ex = (dx / l) * 2, ez = (dz / l) * 2;
      ground.quad(r[i - 2] + ox - ex, -0.015, r[i - 1] + oz - ez, r[i] + ox + ex, -0.015, r[i + 1] + oz + ez, r[i] - ox + ex, -0.015, r[i + 1] - oz + ez, r[i - 2] - ox - ex, -0.015, r[i - 1] - oz - ez, C.water);
    }
  }
  const layer = (b: Builder, offset: number) => {
    const m = groundMaterial({ polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset });
    const mesh = new THREE.Mesh(kinds(b.build(), LAND), m);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    disposables.push(m, mesh.geometry);
  };
  layer(land, 6);
  layer(ground, 3);

  // ---- streets ----
  const p0: LanePoint = { x: 0, z: 0, heading: 0 }, p1: LanePoint = { x: 0, z: 0, heading: 0 };
  /** Where a street has to be cut into straight pieces to follow its bends. */
  const cuts = (seg: Segment, s0: number, s1: number): number[] => {
    const out = [s0];
    for (let i = 1; i < seg.cum.length - 1; i++) for (const o of [-4, 0, 4]) out.push(seg.cum[i] + o);
    for (let s = s0 + 40; s < s1 - 20; s += 40) out.push(s);
    out.push(s1);
    return out.filter((s) => s >= s0 && s <= s1).sort((a, b) => a - b).filter((s, i, a) => i === 0 || s - a[i - 1] > 0.05);
  };
  /** A band along the street between two distances from its middle; positive is right of a→b. */
  const band = (b: (k: Kit) => Builder, seg: Segment, s0: number, s1: number, o0: number, o1: number, y: number, color: number) => {
    const c = s1 - s0 < 5 ? [s0, s1] : cuts(seg, s0, s1);
    for (let i = 1; i < c.length; i++) {
      besideLine(city, seg, c[i - 1], o1, p0); const ax = p0.x, az = p0.z;
      besideLine(city, seg, c[i], o1, p0); const bx = p0.x, bz = p0.z;
      besideLine(city, seg, c[i], o0, p1); const cx = p1.x, cz = p1.z;
      besideLine(city, seg, c[i - 1], o0, p1);
      b(kit).quad(ax, y, az, bx, y, bz, cx, y, cz, p1.x, y, p1.z, color);
    }
  };
  /** The upright side of a kerb. `face` 1 looks to the right of a→b. */
  const kerb = (seg: Segment, o: number, face: number, s0: number, s1: number) => {
    const c = cuts(seg, s0, s1);
    for (let i = 1; i < c.length; i++) {
      besideLine(city, seg, c[face > 0 ? i - 1 : i], o, p0);
      besideLine(city, seg, c[face > 0 ? i : i - 1], o, p1);
      kit.flat.quad(p0.x, 0, p0.z, p1.x, 0, p1.z, p1.x, CURB_H, p1.z, p0.x, CURB_H, p0.z, C.curb);
    }
  };
  /** Is this point of a street also on another one (a fork, a slip road)? */
  const shared = (seg: Segment, s: number, o: number) => { besideLine(city, seg, s, o, p0); const l = city.locate(p0.x, p0.z); return !!l.node || (!!l.seg && l.seg !== seg); };
  const flat = (k: Kit) => k.flat, decal = (k: Kit) => k.decal;
  const MY = 0.03;
  for (const n of city.nodes) if (n.hull.length >= 6) at(n.x, n.z, () => fill(kit.flat, n.hull, 0, C.asphalt));
  const drawStreet = (seg: Segment): void => {
    const half = seg.road.half;
    band(flat, seg, -0.6, seg.len + 0.6, -half, half, 0, C.asphalt);
    for (const side of [1, -1]) {
      if (!(side > 0 ? seg.walkR : seg.walkL)) continue;
      const a = half * side, b = (half + SIDEWALK) * side;
      // in stretches, leaving out what would lie on another street
      let from = -1;
      const n = Math.max(1, Math.round(seg.len / 6)), w = seg.len / n;
      for (let i = 0; i <= n; i++) {
        const free = i < n && !shared(seg, (i + 0.5) * w, a + side * 0.4) && !shared(seg, (i + 0.5) * w, b);
        if (free && from < 0) from = i * w;
        if (!free && from >= 0) {
          band(flat, seg, from, i * w, Math.min(a, b), Math.max(a, b), CURB_H, C.pavement);
          kerb(seg, a, -side, from, i * w);
          kerb(seg, b, side, from, i * w);
          from = -1;
        }
      }
    }
    // ---- paint ----
    const e0 = seg.a.arms.length > 2 ? stopOffset(seg) : 0, e1 = seg.len - (seg.b.arms.length > 2 ? stopOffset(seg) : 0);
    const dashes = (o: number) => { for (let s = e0 + 1.5; s < e1 - 3; s += low ? 14 : 9) if (!shared(seg, s + 1.6, o)) band(decal, seg, s, s + 3.2, o - 0.07, o + 0.07, MY, C.mark); };
    if (seg.r > 0) {
      if (seg.f > 1) for (const o of [-0.2, 0.2]) band(decal, seg, e0, e1, o - 0.07, o + 0.07, MY, C.mark);
      else if (seg.road.cls < 3) dashes(0);
      for (let k = 1; k < seg.f; k++) { dashes(k * LANE_W); dashes(-k * LANE_W); }
    } else for (let k = 1; k < seg.f; k++) dashes((k - seg.f / 2) * LANE_W);
    for (const end of [0, 1] as const) {
      const n = end ? seg.b : seg.a;
      if (seg.len <= 34 || n.arms.length < 3) continue;
      const z0 = end ? seg.len - 3.9 : 0.9;
      for (let o = -half + 0.5; o < half - 0.6; o += 1.05) if (!shared(seg, z0 + 1.5, o + 0.26)) band(decal, seg, z0, z0 + 3, o, o + 0.52, MY, C.mark);
      const lanes = end ? seg.f : seg.r;
      if (n.signal && lanes) {
        const s = end ? seg.len - 5.2 : 4.8;
        band(decal, seg, s, s + 0.4, seg.r === 0 ? -half + 0.3 : end ? 0.3 : -half + 0.3, seg.r === 0 || end ? half - 0.3 : -0.3, MY, C.mark);
      }
    }
  };
  for (const seg of city.segs) at(...midOf(seg), () => drawStreet(seg));
  // the pavement goes round the corners, with the kerb let down
  const drawCorner = (n: Node): void => {
    const arms = n.arms.map((m) => ({ m, h: city.headingAt(m.seg, m.end) + (m.end ? Math.PI : 0) })).sort((a, b) => turnAngle(0, a.h) - turnAngle(0, b.h));
    if (arms.length < 2) return;
    arms.forEach(({ m }, i) => {
      const o = arms[(i + 1) % arms.length].m;
      // leaving the crossing, headings grow to the left: my left pavement meets the next street's right one
      const sa = m.end ? 1 : -1, sb = o.end ? -1 : 1;
      if (!(sa > 0 ? m.seg.walkR : m.seg.walkL) || !(sb > 0 ? o.seg.walkR : o.seg.walkL)) return;
      const by = (q: typeof m, side: number, off: number) => { const p = besideLine(city, q.seg, q.end ? q.seg.len : 0, side * (q.seg.road.half + off), p0); return [p.x, p.z]; };
      const a0 = by(m, sa, 0), a1 = by(m, sa, SIDEWALK), b0 = by(o, sb, 0), b1 = by(o, sb, SIDEWALK);
      if (Math.hypot(a0[0] - b0[0], a0[1] - b0[1]) > 45) return;
      fill(kit.flat, [...a0, ...a1, ...b1, ...b0], 0.02, C.pavement);
    });
  };
  for (const n of city.nodes) if (n.arms.length > 1) at(n.x, n.z, () => drawCorner(n));

  // ---- buildings ----
  const styleOf = (b: Building): FacadeStyle => {
    if (b.kind === 'industrial') return 'industrial';
    if (b.kind === 'modern') return b.floors >= 12 ? 'tower' : b.tint < 0.55 ? 'glass' : 'new';
    if (b.kind === 'mahalla') return b.floors < 2 ? 'mahalla' : 'brick';
    if (b.kind === 'shops') return 'shops';
    return b.floors >= 7 ? (b.tint < 0.5 ? 'grille' : 'panel') : b.tint < 0.3 ? 'grille' : b.tint < 0.65 ? 'brick' : 'panel';
  };
  const facing = (x: number, z: number, nx: number, nz: number, w: number, y0: number, y1: number, color: number) => {
    const rx = nz * (w / 2), rz = -nx * (w / 2);
    kit.flat.quad(x - rx, y0, z - rz, x + rx, y0, z + rz, x + rx, y1, z + rz, x - rx, y1, z - rz, color);
  };
  const drawHouse = (b: Building): void => {
    const k = kit;
    const p = b.pts, n = p.length / 2;
    const style = styleOf(b);
    const tint = TINTS[Math.floor(b.lit * TINTS.length)];
    const shop = !!b.front && b.front.seg.road.cls <= 1 && b.lit > 0.35;
    let along = 0, top = 0;
    for (let i = n - 1; i >= 0; i--) {
      const j = (i + n - 1) % n;
      const ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
      top = k.facade(ax, az, bx, bz, -0.05, style, b.floors, { tint, shop, along });
      along += Math.hypot(bx - ax, bz - az);
    }
    const roof = b.floors <= 2 ? ROOFS_LOW : ROOFS;
    fill(k.flat, p, top, roof[b.id % roof.length]);
    if (b.floors >= 5 && insideSolid(b, b.x - 2, b.z - 2) && insideSolid(b, b.x + 2, b.z + 2)) k.box(b.x - 2, top, b.z - 2, b.x + 2, top + 2.6, b.z + 2, 0x9a958b);
    if (!low) k.shade.prism(p, top);
    if (b.front) facing(b.doorX + b.front.ix * 0.42, b.doorZ + b.front.iz * 0.42, -b.front.ix, -b.front.iz, 1.5, 0, 2.3, C.door);
  };
  for (const b of city.buildings) if (!b.hidden) at(b.x, b.z, () => drawHouse(b));

  /** Lit windows on both sides of the door, an awning over them, and a step without snow. */
  const shopfront = (p: City['pois'][number]): void => {
    const { ix, iz } = p.front, tx = -iz, tz = ix, half = p.type === 'market' ? 3.7 : 2.8, warm = p.type === 'cafe', near = 0.36, x = p.doorX + ix * near, z = p.doorZ + iz * near;
    for (const s of [-1, 1]) {
      const mid = s * (half / 2 + 0.55), w = half - 1.0;
      facing(x + tx * mid, z + tz * mid, -ix, -iz, w + 0.16, 0.34, 2.72, warm ? 0x5d2a2a : 0x20382c); facing(x + tx * mid - ix * 0.02, z + tz * mid - iz * 0.02, -ix, -iz, w, 0.44, 2.62, warm ? 0xffdca0 : 0xeaf6e6);
      // three boards with goods on them, seen through the glass
      for (let row = 0; row < 3; row++) {
        const y = 0.56 + row * 0.62, n = warm ? 5 : 8;
        facing(x + tx * mid - ix * 0.03, z + tz * mid - iz * 0.03, -ix, -iz, w * 0.96, y - 0.05, y, warm ? 0x7a4d2b : 0xb9c4bd);
        for (let i = 0; i < n; i++) { const c = (i * 5 + row * 3 + (s > 0 ? 2 : 0)) % 7, u = mid + ((i + 0.5) / n - 0.5) * w * 0.94; facing(x + tx * u - ix * 0.035, z + tz * u - iz * 0.035, -ix, -iz, (w / n) * (warm ? 0.7 : 0.62), y, y + (warm ? 0.15 + (c % 3) * 0.05 : 0.24 + (c % 4) * 0.06), (warm ? [0xc98a45, 0xfdf3e4, 0xb8742f, 0xf3b7c4, 0x5a3018, 0xe0a860, 0xc4303f] : [0xd8342c, 0xf2b21c, 0x2f7fd0, 0x3aa655, 0xf7f5ee, 0xe8712a, 0x7b3fa0])[c]); }
      }
    }
  };

  // ---- signs over the doors that matter ----
  const board = (x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, st: SignStyle, both = false) => kit.sign(x, y, z, nx, nz, w, h, paint.sign(st), both);
  // painted now, all of them: the sheet goes to the graphics card once and not again while he drives
  const shopNo = new Map<string, number>();
  for (const p of city.pois) {
    if (p.station || p.plot || p.type === 'home') continue; // people move: no board says whose house it is
    if (!shopNo.has(p.name[0])) shopNo.set(p.name[0], shopNo.size);
    const st = SIGNS[p.type] ?? shopSign(p.name[0], shopNo.get(p.name[0])!), uv = p.type === 'depo' ? paint.sign(st, 256, 64) : paint.sign(st);
    at(p.doorX, p.doorZ, () => kit.sign(p.doorX + p.front.ix * 0.25, 3.3, p.doorZ + p.front.iz * 0.25, -p.front.ix, -p.front.iz, p.type === 'hub' ? 9 : p.type === 'market' ? 7.2 : 5.4, p.type === 'hub' ? 1.6 : p.type === 'market' ? 1.26 : 0.95, uv));
    if (p.type === 'market' || p.type === 'cafe') at(p.doorX, p.doorZ, () => shopfront(p));
  }

  // ---- filling stations, drawn with u along the traffic and v away from the road ----
  const drawStation = (st: Station) => {
    const k = kit.child();
    const col = st.type === 'methane' ? 0x0b6fb8 : st.type === 'petrol' ? 0xd42027 : 0x11834a;
    const bx = (u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, color: number, o?: { top?: number | null; bottom?: boolean }) => k.box(-u1, y0, -v1, -u0, y1, -v0, color, o);
    const rel = (x: number, z: number) => ({ u: (x - st.x) * st.ux + (z - st.z) * st.uz, v: (x - st.x) * st.vx + (z - st.z) * st.vz });
    k.flat.floor(-st.w / 2, -st.d, st.w / 2, SIDEWALK, CURB_H + 0.012, C.pad);
    const sg = paint.sign(SIGNS[st.type]);
    const q = rel(st.pumpX, st.pumpZ);
    if (st.type === 'charger') {
      for (let n = -1; n <= 1; n++) bx(q.u + n * 4.2 - 0.3, q.u + n * 4.2 + 0.3, 0, 2.2, q.v + 2.6, q.v + 3.2, C.white, { top: col });
    } else {
      const L = st.type === 'methane' ? 13 : 16, v = q.v + 1.2;
      bx(q.u - L / 2, q.u + L / 2, 5.2, 5.95, v - 3.75, v + 3.75, col, { top: C.white, bottom: true });
      for (const s of [-1, 1]) {
        bx(q.u + s * (L / 2 - 1.4) - 0.22, q.u + s * (L / 2 - 1.4) + 0.22, 0, 5.2, v + 2.2, v + 2.6, C.white);
        bx(q.u + s * 2.6 - 0.4, q.u + s * 2.6 + 0.4, 0, 1.9, q.v + 2.1, q.v + 2.9, col, { top: C.white });
      }
      k.sign(-q.u, 5.58, -(v - 3.82), 0, 1, 9, 0.7, sg);
      const kv0 = st.d - 4, kv1 = st.d - 0.5;
      k.tbox(-5, -kv1, 5, -kv0, 0, [[k.s.shopA, 4]]);
      bx(-5.3, 5.3, 4, 4.3, kv0 - 0.3, kv1 + 0.3, col);
      if (!low) k.shade.box(-q.u - L / 2, -v - 3.75, -q.u + L / 2, -v + 3.75, 5.95, 5.2);
    }
    // a pylon at the kerb, read from both directions
    const pu = -st.w / 2 + 2.5;
    bx(pu - 0.2, pu + 0.2, 0, 7.6, 0.6, 1, C.pole);
    k.sign(-pu + 0.25, 6.7, -0.8, 1, 0, 3.6, 1.1, sg, true);
    kit.merge(k, st.x, 0, st.z, Math.atan2(-st.vx, -st.vz));
  };
  for (const st of city.stations) { paint.sign(SIGNS[st.type]); at(st.x, st.z, () => drawStation(st)); }

  // ---- speed cameras: a pole at the kerb with a box and a sign ----
  for (const c of city.cameras) at(c.px, c.pz, () => {
    const k = kit;
    k.box(c.px - 0.09, 0, c.pz - 0.09, c.px + 0.09, 5.2, c.pz + 0.09, C.pole);
    k.box(c.px - 0.35, 5.2, c.pz - 0.35, c.px + 0.35, 5.8, c.pz + 0.35, 0xf5a300, { top: 0x222222 });
    board(c.px, 4.3, c.pz, -c.tx, -c.tz, 2.4, 0.8, { text: 'RADAR 60', bg: '#ffffff', fg: '#17130f', accent: '#d42027' }, true);
  });

  // ---- sights, metro entrances, bus stops ----
  for (const m of city.models) at(m.x, m.z, () => {
    const own = kit.child();
    m.def.build(own);
    m.prof ??= profile(m.def, own);
    kit.merge(own, m.x, 0, m.z, m.rot);
    for (const [tx, tz, type, size] of m.def.trees ?? []) { const [x, z] = placePoint(tx, tz, m.x, m.z, m.rot); now.trees.push({ x, z, s: size, type }); }
  });

  // ---- traffic lights: a mast at the right-hand kerb of every approach ----
  interface Lamp { node: Node; seg: Segment; x: number; z: number; bulbs: { x: number; y: number; z: number; ry: number }[] }
  const lamps: Lamp[] = [];
  for (const n of city.nodes) {
    if (!n.signal) continue;
    for (const m of n.arms) {
      const dir = m.end ? 1 : -1;
      if (!city.lanes(m.seg, dir)) continue;
      const s = m.end ? m.seg.len - stopOffset(m.seg) + 0.6 : stopOffset(m.seg) - 0.6;
      const half = m.seg.road.half;
      besideLine(city, m.seg, s, dir * (half + 0.8), p0);
      const reach = Math.min(half, 6.5);
      besideLine(city, m.seg, s, dir * (half + 0.8 - reach), p1);
      const ax = p0.x, az = p0.z, bx = p1.x, bz = p1.z;
      at(ax, az, () => {
        kit.beam(ax, 0, az, ax, 6.3, az, 0.13, 0.1, C.pole, 6);
        kit.beam(ax, 6.15, az, bx, 6.15, bz, 0.09, 0.07, C.pole, 4);
        for (const [x, z, y] of [[bx, bz, 5.2], [ax, az, 3.4]]) kit.beam(x, y - 0.95, z, x, y + 0.95, z, 0.4, 0.4, 0x1d1f22, 4);
      });
      const h = p0.heading + (dir > 0 ? 0 : Math.PI);
      const fx = Math.sin(h), fz = Math.cos(h);
      for (const [x, z, y] of [[p1.x, p1.z, 5.2], [p0.x, p0.z, 3.4]]) {
        lamps.push({ node: n, seg: m.seg, x, z, bulbs: [0, 1, 2].map((q) => ({ x: x - fx * 0.42, y: y + 0.6 - q * 0.6, z: z - fz * 0.42, ry: h + Math.PI })) });
      }
    }
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const bulbGeo = new THREE.CircleGeometry(0.24, 8), bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, lamps.length * 3);
  bulbMesh.frustumCulled = false;
  bulbMesh.count = 0;
  if (lamps.length) bulbMesh.setColorAt(0, new THREE.Color(0x222222));
  group.add(bulbMesh);
  disposables.push(bulbGeo, bulbMat);
  const ON = [new THREE.Color(0xff3b30), new THREE.Color(0xffc21a), new THREE.Color(0x2bdc5a)];
  const OFF = [new THREE.Color(0x3a1513), new THREE.Color(0x3a2f10), new THREE.Color(0x123a1f)];
  // only the lights near the camera are worked: the list is made anew every sixty metres
  let shown: Lamp[] = [], last: string[] = [], lx = 1e9, lz = 1e9;
  const nearLights = (x: number, z: number): void => {
    if (Math.hypot(x - lx, z - lz) < 60) return;
    lx = x; lz = z; last = [];
    shown = lamps.filter((l) => Math.hypot(l.x - x, l.z - z) < SEE);
    shown.forEach((l, i) => l.bulbs.forEach((b, k) => bulbMesh.setMatrixAt(i * 3 + k, m4.compose(v3.set(b.x, b.y, b.z), q4.setFromAxisAngle(UP, b.ry), s3.set(1, 1, 1)))));
    bulbMesh.count = shown.length * 3;
    bulbMesh.instanceMatrix.needsUpdate = true;
  };
  const updateSignals = (time: number) => {
    let dirty = false;
    shown.forEach((l, i) => {
      const st = city.signal(l.node, l.seg, time);
      if (last[i] === st) return;
      last[i] = st;
      const on = st === 'r' ? 0 : st === 'y' ? 1 : 2;
      for (let k = 0; k < 3; k++) bulbMesh.setColorAt(i * 3 + k, k === on ? ON[k] : OFF[k]);
      dirty = true;
    });
    if (dirty && bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true;
  };

  // ---- trees along the streets and in the parks; street lamps ----
  const near: Solid[] = [];
  const clear = (x: number, z: number, r: number) => {
    const loc = city.locate(x, z);
    return loc.block?.kind === 'land' && !city.collidersNear(x, z, near).some((s) => insideSolid(s, x, z, r)) && !city.pois.some((p) => Math.abs(p.doorX - x) < 5 && Math.abs(p.doorZ - z) < 5);
  };
  const feet = city.models.map((m) => ({ m, r: Math.hypot(m.def.w, m.def.d) / 2 }));
  const onModel = (x: number, z: number) => feet.some(({ m, r }) => {
    const dx = x - m.x, dz = z - m.z;
    if (dx * dx + dz * dz > r * r) return false;
    const cs = Math.cos(m.rot), sn = Math.sin(m.rot);
    return Math.abs(dx * cs - dz * sn) < m.def.w / 2 && Math.abs(dx * sn + dz * cs) < m.def.d / 2;
  });
  // nothing grows between a sight and the place it is looked at from
  const views = city.place.sights.filter((q) => q.model).map((q) => { const l = city.landmarks.find((k) => k.id === q.id)!; return { x: l.x, z: l.z, dx: q.x - l.x, dz: q.z - l.z }; });
  const inView = (x: number, z: number): boolean => views.some((v) => { const k = Math.max(0, Math.min(1, ((x - v.x) * v.dx + (z - v.z) * v.dz) / (v.dx * v.dx + v.dz * v.dz || 1))); return Math.hypot(x - v.x - v.dx * k, z - v.z - v.dz * k) < 9 + 22 * k; });
  // billboards along the large streets, turned a little towards those who drive up to them
  const boards: (BoardSpot & { seg: Segment; s: number; side: number })[] = [];
  const free = (seg: Segment, s: number, side: number, k: number): boolean => {
    for (let off = 0; off <= 3.2 * k; off += 1.6) { besideLine(city, seg, s, side * (seg.road.half + SIDEWALK + 1.3 + off), p0); if (!clear(p0.x, p0.z, 0.9) || onModel(p0.x, p0.z) || inView(p0.x, p0.z)) return false; }
    besideLine(city, seg, s, side * (seg.road.half + SIDEWALK + 1.3), p0);
    return !boards.some((b) => Math.hypot(b.x - p0.x, b.z - p0.z) < (b.side === side && b.seg === seg ? 170 : 84)) && !city.pois.some((p) => Math.hypot(p.front.cx - p0.x, p.front.cz - p0.z) < 17 || Math.hypot(p.x - p0.x, p.z - p0.z) < p.r + 6);
  };
  const most = (low ? 90 : 220) * (city.segs.length > 900 ? 2.5 : 1);
  for (const seg of city.segs) for (const side of [1, -1]) {
    if (seg.road.cls > 1 || !seg.open || seg.len < 74 || !(side > 0 ? seg.walkR && seg.f : seg.walkL && seg.r)) continue;
    for (let s = 34 + rnd() * 16; s < seg.len - 30; s += 11) {
      const size = seg.road.cls === 0 && seg.road.lanes > 2 ? 1.22 : 1;
      if (boards.length >= most || !free(seg, s, side, size)) continue;
      const drive = p0.heading + (side > 0 ? 0 : Math.PI);
      boards.push({ x: p0.x, z: p0.z, ry: drive + Math.PI - 0.16, size, led: seg.road.cls === 0 && boards.length % 4 === 3, seg, s, side });
      s += 160;
    }
  }
  const hides = (seg: Segment, s: number, side: number): boolean => boards.some((b) => b.seg === seg && b.side === side && (s - b.s) * side > -30 && (s - b.s) * side < 9);
  const step = low ? 24 : quality === 'medium' ? 16 : 12;
  // the same trees for everybody and every time: each street and each park has numbers of its own
  const plantStreet = (seg: Segment): void => { const rnd = mulberry32(seg.id * 7919 + 77), { trees, poles } = now; for (const side of [1, -1]) {
    if (!(side > 0 ? seg.walkR : seg.walkL)) continue;
    // one street, one kind of tree
    const type = [0, 3, 0, 4, 1][seg.id % 5];
    for (let s = 9; s < seg.len - 8; s += step) {
      besideLine(city, seg, s + rnd() * 2, side * (seg.road.half + SIDEWALK + 1.3), p0);
      if (!hides(seg, s, side) && clear(p0.x, p0.z, 1.6) && !onModel(p0.x, p0.z) && !inView(p0.x, p0.z)) trees.push({ x: p0.x, z: p0.z, s: 0.85 + rnd() * 0.5, type });
    }
    if (seg.road.cls <= 1) for (let s = side > 0 ? 14 : 30; s < seg.len - 10; s += low ? 50 : 34) {
      besideLine(city, seg, s, side * (seg.road.half + 0.6), p0);
      if (city.plots.some((q) => { const dx = p0.x - q.x, dz = p0.z - q.z; return Math.abs(dx * q.ux + dz * q.uz) < q.w / 2 + 2 && Math.abs(dx * q.vx + dz * q.vz) < 12; })) continue;
      poles.push({ x: p0.x, z: p0.z, ry: p0.heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2) });
    }
  } };
  const plantPark = (a: City['areas'][number], seed: number): void => {
    const rnd = mulberry32(seed * 104729 + 5), { trees } = now;
    const { x0, x1, z0, z1 } = a.poly;
    const count = Math.min(260, ((x1 - x0) * (z1 - z0)) / (low ? 380 : quality === 'medium' ? 210 : 150));
    for (let i = 0; i < count; i++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (x < B.x0 - 60 || x > B.x1 + 60 || z < B.z0 - 60 || z > B.z1 + 60) continue;
      if (insideSolid(a.poly, x, z) && !onModel(x, z) && !inView(x, z) && clear(x, z, 2) && !boards.some((b) => Math.hypot(b.x - x, b.z - z) < 6)) trees.push({ x, z, s: 0.8 + rnd() * 0.7, type: [0, 0, 3, 4, 2, 2][Math.floor(rnd() * 6)] });
    }
    // bushes in between
    if (hasTrees() && !low) for (let i = 0; i < count * 0.55; i++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (x > B.x0 && x < B.x1 && z > B.z0 && z < B.z1 && insideSolid(a.poly, x, z) && !onModel(x, z) && !inView(x, z) && clear(x, z, 1)) trees.push({ x, z, s: 0.7 + rnd() * 0.6, type: BUSH });
    }
  };
  for (const seg of city.segs) at(...midOf(seg), () => plantStreet(seg));
  // a large park is planted square by square, so that nobody has to wait for all of it
  city.areas.forEach((a, i) => { if (a.kind === 'g') at((a.poly.x0 + a.poly.x1) / 2, (a.poly.z0 + a.poly.z1) / 2, () => plantPark(a, i)); });
  // what a car can run into: found by squares of 8 m
  const square = (x: number, z: number) => (Math.floor(x / 8) + 4096) * 8192 + Math.floor(z / 8) + 4096;
  const post = (grid: Map<number, Solid[]>, x: number, z: number, r: number) => {
    const s: Solid = { x0: x - r, x1: x + r, z0: z - r, z1: z + r };
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) { const q = square(x + i * 8, z + k * 8), l = grid.get(q); if (l) l.push(s); else grid.set(q, [s]); }
  };
  const legs = new Map<number, Solid[]>();
  for (const b of boards) for (const k of b.led ? [-1.9, 1.9] : [0]) post(legs, b.x + Math.cos(b.ry) * k * (b.size ?? 1), b.z - Math.sin(b.ry) * k * (b.size ?? 1), b.led ? 0.4 : 0.55);

  // ---- a square comes and goes ----
  const pools = new THREE.Group(), glows = new THREE.Group();
  const keep = (into: THREE.Group, mesh: Part['meshes'][number]['mesh'], own: boolean): void => {
    const s = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).boundingSphere! : mesh.geometry.boundingSphere ?? (mesh.geometry.computeBoundingSphere(), mesh.geometry.boundingSphere!);
    now.meshes.push({ mesh, x: s.center.x, z: s.center.z, r: s.radius, own });
    into.add(mesh);
  };
  const tone = new THREE.Color();
  const scatter = <T>(into: THREE.Group, items: T[], g: THREE.BufferGeometry, m: THREE.Material, place: (t: T) => THREE.Matrix4, tint?: (t: T) => number): void => {
    if (!items.length) return;
    const mesh = new THREE.InstancedMesh(g, m, items.length);
    items.forEach((t, n) => { mesh.setMatrixAt(n, place(t)); if (tint) mesh.setColorAt(n, tone.setHex(tint(t))); });
    mesh.computeBoundingSphere();
    mesh.castShadow = !m.transparent;
    if (into === pools) mesh.renderOrder = 2;
    keep(into, mesh, false);
  };
  const upTree = (t: Tree) => m4.compose(v3.set(t.x, 0, t.z), q4.setFromAxisAngle(UP, t.x * 12.9898 + t.z), s3.set(t.s, t.s * (0.92 + Math.abs(Math.sin(t.x * 7.7 + t.z)) * 0.2), t.s));
  const pickOf = (list: number[]) => (t: { x: number; z: number }) => list[Math.floor(Math.abs(Math.sin(t.x * 3.1 + t.z * 1.7)) * list.length) % list.length];
  /** kind of tree → what to draw it with */
  const kindsOf: { is(t: Tree): boolean; parts: [THREE.BufferGeometry, THREE.Material][]; tint(t: Tree): number }[] = [];
  if (hasTrees()) {
    const mat = treeMaterial(quality === 'high');
    disposables.push(mat);
    const LEAF = [0xffffff, 0xf0f2e0, 0xe2ead0, 0xfff6dc, 0xd8e2c8];
    for (let type = 0; type < TREE_KINDS; type++) {
      const g = treeGeometry(type, low);
      disposables.push(g);
      kindsOf.push({ is: (t) => t.type === type, parts: [[g, mat]], tint: pickOf(LEAF) });
    }
  } else {
    const trunkGeo = new THREE.CylinderGeometry(0.17, 0.25, 3.2, 5).translate(0, 1.6, 0);
    const crowns = [0, 1, 2].map(crownGeometry);
    const leaves = leafTexture(low);
    const treeMat = leafMaterial(leaves), trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5138, roughness: 0.95 });
    const GREENS = [[0x9fc46a, 0xaccd78, 0x8fb85e, 0xb9cf7c], [0x93bb62, 0x9fc46e], [0x7fa777, 0x74a070]];
    for (let type = 0; type < 3; type++) kindsOf.push({ is: (t) => (t.type > 2 ? 0 : t.type) === type, parts: [[crowns[type], treeMat], [trunkGeo, trunkMat]], tint: pickOf(GREENS[type]) });
    disposables.push(trunkGeo, ...crowns, leaves, treeMat, trunkMat);
  }
  const poleGeo = new THREE.BoxGeometry(0.16, 7.6, 0.16).translate(0, 3.8, 0), headGeo = new THREE.BoxGeometry(0.42, 0.14, 1.5).translate(0, 7.55, 0.9);
  const poleMat = new THREE.MeshStandardMaterial({ color: C.pole, roughness: 0.5, metalness: 0.4 }), headMat = new THREE.MeshBasicMaterial({ color: 0x9aa0a6 });
  const poolGeo = new THREE.CircleGeometry(7.5, 14).rotateX(-Math.PI / 2).translate(0, 0.2, 2.4);
  const poolMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      gr.addColorStop(0, 'rgba(255,214,140,0.55)');
      gr.addColorStop(1, 'rgba(255,214,140,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    }, false),
    transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const upright = (p: Pole) => m4.compose(v3.set(p.x, 0, p.z), q4.setFromAxisAngle(UP, p.ry), s3.set(1, 1, 1));
  pools.visible = glows.visible = false;
  group.add(pools, glows);
  const glowMat = glowMaterial(), headOf = (q: Pole) => ({ x: q.x + Math.sin(q.ry) * 1.2, y: 7.45, z: q.z + Math.cos(q.ry) * 1.2 });
  disposables.push(glowMat);
  disposables.push(poleGeo, headGeo, poleMat, headMat, poolGeo, poolMat, poolMat.map!);

  const ads = new Billboards(boards, quality, low ? 420 : 620);
  group.add(ads.group);

  // ---- the meshes of a square ----
  const look = kitLook(new Kit(atlas, paint, quality), { shadows: !low, far: SHADOW_R[quality] });
  const finish = (p: Part): void => {
    now = p; kit = p.kit!;
    const { trees, poles } = p;
    for (const t of trees) if (t.type !== BUSH) post(p.posts, t.x, t.z, 0.13 + t.s * 0.06);
    for (const q of poles) post(p.posts, q.x, q.z, 0.09);
    if (!low) for (const t of trees) kit.shade.blob(t.x, t.z, CROWN[t.type][0] * t.s, CROWN[t.type][1] * t.s);
    for (const k of kindsOf) { const l = trees.filter((t) => k.is(t)); k.parts.forEach(([g, m], i) => scatter(group, l, g, m, upTree, i ? undefined : k.tint)); }
    scatter(group, poles, poleGeo, poleMat, upright); scatter(group, poles, headGeo, headMat, upright);
    scatter(pools, poles, poolGeo, poolMat, upright);
    // the glow around every lamp head
    if (poles.length) keep(glows, glowPoints(poles.map((q) => ({ ...headOf(q), size: 3.4, color: 0xffcf8a })), glowMat), true);
    for (const m of look.dress(kit)) keep(group, m, true);
    p.kit = null; p.live = true; p.trees = [];
  };
  /** Works on a square until it is ready or the time is up. */
  const work = (p: Part, until: number): boolean => {
    now = p; kit = p.kit ??= new Kit(atlas, paint, quality);
    while (p.done < p.jobs.length) { p.jobs[p.done++](); if (p.done % 6 === 0 && performance.now() > until) return false; }
    finish(p);
    return true;
  };
  const drop = (p: Part): void => {
    for (const m of p.meshes) { m.mesh.removeFromParent(); if (m.own) m.mesh.geometry.dispose(); else (m.mesh as THREE.InstancedMesh).dispose(); }
    p.meshes = []; p.posts.clear(); p.trees = []; p.poles = []; p.kit = null; p.done = 0; p.live = false;
  };
  const list = [...parts.values()], from = (p: Part, x: number, z: number): number => Math.hypot(p.x - x, p.z - z);
  let live: Part[] = [], queue: Part[] = [], qx = 1e9, qz = 1e9;
  const plan = (x: number, z: number): void => {
    if (Math.hypot(x - qx, z - qz) < 40) return;
    qx = x; qz = z;
    for (const p of list) if ((p.live || p.kit) && from(p, x, z) > DROP) drop(p);
    live = list.filter((p) => p.live);
    queue = list.filter((p) => !p.live && from(p, x, z) < BUILD).sort((a, b) => from(a, x, z) - from(b, x, z));
  };

  // ---- mountains on the horizon ----
  const mtTex = horizonTexture();
  const mtGeo = new THREE.CylinderGeometry(1700, 1700, 230, 48, 1, true);
  const mtMat = new THREE.MeshBasicMaterial({ map: mtTex, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const mt = new THREE.Mesh(mtGeo, mtMat);
  mt.position.y = 100;
  mt.renderOrder = -1;
  mt.frustumCulled = false;
  group.add(mt);
  disposables.push(mtTex, mtGeo, mtMat, paint.texture, atlas.map, atlas.glow);

  const dayHead = new THREE.Color(0x9aa0a6), nightHead = new THREE.Color(0xffe2a8);
  let night = 0;
  /** how far one sees and builds: further for whoever flies */
  let SEEN = SEE, BUILD = 0, DROP = 0;
  const reach = (k: number): void => { SEEN = SEE * k; BUILD = SEEN + PATCH * 0.95; DROP = SEEN + PATCH * 2.1; qx = 1e9; mt.scale.setScalar(Math.max(1, k * 0.98)); };
  reach(1);
  const extra: Solid[] = [];
  return {
    group,
    boards,
    extra,
    reach,
    lamps: () => live.flatMap((p) => p.poles.map(headOf)),
    fill(x: number, z: number): void { qx = 1e9; plan(x, z); for (const p of queue) work(p, Infinity); live.push(...queue); queue = []; nearLights(x, z); updateSignals(0); },
    posts(x: number, z: number, out: Solid[]): Solid[] { const q = square(x, z); for (const s of legs.get(q) ?? []) out.push(s); for (const p of live) { const l = p.posts.get(q); if (l) for (const s of l) out.push(s); } for (const s of extra) if (x > s.x0 - 8 && x < s.x1 + 8 && z > s.z0 - 8 && z < s.z1 + 8) out.push(s); return out; },
    updateSignals,
    late: 0,
    setNight(k: number): void {
      night = k;
      look.setNight(k * (1 - 0.5 * this.late));
      ads.setNight(k);
      headMat.color.copy(dayHead).lerp(nightHead, k);
      pools.visible = glows.visible = k > 0.05;
      poolMat.opacity = k * 0.9 * (1 - this.late);
      mtMat.color.setScalar(1 - k * 0.72);
    },
    update(x: number, z: number, time: number, y = 0): void {
      ads.update(time, x, z);
      mt.position.x = x; mt.position.z = z; mt.position.y = 100 + Math.max(0, y - 14);
      nearLights(x, z);
      plan(x, z);
      if (queue.length) {
        // what stands right here cannot wait; the rest is built a little in every frame, faster where it is about to be seen
        const d = from(queue[0], x, z), until = d < PATCH * 0.9 ? Infinity : performance.now() + (d < SEEN ? 7 : 3);
        while (queue.length && (until < Infinity || from(queue[0], x, z) < PATCH * 0.9) && work(queue[0], until)) { live.push(queue.shift()!); if (performance.now() > until) break; }
      }
      for (const p of live) for (const m of p.meshes) m.mesh.visible = Math.hypot(m.x - x, m.z - z) < SEEN + m.r && (m.mesh.renderOrder !== 3 || night > 0.03);
    },
    dispose(): void {
      for (const p of list) drop(p);
      look.dispose();
      ads.dispose();
      for (const d of disposables) d.dispose();
      group.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
    },
  };
}
