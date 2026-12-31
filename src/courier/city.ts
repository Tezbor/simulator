// The city as data: streets and houses from OpenStreetMap (see tools/map/build.py and place.ts). No rendering here.
// Axes: x grows east, z grows south, y is up. Traffic keeps to the right.
// Map data © OpenStreetMap contributors, ODbL.
import { HERE, MAPFILE } from './place';
import { mulberry32, pick } from '../shared/dom';
import { inPoly, insideSolid, polyOf, type Poly, type Solid } from '../engine/solid';
import { CLASS_GREEN, SIDEWALK, SIGNAL } from './config';
import { busStop, metroEntrance, placePoint, type Heights, type ModelDef } from './landmarks';
import { HALLS, PLOT, saroy } from './saroy';
import { VILLAS, villaModel } from './villa';
import type { HomeId } from '../life/data';
import { HALL, RUN, WAY, pieces, type Piece, GATE, YARD, gantry } from './airfield';

interface MapFile {
  credit: string;
  lane: number;
  bounds: [number, number, number, number];
  names: string[];
  nodes: [number, number, 0 | 1, 0 | 1, number[]][];
  edges: [number, number, number, number, number, number, 0 | 1, 0 | 1, number[]][];
  buildings: [number, string, string, number[]][];
  areas: ['g' | 'w' | 'p' | 's', number[]][];
  rivers: number[][];
  metro: number[];
  stops: number[];
  chargers: number[];
}
/** An outline: the first point, then the steps from point to point, in tenths of a metre. */
const metres = (a: number[]): number[] => { const o = new Array<number>(a.length); let x = 0, z = 0; for (let i = 0; i < a.length; i += 2) { o[i] = (x += a[i]) / 10; o[i + 1] = (z += a[i + 1]) / 10; } return o; };

export const CREDIT = '© OpenStreetMap contributors';
export const LANE_W = 3.4;

export interface AABB { x0: number; x1: number; z0: number; z1: number }

export interface Road {
  name: string;
  /** lanes each way (or in the one direction) */
  lanes: number;
  half: number;
  /** 0 avenue, 1 street, 2 side street or slip road, 3 lane between houses */
  cls: number;
}

export interface Node {
  id: number;
  x: number;
  z: number;
  signal: boolean;
  /** the game may send the player here and expect them back */
  core: boolean;
  /** outline of the crossing */
  hull: number[];
  r: number;
  offset: number;
  g0: number;
  g1: number;
  cycle: number;
  /** streets that meet here: `end` 1 when the street's b end is here */
  arms: { seg: Segment; end: 0 | 1; phase: 0 | 1 }[];
}

/** A stretch of street between two crossings, along a line of points from a to b. */
export interface Segment {
  id: number;
  road: Road;
  a: Node;
  b: Node;
  pts: number[];
  cum: number[];
  s0: number;
  s1: number;
  len: number;
  /** lanes a→b and b→a (0 on a one-way street) */
  f: number;
  r: number;
  /** is there a pavement on the right and the left of a→b? */
  walkR: boolean;
  walkL: boolean;
  /** inside the drawn city, and one can drive here and away again */
  open: boolean;
}

export type BuildingKind = 'apart' | 'modern' | 'mahalla' | 'shops' | 'industrial';
export type PoiType = 'hub' | 'depo' | 'shop' | 'methane' | 'petrol' | 'charger' | 'usta' | 'choyxona' | 'home' | 'wc' | 'wash' | 'hall' | 'airport' | 'market' | 'cafe' | 'freight';

export interface Frontage {
  seg: Segment;
  /** where along the street, and which way the traffic on that side goes */
  s: number;
  dir: 1 | -1;
  /** where a car stops at the kerb */
  cx: number;
  cz: number;
  dx: number;
  dz: number;
  /** from outside the door into the building */
  ix: number;
  iz: number;
}

export interface Building extends Poly {
  id: number;
  h: number;
  floors: number;
  kind: BuildingKind;
  area: number;
  x: number;
  z: number;
  name: string;
  front: Frontage | null;
  doorX: number;
  doorZ: number;
  tint: number;
  houseNo: number;
  poi?: Poi;
  lit: number;
  /** a landmark model stands here instead */
  hidden: boolean;
}
/** A building a car can stop at and a courier can walk up to. */
export type Address = Building & { front: Frontage };

export interface Poi {
  id: number;
  type: PoiType;
  name: [string, string, string];
  x: number;
  z: number;
  r: number;
  front: Frontage;
  doorX: number;
  doorZ: number;
  building?: Building;
  station?: Station;
  /** the ground of a wedding hall */
  plot?: Plot;
  district: string;
}

/** A forecourt beside the street. Its own axes: u along the traffic, v away from the road. */
export interface Plot {
  front: Frontage;
  x: number;
  z: number;
  ux: number; uz: number;
  vx: number; vz: number;
  w: number;
  d: number;
}
export interface Station extends Plot {
  type: 'methane' | 'petrol' | 'charger';
  pumpX: number;
  pumpZ: number;
  queue: { x: number; z: number }[];
  heading: number;
}

export interface Land { kind: 'land' | 'walk' | 'station' }
export interface Area { kind: 'g' | 'w' | 'p' | 's'; poly: Poly }
export interface Landmark { id: string; name: [string, string, string]; x: number; z: number }
/** A ready-made model standing somewhere: a sight, a metro entrance, a bus stop. */
export interface Placed { def: ModelDef; x: number; z: number; rot: number; /** how high it is (citymesh.ts), for those who fly */ prof?: Heights }
/** The ground a sight stands on, and the sight itself. */
export type Walled = Solid & { of?: Placed };
/** The airport: the middle of the road before it, the end of the street that leads there, and the ground one may walk or drive on. */
export interface Airport { x: number; z: number; ex: number; ez: number; seg: Segment; ground: AABB[] }

export interface Located {
  node?: Node;
  seg?: Segment;
  block?: Land;
  /** on a street: metres to the right of the a→b centre line, and how far along */
  lateral?: number;
  s?: number;
}
export interface Pose { x: number; z: number; tx: number; tz: number }
export type TurnKind = 'straight' | 'left' | 'right' | 'uturn';
export interface Exit { seg: Segment; dir: 1 | -1; kind: TurnKind; angle: number }

const CELL = 40;
const cellKey = (cx: number, cz: number) => (cx + 500) * 2000 + cz + 500;
const LAND: Land = { kind: 'land' };
const WALK: Land = { kind: 'walk' };
const FORECOURT: Land = { kind: 'station' };

/** Difference of two headings in −π…π: positive is a turn to the left. */
export function turnAngle(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class City {
  readonly place = HERE;
  private map = JSON.parse(MAPFILE) as MapFile;
  nodes: Node[] = [];
  segs: Segment[] = [];
  buildings: Building[] = [];
  areas: Area[] = [];
  rivers = this.map.rivers.map(metres);
  metro = metres(this.map.metro);
  stops = metres(this.map.stops);
  pois: Poi[] = [];
  stations: Station[] = [];
  /** everything with a forecourt: the filling stations and the wedding halls */
  plots: Plot[] = [];
  /** the speed cameras, looking against the traffic of `seg` */
  cameras: { x: number; z: number; tx: number; tz: number; px: number; pz: number }[] = [];
  landmarks: Landmark[] = [];
  models: Placed[] = [];
  airport!: Airport;
  private field: Piece[] = [];
  bounds: AABB = { x0: this.map.bounds[0], x1: this.map.bounds[1], z0: this.map.bounds[2], z1: this.map.bounds[3] };
  hub!: Poi;
  home!: Poi;
  rnd = mulberry32(20261224);
  private segGrid = new Map<number, Segment[]>();
  private nodeGrid = new Map<number, Node[]>();
  private solidGrid = new Map<number, Solid[]>();
  private homes: Address[] = [];
  private pose0: Pose = { x: 0, z: 0, tx: 0, tz: 1 };

  constructor() {
    this.makeGraph();
    this.findOpen();
    this.findAirport();
    this.makeBuildings();
    for (const [kind, p] of this.map.areas) this.areas.push({ kind, poly: polyOf(metres(p)) });
    this.makeStations();
    this.makePois();
    this.makeHalls();
    this.makeHomes();
    this.makeSights();
    this.makeCameras();
    this.makeProps();
    this.makeAirport();
    this.makeShops();
  }

  private put<T>(grid: Map<number, T[]>, b: AABB, pad: number, v: T): void {
    for (let cx = Math.floor((b.x0 - pad) / CELL); cx <= Math.floor((b.x1 + pad) / CELL); cx++)
      for (let cz = Math.floor((b.z0 - pad) / CELL); cz <= Math.floor((b.z1 + pad) / CELL); cz++) {
        const k = cellKey(cx, cz);
        const l = grid.get(k);
        if (l) l.push(v); else grid.set(k, [v]);
      }
  }
  private cell<T>(grid: Map<number, T[]>, x: number, z: number): T[] {
    return grid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))) ?? (EMPTY as T[]);
  }

  // ---- streets -----------------------------------------------------------------------------------

  private makeGraph(): void {
    for (const [x, z, sig, core, h] of this.map.nodes) {
      const hull = metres(h);
      let r = 4;
      for (let i = 0; i < hull.length; i += 2) r = Math.max(r, Math.hypot(hull[i] - x, hull[i + 1] - z));
      const n: Node = { id: this.nodes.length, x, z, signal: !!sig, core: !!core, hull, r, offset: 0, g0: 0, g1: 0, cycle: 0, arms: [] };
      this.nodes.push(n);
      if (hull.length >= 6) this.put(this.nodeGrid, polyOf(hull), 0, n);
    }
    for (const [a, b, f, r, cls, name, walkR, walkL, p] of this.map.edges) {
      const pts = metres(p);
      const cum = [0];
      for (let i = 2; i < pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
      const len = cum[cum.length - 1];
      const road: Road = { name: this.map.names[name], lanes: f, half: ((f + r) * LANE_W) / 2 + 0.35, cls };
      const s: Segment = { id: this.segs.length, road, a: this.nodes[a], b: this.nodes[b], pts, cum, s0: 0, s1: len, len, f, r, walkR: !!walkR, walkL: !!walkL, open: false };
      this.segs.push(s);
      s.a.arms.push({ seg: s, end: 0, phase: 0 });
      s.b.arms.push({ seg: s, end: 1, phase: 0 });
      this.put(this.segGrid, polyOf(pts), 60, s);
    }
    // a pavement that would lie on a neighbouring street is no pavement
    const pose: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
    for (const s of this.segs) for (const side of [1, -1]) {
      if (!(side > 0 ? s.walkR : s.walkL)) continue;
      let hit = 0, n = 0;
      for (let k = Math.min(3, s.len / 2); k < s.len; k += 7) {
        this.pose(s, k, pose);
        const off = side * (s.road.half + SIDEWALK * 0.6);
        const l = this.locate(pose.x - pose.tz * off, pose.z + pose.tx * off);
        n++;
        if (l.node || (l.seg && l.seg !== s)) hit++;
      }
      if (hit > n * 0.12) { if (side > 0) s.walkR = false; else s.walkL = false; }
    }
    // streets the map leaves unnamed borrow the name of the longest named street they meet
    for (const s of this.segs) {
      if (s.road.name) continue;
      const near = [...s.a.arms, ...s.b.arms].map((m) => m.seg).filter((q) => q.road.name).sort((p, q) => q.len - p.len)[0];
      s.road.name = near ? near.road.name : this.place.street;
    }
    for (const n of this.nodes) {
      // two sets of lights: the widest street and whatever runs along it, then everything across
      const main = [...n.arms].sort((p, q) => p.seg.road.cls - q.seg.road.cls || q.seg.road.half - p.seg.road.half)[0];
      if (!main) continue;
      const h0 = this.headingAt(main.seg, main.end);
      let c0 = 3, c1 = 3;
      for (const m of n.arms) {
        m.phase = Math.abs(Math.sin(this.headingAt(m.seg, m.end) - h0)) < 0.7 ? 0 : 1;
        if (m.phase === 0) c0 = Math.min(c0, m.seg.road.cls); else c1 = Math.min(c1, m.seg.road.cls);
      }
      n.g0 = CLASS_GREEN[c0]; n.g1 = CLASS_GREEN[c1];
      n.cycle = n.g0 + n.g1 + 2 * (SIGNAL.yellow + SIGNAL.allRed);
      n.offset = ((n.id * 7) % 9) * 2.3;
    }
  }

  /** Streets that can be reached from the middle of town, and left again, without crossing the map's edge. */
  private findOpen(): void {
    const b = this.bounds, S = this.segs.length * 2;
    const inside = this.segs.map((s) => {
      for (let i = 0; i < s.pts.length; i += 2) if (s.pts[i] < b.x0 + 10 || s.pts[i] > b.x1 - 10 || s.pts[i + 1] < b.z0 + 10 || s.pts[i + 1] > b.z1 - 10) return false;
      return true;
    });
    const next: number[][] = [], prev: number[][] = Array.from({ length: S }, () => []);
    for (let k = 0; k < S; k++) {
      const seg = this.segs[k >> 1], dir = k & 1 ? -1 : 1;
      next[k] = inside[seg.id] && this.lanes(seg, dir) ? this.exits(seg, dir).filter((e) => inside[e.seg.id]).map((e) => e.seg.id * 2 + (e.dir > 0 ? 0 : 1)) : [];
      for (const q of next[k]) prev[q].push(k);
    }
    const flood = (g: number[][], from: number) => {
      const seen = new Uint8Array(S), todo = [from];
      seen[from] = 1;
      while (todo.length) for (const q of g[todo.pop()!]) if (!seen[q]) { seen[q] = 1; todo.push(q); }
      return seen;
    };
    // the largest set of streets that all lead to one another
    let best: Uint8Array | null = null, most = 0;
    for (const s of [...this.segs].filter((q) => inside[q.id]).sort((p, q) => q.len - p.len).slice(0, 6)) {
      const f = flood(next, s.id * 2), r = flood(prev, s.id * 2);
      let n = 0;
      for (let k = 0; k < S; k++) { f[k] &= r[k]; n += f[k]; }
      if (n > most) { most = n; best = f; }
    }
    for (const s of this.segs) s.open = !!best && !!(best[s.id * 2] || best[s.id * 2 + 1]);
  }

  /** Position and direction of travel (a→b) at `s` metres along a street. */
  pose(seg: Segment, s: number, out: Pose): Pose {
    const { pts, cum } = seg;
    let i = 1;
    while (i < cum.length - 1 && s > cum[i]) i++;
    const l = cum[i] - cum[i - 1] || 1;
    const k = (s - cum[i - 1]) / l;
    const ax = pts[i * 2 - 2], az = pts[i * 2 - 1], bx = pts[i * 2], bz = pts[i * 2 + 1];
    out.x = ax + (bx - ax) * k; out.z = az + (bz - az) * k;
    out.tx = (bx - ax) / l; out.tz = (bz - az) / l;
    return out;
  }

  /** Heading of a→b at one end of the street. */
  headingAt(seg: Segment, end: 0 | 1): number {
    const p = this.pose(seg, end ? seg.len : 0, this.pose0);
    return Math.atan2(p.tx, p.tz);
  }

  /** Metres to the right of a→b for the middle of a lane. Lane 0 is the one nearest the middle of the road. */
  laneOffset(seg: Segment, dir: number, lane: number): number {
    if (seg.r === 0) return (lane - (seg.f - 1) / 2) * LANE_W;
    return dir * (LANE_W / 2 + lane * LANE_W);
  }
  lanes(seg: Segment, dir: number): number { return dir > 0 ? seg.f : seg.r; }

  /** Every way out of the crossing at the end of `seg`, for a car that arrives going `dir`. */
  exits(seg: Segment, dir: number): Exit[] {
    const n = dir > 0 ? seg.b : seg.a;
    const h0 = this.headingAt(seg, dir > 0 ? 1 : 0) + (dir > 0 ? 0 : Math.PI);
    const out: Exit[] = [];
    for (const m of n.arms) {
      const d: 1 | -1 = m.end === 0 ? 1 : -1;
      if (this.lanes(m.seg, d) === 0) continue;
      const angle = turnAngle(h0, this.headingAt(m.seg, m.end) + (d > 0 ? 0 : Math.PI));
      const kind: TurnKind = m.seg === seg || Math.abs(angle) > 2.55 ? 'uturn' : Math.abs(angle) < 0.62 ? 'straight' : angle > 0 ? 'left' : 'right';
      out.push({ seg: m.seg, dir: d, kind, angle });
    }
    return out;
  }

  private phase(n: Node, seg: Segment): 0 | 1 {
    for (const m of n.arms) if (m.seg === seg) return m.phase;
    return 0;
  }

  /** seconds the lights are ahead of the game's own clock: whoever shares the city sees the same colour */
  beat = 0;
  /** The light for traffic that arrives at the crossing along `seg`. */
  signal(n: Node, seg: Segment, time: number): 'g' | 'y' | 'r' {
    if (!n.signal) return 'g';
    const t = (time + this.beat + n.offset) % n.cycle;
    const h0 = n.g0 + SIGNAL.yellow + SIGNAL.allRed;
    if (this.phase(n, seg) === 0) return t < n.g0 ? 'g' : t < n.g0 + SIGNAL.yellow ? 'y' : 'r';
    return t < h0 ? 'r' : t < h0 + n.g1 ? 'g' : t < h0 + n.g1 + SIGNAL.yellow ? 'y' : 'r';
  }

  secondsToGreen(n: Node, seg: Segment, time: number): number {
    if (!n.signal) return 0;
    const t = (time + this.beat + n.offset) % n.cycle;
    const h0 = n.g0 + SIGNAL.yellow + SIGNAL.allRed;
    if (this.phase(n, seg) === 0) return t < n.g0 ? 0 : n.cycle - t;
    return t >= h0 && t < h0 + n.g1 ? 0 : t < h0 ? h0 - t : n.cycle - t + h0;
  }

  /** Places at the same kerb where a car can stand just as well, up to `n` each way; the one in front of the door first. */
  kerbside(p: Poi, n: number, step = 6.8): { x: number; z: number; heading: number }[] {
    const f = p.front, out: { x: number; z: number; heading: number }[] = [], q = this.pose(f.seg, f.s, { x: 0, z: 0, tx: 0, tz: 1 }), off = (f.cz - q.z) * q.tx - (f.cx - q.x) * q.tz;
    for (let i = 0; i <= n; i++) for (const k of i ? [i, -i] : [0]) {
      const s = f.s + k * step;
      if (s < 12 || s > f.seg.len - 12) continue;
      this.pose(f.seg, s, q);
      const x = q.x - q.tz * off, z = q.z + q.tx * off, l = this.locate(x, z);
      if (l.node || l.seg !== f.seg) continue;
      out.push({ x, z, heading: Math.atan2(q.tx * f.dir, q.tz * f.dir) });
    }
    return out;
  }

  // ---- where am I? ---------------------------------------------------------------------------------

  private project(seg: Segment, x: number, z: number): { s: number; lat: number; d: number } {
    const { pts, cum } = seg;
    let bd = Infinity, s = 0, lat = 0;
    for (let i = 2; i < pts.length; i += 2) {
      const vx = pts[i] - pts[i - 2], vz = pts[i + 1] - pts[i - 1];
      const l = Math.hypot(vx, vz) || 1;
      const rx = x - pts[i - 2], rz = z - pts[i - 1];
      const k = Math.max(0, Math.min(l, (rx * vx + rz * vz) / l));
      const dx = rx - (vx / l) * k, dz = rz - (vz / l) * k;
      const d = Math.hypot(dx, dz);
      if (d < bd) { bd = d; s = cum[i / 2 - 1] + k; lat = d * Math.sign(-rx * vz + rz * vx || 1); }
    }
    return { s, lat, d: bd };
  }

  locate(x: number, z: number): Located {
    for (const n of this.cell(this.nodeGrid, x, z)) if (inPoly(n.hull, x, z)) return { node: n };
    let best: Located | null = null, bd = 0;
    let walk = false;
    for (const seg of this.cell(this.segGrid, x, z)) {
      const p = this.project(seg, x, z);
      const over = p.d - seg.road.half;
      if (over < bd) { bd = over; best = { seg, lateral: p.lat, s: p.s }; }
      if (over > 0 && over < SIDEWALK && (p.lat > 0 ? seg.walkR : seg.walkL)) walk = true;
    }
    if (best) return best;
    for (const st of this.plots) if (this.onForecourt(st, x, z)) return { block: FORECOURT };
    return { block: walk ? WALK : LAND };
  }

  /** The kerb is a step up; roads and open ground are level. */
  heightAt(x: number, z: number, curb: number): number {
    return this.locate(x, z).block?.kind === 'walk' ? curb : 0;
  }

  onForecourt(st: Plot, x: number, z: number, pad = 0): boolean {
    const rx = x - st.x, rz = z - st.z;
    const u = rx * st.ux + rz * st.uz, v = rx * st.vx + rz * st.vz;
    return Math.abs(u) < st.w / 2 + pad && v > -SIDEWALK - pad && v < st.d + pad;
  }

  /** The nearest street, within reach of the search grid (about 60 m), or the nearest of all. */
  nearestSeg(x: number, z: number, core = true): { seg: Segment; s: number; lat: number; d: number } {
    const scan = (list: Segment[]) => {
      let best: { seg: Segment; s: number; lat: number; d: number } | null = null;
      for (const seg of list) {
        if (core && !seg.open) continue;
        const p = this.project(seg, x, z);
        if (!best || p.d < best.d) best = { seg, ...p };
      }
      return best;
    };
    return scan(this.cell(this.segGrid, x, z)) ?? scan(this.segs)!;
  }

  districtAt(x: number, z: number): string { return this.place.district(x, z); }
  streetAt(x: number, z: number): Road { return (this.locate(x, z).seg ?? this.nearestSeg(x, z, false).seg).road; }

  /** things that stand there for a while: the arch of a wedding */
  readonly loose: Solid[] = [];
  collidersNear(x: number, z: number, out: Solid[]): Solid[] {
    out.length = 0;
    for (const s of this.cell(this.solidGrid, x, z)) out.push(s);
    for (const s of this.loose) if (x > s.x0 - 12 && x < s.x1 + 12 && z > s.z0 - 12 && z < s.z1 + 12) out.push(s);
    return out;
  }
  addSolid(s: Solid): void { this.put(this.solidGrid, s, 6, s); }

  /** Is the straight line between two points free of buildings? */
  private clear(ax: number, az: number, bx: number, bz: number, skip: Solid | null): boolean {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5);
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      for (const s of this.cell(this.solidGrid, x, z)) if (s !== skip && insideSolid(s, x, z, 0.4)) return false;
    }
    return true;
  }

  // ---- buildings -------------------------------------------------------------------------------------

  private makeBuildings(): void {
    const rnd = this.rnd;
    for (const [levels, tag, name, p] of this.map.buildings) {
      const poly = polyOf(metres(p));
      const q = poly.pts;
      let area = 0, x = 0, z = 0;
      for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) { area += q[j] * q[i + 1] - q[i] * q[j + 1]; x += q[i]; z += q[i + 1]; }
      area = Math.abs(area) / 2; x /= q.length / 2; z /= q.length / 2;
      const kind: BuildingKind =
        /industrial|warehouse|garage|shed|hangar|service/.test(tag) ? 'industrial'
        : /apartments|residential|dormitory/.test(tag) ? 'apart'
        : tag === 'house' || (levels <= 2 && area < 320) ? 'mahalla'
        : /hotel|office|commercial/.test(tag) || levels >= 10 ? 'modern'
        : /retail|shop|kiosk|supermarket/.test(tag) || levels <= 2 ? 'shops'
        : levels >= 6 && rnd() < 0.5 ? 'modern' : 'apart';
      const floors = Math.max(1, Math.round(levels));
      const b: Building = {
        ...poly, id: this.buildings.length, floors, h: floors * (kind === 'modern' ? 3.5 : 3.1) + (floors === 1 ? 1.2 : 0.6), kind, area, x, z, name,
        front: null, doorX: 0, doorZ: 0, tint: rnd(), houseNo: 0, lit: rnd(), hidden: false,
      };
      this.buildings.push(b);
    }
    // the sights go first: mapped buildings on the same ground give way to the model
    for (const q of this.place.sights) {
      if (!q.model) continue;
      const def = this.place.models[q.model];
      this.placeSolid(def, q.x, q.z, q.rot);
      const foot = polyOf(this.turned([-def.w / 2, -def.d / 2, def.w / 2, def.d / 2], q.x, q.z, q.rot));
      for (const b of this.buildings) {
        if (insideSolid(foot, b.x, b.z)) b.hidden = true;
        for (let i = 0; i < b.pts.length && !b.hidden; i += 2) if (insideSolid(foot, b.pts[i], b.pts[i + 1])) b.hidden = true;
      }
    }
    // and nothing of the map stands on the road to the airport
    const over = (b: Building, g: AABB): boolean => {
      const p = b.pts, x0 = g.x0 - 2, x1 = g.x1 + 2, z0 = g.z0 - 2, z1 = g.z1 + 2;
      if (b.x1 < x0 || b.x0 > x1 || b.z1 < z0 || b.z0 > z1) return false;
      if (inPoly(p, x0, z0) || inPoly(p, x1, z0) || inPoly(p, x0, z1) || inPoly(p, x1, z1)) return true;
      // a wall that crosses the ground without a corner on it counts as well
      for (let i = 0, k = p.length - 2; i < p.length; k = i, i += 2) {
        let a = 0, c = 1;
        const dx = p[i] - p[k], dz = p[i + 1] - p[k + 1];
        for (const [d, lo, hi] of [[dx, x0 - p[k], x1 - p[k]], [dz, z0 - p[k + 1], z1 - p[k + 1]]]) {
          if (Math.abs(d) < 1e-6) { if (lo > 0 || hi < 0) c = -1; continue; }
          a = Math.max(a, Math.min(lo / d, hi / d)); c = Math.min(c, Math.max(lo / d, hi / d));
        }
        if (a <= c) return true;
      }
      return false;
    };
    for (const b of this.buildings) if (!b.hidden && b.z1 > this.bounds.z1 - 25 && this.airport.ground.some((g) => over(b, g))) b.hidden = true;
    for (const b of this.buildings) if (!b.hidden) this.addSolid(b);
    for (const b of this.buildings) if (!b.hidden) this.findFront(b);
    this.homes = this.buildings.filter((b): b is Address => !!b.front);
  }

  /** The wall that faces a street, the door in it, and the kerb where a courier would stop. */
  private findFront(b: Building): void {
    if (b.area < 70) return;
    const q = b.pts;
    let best = 46;
    const pose: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
    for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) {
      const l = Math.hypot(q[i] - q[j], q[i + 1] - q[j + 1]);
      if (l < 4) continue;
      const mx = (q[i] + q[j]) / 2, mz = (q[i + 1] + q[j + 1]) / 2;
      let ox = (q[i + 1] - q[j + 1]) / l, oz = -(q[i] - q[j]) / l;
      if (inPoly(q, mx + ox * 0.3, mz + oz * 0.3)) { ox = -ox; oz = -oz; }
      const doorX = mx + ox * 0.5, doorZ = mz + oz * 0.5;
      for (const seg of this.cell(this.segGrid, mx, mz)) {
        if (!seg.open || seg.len < 34) continue;
        const p = this.project(seg, mx, mz);
        const d = p.d - seg.road.half;
        if (d > best || !(p.lat > 0 ? seg.walkR : seg.walkL)) continue;
        const s = Math.max(14, Math.min(seg.len - 14, p.s));
        const side = Math.sign(p.lat);
        const dir: 1 | -1 = seg.r === 0 || side > 0 ? 1 : -1;
        this.pose(seg, s, pose);
        const off = side * (seg.road.half - 1.5);
        const cx = pose.x - pose.tz * off, cz = pose.z + pose.tx * off;
        // the door must look towards the street, with nothing in between
        if ((cx - mx) * ox + (cz - mz) * oz < 0) continue;
        if (!this.clear(cx, cz, doorX + ox * 0.6, doorZ + oz * 0.6, null)) continue;
        best = d;
        b.front = { seg, s, dir, cx, cz, dx: pose.tx * dir, dz: pose.tz * dir, ix: -ox, iz: -oz };
        b.doorX = doorX; b.doorZ = doorZ;
        b.houseNo = Math.max(1, Math.round(s / 11)) * 2 + (side > 0 ? 1 : 0);
      }
    }
  }

  // ---- filling stations --------------------------------------------------------------------------------

  private makeStations(): void {
    const pose: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
    // the ground stays as it is while the stations find their places, and they keep far apart from one another:
    // every place is looked at once for each size, not again for each station
    const seen = new Map<string, number>();
    const take = (type: Station['type'], w: number, d: number, near?: { x: number; z: number }): void => {
      let best: Station | null = null, score = Infinity;
      for (const seg of this.segs) {
        if (!seg.walkR || !seg.open || seg.len < w + 24 || seg.road.cls > 2) continue;
        for (let s = w / 2 + 12; s < seg.len - w / 2 - 12; s += 9) {
          this.pose(seg, s, pose);
          const off = seg.road.half + SIDEWALK;
          const vx = -pose.tz, vz = pose.tx;
          const x = pose.x + vx * off, z = pose.z + vz * off;
          const far = near ? Math.hypot(near.x - x, near.z - z) : 0;
          if (near && far > 220) continue;
          if (this.stations.some((q) => Math.hypot(q.x - x, q.z - z) < (q.type === type ? 430 : 150))) continue;
          const key = `${w}/${seg.id}/${s}`;
          let green = seen.get(key);
          // the ground is looked at only where the place could still win
          const luck = far + (near ? 0 : this.rnd() * 60) + (seg.road.cls === 0 ? 0 : 40);
          if (luck >= score || green === -1) continue;
          if (green === undefined) seen.set(key, (green = this.forecourt(x, z, pose, w, d)));
          if (green < 0) continue;
          const sc = luck + green * 14;
          if (sc >= score) continue;
          score = sc;
          const at = (u: number, v: number) => ({ x: x + pose.tx * u + vx * v, z: z + pose.tz * u + vz * v });
          const pu = type === 'charger' ? 0 : w / 2 - 9;
          const pv = type === 'charger' ? 3.4 : 6;
          const pump = at(pu, pv);
          const kerb = seg.road.half - 1.5;
          best = {
            type, x, z, ux: pose.tx, uz: pose.tz, vx, vz, w, d, pumpX: pump.x, pumpZ: pump.z,
            queue: Array.from({ length: 8 }, (_, k) => at(pu - k * 6, pv)), heading: Math.atan2(pose.tx, pose.tz),
            front: { seg, s, dir: 1, cx: pose.x + vx * kerb, cz: pose.z + vz * kerb, dx: pose.tx, dz: pose.tz, ix: vx, iz: vz },
          };
        }
      }
      const st = best as Station | null;
      if (!st) return;
      this.stations.push(st); this.plots.push(st);
      // the cashier's kiosk, or the charging posts
      if (type !== 'charger') this.addSolid(polyOf(this.stationRect(st, -5, 5, st.d - 4, st.d - 0.5)));
    };
    // as many as the town is large
    const b = this.bounds, many = Math.max(6, Math.round(((b.x1 - b.x0) * (b.z1 - b.z0)) / 1.9e6));
    for (let i = 0; i < many; i++) { take('petrol', 44, 15); take('methane', 58, 15); }
    const ch = metres(this.map.chargers);
    for (let i = 0; i < ch.length && this.stations.filter((s) => s.type === 'charger').length < many * 0.7; i += 2) take('charger', 14, 7, { x: ch[i], z: ch[i + 1] });
  }

  /** How many spots of green a forecourt at this place beside a street would take away; -1 where something stands in its way. */
  private forecourt(x: number, z: number, p: Pose, w: number, d: number): number {
    const spots: number[] = [], inner: number[] = [];
    // buildings first: that is quick to see and rules most places out
    for (let u = -w / 2; u <= w / 2; u += 3.5) for (let v = -1; v <= d; v += 3.5) {
      const px = x + p.tx * u - p.tz * v, pz = z + p.tz * u + p.tx * v;
      if (this.cell(this.solidGrid, px, pz).some((q) => insideSolid(q, px, pz, 1))) return -1;
      spots.push(px, pz);
      if (v > 0) inner.push(px, pz);
    }
    for (let i = 0; i < inner.length; i += 2) { const l = this.locate(inner[i], inner[i + 1]); if (l.seg || l.node) return -1; }
    const r = polyOf(spots), green = this.areas.filter((a) => a.kind !== 'p' && a.poly.x1 > r.x0 && a.poly.x0 < r.x1 && a.poly.z1 >= r.z0 && a.poly.z0 <= r.z1);
    let n = 0;
    for (let i = 0; i < spots.length; i += 2) if (green.some((a) => spots[i] > a.poly.x0 && spots[i] < a.poly.x1 && inPoly(a.poly.pts, spots[i], spots[i + 1]))) n++;
    return n;
  }

  /** A rectangle on the forecourt as an outline in world metres. */
  stationRect(st: Station, u0: number, u1: number, v0: number, v1: number): number[] {
    const out: number[] = [];
    for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) out.push(st.x + st.ux * u + st.vx * v, st.z + st.uz * u + st.vz * v);
    return out;
  }

  // ---- places that matter to the job ----------------------------------------------------------------------

  private poiFrom(b: Address, type: PoiType, name: [string, string, string]): Poi {
    const p: Poi = {
      id: this.pois.length, type, name, x: b.front.cx, z: b.front.cz, r: type === 'hub' ? 13 : 9, front: b.front,
      doorX: b.doorX, doorZ: b.doorZ, building: b, district: this.districtAt(b.x, b.z),
    };
    b.poi = p;
    this.pois.push(p);
    return p;
  }

  private take(test: (b: Address) => boolean, x?: number, z?: number, apart = 0): Address {
    const free = (b: Address) => !b.poi && !b.name && !(apart && this.pois.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < apart));
    let c = this.homes.filter((b) => free(b) && test(b));
    if (!c.length) c = this.homes.filter((b) => !b.poi && test(b));
    if (!c.length) c = this.homes.filter((b) => !b.poi);
    if (x === undefined || z === undefined) return pick(c, this.rnd);
    return c.reduce((p, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(p.x - x, p.z - z) ? q : p));
  }

  private makePois(): void {
    this.hub = this.poiFrom(this.take((b) => b.area > 1200 && b.floors <= 4 && b.kind !== 'apart' && b.front.seg.road.cls <= 1 && b.front.seg.len > 70, 700, 700), 'hub',
      ['Fargo saralash markazi', 'Сортировочный центр Fargo', 'Fargo sorting centre']);

    const NAMES: Record<Station['type'], [string, string, string]> = {
      methane: ['Metan shoxobchasi', 'Метановая заправка', 'Methane station'],
      petrol: ['Benzin shoxobchasi', 'Бензиновая заправка', 'Petrol station'],
      charger: ['Elektr zaryadlash', 'Электрозарядка', 'EV charging'],
    };
    for (const st of this.stations) {
      const at = st.type === 'charger' ? { x: st.pumpX, z: st.pumpZ } : st.queue[3];
      this.pois.push({ id: this.pois.length, type: st.type, name: NAMES[st.type], ...at, r: st.type === 'charger' ? 12 : 20, front: st.front, doorX: st.pumpX, doorZ: st.pumpZ, station: st, district: this.districtAt(st.x, st.z) });
    }

    // Depo+ points: spread over the map, each named after its district.
    for (let n = 0; n < 9; n++) {
      const gx = -1300 + (n % 3) * 1050 + 80, gz = -800 + Math.floor(n / 3) * 780;
      const b = this.take((q) => q.kind !== 'industrial' && q.kind !== 'modern' && q.area < 1800, gx, gz);
      const code = 'Depo+ ' + this.districtAt(b.x, b.z).slice(0, 3).toUpperCase().replace('‘', '') + '-' + String((n + 1) * 7).padStart(4, '0');
      this.poiFrom(b, 'depo', [code, code, code]);
    }

    const shops: [string, string, string][] = [
      ['Gullar do‘koni', 'Цветочный магазин', 'Flower shop'], ['Dorixona', 'Аптека', 'Pharmacy'], ['Elektronika do‘koni', 'Магазин электроники', 'Electronics shop'],
      ['Kitob do‘koni', 'Книжный магазин', 'Bookshop'], ['Novvoyxona', 'Пекарня', 'Bakery'], ['Kiyim do‘koni', 'Магазин одежды', 'Clothes shop'],
      ['Shirinliklar do‘koni', 'Кондитерская', 'Sweet shop'], ['Atir-upa do‘koni', 'Парфюмерия', 'Perfume shop'], ['O‘yinchoqlar do‘koni', 'Магазин игрушек', 'Toy shop'],
      ['Telefon ustaxonasi', 'Ремонт телефонов', 'Phone repair'], ['Sport do‘koni', 'Спортивный магазин', 'Sports shop'], ['Milliy taomlar', 'Национальная кухня', 'National dishes'],
      ['Zargarlik do‘koni', 'Ювелирный магазин', 'Jeweller'], ['Ofis jihozlari', 'Канцтовары', 'Office supplies'],
    ];
    for (const nm of shops) this.poiFrom(this.take((b) => b.kind !== 'industrial' && b.kind !== 'mahalla', undefined, undefined, 170), 'shop', nm);
    const low = (b: Address) => b.floors <= 3 && b.area < 900;
    this.poiFrom(this.take(low, -900, 600), 'choyxona', ['“Anhor” choyxonasi', 'Чайхана «Анхор»', 'Anhor teahouse']);
    this.poiFrom(this.take(low, 650, -350), 'choyxona', ['“Rayhon” choyxonasi', 'Чайхана «Райхон»', 'Rayhon teahouse']);
    this.poiFrom(this.take(low, 900, 900), 'usta', ['Usta: avto ta’mir', 'Мастер: авторемонт', 'Mechanic']);
    this.poiFrom(this.take(low, -1300, 950), 'usta', ['Usta: avto ta’mir', 'Мастер: авторемонт', 'Mechanic']);
    this.home = this.poiFrom(this.take((b) => b.kind === 'apart' && b.front.seg.road.cls <= 2 && b.front.seg.len > 60, 150, 560), 'home', ['Uyim', 'Мой дом', 'My home']);
    for (const [x, z] of [[-950, 120], [-150, -350], [330, 330], [1000, 250], [-420, 980], [-500, 420], [560, -420], [820, 860], [-1250, 700], [-760, -760], [260, 900], [-1350, -250]]) this.poiFrom(this.take(low, x, z), 'wc', ['Hojatxona', 'Туалет', 'Toilet']);
    for (const [x, z] of [[420, 1050], [-1050, -420], [-260, 640], [420, 60], [1080, 620], [-1180, 420], [-200, -700], [-620, -60], [900, -300], [-700, 1040]]) this.poiFrom(this.take(low, x, z), 'wash', ['Avtomoyka', 'Автомойка', 'Car wash']);
    const tea: [number, number, [string, string, string]][] = [[260, 480, ['“Do‘stlik” choyxonasi', 'Чайхана «Дружба»', 'Do‘stlik teahouse']], [-480, -420, ['“Navro‘z” choyxonasi', 'Чайхана «Навруз»', 'Navro‘z teahouse']], [960, 480, ['“Sharq” choyxonasi', 'Чайхана «Шарк»', 'Sharq teahouse']]];
    for (const [x, z, name] of tea) this.poiFrom(this.take(low, x, z), 'choyxona', name);
    // a second round of shops, each where the others are farthest away: nobody crosses the whole town for his next order
    const more: [string, string, string][] = [
      ['Optika', 'Оптика', 'Optician'], ['Zoomagazin', 'Зоомагазин', 'Pet shop'], ['Bolalar kiyimi', 'Детская одежда', 'Children’s clothes'], ['Quruq mevalar', 'Сухофрукты', 'Dried fruit'],
      ['Parda saloni', 'Салон штор', 'Curtain shop'], ['Asal do‘koni', 'Магазин мёда', 'Honey shop'], ['Idish-tovoq', 'Посуда', 'Tableware'], ['Sovg‘alar do‘koni', 'Магазин подарков', 'Gift shop'],
      ['Poyabzal do‘koni', 'Магазин обуви', 'Shoe shop'], ['Tortlar uyi', 'Дом тортов', 'Cake shop'], ['Soatlar do‘koni', 'Магазин часов', 'Watch shop'], ['Choy va kofe', 'Чай и кофе', 'Tea and coffee'],
      ['Tikuvchilik ustaxonasi', 'Ателье', 'Tailor'], ['Avto ehtiyot qismlar', 'Автозапчасти', 'Car parts'],
    ];
    for (const nm of more) {
      const have = this.poisOf('shop');
      let at: Address | null = null, far = -1;
      for (const b of this.homes) {
        if (b.poi || b.name || b.kind === 'industrial' || b.kind === 'mahalla') continue;
        const d = Math.min(...have.map((p) => Math.hypot(p.x - b.x, p.z - b.z)));
        if (d > far) { far = d; at = b; }
      }
      if (at) this.poiFrom(at, 'shop', nm);
    }
    // the outer parts of a large town have everything of their own, so that nobody has to cross all of it
    const [x0, x1, z0, z1] = this.place.core, B = this.bounds, all = [...shops, ...more];
    let n = 0;
    for (let x = B.x0 + 520; x < B.x1 - 300; x += 1000) for (let z = B.z0 + 480; z < B.z1 - 300; z += 960) {
      if (x > x0 - 150 && x < x1 + 150 && z > z0 - 150 && z < z1 + 150) continue;
      const near = this.homes.filter((b) => !b.poi && !b.name && Math.hypot(b.x - x, b.z - z) < 620);
      if (near.length < 25) continue;
      n++;
      const at = (test: (b: Address) => boolean, dx: number, dz: number): Address | null => { let best: Address | null = null, bd = 1e9; for (const b of near) { const d = Math.hypot(b.x - x - dx, b.z - z - dz); if (!b.poi && d < bd && test(b)) { bd = d; best = b; } } return best; };
      const put = (b: Address | null, type: PoiType, name: [string, string, string]): void => { if (b) this.poiFrom(b, type, name); };
      const d = at((b) => b.kind !== 'industrial' && b.area < 1800, 60, 40), code = d ? 'Depo+ ' + this.districtAt(d.x, d.z).slice(0, 3).toUpperCase().replace('‘', '') + '-' + String((n + 9) * 7).padStart(4, '0') : '';
      put(d, 'depo', [code, code, code]);
      for (let i = 0; i < 3; i++) put(at((b) => b.kind !== 'industrial' && b.front.seg.road.cls <= 2, [-320, 330, 20][i], [-260, -120, 330][i]), 'shop', all[(n * 3 + i) % all.length]);
      put(at(low, -300, 220), 'wc', ['Hojatxona', 'Туалет', 'Toilet']);
      put(at(low, 260, 240), 'wash', ['Avtomoyka', 'Автомойка', 'Car wash']);
      put(at(low, 180, -330), n % 2 ? 'choyxona' : 'usta', n % 2 ? ['Mahalla choyxonasi', 'Махаллинская чайхана', 'Neighbourhood teahouse'] : ['Usta: avto ta’mir', 'Мастер: авторемонт', 'Mechanic']);
    }
  }

  /** Free ground by a street, w × d metres, as near as possible to a place. */
  private plotNear(hx: number, hz: number, w: number, d: number, most: number, apart: number): Plot | null {
    const pose: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
    const water = this.areas.filter((a) => a.kind === 'w');
    let best: Plot | null = null, score = most;
    for (const seg of this.segs) {
      if (!seg.walkR || !seg.open || seg.len < w + 24 || seg.road.cls > 2 || Math.hypot(seg.pts[0] - hx, seg.pts[1] - hz) - seg.len - 30 > score) continue;
      for (let s = w / 2 + 11; s < seg.len - w / 2 - 11; s += 4) {
        this.pose(seg, s, pose);
        const off = seg.road.half + SIDEWALK, vx = -pose.tz, vz = pose.tx, x = pose.x + vx * off, z = pose.z + vz * off, far = Math.hypot(hx - x, hz - z);
        if (far >= score || this.plots.some((q) => Math.hypot(q.x - x, q.z - z) < apart)) continue;
        let ok = true;
        for (let u = -w / 2; u <= w / 2 && ok; u += 3.2) for (let v = 1; v <= d && ok; v += 3.2) {
          const px = x + pose.tx * u + vx * v, pz = z + pose.tz * u + vz * v;
          ok = !this.cell(this.solidGrid, px, pz).some((q) => insideSolid(q, px, pz, 1));
          if (ok) { const loc = this.locate(px, pz); ok = !loc.seg && !loc.node && !water.some((a) => px > a.poly.x0 && px < a.poly.x1 && pz > a.poly.z0 && pz < a.poly.z1 && inPoly(a.poly.pts, px, pz)); }
        }
        if (!ok) continue;
        score = far;
        const kerb = seg.road.half - 1.5;
        best = { x, z, ux: pose.tx, uz: pose.tz, vx, vz, w, d, front: { seg, s, dir: 1, cx: pose.x + vx * kerb, cz: pose.z + vz * kerb, dx: pose.tx, dz: pose.tz, ix: vx, iz: vz } };
      }
    }
    return best;
  }

  /** Where one can live: a block of flats for each of the small homes, and houses of their own (villa.ts). Only the one he lives in is on the map. */
  private homes2: Partial<Record<HomeId, Poi>> = {};
  private makeHomes(): void {
    const all = this.pois.length, name: [string, string, string] = ['Uyim', 'Мой дом', 'My home'];
    this.homes2.room = this.home;
    const flat = (x: number, z: number): Poi => this.poiFrom(this.take((b) => b.kind !== 'mahalla' && b.kind !== 'industrial' && b.floors >= 4 && b.front.seg.road.cls <= 2 && b.front.seg.len > 60, x, z), 'home', name);
    this.homes2.studio = flat(-300, 480); this.homes2.one = flat(420, 260); this.homes2.flat = flat(-120, 60); this.homes2.house = flat(-520, 160);
    for (const v of VILLAS) {
      const p = this.plotNear(v.x, v.z, v.w, v.d, 900, 60);
      if (!p) continue;
      this.plots.push(p);
      const x = p.x + (p.vx * v.d) / 2, z = p.z + (p.vz * v.d) / 2;
      this.placeSolid(villaModel(v), x, z, Math.atan2(-p.vx, -p.vz));
      this.homes2[v.id] = { id: 0, type: 'home', name, x: p.front.cx, z: p.front.cz, r: 12, front: p.front, doorX: p.x - p.vx * v.door, doorZ: p.z - p.vz * v.door, plot: p, district: this.districtAt(x, z) };
    }
    this.pois.length = all;
    for (const p of Object.values(this.homes2)) p.id = this.home.id;
  }
  /** He has moved: from now on the shift begins and ends there. True if it is somewhere else than before. */
  moveHome(id: HomeId): boolean {
    const p = this.homes2[id] ?? this.homes2.room!, i = this.pois.indexOf(this.home);
    if (p === this.home) return false;
    this.pois[i] = this.home = p;
    return true;
  }

  /** The wedding halls, each on the free ground nearest to where it was meant to be. */
  private makeHalls(): void {
    const { w, d } = PLOT;
    for (const h of HALLS) {
      const p = this.plotNear(h.x, h.z, w, d, 260, 74);
      if (!p) continue;
      this.plots.push(p);
      const mid = { x: p.x + (p.vx * d) / 2, z: p.z + (p.vz * d) / 2 }, away = d / 2 - PLOT.arch;
      this.placeSolid(saroy(h), mid.x, mid.z, Math.atan2(-p.vx, -p.vz));
      this.pois.push({ id: this.pois.length, type: 'hall', name: h.name, x: p.front.cx, z: p.front.cz, r: 12, front: p.front, doorX: p.x + p.vx * away, doorZ: p.z + p.vz * away, plot: p, district: this.districtAt(mid.x, mid.z) });
    }
  }

  /** Two cameras on the longest avenues, far from home, from each other and from the stations. */
  private makeCameras(): void {
    const pose: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
    for (const seg of this.segs.filter((q) => q.road.cls === 0 && q.walkR && q.f > 0).sort((a, b) => b.len - a.len)) {
      if (this.cameras.length === 2) break;
      this.pose(seg, seg.len * 0.6, pose);
      const off = seg.road.half + 0.9, px = pose.x - pose.tz * off, pz = pose.z + pose.tx * off;
      if (Math.hypot(px - this.home.x, pz - this.home.z) < 500 || this.cameras.some((c) => Math.hypot(c.x - px, c.z - pz) < 900) || this.stations.some((c) => Math.hypot(c.x - px, c.z - pz) < 90)) continue;
      this.cameras.push({ x: pose.x, z: pose.z, tx: pose.tx, tz: pose.tz, px, pz });
    }
  }

  /** The point a player must drive past is on the street nearest to the sight itself. */
  private makeSights(): void {
    const pose: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
    for (const q of this.place.sights) {
      const near = this.nearestSeg(q.x + (q.vx ?? 0), q.z + (q.vz ?? 0));
      this.pose(near.seg, near.s, pose);
      this.landmarks.push({ id: q.id, name: q.name, x: pose.x, z: pose.z });
    }
  }

  private turned(r: readonly number[], x: number, z: number, rot: number): number[] {
    return [...placePoint(r[0], r[1], x, z, rot), ...placePoint(r[2], r[1], x, z, rot), ...placePoint(r[2], r[3], x, z, rot), ...placePoint(r[0], r[3], x, z, rot)];
  }

  private placeSolid(def: ModelDef, x: number, z: number, rot: number): void {
    const of: Placed = { def, x, z, rot };
    this.models.push(of);
    for (const r of def.solids) this.addSolid(Object.assign(polyOf(this.turned(r, x, z, rot)), { of }));
  }

  // ---- the airport, south of the last street ------------------------------------------------------------

  private findAirport(): void {
    const [near, east] = WAY[this.place.id], b = this.bounds, z = b.z1 + 22;
    let seg = this.segs[0], end: 0 | 1 = 0, best = 1e9;
    for (const n of this.nodes) if (n.z > b.z1 - 20 && n.arms.length < 3 && n.arms.length) { const d = Math.abs(n.x - near); if (d < best) { best = d; seg = n.arms[0].seg; end = n.arms[0].end; } }
    const m = end ? seg.b : seg.a, x = Math.round(m.x) + east, n = { x: m.x, z: m.z, tx: 0, tz: 0 };
    // a street that runs on beyond the edge of the town: the road to the airport leaves it where the town ends
    for (let u = end ? seg.len : 0; n.z > b.z1 - 9 && u >= 0 && u <= seg.len; u += end ? -2 : 2) this.pose(seg, u, n);
    // where the last street is one-way nobody could drive to the airport, or nobody back: it goes both ways up to the
    // first crossing that has a way in and a way out
    for (let q = seg, e = end, i = 0; i < 8; i++) {
      const into = e ? -1 : 1;
      if (!q.f || !q.r) { const n = q.f > 3 ? 2 : 1; q.f = q.r = n; }
      const at = e ? q.a : q.b;
      if (this.exits(q, into).some((x) => x.kind !== 'uturn') && at.arms.some((m) => m.seg !== q && this.lanes(m.seg, m.end ? 1 : -1) > 0)) break;
      const h = this.headingAt(q, e ? 0 : 1) + (e ? Math.PI : 0);
      const go = at.arms.filter((m) => m.seg !== q).map((m) => ({ m, k: Math.abs(turnAngle(h, this.headingAt(m.seg, m.end) + (m.end ? Math.PI : 0))) })).sort((u, v) => u.k - v.k)[0];
      if (!go) break;
      q = go.m.seg; e = go.m.end ? 1 : 0;
    }
    const G = (x0: number, z0: number, x1: number, z1: number): AABB => ({ x0: x + x0, z0: z + z0, x1: x + x1, z1: z + z1 });
    this.airport = { x, z, ex: n.x, ez: n.z, seg, ground: [G(Math.min(n.x - x - 6, -65), 0, Math.max(n.x - x + 6, YARD.x1), 12), G(YARD.x0 - 5, 10, YARD.x1, 93), G(n.x - x - 17, -26, n.x - x + 17, 3), G(-65, 10, 65, HALL.z0 + 1), G(-HALL.x, HALL.z0 - 1, HALL.x, HALL.z1 + 1), G(-169, HALL.z1, 169, 240), G(RUN.x0 - 28, 208, RUN.x1 + 28, 304)] };
    this.field = pieces(this.place.id, n.x - x, n.z - z);
  }
  /** Supermarkets and bakery cafés all over the town, on streets one passes. Last of all, so that nothing else moves. */
  private makeShops(): void {
    const names: Record<'market' | 'cafe', [string, string, string]> = { market: ['“Savatcha” supermarketi', 'Супермаркет «Саватча»', 'Savatcha supermarket'], cafe: ['“Shirin” qandolat va choyxona', 'Кафе-пекарня «Ширин»', 'Shirin bakery café'] };
    const fits = this.homes.filter((b) => !b.poi && !b.name && b.kind !== 'mahalla' && b.kind !== 'industrial' && b.front.seg.road.cls <= 2 && b.area > 160), done: Poi[] = [];
    const [x0, x1, z0, z1] = this.place.core, B = this.bounds, step = 640;
    let n = 0;
    for (let z = B.z0 + 300; z < B.z1 - 150; z += step) for (let x = B.x0 + 300; x < B.x1 - 150; x += step) {
      const core = x > x0 - 200 && x < x1 + 200 && z > z0 - 200 && z < z1 + 200, type = n++ % 2 ? 'cafe' : 'market';
      if (!core && n % 4 > 1) continue;
      let best: Address | null = null, bd = 330;
      for (const b of fits) {
        if (b.poi || (type === 'market' && b.area < 320)) continue;
        const d = Math.hypot(b.x - x, b.z - z) + (b.floors > 5 ? 60 : 0) + b.front.seg.road.cls * 25;
        if (d < bd && !this.pois.some((p) => Math.hypot(p.doorX - b.doorX, p.doorZ - b.doorZ) < 26)) { bd = d; best = b; }
      }
      if (best) done.push(this.poiFrom(best, type, names[type]));
    }
  }
  private makeAirport(): void {
    const { x, z, seg, ex, ez } = this.airport, pose: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
    for (const p of this.field) this.placeSolid(p.def, x + p.x, z + p.z, 0);
    const at = this.nearestSeg(ex, ez, false), end = seg.b.z > seg.a.z, s = at.seg === seg ? Math.max(1, Math.min(seg.len - 1, at.s + (end ? -3 : 3))) : end ? Math.max(1, seg.len - 3) : Math.min(seg.len - 1, 3), k = end ? 1 : -1;
    this.pose(seg, s, pose);
    const front: Frontage = { seg, s, dir: this.lanes(seg, k) ? k : (-k as 1 | -1), cx: pose.x, cz: pose.z, dx: pose.tx * k, dz: pose.tz * k, ix: 0, iz: 1 };
    this.pois.push({ id: this.pois.length, type: 'airport', name: ['Aeroport', 'Аэропорт', 'Airport'], x, z: z + 40, r: 30, front, doorX: x, doorZ: z + HALL.z0 - 2, district: this.districtAt(x, this.bounds.z1) });
    this.pois.push({ id: this.pois.length, type: 'freight', name: ['Fura terminali', 'Терминал фур', 'Truck depot'], x: x + 106, z: z + 30, r: 24, front, doorX: x + 106, doorZ: z + 30, district: this.districtAt(x, this.bounds.z1) });
    // the frame over the street that leads out of the town
    const [gx, gz, gh] = GATE[this.place.id].out, near = this.nearestSeg(gx, gz, false);
    this.pose(near.seg, near.s, pose);
    const same = Math.sin(gh) * pose.tx + Math.cos(gh) * pose.tz > 0 ? 1 : -1;
    this.gate = { x: pose.x, z: pose.z, heading: Math.atan2(pose.tx * same, pose.tz * same), half: near.seg.road.half };
    this.placeSolid(gantry(this.place.id === 'toshkent' ? ['SAMARQAND 310', 'NAMANGAN 290'] : ['TOSHKENT'], near.seg.road.half), pose.x, pose.z, this.gate.heading);
  }
  /** where the highway begins, and which way it goes */
  gate!: { x: number; z: number; heading: number; half: number };
  /** Is this ground one can stand and drive on: the city, or the airport? */
  inside(x: number, z: number, pad = 0): boolean {
    const b = this.bounds;
    return (x > b.x0 + pad && x < b.x1 - pad && z > b.z0 + pad && z < b.z1 - pad) || this.airport.ground.some((g) => x > g.x0 + pad && x < g.x1 - pad && z > g.z0 + pad && z < g.z1 - pad);
  }
  /** Keeps whoever moves on that ground. True where he has reached its edge. */
  keep(p: { x: number; z: number }): boolean {
    if (this.inside(p.x, p.z)) return false;
    let bx = p.x, bz = p.z, bd = Infinity;
    for (const g of [this.bounds, ...this.airport.ground]) {
      const x = Math.max(g.x0, Math.min(g.x1, p.x)), z = Math.max(g.z0, Math.min(g.z1, p.z)), d = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d < bd) { bd = d; bx = x; bz = z; }
    }
    p.x = bx; p.z = bz;
    return true;
  }

  /** Metro entrances where they are, bus shelters at the back of the pavement nearest to the mapped stop. */
  private makeProps(): void {
    const free = (x: number, z: number, r: number) =>
      !this.cell(this.solidGrid, x, z).some((s) => insideSolid(s, x, z, r)) && !this.plots.some((s) => this.onForecourt(s, x, z, r)) && !this.pois.some((p) => Math.hypot(p.x - x, p.z - z) < 14);
    const pose: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
    for (let i = 0; i < this.metro.length; i += 2) {
      const x = this.metro[i], z = this.metro[i + 1];
      const near = this.nearestSeg(x, z, false);
      this.pose(near.seg, near.s, pose);
      const loc = this.locate(x, z);
      if (loc.seg || loc.node || near.d < near.seg.road.half + 2.5 || !free(x, z, 3)) continue;
      // the stairs run along the street
      this.placeSolid(metroEntrance('METRO'), x, z, Math.atan2(pose.tx, pose.tz));
    }
    const put: number[] = [];
    for (let i = 0; i < this.stops.length; i += 2) {
      const near = this.nearestSeg(this.stops[i], this.stops[i + 1], false);
      const side = near.seg.walkR && (near.lat > 0 || !near.seg.walkL) ? 1 : -1;
      if (near.d > 40 || near.seg.len < 50 || !(side > 0 ? near.seg.walkR : near.seg.walkL)) continue;
      this.pose(near.seg, Math.max(18, Math.min(near.seg.len - 18, near.s)), pose);
      const off = side * (near.seg.road.half + SIDEWALK + 0.9);
      const x = pose.x - pose.tz * off, z = pose.z + pose.tx * off;
      if (!free(x, z, 3.4) || this.locate(x, z).seg || put.some((v, k) => k % 2 === 0 && Math.hypot(v - x, put[k + 1] - z) < 40)) continue;
      put.push(x, z);
      this.placeSolid(busStop, x, z, Math.atan2(pose.tz * side, -pose.tx * side));
    }
  }

  addressable(): Address[] { return this.homes.filter((b) => !b.poi && b.kind !== 'industrial'); }
  address(b: Building): string { return b.front ? b.front.seg.road.name + ', ' + b.houseNo + '-uy' : ''; }
  poisOf(type: PoiType): Poi[] { return this.pois.filter((p) => p.type === type); }

  nearestPoi(type: PoiType | PoiType[], x: number, z: number): Poi | null {
    const types = Array.isArray(type) ? type : [type];
    let best: Poi | null = null, bd = Infinity;
    for (const p of this.pois) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (types.includes(p.type) && d < bd) { bd = d; best = p; }
    }
    return best;
  }
}
const EMPTY: never[] = [];
