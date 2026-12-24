// Other cars: they keep to their lane, stop at red, give way at small crossings and brake for
// whatever is in front of them, including the player.
import type * as THREE from 'three';
import { SERVICE, TRAFFIC_COLORS, TRAFFIC_MIX, buildCar, type CarMesh } from '../engine/cars';
import type { Disc, Vehicle } from '../engine/vehicle';
import { turnAngle, type City, type Node, type Pose, type Segment } from './city';
import { TRAFFIC } from './config';

type Kind = 'straight' | 'right' | 'left';

interface Move {
  kind: Kind;
  seg: Segment;
  dir: 1 | -1;
}

interface Turn {
  node: Node;
  x0: number; z0: number; cx: number; cz: number; x1: number; z1: number;
  len: number;
  u: number;
  move: Move;
  lane: number;
  after: Move | null;
  locked: boolean;
  from: Segment;
}

export interface Obstacle {
  x: number;
  z: number;
  r: number;
  /** parked or standing: the traffic may drive round it */
  still?: boolean;
}

export interface AiCar {
  mesh: CarMesh;
  len: number;
  wid: number;
  seg: Segment;
  dir: 1 | -1;
  lane: number;
  s: number;
  v: number;
  vmax: number;
  x: number;
  z: number;
  heading: number;
  plan: Move | null;
  turn: Turn | null;
  hold: number;
  waited: number;
  honk: number;
  bus: boolean;
  /** metres left of the lane centre, while driving round something that stands in the lane */
  side: number;
  /** where along the segment the way round ends, or null */
  passEnd: number | null;
  passOff: number;
  passX: number;
  passZ: number;
  stuck: number;
  /** seconds spent giving way at a small crossing */
  gave: number;
  /** seconds stood still for no good reason; a car that is stuck stops minding the others for a moment */
  jam: number;
}

export interface LanePoint { x: number; z: number; heading: number }
const pA: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
const pB: Pose = { x: 0, z: 0, tx: 0, tz: 0 };

/** Cars and paint stop this far before the end of a street, where there is room for a zebra. */
export const stopOffset = (seg: Segment): number => (seg.len > 34 ? 5.4 : 0.6);

/** World position of a point `s` along a street, `off` metres to the right of a→b, bends rounded off. */
export function besideLine(city: City, seg: Segment, s: number, off: number, out: LanePoint): LanePoint {
  city.pose(seg, Math.max(0, s - 4), pA);
  city.pose(seg, Math.min(seg.len, s + 4), pB);
  const dx = pB.x - pA.x, dz = pB.z - pA.z;
  const l = Math.hypot(dx, dz) || 1;
  city.pose(seg, Math.max(0, Math.min(seg.len, s)), pA);
  const over = s < 0 ? s : s > seg.len ? s - seg.len : 0;
  out.x = pA.x + (dx / l) * over - (dz / l) * off;
  out.z = pA.z + (dz / l) * over + (dx / l) * off;
  out.heading = Math.atan2(dx, dz);
  return out;
}

/** The same for the lane of a car going `dir`. */
export function lanePoint(city: City, seg: Segment, dir: number, lane: number, s: number, out: LanePoint): LanePoint {
  besideLine(city, seg, s, city.laneOffset(seg, dir, lane), out);
  if (dir < 0) out.heading += Math.PI;
  return out;
}

/** Streets close to a point, so that people and cars can appear near the player. Kept until the player has moved on. */
export class Nearby {
  list: Segment[] = [];
  private x = Infinity;
  private z = Infinity;
  constructor(private city: City, private radius: number, private keep: (s: Segment) => boolean) {}

  pick(x: number, z: number, rnd: () => number): Segment | null {
    if (Math.hypot(x - this.x, z - this.z) > 60) {
      this.x = x; this.z = z;
      const r = this.radius + 60;
      this.list = this.city.segs.filter((s) => {
        if (!this.keep(s)) return false;
        for (let k = 0; k <= s.len; k += 25) { this.city.pose(s, k, pA); if (Math.hypot(pA.x - x, pA.z - z) < r) return true; }
        return false;
      });
    }
    let total = 0;
    for (const s of this.list) total += s.len * (s.f + s.r);
    let r = rnd() * total;
    for (const s of this.list) { r -= s.len * (s.f + s.r); if (r <= 0) return s; }
    return null;
  }
}

/** Is the car waiting at a red light, or in the line behind one? */
function atRed(city: City, c: AiCar, time: number): boolean {
  if (c.turn) return false;
  const n = c.dir > 0 ? c.seg.b : c.seg.a;
  return n.signal && city.signal(n, c.seg, time) !== 'g';
}

export class Traffic {
  cars: AiCar[] = [];
  /** set when a car behind the stopped player loses patience */
  honked = false;
  /** small crossings are taken in turns: a few cars from one street, then the next street */
  private locks = new Map<number, { cars: Set<AiCar>; seg: Segment; t: number }>();
  private tmp: LanePoint = { x: 0, z: 0, heading: 0 };
  private near: Nearby;
  private discs: Disc[] = [{ x: 0, z: 0, r: 0 }, { x: 0, z: 0, r: 0 }, { x: 0, z: 0, r: 0 }];
  private rnd = Math.random;

  constructor(private scene: THREE.Scene, private city: City, quality: 'low' | 'medium' | 'high', px: number, pz: number) {
    this.near = new Nearby(city, TRAFFIC.radius, (s) => s.len > 16);
    const n = TRAFFIC.cars[quality];
    let buses = 0;
    for (let i = 0; i < n; i++) {
      let pickD = TRAFFIC_MIX[0];
      let r = this.rnd();
      for (const d of TRAFFIC_MIX) { if (r < d.w) { pickD = d; break; } r -= d.w; }
      if (pickD.d.body === 'bus' && ++buses > 2) pickD = TRAFFIC_MIX[0];
      const bus = pickD.d.body === 'bus';
      const color = bus ? SERVICE.bus.look.color : pickD.taxi ? 0xf2c318 : TRAFFIC_COLORS[Math.floor(this.rnd() * TRAFFIC_COLORS.length)];
      const mesh = buildCar(pickD.d, { color, taxi: pickD.taxi });
      scene.add(mesh.group);
      const car: AiCar = {
        mesh, len: pickD.d.len, wid: pickD.d.wid, seg: city.segs[0], dir: 1, lane: 0, s: 0, v: 0,
        vmax: bus ? 9.5 : 10.5 + this.rnd() * 4, x: 0, z: 0, heading: 0, plan: null, turn: null, hold: 0, waited: 0, honk: 0, bus, side: 0, passEnd: null, passOff: 0, passX: 0, passZ: 0, stuck: 0, gave: 0, jam: 0,
      };
      this.cars.push(car);
      this.respawn(car, px, pz, 40, TRAFFIC.radius);
    }
  }

  // ---- choosing where to go ------------------------------------------------------------------

  /** What a car going `dir` along `seg` does at the far end. */
  private choose(seg: Segment, dir: number): Move | null {
    const n = dir > 0 ? seg.b : seg.a;
    let all = this.city.exits(seg, dir).filter((e) => e.kind !== 'uturn');
    // not into a street that leads nowhere, when there is another way
    const open = all.filter((e) => this.leadsOn(e.seg, e.dir));
    if (open.length) all = open;
    const ahead = all.some((e) => e.kind === 'straight');
    let total = 0;
    const opts: { m: Move; w: number }[] = [];
    for (const e of all) {
      // across oncoming traffic only where there is none, or at a small crossing that is taken in turns
      if (e.kind === 'left' && n.signal && ahead) continue;
      const w = (e.kind === 'straight' ? 0.6 : e.kind === 'right' ? 0.26 : 0.18) * (e.seg.road.cls === 0 ? 1.4 : e.seg.road.cls === 3 ? 0.5 : 1);
      total += w;
      opts.push({ m: { kind: e.kind as Kind, seg: e.seg, dir: e.dir }, w });
    }
    let r = this.rnd() * total;
    for (const o of opts) { r -= o.w; if (r <= 0) return o.m; }
    return opts[0]?.m ?? null;
  }

  private onward = new Map<number, boolean>();
  private leadsOn(seg: Segment, dir: number): boolean {
    const k = seg.id * 2 + (dir > 0 ? 0 : 1);
    let v = this.onward.get(k);
    if (v === undefined) { v = this.city.exits(seg, dir).some((e) => e.kind !== 'uturn'); this.onward.set(k, v); }
    return v;
  }

  private laneFor(kind: Kind | undefined, seg: Segment, dir: number): number {
    const n = this.city.lanes(seg, dir);
    return kind === 'right' ? n - 1 : kind === 'left' ? 0 : Math.floor(this.rnd() * n);
  }

  private respawn(car: AiCar, px: number, pz: number, rmin: number, rmax: number): void {
    for (let tries = 0; tries < 40; tries++) {
      const seg = this.near.pick(px, pz, this.rnd);
      if (!seg) return;
      const s = 6 + this.rnd() * Math.max(1, seg.len - 12);
      const dir: 1 | -1 = this.rnd() < seg.f / (seg.f + seg.r) ? 1 : -1;
      if (!this.leadsOn(seg, dir) && tries < 30) continue;
      const plan = this.choose(seg, dir);
      const lane = this.laneFor(plan?.kind, seg, dir);
      lanePoint(this.city, seg, dir, lane, s, this.tmp);
      const d = Math.hypot(this.tmp.x - px, this.tmp.z - pz);
      if (d < rmin || d > rmax) continue;
      let free = true;
      for (const o of this.cars) {
        if (o !== car && Math.hypot(o.x - this.tmp.x, o.z - this.tmp.z) < 13) { free = false; break; }
      }
      if (!free) continue;
      this.release(car);
      car.seg = seg; car.dir = dir; car.lane = lane; car.s = s; car.plan = plan; car.turn = null;
      car.x = this.tmp.x; car.z = this.tmp.z; car.heading = this.tmp.heading;
      car.v = car.vmax * 0.7; car.hold = 0; car.waited = 0; car.side = 0; car.passEnd = null; car.stuck = 0; car.gave = 0; car.jam = 0;
      this.place(car);
      return;
    }
  }

  /** Does this car stay on the bigger street through the crossing? */
  private hasPriority(node: Node, m: Move, seg: Segment): boolean {
    if (m.kind !== 'straight') return false;
    for (const a of node.arms) if (a.seg !== seg && a.seg !== m.seg && a.seg.road.cls < seg.road.cls) return false;
    return node.arms.some((a) => a.seg.road.cls > seg.road.cls) || node.arms.length <= 2;
  }

  private release(car: AiCar): void {
    for (const [k, l] of this.locks) if (l.cars.delete(car) && !l.cars.size) this.locks.delete(k);
  }

  private place(car: AiCar): void {
    car.mesh.group.position.set(car.x, 0, car.z);
    car.mesh.group.rotation.y = car.heading;
  }

  // ---- every frame ---------------------------------------------------------------------------

  update(dt: number, time: number, px: number, pz: number, obstacles: Obstacle[]): void {
    const cars = this.cars;
    this.honked = false;
    for (const [k, l] of this.locks) if (time - l.t > 14) this.locks.delete(k);
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      const dp = Math.hypot(c.x - px, c.z - pz);
      if (dp > TRAFFIC.radius + 70) { this.respawn(c, px, pz, 110, TRAFFIC.radius); continue; }
      const v0 = c.v;
      // a car that has just been hit stands with its hazard lights on
      if (c.hold > 0) { c.hold -= dt; c.v = 0; this.lamps(c, time, 'both', true); continue; }
      // along the lane: the nose may point a little aside while the car drives round something
      const hd = c.turn ? c.heading : lanePoint(this.city, c.seg, c.dir, c.lane, c.s, this.tmp).heading;
      const fx = Math.sin(hd);
      const fz = Math.cos(hd);
      // free road ahead, measured from the front bumper
      let gap = 999;
      let blockedByPlayer = false;
      let inWay: Obstacle | null = null;
      let inWayAlong = 0;

      // things in the way: the player, people crossing, stopped service cars
      for (let k = 0; k < obstacles.length; k++) {
        const o = obstacles[k];
        const rx = o.x - c.x;
        const rz = o.z - c.z;
        const along = rx * fx + rz * fz;
        if (along < 0 || along > 42) continue;
        // the one this car is driving round no longer counts
        if (c.passEnd !== null && Math.abs(o.x - c.passX) < 1 && Math.abs(o.z - c.passZ) < 1) continue;
        const side = Math.abs(-rx * fz + rz * fx);
        if (side > c.wid / 2 + o.r + 0.25) continue;
        const g = along - c.len / 2 - o.r;
        if (g < gap) { gap = g; blockedByPlayer = k === 0; inWay = o.still ? o : null; inWayAlong = along; }
      }

      if (!c.turn) {
        const end = c.dir > 0 ? c.seg.s1 : c.seg.s0;
        const toEnd = (end - c.s) * c.dir;
        // the car in front, in my lane
        for (let k = 0; k < cars.length && c.jam < 9; k++) {
          const o = cars[k];
          if (o === c) continue;
          if (!o.turn) {
            if (o.seg !== c.seg || o.dir !== c.dir || o.lane !== c.lane) {
              // someone coming the other way round a parked car, on my side of the road
              if (o.side > 0.7 && c.passEnd === null) {
                const rx = o.x - c.x, rz = o.z - c.z;
                const along = rx * fx + rz * fz;
                if (along > 0 && along < 34 && Math.abs(-rx * fz + rz * fx) < (o.wid + c.wid) / 2 + 0.3 && along - (o.len + c.len) / 2 - 2 < gap) { gap = along - (o.len + c.len) / 2 - 2; inWay = null; }
              }
              continue;
            }
            const g = (o.s - c.s) * c.dir;
            if (g > 0 && g - (o.len + c.len) / 2 < gap) { gap = g - (o.len + c.len) / 2; inWay = null; }
          } else if (o.turn.u < 0.5 && Math.hypot(o.x - c.x, o.z - c.z) < toEnd + 9) {
            // just left my lane into the crossing
            const rx = o.x - c.x, rz = o.z - c.z;
            const along = rx * fx + rz * fz;
            if (along > 0 && Math.abs(-rx * fz + rz * fx) < 1.8 && along - (o.len + c.len) / 2 < gap) gap = along - (o.len + c.len) / 2;
          }
        }
        // the stop line
        const node = c.dir > 0 ? c.seg.b : c.seg.a;
        const toLine = toEnd - stopOffset(c.seg) - c.len / 2;
        if (toLine > -1.2) {
          let stop = false;
          if (!c.plan) stop = true;
          else if (node.signal) {
            const sig = this.city.signal(node, c.seg, time);
            stop = sig === 'r' || (sig === 'y' && toLine > c.v * 0.9);
          } else if (toLine < 16 && !this.hasPriority(node, c.plan, c.seg)) {
            const l = this.locks.get(node.id);
            // only the first in line may claim the crossing
            const first = toLine <= gap + 1;
            if (!l) { if (first) this.locks.set(node.id, { cars: new Set([c]), seg: c.seg, t: time }); }
            else if (!l.cars.has(c)) { if (first && l.seg === c.seg && time - l.t < 6) l.cars.add(c); else stop = true; }
            // someone (the player) is standing in the crossing
            if (!stop && c.gave < 7 && Math.hypot(px - node.x, pz - node.z) < node.r) stop = true;
            // cars on the bigger street go first, but nobody waits for ever
            if (!stop && c.gave < 7) for (const o of cars) {
              if (o === c || o.turn || o.v < 2 || !o.plan || (o.dir > 0 ? o.seg.b : o.seg.a) !== node) continue;
              if ((o.dir > 0 ? o.seg.len - o.s : o.s) < 24 && this.hasPriority(node, o.plan, o.seg)) { stop = true; break; }
            }

          }
          // two streets running into one lane: whoever is already in the crossing goes first
          if (!stop && c.plan && toLine < 12 && c.gave < 7) {
            for (const o of cars) if (o.turn && o.turn.node === node && o.turn.from !== c.seg && o.turn.move.seg === c.plan.seg && o.turn.u < 0.8) { stop = true; break; }
          }
          if (c.jam >= 9 && !node.signal && c.plan) stop = false;
          if (!node.signal) c.gave = stop && toLine < 3 ? c.gave + dt : 0;
          if (stop && toLine < gap) { gap = toLine; blockedByPlayer = false; inWay = null; }
        }

        // something stands in the lane: wait a moment, then go round it on the left when the way is clear
        if (c.passEnd === null) {
          if (inWay && c.v < 0.6 && gap < 7) {
            c.stuck += dt;
            if (c.stuck > 1.3) {
              c.stuck = 0.6;
              const o: Obstacle = inWay;
              const left = (o.x - c.x) * fz - (o.z - c.z) * fx;
              const off = left + c.wid / 2 + o.r * 0.62 + 0.75;
              const passLen = inWayAlong + o.r + c.len / 2 + 2.5;
              if (off > 0.4 && off < 4.4 && toEnd > passLen + 13 && this.clearToPass(c, fx, fz, off, passLen)) {
                c.passEnd = c.s + c.dir * passLen;
                c.passOff = off; c.passX = o.x; c.passZ = o.z;
              }
            }
          } else c.stuck = 0;
        }
        let sideV = 0;
        if (c.passEnd !== null) {
          const past = (c.passEnd - c.s) * c.dir <= 0;
          const to = past ? 0 : c.passOff;
          const before = c.side;
          c.side += Math.max(-1.9 * dt, Math.min(1.9 * dt, to - c.side));
          sideV = (c.side - before) / dt;
          if (past && c.side < 0.03) { c.side = 0; c.passEnd = null; }
        }
        // a dead end of the plan: turn round by vanishing when nobody looks
        if (!c.plan && toEnd < 14 && dp > 90) { this.respawn(c, px, pz, 110, TRAFFIC.radius); continue; }

        let want = Math.min(c.vmax, gap <= 0.4 ? 0 : Math.sqrt(2 * 3.4 * Math.max(0, gap - 1.6)));
        if (c.passEnd !== null) want = Math.min(want, c.side < c.passOff * 0.75 && (c.passEnd - c.s) * c.dir > 0 ? 1.7 : 5);
        if (want < c.v) c.v = Math.max(want, c.v - 9.5 * dt); else c.v = Math.min(want, c.v + 2.4 * dt);
        c.s += c.v * dt * c.dir;
        lanePoint(this.city, c.seg, c.dir, c.lane, c.s, this.tmp);
        // left of the way the car is going is (fz, -fx)
        c.x = this.tmp.x + fz * c.side; c.z = this.tmp.z - fx * c.side;
        c.heading = this.tmp.heading + (sideV !== 0 ? Math.max(-0.5, Math.min(0.5, Math.atan2(sideV, Math.max(2.2, c.v)))) : 0);

        // into the crossing
        if ((end - c.s) * c.dir <= 0 && c.plan) {
          const m = c.plan;
          let after = this.choose(m.seg, m.dir);
          let lane2 = this.laneFor(after?.kind, m.seg, m.dir);
          const n1 = this.city.lanes(c.seg, c.dir), n2 = this.city.lanes(m.seg, m.dir);
          if (m.kind === 'straight' && n1 > 1 && n2 > 1) {
            // straight over an avenue crossing the car keeps its lane, so two abreast never merge into each other
            const keep = Math.min(c.lane, n2 - 1);
            const clash = (k: Kind | undefined) => (k === 'right' && keep !== n2 - 1) || (k === 'left' && keep !== 0);
            for (let n = 0; n < 4 && clash(after?.kind); n++) after = this.choose(m.seg, m.dir);
            if (!clash(after?.kind)) lane2 = keep;
          }
          const start = m.dir > 0 ? m.seg.s0 : m.seg.s1;
          lanePoint(this.city, m.seg, m.dir, lane2, start, this.tmp);
          const x1 = this.tmp.x, z1 = this.tmp.z;
          let cx = (c.x + x1) / 2, cz = (c.z + z1) / 2;
          // bend where the line of the lane I leave meets the line of the lane I join
          const ax = Math.sin(hd), az = Math.cos(hd), bx = Math.sin(this.tmp.heading), bz = Math.cos(this.tmp.heading);
          const det = ax * bz - az * bx;
          if (Math.abs(det) > 0.12) {
            const k1 = ((x1 - c.x) * bz - (z1 - c.z) * bx) / det, k2 = ((x1 - c.x) * az - (z1 - c.z) * ax) / det;
            if (k1 > 0 && k2 < 0) { cx = c.x + ax * k1; cz = c.z + az * k1; }
          }
          const len = m.kind === 'straight' ? Math.hypot(x1 - c.x, z1 - c.z) : (Math.hypot(cx - c.x, cz - c.z) + Math.hypot(x1 - cx, z1 - cz)) * 0.82;
          c.side = 0; c.passEnd = null;
          c.turn = { node, x0: c.x, z0: c.z, cx, cz, x1, z1, len: Math.max(1, len), u: 0, move: m, lane: lane2, after, locked: !node.signal, from: c.seg };
        }
      } else {
        const tn = c.turn;
        // other cars in the crossing ahead of me
        for (let k = 0; k < cars.length && c.jam < 9; k++) {
          const o = cars[k];
          if (o === c) continue;
          const rx = o.x - c.x, rz = o.z - c.z;
          const along = rx * fx + rz * fz;
          if (along <= 0 || along > 14) continue;
          if (Math.abs(-rx * fz + rz * fx) > (o.wid + c.wid) / 2 + 0.2) continue;
          // only those going my way: crossing traffic is held by the lights
          const dot = Math.sin(o.heading) * fx + Math.cos(o.heading) * fz;
          if (dot < 0.3) continue;
          const g = along - (o.len + c.len) / 2;
          if (g < gap) gap = g;
        }
        const vt = tn.move.kind === 'straight' ? c.vmax : Math.min(c.vmax, c.bus ? 4.2 : 5.6);
        const want = Math.min(vt, gap <= 0.4 ? 0 : Math.sqrt(2 * 3.4 * Math.max(0, gap - 1.2)));
        if (want < c.v) c.v = Math.max(want, c.v - 9.5 * dt); else c.v = Math.min(want, c.v + 2.4 * dt);
        tn.u += (c.v * dt) / tn.len;
        const u = Math.min(1, tn.u);
        const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), d = u * u;
        const nx = a * tn.x0 + b * tn.cx + d * tn.x1;
        const nz = a * tn.z0 + b * tn.cz + d * tn.z1;
        const tx = 2 * (1 - u) * (tn.cx - tn.x0) + 2 * u * (tn.x1 - tn.cx);
        const tz = 2 * (1 - u) * (tn.cz - tn.z0) + 2 * u * (tn.z1 - tn.cz);
        c.x = nx; c.z = nz;
        if (Math.abs(tx) + Math.abs(tz) > 1e-4) c.heading = Math.atan2(tx, tz);
        if (tn.u >= 1) {
          c.seg = tn.move.seg; c.dir = tn.move.dir; c.lane = tn.lane; c.plan = tn.after;
          c.s = (c.dir > 0 ? c.seg.s0 : c.seg.s1) + (tn.u - 1) * tn.len * c.dir;
          c.heading = lanePoint(this.city, c.seg, c.dir, c.lane, c.s, this.tmp).heading;
          if (tn.locked) this.release(c);
          c.turn = null;
        }
      }

      // gridlock: out of sight the car goes elsewhere, in sight it squeezes through after a while
      if (c.jam >= 9) { c.jam += dt; if (c.jam > 13) c.jam = 0; else if (dp > 85) { this.respawn(c, px, pz, 110, TRAFFIC.radius); continue; } }
      else if (c.v < 0.3 && !blockedByPlayer && !inWay && !atRed(this.city, c, time)) c.jam += dt; else if (c.v > 2) c.jam = 0;
      // patience
      if (c.v < 0.3 && blockedByPlayer) {
        c.waited += dt;
        if (c.waited > 4 && time - c.honk > 5) { c.honk = time; this.honked = true; }
      } else c.waited = 0;
      // indicating before and through a turn, brake lamps when slowing or standing
      let k: Kind = 'straight';
      if (c.turn) k = c.turn.move.kind;
      else if (c.plan && c.plan.kind !== 'straight' && ((c.dir > 0 ? c.seg.s1 : c.seg.s0) - c.s) * c.dir < 45) k = c.plan.kind;
      this.lamps(c, time, k, c.v < 0.5 || c.v < v0 - 0.01);
      this.place(c);
    }
  }

  private lamps(c: AiCar, time: number, k: Kind | 'both', braking: boolean): void {
    const m = c.mesh as CarMesh & { indL?: THREE.Object3D; indR?: THREE.Object3D; brake?: THREE.Object3D };
    // each car blinks to its own beat
    const lit = k !== 'straight' && ((time + c.vmax * 0.37) * 1.4) % 1 < 0.5;
    if (m.indL) m.indL.visible = lit && k !== 'right';
    if (m.indR) m.indR.visible = lit && k !== 'left';
    if (m.brake) m.brake.visible = braking;
  }

  /** Is the strip to the left free for long enough to drive round something? */
  private clearToPass(c: AiCar, fx: number, fz: number, off: number, passLen: number): boolean {
    for (const o of this.cars) {
      if (o === c) continue;
      const rx = o.x - c.x, rz = o.z - c.z;
      const along = rx * fx + rz * fz;
      if (along < -50 || along > passLen + 90) continue;
      // back in my own lane there has to be room
      if (!o.turn && o.seg === c.seg && o.dir === c.dir && o.lane === c.lane) {
        const g = (o.s - c.s) * c.dir;
        if (g > 0 && g < passLen + c.len + 5) return false;
        continue;
      }
      const left = rx * fz - rz * fx;
      if (Math.abs(left - off) > (o.wid + c.wid) / 2 + 0.7) continue;
      const dot = Math.sin(o.heading) * fx + Math.cos(o.heading) * fz;
      if (dot < -0.4) {
        // coming towards me: it must not get here before I am back
        if (along > -3 && along < passLen + 16 + o.vmax * (passLen / 3.2 + 1.5)) return false;
      } else if (along > -9 && along < passLen + 8) return false;
    }
    return true;
  }

  /** Push the player out of other cars (`extra`: the ones that are not traffic). Returns the hardest contact. */
  collide(v: Vehicle, extra: AiCar[] = []): { impact: number; car: AiCar } | null {
    let best: { impact: number; car: AiCar } | null = null;
    for (const c of extra.length ? [...this.cars, ...extra] : this.cars) {
      const dx = c.x - v.x, dz = c.z - v.z;
      const reach = (c.len + v.spec.len) / 2 + 0.6;
      if (dx * dx + dz * dz > reach * reach) continue;
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
      const o = c.len * 0.31;
      for (let k = 0; k < 3; k++) {
        const d = this.discs[k];
        d.x = c.x + fx * o * (1 - k);
        d.z = c.z + fz * o * (1 - k);
        d.r = c.wid / 2;
      }
      const hit = v.hitDiscs(this.discs, fx * c.v, fz * c.v);
      if (hit) {
        if (hit.impact > 1.2) { c.hold = Math.max(c.hold, 2.5 + hit.impact * 0.4); c.v = 0; }
        if (!best || hit.impact > best.impact) best = { impact: hit.impact, car: c };
      }
    }
    return best;
  }

  /** In the garage the camera stands in the road: cars passing through it are not drawn. `r` 0 shows all. */
  hideNear(x: number, z: number, r: number): void {
    for (const c of this.cars) c.mesh.group.visible = r <= 0 || Math.hypot(c.x - x, c.z - z) > r;
  }

  /** Keep cars away from a spot (a filling station queue, a scene). */
  clearAround(x: number, z: number, r: number, px: number, pz: number): void {
    for (const c of this.cars) if (Math.hypot(c.x - x, c.z - z) < r) this.respawn(c, px, pz, 110, TRAFFIC.radius);
  }

  dispose(): void {
    for (const c of this.cars) this.scene.remove(c.mesh.group);
    this.cars.length = 0;
    this.locks.clear();
  }
}
