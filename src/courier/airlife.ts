// Life at the airport: passengers at the desks, in the queue and on the seats, an officer at the arch, one airliner at its
// stand and another that takes off now and then. Only there while he is near.
import { mulberry32 } from '../shared/dom';
import { POLICE_LOOK, animatePerson, buildPerson, randomLook, type Person, type PersonLook, type Pose } from '../engine/people';
import { blobMesh } from '../engine/cars';
import { buildCraft, type CraftMesh } from '../engine/craft';
import { HALL, RUN, STAND } from './airfield';
import { CURB_H } from './citymesh';
import type { Game } from './game';

const PI = Math.PI;
interface One { p: Person; x: number; z: number; walk: number; pose: Pose }

export class AirLife {
  private folk: One[] = [];
  private liner: CraftMesh | null = null;
  private jet: { m: CraftMesh; x: number; y: number; v: number; t: number } | null = null;
  private make: (() => void)[] | null = null;
  private t = 0;
  constructor(private g: Game) {}

  update(dt: number, x: number, z: number): void {
    const g = this.g, a = g.city.airport, d = Math.hypot(x - a.x, z - a.z - 120);
    if (d > 760) { if (this.make) this.clear(); return; }
    this.make ??= this.plan();
    // one a frame, so that nobody feels them arrive
    if (d < 420 || this.make.length > 13) this.make.pop()?.();
    this.t += dt;
    const near = d < 190;
    for (const o of this.folk) {
      o.p.group.visible = near;
      if (!near) continue;
      if (o.walk) {
        // up and down the hall with a suitcase
        const f = Math.sin(o.p.group.rotation.y), c = Math.cos(o.p.group.rotation.y);
        o.p.group.position.x += f * o.walk * dt; o.p.group.position.z += c * o.walk * dt;
        const u = o.p.group.position.x - a.x;
        if (Math.abs(u) > 30 && Math.sign(u) === Math.sign(f)) o.p.group.rotation.y += PI;
      }
      animatePerson(o.p, dt, o.walk);
    }
    const j = this.jet;
    if (!j) return;
    j.t += dt;
    if (j.t < 14) { j.m.run(dt, 0.4); return; }
    j.v = Math.min(92, j.v + dt * 4.6);
    j.x += j.v * dt;
    if (j.v > 66) j.y += dt * Math.min(17, (j.v - 66) * 1.1);
    j.m.chassis.rotation.x += ((j.v > 62 ? -0.17 : 0) - j.m.chassis.rotation.x) * Math.min(1, dt * 0.9);
    j.m.gear(j.y > 24 ? 0 : 1); j.m.blob.visible = j.y < 30; j.m.blob.position.y = 0.05 - j.y;
    j.m.group.position.set(a.x + j.x, j.y, a.z + RUN.mid); j.m.run(dt, 1);
    if (j.x > 2600) { j.x = STAND.line[0]; j.y = 0; j.v = 0; j.t = -40 - Math.random() * 60; j.m.chassis.rotation.x = 0; j.m.gear(1); j.m.blob.visible = true; j.m.blob.position.y = 0.05; j.m.group.position.set(a.x + j.x, 0, a.z + RUN.mid); }
  }

  private plan(): (() => void)[] {
    const g = this.g, a = g.city.airport, rnd = mulberry32(77), few = g.quality === 'low', list: (() => void)[] = [];
    const one = (x: number, z: number, h: number, pose: Pose, look: PersonLook = randomLook(rnd), walk = 0): void => {
      list.push(() => { const p = buildPerson(look); p.group.position.set(a.x + x, 0.03, a.z + z); p.group.rotation.y = h; p.pose = pose; g.world.scene.add(p.group); this.folk.push({ p, x, z, walk, pose }); });
    };
    const staff = (l: PersonLook): PersonLook => ({ ...l, shirt: 0xc4161f, outfit: 'suit' });
    one(1.9, HALL.line - 1.4, PI, 'fold', { ...POLICE_LOOK, hat: 'none' });
    for (const x of [-19, -13, -7]) one(x, 70.6, 0, 'idle', staff(randomLook(rnd, { female: true, age: 'adult' })));
    for (let i = 0; i < (few ? 2 : 4); i++) one(-19 + (i % 2) * 0.3, 73.4 + i * 1.05, PI, i === 1 ? 'phone' : 'idle');
    one(12.4, 75.6, PI, 'ask'); one(14.2, 75.9, PI, 'idle');
    if (!few) { one(25, 87.6, 0, 'idle'); one(27.4, 90.2, PI, 'phone'); one(-24, 92, 1.2, 'wave'); }
    one(-20, 66.5, PI / 2, 'walk', randomLook(rnd), 1.15); one(18, 93.2, -PI / 2, 'walk', randomLook(rnd), 1.25);
    list.push(() => { const s = STAND.liner, m = buildCraft('liner', blobMesh, 'fargo'); m.group.position.set(a.x + s[0], g.city.heightAt(a.x + s[0], a.z + s[1], CURB_H), a.z + s[1]); m.group.rotation.y = s[2]; m.run(0, 0); g.world.scene.add(m.group); this.liner = m; });
    if (!few) list.push(() => { const m = buildCraft('liner', blobMesh, 'fargo'); m.group.position.set(a.x + STAND.line[0], 0, a.z + RUN.mid); m.group.rotation.y = PI / 2; g.world.scene.add(m.group); this.jet = { m, x: STAND.line[0], y: 0, v: 0, t: 0 }; });
    return list;
  }
  clear(): void {
    const s = this.g.world.scene;
    for (const o of this.folk) s.remove(o.p.group);
    for (const m of [this.liner, this.jet?.m]) if (m) { s.remove(m.group); m.free?.(); }
    this.folk = []; this.liner = this.jet = this.make = null;
  }
}
