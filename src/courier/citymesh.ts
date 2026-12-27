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
import { Kit, kitMeshes, type FacadeStyle } from './kit';
import { placeModel, placePoint } from './landmarks';
import { besideLine, stopOffset, type LanePoint } from './traffic';

export const CURB_H = 0.14;
export type Quality = 'low' | 'medium' | 'high';

export interface CityMesh {
  group: THREE.Group;
  setNight(k: number): void;
  /** 1: so late that most windows are dark, and the lamps light the wet road themselves (see rain.ts) */
  late: number;
  updateSignals(time: number): void;
  /** hide patches that are lost in the haze, keep the mountains on the horizon */
  update(x: number, z: number, time: number): void;
  /** where the billboards stand */
  boards: BoardSpot[];
  /** the heads of the street lamps */
  lamps: { x: number; y: number; z: number }[];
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

export function buildCityMesh(city: City, quality: Quality): CityMesh {
  const group = new THREE.Group();
  const rnd = mulberry32(77);
  const disposables: { dispose(): void }[] = [];
  const low = quality === 'low';
  const B = city.bounds;

  const atlas = makeWallAtlas(low);
  const paint = new PaintAtlas(2048, low ? 0.5 : 1);
  const kits = new Map<string, Kit>();
  const patch = (x: number, z: number) => Math.floor(x / PATCH) + ',' + Math.floor(z / PATCH);
  const kitAt = (x: number, z: number): Kit => {
    const k = patch(x, z);
    let v = kits.get(k);
    if (!v) { v = new Kit(atlas, paint, quality); kits.set(k, v); }
    return v;
  };

  // ---- open ground, parks and water ----
  const land = new Builder();
  const FAR = 900;
  land.floor(B.x0 - FAR, B.z0 - FAR, B.x1 + FAR, B.z1 + FAR, -0.06, C.land);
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
      b(kitAt(ax, az)).quad(ax, y, az, bx, y, bz, cx, y, cz, p1.x, y, p1.z, color);
    }
  };
  /** The upright side of a kerb. `face` 1 looks to the right of a→b. */
  const kerb = (seg: Segment, o: number, face: number, s0: number, s1: number) => {
    const c = cuts(seg, s0, s1);
    for (let i = 1; i < c.length; i++) {
      besideLine(city, seg, c[face > 0 ? i - 1 : i], o, p0);
      besideLine(city, seg, c[face > 0 ? i : i - 1], o, p1);
      kitAt(p0.x, p0.z).flat.quad(p0.x, 0, p0.z, p1.x, 0, p1.z, p1.x, CURB_H, p1.z, p0.x, CURB_H, p0.z, C.curb);
    }
  };
  /** Is this point of a street also on another one (a fork, a slip road)? */
  const shared = (seg: Segment, s: number, o: number) => { besideLine(city, seg, s, o, p0); const l = city.locate(p0.x, p0.z); return !!l.node || (!!l.seg && l.seg !== seg); };
  const flat = (k: Kit) => k.flat, decal = (k: Kit) => k.decal;
  const MY = 0.03;
  for (const n of city.nodes) if (n.hull.length >= 6) fill(kitAt(n.x, n.z).flat, n.hull, 0, C.asphalt);
  for (const seg of city.segs) {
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
  }
  // the pavement goes round the corners, with the kerb let down
  for (const n of city.nodes) {
    const arms = n.arms.map((m) => ({ m, h: city.headingAt(m.seg, m.end) + (m.end ? Math.PI : 0) })).sort((a, b) => turnAngle(0, a.h) - turnAngle(0, b.h));
    if (arms.length < 2) continue;
    arms.forEach(({ m }, i) => {
      const o = arms[(i + 1) % arms.length].m;
      // leaving the crossing, headings grow to the left: my left pavement meets the next street's right one
      const sa = m.end ? 1 : -1, sb = o.end ? -1 : 1;
      if (!(sa > 0 ? m.seg.walkR : m.seg.walkL) || !(sb > 0 ? o.seg.walkR : o.seg.walkL)) return;
      const at = (q: typeof m, side: number, off: number) => { const p = besideLine(city, q.seg, q.end ? q.seg.len : 0, side * (q.seg.road.half + off), p0); return [p.x, p.z]; };
      const a0 = at(m, sa, 0), a1 = at(m, sa, SIDEWALK), b0 = at(o, sb, 0), b1 = at(o, sb, SIDEWALK);
      if (Math.hypot(a0[0] - b0[0], a0[1] - b0[1]) > 45) return;
      fill(kitAt(n.x, n.z).flat, [...a0, ...a1, ...b1, ...b0], 0.02, C.pavement);
    });
  }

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
    kitAt(x, z).flat.quad(x - rx, y0, z - rz, x + rx, y0, z + rz, x + rx, y1, z + rz, x - rx, y1, z - rz, color);
  };
  for (const b of city.buildings) {
    if (b.hidden) continue;
    const k = kitAt(b.x, b.z);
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
  }

  // ---- signs over the doors that matter ----
  const board = (x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, st: SignStyle, both = false) => kitAt(x, z).sign(x, y, z, nx, nz, w, h, paint.sign(st), both);
  let shopNo = 0;
  for (const p of city.pois) {
    if (p.station || p.plot || p.type === 'home') continue; // people move: no board says whose house it is
    const st = SIGNS[p.type] ?? shopSign(p.name[0], shopNo++);
    board(p.doorX + p.front.ix * 0.25, 3.3, p.doorZ + p.front.iz * 0.25, -p.front.ix, -p.front.iz, p.type === 'hub' ? 9 : 5.4, p.type === 'hub' ? 1.6 : 0.95, st);
  }

  // ---- filling stations, drawn with u along the traffic and v away from the road ----
  const drawStation = (st: Station) => {
    const k = kitAt(st.x, st.z).child();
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
    kitAt(st.x, st.z).merge(k, st.x, 0, st.z, Math.atan2(-st.vx, -st.vz));
  };
  city.stations.forEach(drawStation);

  // ---- speed cameras: a pole at the kerb with a box and a sign ----
  for (const c of city.cameras) {
    const k = kitAt(c.px, c.pz);
    k.box(c.px - 0.09, 0, c.pz - 0.09, c.px + 0.09, 5.2, c.pz + 0.09, C.pole);
    k.box(c.px - 0.35, 5.2, c.pz - 0.35, c.px + 0.35, 5.8, c.pz + 0.35, 0xf5a300, { top: 0x222222 });
    board(c.px, 4.3, c.pz, -c.tx, -c.tz, 2.4, 0.8, { text: 'RADAR 60', bg: '#ffffff', fg: '#17130f', accent: '#d42027' }, true);
  }

  // ---- sights, metro entrances, bus stops ----
  const trees: { x: number; z: number; s: number; type: number }[] = [];
  for (const m of city.models) {
    placeModel(kitAt(m.x, m.z), m.def, m.x, m.z, m.rot, 0);
    for (const [tx, tz, type, size] of m.def.trees ?? []) { const [x, z] = placePoint(tx, tz, m.x, m.z, m.rot); trees.push({ x, z, s: size, type }); }
  }

  // ---- traffic lights: a mast at the right-hand kerb of every approach ----
  const lamps: { node: Node; seg: Segment; base: number }[] = [];
  const bulbs: { x: number; y: number; z: number; ry: number }[] = [];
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
      const k = kitAt(p0.x, p0.z);
      k.beam(p0.x, 0, p0.z, p0.x, 6.3, p0.z, 0.13, 0.1, C.pole, 6);
      k.beam(p0.x, 6.15, p0.z, p1.x, 6.15, p1.z, 0.09, 0.07, C.pole, 4);
      const h = p0.heading + (dir > 0 ? 0 : Math.PI);
      const fx = Math.sin(h), fz = Math.cos(h);
      for (const [x, z, y] of [[p1.x, p1.z, 5.2], [p0.x, p0.z, 3.4]]) {
        k.beam(x, y - 0.95, z, x, y + 0.95, z, 0.4, 0.4, 0x1d1f22, 4);
        lamps.push({ node: n, seg: m.seg, base: bulbs.length });
        for (let q = 0; q < 3; q++) bulbs.push({ x: x - fx * 0.42, y: y + 0.6 - q * 0.6, z: z - fz * 0.42, ry: h + Math.PI });
      }
    }
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const bulbGeo = new THREE.CircleGeometry(0.24, 8), bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbs.length);
  bulbMesh.frustumCulled = false;
  bulbs.forEach((b, i) => { bulbMesh.setMatrixAt(i, m4.compose(v3.set(b.x, b.y, b.z), q4.setFromAxisAngle(UP, b.ry), s3.set(1, 1, 1))); bulbMesh.setColorAt(i, new THREE.Color(0x222222)); });
  group.add(bulbMesh);
  disposables.push(bulbGeo, bulbMat);
  const ON = [new THREE.Color(0xff3b30), new THREE.Color(0xffc21a), new THREE.Color(0x2bdc5a)];
  const OFF = [new THREE.Color(0x3a1513), new THREE.Color(0x3a2f10), new THREE.Color(0x123a1f)];
  const last: string[] = [];
  const updateSignals = (time: number) => {
    let dirty = false;
    lamps.forEach((l, i) => {
      const st = city.signal(l.node, l.seg, time);
      if (last[i] === st) return;
      last[i] = st;
      const on = st === 'r' ? 0 : st === 'y' ? 1 : 2;
      for (let k = 0; k < 3; k++) bulbMesh.setColorAt(l.base + k, k === on ? ON[k] : OFF[k]);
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
  // billboards along the large streets, turned a little towards those who drive up to them
  const boards: (BoardSpot & { seg: Segment; s: number; side: number })[] = [];
  const free = (seg: Segment, s: number, side: number, k: number): boolean => {
    for (let off = 0; off <= 3.2 * k; off += 1.6) { besideLine(city, seg, s, side * (seg.road.half + SIDEWALK + 1.3 + off), p0); if (!clear(p0.x, p0.z, 0.9) || onModel(p0.x, p0.z)) return false; }
    besideLine(city, seg, s, side * (seg.road.half + SIDEWALK + 1.3), p0);
    return !boards.some((b) => Math.hypot(b.x - p0.x, b.z - p0.z) < (b.side === side && b.seg === seg ? 170 : 84)) && !city.pois.some((p) => Math.hypot(p.front.cx - p0.x, p.front.cz - p0.z) < 17 || Math.hypot(p.x - p0.x, p.z - p0.z) < p.r + 6);
  };
  for (const seg of city.segs) for (const side of [1, -1]) {
    if (seg.road.cls > 1 || !seg.open || seg.len < 74 || !(side > 0 ? seg.walkR && seg.f : seg.walkL && seg.r)) continue;
    for (let s = 34 + rnd() * 16; s < seg.len - 30; s += 11) {
      const size = seg.road.cls === 0 && seg.road.lanes > 2 ? 1.22 : 1;
      if (boards.length >= (low ? 90 : 220) || !free(seg, s, side, size)) continue;
      const drive = p0.heading + (side > 0 ? 0 : Math.PI);
      boards.push({ x: p0.x, z: p0.z, ry: drive + Math.PI - 0.16, size, led: seg.road.cls === 0 && boards.length % 4 === 3, seg, s, side });
      s += 160;
    }
  }
  const hides = (seg: Segment, s: number, side: number): boolean => boards.some((b) => b.seg === seg && b.side === side && (s - b.s) * side > -30 && (s - b.s) * side < 9);
  const step = low ? 24 : quality === 'medium' ? 16 : 12;
  const poles: { x: number; z: number; ry: number }[] = [];
  for (const seg of city.segs) for (const side of [1, -1]) {
    if (!(side > 0 ? seg.walkR : seg.walkL)) continue;
    // one street, one kind of tree
    const type = [0, 3, 0, 4, 1][seg.id % 5];
    for (let s = 9; s < seg.len - 8; s += step) {
      besideLine(city, seg, s + rnd() * 2, side * (seg.road.half + SIDEWALK + 1.3), p0);
      if (!hides(seg, s, side) && clear(p0.x, p0.z, 1.6) && !onModel(p0.x, p0.z)) trees.push({ x: p0.x, z: p0.z, s: 0.85 + rnd() * 0.5, type });
    }
    if (seg.road.cls <= 1) for (let s = side > 0 ? 14 : 30; s < seg.len - 10; s += low ? 50 : 34) {
      besideLine(city, seg, s, side * (seg.road.half + 0.6), p0);
      if (city.plots.some((q) => { const dx = p0.x - q.x, dz = p0.z - q.z; return Math.abs(dx * q.ux + dz * q.uz) < q.w / 2 + 2 && Math.abs(dx * q.vx + dz * q.vz) < 12; })) continue;
      poles.push({ x: p0.x, z: p0.z, ry: p0.heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2) });
    }
  }
  for (const a of city.areas) {
    if (a.kind !== 'g') continue;
    const { x0, x1, z0, z1 } = a.poly;
    const count = Math.min(260, ((x1 - x0) * (z1 - z0)) / (low ? 380 : quality === 'medium' ? 210 : 150));
    for (let i = 0; i < count; i++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (x < B.x0 - 60 || x > B.x1 + 60 || z < B.z0 - 60 || z > B.z1 + 60) continue;
      if (insideSolid(a.poly, x, z) && !onModel(x, z) && clear(x, z, 2) && !boards.some((b) => Math.hypot(b.x - x, b.z - z) < 6)) trees.push({ x, z, s: 0.8 + rnd() * 0.7, type: [0, 0, 3, 4, 2, 2][Math.floor(rnd() * 6)] });
    }
    // bushes in between
    if (hasTrees() && !low) for (let i = 0; i < count * 0.55; i++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (x > B.x0 && x < B.x1 && z > B.z0 && z < B.z1 && insideSolid(a.poly, x, z) && !onModel(x, z) && clear(x, z, 1)) trees.push({ x, z, s: 0.7 + rnd() * 0.6, type: BUSH });
    }
  }
  // what a car can run into: found by squares of 8 m
  const grid = new Map<number, Solid[]>(), square = (x: number, z: number) => (Math.floor(x / 8) + 4096) * 8192 + Math.floor(z / 8) + 4096;
  const post = (x: number, z: number, r: number) => {
    const s: Solid = { x0: x - r, x1: x + r, z0: z - r, z1: z + r };
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) { const q = square(x + i * 8, z + k * 8), l = grid.get(q); if (l) l.push(s); else grid.set(q, [s]); }
  };
  for (const t of trees) if (t.type !== BUSH) post(t.x, t.z, 0.13 + t.s * 0.06);
  for (const q of poles) post(q.x, q.z, 0.09);
  for (const b of boards) for (const k of b.led ? [-1.9, 1.9] : [0]) post(b.x + Math.cos(b.ry) * k * (b.size ?? 1), b.z - Math.sin(b.ry) * k * (b.size ?? 1), b.led ? 0.4 : 0.55);
  if (!low) for (const t of trees) kitAt(t.x, t.z).shade.blob(t.x, t.z, CROWN[t.type][0] * t.s, CROWN[t.type][1] * t.s);

  const patches: { mesh: THREE.Object3D; x: number; z: number }[] = [];
  const scatter = <T extends { x: number; z: number }>(items: T[], geos: [THREE.BufferGeometry, THREE.Material][], place: (t: T) => THREE.Matrix4, tint?: (t: T) => number): THREE.InstancedMesh[] => {
    const by = new Map<string, T[]>();
    for (const t of items) { const k = patch(t.x, t.z); const l = by.get(k); if (l) l.push(t); else by.set(k, [t]); }
    const out: THREE.InstancedMesh[] = [];
    const col = new THREE.Color();
    for (const [key, l] of by) for (const [i, [g, m]] of geos.entries()) {
      const mesh = new THREE.InstancedMesh(g, m, l.length);
      l.forEach((t, n) => { mesh.setMatrixAt(n, place(t)); if (tint && i === 0) mesh.setColorAt(n, col.setHex(tint(t))); });
      mesh.computeBoundingSphere();
      mesh.castShadow = !(m as THREE.Material).transparent;
      group.add(mesh);
      out.push(mesh);
      const [px, pz] = key.split(',').map(Number);
      patches.push({ mesh, x: (px + 0.5) * PATCH, z: (pz + 0.5) * PATCH });
    }
    return out;
  };
  const upTree = (t: { x: number; z: number; s: number }) => m4.compose(v3.set(t.x, 0, t.z), q4.setFromAxisAngle(UP, t.x * 12.9898 + t.z), s3.set(t.s, t.s * (0.92 + Math.abs(Math.sin(t.x * 7.7 + t.z)) * 0.2), t.s));
  const pickOf = (list: number[]) => (t: { x: number; z: number }) => list[Math.floor(Math.abs(Math.sin(t.x * 3.1 + t.z * 1.7)) * list.length) % list.length];
  if (hasTrees()) {
    const mat = treeMaterial(quality === 'high');
    disposables.push(mat);
    const LEAF = [0xffffff, 0xf0f2e0, 0xe2ead0, 0xfff6dc, 0xd8e2c8];
    for (let type = 0; type < TREE_KINDS; type++) {
      const g = treeGeometry(type, low);
      disposables.push(g);
      scatter(trees.filter((t) => t.type === type), [[g, mat]], upTree, pickOf(LEAF));
    }
  } else {
    const trunkGeo = new THREE.CylinderGeometry(0.17, 0.25, 3.2, 5).translate(0, 1.6, 0);
    const crowns = [0, 1, 2].map(crownGeometry);
    const leaves = leafTexture(low);
    const treeMat = leafMaterial(leaves), trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5138, roughness: 0.95 });
    const GREENS = [[0x9fc46a, 0xaccd78, 0x8fb85e, 0xb9cf7c], [0x93bb62, 0x9fc46e], [0x7fa777, 0x74a070]];
    for (let type = 0; type < 3; type++) scatter(trees.filter((t) => (t.type > 2 ? 0 : t.type) === type), [[crowns[type], treeMat], [trunkGeo, trunkMat]], upTree, pickOf(GREENS[type]));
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
  const upright = (p: { x: number; z: number; ry: number }) => m4.compose(v3.set(p.x, 0, p.z), q4.setFromAxisAngle(UP, p.ry), s3.set(1, 1, 1));
  scatter(poles, [[poleGeo, poleMat], [headGeo, headMat]], upright);
  const pools = new THREE.Group();
  for (const m of scatter(poles, [[poolGeo, poolMat]], upright)) { m.renderOrder = 2; pools.add(m); }
  pools.visible = false;
  group.add(pools);
  // the glow around every lamp head
  const glowMat = glowMaterial(), glows = new THREE.Group();
  const byPatch = new Map<string, typeof poles>();
  for (const q of poles) { const k = patch(q.x, q.z), l = byPatch.get(k); if (l) l.push(q); else byPatch.set(k, [q]); }
  for (const [key, l] of byPatch) {
    const pts = glowPoints(l.map((q) => ({ x: q.x + Math.sin(q.ry) * 1.2, y: 7.45, z: q.z + Math.cos(q.ry) * 1.2, size: 3.4, color: 0xffcf8a })), glowMat);
    const [px, pz] = key.split(',').map(Number);
    glows.add(pts);
    disposables.push(pts.geometry);
    patches.push({ mesh: pts, x: (px + 0.5) * PATCH, z: (pz + 0.5) * PATCH });
  }
  glows.visible = false;
  group.add(glows);
  disposables.push(glowMat);
  disposables.push(poleGeo, headGeo, poleMat, headMat, poolGeo, poolMat, poolMat.map!);

  const ads = new Billboards(boards, quality, low ? 420 : 620);
  group.add(ads.group);

  // ---- the merged patches ----
  const merged = kitMeshes([...kits.values()], { shadows: !low, far: SHADOW_R[quality] });
  group.add(merged.group);
  for (const o of merged.group.children as THREE.Mesh[]) {
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const c = o.geometry.boundingSphere!.center;
    patches.push({ mesh: o, x: c.x, z: c.z });
  }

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
  updateSignals(0);
  return {
    group,
    boards,
    lamps: poles.map((q) => ({ x: q.x + Math.sin(q.ry) * 1.2, y: 7.45, z: q.z + Math.cos(q.ry) * 1.2 })),
    posts(x: number, z: number, out: Solid[]): Solid[] { const l = grid.get(square(x, z)); if (l) for (const s of l) out.push(s); return out; },
    updateSignals,
    late: 0,
    setNight(k: number): void {
      night = k;
      merged.setNight(k * (1 - 0.5 * this.late));
      ads.setNight(k);
      headMat.color.copy(dayHead).lerp(nightHead, k);
      pools.visible = glows.visible = k > 0.05;
      poolMat.opacity = k * 0.9 * (1 - this.late);
      mtMat.color.setScalar(1 - k * 0.72);
    },
    update(x: number, z: number, time: number): void {
      ads.update(time, x, z);
      mt.position.x = x; mt.position.z = z;
      for (const p of patches) p.mesh.visible = Math.hypot(p.x - x, p.z - z) < SEE + PATCH * 0.71 && ((p.mesh as THREE.Mesh).renderOrder !== 3 || night > 0.03);
    },
    dispose(): void {
      merged.dispose();
      ads.dispose();
      for (const d of disposables) d.dispose();
      group.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
    },
  };
}
