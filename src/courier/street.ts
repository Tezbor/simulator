// What happens to a courier between two parcels: people who cross wherever they like, an inspector whose
// camera is off, somebody going the same way, and a stomach that cannot wait. All of it can be driven past.
import * as THREE from 'three';
import { h, pick, vibrate } from '../shared/dom';
import { dist, som, t, tr } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { save } from '../shared/store';
import { toast } from '../shared/ui';
import { SERVICE, buildCar, type CarMesh } from '../engine/cars';
import { holdIn, randomLook, type Person, type PersonLook, type Pose } from '../engine/people';
import { wantFolk } from '../engine/folk';
import { insideSolid, type Solid } from '../engine/solid';
import { Actor, Shots } from '../life/actors';
import { LOOKS } from '../life/cast';
import { held, type Held } from '../life/held';
import { heard, Talk, voice } from '../talk/talk';
import { streetVoice } from '../talk/who';
import type { Poi, PoiType, Pose as Along, Segment } from './city';
import { FINES, RULES, STREET, TOY } from './config';
import type { Game } from './game';
import type { Action } from './hud';
import { planRoute } from './nav';
import { COPS, copLook, lawTalk, type Cop } from './law';
import type { Ped } from './peds';
import { draw, MEET, play, SAYYOH, type MeetSkit } from './skits';
import type { Obstacle } from './traffic';
import { Wedding } from './wedding';
import './strings.street';

export type Errand = 'check' | 'ride' | 'wc' | 'lunch' | 'toy' | 'meet';

/** The shift ended or the scene was cleared: whoever still waits for a line stops here. */
class Cut extends Error {}

/** What a scene may do; every step first makes sure that the scene is still on. */
export interface Scene {
  say(...ids: string[]): Promise<void>;
  pick(...ids: string[]): Promise<number>;
  wait(sec: number): Promise<void>;
  walk(a: Actor, to: { x: number; z: number } | { x: number; z: number }[], speed?: number, gait?: Person['pose']): Promise<void>;
}

/** What stands around the car in a scene that somebody else has written. */
export interface Stand {
  /** a point next to the car: metres to its right and to its front */
  at(right: number, ahead: number): { x: number; z: number };
  add(id: string, look: PersonLook, x: number, z: number, heading?: number): Actor;
  /** the driver gets out */
  out(look?: PersonLook): Actor;
  /** the same place for the camera, or a few steps round the thing it looks at, so that no trunk or lamp post is in the way */
  sight(eye: { x: number; z: number }, to: { x: number; z: number }): { x: number; z: number };
  shots: Shots;
}

/** A free stretch at the right-hand kerb, with the traffic along (tx, tz) and the pavement towards (nx, nz). */
export interface Kerb { seg: Segment; s: number; dir: 1 | -1; x: number; z: number; tx: number; tz: number; nx: number; nz: number }

interface Post { at: Kerb; mesh: CarMesh; cop: Actor; phase: 'wait' | 'called' | 'talk' | 'over'; who: Cop; fast: boolean }
interface Fare { n: number; at: Kerb; who: string; a: Actor | null; phase: 'waiting' | 'riding' | 'talk' | 'over'; hailed: boolean; drop: { x: number; z: number } | null; fresh: number }
interface Rush { left: number; all: number; poi: Poi | null; phase: 'app' | 'go' | 'in'; said: number; shown: number }


/** Who asks for a lift (t1.*, t2.* …): what he pays, what he carries, and how many lines he has before the last one. */
const FARES: { who: string; pay: number; snack?: number; bag?: Held; films?: boolean; end?: number; thanks?: Pose }[] = [
  { who: 'ota', pay: 15_000, thanks: 'omin' }, { who: 'qiz', pay: 10_000, end: 9 }, { who: 'aka', pay: 20_000 }, { who: 'xola', pay: 15_000, snack: 25, bag: 'bag', thanks: 'give' },
  { who: 'shaxmat', pay: 20_000, bag: 'board' }, { who: 'futbol', pay: 25_000, bag: 'ball' }, { who: 'bloger', pay: 15_000, films: true, thanks: 'film' },
];
const OLD: Record<string, PersonLook> = { pm3: randomLook(() => 0.3, { female: false, age: 'elder' }), pf3: randomLook(() => 0.3, { female: true, age: 'elder' }) };
const MOYKA: PersonLook = { shirt: 0x1f6fb0, pants: 0x23262b, skin: 0xc8946a, hair: 0x17120f, outfit: 'tshirt', real: { years: 24, wear: 'polo', cut: 'crop', gear: ['cap'] } };
const JAY = { o: ['jay.o1', 'jay.o2'], b: ['jay.b1', 'jay.b2'], m: ['jay.m1', 'jay.m2', 'jay.m3', 'jay.m4', 'jay.m5', 'jay.m6', 'jay.m7'], f: ['jay.f1', 'jay.f2', 'jay.f3'] };

/** What a day brings besides parcels: two things and no more, for the parcels are what he is here for. The first day only
 *  a wedding; then they take turns. When, in minutes of the day, as the first or the second thing: */
const WHEN: Record<Errand, [number, number][]> = {
  toy: [[TOY.from, TOY.from + 30]], lunch: [[725, 725]], ride: [[630, 700], [930, 1010]], check: [[630, 700], [930, 1010]], wc: [[630, 700], [930, 1010]], meet: [[600, 700], [900, 1010]],
};
const DAYS: Errand[][] = [['toy'], ['meet', 'ride'], ['check', 'meet'], ['lunch', 'ride'], ['toy', 'meet'], ['meet', 'wc'], ['ride', 'check'], ['lunch', 'meet'], ['toy', 'ride'], ['meet', 'check'], ['wc', 'meet']];

export class Street {
  /** people are talking and the car stands: nothing else begins, and the clock waits */
  scene = false;
  /** the seat remembers something the driver would like to forget */
  dirty = false;
  private actors: Actor[] = [];
  private cast: Record<string, Actor> = {};
  private shots: Shots;
  private epoch = 0;
  private since = 0;
  plan: { at: number; what: Errand }[] = [];
  private gap = 10;
  private jayT = 16;
  private runner: { ped: Ped; near: number; t: number; hit: boolean; line: string } | null = null;
  private post: Post | null = null;
  private fare: Fare | null = null;
  /** somebody by the road who wants to tell or ask him something */
  private meet: { k: MeetSkit; at: Kerb; a: Actor; hailed: boolean } | null = null;
  private rush: Rush | null = null;
  /** the wedding in the house nearest to the player */
  toy: Wedding | null = null;
  /** the wedding plov of today has been eaten */
  osh = false;
  private toyT = 0;
  /** where one is invited to a wedding this morning */
  private bid: { p: Poi; d: number; till: number } | null = null;
  private small: Talk;
  private big: Talk | null = null;
  private last = '';
  private lead = 'me';
  private along: Along = { x: 0, z: 0, tx: 0, tz: 1 };
  private solids: Solid[] = [];
  private stall: THREE.Group | null = null;
  private foam: THREE.InstancedMesh | null = null;
  private smellT = 4;
  /** metres to the customer when the driver had to leave the way, and until when the day waits for him */
  private left: { m: number; till: number } | null = null;
  /** the nearest teahouse, offered for a while at noon */
  private tea: { p: Poi; d: number; till: number } | null = null;

  constructor(private g: Game) {
    this.shots = new Shots(g.place);
    this.small = new Talk(g.el, { wait: (s) => g.wait(s), cls: 'low', with: (who) => this.who(who) });
  }

  // ---- when what happens -----------------------------------------------------------------------------

  onShiftStart(): void {
    this.clear();
    this.osh = false; this.g.party.seen.clear();
    const n = save().courier.shifts, day = DAYS[n < DAYS.length ? n : 1 + ((n - 1) % (DAYS.length - 1))];
    this.plan = day.map((what) => { const [a, b] = WHEN[what][day.indexOf(what)]; return { at: a + Math.random() * (b - a), what }; });
    this.gap = 12;
    this.jayT = n ? 30 : 60;
  }

  /** Somebody talks, sits in the car or is in a hurry: no time for offers. */
  get busy(): boolean { return this.scene || !!this.rush || !!this.post || this.fare?.phase === 'riding'; }
  /** Somebody has the word. */
  get talks(): boolean { return this.scene || this.small.on || !!this.big?.on; }
  /** Off the way for a private reason, or on the way back from it: the working day hardly moves on. */
  get aside(): boolean {
    const g = this.g;
    if (g.jobs.detour?.aside) return true;
    if (!this.left) return false;
    if (!g.jobs.job || g.time > this.left.till || (g.route && !g.jobs.detour && g.route.total <= this.left.m)) { this.left = null; return false; }
    return true;
  }
  /** Before the trip: how far it still was to the customer. */
  leave(): void {
    const g = this.g;
    if (this.left) this.left.till = Infinity; else if (g.jobs.job && g.route && !g.jobs.detour) this.left = { m: g.route.total + 30, till: Infinity };
  }
  /** After it: time to get back to where he left. */
  back(): void { if (this.left) this.left.till = this.g.time + 180; }
  /** The nearest of its kind by road, not as the crow flies. */
  private nearest(type: PoiType): { p: Poi; d: number } {
    const g = this.g, c = g.car;
    return g.city.poisOf(type).map((p) => ({ p, d: planRoute(g.city, c.x, c.z, c.heading, { x: p.x, z: p.z, front: p.front }).total })).sort((a, b) => a.d - b.d)[0];
  }
  private guide(p: Poi): void { this.g.jobs.setDetour({ x: p.x, z: p.z, front: p.front, label: tr(p.name), r: p.r + 2, aside: true }); }
  /** Nothing else is going on that a scene would get in the way of. */
  private free(): boolean {
    const g = this.g;
    return g.mode === 'drive' && g.blocking === 0 && !g.works.hold && !this.scene && !this.post && !this.fare && !this.rush && !this.small.on && !g.services.busy() && !g.jobs.offer && !g.jobs.detour && !g.jobs.busy() && !g.calls.on && (!this.toy || this.toy.away > 60);
  }

  update(dt: number): void {
    const g = this.g;
    if (g.hasty && this.scene) for (const a of this.actors) a.arrive();
    for (const a of this.actors) a.update(dt);
    if (g.mode === 'drive') {
      this.gap -= dt;
      const p = this.plan[0];
      // osh is eaten in the morning
      if (p?.what === 'toy' && g.clock > TOY.till) this.plan.shift();
      else if (p && this.gap <= 0 && g.clock >= p.at && this.free()) {
        if (this.start(p.what)) { this.plan.shift(); this.gap = STREET.gapSec; } else this.gap = 1.4;
      }
      this.jay(dt);
      this.watchFare();
      this.watchMeet();
      this.watchRush(dt);
    }
    this.halls(dt);
    this.watchPost();
    this.smell(dt);
    for (let i = this.actors.length - 1; i >= 0; i--) {
      const a = this.actors[i];
      if (!a.walking && a.pose === 'idle' && !Object.values(this.cast).includes(a) && a !== this.post?.cop && a !== this.fare?.a && a !== this.meet?.a && Math.hypot(a.x - g.car.x, a.z - g.car.z) > 90) { a.remove(); this.actors.splice(i, 1); }
    }
  }

  /** Begins an errand now if the place allows it. Also for tests. */
  start(what: Errand): boolean {
    if (what === 'check') return this.setPost();
    if (what === 'ride') return this.setFare();
    if (what === 'meet') return this.setMeet();
    if (what === 'wc') return this.setRush();
    if (what === 'toy') return this.setToy();
    toast(t('c.st.lunch'), 'info', 5200);
    this.tea = { ...this.nearest('choyxona'), till: this.g.time + 45 };
    sfx.nav();
    return true;
  }

  /** Somebody gets married every day of the year: the people of the nearest house are there when one can see them. */
  private halls(dt: number): void {
    const g = this.g;
    if (this.toy) { this.toy.update(dt); if (this.toy.away > 300) { this.toy.dispose(); this.toy = null; } return; }
    if ((this.toyT -= dt) > 0 || (g.mode !== 'drive' && g.mode !== 'foot')) return;
    this.toyT = 0.5;
    const me = g.mode === 'foot' ? g.foot : g.car, p = g.city.poisOf('hall').find((q) => Math.hypot(q.doorX - me.x, q.doorZ - me.z) < 235);
    if (!p) return;
    this.toy = new Wedding(g, this, p);
    // a groom needs a suit, on a phone as well
    void wantFolk('m', { wear: ['suit'], hair: ['side', 'receding'] }, g.quality === 'low');
    void wantFolk('f', { hair: ['bun', 'wavy'] }, g.quality === 'low');
  }
  /** An invitation for this morning, to the house nearest by road. */
  private setToy(): boolean {
    if (this.osh || !this.g.city.poisOf('hall').length) return true;
    this.bid = { ...this.nearest('hall'), till: this.g.time + 60 };
    toast(t('c.ty.bid', tr(this.bid.p.name)), 'info', 6200);
    sfx.nav();
    return true;
  }

  /** The next of a few variants: none twice before all have had their turn. */
  private next(key: string, all: string[]): string { return draw('st.' + key, all); }

  // ---- places by the road ------------------------------------------------------------------------------

  /** A free kerb on the way ahead, `min` to `max` metres from here. */
  private roadside(min: number, max: number, room = 12): Kerb | null {
    const g = this.g, c = g.car, pts = g.target && g.route ? g.route.pts : null;
    if (!pts || pts.length < 2) {
      for (let d = min; d < max; d += 6) { const k = this.kerb(c.x + c.fx * d, c.z + c.fz * d, c.fx, c.fz, room); if (k) return k; }
      return null;
    }
    let gone = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l < 0.1) continue;
      for (let s = 0; s < l; s += 5) {
        if (gone + s < min) continue;
        if (gone + s > max) return null;
        const k = this.kerb(a.x + ((b.x - a.x) * s) / l, a.z + ((b.z - a.z) * s) / l, (b.x - a.x) / l, (b.z - a.z) / l, room);
        if (k) return k;
      }
      gone += l;
    }
    return null;
  }

  kerb(x: number, z: number, hx: number, hz: number, room: number): Kerb | null {
    const city = this.g.city, loc = city.locate(x, z), seg = loc.seg;
    if (!seg || !seg.open || seg.road.cls > 2 || loc.s === undefined || loc.s < room + 8 || loc.s > seg.len - room - 8) return null;
    const p = city.pose(seg, loc.s, this.along), k = p.tx * hx + p.tz * hz, dir: 1 | -1 = k >= 0 ? 1 : -1;
    if (Math.abs(k) < 0.85 || (dir < 0 && seg.r === 0) || !(dir > 0 ? seg.walkR : seg.walkL)) return null;
    const tx = p.tx * dir, tz = p.tz * dir, nx = -tz, nz = tx, off = seg.road.half - 1.4, kx = p.x + nx * off, kz = p.z + nz * off;
    if (city.plots.some((s) => city.onForecourt(s, kx, kz, 16)) || city.pois.some((q) => Math.hypot(q.x - kx, q.z - kz) < 24)) return null;
    const free = (o: number, r: number): boolean => { const qx = p.x + nx * (seg.road.half + o), qz = p.z + nz * (seg.road.half + o); return !city.collidersNear(qx, qz, this.solids).some((s) => insideSolid(s, qx, qz, r)); };
    return free(1.2, 1) ? { seg, s: loc.s, dir, x: kx, z: kz, tx, tz, nx, nz } : null;
  }

  // ---- scenes: who is in the picture, and what they do ---------------------------------------------------

  private actor(look: PersonLook, x: number, z: number, heading = 0): Actor {
    const a = new Actor(this.g.place, look, x, z, heading);
    this.actors.push(a);
    return a;
  }
  private drop(a: Actor | null | undefined): void {
    if (!a) return;
    a.remove();
    const i = this.actors.indexOf(a);
    if (i >= 0) this.actors.splice(i, 1);
    for (const k in this.cast) if (this.cast[k] === a) delete this.cast[k];
  }

  /** The one who says the next line, filmed over the shoulder of the one he says it to. */
  private who(who: string): Person | null {
    const a = this.cast[who];
    if (!a) return null;
    if (this.scene) {
      const other = this.cast[this.last !== who && this.last ? this.last : who === 'me' ? this.lead : 'me'] ?? Object.values(this.cast).find((q) => q !== a);
      if (other) {
        a.eye = { x: other.x, z: other.z }; other.eye = { x: a.x, z: a.z };
        if (!a.shot) this.shots.over(a, other, who === 'me' ? -this.side : this.side);
      }
      if (a.shot) this.shots.from(...a.shot);
      this.last = who;
    }
    return a.p;
  }
  /** what somebody is called in this scene */
  private names: Record<string, string> = {};
  /** on which side of the line between them the camera stands */
  private side = 1;

  private begin(lead: string, side = 1): void {
    const g = this.g;
    this.scene = true;
    this.g.jobs.hush();
    this.side = side; this.lead = lead; this.last = '';
    this.since = g.time;
    this.small.hide();
    g.car.v = 0;
    g.setMode('scene');
    g.hud.show('scene');
    this.big = new Talk(g.el, { wait: (s) => g.wait(s), with: (who) => this.who(who), phone: (who) => who === 'police' && !this.cast.police, label: (who) => this.names[who] ?? (COPS.includes(who as Cop) ? t('who.police') : undefined) });
    g.camScene = (dt) => this.shots.update(dt);
  }

  private end(): void {
    const g = this.g;
    this.big?.close();
    this.big = null;
    this.drop(this.cast.me);
    this.scene = false;
    this.last = '';
    g.camScene = null;
    g.jobs.give(g.time - this.since);
    g.hud.show('play');
    if (g.mode === 'scene') g.setMode('drive');
    g.camYaw = g.car.heading;
  }

  /** Runs a scene to its end, or until everything is cleared away. */
  private play(f: (s: Scene) => Promise<void>): void {
    const mine = this.epoch, ok = <T>(v: T): T => { if (mine !== this.epoch) throw new Cut(); return v; };
    void f({
      say: async (...ids) => ok(await (this.big ?? this.small).say(...ids)),
      pick: async (...ids) => ok(await (this.big ?? this.small).pick(...ids)),
      wait: async (sec) => ok(await this.g.wait(sec)),
      walk: async (a, to, speed, gait) => ok(await a.walk(to, speed, gait)),
    }).catch((e) => { if (!(e instanceof Cut)) throw e; });
  }

  /** A scene among people who already stand there and stay when it is over; `cast` says who is who. */
  among(cast: Record<string, Actor>, lead: string, f: (s: Scene, on: Stand) => Promise<void>): Promise<void> {
    return new Promise((done) => this.play(async (s) => {
      const extra: Actor[] = [];
      this.begin(lead);
      Object.assign(this.cast, cast);
      try {
        await f(s, this.stand((id, a) => { extra.push(a); this.cast[id] = a; }));
      } finally { for (const k in cast) delete this.cast[k]; for (const a of extra) this.drop(a); }
      this.end();
      done();
    }));
  }
  private stand(put: (id: string, a: Actor) => void): Stand {
    return { at: (r, a) => this.beside(r, a), out: (look) => this.stepOut(look), shots: this.shots, sight: (e, o) => this.sight(e, o), add: (id, look, x, z, heading = 0) => { const a = this.actor(look, x, z, heading); put(id, a); return a; } };
  }

  /** A short scene next to the car, written elsewhere: a mechanic, a knock on the window. Ends when it has been played, never when it was cut. */
  show(lead: string, f: (s: Scene, on: Stand) => Promise<void>): Promise<void> {
    return new Promise((done) => this.play(async (s) => {
      const extra: string[] = [], w = this.g.car.spec.wid / 2 + 1.4, l = this.g.car.spec.len / 2 + 1;
      this.begin(lead);
      await f(s, this.stand((id, a) => { extra.push(id); this.cast[id] = a; }));
      this.end();
      for (const id of extra) {
        const a = this.cast[id];
        delete this.cast[id];
        if (a) { a.pose = 'idle'; a.eye = null; void a.walk([this.beside(w, l), this.beside(w + 1.2, l + 34)], 1.5); }
      }
      done();
    }));
  }

  private sight(eye: { x: number; z: number }, to: { x: number; z: number }): { x: number; z: number } {
    const dx = eye.x - to.x, dz = eye.z - to.z, len = Math.hypot(dx, dz), boxes = this.g.mesh.posts(eye.x, eye.z, []);
    for (const a of [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.35, -1.35]) {
      const q = { x: to.x + dx * Math.cos(a) - dz * Math.sin(a), z: to.z + dx * Math.sin(a) + dz * Math.cos(a) }, ux = (to.x - q.x) / len, uz = (to.z - q.z) / len;
      if (!boxes.some((b) => { const x = (b.x0 + b.x1) / 2 - q.x, z = (b.z0 + b.z1) / 2 - q.z, r = Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2, al = x * ux + z * uz; return al > -r - 0.3 && al < len && Math.abs(x * uz - z * ux) < r + 0.25 + al * 0.12; })) return q;
    }
    return eye;
  }

  /** Whatever was going on in the car ends here. `out`: the passenger would rather walk. */
  stop(out = false): void {
    const g = this.g, f = this.fare, c = g.car;
    if (this.scene) return;
    this.epoch++;
    this.small.stop();
    if (f?.phase === 'riding' && out) {
      const at = this.beside(c.spec.wid / 2 + 0.8, 0.3), a = this.actor(LOOKS[f.who], at.x, at.z, c.heading);
      sfx.door();
      g.hud.bubble(a.x, 2.4, a.z, t('c.wr.fare'), 3200, 'b-angry', a);
      void a.walk([this.beside(c.spec.wid / 2 + 3.2, 3), this.beside(c.spec.wid / 2 + 3.4, 46)], 4.2);
    }
    if (f?.a) f.a.pose = 'idle';
    if (f) delete this.cast[f.who];
    if (f || this.rush) { g.jobs.setDetour(null); g.hud.setAlert(null); }
    this.fare = null; this.meet = null; this.rush = null; this.runner = null; this.tea = null; this.left = null;
  }

  private get look(): PersonLook { return this.g.me; }

  /** The driver gets out on the kerb side and stands there, turned to the front of the car. */
  private stepOut(look = this.look): Actor {
    const c = this.g.car, w = c.spec.wid / 2 + 0.72;
    sfx.door();
    return (this.cast.me = this.actor(look, c.x - c.fz * w + c.fx * 0.35, c.z + c.fx * w + c.fz * 0.35, c.heading));
  }
  /** A point next to the car: metres to its right and to its front. */
  private beside(right: number, ahead: number): { x: number; z: number } {
    const c = this.g.car;
    return { x: c.x - c.fz * right + c.fx * ahead, z: c.z + c.fx * right + c.fz * ahead };
  }

  // ---- people who do not need a zebra ------------------------------------------------------------------

  private jay(dt: number): void {
    const g = this.g, c = g.car, v = Math.abs(c.v), r = this.runner;
    this.jayT -= dt;
    if (r) {
      const p = r.ped, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), ahead = dx * c.fx + dz * c.fz;
      r.t += dt;
      if (Math.abs(-dx * c.fz + dz * c.fx) < 7) r.near = Math.min(r.near, d);
      if (p.state === 'down') { this.runner = null; return; }
      const waited = v < 1.4 && d < 16 && r.t > 1, past = ahead < -0.5 && d < 40;
      if (waited || past || p.state !== 'dart') {
        this.runner = null;
        if (r.near < 17 && !this.small.on && !this.scene && !g.services.busy()) void this.scold(p);
      } else if (r.t > 14) this.runner = null;
      return;
    }
    if (this.jayT > 0 || c.kmh < 20 || g.works.on || this.scene || this.post || g.services.busy()) return;
    const loc = g.city.locate(c.x, c.z), seg = loc.seg;
    if (!seg || seg.road.cls > 2 || loc.s === undefined || seg.len < 90) return;
    const a = g.city.pose(seg, loc.s, this.along), dir = a.tx * c.fx + a.tz * c.fz >= 0 ? 1 : -1, both = !!seg.walkL && !!seg.walkR, need = v * 1.2 + (v * v) / 13 + 5;
    let best: Ped | null = null;
    for (const p of g.peds.list) {
      if (p.seg !== seg || p.role !== 'none' || p.state !== 'walk' || p.link || p.s < 14 || p.s > seg.len - 14) continue;
      const ds = (p.s - loc.s) * dir;
      // from the far side of a wide road he has to set out earlier
      const far = p.side === dir ? 0 : seg.road.half * 0.7;
      if (ds > need + far - 4 && ds < need + far + 7) { best = p; break; }
    }
    if (!(dir > 0 ? seg.walkR : seg.walkL)) return;
    if (best) {
      this.jayT = STREET.jay[0] + Math.random() * (STREET.jay[1] - STREET.jay[0]);
      if (Math.random() < 0.4) best.p.pose = 'phone';
      g.peds.dart(best, 1.7 + Math.random() * 0.6);
      this.runner = { ped: best, near: 99, t: 0, hit: false, line: '' };
    } else if (this.jayT < -0.8) {
      // nobody about: send somebody to a pavement far ahead, he will be there in time
      this.jayT = 0;
      const s = loc.s + dir * (need + 48);
      if (s > 20 && s < seg.len - 20) g.peds.bring(seg, !both || Math.random() < 0.7 ? dir : (-dir as 1 | -1), s, c.x, c.z, c.fx, c.fz);
    }
  }

  /** The window goes down. */
  private async scold(p: Ped): Promise<void> {
    const f = !!p.p.look.female, old = p.p.look.age === 'elder', line = this.next((old ? 'o' : 'j') + (f ? 'f' : 'm'), old ? (f ? JAY.b : JAY.o) : f ? JAY.f : JAY.m), mine = this.epoch, g = this.g, his = streetVoice(p.p.look);
    await this.small.say(line);
    if (mine === this.epoch && his && Math.random() < 0.7) {
      const back = `jr.${his}.${1 + Math.floor(Math.random() * 2)}`, d = Math.hypot(p.x - g.car.x, p.z - g.car.z);
      if (d < 45) { if (!heard(back)) g.hud.bubble(p.x, 2.4, p.z, t('v.' + back), 3000, 'b-angry'); void voice(back, { volume: Math.max(0.35, 1 - d / 60), p: p.p }); await g.wait(2.2); }
    }
    if (mine === this.epoch) this.small.hide();
  }

  // ---- a spot check: the inspector's camera is off --------------------------------------------------------

  private setPost(): boolean {
    const g = this.g, at = this.roadside(110, 230);
    // whoever has a friend there is not stopped
    if (g.lucky.friend) return true;
    if (!at) return false;
    const who = this.next('p', [...COPS]) as Cop;
    const mesh = buildCar(SERVICE.police.dims, SERVICE.police.look), hd = Math.atan2(at.tx, at.tz);
    mesh.group.position.set(at.x + at.tx * 11 + at.nx * 0.1, 0, at.z + at.tz * 11 + at.nz * 0.1);
    mesh.group.rotation.y = hd;
    g.world.scene.add(mesh.group);
    const cop = this.actor(copLook(who), at.x + at.nx * 0.55, at.z + at.nz * 0.55, hd + Math.PI);
    holdIn(cop.p, 'R', held('baton'));
    this.post = { at, mesh, cop, phase: 'wait', who, fast: false };
    return true;
  }

  private watchPost(): void {
    const g = this.g, p = this.post;
    if (!p) return;
    const c = g.car, dx = c.x - p.at.x, dz = c.z - p.at.z, ahead = -(dx * p.at.tx + dz * p.at.tz), d = Math.hypot(dx, dz);
    const on = Math.floor(g.time * 4) % 2 === 0;
    if (p.mesh.barA) p.mesh.barA.visible = on;
    if (p.mesh.barB) p.mesh.barB.visible = !on;
    if (p.phase === 'over' || p.phase === 'wait') {
      if (d > (p.phase === 'over' ? 130 : 330)) { g.world.scene.remove(p.mesh.group); p.mesh.free?.(); this.drop(p.cop); this.post = null; g.hud.setAlert(null); return; }
    }
    if (g.mode !== 'drive' || this.scene) return;
    p.cop.eye = d < 40 ? { x: c.x, z: c.z, h: 1.1 } : null;
    const inLine = Math.abs(dx * p.at.nx + dz * p.at.nz) < 12;
    if (p.phase === 'wait' && inLine && ahead > 30 && d < 200 && c.kmh > RULES.limitKmh + 4) p.fast = true;
    if (p.phase === 'wait' && inLine && ahead > 0 && ahead < 72) {
      p.phase = 'called';
      p.cop.pose = 'halt';
      sfx.whistle();
      g.hud.setAlert(t('c.st.check'), 'police');
      void this.small.say('pol.stop').then(() => this.small.hide());
    } else if (p.phase === 'called') {
      if (c.kmh < 3 && ahead > -9 && ahead < 24 && inLine) { p.phase = 'talk'; g.hud.setAlert(null); this.check(p); }
      else if (ahead < -14 || !inLine) {
        p.phase = 'over';
        p.cop.pose = 'idle';
        sfx.whistle();
        void voice('pol.run', { volume: 0.8, p: p.cop.p });
        g.hud.setAlert(null);
        g.services.pullOver('c.v.nostop', FINES.noStop, false);
      }
    }
  }

  private check(p: Post): void {
    this.play(async (s) => {
      const g = this.g, c = g.car, cop = p.cop;
      this.begin(p.who);
      this.cast[p.who] = cop;
      cop.pose = 'idle';
      const mine = this.beside(c.spec.wid / 2 + 0.72, 0.35), his = this.beside(c.spec.wid / 2 + 0.72, 1.75), cam = this.beside(2.7, -3.6);
      this.shots.from(cam.x, 1.75, cam.z, his.x, 1.25, his.z);
      await s.walk(cop, his, 2.1);
      const me = this.stepOut();
      cop.face(mine.x, mine.z); me.face(his.x, his.z, true);
      holdIn(cop.p, 'R', null);
      this.shots.two(me, cop);
      await s.wait(0.5);
      const v = await lawTalk({ s, cop, me, who: p.who, fast: p.fast, known: () => { this.names[p.who] = t('who.' + p.who); } });
      this.shots.two(me, cop, 1, 0.6);
      await s.wait(0.9);
      sfx.door();
      cop.pose = 'idle'; cop.eye = null;
      delete this.cast[p.who];
      p.phase = 'over';
      holdIn(cop.p, 'R', held('baton'));
      void cop.walk({ x: p.at.x + p.at.nx * 2.2, z: p.at.z + p.at.nz * 2.2 }, 1.5).then(() => cop.face(cop.x - p.at.tx, cop.z - p.at.tz));
      this.names = {};
      this.end();
      g.addTime(Math.round(v.turns * 0.6));
      if (v.kind > 0) g.kind();
      if (v.fine) g.pay(-v.fine, 'fines', true);
      toast(t('c.law.' + v.end, som(v.fine)), v.end === 'fine' ? 'bad' : v.end === 'warn' ? 'info' : 'good', 3800);
      this.gap = STREET.gapSec;
    });
  }

  // ---- somebody going the same way ---------------------------------------------------------------------------

  private setFare(): boolean {
    const g = this.g;
    if (!g.route || g.route.total < 420) return false;
    const at = this.roadside(105, 210);
    if (!at) return false;
    const n = Number(this.next('t', FARES.map((_, i) => String(i + 1)))), f = FARES[n - 1];
    const a = this.actor(LOOKS[f.who], at.x + at.nx * 0.75, at.z + at.nz * 0.75, Math.atan2(-at.tx - at.nx, -at.tz - at.nz));
    a.pose = 'wave';
    if (f.bag) holdIn(a.p, 'L', held(f.bag));
    if (f.films) holdIn(a.p, 'R', held('phone'));
    this.fare = { n, at, who: f.who, a, phase: 'waiting', hailed: false, drop: null, fresh: 0 };
    return true;
  }

  private watchFare(): void {
    const g = this.g, f = this.fare, c = g.car;
    if (!f || this.scene) return;
    if (f.phase === 'waiting') {
      const dx = f.at.x - c.x, dz = f.at.z - c.z, d = Math.hypot(dx, dz), ahead = dx * f.at.tx + dz * f.at.tz;
      if (!f.hailed && d < 46 && ahead > 0) {
        f.hailed = true;
        g.hud.setHint(t('c.st.ride.hint'));
        this.cast[f.who] = f.a!;
        void this.small.say(`t${f.n}.1`).then(() => { this.small.hide(); g.hud.setHint(null); });
      }
      if (ahead < -45 || d > 330) { if (f.a) f.a.pose = 'idle'; delete this.cast[f.who]; g.hud.setHint(null); this.fare = null; }
    } else if (f.phase === 'riding' && f.drop) {
      const d = Math.hypot(f.drop.x - c.x, f.drop.z - c.z);
      if (d < 16 && c.kmh < 3) this.dropOff(f);
      // forgot about him: he is let out where the car next stops for good
      else if (!g.jobs.detour && d > 60 && c.kmh < 1 && g.time - f.fresh > 90) this.dropOff(f);
    }
  }

  private takeIn(f: Fare): void {
    this.play(async (s) => {
      const g = this.g, c = g.car, a = f.a!;
      f.phase = 'talk';
      g.hud.setHint(null);
      this.begin(f.who);
      this.cast[f.who] = a;
      a.pose = 'idle';
      const door = this.beside(c.spec.wid / 2 + 0.7, 1.6), me = this.stepOut(), cam = this.beside(3.4, -2.6);
      this.shots.from(cam.x, 1.8, cam.z, a.x, 1.2, a.z);
      await s.walk(a, door, 1.8);
      a.face(me.x, me.z); me.face(a.x, a.z, true);
      await s.say(`t${f.n}.2`);
      sfx.door();
      this.drop(a);
      f.a = null;
      f.phase = 'riding';
      f.fresh = g.time;
      this.end();
      const at = this.roadside(280, 700, 6) ?? this.roadside(120, 280, 6);
      f.drop = at ? { x: at.x, z: at.z } : g.target ? { x: g.target.x, z: g.target.z } : { x: c.x + c.fx * 200, z: c.z + c.fz * 200 };
      g.jobs.setDetour({ ...f.drop, front: null, label: t('c.st.ride.to', t('who.' + f.who)), r: 13 });
      for (let k = 3; k < (FARES[f.n - 1].end ?? 8); k++) {
        await s.wait(k === 3 ? 1.6 : 0.5);
        while (this.scene || this.runner || g.services.busy() || f.phase !== 'riding') { if (f.phase !== 'riding') return; await s.wait(0.4); }
        await this.small.say(`t${f.n}.${k}`);
      }
      this.small.hide();
    });
  }

  private dropOff(f: Fare): void {
    this.play(async (s) => {
      const g = this.g, c = g.car, q = FARES[f.n - 1];
      f.phase = 'talk';
      g.jobs.setDetour(null);
      this.small.hide();
      this.begin(f.who);
      const me = this.stepOut(), at = this.beside(c.spec.wid / 2 + 0.72, 1.75);
      const a = (this.cast[f.who] = this.actor(LOOKS[q.who], at.x, at.z));
      if (q.bag) holdIn(a.p, 'L', held(q.bag));
      if (q.films) { holdIn(a.p, 'R', held('phone')); a.pose = 'film'; }
      a.face(me.x, me.z, true); me.face(a.x, a.z, true);
      await s.say(`t${f.n}.${q.end ?? 8}`);
      const r = await s.pick(`t${f.n}.a1`, `t${f.n}.b1`);
      // the money, or a hand on the heart; from grandfather a blessing, from auntie something hot in paper
      if (r === 0 || q.thanks === 'give') holdIn(a.p, 'R', held(r ? 'paper' : 'note'));
      a.pose = r === 0 ? 'give' : q.thanks ?? 'heart';
      // from the side, so that one sees it
      const d = Math.hypot(a.x - me.x, a.z - me.z) || 1, off = g.world.camera.aspect < 0.8 ? 2.9 : 2.2, mx = (me.x + a.x) / 2, mz = (me.z + a.z) / 2;
      a.shot = [mx - ((a.z - me.z) / d) * off, 1.62, mz + ((a.x - me.x) / d) * off, mx, 1.28, mz, 1.1];
      await s.say(`t${f.n}.${r ? 'b' : 'a'}2`);
      a.shot = null;
      holdIn(a.p, 'R', null);
      a.pose = 'wave';
      this.shots.two(me, a, 1, 0.4);
      await s.wait(0.8);
      a.pose = 'idle'; a.eye = null;
      delete this.cast[f.who];
      void a.walk([this.beside(c.spec.wid / 2 + 2.6, 4), this.beside(c.spec.wid / 2 + 2.6, 34)], 1.4);
      sfx.door();
      this.fare = null;
      this.end();
      if (r === 0) g.pay(q.pay, 'tips'); else g.kind();
      if (q.snack) g.rest(q.snack);
      this.gap = STREET.gapSec;
    });
  }

  // ---- somebody waves: fourteen small encounters ------------------------------------------------------------

  private setMeet(): boolean {
    const g = this.g;
    if (!g.route || g.route.total < 320) return false;
    const at = this.roadside(100, 210);
    if (!at) return false;
    const id = this.next('meet', MEET.map((x) => x.id)), k = MEET.find((x) => x.id === id)!;
    const a = this.actor(k.who === 'sayyoh' ? SAYYOH : LOOKS[k.who] ?? OLD[k.who], at.x + at.nx * 0.75, at.z + at.nz * 0.75, Math.atan2(-at.tx - at.nx, -at.tz - at.nz));
    a.pose = 'wave';
    if (k.hold) holdIn(a.p, 'R', held(k.hold));
    this.meet = { k, at, a, hailed: false };
    return true;
  }

  private watchMeet(): void {
    const g = this.g, m = this.meet, c = g.car;
    if (!m || this.scene) return;
    const dx = m.at.x - c.x, dz = m.at.z - c.z, d = Math.hypot(dx, dz), ahead = dx * m.at.tx + dz * m.at.tz;
    if (!m.hailed && d < 50 && ahead > 0) { m.hailed = true; g.hud.setHint(t('c.st.meet.hint', t('who.' + m.k.who).split(' · ')[0])); }
    if (ahead < -45 || d > 330) { m.a.pose = 'idle'; if (m.hailed) g.hud.setHint(null); this.meet = null; }
  }

  private talkTo(m: NonNullable<Street['meet']>): void {
    this.play(async (s) => {
      const g = this.g, c = g.car, a = m.a, who = m.k.who, mine = this.epoch;
      this.meet = null;
      g.hud.setHint(null);
      this.begin(who);
      this.cast[who] = a;
      a.pose = 'idle';
      const door = this.beside(c.spec.wid / 2 + 0.7, 1.7), me = this.stepOut(), cam = this.beside(3.4, -2.6);
      this.shots.from(cam.x, 1.8, cam.z, a.x, 1.2, a.z);
      await s.walk(a, door, 1.9);
      a.face(me.x, me.z); me.face(a.x, a.z, true);
      a.pose = m.k.pose;
      const got = await play(m.k.bits, {
        say: (id) => s.say(id), pick: (...ids) => s.pick(...ids), wait: (n) => s.wait(n), gone: () => mine !== this.epoch,
        act: (w, pose, hold) => { const x = this.cast[w]; if (!x) return; if (pose) x.pose = pose; if (hold !== undefined) holdIn(x.p, 'R', hold && held(hold)); },
      });
      a.pose = 'wave';
      await s.wait(0.8);
      a.pose = 'idle'; a.eye = null;
      delete this.cast[who];
      void a.walk([this.beside(c.spec.wid / 2 + 2.6, 4), this.beside(c.spec.wid / 2 + 2.6, 34)], 1.4);
      sfx.door();
      this.end();
      if (got.pay) g.pay(got.pay, 'tips');
      if (got.kind) g.kind();
      if (got.rest) g.rest(got.rest);
      this.gap = STREET.gapSec;
    });
  }

  // ---- the Hojat app ----------------------------------------------------------------------------------------

  private setRush(): boolean {
    this.rush = { left: 0, all: 1, poi: null, phase: 'app', said: 0, shown: -1 };
    this.play(async (s) => {
      sfx.rumble();
      await s.say('w.1', 'w.2');
      this.small.hide();
      while (this.g.blocking || this.g.services.busy()) await s.wait(0.3);
      this.hojat();
    });
    return true;
  }

  /** The page of the app: the three nearest, with what one wants to know at such a moment. */
  private hojat(): void {
    const g = this.g, c = g.car, r = this.rush!;
    const list = g.city.poisOf('wc').map((p) => ({ p, d: planRoute(g.city, c.x, c.z, c.heading, { x: p.x, z: p.z, front: p.front }).total })).sort((a, b) => a.d - b.d).slice(0, 3);
    const go = (i: number) => {
      const q = list[i];
      r.poi = q.p; r.phase = 'go';
      r.all = r.left = q.d / STREET.rushSpeed + STREET.rushSpare;
      this.guide(q.p);
    };
    const notes = ['c.st.wc.n1', 'c.st.wc.n2', 'c.st.wc.n3'];
    let picked = false;
    const s = g.modal([
      h('div', { class: 'hojat-top' }, h('b', null, 'Hojat'), h('span', null, t('c.st.wc.title'))),
      ...list.map((q, i) => h('button', { type: 'button', class: 'hojat-row', onclick: () => { picked = true; sfx.ok(); s.close(); go(i); } },
        h('span', { class: 'hojat-pin' }, 'WC'), h('span', { class: 'hojat-mid' }, h('b', null, g.city.streetAt(q.p.x, q.p.z).name), h('small', null, `★ ${(4.9 - i * 0.6).toFixed(1)} · ${t(notes[i])}`)), h('span', { class: 'hojat-end' }, h('b', null, dist(q.d)), h('small', null, som(STREET.wc))))),
      h('p', { class: 'hojat-foot' }, t('c.st.wc.foot')),
    ], { cls: 'phone hojat', title: t('c.st.wc.near'), dismissable: true, onClose: () => { if (!picked) go(0); } });
  }

  private watchRush(dt: number): void {
    const g = this.g, r = this.rush, c = g.car;
    if (!r || r.phase !== 'go' || !r.poi || this.scene) return;
    r.left -= dt;
    const sec = Math.max(0, Math.ceil(r.left)), k = r.left / r.all;
    if (sec !== r.shown) {
      r.shown = sec;
      g.hud.setAlert(t(k > 0.55 ? 'c.st.belly1' : k > 0.25 ? 'c.st.belly2' : 'c.st.belly3', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`), k > 0.25 ? 'warn' : 'police');
      if (sec % 9 === 0) { sfx.rumble(); if (save().settings.vibrate) vibrate(40); }
    }
    const line = ['w.3', 'w.4', 'w.5'][r.said];
    if (line && k < [0.72, 0.45, 0.2][r.said] && !this.small.on) { r.said++; void this.small.say(line).then(() => this.small.hide()); }
    if (Math.hypot(r.poi.x - c.x, r.poi.z - c.z) < r.poi.r + 5 && c.kmh < 4) this.relief(r.poi);
    else if (r.left <= 0) this.tooLate();
  }

  private relief(p: Poi): void {
    this.rush!.phase = 'in';
    this.play(async (s) => {
      const g = this.g, f = p.front, out = { x: -f.ix, z: -f.iz }, wall = { x: -f.iz, z: f.ix };
      g.jobs.setDetour(null);
      g.hud.setAlert(null);
      this.begin('opa', 1);
      // her table stands beside the door
      const by = (o: number, w: number) => ({ x: p.doorX + out.x * o + wall.x * w, z: p.doorZ + out.z * o + wall.z * w });
      const seat = by(1.1, 1.7), stand = by(2.5, 1.5);
      this.table(seat, Math.atan2(out.x, out.z));
      const chair = by(0.35, 1.7), opa = (this.cast.opa = this.actor(LOOKS.opa, chair.x, chair.z, Math.atan2(out.x, out.z)));
      opa.pose = 'hips';
      const me = this.stepOut(), mid = { x: (me.x + p.doorX) / 2 + wall.x * 1.6, z: (me.z + p.doorZ) / 2 + wall.z * 1.6 };
      const pm = (this.cast.pm1 = this.actor(LOOKS.pm1, mid.x, mid.z)), pf = (this.cast.pf1 = this.actor(LOOKS.pf1, mid.x + wall.x * 0.9, mid.z + wall.z * 0.9));
      pm.face(me.x, me.z, true); pf.face(me.x, me.z, true);
      const cam = by(3.4, -3.2);
      this.shots.from(cam.x, 1.8, cam.z, me.x, 1.1, me.z);
      me.eye = { ...stand };
      const run = s.walk(me, stand, 2.6, 'hurry');
      await s.wait(0.5);
      pm.eye = pf.eye = me;
      this.shots.follow(me);
      await s.say('w.pm1');
      await s.say('w.pf1');
      await run;
      this.shots.follow(null);
      me.pose = 'hurry';
      me.face(chair.x, chair.z); opa.pose = 'ask';
      this.last = '';
      await s.say('w.o1');
      const r = await s.pick('w.o2', 'w.o6');
      if (r === 0) { await s.say('w.o3', 'w.o4'); g.pay(-5000, 'other'); } else g.pay(-STREET.wc, 'other');
      opa.pose = 'give'; holdIn(opa.p, 'R', held('paper'));
      void s.walk(me, by(0.6, 0), 2.8, 'hurry').catch(() => undefined);
      const back = by(4.2, 1.2);
      this.shots.from(back.x, 1.9, back.z, p.doorX, 1.2, p.doorZ);
      await s.say('w.o5');
      this.drop(me);
      sfx.door();
      g.curtain(1.9);
      await s.wait(0.8);
      sfx.flush();
      await s.wait(1.2);
      holdIn(opa.p, 'R', null); opa.pose = 'idle';
      const door = by(1.0, -0.2), free = (this.cast.me = this.actor(this.look, door.x, door.z, Math.atan2(out.x, out.z)));
      free.pose = 'cheer';
      const cam2 = by(3.1, -0.4);
      this.big!.show('me', t('v.w.done'));
      this.shots.from(cam2.x, 1.7, cam2.z, door.x, 1.45, door.z, 1.1);
      await s.wait(await voice('w.done', { p: free.p }) + 0.4);
      free.pose = 'idle';
      this.last = 'me';
      await s.say('w.o7');
      this.drop(opa); this.drop(pm); this.drop(pf); this.table(null);
      this.rush = null;
      this.end();
      g.rest(12);
      this.gap = STREET.gapSec;
    });
  }

  private tooLate(): void {
    const g = this.g;
    this.rush = null;
    this.dirty = true;
    g.jobs.setDetour(null);
    g.hud.setAlert(null);
    sfx.accident();
    this.play(async (s) => {
      await s.say('w.f1');
      this.small.hide();
      while (g.blocking) await s.wait(0.3);
      const w = this.nearest('wash').p;
      await g.choose(t('c.st.acc.title'), t('c.st.acc.text', som(STREET.wash)), [{ label: t('c.st.acc.go'), cls: 'btn btn-primary' }]);
      this.guide(w);
    });
  }

  /** The little table with the price on it. */
  private table(at: { x: number; z: number } | null, turn = 0): void {
    const sc = this.g.world.scene;
    if (this.stall) { sc.remove(this.stall); this.stall.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); this.stall = null; }
    if (!at) return;
    const grp = (this.stall = new THREE.Group()), y = this.g.city.heightAt(at.x, at.z, 0.14);
    const add = (geo: THREE.BufferGeometry, color: number, x: number, h0: number, z: number) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.7 })); m.position.set(x, h0, z); m.castShadow = m.receiveShadow = true; grp.add(m); };
    add(new THREE.BoxGeometry(0.9, 0.04, 0.5), 0x8a6a48, 0, 0.74, 0);
    for (const x of [-0.4, 0.4]) for (const z of [-0.2, 0.2]) add(new THREE.BoxGeometry(0.04, 0.72, 0.04), 0x4a4d52, x, 0.36, z);
    for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 16), 0xf6f4ee, -0.3 + i * 0.12, 0.81, 0.05);
    add(new THREE.CylinderGeometry(0.09, 0.075, 0.09, 18), 0xb9bdc0, 0.25, 0.805, 0.02);
    grp.position.set(at.x, y, at.z);
    grp.rotation.y = turn;
    sc.add(grp);
  }

  /** What customers and passers-by cannot help noticing. */
  private smell(dt: number): void {
    const g = this.g, c = g.car;
    if (!this.dirty) return;
    this.smellT -= dt;
    if (this.smellT > 0 || g.mode !== 'drive' || c.kmh > 30) return;
    this.smellT = 0.5;
    g.fume.steam(c.x, c.y + 1.4, c.z, 0.7);
  }
  /** A customer at the door says it aloud, once per delivery. */
  async sniff(): Promise<void> {
    if (!this.dirty || this.small.on) return;
    await this.small.say('w.s1', 'w.s2');
    this.small.hide();
  }

  // ---- the car wash ---------------------------------------------------------------------------------------------

  private wash(): void {
    const dirty = this.dirty;
    this.play(async (s) => {
      const g = this.g, c = g.car, w = c.spec.wid / 2 + 0.72;
      if (g.jobs.detour) g.jobs.setDetour(null);
      this.begin('moyka');
      const me = this.stepOut(), at = this.beside(w, 1.75), a = (this.cast.moyka = this.actor(MOYKA, at.x, at.z));
      a.face(me.x, me.z, true); me.face(a.x, a.z, true);
      holdIn(a.p, 'R', held('hose'));
      await s.say(...(dirty ? ['w.m1', 'w.m2', 'w.m3', 'w.m4'] : ['w.m1']));
      this.last = '';
      const helper = this.actor({ ...MOYKA, shirt: 0xd9a441, real: { ...MOYKA.real, years: 20, gear: [] } }, c.x + c.fz * w * 1.3, c.z - c.fx * w * 1.3);
      holdIn(helper.p, 'R', held('hose'));
      a.pose = helper.pose = 'give';
      this.big!.hide();
      a.eye = helper.eye = { x: c.x, z: c.z, h: 0.8 };
      void me.walk(this.beside(w + 2.2, -1.5), 1.6);
      this.suds(true);
      sfx.spray(5.2);
      const spots = [[1.8, 2.8, -3.6], [1.5, -3.2, 3.2], [2.4, 3.4, 3.4]];
      for (let i = 0; i < 3; i++) {
        const [y, rgt, fwd] = spots[i], q = this.beside(rgt, fwd);
        this.shots.from(q.x, y, q.z, c.x, 0.75, c.z, 1);
        const side = i % 2 ? -1 : 1, p1 = this.beside(w * 1.25 * side, 1.3 - i), p2 = this.beside(-w * 1.25 * side, -1.1 + i);
        void a.walk(p1, 2.4).then(() => a.face(c.x, c.z)); void helper.walk(p2, 2.4).then(() => helper.face(c.x, c.z));
        for (let k = 0; k < 9; k++) { for (const q of [a, helper]) this.mist(q); await s.wait(0.19); }
      }
      this.suds(false);
      this.dirty = false;
      this.drop(helper);
      const near = this.beside(w, 1.75), mine = this.beside(w, 0.35);
      me.x = mine.x; me.z = mine.z; a.x = near.x; a.z = near.z; void me.walk(mine); void a.walk(near);
      a.pose = 'idle'; a.face(me.x, me.z, true); me.face(a.x, a.z, true);
      if (dirty) await s.say('w.m5');
      g.pay(-STREET.wash, 'other');
      this.drop(a);
      this.end();
      if (!dirty) { g.reliability(1); toast(t('c.st.clean'), 'good', 3200); }
    });
  }

  /** Water from a hose towards the car. */
  private mist(a: Actor): void {
    const c = this.g.car, dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz) || 1;
    for (let i = 1; i < 5; i++) this.g.fume.steam(a.x + (dx / d) * (0.75 + i * 0.22), c.y + 1.15 - i * 0.05, a.z + (dz / d) * (0.75 + i * 0.22), 0.16 + i * 0.07);
  }

  /** White foam all over the car. */
  private suds(on: boolean): void {
    const sc = this.g.world.scene, c = this.g.car;
    if (this.foam) { sc.remove(this.foam); this.foam.geometry.dispose(); (this.foam.material as THREE.Material).dispose(); this.foam.dispose(); this.foam = null; }
    if (!on) return;
    const n = 900, m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }), n), q = new THREE.Matrix4(), l = c.spec.len / 2, w = c.spec.wid / 2, top = this.g.spec.hgt;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 2 - 1, b = Math.random() * 2 - 1, up = Math.random(), roof = up > 0.72, r = 0.025 + Math.random() ** 2 * 0.075;
      const f = a * l * (roof ? 0.5 : 0.96), s = roof ? b * w * 0.72 : Math.sign(b) * w * (0.9 + Math.random() * 0.08), y = roof ? top * (0.955 + Math.random() * 0.035) : 0.28 + up * (Math.abs(a) < 0.45 ? 1.3 : 0.72);
      q.makeScale(r * 1.4, r * 0.8, r * 1.4).setPosition(c.x + c.fx * f - c.fz * s, c.y + y, c.z + c.fz * f + c.fx * s);
      m.setMatrixAt(i, q);
    }
    m.castShadow = true;
    this.foam = m;
    sc.add(m);
  }

  // ---- what the game asks -----------------------------------------------------------------------------------------

  actions(out: Action[]): void {
    const g = this.g, f = this.fare;
    const tea = this.tea;
    if (tea && !this.scene && g.mode === 'drive' && !g.jobs.detour && !g.jobs.busy()) {
      if (g.time > tea.till) this.tea = null; else out.push({ id: 'lunch', label: t('c.act.lunch', dist(tea.d)), run: () => { this.tea = null; sfx.ok(); this.guide(tea.p); } });
    }
    const bid = this.bid;
    if (bid && !this.scene && g.mode === 'drive' && !g.jobs.detour && !g.jobs.busy()) {
      if (g.time > bid.till || this.osh || this.toy?.poi === bid.p) this.bid = null; else out.push({ id: 'toy-go', label: t('c.act.toygo', dist(bid.d)), run: () => { this.bid = null; sfx.ok(); this.guide(bid.p); } });
    }
    if (!this.scene && this.toy?.open && !this.busy) out.push({ id: 'toy', label: this.toy.label, run: () => { if (this.toy?.open && !this.busy) void this.toy.enter(); } });
    if (this.scene || g.mode !== 'drive' || g.car.kmh > 7) return;
    if (f?.phase === 'waiting' && f.a && Math.hypot(f.at.x - g.car.x, f.at.z - g.car.z) < 19) out.push({ id: 'ride' + f.n, label: t('c.act.ride'), run: () => { if (this.fare === f && f.phase === 'waiting' && !this.scene) { this.small.hide(); this.takeIn(f); } } });
    const m = this.meet;
    if (m && Math.hypot(m.at.x - g.car.x, m.at.z - g.car.z) < 19) out.push({ id: 'meet' + m.k.id, label: t('c.act.meet'), run: () => { if (this.meet === m && !this.scene) this.talkTo(m); } });
    for (const p of g.city.poisOf('wash')) if (g.nearPoi(p, 3)) out.push({ id: 'wash' + p.id, label: t('c.act.wash', som(STREET.wash)), run: () => { if (!this.scene) this.wash(); } });
  }

  blips(out: { x: number; z: number; col: string }[]): void {
    if (this.post && this.post.phase !== 'over') out.push({ x: this.post.at.x, z: this.post.at.z, col: '#3b82f6' });
    if (this.fare?.phase === 'waiting') out.push({ x: this.fare.at.x, z: this.fare.at.z, col: '#ffd21f' });
    if (this.meet) out.push({ x: this.meet.at.x, z: this.meet.at.z, col: '#c084fc' });

  }

  obstacles(out: Obstacle[]): void {
    const p = this.post;
    if (p) out.push({ x: p.at.x + p.at.tx * 11, z: p.at.z + p.at.tz * 11, r: 2.2, still: true });
  }

  clear(): void {
    const g = this.g;
    this.epoch++;
    this.small.stop();
    this.big?.close();
    this.big = null;
    if (this.scene) { this.scene = false; g.camScene = null; g.hud.show('play'); }
    if (this.post) { g.world.scene.remove(this.post.mesh.group); this.post.mesh.free?.(); this.post = null; }
    this.toy?.dispose(); this.toy = null;
    for (const a of this.actors) a.remove();
    this.actors.length = 0;
    this.cast = {};
    this.fare = null; this.meet = null; this.rush = null; this.runner = null; this.left = null; this.tea = null; this.bid = null;
    this.dirty = false;
    this.table(null);
    this.suds(false);
    this.plan = [];
  }

  dispose(): void { this.clear(); this.small.close(); }
}
