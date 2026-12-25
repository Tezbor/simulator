// 102 (YPX, the traffic police), 103 (Tez yordam, the ambulance) and 101 (the fire service): their cars and crews.
// A patrol car follows the trail the player's car leaves, so it never drives through a house. Whom it is after,
// and why, is the business of chase.ts.
import * as THREE from 'three';
import { som, t } from '../shared/i18n';
import { setSirenVolume, sfx, startSiren, stopSiren } from '../shared/audio';
import { toast } from '../shared/ui';
import { SERVICE, buildCar, type CarMesh } from '../engine/cars';
import { FIREMAN_LOOK, MEDIC_LOOK, POLICE_LOOK, animatePerson, buildPerson, type Person } from '../engine/people';
import { blobTexture } from '../engine/textures';
import { CURB_H } from './citymesh';
import { CHASE, PRICES, RELIABILITY } from './config';
import { Chase, nailStrip } from './chase';
import { insideSolid, pushOut, type Push, type Solid } from '../engine/solid';
import type { Cause, Game } from './game';
import type { Action } from './hud';
import { LANE_W, type Pose } from './city';
import { planRoute } from './nav';
import { freshRun, hurtCar, pursue, type Run } from './patrol';
import type { AiCar, Obstacle } from './traffic';
import type { Bang, Car } from '../engine/dynamics';

type Kind = 'police' | 'ambulance' | 'fire';

export interface Walker {
  p: Person;
  x: number;
  z: number;
  tx: number;
  tz: number;
  done: boolean;
  /** metres a second; more than a walk when somebody runs away */
  speed: number;
  /** where to, when that moves */
  after: (() => Pt) | null;
  /** seconds he is out of action, lying down or only jumping back */
  down: number;
  dodge: boolean;
}

interface Pt { x: number; z: number }

export interface Unit {
  kind: Kind;
  mesh: CarMesh;
  x: number;
  z: number;
  heading: number;
  v: number;
  roll: number;
  /** a fixed path, or null to follow the player's trail */
  path: { x: number; z: number }[] | null;
  pi: number;
  stopAt: number;
  arrived: boolean;
  crew: Walker[];
  leaving: number;
  /** seconds left for the crew to get back in, and whether the car then drives off for good */
  boarding: number;
  off: boolean;
  replan: number;
  /** how sharply it is turning */
  bend: number;
  /** after a knock it stands for a moment */
  stun: number;
  /** has lost sight of him: slowly, looking left and right */
  search: boolean;
  /** the same car as something to run into */
  body: AiCar;
  /** what it is up to in a chase */
  run: Run;
}

const LOOKS = { police: POLICE_LOOK, ambulance: MEDIC_LOOK, fire: FIREMAN_LOOK };

export class Services {
  units: Unit[] = [];
  chase: Chase;
  private spare: Record<Kind, CarMesh[]> = { police: [], ambulance: [], fire: [] };
  private treating = false;
  private boxes: Solid[] = [];
  private wall: Push = { nx: 0, nz: 0, pen: 0 };
  private smoke: THREE.Sprite[] = [];
  private smokeMat: THREE.SpriteMaterial | null = null;
  private fireMat: THREE.SpriteMaterial | null = null;
  private burning = false;
  private siren: Kind | null = null;
  private sirenD = 150;
  private sirenV = 0;

  constructor(private g: Game) { this.chase = new Chase(g, this); }

  /** The player: his car, or himself on foot. */
  get me(): { x: number; z: number; heading: number; v: number; foot: boolean } {
    const f = this.g.foot, c = this.g.car;
    return f?.active ? { x: f.x, z: f.z, heading: f.heading, v: f.pace, foot: true } : { x: c.x, z: c.z, heading: c.heading, v: Math.abs(c.v), foot: false };
  }
  pullOver(key: string, fine: number, strike: boolean, crash = false): void { this.chase.pullOver(key, fine, strike, crash); }
  report(...a: Parameters<Chase['report']>): void { this.chase.report(...a); }
  /** Stars and sirens. */
  get hunted(): boolean { return this.chase.hunted; }

  // ---- cars with lights on the roof ----------------------------------------------------------

  spawn(kind: Kind, x: number, z: number, heading: number, path: { x: number; z: number }[] | null, stopAt = 9): Unit {
    const s = SERVICE[kind];
    // a car that has just left the stage may come back: building one takes a moment
    const mesh = this.spare[kind].pop() ?? buildCar(s.dims, s.look);
    mesh.mend?.();
    mesh.chassis.rotation.z = 0;
    this.g.world.scene.add(mesh.group);
    const u: Unit = { kind, mesh, x, z, heading, v: 0, roll: 0, path, pi: 0, stopAt, arrived: false, crew: [], leaving: 0, boarding: 0, off: false, replan: 0, bend: 0, stun: 0, search: false, run: freshRun(),
      body: { mesh, len: s.dims.len, wid: s.dims.wid, mass: 1900, x, z, heading, v: 0, vx: 0, vz: 0, w: 0, loose: false, bus: true, hold: 0 } as unknown as AiCar };
    mesh.group.position.set(x, 0, z);
    mesh.group.rotation.y = heading;
    this.units.push(u);
    if (!this.siren) { this.siren = kind; startSiren(kind); }
    return u;
  }

  /** A unit that comes by road from a few streets away. */
  dispatch(kind: Kind, side: number, stopAt = 9): Unit {
    const g = this.g;
    const c = this.me;
    // start at a crossing roughly 150 m off, in a different direction for each unit
    const ang = c.heading + side;
    const wx = c.x + Math.sin(ang) * 150, wz = c.z + Math.cos(ang) * 150;
    let best = { x: wx, z: wz };
    let pts: Pt[] = [];
    let bd = Infinity;
    for (const n of g.city.nodes) {
      const dc = Math.hypot(n.x - c.x, n.z - c.z);
      if (!n.core || dc < 60 || dc > 300 || this.units.some((u) => Math.hypot(u.x - n.x, u.z - n.z) < 25)) continue;
      // what counts is the way by road: with one-way streets a near crossing can be far
      const r = planRoute(g.city, n.x, n.z, 0, { x: c.x, z: c.z });
      if (r.pts.length < 3) continue;
      const d = Math.abs(r.total - 150) * (r.total < 90 ? 3 : 1) + Math.hypot(n.x - wx, n.z - wz) * 0.15;
      if (d < bd) { bd = d; best = n; pts = r.pts; }
    }
    // a long way: join it 170 m before the end
    let left = 170, i = pts.length - 1;
    while (i > 0 && left > 0) { left -= Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); i--; }
    if (left < 0) {
      const a = pts[i], b = pts[i + 1], k = -left / Math.hypot(b.x - a.x, b.z - a.z);
      pts = [{ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }, ...pts.slice(i + 1)];
      best = pts[0];
    }
    pts = this.keepRight(pts);
    if (!pts.length) pts = [best];
    const p0 = pts[0], p1 = pts[1] ?? p0;
    return this.spawn(kind, p0.x, p0.z, Math.atan2(p1.x - p0.x, p1.z - p0.z), pts, stopAt);
  }

  /** Moves a line along the middle of the street into the lane on the right. */
  keepRight(pts: Pt[]): Pt[] {
    const out: Pt[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l < 0.5) continue;
      const tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
      for (let s = 0; s < l; s += 6) {
        const x = a.x + tx * s, z = a.z + tz * s;
        const seg = this.g.city.locate(x, z).seg;
        const off = seg && seg.r > 0 ? LANE_W / 2 : 0;
        out.push({ x: x - tz * off, z: z + tx * off });
      }
    }
    if (pts.length) out.push(pts[pts.length - 1]);
    return out;
  }

  /** The way off after the job: past the courier's car, then on along the streets. */
  private wayOut(u: Unit): Pt[] {
    const g = this.g, city = g.city, c = g.car;
    const pose: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
    const out: Pt[] = [];
    const loc = city.locate(u.x, u.z);
    const n = loc.seg ? { seg: loc.seg, s: loc.s ?? 0 } : city.nearestSeg(u.x, u.z);
    let seg = n.seg, s = n.s;
    city.pose(seg, s, pose);
    let dir: 1 | -1 = seg.r === 0 || pose.tx * Math.sin(u.heading) + pose.tz * Math.cos(u.heading) >= 0 ? 1 : -1;
    for (let gone = 6; gone < 170; gone += 4) {
      s += dir * (out.length ? 4 : 6);
      if (dir > 0 ? s > seg.len : s < 0) {
        const e = city.exits(seg, dir).filter((q) => q.seg.open && q.kind !== 'uturn').sort((a, b) => Math.abs(a.angle) - Math.abs(b.angle))[0];
        if (!e) break;
        seg = e.seg; dir = e.dir;
        s = dir > 0 ? 0 : seg.len;
      }
      city.pose(seg, s, pose);
      const tx = pose.tx * dir, tz = pose.tz * dir;
      let off = seg.r > 0 ? LANE_W / 2 : 0;
      // room for the car that stands at the kerb
      const al = (c.x - pose.x) * tx + (c.z - pose.z) * tz, lat = -(c.x - pose.x) * tz + (c.z - pose.z) * tx;
      if (Math.abs(al) < 9 && Math.abs(lat - off) < 3) off = lat - 3;
      out.push({ x: pose.x - tz * off, z: pose.z + tx * off });
    }
    return out;
  }

  /** The crew walks back and gets in, then the car drives off. */
  sendOff(u: Unit): void {
    u.path = this.wayOut(u);
    u.pi = 0;
    this.board(u, 7);
    u.off = true;
  }
  /** Everybody back into the car, within `sec` seconds. */
  board(u: Unit, sec: number): void {
    u.boarding = sec; u.off = false;
    for (const w of u.crew) { w.after = null; w.speed = sec < 6 ? CHASE.copRun : 2.1; w.tx = u.x + Math.cos(u.heading) * 1.3; w.tz = u.z - Math.sin(u.heading) * 1.3; w.done = false; if (w.down <= 0) w.p.pose = 'idle'; }
  }
  /** No more siren than cars that need one. */
  quiet(): void { if (this.siren && !this.units.some((u) => !u.leaving && !u.off)) { stopSiren(); this.siren = null; } }

  /** Puts a car that could not get through on the street behind the courier. */
  bring(u: Unit, back: number): void {
    const g = this.g, c = this.me;
    let p: Pt = { x: c.x - Math.sin(c.heading) * back, z: c.z - Math.cos(c.heading) * back };
    if (c.foot) {
      // on foot there is no trail: the nearest piece of street will do
      const n = g.city.nearestSeg(c.x, c.z), q = g.city.pose(n.seg, Math.max(4, Math.min(n.seg.len - 4, n.s + (n.s > n.seg.len / 2 ? -back : back))), { x: 0, z: 0, tx: 0, tz: 0 });
      u.x = q.x; u.z = q.z; u.v = 0; u.heading = Math.atan2(c.x - q.x, c.z - q.z); u.arrived = true;
      return;
    }
    let near: Pt = c;
    for (let i = g.trail.length - 1; i >= 0; i--) {
      const q = g.trail[i], d = Math.hypot(q.x - c.x, q.z - c.z);
      if (d >= back) {
        const dn = Math.hypot(near.x - c.x, near.z - c.z), k = d - dn > 0.01 ? (back - dn) / (d - dn) : 1;
        p = { x: near.x + (q.x - near.x) * k, z: near.z + (q.z - near.z) * k };
        break;
      }
      near = q;
    }
    u.x = p.x; u.z = p.z; u.v = 0;
    u.heading = Math.atan2(c.x - p.x, c.z - p.z);
    u.pi = (u.path ?? g.trail).length;
    u.arrived = true;
  }

  remove(u: Unit): void {
    this.g.world.scene.remove(u.mesh.group);
    if (this.spare[u.kind].length < 4) this.spare[u.kind].push(u.mesh);
    for (const w of u.crew) this.g.world.scene.remove(w.p.group);
    const i = this.units.indexOf(u);
    if (i >= 0) this.units.splice(i, 1);
    if (!this.units.length && this.siren) { stopSiren(); this.siren = null; }
  }

  crew(u: Unit, n: number, tx: number, tz: number): void {
    for (let k = 0; k < n; k++) {
      const p = buildPerson(LOOKS[u.kind]);
      const lx = Math.cos(u.heading), lz = -Math.sin(u.heading); // the car's left
      const w: Walker = { p, x: u.x + lx * (1.5 + k * 0.7), z: u.z + lz * (1.5 + k * 0.7), tx: tx + k * 0.8, tz: tz + k * 0.5, done: false, speed: 2.1, after: null, down: 0, dodge: false };
      p.group.position.set(w.x, 0, w.z);
      this.g.world.scene.add(p.group);
      u.crew.push(w);
    }
    sfx.door();
  }

  private moveUnit(u: Unit, dt: number): void {
    const g = this.g;
    const c = this.me, hunt = u.kind === 'police' && this.chase.hunted && !u.off && !u.leaving;
    if (c.foot && !u.path) u.path = [];
    const dCar = Math.hypot(c.x - u.x, c.z - u.z);
    const path = u.path ?? g.trail;
    if (u.boarding > 0) {
      u.boarding -= dt;
      if (u.boarding <= 0 || u.crew.every((w) => w.done)) {
        u.boarding = 0;
        if (u.crew.length) sfx.door();
        if (u.off) { for (const w of u.crew) w.p.group.visible = false; u.leaving = 11; } else { for (const w of u.crew) g.world.scene.remove(w.p.group); u.crew.length = 0; }
      }
    }
    if (hunt || u.run.post || u.run.out) { pursue(g, this, u, dt); this.walk(u, dt); return; }
    u.stun -= dt;
    // the courier drove on: follow
    if (u.path && !u.arrived && !u.leaving && dCar > u.stopAt) {
      const e = u.path[u.path.length - 1];
      u.replan -= dt;
      if (u.replan <= 0 && (!e || Math.hypot(e.x - c.x, e.z - c.z) > (c.foot ? 7 : 12))) {
        u.replan = 1.5;
        const r = planRoute(g.city, u.x, u.z, u.heading, { x: c.x, z: c.z });
        if (r.pts.length > 2) { u.path = this.keepRight(r.pts); u.pi = Math.min(1, u.path.length - 1); }
      }
    }
    let want = 0;
    if (u.boarding > 0 || u.stun > 0 || (u.crew.length && !u.leaving)) want = 0;
    else if (u.leaving > 0) want = u.pi < path.length ? 14 : 0;
    else if (dCar > u.stopAt + 0.5) want = Math.min(u.kind === 'police' ? 31 : 20, u.path ? 20 : Math.max(c.v + 7, 15), Math.sqrt(2 * 6 * Math.max(0, dCar - u.stopAt)));
    if (!u.path && u.pi >= path.length) want = Math.min(want, c.v);
    u.v += Math.max(-12 * dt, Math.min(5 * dt, want - u.v));
    if (u.v < 0.05) { u.v = 0; if (dCar <= u.stopAt + 2) u.arrived = true; }
    let step = u.v * dt, turn = 0;
    u.roll += step / (u.mesh.dims.wheelR || 0.3);
    while (step > 0 && u.pi < path.length) {
      const p = path[u.pi];
      const dx = p.x - u.x, dz = p.z - u.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.01) { u.pi++; continue; }
      let hd = Math.atan2(dx, dz) - u.heading;
      while (hd > Math.PI) hd -= Math.PI * 2;
      while (hd < -Math.PI) hd += Math.PI * 2;
      turn = hd;
      u.heading += hd * Math.min(1, dt * 7);
      if (d <= step) { u.x = p.x; u.z = p.z; step -= d; u.pi++; } else { u.x += (dx / d) * step; u.z += (dz / d) * step; step = 0; }
    }
    u.bend += (turn - u.bend) * Math.min(1, dt * 6);
    u.mesh.group.position.set(u.x, g.city.heightAt(u.x, u.z, CURB_H) * 0.6, u.z);
    u.mesh.group.rotation.y = u.heading;
    u.mesh.pose?.(Math.max(-0.5, Math.min(0.5, turn * 1.4)), u.roll, u.roll);
    const on = Math.floor(g.time * 5) % 2 === 0;
    if (u.mesh.barA) u.mesh.barA.visible = on;
    if (u.mesh.barB) u.mesh.barB.visible = !on;
    u.body.vx = Math.sin(u.heading) * u.v; u.body.vz = Math.cos(u.heading) * u.v; u.body.w = 0;
    this.walk(u, dt);
  }

  /** The people who came in it. */
  private walk(u: Unit, dt: number): void {
    const g = this.g, c = this.me;
    for (const w of u.crew) {
      let sp = 0;
      if (w.down > 0) {
        w.down -= dt;
        if (w.down <= 0) { w.p.pose = 'idle'; w.dodge = false; }
      } else {
        const to = w.after?.();
        if (to) { w.tx = to.x; w.tz = to.z; }
        const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz);
        if (d > (to ? 0.3 : 0.15)) {
          sp = w.speed;
          w.done = false;
          w.x += (dx / d) * sp * dt; w.z += (dz / d) * sp * dt;
          w.p.group.rotation.y = Math.atan2(dx, dz);
          if (to) for (const b of g.city.collidersNear(w.x, w.z, this.boxes)) if (pushOut(b, w.x, w.z, 0.32, this.wall)) { w.x += this.wall.nx * this.wall.pen; w.z += this.wall.nz * this.wall.pen; }
        } else if (!w.done) { w.done = true; w.p.group.rotation.y = Math.atan2(c.x - w.x, c.z - w.z); }
      }
      w.p.group.position.set(w.x, g.city.heightAt(w.x, w.z, CURB_H), w.z);
      animatePerson(w.p, dt, sp);
    }
  }

  // ---- a patrol as something solid, and officers as people ----------------------------------------------

  /** The player's car meets everything with a blue light: both give way as much as cars do. The hardest knock is returned. */
  meet(c: Car): { hit: Bang; unit: Unit } | null {
    let best: { hit: Bang; unit: Unit } | null = null;
    for (const u of this.units) {
      if (u.leaving) continue;
      const b = u.body, q = u.run;
      if (Math.abs(u.x - c.x) + Math.abs(u.z - c.z) > 9) continue;
      b.x = u.x; b.z = u.z; b.heading = u.heading;
      const px = c.wx, pz = c.wz, ox = b.vx, oz = b.vz, hit = c.hitCar(b);
      if (!hit) continue;
      if (!this.g.city.collidersNear(b.x, b.z, this.boxes).some((k) => insideSolid(k, b.x, b.z, 0.7))) { u.x = b.x; u.z = b.z; }
      if (u.kind !== 'police') { u.v *= 0.3; b.vx *= 0.3; b.vz *= 0.3; b.w = 0; if (hit.impact > 1.5) this.g.traffic.dent(b, hit.px, hit.pz, Math.min(1, hit.impact / 14)); }
      else if (hit.impact > 0.8) {
        // who ran into whom?
        const mine = -(px * hit.nx + pz * hit.nz), his = ox * hit.nx + oz * hit.nz;
        if (hit.impact > 1.5) this.g.traffic.dent(b, hit.px, hit.pz, Math.min(1, hit.impact / 14));
        q.shock = Math.max(q.shock, Math.min(1.4, hit.impact * (mine > his ? 0.13 : 0.05)));
        q.rest = Math.max(q.rest, 1.5 + Math.random());
        // his own car is built for it, up to a point
        if (hit.impact > 2) hurtCar(this.g, this, u, (hit.impact - 1.5) * (mine > his ? 5.5 : 2.2) * Math.min(1.7, (c.d.mass + 400) / 1900));
        // caught at the rear wheel a car goes round: no electronics can hold it
        if (his > mine && hit.lz < -0.25 * c.spec.len * 0.5 && Math.abs(hit.dx) > 0.6) c.loosen();
        if (mine > 2.4 && mine > his) this.chase.rammed(u, mine);
      }
      if (!best || hit.impact > best.hit.impact) best = { hit: { ...hit }, unit: u };
    }
    return best;
  }

  /** Officers standing about, for whoever wants to throw something. */
  crewSpots(): Walker[] { return this.units.filter((u) => u.kind === 'police' && !u.leaving).flatMap((u) => u.crew.filter((w) => w.down <= 0)); }
  /** Was there an officer in front of the fist? */
  cuff(x: number, z: number, heading: number, reach: number): boolean {
    for (const w of this.crewSpots()) {
      const dx = w.x - x, dz = w.z - z, d = Math.hypot(dx, dz);
      if (d > reach || dx * Math.sin(heading) + dz * Math.cos(heading) < d * 0.4) continue;
      this.chase.cuffed(w, 0.6);
      return true;
    }
    return false;
  }

  // ---- ambulance and fire --------------------------------------------------------------------

  /** A hard knock: the ambulance comes, has a look at the driver, and the clinic sends a bill. He may also say no, or be gone. */
  treat(): void {
    if (this.treating || this.g.mode === 'over') return;
    this.treating = true;
    const g = this.g, at = this.me;
    toast(t('c.amb.called'), 'bad', 3600);
    const u = this.dispatch('ambulance', 2.4, 10);
    // game time, not wall-clock time: nothing happens while another dialog is open
    void (async () => {
      const on = (): boolean => g.mode === 'drive' || g.mode === 'foot';
      const stands = (): boolean => { const m = this.me; return m.v < 1.2; };
      const gone = (): boolean => { const m = this.me; return Math.hypot(m.x - at.x, m.z - at.z) > CHASE.noThanks; };
      const no = (): void => { toast(t('c.amb.no'), 'info', 3600); this.sendOff(u); this.quiet(); this.treating = false; };
      let waited = 0;
      while (!(u.arrived && stands()) && waited < 22 && !gone()) { await g.wait(0.25); waited += 0.25; }
      // the traffic police finish with the driver first
      while (this.chase.on && !gone()) await g.wait(0.5);
      if (g.mode === 'over' || g.mode === 'menu') { this.treating = false; return; }
      if (gone() || !on()) { no(); return; }
      if (!u.arrived || Math.hypot(u.x - this.me.x, u.z - this.me.z) > 20) this.bring(u, 11);
      const c = g.car, m = this.me;
      this.crew(u, 2, m.foot ? m.x + 1 : c.x + c.fz * 1.5, m.foot ? m.z : c.z - c.fx * 1.5);
      for (let k = 0; k < 24 && !u.crew.every((w) => w.done) && !gone(); k++) await g.wait(0.25);
      if (gone() || !on() || !stands()) { no(); return; }
      const foot = g.foot.active;
      if (foot) g.foot.hold(true); else { g.setMode('scene'); c.v = 0; }
      const r = await g.choose(t('c.amb.title'), t('c.amb.ask', som(PRICES.hospital)), [{ label: t('c.amb.yes'), cls: 'btn btn-primary' }, { label: t('c.amb.nope'), cls: 'btn' }]);
      if (r === 0) { g.pay(-PRICES.hospital, 'other'); g.health = 100; g.addTime(40); toast(t('c.amb.done'), 'good', 3400); }
      if (foot) g.foot.hold(false); else if (g.mode === 'scene') g.setMode('drive');
      this.sendOff(u);
      this.quiet();
      this.treating = false;
    })();
  }

  /** The end of the shift, with whoever has to come. */
  sceneFor(cause: Cause): void {
    const g = this.g;
    g.hud.setAlert(null);
    this.chase.clear();
    const c = g.car;
    const send = (kind: Kind, side: number, crew: number, stopAt: number) => {
      const u = this.dispatch(kind, side, stopAt);
      const wait = () => {
        if (g.mode !== 'over') return;
        if (!u.arrived && Math.hypot(u.x - c.x, u.z - c.z) > stopAt + 6) { window.setTimeout(wait, 300); return; }
        this.crew(u, crew, c.x + (Math.random() - 0.5) * 3, c.z + (Math.random() - 0.5) * 3);
      };
      window.setTimeout(wait, 300);
    };
    if (cause === 'pedestrian') { send('ambulance', 0.8, 2, 11); send('police', -2.2, 1, 9); }
    else if (cause === 'injured' || cause === 'asleep') { send('ambulance', 0.8, 2, 10); send('police', -2.2, 1, 12); }
    else if (cause === 'wreck') { this.burn(); send('fire', 2.6, 2, 12); send('police', -1.2, 1, 14); }
    else if (!this.units.some((u) => u.kind === 'police')) send('police', 3.0, 1, 9);
  }

  /** What is seen only now and then: a fire engine, a cloud. Drawn once before the first drive, or the card would first have to learn how in the middle of it. */
  rare(): THREE.Object3D {
    const o = new THREE.Group();
    for (const k of ['fire', 'ambulance', 'police'] as const) { const s = SERVICE[k], m = buildCar(s.dims, s.look); m.group.position.x = k === 'fire' ? 4 : k === 'police' ? -4 : 0; o.add(m.group); }
    o.add(nailStrip(2));
    o.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: blobTexture(), color: 0x2a2a2a, transparent: true, opacity: 0.02, depthWrite: false })));
    return o;
  }

  private burn(): void {
    if (this.burning) return;
    this.burning = true;
    const tex = blobTexture();
    this.smokeMat = new THREE.SpriteMaterial({ map: tex, color: 0x2a2a2a, transparent: true, opacity: 0.7, depthWrite: false });
    this.fireMat = new THREE.SpriteMaterial({ map: tex, color: 0xff7a1a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Sprite(i < 7 ? this.smokeMat : this.fireMat);
      s.userData.k = i / 7;
      this.g.world.scene.add(s);
      this.smoke.push(s);
    }
  }

  // ---- every frame ---------------------------------------------------------------------------

  update(dt: number): void {
    const g = this.g;
    this.chase.update(dt);
    const me = this.me;
    let near = 999, loud: Unit | null = null;
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      this.moveUnit(u, dt);
      const du = Math.hypot(u.x - me.x, u.z - me.z);
      if (du < near) { near = du; loud = u; }
      if (u.leaving > 0) {
        u.leaving -= dt;
        if (u.leaving <= 0) this.remove(u);
      }
    }
    if (this.siren) {
      const closing = (this.sirenD - near) / Math.max(dt, 0.001);
      this.sirenV += (Math.max(-40, Math.min(40, closing)) - this.sirenV) * Math.min(1, dt * 3);
      this.sirenD = near;
      setSirenVolume(0.135 / (1 + near / 34) + 0.012, loud ? g.pan(loud.x, loud.z) : 0, this.sirenV, near);
    }
    if (this.burning) {
      const c = g.car;
      const hx = c.x + c.fx * c.spec.len * 0.3, hz = c.z + c.fz * c.spec.len * 0.3;
      for (const s of this.smoke) {
        const fire = s.material === this.fireMat;
        let k = (s.userData.k as number) + dt * (fire ? 1.6 : 0.42);
        if (k > 1) k -= 1;
        s.userData.k = k;
        if (fire) { const f = 1.1 + Math.sin(g.time * 23 + k * 9) * 0.25; s.position.set(hx, 1.1 + k * 0.3, hz); s.scale.set(f * 1.5, f * 1.7, 1); }
        else { s.position.set(hx + Math.sin(k * 5 + s.id) * 0.5 * k, 1.1 + k * 6, hz + Math.cos(k * 4 + s.id) * 0.5 * k); const sc = 1 + k * 4; s.scale.set(sc, sc, 1); (s.material as THREE.SpriteMaterial).opacity = 0.62; }
      }
    }
  }

  actions(_out: Action[]): void {
    // while the patrol wants the car to stop there is nothing else to do
    void _out;
  }

  blips(out: { x: number; z: number; col: string }[]): void {
    this.chase.marks(out);
    for (const u of this.units) out.push({ x: u.x, z: u.z, col: u.kind === 'police' ? '#3b82f6' : u.kind === 'ambulance' ? '#ffffff' : '#f97316' });
  }

  obstacles(out: Obstacle[]): void {
    for (const u of this.units) if (u.v < 3) out.push({ x: u.x, z: u.z, r: 2.2, still: u.v < 0.3 });
  }

  /** Followed, chased or talked to right now. */
  busy(): boolean {
    return this.chase.on;
  }

  clear(): void {
    for (const u of [...this.units]) this.remove(u);
    this.chase.clear();
    this.treating = false;
    for (const s of this.smoke) this.g.world.scene.remove(s);
    this.smoke.length = 0;
    this.smokeMat?.dispose();
    this.fireMat?.dispose();
    this.smokeMat = this.fireMat = null;
    this.burning = false;
    if (this.siren) { stopSiren(); this.siren = null; }
    this.g.hud.setAlert(null);
  }

  dispose(): void {
    this.clear();
  }
}
