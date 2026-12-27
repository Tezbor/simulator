// Cars that belong to somebody in a mission (missions.ts): a gang that rams the player, a thief who gets away, a rival on his
// way to the same door, a friend's lorry that has to arrive. They drive like the patrol cars (patrol.ts) and break like them.
import { crashSound } from '../shared/carsound';
import { t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { MODEL_DIMS, buildCar, type CarDims } from '../engine/cars';
import { animatePerson, buildPerson, randomLook, type Person, type PersonLook } from '../engine/people';
import type { Bang, Car } from '../engine/dynamics';
import { insideSolid, type Solid } from '../engine/solid';
import { lanePoint, type AiCar, type LanePoint, type Obstacle } from './traffic';
import { planRoute, walkRoute } from './nav';
import { freshRun, hurtCar, pursue, type Pack, type Prey, type Role } from './patrol';
import type { Game } from './game';
import type { Unit } from './services';

/** in the colours of a friend */
export const FRIEND = '#35c26a';
export type Does = 'hunt' | 'flee' | 'goal';
export interface Rider extends Unit {
  does: Does;
  /** m/s, and how many times more it takes than an ordinary car */
  top: number;
  tough: number;
  dest: { x: number; z: number } | null;
  /** whom it hunts, when that is not the player */
  after: Rider | null;
  /** has come to where it was going */
  home: boolean;
  look: PersonLook | null;
  /** goes at its own pace and minds nobody */
  calm: boolean;
  /** comes straight back when it is left behind */
  near: boolean;
  far: number;
  seeT: number;
  col: string;
}
interface Loose { p: Person; x: number; z: number; h: number; v: number; t: number }
export interface Make { model: string; color: number; does: Does; top?: number; tough?: number; look?: PersonLook | null; col?: string }

const LORRY: CarDims = { body: 'truck', len: 7.4, wid: 2.4, hgt: 2.9, wheelR: 0.5, model: 'truck' };
const ROLES: Role[] = ['tail', 'left', 'right', 'box'];
const boxes: Solid[] = [];
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

/** Nothing but air between two points? */
export function open(g: Game, ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
  for (let k = 4; k < d - 2; k += 4) { const x = ax + (dx * k) / d, z = az + (dz * k) / d; if (g.city.collidersNear(x, z, boxes).some((b) => insideSolid(b, x, z))) return false; }
  return true;
}
/** A place in a lane about `far` metres from a point, somewhere in the direction `a`. */
export function roadSpot(g: Game, x: number, z: number, far: number, a = Math.random() * 6.283): LanePoint {
  const out: LanePoint = { x, z, heading: 0 }, b = g.city.bounds;
  let best = Infinity;
  const got: LanePoint = { x, z, heading: 0 };
  for (let i = 0; i < 14; i++) {
    const w = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.42, qx = clamp(x + Math.sin(w) * far, b.x0 + 30, b.x1 - 30), qz = clamp(z + Math.cos(w) * far, b.z0 + 30, b.z1 - 30);
    const n = g.city.nearestSeg(qx, qz);
    if (n.seg.len < 26 || n.seg.road.cls > 2) continue;
    const dir = n.seg.f > 0 ? 1 : -1;
    lanePoint(g.city, n.seg, dir, Math.max(0, g.city.lanes(n.seg, dir) - 1), clamp(n.s, 10, n.seg.len - 10), got);
    const off = Math.abs(Math.hypot(got.x - x, got.z - z) - far) + i * 6;
    if (off < best) { best = off; Object.assign(out, got); }
  }
  return out;
}

export class Gang implements Pack {
  units: Rider[] = [];
  readonly stars = 3;
  trail: { x: number; z: number }[] = [];
  private cur!: Rider;
  private none: { x: number; z: number }[] = [];
  private loose: Loose[] = [];
  /** one of them can drive no more */
  onOut: (u: Rider) => void = () => undefined;

  constructor(private g: Game) {}

  // ---- what patrol.ts wants to know about the car it moves just now -------------------------------------

  get me(): Pack['me'] {
    const u = this.cur;
    if (u.does === 'hunt') return u.after ? { x: u.after.x, z: u.after.z, heading: u.after.heading, v: u.after.v, foot: false } : this.g.services.me;
    const d = u.dest ?? u;
    return { x: d.x, z: d.z, heading: 0, v: 0, foot: false };
  }
  get prey(): Prey { const a = this.cur.after; return a ? { x: a.x, z: a.z, wx: a.body.vx, wz: a.body.vz, fx: Math.sin(a.heading), fz: Math.cos(a.heading) } : this.g.car; }
  limit(u: Unit, d: number): number {
    const r = u as Rider, c = this.g.services.me;
    const p = Math.hypot(c.x - u.x, c.z - u.z);
    // the one being followed, and a friend's lorry, wait a little for whoever fell behind
    if (r.calm) return r.top * (p > 90 ? 0.35 : p > 65 ? 0.75 : 1);
    // whoever flees lets nobody fall behind for good, and a rival is never out of reach either
    if (r.does === 'flee') return r.top * (p > 110 ? 0.5 : p > 60 ? 0.78 : 1);
    if (r.does === 'goal') { const his = r.dest ? Math.hypot(c.x - r.dest.x, c.z - r.dest.z) : d; return r.top * clamp(1 - (his - d) / 320, 0.5, 1.1); }
    return r.top + clamp((d - 45) / 40, 0, 1) * 8;
  }
  keepRight(pts: { x: number; z: number }[]): { x: number; z: number }[] { return this.g.services.keepRight(pts); }
  wrecked(u: Unit): void {
    const r = u as Rider, g = this.g;
    sfx.tin(1);
    if (r.look !== null) this.jumpOut(u, r.look);
    if (Math.hypot(u.x - g.services.me.x, u.z - g.services.me.z) < 80) g.hud.bubble(u.x, 2.4, u.z, t('ms.out.' + (1 + Math.floor(Math.random() * 6))), 3200, 'b-angry');
    this.onOut(r);
  }

  // ---- coming and going ----------------------------------------------------------------------------------

  add(m: Make, at: { x: number; z: number; heading: number }): Rider {
    const g = this.g, d = m.model === 'truck' ? LORRY : (MODEL_DIMS as Record<string, CarDims>)[m.model] ?? MODEL_DIMS.cobalt;
    const mesh = buildCar(d, { color: m.color, brand: m.model === 'truck' ? 'fargo' : undefined });
    g.world.scene.add(mesh.group);
    mesh.group.position.set(at.x, 0, at.z);
    mesh.group.rotation.y = at.heading;
    const run = freshRun();
    run.role = ROLES[this.units.filter((u) => u.does === 'hunt').length % ROLES.length];
    run.sees = false;
    const u: Rider = {
      kind: 'gang', mesh, x: at.x, z: at.z, heading: at.heading, v: 0, roll: 0, path: null, pi: 0, stopAt: 9, arrived: false, crew: [], leaving: 0, boarding: 0, off: false, replan: 0, bend: 0, stun: 0, search: false, to: null, run,
      body: { mesh, len: d.len, wid: d.wid, mass: m.model === 'truck' ? 6000 : 1700, x: at.x, z: at.z, heading: at.heading, v: 0, vx: 0, vz: 0, w: 0, loose: false, bus: true, hold: 0 } as unknown as AiCar,
      does: m.does, top: m.top ?? 24, tough: m.tough ?? 1, dest: null, after: null, home: false, look: m.look === undefined ? randomLook(Math.random, { female: false, age: 'adult' }) : m.look, calm: false, near: false, far: 0, seeT: 0, col: m.col ?? '#ff3b30',
    };
    // the crowd in the street makes room
    for (const c of g.traffic.cars) if (Math.hypot(c.x - at.x, c.z - at.z) < 9) g.traffic.away(c);
    this.units.push(u);
    return u;
  }
  drop(u: Rider): void {
    const i = this.units.indexOf(u);
    if (i < 0) return;
    this.units.splice(i, 1);
    this.g.world.scene.remove(u.mesh.group);
    u.mesh.free?.();
  }
  clear(): void {
    for (const u of [...this.units]) this.drop(u);
    for (const l of this.loose) this.g.world.scene.remove(l.p.group);
    this.loose.length = 0;
    this.trail.length = 0;
  }
  /** Those who are still at it. */
  up(does?: Does): Rider[] { return this.units.filter((u) => !u.run.out && (!does || u.does === does)); }

  /** The driver climbs out and is off: nobody is ever hurt here. */
  jumpOut(at: { x: number; z: number; heading: number }, look: PersonLook = randomLook(Math.random, { female: false, age: 'adult' })): void {
    if (this.loose.length > 7) return;
    const p = buildPerson(look), h = at.heading + Math.PI / 2 + (Math.random() - 0.5), me = this.g.services.me;
    const x = at.x + Math.sin(h) * 1.6, z = at.z + Math.cos(h) * 1.6;
    this.g.world.scene.add(p.group);
    p.pose = 'fright';
    this.loose.push({ p, x, z, h: Math.atan2(x - me.x, z - me.z) + (Math.random() - 0.5) * 0.9, v: 0, t: 0 });
  }

  // ---- every frame -----------------------------------------------------------------------------------------

  update(dt: number): void {
    const g = this.g, me = g.services.me;
    for (const l of [...this.loose]) {
      l.t += dt;
      if (l.t > 0.7) { l.p.pose = 'hurry'; l.v = 4.8; }
      const nx = l.x + Math.sin(l.h) * l.v * dt, nz = l.z + Math.cos(l.h) * l.v * dt;
      if (g.city.collidersNear(nx, nz, boxes).some((b) => insideSolid(b, nx, nz, 0.4))) l.h += 1.3; else { l.x = nx; l.z = nz; }
      l.p.group.position.set(l.x, g.city.heightAt(l.x, l.z, 0.14), l.z);
      l.p.group.rotation.y = l.h;
      animatePerson(l.p, dt, l.v);
      if (l.t > 9 || (l.t > 3 && Math.hypot(l.x - me.x, l.z - me.z) > 70)) { g.world.scene.remove(l.p.group); this.loose.splice(this.loose.indexOf(l), 1); }
    }
    for (const u of this.units) {
      this.cur = u;
      const aim = this.me, d = Math.hypot(aim.x - u.x, aim.z - u.z);
      if (u.does === 'hunt') {
        u.seeT -= dt;
        if (u.seeT <= 0) { u.seeT = 0.25; u.run.sees = d < 13 || (d < 90 && open(g, u.x, u.z, aim.x, aim.z)); }
        this.trail = u.after ? this.none : g.trail;
        // lost for good: comes back into the picture behind him
        u.far = d > (u.near ? 110 : 150) && !u.run.out && !u.run.post ? u.far + dt : 0;
        if (u.far > 4) { const a = Math.atan2(-Math.sin(aim.heading), -Math.cos(aim.heading)), q = roadSpot(g, aim.x, aim.z, 85, a); this.put(u, q); }
      } else {
        this.trail = this.none;
        if (u.dest && !u.home && d < (u.does === 'goal' ? 16 : 30)) { if (u.does === 'goal') { u.home = true; u.run.post = true; } else this.onward(u); }
        if (u.does === 'flee' && !u.dest) this.onward(u);
        // stuck in a corner
        if (u.run.tries > 5 && !u.run.out) { u.run.tries = 0; if (Math.hypot(me.x - u.x, me.z - u.z) > 45) this.put(u, roadSpot(g, u.x, u.z, 30)); }
      }
      pursue(g, this, u, dt);
    }
  }
  private put(u: Rider, q: { x: number; z: number; heading: number }): void {
    u.x = u.body.x = q.x; u.z = u.body.z = q.z; u.heading = q.heading; u.body.vx = Math.sin(q.heading) * 12; u.body.vz = Math.cos(q.heading) * 12; u.body.w = 0;
    u.path = null; u.pi = 0; u.far = 0; u.run.tries = 0; u.run.back = 0; u.replan = 0;
  }
  /** The next corner to run to: away from him. */
  onward(u: Rider): void {
    const me = this.g.services.me, a = Math.atan2(u.x - me.x, u.z - me.z) + (Math.random() - 0.5) * 1.4;
    u.dest = roadSpot(this.g, u.x, u.z, 260, a);
    u.path = null; u.pi = 0;
  }
  /** Sends it somewhere for good. */
  send(u: Rider, to: { x: number; z: number }): void { u.dest = to; u.home = false; u.path = null; u.pi = 0; }

  /** The player's car against theirs. */
  meet(c: Car): Bang | null {
    let best: Bang | null = null;
    for (const u of this.units) {
      const b = u.body, q = u.run;
      if (Math.abs(u.x - c.x) + Math.abs(u.z - c.z) > 11) continue;
      b.x = u.x; b.z = u.z; b.heading = u.heading;
      const px = c.wx, pz = c.wz, ox = b.vx, oz = b.vz, hit = c.hitCar(b);
      if (!hit) continue;
      if (!this.g.city.collidersNear(b.x, b.z, boxes).some((k) => insideSolid(k, b.x, b.z, 0.7))) { u.x = b.x; u.z = b.z; }
      if (hit.impact > 0.8) {
        const mine = -(px * hit.nx + pz * hit.nz), his = ox * hit.nx + oz * hit.nz, heavy = Math.min(2.2, (c.d.mass + 500) / 1700);
        if (hit.impact > 1.5) this.g.traffic.dent(b, hit.px, hit.pz, Math.min(1, hit.impact / 13));
        q.shock = Math.max(q.shock, Math.min(1.3, hit.impact * (mine > his ? 0.12 : 0.04)));
        q.rest = Math.max(q.rest, 1.6 + Math.random());
        // a friend's lorry forgives him everything
        if (hit.impact > 1.6 && u.col !== FRIEND) hurtCar(this.g, this, u, ((hit.impact - 1) * (mine > his ? 7 : 3) * heavy) / u.tough);
      }
      if (!best || hit.impact > best.impact) best = { ...hit };
    }
    return best;
  }
  /** A shell went off here. */
  struck(x: number, z: number, r: number): number {
    let n = 0;
    for (const u of this.up()) {
      const dx = u.x - x, dz = u.z - z, d = Math.hypot(dx, dz) || 1;
      if (d > r || u.col === FRIEND) continue;
      u.body.vx += (dx / d) * 9; u.body.vz += (dz / d) * 9; u.body.w += (Math.random() - 0.5) * 7; u.run.shock = 1.2;
      hurtCar(this.g, this, u, 130 / u.tough);
      crashSound(0.8, this.g.pan(u.x, u.z));
      n++;
    }
    return n;
  }
  blips(out: { x: number; z: number; col: string }[]): void { for (const u of this.up()) out.push({ x: u.x, z: u.z, col: u.col }); }
  obstacles(out: Obstacle[]): void { for (const u of this.units) out.push({ x: u.x, z: u.z, r: u.body.len * 0.42, still: u.run.out || u.v < 0.5 }); }
}
/** Somebody who runs away on foot, along the pavements, and has to catch his breath now and then. */
export class Runaway {
  p: Person;
  heading = 0;
  v = 0;
  private path: { x: number; z: number }[] = [];
  private i = 0;
  private wind = 6;
  caught = false;
  constructor(private g: Game, look: PersonLook, public x: number, public z: number, private fast: number) {
    this.p = buildPerson(look);
    g.world.scene.add(this.p.group);
    this.update(0);
  }
  update(dt: number): void {
    const g = this.g, me = g.services.me;
    if (!this.caught) {
      if (this.i >= this.path.length) {
        const a = Math.atan2(this.x - me.x, this.z - me.z) + (Math.random() - 0.5) * 1.5, q = roadSpot(g, this.x, this.z, 140, a);
        this.path = walkRoute(g.city, this.x, this.z, this.heading, { x: q.x, z: q.z }).pts; this.i = Math.min(1, this.path.length - 1);
      }
      this.wind -= dt;
      if (this.wind < -1.7) this.wind = 4.5 + Math.random() * 2;
      const want = Math.hypot(me.x - this.x, me.z - this.z) > 45 ? 1.2 : this.wind > 0 ? this.fast : this.fast * 0.45, q = this.path[this.i];
      this.v += (want - this.v) * Math.min(1, dt * 5);
      if (q) {
        const dx = q.x - this.x, dz = q.z - this.z, d = Math.hypot(dx, dz);
        if (d < 0.7) this.i++;
        else { const h = Math.atan2(dx, dz); this.heading += Math.atan2(Math.sin(h - this.heading), Math.cos(h - this.heading)) * Math.min(1, dt * 9); this.x += (dx / d) * this.v * dt; this.z += (dz / d) * this.v * dt; }
      }
      this.p.pose = this.v > 2.6 ? 'hurry' : 'idle';
    } else this.v = 0;
    this.p.group.position.set(this.x, g.city.heightAt(this.x, this.z, 0.14), this.z);
    this.p.group.rotation.y = this.heading;
    animatePerson(this.p, dt, this.v);
  }
  dispose(): void { this.g.world.scene.remove(this.p.group); }
}
/** metres by road, or infinity when there is no way */
export const byRoad = (g: Game, x: number, z: number): number => { const c = g.car, r = planRoute(g.city, c.x, c.z, c.heading, { x, z }); return r.pts.length > 1 ? r.total : Infinity; };
