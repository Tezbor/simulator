// Other cars: they keep to their lane, stop at red, give way at small crossings and brake for
// whatever is in front of them, including the player.
import { RIG_DIMS, roundsOf } from '../engine/lorry';
import type * as THREE from 'three';
import { SERVICE, TRAFFIC_COLORS, TRAFFIC_MIX, buildCar, type CarDims, type CarLook, type CarMesh } from '../engine/cars';
import { driveOf, type Bang, type Car } from '../engine/dynamics';
import { pushOut, type Push, type Solid } from '../engine/solid';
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

/** what the lorries of the streets carry, and the colours of their cabs */
const HAULS = ['fargo', 'phones', 'osh', 'glass', 'melon'], CABS = [0xf1f1ec, 0x1d5bb0, 0xc4161f, 0x2b2f36, 0xd8a21c];
export interface Obstacle {
  x: number;
  z: number;
  r: number;
  /** parked or standing: the traffic may drive round it */
  still?: boolean;
  /** the trailer of this car, which does not get in its own way */
  own?: AiCar;
}

export interface AiCar {
  mesh: CarMesh;
  /** what it is, to build it anew when its own body has arrived */
  make?: { d: CarDims; look: CarLook };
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
  /** a long lorry with its trailer: keeps to the big streets */
  long?: boolean;
  /** the camera hangs over it: not drawn */
  under?: boolean;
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
  /** stands behind something that stands: the player, a parked car, or another car that is held up itself */
  held: boolean;
  // ---- after a crash: a body that slides until it stops, then drives back into its lane ----
  mass: number;
  /** nothing is left of it but a sheet of metal */
  flat?: boolean;
  vx: number;
  vz: number;
  w: number;
  loose: boolean;
  /** seconds it has stood still after sliding, and how long it means to stand */
  rest: number;
  upset: number;
  /** where the crash left it, seen from its place in the lane */
  ox: number;
  oz: number;
  oh: number;
  spin: number;
  steer: number;
  /** the horn's pitch */
  pitch: number;
}

export interface LanePoint { x: number; z: number; heading: number }
const pA: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
const pB: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
const wall: Push = { nx: 0, nz: 0, pen: 0 };
const turnTo = (a: number): number => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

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
  honkPitch = 1;
  honkAt = { x: 0, z: 0 };
  /** small crossings are taken in turns: a few cars from one street, then the next street */
  private locks = new Map<number, { cars: Set<AiCar>; seg: Segment; t: number }>();
  private tmp: LanePoint = { x: 0, z: 0, heading: 0 };
  private near: Nearby;
  private solids: Solid[] = [];
  /** a car that has just been driven into wall or car: for sound and dust */
  onSmash: ((x: number, z: number, hard: number) => void) | null = null;
  private rnd = Math.random;
  /** metres from which a car is drawn plainer */
  private far = 60;

  constructor(private scene: THREE.Scene, private city: City, quality: 'low' | 'medium' | 'high', px: number, pz: number) {
    this.near = new Nearby(city, TRAFFIC.radius, (s) => s.len > 16);
    const n = TRAFFIC.cars[quality];
    this.far = { low: 24, medium: 34, high: 70 }[quality];
    let buses = 0;
    for (let i = 0; i < n; i++) {
      let pickD = TRAFFIC_MIX[0];
      let r = this.rnd();
      for (const d of TRAFFIC_MIX) { if (r < d.w) { pickD = d; break; } r -= d.w; }
      // every town has a bus, except where drawing one costs too much
      if (i === 4 && !buses && quality !== 'low') pickD = TRAFFIC_MIX.find((q) => q.d.body === 'bus') ?? pickD;
      if (pickD.d.body === 'bus' && ++buses > 2) pickD = TRAFFIC_MIX[0];
      // and a long lorry, or two
      const long = quality !== 'low' && (i === 6 || (i === 13 && quality === 'high'));
      if (long) pickD = { w: 0, d: { ...RIG_DIMS, model: 'rig:' + HAULS[Math.floor(this.rnd() * HAULS.length)] } };
      const bus = pickD.d.body === 'bus' || long;
      const color = long ? CABS[Math.floor(this.rnd() * CABS.length)] : bus ? SERVICE.bus.look.color : pickD.taxi ? 0xf2c318 : TRAFFIC_COLORS[Math.floor(this.rnd() * TRAFFIC_COLORS.length)];
      const make = { d: pickD.d, look: { color, taxi: pickD.taxi } }, mesh = buildCar(make.d, make.look);
      scene.add(mesh.group);
      const car: AiCar = {
        mesh, make, len: pickD.d.len, wid: pickD.d.wid, seg: city.segs[0], dir: 1, lane: 0, s: 0, v: 0,
        vmax: bus ? 9.5 : 10.5 + this.rnd() * 4, x: 0, z: 0, heading: 0, plan: null, turn: null, hold: 0, waited: 0, honk: 0, bus, long, side: 0, passEnd: null, passOff: 0, passX: 0, passZ: 0, stuck: 0, gave: 0, jam: 0, held: false,
        mass: long ? 14_000 : bus ? 9000 : driveOf(pickD.d.model).mass, vx: 0, vz: 0, w: 0, loose: false, rest: 0, upset: 0, ox: 0, oz: 0, oh: 0, spin: 0, steer: 0, pitch: bus ? 0.72 : 0.88 + this.rnd() * 0.34,
      };
      this.cars.push(car);
      this.respawn(car, px, pz, 40, TRAFFIC.radius);
    }
  }

  // ---- choosing where to go ------------------------------------------------------------------

  /** What a car going `dir` along `seg` does at the far end. */
  private choose(seg: Segment, dir: number, long = false): Move | null {
    const n = dir > 0 ? seg.b : seg.a;
    let all = this.city.exits(seg, dir).filter((e) => e.kind !== 'uturn');
    // not into a street that leads nowhere, when there is another way
    const open = all.filter((e) => this.leadsOn(e.seg, e.dir));
    if (open.length) all = open;
    if (long) { const big = all.filter((e) => e.seg.road.cls <= 1); if (big.length) all = big; }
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
      // the road to the airport is for whoever flies
      if (seg === this.city.airport.seg && !this.leadsOn(seg, dir) && this.city.lanes(seg, -dir)) continue;
      if (car.long && (seg.road.cls > 1 || seg.len < 50) && tries < 34) continue;
      const plan = this.choose(seg, dir, car.long);
      const lane = this.laneFor(plan?.kind, seg, dir);
      lanePoint(this.city, seg, dir, lane, s, this.tmp);
      const d = Math.hypot(this.tmp.x - px, this.tmp.z - pz);
      if (d < rmin || d > rmax) continue;
      let free = true;
      for (const o of this.cars) {
        if (o !== car && Math.hypot(o.x - this.tmp.x, o.z - this.tmp.z) < (car.long || o.long ? 22 : 13)) { free = false; break; }
      }
      if (!free) continue;
      this.release(car);
      car.seg = seg; car.dir = dir; car.lane = lane; car.s = s; car.plan = plan; car.turn = null;
      car.x = this.tmp.x; car.z = this.tmp.z; car.heading = this.tmp.heading;
      car.v = car.vmax * 0.7; car.hold = 0; car.waited = 0; car.side = 0; car.passEnd = null; car.stuck = 0; car.gave = 0; car.jam = 0; car.held = false;
      if (car.loose || car.rest) car.mesh.mend?.();
      if (car.flat) { car.flat = false; car.mesh.chassis.scale.y = 1; car.mesh.chassis.position.y = 0; }
      car.loose = false; car.rest = 0; car.ox = car.oz = car.oh = 0; car.steer = 0;
      this.place(car, 0);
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

  private place(car: AiCar, dt: number): void {
    const g = car.mesh.group;
    g.position.set(car.x, 0, car.z);
    // the front wheels point where the car is going
    const by = dt > 0 ? turnTo(car.heading - g.rotation.y) : 0;
    g.rotation.y = car.heading;
    car.mesh.tow?.follow(dt);
    if (!car.mesh.pose || dt <= 0) return;
    const v = car.loose ? car.vx * Math.sin(car.heading) + car.vz * Math.cos(car.heading) : car.v;
    if (!car.loose) car.steer += (Math.max(-0.6, Math.min(0.6, Math.atan((by / dt) * car.mesh.wheelbase / Math.max(1.5, v)))) - car.steer) * Math.min(1, dt * 8);
    const roll = (v * dt) / (car.mesh.dims.wheelR || 0.3);
    if (Math.abs(roll) < 1e-5 && Math.abs(by) < 1e-5) return;
    car.spin += roll;
    car.mesh.pose(car.steer, car.spin, car.spin);
  }

  /** Knocked off its line: slides on its tyres, bounces off walls, comes to rest and shows its hazard lights. */
  private slideOn(c: AiCar, dt: number, time: number, dp: number): void {
    const n = Math.max(1, Math.ceil(dt * 90)), h = dt / n;
    for (let i = 0; i < n; i++) {
      const sf = Math.sin(c.heading), cf = Math.cos(c.heading);
      let f = c.vx * sf + c.vz * cf, l = c.vx * cf - c.vz * sf;
      const sp = Math.hypot(f, l);
      f -= Math.sign(f) * Math.min(Math.abs(f), 5 * h); l -= Math.sign(l) * Math.min(Math.abs(l), 7.4 * h);
      c.w *= Math.exp(-h * (sp > 1.5 ? 1.5 : 6));
      c.vx = f * sf + l * cf; c.vz = f * cf - l * sf;
      c.x += c.vx * h; c.z += c.vz * h; c.heading += c.w * h;
      this.city.collidersNear(c.x, c.z, this.solids);
      for (let k = -1; k <= 1; k++) for (const s of this.solids) {
        if (!pushOut(s, c.x + sf * k * c.len * 0.31, c.z + cf * k * c.len * 0.31, c.wid / 2, wall)) continue;
        c.x += wall.nx * wall.pen; c.z += wall.nz * wall.pen;
        const vn = c.vx * wall.nx + c.vz * wall.nz;
        if (vn < 0) {
          if (vn < -2.5) { this.onSmash?.(c.x, c.z, -vn); this.dentAt(c, c.x - wall.nx * c.wid * 0.5 + sf * k * c.len * 0.4, c.z - wall.nz * c.wid * 0.5 + cf * k * c.len * 0.4, wall.nx, wall.nz, Math.min(1, -vn / 13)); }
          c.vx -= wall.nx * vn * 1.2; c.vz -= wall.nz * vn * 1.2; c.w += k * vn * 0.12 * (wall.nx * cf - wall.nz * sf);
        }
      }
    }
    // a car it slides into is taken along
    if (Math.hypot(c.vx, c.vz) > 1.5) for (const o of this.cars) {
      if (o === c || Math.abs(o.x - c.x) + Math.abs(o.z - c.z) > 7) continue;
      const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz) || 1, reach = (o.wid + c.wid) / 2 + 0.55;
      if (d > reach) continue;
      const nx = dx / d, nz = dz / d;
      if (!o.loose) { o.vx = Math.sin(o.heading) * o.v; o.vz = Math.cos(o.heading) * o.v; o.w = 0; }
      const rel = (c.vx - o.vx) * nx + (c.vz - o.vz) * nz;
      if (rel < 1.2) continue;
      const j = (1.15 * rel) / (1 / c.mass + 1 / o.mass);
      c.vx -= (nx * j) / c.mass; c.vz -= (nz * j) / c.mass; o.vx += (nx * j) / o.mass; o.vz += (nz * j) / o.mass; o.w += (Math.random() - 0.5) * rel * 0.25;
      this.knock(o); this.onSmash?.((c.x + o.x) / 2, (c.z + o.z) / 2, rel);
      const k = Math.min(1, rel / 13);
      this.dentAt(o, c.x + nx * d * 0.5, c.z + nz * d * 0.5, nx, nz, k); this.dentAt(c, c.x + nx * d * 0.5, c.z + nz * d * 0.5, -nx, -nz, k);
    }
    c.v = 0;
    this.lamps(c, time, 'both', true);
    this.place(c, dt);
    if (Math.hypot(c.vx, c.vz) > 0.25 || Math.abs(c.w) > 0.12) return;
    c.vx = c.vz = c.w = 0;
    c.rest += dt;
    if (c.flat) { if (dp > 75) c.rest = 1e6; return; }
    if (c.rest < c.upset) return;
    // back to the lane, if it is near; otherwise the wreck waits until nobody looks
    const base = this.tmp;
    if (c.turn) { const u = Math.min(1, c.turn.u), a = (1 - u) * (1 - u), b = 2 * u * (1 - u), d = u * u, q = c.turn; base.x = a * q.x0 + b * q.cx + d * q.x1; base.z = a * q.z0 + b * q.cz + d * q.z1; base.heading = Math.atan2(2 * (1 - u) * (q.cx - q.x0) + 2 * u * (q.x1 - q.cx), 2 * (1 - u) * (q.cz - q.z0) + 2 * u * (q.z1 - q.cz)); }
    else {
      lanePoint(this.city, c.seg, c.dir, c.lane, c.s, base);
      const along = (c.x - base.x) * Math.sin(base.heading) + (c.z - base.z) * Math.cos(base.heading);
      c.s = Math.max(c.seg.s0, Math.min(c.seg.s1, c.s + along * c.dir));
      lanePoint(this.city, c.seg, c.dir, c.lane, c.s, base);
    }
    const oh = turnTo(c.heading - base.heading), off = Math.hypot(c.x - base.x, c.z - base.z);
    if (off < 6.5 && Math.abs(oh) < 1.35) { c.ox = c.x - base.x; c.oz = c.z - base.z; c.oh = oh; c.loose = false; c.v = 0; c.side = 0; c.passEnd = null; }
    else if (dp > 75) c.rest = 1e6;
  }

  private knock(c: AiCar): void {
    if (!c.loose) c.upset = 4 + Math.random() * 5;
    c.loose = true; c.rest = 0; c.v = 0;
    this.release(c);
  }

  /** Dent a car where the world point (x, z) touched it, pushed in along (nx, nz). */
  private dentAt(c: AiCar, x: number, z: number, nx: number, nz: number, k: number): void {
    if (!c.mesh.dent || k < 0.08) return;
    const sf = Math.sin(c.heading), cf = Math.cos(c.heading), rx = x - c.x, rz = z - c.z;
    const lx = Math.max(-c.wid / 2, Math.min(c.wid / 2, rx * cf - rz * sf)), lz = Math.max(-c.len / 2, Math.min(c.len / 2, rx * sf + rz * cf));
    c.mesh.dent(lx, 0.55, lz, nx * cf - nz * sf, nx * sf + nz * cf, k);
  }

  // ---- every frame ---------------------------------------------------------------------------

  /** where the player was a moment ago, and how fast he goes over the ground */
  private pl = { x: NaN, z: NaN, vx: 0, vz: 0, v: 0 };

  /** Is the player about to drive into this crossing, across the way of a car that heads (fx, fz) and means to turn or to cross? */
  private playerComes(c: AiCar, node: Node, fx: number, fz: number): boolean {
    const p = this.pl;
    if (p.v < 2.2 || !c.plan) return false;
    const dx = node.x - p.x, dz = node.z - p.z, d = Math.hypot(dx, dz), nears = (p.vx * dx + p.vz * dz) / (d || 1);
    const same = (p.vx * fx + p.vz * fz) / p.v;
    // still inside, whatever the lights say by now
    if (d < node.r + 1) return same < 0.7;
    if (nears < 2 || (d - node.r) / nears > 3.8) return false;
    // he goes the same way as this car, or comes towards it and only a left turn would cut him off
    return same > 0.7 ? false : same < -0.5 ? c.plan.kind === 'left' : !node.signal;
  }

  /** A car that is turning lets the player pass, unless it already stands in his way. */
  private cutsOff(c: AiCar): boolean {
    const p = this.pl, tn = c.turn;
    if (!tn || p.v < 2.2 || tn.u > 0.75) return false;
    const hx = p.vx / p.v, hz = p.vz / p.v, rx = c.x - p.x, rz = c.z - p.z;
    if (rx * hx + rz * hz < 0 || Math.abs(rx * hz - rz * hx) < 2.3) return false;
    for (let k = 1; k <= 9; k++) {
      const t = k * 0.32, u = tn.u + (Math.max(c.v, 3) * t) / tn.len;
      if (u > 1.15) return false;
      const w = 1 - u, x = w * w * tn.x0 + 2 * u * w * tn.cx + u * u * tn.x1, z = w * w * tn.z0 + 2 * u * w * tn.cz + u * u * tn.z1;
      if (Math.hypot(x - p.x - p.vx * t, z - p.z - p.vz * t) < 3.4) return true;
    }
    return false;
  }

  /** Some cars started out in the body of another model. One after the other they get their own, far enough away that nobody sees it. */
  private renewAt = 0; private renewT = 1;
  private renew(px: number, pz: number): void {
    const c = this.cars[this.renewAt = (this.renewAt + 1) % Math.max(1, this.cars.length)];
    if (!c?.make || c.loose || !c.mesh.better?.() || Math.hypot(c.x - px, c.z - pz) < 60) return;
    const old = c.mesh;
    this.scene.remove(old.group); old.free?.();
    c.mesh = buildCar(c.make.d, c.make.look);
    c.mesh.group.visible = old.group.visible;
    this.scene.add(c.mesh.group);
    this.place(c, 0);
  }

  update(dt: number, time: number, px: number, pz: number, obstacles: Obstacle[]): void {
    const cars = this.cars, pl = this.pl;
    if ((this.renewT -= dt) <= 0) { this.renewT = 0.2; this.renew(px, pz); }
    if (dt > 0) {
      const near = Math.hypot(px - pl.x, pz - pl.z) < 4;
      pl.vx = near ? (px - pl.x) / dt : 0; pl.vz = near ? (pz - pl.z) / dt : 0; pl.v = Math.hypot(pl.vx, pl.vz); pl.x = px; pl.z = pz;
    }
    this.honked = false;
    for (const [k, l] of this.locks) if (time - l.t > 14) this.locks.delete(k);
    // what a crash has left standing about is driven round
    for (const c of cars) if (c.mesh.tow) roundsOf(c.mesh.tow.tail, (x, z, r) => obstacles.push({ x, z, r, still: c.loose, own: c }));
    for (const c of cars) if (c.loose) obstacles.push({ x: c.x, z: c.z, r: c.len * 0.42, still: true });
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      const dp = Math.hypot(c.x - px, c.z - pz);
      if (dp > this.far + 4) c.mesh.far?.(true); else if (dp < this.far) c.mesh.far?.(false);
      if (c.loose) { this.slideOn(c, dt, time, dp); if (c.rest > 1e5) this.respawn(c, px, pz, 110, TRAFFIC.radius); continue; }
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
      let front: AiCar | null = null;
      let inWayAlong = 0;

      // things in the way: the player, people crossing, stopped service cars
      for (let k = 0; k < obstacles.length; k++) {
        const o = obstacles[k];
        if (o.own === c) continue;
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
          if (o === c || o.loose) continue;
          if (!o.turn) {
            if (o.seg !== c.seg || o.dir !== c.dir || o.lane !== c.lane) {
              // someone coming the other way round a parked car, on my side of the road
              if (o.side > 0.7 && c.passEnd === null) {
                const rx = o.x - c.x, rz = o.z - c.z;
                const along = rx * fx + rz * fz;
                if (along > 0 && along < 34 && Math.abs(-rx * fz + rz * fx) < (o.wid + c.wid) / 2 + 0.3 && along - (o.len + c.len) / 2 - 2 < gap) { gap = along - (o.len + c.len) / 2 - 2; inWay = null; blockedByPlayer = false; front = o; }
              }
              continue;
            }
            const g = (o.s - c.s) * c.dir;
            if (g > 0 && g - (o.len + c.len) / 2 < gap) { gap = g - (o.len + c.len) / 2; inWay = null; blockedByPlayer = false; front = o; }
          } else if (o.turn.u < 0.5 && Math.hypot(o.x - c.x, o.z - c.z) < toEnd + 9) {
            // just left my lane into the crossing
            const rx = o.x - c.x, rz = o.z - c.z;
            const along = rx * fx + rz * fz;
            if (along > 0 && Math.abs(-rx * fz + rz * fx) < 1.8 && along - (o.len + c.len) / 2 < gap) { gap = along - (o.len + c.len) / 2; inWay = null; blockedByPlayer = false; front = o; }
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
            stop = sig === 'r' || (sig === 'y' && toLine > c.v * 0.9) || (toLine < 12 && this.playerComes(c, node, fx, fz));
          } else if (toLine < 16 && !this.hasPriority(node, c.plan, c.seg)) {
            const l = this.locks.get(node.id);
            // only the first in line may claim the crossing
            const first = toLine <= gap + 1;
            if (!l) { if (first) this.locks.set(node.id, { cars: new Set([c]), seg: c.seg, t: time }); }
            else if (!l.cars.has(c)) { if (first && l.seg === c.seg && time - l.t < 6) l.cars.add(c); else stop = true; }
            // someone (the player) is standing in the crossing
            if (!stop && c.gave < 7 && (Math.hypot(px - node.x, pz - node.z) < node.r || this.playerComes(c, node, fx, fz))) stop = true;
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
          if (stop && toLine < gap) { gap = toLine; blockedByPlayer = false; inWay = null; front = null; }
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
        this.homing(c, dt);
        // left of the way the car is going is (fz, -fx)
        c.x = this.tmp.x + fz * c.side + c.ox; c.z = this.tmp.z - fx * c.side + c.oz;
        c.heading = this.tmp.heading + (sideV !== 0 ? Math.max(-0.5, Math.min(0.5, Math.atan2(sideV, Math.max(2.2, c.v)))) : 0) + c.oh;

        // into the crossing
        if ((end - c.s) * c.dir <= 0 && c.plan) {
          const m = c.plan;
          let after = this.choose(m.seg, m.dir, c.long);
          let lane2 = this.laneFor(after?.kind, m.seg, m.dir);
          const n1 = this.city.lanes(c.seg, c.dir), n2 = this.city.lanes(m.seg, m.dir);
          if (m.kind === 'straight' && n1 > 1 && n2 > 1) {
            // straight over an avenue crossing the car keeps its lane, so two abreast never merge into each other
            const keep = Math.min(c.lane, n2 - 1);
            const clash = (k: Kind | undefined) => (k === 'right' && keep !== n2 - 1) || (k === 'left' && keep !== 0);
            for (let n = 0; n < 4 && clash(after?.kind); n++) after = this.choose(m.seg, m.dir, c.long);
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
          c.side = 0; c.passEnd = null; c.ox = c.oz = 0;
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
          if (g < gap) { gap = g; blockedByPlayer = false; front = o; }
        }
        if (c.jam < 9 && this.cutsOff(c)) gap = 0;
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
        this.homing(c, dt);
        c.x = nx + c.ox; c.z = nz + c.oz;
        if (Math.abs(tx) + Math.abs(tz) > 1e-4) c.heading = Math.atan2(tx, tz) + c.oh;
        if (tn.u >= 1) {
          c.seg = tn.move.seg; c.dir = tn.move.dir; c.lane = tn.lane; c.plan = tn.after;
          c.s = (c.dir > 0 ? c.seg.s0 : c.seg.s1) + (tn.u - 1) * tn.len * c.dir;
          c.heading = lanePoint(this.city, c.seg, c.dir, c.lane, c.s, this.tmp).heading;
          if (tn.locked) this.release(c);
          c.turn = null;
        }
      }

      c.held = c.v < 0.5 && (blockedByPlayer || !!inWay || !!front?.held);
      // gridlock: out of sight the car goes elsewhere, in sight it squeezes through after a while
      if (c.jam >= 9) { c.jam += dt; if (c.jam > 13) c.jam = 0; else if (dp > 85) { this.respawn(c, px, pz, 110, TRAFFIC.radius); continue; } }
      else if (c.v < 0.3 && !c.held && !atRed(this.city, c, time)) c.jam += dt; else if (c.v > 2) c.jam = 0;
      // patience
      if (c.v < 0.3 && blockedByPlayer) {
        c.waited += dt;
        if (c.waited > 4 && time - c.honk > 5) { c.honk = time; this.honked = true; this.honkPitch = c.pitch; this.honkAt.x = c.x; this.honkAt.z = c.z; }
      } else c.waited = 0;
      // indicating before and through a turn, brake lamps when slowing or standing
      let k: Kind = 'straight';
      if (c.turn) k = c.turn.move.kind;
      else if (c.plan && c.plan.kind !== 'straight' && ((c.dir > 0 ? c.seg.s1 : c.seg.s0) - c.s) * c.dir < 45) k = c.plan.kind;
      this.lamps(c, time, k, c.v < 0.5 || c.v < v0 - 0.01);
      this.place(c, dt);
    }
  }

  /** Whatever a crash moved it by fades as the car drives on. */
  private homing(c: AiCar, dt: number): void {
    if (!c.ox && !c.oz && !c.oh) return;
    const k = Math.exp((-c.v * dt) / 5), q = Math.exp((-c.v * dt) / 3.2);
    c.ox *= k; c.oz *= k; c.oh *= q;
    if (Math.abs(c.ox) + Math.abs(c.oz) + Math.abs(c.oh) < 0.02) c.ox = c.oz = c.oh = 0;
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

  /** The player meets other cars (`extra`: the ones that stand at the pumps). Both are pushed; returns the hardest contact. */
  collide(v: Car, extra: AiCar[] = []): { hit: Bang; car: AiCar } | null {
    let best: { hit: Bang; car: AiCar } | null = null;
    const n = this.cars.length;
    for (let i = 0; i < n + extra.length; i++) {
      const own = i < n, c = own ? this.cars[i] : extra[i - n];
      if (c.flat) continue;
      const dx = c.x - v.x, dz = c.z - v.z, reach = (c.len + v.spec.len) / 2 + 0.6;
      if (dx * dx + dz * dz > reach * reach) continue;
      const x0 = c.x, z0 = c.z, m0 = c.mass;
      if (!c.loose) { c.vx = own ? Math.sin(c.heading) * c.v : 0; c.vz = own ? Math.cos(c.heading) * c.v : 0; c.w = 0; }
      if (!own) c.mass = 40_000;
      const hit = v.hitCar(c);
      c.mass = m0;
      if (!hit) continue;
      const hard = own && (c.loose || hit.gave > 0.8 || hit.impact > 1.6);
      if (hard) this.knock(c); else { c.x = x0; c.z = z0; }
      if (hit.impact > 1.2) this.dentAt(c, hit.px, hit.pz, -hit.nx, -hit.nz, Math.min(1, hit.impact / 14));
      if (!best || hit.impact > best.hit.impact) best = { hit: { ...hit }, car: c };
    }
    return best;
  }

  /** A patrol car in a hurry pushes other cars aside, and pays for it with speed. */
  brushed(b: AiCar): void {
    const sf = Math.sin(b.heading), cf = Math.cos(b.heading);
    for (const o of this.cars) {
      const dx = o.x - b.x, dz = o.z - b.z;
      if (Math.abs(dx) + Math.abs(dz) > 9) continue;
      const of = Math.sin(o.heading), oc = Math.cos(o.heading), rb = b.wid / 2, ro = o.wid / 2;
      let deep = 0, nx = 0, nz = 0, px = 0, pz = 0;
      for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) {
        const bx = b.x + sf * i * b.len * 0.31, bz = b.z + cf * i * b.len * 0.31, ex = o.x + of * k * (o.len / 2 - ro), ez = o.z + oc * k * (o.len / 2 - ro);
        const qx = ex - bx, qz = ez - bz, d = Math.hypot(qx, qz) || 0.01, p = rb + ro - d;
        if (p > deep) { deep = p; nx = qx / d; nz = qz / d; px = bx + nx * rb; pz = bz + nz * rb; }
      }
      if (deep <= 0) continue;
      if (!o.loose) { o.vx = of * o.v; o.vz = oc * o.v; o.w = 0; }
      const rel = (b.vx - o.vx) * nx + (b.vz - o.vz) * nz;
      const share = o.mass / (o.mass + b.mass);
      b.x -= nx * deep * share; b.z -= nz * deep * share;
      if (rel < 0.8) continue;
      const j = (1.2 * rel) / (1 / b.mass + 1 / o.mass);
      b.vx -= (nx * j) / b.mass * 0.6; b.vz -= (nz * j) / b.mass * 0.6; o.vx += (nx * j) / o.mass; o.vz += (nz * j) / o.mass;
      const ax = px - o.x, az = pz - o.z;
      o.w += Math.max(-1.6, Math.min(1.6, (az * nx - ax * nz) * rel * 0.12));
      this.knock(o); this.onSmash?.(px, pz, rel);
      const k = Math.min(1, rel / 13);
      this.dentAt(o, px, pz, nx, nz, k); this.dentAt(b, px, pz, -nx, -nz, k);
    }
  }

  /** The player sounds the horn: whoever dawdles in front gets a move on, and one in three hoots back. */
  hoot(x: number, z: number, heading: number): void {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    for (const c of this.cars) {
      const dx = c.x - x, dz = c.z - z, along = dx * fx + dz * fz;
      if (along < 0 || along > 30 || Math.abs(dx * fz - dz * fx) > 4) continue;
      if (c.jam > 0 || c.gave > 0) c.gave = 9;
      if (this.rnd() < 0.33) { this.honked = true; this.honkPitch = c.pitch; this.honkAt.x = c.x; this.honkAt.z = c.z; }
      return;
    }
  }

  /** Somebody put a foot or a stone into it, at a point of the world. */
  dent(c: AiCar, x: number, z: number, k: number): void {
    const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz) || 1;
    this.dentAt(c, x, z, dx / d, dz / d, k);
  }
  /** Somebody else needs the place: off with it to another street. */
  away(c: AiCar): void { this.respawn(c, c.x, c.z, 90, TRAFFIC.radius); }
  /** Somebody has got in and driven off: it comes back as another car of the town, now or as soon as there is room for one. */
  gone(c: AiCar): void {
    const x = c.x, z = c.z;
    this.away(c);
    if (Math.hypot(c.x - x, c.z - z) > 30) return;
    this.release(c);
    c.loose = true; c.rest = 2e5; c.vx = c.vz = c.w = 0; c.x = c.z = -9e4; c.turn = null;
    c.mesh.group.position.set(c.x, 0, c.z);
  }

  /** A tank went over it, or a shell went into it. It lies there until nobody looks. */
  squash(c: AiCar, vx = 0, vz = 0): void {
    if (c.flat) return;
    if (!c.loose) { c.vx = Math.sin(c.heading) * c.v; c.vz = Math.cos(c.heading) * c.v; }
    this.knock(c);
    c.flat = true; c.vx = c.vx * 0.3 + vx; c.vz = c.vz * 0.3 + vz; c.w += (Math.random() - 0.5) * 3;
    for (const [lx, lz, nx, nz] of [[0, 1, 0, -1], [0, -1, 0, 1], [1, 0, -1, 0], [-1, 0, 1, 0]]) c.mesh.dent?.((lx * c.wid) / 2, 0.55, (lz * c.len) / 2, nx, nz, 0.9);
    c.mesh.chassis.scale.y = 0.42;
  }
  /** This one hoots back. */
  answer(c: AiCar): void { this.honked = true; this.honkPitch = c.pitch; this.honkAt.x = c.x; this.honkAt.z = c.z; }

  /** What the other driver has to say about it. */
  scold(c: AiCar, say: (x: number, z: number, key: string) => void): void { say(c.x, c.z, 'c.hit.' + (1 + Math.floor(this.rnd() * 8))); }

  /** The nearest moving cars as an ear at (x, z) hears them. */
  heard(x: number, z: number, vx: number, vz: number, out: { id: object; s: { dx: number; dz: number; vx: number; vz: number; v: number; big: boolean } }[]): void {
    out.length = 0;
    for (const c of this.cars) {
      const dx = c.x - x, dz = c.z - z, d = dx * dx + dz * dz;
      if (d > 48 * 48 || c.loose) continue;
      let i = out.length;
      while (i > 0 && out[i - 1].s.dx ** 2 + out[i - 1].s.dz ** 2 > d) i--;
      if (i >= 4) continue;
      out.splice(i, 0, { id: c, s: { dx, dz, vx: Math.sin(c.heading) * c.v - vx, vz: Math.cos(c.heading) * c.v - vz, v: c.v, big: c.bus } });
      if (out.length > 4) out.length = 4;
    }
  }

  /** Whoever stops right behind him would fill half the picture with a roof: while the camera hangs over a car, that
   *  car is not drawn. It comes up from behind the camera, so nobody sees it go. */
  under(x: number, y: number, z: number): void {
    for (const c of this.cars) {
      const dx = x - c.x, dz = z - c.z, fx = Math.sin(c.heading), fz = Math.cos(c.heading);
      const over = y < 6 && Math.abs(dx * fx + dz * fz) < c.len / 2 + 0.3 && Math.abs(dz * fx - dx * fz) < c.wid / 2 + 0.45;
      if (over !== !!c.under) { c.under = over; c.mesh.group.visible = !over; }
    }
  }

  /** In the garage the camera stands in the road: cars passing through it are not drawn. `r` 0 shows all. */
  hideNear(x: number, z: number, r: number): void {
    for (const c of this.cars) { c.under = false; c.mesh.group.visible = r <= 0 || Math.hypot(c.x - x, c.z - z) > r; }
  }

  /** Keep cars away from a spot (a filling station queue, a scene). */
  clearAround(x: number, z: number, r: number, px: number, pz: number): void {
    for (const c of this.cars) if (Math.hypot(c.x - x, c.z - z) < r) this.respawn(c, px, pz, 110, TRAFFIC.radius);
  }

  dispose(): void {
    for (const c of this.cars) { this.scene.remove(c.mesh.group); c.mesh.free?.(); }
    this.cars.length = 0;
    this.locks.clear();
  }
}
