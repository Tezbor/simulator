// How a patrol car drives when somebody does not stop. It is a car like any other: it slides, it hits walls, it
// gives way when it is rammed, and it can be wrecked. One goes for the back bumper, others come up beside the
// rear wheel and turn in, and later one gets in front and brakes.
import { crashSound } from '../shared/carsound';
import { pushOut, type Push, type Solid } from '../engine/solid';
import { CURB_H } from './citymesh';
import { CHASE } from './config';
import { planRoute } from './nav';
import type { Game } from './game';
import type { Unit } from './services';

export type Role = 'tail' | 'left' | 'right' | 'box' | 'back';

/** What a patrol car knows and has been through in a chase. */
export interface Run {
  role: Role;
  /** nothing but air between it and him */
  sees: boolean;
  /** seconds until it goes for the next hit, and seconds it slides helplessly after one */
  rest: number;
  shock: number;
  /** seconds it has been getting nowhere, seconds left of backing out, and how often it had to */
  stuck: number;
  back: number;
  tries: number;
  /** what is left of it, 0–100 */
  hp: number;
  out: boolean;
  /** stands across the road */
  post: boolean;
  /** 0–1 how far it leans */
  lean: number;
  smoke: number;
}
export const freshRun = (): Run => ({ role: 'tail', sees: true, rest: 0, shock: 0, stuck: 0, back: 0, tries: 0, hp: 100, out: false, post: false, lean: 0, smoke: 0 });

const wall: Push = { nx: 0, nz: 0, pen: 0 };
const solids: Solid[] = [];
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
const turnTo = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Where to look on a line of points: the first one farther away than `far`. Moves the pointer on. */
function ahead(u: Unit, path: { x: number; z: number }[], far: number): { x: number; z: number } | null {
  while (u.pi < path.length - 1 && Math.hypot(path[u.pi].x - u.x, path[u.pi].z - u.z) < far) u.pi++;
  return path[Math.min(u.pi, path.length - 1)] ?? null;
}

/** Whoever sends cars after somebody: the police after the player, or a gang (pack.ts) after him or away from him. */
export interface Pack {
  readonly me: { x: number; z: number; heading: number; v: number; foot: boolean };
  /** the car they are after, as a body with a speed */
  readonly prey: Prey;
  /** the way it took */
  readonly trail: { x: number; z: number }[];
  /** 0–5: how hard they drive */
  readonly stars: number;
  readonly units: Unit[];
  /** m/s at most, when it is not what the police drive */
  limit?(u: Unit, d: number): number;
  keepRight(pts: { x: number; z: number }[]): { x: number; z: number }[];
  wrecked(u: Unit): void;
}
export interface Prey { x: number; z: number; wx: number; wz: number; fx: number; fz: number }

export function pursue(g: Game, s: Pack, u: Unit, dt: number): void {
  const b = u.body, q = u.run, me = s.me, c = s.prey, stars = s.stars;
  let fx = Math.sin(u.heading), fz = Math.cos(u.heading), f = b.vx * fx + b.vz * fz;
  const dx = me.x - u.x, dz = me.z - u.z, d = Math.hypot(dx, dz), v = Math.abs(f);
  // whoever has fallen behind puts his foot down
  const top = s.limit?.(u, d) ?? CHASE.top[stars] + clamp((d - 45) / 40, 0, 1) * 8;
  q.rest -= dt; q.shock -= dt; u.stun -= dt;
  let want = 0, e = 0, brake = 7;
  const sit = q.out || q.post || u.crew.length > 0 || u.boarding > 0 || u.stun > 0;
  if (!sit) {
    let ax = me.x, az = me.z, close = false;
    if (q.sees && d < 62) {
      // near enough: the rest is a matter for the legs
      if (me.foot) { want = Math.min(12, Math.sqrt(12 * Math.max(0, d - 14))); if (d < 15) { want = 0; brake = 10; } }
      else {
        close = true;
        const pv = Math.hypot(c.wx, c.wz), hx = pv > 3 ? c.wx / pv : c.fx, hz = pv > 3 ? c.wz / pv : c.fz;
        // where it is as he sees it: metres ahead of him, and to his left
        const al = -(dx * hx + dz * hz), la = -dx * hz + dz * hx;
        let ta = -2, tl = 0, extra = 0;
        if (q.role === 'tail') { if (q.rest > 0) ta = -9; else extra = 2.5 + stars; }
        else if (q.role === 'back') ta = -15;
        else if (q.role === 'box') { if (al < 4.5) { ta = 10; tl = al > -6 ? (la >= 0 ? 3 : -3) : 0; extra = 3; } else ta = 7; }
        else {
          const sg = q.role === 'left' ? 1 : -1;
          if (q.rest > 0) { ta = -3; tl = sg * 3.7; }
          else if (Math.abs(al + 1.7) < 2.3 && Math.abs(la - sg * 2.7) < 1.6) { ta = 0.6; tl = sg * 0.4; extra = 1.5; } // now
          else { ta = -1.7; tl = sg * 2.7; }
        }
        const lead = clamp(d / Math.max(9, v + 2), 0.1, 0.7);
        ax = c.x + hx * ta + hz * tl + c.wx * lead; az = c.z + hz * ta - hx * tl + c.wz * lead;
        want = pv + clamp((ta - al) * 1.4, -8, 11) + extra;
        if (q.role === 'box' && al >= 4.5) { want = Math.max(3, pv - 5); brake = 9; }
        // he stands: no more hits, only the door shut
        if (pv < 2.5) want = Math.min(want, Math.sqrt(12 * Math.max(0, d - (q.role === 'tail' ? 6 : 5))));
      }
    } else {
      // along the marks he left, or by the map
      let path = u.path;
      if (!me.foot) {
        const tr = s.trail;
        if (path) { for (let i = tr.length - 1; i > Math.max(0, tr.length - 40); i--) if (Math.hypot(tr[i].x - u.x, tr[i].z - u.z) < 8) { u.path = path = null; u.pi = i; break; } }
        else if (u.pi >= tr.length - 1 || Math.hypot(tr[u.pi].x - u.x, tr[u.pi].z - u.z) > 26) u.path = path = [];
      } else path ??= u.path = [];
      if (path) {
        const end = path[path.length - 1];
        u.replan -= dt;
        if (u.replan <= 0 && (!end || u.pi >= path.length - 1 || Math.hypot(end.x - me.x, end.z - me.z) > (me.foot ? 9 : 25))) {
          u.replan = 1.3 + Math.random() * 0.5;
          const r = planRoute(g.city, u.x, u.z, u.heading, { x: me.x, z: me.z });
          if (r.pts.length > 1) { u.path = path = s.keepRight(r.pts); u.pi = Math.min(1, path.length - 1); }
        }
      }
      const line = path ?? s.trail, p = ahead(u, line, 6 + v * 0.42);
      if (p) {
        ax = p.x; az = p.z;
        const n = line[Math.min(line.length - 1, u.pi + 2 + Math.round(v * 0.22))], bend = n ? Math.abs(turnTo(Math.atan2(n.x - u.x, n.z - u.z) - u.heading)) : 0;
        want = Math.max(8, top * (1 - 0.74 * Math.min(1, bend / 0.95)));
        if (u.search) want = Math.min(want, 10);
        if (me.foot) want = Math.min(want, Math.sqrt(12 * Math.max(0, d - 8)));
      }
    }
    want = Math.min(want, top);
    // steer for the point; one beside or behind it only pulls it sideways
    const rx = ax - u.x, rz = az - u.z, along = rx * fx + rz * fz, left = rx * fz - rz * fx, look = Math.max(5.5, v * 0.42);
    e = close && along < look ? Math.atan2(clamp(left, -5, 5), look) : Math.atan2(left, along);
    // round what is in the way, unless it is him
    if (v > 5) {
      const reach = 7 + v * 0.75;
      let dodge = 0;
      for (const o of g.traffic.cars) {
        const ox = o.x - u.x, oz = o.z - u.z, oa = ox * fx + oz * fz, ol = ox * fz - oz * fx, w = (o.wid + b.wid) / 2 + 0.7;
        if (oa < 1 || oa > reach || Math.abs(ol) > w || (close && oa > d)) continue;
        dodge += (ol >= 0 ? -1 : 1) * (w - Math.abs(ol) + 0.5) * (1 - oa / reach);
      }
      e += Math.atan2(clamp(dodge, -3, 3), 6);
    }
    if (want > 4 && v < 1.3 && q.back <= 0) q.stuck += dt; else q.stuck = Math.max(0, q.stuck - dt * 2);
    if (q.stuck > 1) { q.stuck = 0; q.back = 1.1 + Math.random() * 0.6; q.tries++; }
    if (q.back > 0) { q.back -= dt; want = -5.5; }
  }

  // ---- the car itself ----
  const n = Math.max(1, Math.ceil(dt * 90)), h = dt / n, loose = q.shock > 0, hold = loose ? 1.5 : 7.5;
  const gain = 5.2 + stars * 0.7, turn = clamp(e * 3.3, -1, 1) * Math.min(2.2, 10.5 / Math.max(4, v));
  let hit = 0;
  for (let i = 0; i < n; i++) {
    const r = clamp(turn, -Math.abs(f) / 4.6, Math.abs(f) / 4.6);
    b.w += ((sit || loose ? 0 : r) - b.w) * (1 - Math.exp(-h * (loose ? 1.3 : 8)));
    u.heading += b.w * h;
    fx = Math.sin(u.heading); fz = Math.cos(u.heading);
    f = b.vx * fx + b.vz * fz;
    let l = (b.vx * fz - b.vz * fx) * Math.exp(-h * hold);
    f += loose ? -Math.sign(f) * Math.min(Math.abs(f), 3 * h) : clamp((want - f) * 3, -brake, gain) * h;
    if (sit && Math.abs(f) < 0.15) { f = 0; if (Math.abs(l) < 0.2) l = 0; }
    b.vx = f * fx + l * fz; b.vz = f * fz - l * fx;
    u.x += b.vx * h; u.z += b.vz * h;
    if (Math.abs(f) + Math.abs(l) < 0.05) continue;
    g.mesh.posts(u.x, u.z, g.city.collidersNear(u.x, u.z, solids));
    for (let k = -1; k <= 1; k++) for (const w of solids) {
      if (!pushOut(w, u.x + fx * k * b.len * 0.31, u.z + fz * k * b.len * 0.31, b.wid / 2, wall)) continue;
      u.x += wall.nx * wall.pen; u.z += wall.nz * wall.pen;
      const vn = b.vx * wall.nx + b.vz * wall.nz;
      if (vn >= 0) continue;
      hit = Math.max(hit, -vn);
      b.vx -= wall.nx * vn * 1.15; b.vz -= wall.nz * vn * 1.15;
      if (vn < -3) { b.w += k * vn * 0.1 * (wall.nx * fz - wall.nz * fx); g.traffic.dent(b, u.x - wall.nx * b.wid * 0.5 + fx * k * b.len * 0.45, u.z - wall.nz * b.wid * 0.5 + fz * k * b.len * 0.45, Math.min(1, -vn / 14)); }
    }
  }
  if (hit > 3.5) {
    q.shock = Math.max(q.shock, Math.min(1.1, hit * 0.07));
    if (d < 70) { crashSound(Math.min(1, hit / 15) * (14 / (14 + d)), g.pan(u.x, u.z)); g.fume.sparks(u.x + fx * 2, 0.5, u.z + fz * 2, -fx, -fz, b.vx, b.vz, Math.round(4 + hit)); }
    hurtCar(g, s, u, hit * 1.7);
  }
  // colleagues do not drive through each other, and the traffic gets out of the way one way or another
  for (const o of s.units) if (o !== u) apart(u, o);
  b.x = u.x; b.z = u.z; b.heading = u.heading; b.v = u.v = Math.abs(f);
  if (v > 3) { g.traffic.brushed(b); u.x = b.x; u.z = b.z; }

  u.roll += (f * dt) / (u.mesh.dims.wheelR || 0.3);
  const dead = q.out && q.hp <= 0;
  u.mesh.group.position.set(u.x, g.city.heightAt(u.x, u.z, CURB_H) * 0.6, u.z);
  u.mesh.group.rotation.y = u.heading;
  u.mesh.pose?.(clamp(e * 1.2, -0.5, 0.5) * (sit ? 0 : 1), u.roll, u.roll);
  q.lean += (clamp(b.w * f * 0.0042, -0.075, 0.075) - q.lean) * Math.min(1, dt * 7);
  u.mesh.chassis.rotation.z = q.lean;
  const on = Math.floor(g.time * 5) % 2 === 0;
  if (u.mesh.barA) u.mesh.barA.visible = on && !dead;
  if (u.mesh.barB) u.mesh.barB.visible = !on && !dead;
  if (q.hp < 45 && (q.smoke -= dt) < 0) { q.smoke = dead ? 0.09 : 0.2; g.fume.engine(u.x + fx * 1.6, 0.95, u.z + fz * 1.6, b.vx, b.vz, dead ? 1 : 0.35); }
}

/** Two patrol cars, as a pair of circles each. */
function apart(u: Unit, o: Unit): void {
  if (o.leaving || Math.abs(o.x - u.x) + Math.abs(o.z - u.z) > 8) return;
  const uf = Math.sin(u.heading), uc = Math.cos(u.heading), of = Math.sin(o.heading), oc = Math.cos(o.heading), R = 1.95;
  for (const i of [-1.15, 1.15]) for (const k of [-1.15, 1.15]) {
    const dx = u.x + uf * i - o.x - of * k, dz = u.z + uc * i - o.z - oc * k, d = Math.hypot(dx, dz) || 0.01;
    if (d >= R) continue;
    const nx = dx / d, nz = dz / d, p = (R - d) * (o.run.post ? 1 : 0.5);
    u.x += nx * p; u.z += nz * p;
    const vn = (u.body.vx - o.body.vx) * nx + (u.body.vz - o.body.vz) * nz;
    if (vn < 0) { u.body.vx -= nx * vn * 0.7; u.body.vz -= nz * vn * 0.7; if (!o.run.post) { o.body.vx += nx * vn * 0.4; o.body.vz += nz * vn * 0.4; } }
  }
}

/** Metal has its limits. */
export function hurtCar(g: Game, s: Pack, u: Unit, n: number): void {
  const q = u.run;
  if (q.out) return;
  q.hp -= n;
  if (q.hp > 0) return;
  q.hp = 0; q.out = true; q.shock = 0.8;
  s.wrecked(u);
  for (let i = 0; i < 8; i++) g.fume.dust(u.x, 0.6, u.z, 0, 0, 1);
}
