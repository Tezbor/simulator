// People on the pavements. They walk round their block, cross on green, step aside from a car
// on the pavement, and a few of them have something going on (a quarrel, a friend, a grumbler).
// Whoever is hit falls, gets up and has his own ideas: he runs, rings the police, or comes after the courier.
import * as THREE from 'three';
import { RISE, animatePerson, buildPerson, randomLook, type Person } from '../engine/people';
import { canvasTexture } from '../engine/geo';
import { allFolk, hasFolk } from '../engine/folk';
import type { Vehicle } from '../engine/vehicle';
import type { City, Node, Segment } from './city';
import { CURB_H } from './citymesh';
import { Nearby, besideLine, type LanePoint } from './traffic';
import { SIDEWALK, TRAFFIC } from './config';
import type { AiCar, Obstacle } from './traffic';
import { pushOut, type Push, type Solid } from '../engine/solid';

export type Role = 'none' | 'fight' | 'friend' | 'rude';
export type PedState = 'walk' | 'wait' | 'cross' | 'idle' | 'flee' | 'down' | 'busy' | 'dart' | 'chase';

export interface Ped {
  p: Person;
  /** made while only the first clothes were there: becomes somebody else the next time he walks out of sight */
  plain: boolean;
  x: number;
  z: number;
  y: number;
  heading: number;
  speed: number;
  /** the pavement walked: a street, which side of it (1 is the right of a→b), how far along, which way, and metres off the middle */
  seg: Segment;
  side: 1 | -1;
  s: number;
  dir: 1 | -1;
  jit: number;
  link: Link | null;
  state: PedState;
  t: number;
  // crossing
  tx: number;
  tz: number;
  role: Role;
  partner: Ped | null;
  mark: THREE.Sprite | null;
  /** already greeted, calmed or apologised to */
  done: boolean;
  /** where he is asked to come, and what he does there */
  spot: { x: number; z: number; pose: Person['pose']; t: number } | null;
  fx: number;
  fz: number;
  /** m/s across the road, away from any crossing */
  dash: number;
  /** where a run over the road ends; `rest`: on the strip in the middle */
  next: { seg: Segment; side: 1 | -1; s: number; rest: boolean } | null;
  /** seconds he still hurries */
  rush: number;
  /** how much of it he takes before he has had enough */
  hp: number;
  /** the last blow only made him stagger */
  reeled?: boolean;
  /** seconds to his next blow, to the moment it lands, and how many he has struck */
  atk: number;
  hitT: number;
  blows: number;
  /** the car he got out of, and whether he is on his way back to it */
  home: AiCar | null;
  back: boolean;
  /** seconds he stands still in the middle of the crossing and looks at a driver */
  halt: number;
}

/** From the end of one pavement to the end of another at the same crossing. */
interface Link {
  seg: Segment;
  side: 1 | -1;
  end: 0 | 1;
  /** streets that have to be crossed on the way; none means the pavement simply goes round the corner */
  over: Segment[];
}

const walkOff = (seg: Segment, side: number, jit: number) => side * (seg.road.half + SIDEWALK / 2 + jit);
/** People turn into the crossing on the zebra, not at the very corner. */
const endS = (seg: Segment, end: 0 | 1) => (end ? seg.len - Math.min(2.4, seg.len / 2) : Math.min(2.4, seg.len / 2));

let markTex: THREE.CanvasTexture | null = null;
let markMat: Record<string, THREE.SpriteMaterial> = {};

function markFor(kind: 'alert' | 'hello' | 'grr'): THREE.Sprite {
  if (!markTex) {
    markTex = canvasTexture(192, 64, (g) => {
      const draw = (i: number, bg: string, txt: string) => {
        g.fillStyle = bg;
        g.beginPath();
        g.arc(32 + i * 64, 30, 26, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.moveTo(22 + i * 64, 50); g.lineTo(32 + i * 64, 64); g.lineTo(42 + i * 64, 50);
        g.fill();
        g.fillStyle = '#fff';
        g.font = '900 38px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(txt, 32 + i * 64, 32);
      };
      draw(0, '#ed1f2b', '!');
      draw(1, '#1fae4b', '☺');
      draw(2, '#f5a300', '?');
    }, false);
  }
  if (!markMat[kind]) {
    const tex = markTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1 / 3, 1);
    tex.offset.set(kind === 'alert' ? 0 : kind === 'hello' ? 1 / 3 : 2 / 3, 0);
    markMat[kind] = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  }
  const s = new THREE.Sprite(markMat[kind]);
  s.scale.set(0.9, 0.9, 1);
  s.position.y = 2.6;
  s.renderOrder = 10;
  return s;
}

export class Peds {
  list: Ped[] = [];
  /** nobody goes out at this hour */
  away = false;
  private rnd = Math.random;
  private tmp: LanePoint = { x: 0, z: 0, heading: 0 };
  private near: Nearby;
  private links = new Map<number, Link[]>();
  private eventT = 6;
  /** the courier, while he is on foot */
  prey: { x: number; z: number; y: number; down: number } | null = null;
  /** back on his feet after a fall; and a blow that ought to land now */
  onUp: (p: Ped) => void = () => undefined;
  onStrike: (p: Ped) => void = () => undefined;
  private boxes: Solid[] = [];
  private wall: Push = { nx: 0, nz: 0, pen: 0 };

  constructor(private scene: THREE.Scene, private city: City, quality: 'low' | 'medium' | 'high', px: number, pz: number) {
    this.near = new Nearby(city, 150, (q) => q.len > 18 && (q.walkL || q.walkR));
    const n = TRAFFIC.peds[quality];
    for (let i = 0; i < n; i++) {
      const p = buildPerson(randomLook(this.rnd));
      scene.add(p.group);
      const ped: Ped = {
        p, plain: hasFolk() && !allFolk(), x: 0, z: 0, y: CURB_H, heading: 0, speed: 1.15 + this.rnd() * 0.5, seg: city.segs[0], side: 1, s: 0, dir: 1, jit: this.rnd() * 1.8 - 0.9, link: null, state: 'walk', t: 0,
        tx: 0, tz: 0, role: 'none', partner: null, mark: null, done: false, fx: 0, fz: 0, dash: 0, next: null,
        rush: 0, hp: 2, atk: 0, hitT: 0, blows: 0, home: null, back: false, halt: 0, spot: null,
      };
      this.list.push(ped);
      this.respawn(ped, px, pz, 12, 150);
    }
  }

  private setRole(ped: Ped, role: Role, partner: Ped | null = null): void {
    if (ped.mark) { ped.p.group.remove(ped.mark); ped.mark = null; }
    ped.role = role;
    ped.partner = partner;
    ped.done = false;
    if (role === 'fight') { ped.mark = markFor('alert'); ped.p.pose = 'angry'; ped.state = 'idle'; }
    else if (role === 'friend') { ped.mark = markFor('hello'); }
    else if (role === 'rude') { ped.mark = markFor('grr'); }
    else if (ped.p.pose !== 'idle') ped.p.pose = 'idle';
    if (ped.mark) ped.p.group.add(ped.mark);
  }

  clearRole(ped: Ped): void {
    this.setRole(ped, 'none');
    if (ped.state === 'idle' || ped.state === 'busy') ped.state = 'walk';
  }

  private respawn(ped: Ped, px: number, pz: number, rmin: number, rmax: number): void {
    if (ped.partner) { const o = ped.partner; this.setRole(o, 'none'); o.state = 'walk'; }
    this.setRole(ped, 'none');
    for (let tries = 0; tries < 30; tries++) {
      const seg = this.near.pick(px, pz, this.rnd);
      if (!seg) return;
      const side: 1 | -1 = !seg.walkL ? 1 : !seg.walkR ? -1 : this.rnd() < 0.5 ? 1 : -1;
      const at = 3 + this.rnd() * (seg.len - 6);
      const { x, z } = besideLine(this.city, seg, at, walkOff(seg, side, ped.jit), this.tmp);
      const d = Math.hypot(x - px, z - pz);
      if (d < rmin || d > rmax) continue;
      ped.seg = seg; ped.side = side; ped.s = at; ped.dir = this.rnd() < 0.5 ? 1 : -1; ped.link = null;
      ped.x = x; ped.z = z; ped.y = CURB_H; ped.state = 'walk'; ped.t = 0;
      ped.p.pose = 'idle';
      ped.rush = 0; ped.hp = 2; ped.blows = 0; ped.back = false; ped.fx = ped.fz = 0;
      if (ped.home) { ped.home.hold = 0.4; ped.home = null; }
      if (ped.plain && this.dressT <= 0 && allFolk()) this.redress(ped);
      return;
    }
  }
  /** seconds until the next one may be made anew: it takes a moment, so never two at once */
  private dressT = 0;
  private redress(ped: Ped): void {
    this.dressT = 0.6;
    const old = ped.p;
    this.scene.remove(old.group); old.folk?.dispose();
    ped.p = buildPerson(randomLook(this.rnd));
    ped.p.group.position.set(ped.x, ped.y, ped.z);
    this.scene.add(ped.p.group);
    ped.plain = false;
  }

  /** Now and then two people near the player start quarrelling, or a friend turns up. */
  private stage(px: number, pz: number): void {
    const free = this.list.filter((p) => p.role === 'none' && p.state === 'walk');
    const near = free.filter((p) => { const d = Math.hypot(p.x - px, p.z - pz); return d > 18 && d < 80; });
    if (!near.length) return;
    const fights = this.list.filter((p) => p.role === 'fight').length;
    const r = this.rnd();
    const a = near[Math.floor(this.rnd() * near.length)];
    if (r < 0.34 && fights === 0) {
      const b = free.find((p) => p !== a);
      if (!b) return;
      b.seg = a.seg; b.side = a.side; b.s = a.s; b.dir = a.dir; b.link = null;
      const hx = Math.sin(a.heading), hz = Math.cos(a.heading);
      b.x = a.x + hx * 1.15; b.z = a.z + hz * 1.15; b.y = a.y;
      this.setRole(a, 'fight', b);
      this.setRole(b, 'fight', a);
      b.mark && b.p.group.remove(b.mark);
      b.mark = null;
      a.heading = Math.atan2(b.x - a.x, b.z - a.z);
      b.heading = a.heading + Math.PI;
    } else if (r < 0.7) this.setRole(a, 'friend');
    else this.setRole(a, 'rude');
  }

  /** Ways on from the end of a pavement. Worked out once per corner. */
  private linksAt(seg: Segment, side: 1 | -1, end: 0 | 1): Link[] {
    const junction = end ? seg.b : seg.a;
    if (junction.vehicleOnly) return [];
    const key = seg.id * 4 + (side > 0 ? 2 : 0) + end;
    const known = this.links.get(key);
    if (known) return known;
    const out: Link[] = [];
    const { x, z } = besideLine(this.city, seg, endS(seg, end), walkOff(seg, side, 0), this.tmp);
    for (const m of junction.arms) for (const sd of [1, -1] as const) {
      if (!(sd > 0 ? m.seg.walkR : m.seg.walkL) || (m.seg === seg && sd === side)) continue;
      const q = besideLine(this.city, m.seg, endS(m.seg, m.end), walkOff(m.seg, sd, 0), this.tmp);
      const qx = q.x, qz = q.z, l = Math.hypot(qx - x, qz - z);
      if (l > 52) continue;
      const over: Segment[] = [];
      let inside = 0;
      const n = Math.ceil(l);
      for (let k = 0; k <= n; k++) {
        const loc = this.city.locate(x + ((qx - x) * k) / n, z + ((qz - z) * k) / n);
        if (loc.node) inside++;
        if (loc.seg && !over.includes(loc.seg)) over.push(loc.seg);
      }
      // through the middle of the crossing is no way to walk
      if (inside > 2) continue;
      out.push({ seg: m.seg, side: sd, end: m.end, over });
    }
    this.links.set(key, out);
    return out;
  }

  private linkEnd(ped: Ped, l: Link): void {
    const q = besideLine(this.city, l.seg, endS(l.seg, l.end), walkOff(l.seg, l.side, ped.jit), this.tmp);
    ped.tx = q.x; ped.tz = q.z;
  }

  /** At the end of the pavement: round the corner, over the road, or back. */
  private corner(ped: Ped, time: number): void {
    const end: 0 | 1 = ped.dir > 0 ? 1 : 0;
    const all = this.linksAt(ped.seg, ped.side, end);
    const free = all.filter((l) => !l.over.length), cross = ped.role === 'none' ? all.filter((l) => l.over.length) : [];
    const pickFrom = cross.length && (!free.length || this.rnd() < 0.4) ? cross : free;
    const l = pickFrom[Math.floor(this.rnd() * pickFrom.length)];
    if (!l) { ped.dir = ped.dir > 0 ? -1 : 1; return; }
    ped.link = l;
    this.linkEnd(ped, l);
    if (l.over.length) { ped.state = 'wait'; ped.t = time; }
  }

  /** Straight over the road from where he stands: no zebra, no light. */
  dart(ped: Ped, speed: number): void {
    const seg = ped.seg, far: 1 | -1 = ped.side > 0 ? -1 : 1, has = far > 0 ? seg.walkR : seg.walkL;
    ped.dash = speed; ped.link = null;
    // a road with a strip in the middle: that far first
    this.head(ped, { seg, side: far, s: ped.s, rest: !has });
  }
  private head(ped: Ped, n: NonNullable<Ped['next']>): void {
    const q = besideLine(this.city, n.seg, n.s, n.rest ? n.side * (n.seg.road.half + 0.9) : walkOff(n.seg, n.side, ped.jit), this.tmp);
    ped.tx = q.x; ped.tz = q.z; ped.next = n; ped.state = 'dart'; ped.p.pose = 'idle';
  }
  /** From the strip in the middle on to the other carriageway, or back when there is none. */
  private onward(ped: Ped): NonNullable<Ped['next']> {
    const a = this.city.pose(ped.seg, ped.s, { x: 0, z: 0, tx: 0, tz: 0 }), far = ped.side > 0 ? -1 : 1, nx = -a.tz * far, nz = a.tx * far;
    for (let d = 5; d < 46; d += 4) {
      const l = this.city.locate(ped.x + nx * d, ped.z + nz * d);
      if (!l.seg || l.seg === ped.seg || l.s === undefined || l.seg.road.cls > 3) continue;
      const b = this.city.pose(l.seg, l.s, { x: 0, z: 0, tx: 0, tz: 0 }), side: 1 | -1 = -b.tz * nx + b.tx * nz > 0 ? 1 : -1;
      if (Math.abs(a.tx * b.tx + a.tz * b.tz) > 0.9 && (side > 0 ? l.seg.walkR : l.seg.walkL)) return { seg: l.seg, side, s: l.s, rest: false };
    }
    return { seg: ped.seg, side: ped.side, s: ped.s, rest: false };
  }

  /** Brings somebody nobody is looking at to a pavement further up the street. */
  bring(seg: Segment, side: 1 | -1, s: number, px: number, pz: number, fx: number, fz: number): Ped | null {
    const free = this.list.find((p) => p.role === 'none' && p.state === 'walk' && (Math.hypot(p.x - px, p.z - pz) > 120 || (p.x - px) * fx + (p.z - pz) * fz < -12));
    if (!free) return null;
    const q = besideLine(this.city, seg, s, walkOff(seg, side, free.jit), this.tmp);
    free.seg = seg; free.side = side; free.s = s; free.link = null; free.x = q.x; free.z = q.z; free.y = CURB_H;
    return free;
  }

  // ---- people with a grievance ------------------------------------------------------------------------------

  /** Whoever is after the courier right now. */
  get after(): Ped | null { return this.list.find((p) => p.state === 'chase') ?? null; }

  /** Away from a point, along the pavement and not into the wall. */
  rush(ped: Ped, x: number, z: number, sec: number): void {
    if (ped.state === 'down' || ped.state === 'busy' || ped.state === 'cross' || ped.state === 'dart') { ped.rush = sec; return; }
    if (ped.role !== 'none') this.clearRole(ped);
    const a = this.city.pose(ped.seg, ped.s, { x: 0, z: 0, tx: 0, tz: 0 });
    ped.dir = a.tx * (ped.x - x) + a.tz * (ped.z - z) >= 0 ? 1 : -1;
    ped.link = null; ped.state = 'walk'; ped.p.pose = 'idle'; ped.rush = sec;
  }
  /** Stands and looks at the courier: with a telephone, or with his opinion. */
  watch(ped: Ped, pose: Person['pose'], sec: number): void {
    if (ped.role !== 'none') this.clearRole(ped);
    ped.state = 'idle'; ped.p.pose = pose; ped.t = sec; ped.rush = 0;
    const q = this.prey;
    if (q) ped.heading = Math.atan2(q.x - ped.x, q.z - ped.z);
  }
  hold(ped: Ped, pose: Person['pose']): void { if (ped.role !== 'none') this.clearRole(ped); ped.state = 'busy'; ped.p.pose = pose; }
  /** The same, but he walks over to a place first; back on his way with `release`. */
  come(ped: Ped, x: number, z: number, pose: Person['pose']): void { this.hold(ped, 'idle'); ped.spot = { x, z, pose, t: 6 }; }
  release(ped: Ped): void { ped.spot = null; if (ped.state !== 'busy') return; ped.state = 'walk'; ped.p.pose = 'idle'; ped.rush = 0; }
  chase(ped: Ped, sec: number): void {
    if (ped.role !== 'none') this.clearRole(ped);
    ped.state = 'chase'; ped.t = sec; ped.atk = 0.35; ped.hitT = 0; ped.link = null; ped.p.pose = 'guard';
  }
  private giveUp(ped: Ped): void {
    if (ped.home) { ped.back = true; ped.t = 14; return; }
    ped.state = 'idle'; ped.p.pose = 'angry'; ped.t = 2;
  }
  /** Everybody has forgotten about it. */
  calm(): void { for (const p of this.list) if (p.state === 'chase') { if (p.home) { p.home.hold = 0.4; p.home = null; } p.back = false; p.state = 'idle'; p.p.pose = 'idle'; p.t = 0.5; } }

  /** A driver gets out: somebody nobody is looking at stands in for him. */
  stepOut(c: AiCar): Ped | null {
    const free = this.list.filter((p) => p.role === 'none' && p.state === 'walk' && !p.p.look.female && p.p.look.age === 'adult' && Math.hypot(p.x - c.x, p.z - c.z) > 45)[0];
    if (!free) return null;
    // the driver's door is on the left
    const w = c.wid / 2 + 0.5;
    free.x = c.x + Math.cos(c.heading) * w + Math.sin(c.heading) * 0.3; free.z = c.z - Math.sin(c.heading) * w + Math.cos(c.heading) * 0.3;
    free.y = this.city.heightAt(free.x, free.z, CURB_H);
    free.link = null; free.home = c; free.back = false; free.hp = 2; free.blows = 0;
    this.watch(free, 'angry', 6);
    return free;
  }

  /** One step on foot, round whatever stands there. */
  private go(ped: Ped, dx: number, dz: number, v: number, dt: number): void {
    ped.x += dx * v * dt; ped.z += dz * v * dt;
    for (const b of this.city.collidersNear(ped.x, ped.z, this.boxes)) if (pushOut(b, ped.x, ped.z, 0.32, this.wall)) { ped.x += this.wall.nx * this.wall.pen; ped.z += this.wall.nz * this.wall.pen; }
    ped.y += (this.city.heightAt(ped.x, ped.z, CURB_H) - ped.y) * Math.min(1, dt * 12);
  }

  private arrive(ped: Ped): void {
    const l = ped.link!;
    ped.seg = l.seg; ped.side = l.side; ped.s = endS(l.seg, l.end); ped.dir = l.end ? -1 : 1; ped.link = null; ped.state = 'walk';
  }

  /** a stretch of pavement full of people who have nothing to do with the passers-by: they turn round there */
  shut: { seg: Segment; side: 1 | -1; s: number; r: number } | null = null;

  update(dt: number, time: number, px: number, pz: number, car: Vehicle | null, obstacles: Obstacle[]): void {
    this.eventT -= dt; this.dressT -= dt;
    if (this.eventT <= 0) { this.eventT = 14 + this.rnd() * 12; this.stage(px, pz); }
    const cfx = car ? car.fx : 0, cfz = car ? car.fz : 0;
    for (const ped of this.list) {
      const dp = Math.hypot(ped.x - px, ped.z - pz);
      if (dp > 200 && ped.state !== 'busy') { this.respawn(ped, px, pz, 70, 150); continue; }
      let moving = 0;
      ped.rush -= dt;
      if (ped.home) ped.home.hold = Math.max(ped.home.hold, 0.6);
      const pace = ped.rush > 0 ? 4.3 : ped.speed;
      switch (ped.state) {
        case 'walk': {
          if (!ped.link) {
            // walk towards a point that moves along the pavement just ahead
            const q = besideLine(this.city, ped.seg, ped.s, walkOff(ped.seg, ped.side, ped.jit), this.tmp);
            if (Math.hypot(q.x - ped.x, q.z - ped.z) < 1.1) ped.s += pace * dt * ped.dir * 1.6;
            const no = this.shut;
            if (no && ped.seg === no.seg && ped.side === no.side && Math.abs(ped.s - no.s) < no.r) { ped.dir = ped.s > no.s ? 1 : -1; if (Math.abs(ped.s - no.s) < no.r - 3) ped.s = no.s + ped.dir * no.r; }
            if (ped.dir > 0 ? ped.s > endS(ped.seg, 1) : ped.s < endS(ped.seg, 0)) { this.corner(ped, time); break; }
            ped.tx = q.x; ped.tz = q.z;
          }
          const dx = ped.tx - ped.x, dz = ped.tz - ped.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.25) { if (ped.link) this.arrive(ped); break; }
          ped.heading = Math.atan2(dx, dz);
          ped.x += (dx / d) * pace * dt;
          ped.z += (dz / d) * pace * dt;
          ped.y += (this.city.heightAt(ped.x, ped.z, CURB_H) - ped.y) * Math.min(1, dt * 10);
          moving = pace;
          // a car coming along the pavement: out of the way
          if (car && Math.abs(car.v) > 2 && dp < 9) {
            const rx = ped.x - car.x, rz = ped.z - car.z;
            const along = rx * cfx + rz * cfz;
            const side = -rx * cfz + rz * cfx;
            if (along * Math.sign(car.v) > 0 && Math.abs(side) < 2.2) {
              const sgn = side >= 0 ? 1 : -1;
              ped.fx = -cfz * sgn; ped.fz = cfx * sgn;
              ped.state = 'flee'; ped.t = 0.7;
            }
          }
          break;
        }
        case 'flee':
          ped.x += ped.fx * 3.4 * dt; ped.z += ped.fz * 3.4 * dt;
          ped.heading = Math.atan2(ped.fx, ped.fz);
          moving = 3.4;
          ped.t -= dt;
          if (ped.t <= 0) ped.state = 'walk';
          break;
        case 'wait': {
          const l = ped.link!;
          const n: Node = l.end ? l.seg.b : l.seg.a;
          const w = Math.hypot(ped.tx - ped.x, ped.tz - ped.z) / (ped.speed * 1.25);
          // with lights: only while every street to be crossed is held at red for long enough
          const go = n.signal
            ? l.over.every((q) => this.city.signal(n, q, time) === 'r' && this.city.secondsToGreen(n, q, time) > w + 1)
            : !car || dp > 26 || Math.abs(car.v) < 4;
          if (go) ped.state = 'cross';
          else if (time - ped.t > 40) { ped.state = 'walk'; ped.link = null; ped.dir = ped.dir > 0 ? -1 : 1; }
          break;
        }
        case 'cross': {
          const dx = ped.tx - ped.x, dz = ped.tz - ped.z;
          const d = Math.hypot(dx, dz);
          const sp = ped.speed * 1.25;
          if (d < 0.3) {
            this.arrive(ped); ped.y = CURB_H;
            break;
          }
          if (dp < 70) obstacles.push({ x: ped.x, z: ped.z, r: 0.45 });
          if (ped.halt > 0) {
            ped.halt -= dt;
            ped.p.pose = ped.halt > 0 ? 'angry' : 'idle';
            if (car) ped.heading = Math.atan2(car.x - ped.x, car.z - ped.z);
            break;
          }
          ped.heading = Math.atan2(dx, dz);
          ped.x += (dx / d) * sp * dt; ped.z += (dz / d) * sp * dt;
          moving = sp;
          ped.y = this.city.heightAt(ped.x, ped.z, CURB_H);
          break;
        }
        case 'dart': {
          const dx = ped.tx - ped.x, dz = ped.tz - ped.z, d = Math.hypot(dx, dz);
          if (d < 0.3) {
            const n = ped.next;
            ped.p.pose = 'idle';
            if (n?.rest) { ped.state = 'idle'; ped.t = 1.2 + this.rnd() * 2; ped.next = this.onward(ped); break; }
            if (n) { ped.seg = n.seg; ped.side = n.side; ped.s = n.s; }
            ped.next = null; ped.state = 'walk'; ped.y = CURB_H;
            break;
          }
          let sp = ped.dash;
          // the car is nearly there and not stopping: run
          if (car && Math.abs(car.v) > 3 && dp < 5 + Math.abs(car.v) * 0.55) {
            const rx = ped.x - car.x, rz = ped.z - car.z;
            if ((rx * cfx + rz * cfz) * Math.sign(car.v) > 0 && Math.abs(-rx * cfz + rz * cfx) < 2.4) sp = 4.4;
          }
          ped.heading = Math.atan2(dx, dz);
          ped.x += (dx / d) * sp * dt; ped.z += (dz / d) * sp * dt;
          moving = sp;
          ped.y = this.city.heightAt(ped.x, ped.z, CURB_H);
          if (dp < 90) obstacles.push({ x: ped.x, z: ped.z, r: 0.45 });
          break;
        }
        case 'down':
          ped.t -= dt;
          if (ped.p.pose === 'fallen' && ped.t < RISE) ped.p.pose = 'rise';
          if (ped.fx || ped.fz) { const v = Math.hypot(ped.fx, ped.fz); this.go(ped, ped.fx / v, ped.fz / v, v, dt); const k = Math.exp(-dt * 4.5); ped.fx *= k; ped.fz *= k; if (v < 0.1) ped.fx = ped.fz = 0; }
          if (ped.t <= 0) { ped.p.pose = ped.hp <= 0 ? 'ache' : 'angry'; ped.state = 'idle'; ped.t = 3; ped.fx = ped.fz = 0; if (ped.home) this.giveUp(ped); this.onUp(ped); }
          break;
        case 'chase': {
          const q = ped.back && ped.home ? { x: ped.home.x + Math.cos(ped.home.heading) * 1.4, z: ped.home.z - Math.sin(ped.home.heading) * 1.4, down: 0 } : this.prey;
          ped.t -= dt;
          if (!q || ped.t <= 0 || Math.hypot(q.x - ped.x, q.z - ped.z) > 32) {
            if (ped.back && ped.home) { this.respawn(ped, px, pz, 70, 150); break; }
            this.giveUp(ped);
            break;
          }
          const dx = q.x - ped.x, dz = q.z - ped.z, d = Math.hypot(dx, dz) || 1;
          ped.heading = Math.atan2(dx, dz);
          ped.atk -= dt; ped.hitT -= dt;
          if (ped.back) {
            if (d < 0.6) { this.respawn(ped, px, pz, 70, 150); break; }
            ped.p.pose = 'idle'; moving = 2.2; this.go(ped, dx / d, dz / d, moving, dt);
          } else if (ped.hitT > 0) { if (ped.hitT - dt <= 0) this.onStrike(ped); }
          else if (d > 1.2) { ped.p.pose = 'guard'; moving = Math.min(5.1, 2.6 + d * 0.9); this.go(ped, dx / d, dz / d, moving, dt); }
          else if (ped.atk <= 0 && q.down <= 0) { ped.atk = 1.1 + this.rnd() * 0.6; ped.hitT = 0.17; ped.p.pose = ped.blows % 2 ? 'jab' : 'punch'; }
          else if (ped.atk < 0.85) ped.p.pose = 'guard';
          break;
        }
        case 'busy': {
          const q = ped.spot;
          if (!q) break;
          const dx = q.x - ped.x, dz = q.z - ped.z, d = Math.hypot(dx, dz) || 1;
          if (d < 0.25 || (q.t -= dt) <= 0) { ped.p.pose = q.pose; ped.spot = null; break; }
          ped.heading = Math.atan2(dx, dz); moving = Math.min(3.2, 1.2 + d * 0.4);
          this.go(ped, dx / d, dz / d, moving, dt);
          break;
        }
        case 'idle':
          if (ped.role === 'none') {
            ped.t -= dt;
            if (ped.t <= 0) { ped.p.pose = 'idle'; ped.state = 'walk'; if (ped.next) this.head(ped, ped.next); }
          } else if (ped.role === 'friend' && dp < 14 && !ped.done) {
            ped.heading = Math.atan2(px - ped.x, pz - ped.z);
            ped.p.pose = 'wave';
          }
          break;
        default:
          break;
      }
      if (ped.role === 'friend' && ped.state === 'walk' && dp < 11 && !ped.done) { ped.state = 'idle'; ped.t = 0; }
      if (ped.role === 'friend' && ped.state === 'idle' && dp > 22) { ped.state = 'walk'; ped.p.pose = 'idle'; }
      const g = ped.p.group;
      g.position.set(ped.x, ped.y, ped.z);
      g.rotation.y = ped.heading;
      if (dp < 90) animatePerson(ped.p, dt, moving);
      g.visible = dp < 170 && !this.away;
    }
  }

  /** Did the car touch anybody? */
  hitBy(car: Vehicle): Ped | null {
    const o = car.spec.len * 0.31;
    for (const ped of this.list) {
      if (ped.state === 'down') continue;
      const dx = ped.x - car.x, dz = ped.z - car.z;
      if (dx * dx + dz * dz > 16) continue;
      for (let k = -1; k <= 1; k++) {
        const cx = car.x + car.fx * o * k, cz = car.z + car.fz * o * k;
        if (Math.hypot(ped.x - cx, ped.z - cz) < car.radius + 0.28) return ped;
      }
    }
    return null;
  }

  /** Off his feet (`light`: he only staggers) for `sec` seconds, sliding along (vx, vz) at first. */
  knock(ped: Ped, sec: number, vx = 0, vz = 0, light = false): void {
    ped.p.pose = light ? 'reel' : 'fallen';
    ped.state = 'down';
    ped.t = light ? sec : sec + RISE * 0.8;
    ped.fx = vx; ped.fz = vz;
  }

  /** The nearest person to a point, within reach. */
  nearest(x: number, z: number, reach: number, role?: Role): Ped | null {
    let best: Ped | null = null;
    let bd = reach;
    for (const ped of this.list) {
      if (role && ped.role !== role) continue;
      if (ped.state === 'down') continue;
      const d = Math.hypot(ped.x - x, ped.z - z);
      if (d < bd) { bd = d; best = ped; }
    }
    return best;
  }

  dispose(): void {
    for (const p of this.list) this.scene.remove(p.p.group);
    this.list.length = 0;
    for (const k in markMat) { markMat[k].map?.dispose(); markMat[k].dispose(); }
    markMat = {};
    markTex?.dispose();
    markTex = null;
  }
}
