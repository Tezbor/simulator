// What a courier with a temper can do: a fist, a foot, a watermelon, or only his mouth.
// And what the street says to that. It stays a comedy: children are never touched, women and old men
// hit back harder than he does, and everybody gets up again.
import * as THREE from 'three';
import { pick, vibrate } from '../shared/dom';
import { t } from '../shared/i18n';
import { save } from '../shared/store';
import { sfx } from '../shared/audio';
import { crashSound, kerbSound } from '../shared/carsound';
import { toast } from '../shared/ui';
import { hasKeys, type Tap } from '../engine/input';
import { handAt, holdIn, type Pose } from '../engine/people';
import { held } from '../life/held';
import { bodiesNear, type Body } from './bodies';
import { BRAWL } from './config';
import type { Game } from './game';
import type { Ped } from './peds';
import { Things, type Thing } from './things';
import type { AiCar } from './traffic';

const adult = (p: Ped): boolean => p.p.look.age !== 'child';
/** The only ones he can really knock down. */
const fair = (p: Ped): boolean => !p.p.look.female && p.p.look.age !== 'elder' && adult(p);

export class Brawl {
  things: Things;
  /** in the right hand */
  private held: Thing | null = null;
  /** the parcel of the job, when it is not in his arms */
  private box: Thing | null = null;
  private coolT = 0;
  private strikeT = 0;
  private n = 0;
  private queue: { t: number; f: () => void }[] = [];
  private around: Body[] = [];
  private hand = new THREE.Vector3();
  /** cars whose drivers know about their guest */
  private rode = new WeakMap<object, number>();
  private rated = 0;
  private filmed = 0;
  private legend = 0;
  /** how much he has got up to lately: it cools down again */
  temper = 0;
  private used = new Map<string, string[]>();

  constructor(private g: Game) {
    this.things = new Things(g);
    this.things.onPed = (o, p, v) => this.struck(o, p, v);
    this.things.onCar = (o, b, v, x, z) => this.bang(o, b, v, x, z);
    this.things.onLand = (o) => { if (o === this.box) this.boxDown(o); };
    g.peds.onUp = (p) => this.upAgain(p);
    g.peds.onStrike = (p) => this.taken(p);
  }

  get striking(): boolean { return this.strikeT > 0; }
  get heavy(): boolean { return this.held?.kind === 'melon'; }
  /** The customer's parcel lies somewhere in the street. */
  get lost(): boolean { return !!this.box; }
  /** Where it lies. */
  get boxAt(): Thing | null { return this.box; }

  tap(k: Tap): void {
    const f = this.g.foot;
    if (this.g.blocking || !f.active) return;
    if (k === 'jump') f.jump();
    else if (!f.free) return;
    else if (k === 'hit') this.hit();
    else if (k === 'grab') this.grab();
    else this.shout();
  }

  private later(sec: number, f: () => void): void { this.queue.push({ t: sec, f }); }
  /** One line of a few, none twice before all have had their turn. */
  private next(...ids: string[]): string {
    const key = ids.join(), left = this.used.get(key) ?? [];
    if (!left.length) left.push(...ids.slice().sort(() => Math.random() - 0.5));
    const id = left.pop()!;
    this.used.set(key, left);
    return id;
  }

  // ---- fists and feet --------------------------------------------------------------------------------

  /** The person he means: in front of him and near, one who is after him first. */
  private mark(reach: number, half: number): Ped | null {
    const f = this.g.foot, fx = Math.sin(f.heading), fz = Math.cos(f.heading);
    let best: Ped | null = null, bd = Infinity;
    for (const p of this.g.peds.list) {
      if (p.state === 'down' || !adult(p)) continue;
      const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz);
      if (d > reach || Math.abs(f.y - p.y) > 1.2) continue;
      const a = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / (d || 1))));
      if (a > half && d > 0.8) continue;
      const k = d + a * 0.8 - (p.state === 'chase' ? 2 : 0);
      if (k < bd) { bd = k; best = p; }
    }
    return best;
  }

  private hit(): void {
    const f = this.g.foot;
    if (this.coolT > 0) return;
    const o = this.held, pose: Pose = f.loaded ? 'kick' : o ? 'aim' : (['punch', 'jab', 'kick'] as const)[this.n++ % 3];
    const him = this.mark(2.7, 1.5), lead = o ? 0.16 : 0.09;
    if (him) f.turnTo(him.x, him.z, Math.hypot(him.x - f.x, him.z - f.z) > 1.15 ? 4.2 : 0.8);
    else f.turnTo(f.x + Math.sin(f.heading), f.z + Math.cos(f.heading), 1);
    f.pose(pose);
    this.strikeT = lead + 0.22; this.coolT = lead + 0.3;
    this.later(lead, () => { if (o) f.pose('punch'); this.connect(pose === 'kick'); });
    this.later(lead + 0.22, () => { if (this.strikeT <= 0.02) f.pose('idle'); });
  }

  private connect(foot: boolean): void {
    const g = this.g, f = g.foot, o = this.held, reach = o?.kind === 'broom' ? 2.2 : 1.65;
    if (g.services.cuff(f.x, f.z, f.heading, reach)) { this.jar(0.5); sfx.punch(); return; }
    const p = this.mark(reach, 1.3);
    if (p) { this.blow(p); return; }
    const b = this.things.within(f.x, f.z, 1.35, f.y);
    if (b?.kind === 'ball') { this.kickBall(b, 15, 4.2); return; }
    const x = f.x + Math.sin(f.heading) * 0.55, z = f.z + Math.cos(f.heading) * 0.55;
    for (const q of bodiesNear(g, x, z, 1, this.around)) {
      const fx = Math.sin(q.heading), fz = Math.cos(q.heading), dx = x - q.x, dz = z - q.z;
      if (Math.abs(dx * fx + dz * fz) > q.len / 2 + 0.1 || Math.abs(dx * fz - dz * fx) > q.wid / 2 + 0.1 || f.y > q.hgt * 0.5) continue;
      this.boot(q, x, z, foot ? 0.42 : 0.24);
      return;
    }
    sfx.swing();
  }

  private jar(k: number): void { this.g.jar(k); if (save().settings.vibrate) vibrate(30 + k * 60); }

  /** Somebody gets it: with the fist, the foot, or what is in the hand. */
  blow(p: Ped): void {
    const g = this.g, f = g.foot, o = this.held;
    if (!adult(p)) { g.peds.rush(p, f.x, f.z, 5); return; }
    f.turnTo(p.x, p.z);
    if (p.partner) { const q = p.partner; g.peds.clearRole(q); g.peds.rush(q, f.x, f.z, 5); }
    if (p.role !== 'none') g.peds.clearRole(p);
    // with these two it is the courier who ends up on the ground
    if (!fair(p)) { sfx.swing(); void this.counter(p); return; }
    const hard = o ? this.things.hardOf(o.kind) : 0.6, d = Math.hypot(p.x - f.x, p.z - f.z) || 1, dx = (p.x - f.x) / d, dz = (p.z - f.z) / d;
    if (o?.kind === 'melon') { this.drop(false); this.burstOn(o, p); } else if (o?.kind === 'slipper') sfx.slap(); else sfx.punch();
    this.jar(0.45);
    p.hp -= hard > 0.65 ? 2 : 1;
    g.fume.dust(p.x, p.y + 0.4, p.z, dx * 2, dz * 2, 0.25);
    g.peds.knock(p, 1.2 + Math.random() * 0.6, dx * (3 + hard * 2), dz * (3 + hard * 2));
    if (Math.random() < 0.45) this.later(0.2, () => g.mouth.say(this.next('x.m1', 'x.m2'), f.at, 'b-me'));
    this.offence(p, 1);
  }

  /** The victim is a lady with a handbag, or an old man with a stick. */
  private async counter(p: Ped): Promise<void> {
    const g = this.g, f = g.foot, lady = !!p.p.look.female;
    if (p.state === 'busy') return;
    g.peds.hold(p, 'fright');
    p.heading = Math.atan2(f.x - p.x, f.z - p.z);
    await g.wait(0.35);
    if (!f.active) { g.peds.release(p); return; }
    const line = lady ? (p.p.look.age === 'elder' ? 'x.w1' : this.next('x.w1', 'x.w2')) : 'x.o1';
    g.mouth.say(line, p, 'b-angry', true);
    if (line === 'x.w2') {
      p.p.pose = 'phone';
      holdIn(p.p, 'R', held('call'));
      await g.wait(3.4);
      holdIn(p.p, 'R', null);
      this.later(5, () => { sfx.nav(); toast(t('c.fr.mother'), 'info', 5200); });
    } else {
      holdIn(p.p, 'R', held(lady ? 'bag' : 'baton'));
      await g.wait(0.5);
      p.p.pose = 'aim';
      await g.wait(0.28);
      p.p.pose = 'punch';
      const d = Math.hypot(p.x - f.x, p.z - f.z) || 1;
      if (f.active && d < 2.6) { sfx.slap(); this.jar(0.7); g.flash('hit'); g.hurt(9); f.fall(1.25, ((f.x - p.x) / d) * 4, ((f.z - p.z) / d) * 4, 1.6); } else sfx.swing();
      await g.wait(0.5);
      p.p.pose = 'hips';
      await g.wait(1.2);
      holdIn(p.p, 'R', null);
    }
    g.peds.release(p);
    p.done = true;
  }

  /** Back on his feet: what now? */
  private upAgain(p: Ped): void {
    const g = this.g, f = g.foot;
    if (!f.active || Math.hypot(p.x - f.x, p.z - f.z) > 26) return;
    if (p.hp <= 0) { g.mouth.text(pick(['c.fr.enough1', 'c.fr.enough2']), p); g.peds.rush(p, f.x, f.z, 8); return; }
    const r = Math.random();
    if (r < 0.46 && !g.peds.after) { g.mouth.say('x.v2', p, 'b-angry', true); g.peds.chase(p, 13); }
    else if (r < 0.72) { g.mouth.say(this.next('x.v1', 'x.v5'), p, 'b-angry'); g.peds.watch(p, 'angry', 3.2); }
    else this.call(p);
  }
  private call(p: Ped): void {
    const g = this.g;
    g.mouth.say('x.v3', p, 'b-angry');
    g.peds.watch(p, 'phone', 5);
    holdIn(p.p, 'R', held('call'));
    this.later(4.8, () => holdIn(p.p, 'R', null));
    g.services.report('c.v.assault', 'assault');
  }

  /** A blow from somebody who is after him. */
  private taken(p: Ped): void {
    const g = this.g, f = g.foot;
    if (!f.active || f.down > 0) return;
    const d = Math.hypot(f.x - p.x, f.z - p.z) || 1;
    if (d > 1.75 || f.y > p.y + 1) { sfx.swing(); return; }
    sfx.punch();
    this.jar(0.6);
    g.flash('hit');
    g.hurt(8);
    if (++p.blows % 3 === 0) f.fall(1.1, ((f.x - p.x) / d) * 4, ((f.z - p.z) / d) * 4, 1.4);
    else { f.vx += ((f.x - p.x) / d) * 3; f.vz += ((f.z - p.z) / d) * 3; }
  }

  /** What the others do who saw it. */
  private offence(victim: Ped | null, weight: number): void {
    const g = this.g, f = g.foot;
    this.temper += weight;
    if (this.rated < BRAWL.ratingCap) { this.rated += BRAWL.rating; g.reliability(-BRAWL.rating); }
    let film = g.time < this.filmed;
    for (const p of g.peds.list) {
      if (p === victim || p.role !== 'none' || !(p.state === 'walk' || p.state === 'idle' || p.state === 'wait') || Math.hypot(p.x - f.x, p.z - f.z) > 14) continue;
      if (!film && adult(p) && Math.random() < 0.6) {
        film = true;
        this.filmed = g.time + 25;
        g.peds.watch(p, 'film', 7);
        holdIn(p.p, 'R', held('phone'));
        this.later(7, () => holdIn(p.p, 'R', null));
        if (!p.p.look.female) this.later(1.4, () => { if (g.mouth.say('x.v4', p, 'b-angry')) this.later(9, () => { sfx.nav(); toast(t('c.fr.telegram', 3 + Math.floor(Math.random() * 90)), 'info', 4600); }); });
      } else g.peds.rush(p, f.x, f.z, 3 + Math.random() * 3);
    }
    // the more of it, the sooner somebody rings 102
    if (Math.random() < 0.1 + this.temper * 0.16) g.services.report('c.v.assault', 'assault');
  }

  // ---- cars -------------------------------------------------------------------------------------------

  /** A foot in the door. */
  private boot(b: Body, x: number, z: number, k: number): void {
    const g = this.g;
    sfx.tin(1);
    this.jar(0.35);
    if (b.mine) {
      g.dentMine(x, z, k * 0.7);
      g.mouth.say('x.m4', g.foot.at, 'b-me');
      return;
    }
    if (b.car) { g.traffic.dent(b.car, x, z, k); this.annoy(b.car, 'x.v5'); } else if (b.unit) g.services.report('c.v.car', 'police', true);
  }

  /** The driver of a car has had enough: he shouts, and some get out. */
  private annoy(c: AiCar, line: string): void {
    const g = this.g;
    c.hold = Math.max(c.hold, 3.5);
    this.temper += 0.5;
    if (!c.bus && !g.peds.after && Math.random() < BRAWL.getsOut) {
      const p = g.peds.stepOut(c);
      if (p) { sfx.door(); g.mouth.say(line, p, 'b-angry', true); this.later(0.8, () => { if (p.state !== 'down') g.peds.chase(p, 11); }); return; }
    }
    g.mouth.say(line, { x: c.x, z: c.z }, 'b-angry');
  }

  /** Feet on a roof. */
  stoodOn(b: Body, v: number): void {
    const f = this.g.foot, k = Math.min(1, v / 9);
    sfx.tin(0.5 + k);
    this.jar(k * 0.4);
    if (b.mine) this.g.dentMine(f.x, f.z, k * 0.12); else if (b.car) this.g.traffic.dent(b.car, f.x, f.z, k * 0.3);
  }
  riding(b: Body): void {
    const c = b.car!, g = this.g, since = this.rode.get(c);
    if (since !== undefined && g.time - since < 40) return;
    this.rode.set(c, g.time);
    this.annoy(c, 'x.r1');
  }

  /** He stepped out in front of a car. */
  runOver(b: Body, fx: number, fz: number): void {
    const g = this.g, f = g.foot, v = b.v;
    kerbSound(0.5 + v * 0.05); sfx.punch();
    this.jar(0.9);
    g.flash('hit');
    f.fall(1.4 + v * 0.05, fx * v * 0.75, fz * v * 0.75, 2 + v * 0.16);
    g.hurt(v * 2.3);
    if (b.car) { b.car.hold = 3.5; this.later(0.5, () => { if (!g.mouth.say(this.next('x.v5', 'x.d1'), { x: b.car!.x, z: b.car!.z }, 'b-angry')) return; }); }
  }

  // ---- things -----------------------------------------------------------------------------------------

  private grab(): void {
    const f = this.g.foot;
    if (this.strikeT > 0) return;
    if (f.loaded) { this.toss(); return; }
    if (this.held) { this.throwIt(); return; }
    const o = this.things.within(f.x, f.z, 2.1, f.y);
    if (!o) return;
    f.turnTo(o.x, o.z);
    f.pose('pick');
    this.strikeT = 0.42;
    this.later(0.2, () => {
      if (!this.things.list.includes(o) || !f.person) return;
      sfx.tap();
      if (o === this.box) { this.things.remove(o); this.box = null; f.carry(true); return; }
      const m = this.things.take(o);
      this.held = o;
      holdIn(f.person, 'R', m);
    });
    this.later(0.44, () => f.pose('idle'));
  }

  /** Whom or what he aims at: near the middle of the picture, not too far. */
  private aim(far: number): { x: number; z: number; y: number; vx: number; vz: number } | null {
    const g = this.g, f = g.foot, fx = Math.sin(f.heading), fz = Math.cos(f.heading);
    let best: { x: number; z: number; y: number; vx: number; vz: number } | null = null, bk = 1;
    const look = (x: number, z: number, y: number, vx: number, vz: number, half: number): void => {
      const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz);
      if (d < 1.2 || d > far) return;
      const a = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d))), k = a / half + (d / far) * 0.45;
      if (a < half && k < bk) { bk = k; best = { x, z, y, vx, vz }; }
    };
    for (const p of g.peds.list) if (p.state !== 'down') look(p.x, p.z, p.y + 1.2, p.state === 'walk' ? Math.sin(p.heading) * p.speed : 0, p.state === 'walk' ? Math.cos(p.heading) * p.speed : 0, 0.62);
    for (const q of g.services.crewSpots()) look(q.x, q.z, 1.2, 0, 0, 0.62);
    for (const c of g.traffic.cars) look(c.x, c.z, 0.9, Math.sin(c.heading) * c.v, Math.cos(c.heading) * c.v, 0.4);
    return best;
  }

  private throwIt(): void {
    const g = this.g, f = g.foot, o = this.held!, at = this.aim(24);
    if (at) f.turnTo(at.x, at.z);
    f.pose('aim');
    this.strikeT = 0.4;
    this.later(0.15, () => {
      f.pose('throw');
      if (this.held !== o || !f.person) return;
      handAt(f.person, 'R', this.hand);
      this.drop(false);
      this.fling(o, this.hand.x, Math.max(f.y + 1.45, this.hand.y), this.hand.z, at, this.things.speedOf(o.kind));
      sfx.swing();
      if (at && Math.random() < 0.35) this.later(0.1, () => g.mouth.say('x.m3', f.at, 'b-me'));
    });
    this.later(0.4, () => f.pose('idle'));
  }

  private fling(o: Thing, x: number, y: number, z: number, at: { x: number; z: number; y: number; vx: number; vz: number } | null, v: number): void {
    const f = this.g.foot;
    if (!at) { this.things.launch(o, x, y, z, Math.sin(f.heading) * v + f.vx * 0.6, 3.4, Math.cos(f.heading) * v + f.vz * 0.6); return; }
    // where he will be when it gets there
    const t0 = Math.hypot(at.x - x, at.z - z) / v, tx = at.x + at.vx * t0, tz = at.z + at.vz * t0, d = Math.hypot(tx - x, tz - z) || 1;
    this.things.launch(o, x, y, z, ((tx - x) / d) * v, this.things.liftFor(d, v, at.y - y), ((tz - z) / d) * v);
  }

  /** Empty the hand. `fall`: it drops to the ground. */
  private drop(fall: boolean): void {
    const o = this.held, f = this.g.foot;
    if (!o) return;
    this.held = null;
    if (f.person) holdIn(f.person, 'R', null);
    if (fall) { this.things.launch(o, f.x + Math.sin(f.heading) * 0.35, f.y + 0.9, f.z + Math.cos(f.heading) * 0.35, f.vx * 0.5, 0.6, f.vz * 0.5); o.live = false; }
  }
  /** Both hands are needed for something else. */
  empty(): void { this.drop(true); }
  /** He is on the ground himself. */
  dropped(): void {
    this.drop(true);
    this.queue = this.queue.filter((q) => q.t > 0.6);
    this.strikeT = 0;
    this.g.foot.pose('idle');
    if (this.g.foot.loaded) this.letGo(0.5, 1.4);
  }

  private burstOn(o: Thing, p: Ped): void {
    o.x = p.x; o.y = p.y + 1.55; o.z = p.z; o.vx = o.vz = 0;
    sfx.splat(1);
    this.things.burst(o);
    this.waste(p);
  }
  /** Somebody always minds about the watermelon. */
  private waste(near: { x: number; z: number }): void {
    const g = this.g;
    const lady = g.peds.list.find((q) => q.p.look.female && adult(q) && q.state === 'walk' && Math.hypot(q.x - near.x, q.z - near.z) < 16);
    if (lady && g.time > this.wasteT) { this.wasteT = g.time + 30; this.later(0.6, () => { if (g.mouth.say('x.t2', lady, 'b-angry')) g.peds.watch(lady, 'ask', 2.6); }); }
  }
  private wasteT = 0;

  /** It flew into somebody. */
  private struck(o: Thing, p: Ped, v: number): void {
    const g = this.g, f = g.foot, hard = this.things.hardOf(o.kind);
    if (o === this.box) sfx.bump();
    if (o.kind === 'ball') {
      sfx.ball(0.8);
      if (v < 13 || !adult(p)) { this.passBack(o, p); return; }
    }
    if (o.kind === 'tomato') {
      sfx.splat(0.6);
      this.things.burst(o);
      if (!adult(p)) { g.peds.rush(p, f.x, f.z, 3); return; }
      if (!p.p.look.female) g.mouth.say('x.t1', p, 'b-angry'); else g.mouth.say('x.w1', p, 'b-angry');
      this.offence(p, 0.4);
      if (fair(p) && Math.random() < 0.4 && !g.peds.after) g.peds.chase(p, 9); else g.peds.watch(p, 'angry', 3);
      return;
    }
    if (o.kind === 'melon') this.burstOn(o, p); else if (o.kind === 'slipper') sfx.slap(); else if (o.kind !== 'ball') { sfx.punch(); }
    if (!adult(p)) { g.peds.rush(p, f.x, f.z, 5); return; }
    if (fair(p) && hard >= 0.5) {
      const d = Math.hypot(o.vx, o.vz) || 1;
      p.hp -= hard > 0.8 ? 2 : 1;
      g.peds.knock(p, 1.2 + hard, (o.vx / d) * (2 + hard * 3), (o.vz / d) * (2 + hard * 3));
      this.offence(p, 1);
    } else {
      g.mouth.say(p.p.look.female ? 'x.w2' : p.p.look.age === 'elder' ? 'x.o1' : this.next('x.v1', 'x.v5'), p, 'b-angry');
      g.peds.watch(p, 'angry', 3.4);
      this.offence(p, 0.5);
    }
  }

  /** Nobody in Tashkent lets a football roll past. */
  private passBack(o: Thing, p: Ped): void {
    const g = this.g, f = g.foot;
    o.vx = o.vz = 0; o.vy = 1.5;
    if (!g.mouth.busy && !p.p.look.female && adult(p)) g.mouth.say('x.t3', p); else g.mouth.text('c.fr.pass', p);
    g.peds.watch(p, 'idle', 2.4);
    this.later(0.75, () => {
      if (!this.things.list.includes(o) || o.state === 'hand' || Math.hypot(o.x - p.x, o.z - p.z) > 3) return;
      p.p.pose = 'kick';
      sfx.ball(0.9);
      const d = Math.hypot(f.x - o.x, f.z - o.z) || 1, v = Math.min(13, 5 + d * 0.7);
      this.things.launch(o, o.x, o.y + 0.05, o.z, ((f.x - o.x) / d) * v, 1.6 + d * 0.1, ((f.z - o.z) / d) * v);
      o.live = false;
      this.later(0.3, () => { if (p.state === 'idle' || p.state === 'busy') p.p.pose = 'idle'; });
      g.kind();
    });
  }

  private kickBall(o: Thing, v: number, up: number): void {
    const f = this.g.foot, at = v > 9 ? this.aim(26) : null;
    sfx.ball(Math.min(1, v / 14));
    if (at && v > 9) { const d = Math.hypot(at.x - o.x, at.z - o.z) || 1; this.things.launch(o, o.x, o.y + 0.04, o.z, ((at.x - o.x) / d) * v, this.things.liftFor(d, v, 0.7), ((at.z - o.z) / d) * v); }
    else this.things.launch(o, o.x, o.y + 0.04, o.z, Math.sin(f.heading) * v, up, Math.cos(f.heading) * v);
    if (v < 9) o.live = false;
  }

  /** It flew into a car. */
  private bang(o: Thing, b: Body, v: number, x: number, z: number): void {
    const hard = this.things.hardOf(o.kind), k = Math.min(1, v / 16) * hard, g = this.g;
    if (o.kind === 'tomato' || o.kind === 'melon') { sfx.splat(o.kind === 'melon' ? 1 : 0.6); this.things.burst(o); } else sfx.tin(0.4 + k);
    if (o.kind === 'stone') { crashSound(0.25); g.fume.shards(x, 1, z, 0, 0, 0, 0, 0.15, 0xdadada); }
    if (b.mine) { if (hard > 0.5) g.dentMine(x, z, k * 0.4); return; }
    if (b.unit) { g.services.report('c.v.car', 'police', true); return; }
    if (b.car) { if (hard > 0.3) g.traffic.dent(b.car, x, z, k * 0.5); this.annoy(b.car, o.kind === 'melon' || o.kind === 'tomato' ? 'x.v5' : this.next('x.v5', 'x.v2')); }
  }

  /** The sound of it meeting a wall or the ground. */
  thud(o: Thing): void {
    const f = this.g.foot, d = Math.hypot(o.x - f.x, o.z - f.z), k = Math.min(1, Math.hypot(o.vx, o.vy, o.vz) / 10) * (8 / (8 + d));
    if (k < 0.05) return;
    if (o.kind === 'ball') sfx.ball(k); else if (o.kind === 'melon' || o.kind === 'tomato') { sfx.splat(o.kind === 'melon' ? 0.3 + k : k); if (o.kind === 'melon') this.waste(o); } else if (o.kind === 'parcel') sfx.bump(); else sfx.clack(k * 1.4);
  }

  // ---- express delivery through the air ----------------------------------------------------------------

  private letGo(v: number, up: number): void {
    const f = this.g.foot, o = this.things.add('parcel', f.x, f.y + 1.2, f.z);
    f.carry(false);
    this.box = o;
    this.things.launch(o, f.x + Math.sin(f.heading) * 0.45, f.y + 1.15, f.z + Math.cos(f.heading) * 0.45, Math.sin(f.heading) * v + f.vx * 0.7, up, Math.cos(f.heading) * v + f.vz * 0.7);
  }

  private toss(): void {
    const g = this.g, f = g.foot, to = g.jobs.catcher();
    if (to && Math.hypot(to.x - f.x, to.z - f.z) < 13) f.turnTo(to.x, to.z);
    f.pose('give');
    this.strikeT = 0.45;
    this.later(0.12, () => {
      if (!f.loaded) return;
      const d = to ? Math.hypot(to.x - f.x, to.z - f.z) : 99, v = this.things.speedOf('parcel');
      if (d < 13) this.letGo(d < 3 ? 5 : v, this.things.liftFor(d - 0.45, d < 3 ? 5 : v, 0)); else this.letGo(v, 3.2);
      sfx.swing();
      g.mouth.say('x.m3', f.at, 'b-me', true);
    });
    this.later(0.5, () => f.pose('idle'));
  }

  private boxDown(o: Thing): void {
    const g = this.g, to = g.jobs.catcher();
    if (to && Math.hypot(o.x - to.x, o.z - to.z) < 2.7 && Math.hypot(o.x - g.foot.x, o.z - g.foot.z) > 1.5) { this.things.remove(o); this.box = null; g.jobs.flown(); return; }
    g.reliability(-1);
    toast(t('c.fr.box'), 'bad', 3400);
  }

  // ---- words ------------------------------------------------------------------------------------------

  /** He says what he thinks of whoever is nearest. */
  private shout(): void {
    const g = this.g, f = g.foot;
    if (g.mouth.busy) return;
    let who: { x: number; z: number; ped: Ped | null; car: AiCar | null } | null = null, bd = 9;
    for (const p of g.peds.list) { const d = Math.hypot(p.x - f.x, p.z - f.z); if (d < bd && p.state !== 'down' && adult(p)) { bd = d; who = { x: p.x, z: p.z, ped: p, car: null }; } }
    for (const c of g.traffic.cars) { const d = Math.hypot(c.x - f.x, c.z - f.z) + 1.5; if (d < bd) { bd = d; who = { x: c.x, z: c.z, ped: null, car: c }; } }
    if (who) f.turnTo(who.x, who.z);
    const line = f.pace > 4.4 && who?.ped ? 'x.m5' : who?.car ? this.next('x.d1', 'x.d2', 'x.d3', 'x.d5') : this.next('x.d1', 'x.d5', 'x.d6', 'x.m5');
    g.mouth.say(line, f.at, 'b-me');
    if (!f.loaded && !this.held) { f.pose('angry'); this.later(1.5, () => f.pose('idle')); }
    this.temper += 0.15;
    const p = who?.ped, c = who?.car;
    if (p && p.role === 'none' && p.state !== 'chase' && p.state !== 'busy') this.later(1.7, () => {
      const r = Math.random(), lady = !!p.p.look.female;
      if (!f.active || p.state === 'down') return;
      if (r < 0.22 && fair(p) && !g.peds.after) { g.mouth.say('x.v2', p, 'b-angry', true); g.peds.chase(p, 9); return; }
      if (r < 0.34) { g.mouth.text(pick(['c.fr.what1', 'c.fr.what2']), p); g.peds.rush(p, f.x, f.z, 4); return; }
      g.peds.watch(p, 'angry', 3);
      this.wait(() => g.mouth.say(this.next(...(lady ? ['jr.pf1.1', 'jr.pf2.1', 'jr.pf2.2'] : ['jr.pm1.2', 'x.v5'])), p, 'b-angry'));
    });
    else if (c) this.later(1.8, () => { g.traffic.answer(c); if (Math.random() < 0.25) this.annoy(c, 'x.v2'); });
  }
  /** As soon as nobody else is talking. */
  private wait(f: () => boolean, left = 6): void { if (!f() && left > 0) this.later(0.5, () => this.wait(f, left - 1)); }

  // ---- every frame ---------------------------------------------------------------------------------------

  update(dt: number): void {
    const g = this.g, f = g.foot;
    this.coolT -= dt; this.strikeT -= dt;
    this.temper = Math.max(0, this.temper - dt / 25);
    for (let i = 0; i < this.queue.length; i++) { const q = this.queue[i]; q.t -= dt; if (q.t <= 0) { this.queue.splice(i--, 1); q.f(); } }
    g.peds.prey = f.active ? f : null;
    this.things.update(dt, f.active ? { x: f.x, y: f.y, z: f.z, free: f.free && !this.held && !f.loaded } : null);
    if (!f.active) return;
    // a ball at his feet comes along
    if (f.pace > 1 && !f.flying) { const b = this.things.within(f.x, f.z, 0.55, f.y); if (b?.kind === 'ball') this.kickBall(b, f.pace * 1.35 + 0.6, 0.5); }
    const near = !this.held && !f.loaded && f.free ? this.things.within(f.x, f.z, 2.1, f.y) : null;
    g.input.setGrab(this.held || f.loaded ? 'throw' : near ? 'grab' : '');
    this.legend -= dt;
    g.hud.setTip(hasKeys() ? (this.legend > 0 ? t('c.fr.keys') : near ? 'G — ' + t('c.th.' + near.kind) : this.held ? 'G — ' + t('c.fr.throw') + ' · F — ' + t('c.fr.hit') : null) : this.legend > 0 ? t('c.fr.thumbs') : null);
  }

  /** Out of the car: the first times with a word about what is possible. */
  begin(): void {
    const c = save().courier;
    if (c.walks < 4) { c.walks++; this.legend = hasKeys() ? 11 : 7; }
  }

  /** The job is over, and with it the parcel that lay about. */
  unbox(): void { if (this.box) { this.things.remove(this.box); this.box = null; } }

  /** Nothing is left of it all. */
  clear(): void {
    this.drop(false);
    this.queue.length = 0;
    this.box = null;
    this.things.clear();
    this.temper = this.rated = this.filmed = 0;
    this.strikeT = this.coolT = this.legend = 0;
    this.g.peds.calm();
    this.g.hud.setTip(null);
  }
  dispose(): void { this.clear(); this.things.dispose(); }
}
