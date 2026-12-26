// The film before the story. A wet night, a debt, a car that nearly does not stop; then the same day from the
// beginning, and how it goes on. It is played by the game itself: its streets, its rooms, its people.
import '../styles/film.css';
import './strings';
import * as THREE from 'three';
import { h } from '../shared/dom';
import { num, t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { save } from '../shared/store';
import { hornSound } from '../shared/carsound';
import { COURIER_FARGO_LOOK, handAt, holdIn, type Person, type PersonLook, type Pose } from '../engine/people';
import { Mirror, Rain } from '../engine/rain';
import { SURF } from '../engine/surface';
import type { Segment } from '../courier/city';
import type { Game } from '../courier/game';
import { Actor, SEAT } from '../life/actors';
import { LOOKS } from '../life/cast';
import { held } from '../life/held';
import { ROOMS, type SetId } from '../life/rooms';
import { Stage } from '../life/stage';
import { restAt } from '../life/visit';
import { Talk } from '../talk/talk';
import { Score } from './score';

/** The film is over, one way or another. */
class Over extends Error {}

interface View { eye: THREE.Vector3; at: THREE.Vector3; zoom: number; roll: number; shake: number; /** 1: needs room at the sides, so a tall screen steps back */ wide: number }
/** What the camera does `t` seconds after the cut. */
type Shot = (t: number, v: View) => void;
/** Where the car is on its way: metres along the street, to the right of its middle, turned to the left (radians), front wheels, wheels locked. */
interface On { s: number; r?: number; turn?: number; steer?: number; lock?: number }

const PI = Math.PI;
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const ease = (x: number): number => { const k = clamp(x); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Twenty shots a street of the town was looked at for: this one has lit houses on both sides, and here is where they meet. */
const NIGHT = 160, MEET = 92, DAWN = 76;
/** Full braking from 17 m/s: how long, how far, how hard. */
const V0 = 17, STOP = 2.3, WAY = (V0 * STOP) / 2, HARD = V0 / STOP;
const COSTS = [950_000, 650_000, 900_000, 500_000, 330_000, 750_000], PAY = 4_200_000;
/** The same young man, dressed for the job. */
const AT_WORK: PersonLook = { ...COURIER_FARGO_LOOK, skin: LOOKS.student.skin, hair: LOOKS.student.hair, real: { ...COURIER_FARGO_LOOK.real, ...LOOKS.student.real, wear: COURIER_FARGO_LOOK.real?.wear, gear: COURIER_FARGO_LOOK.real?.gear } as PersonLook['real'] };

export class Film {
  private t = 0;
  private shotT = 0;
  private shot: Shot | null = null;
  private v: View = { eye: new THREE.Vector3(0, 2, 0), at: new THREE.Vector3(), zoom: 1, roll: 0, shake: 0, wide: 0 };
  private waits: { at: number; r: () => void }[] = [];
  private stop!: () => void;
  private stopped = new Promise<never>((_, no) => { this.stop = () => no(new Over()); });
  private done = false;

  private el = h('div', { class: 'film' });
  private dark = h('div', { class: 'film-dark' });
  private words = h('div', { class: 'film-title', hidden: true });
  private clockEl: HTMLElement | null = null;
  private clockRun: { from: number; to: number; t0: number } | null = null;
  private purse = h('div', { class: 'film-purse', hidden: true });
  private sum = h('b');
  private cards = h('div', { class: 'film-cards' });
  private talk: Talk;
  private score = new Score();

  private sets = new Map<SetId, Stage>();
  private here: Stage | null = null;
  private folk: Actor[] = [];
  /** whose mouth moves */
  private face: Record<string, Person | undefined> = {};
  private cue: Record<string, () => void> = {};
  private onPhone = false;
  private outside = false;

  private rain: Rain | null = null;
  private mirror: Mirror | null = null;
  private wet = 0;
  private rainy = 0;
  private late = 0;
  private rate = 1;
  private clock = 0;
  private seg: Segment;
  private F = { x: 0, z: 1, ox: 0, oz: 0, heading: 0 };
  private way: ((t: number) => On) | null = null;
  private wayT = 0;
  private now: On = { s: 0 };
  private box: { m: THREE.Mesh; v: THREE.Vector3; spin: number } | null = null;
  private get tall(): boolean { return this.g.world.camera.aspect < 0.8; }
  private low = false;
  private hidden = (): void => { this.score.duck(document.hidden ? 0 : this.low ? 0.5 : 1, 0.05); };

  constructor(private g: Game) {
    this.stopped.catch(() => undefined);
    this.seg = g.city.segs[NIGHT];
    this.el.append(h('div', { class: 'film-vig' }), this.cards, this.purse);
    this.purse.append(h('small', null, t('film.pay')), this.sum);
    g.el.append(this.el, this.dark, this.words);
    this.talk = new Talk(g.el, { cls: 'cine', written: true, wait: (s) => this.wait(s), phone: (who) => this.onPhone && who !== 'me', muffled: (who) => this.outside && who === 'ijara', with: (who, id) => { this.cue[id]?.(); return this.face[who]; } });
    // no sticker on the door yet: that comes with the job
    g.setCar(save().courier.car, false);
    g.setMode('scene');
    g.hushCar();
    g.hud.show('scene');
    g.camScene = (dt) => this.tick(dt);
    document.addEventListener('visibilitychange', this.hidden);
  }

  /** Resolves at the end, or when it has been skipped. */
  async play(): Promise<void> {
    try {
      this.el.classList.add('on');
      await this.opening();
      await this.back();
      await this.payday();
      await this.gone();
      await this.home();
      await this.meeting();
      await this.dream();
    } catch (e) { if (!(e instanceof Over)) throw e; }
    finally { this.close(); }
  }
  skip(): void { this.stop(); }

  close(): void {
    if (this.done) return;
    this.done = true;
    this.stop();
    document.removeEventListener('visibilitychange', this.hidden);
    const g = this.g, w = g.world;
    this.talk.close();
    this.score.stop(0.5);
    this.waits.length = 0;
    for (const id of [...this.sets.keys()]) this.drop(id);
    for (const a of this.folk) a.remove();
    this.folk.length = 0;
    if (this.box) w.scene.remove(this.box.m);
    this.rain?.dispose(); this.mirror?.dispose();
    g.stage = null; g.camScene = null; g.playing = null; g.tempo = 1; g.peds.away = false;
    w.before = null; w.key = null; w.dim = 1; w.real.veil = 0; w.real.glare = 0; w.zoom(1);
    g.lights.power = 1; g.mesh.late = 0;
    SURF.uWetness.value = 0;
    g.setCar(save().courier.car);
    g.traffic.hideNear(0, 0, 0);
    for (const e of [this.el, this.dark, this.words]) e.remove();
  }

  // ---- time -----------------------------------------------------------------------------------------

  private async _<T>(p: Promise<T>): Promise<T> { const v = await Promise.race([p, this.stopped]); if (this.done) throw new Over(); return v; }
  private wait(sec: number): Promise<void> { return this.done ? Promise.reject(new Over()) : this._(new Promise<void>((r) => this.waits.push({ at: this.t + sec, r }))); }
  private say(...ids: string[]): Promise<void> { return this._(this.talk.say(...ids)); }
  /** Until the next bar of the music begins, but not less than `least`. */
  private bar(least = 0): Promise<void> { return this.wait(this.score.toBar(least)); }

  /** One picture: `dt` is its own, slowed down time; the camera and the clock of the film run on. */
  private tick(dt: number): void {
    const g = this.g, real = g.real;
    // whoever speaks is heard over the music and the engine
    if (this.talk.on !== this.low) { this.low = this.talk.on; this.score.duck(this.low ? 0.5 : 1, this.low ? 0.1 : 0.35); g.quietCar(this.low ? 0.5 : 1); }
    this.t += real; this.shotT += real;
    this.score.tick(real * (0.42 + 0.58 * g.tempo));
    for (let i = this.waits.length - 1; i >= 0; i--) if (this.waits[i].at <= this.t) this.waits.splice(i, 1)[0].r();
    if (this.clockRun && this.clockEl) {
      const q = this.clockRun, k = ease((this.t - q.t0) / 1.35), m = Math.round(mix(q.from, q.to, k));
      this.clockEl.textContent = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      if (k >= 1) this.clockRun = null;
    }
    this.street(dt);
    const v = this.v, s = this.here, cam = s ? s.camera : g.world.camera;
    this.shot?.(this.shotT, v);
    const tall = cam.aspect < 0.8 ? 1 + 0.42 * v.wide : 1, n = v.shake * 0.02, T = this.t;
    cam.position.copy(v.eye).sub(v.at).multiplyScalar(tall).add(v.at);
    cam.position.x += n * (Math.sin(T * 7.3) + Math.sin(T * 12.7 + 2)); cam.position.y += n * (Math.sin(T * 9.1 + 1) + Math.sin(T * 15.3)) * 0.8; cam.position.z += n * Math.sin(T * 8.2 + 4);
    if (!s) cam.position.y = Math.max(0.22, cam.position.y);
    cam.up.set(0, 1, 0);
    cam.lookAt(_a.copy(v.at).add(_b.set(n * 0.5 * Math.sin(T * 6.1), n * 0.5 * Math.sin(T * 10.7), 0)));
    if (v.roll) cam.rotateZ(v.roll);
    (s ?? g.world).zoom(v.zoom);
    if (!s) this.weather(dt);
  }

  private street(dt: number): void {
    const g = this.g, c = g.car;
    g.clock = this.clock;
    if (this.way) {
      this.wayT += dt * this.rate;
      const o = (this.now = this.way(this.wayT)), p = this.P(o.s, o.r ?? 0);
      c.glide(dt, p.x, p.z, this.F.heading + (o.turn ?? 0), o.steer ?? 0, o.lock ?? 0);
      c.apply(g.carMesh, dt);
      const still = Math.abs(c.v) < 0.4;
      g.playing = { rpm: Math.max(c.d.idle, c.rpm), redline: c.d.redline, load: o.lock || still ? 0 : 0.55, speed: c.v, gas: !o.lock && !still, gear: c.gear, shifting: false, slipF: 0, slipR: 0, hand: false, soft: false, scrape: 0, inside: this.here ? 1 : 0 };
      if (o.lock && !still && !this.here) for (const s of [-1, 1]) for (const a of [-1, 1]) { const q = this.byCar(a * 1.25, s * 0.75, 0); g.fume.tyre(q.x, 0.05, q.z, c.wx, c.wz, 0.3); }
    }
    for (const a of this.folk) a.update(dt);
    const b = this.box;
    if (b) { b.v.y -= 9.8 * dt * this.rate; b.m.position.addScaledVector(b.v, dt * this.rate); b.m.rotation.x += b.spin * dt * this.rate; b.m.rotation.z += b.spin * 0.6 * dt * this.rate; }
    if (this.rainy || this.wet) g.traffic.hideNear(c.x, c.z, 320);
  }
  private weather(dt: number): void {
    const g = this.g, w = g.world, c = g.car, lit = w.night > 0.3;
    this.rain?.update(dt * this.rate, g.tempo, this.rainy, w.camera, w.renderer.domElement.height, lit ? { x: c.x, z: c.z, heading: c.heading, ahead: c.spec.len / 2 - 0.12, power: 0.9 } : null);
  }

  // ---- the camera -----------------------------------------------------------------------------------

  private cut(f: Shot): void {
    this.shot = f; this.shotT = 0;
    Object.assign(this.v, { zoom: 1, roll: 0, shake: 0, wide: 0 });
    this.rain?.cut();
  }
  /** A point of the street of the film: metres along it, metres to the right, height. */
  private P(s: number, r = 0, y = 0): THREE.Vector3 { const f = this.F; return new THREE.Vector3(f.ox + f.x * s - f.z * r, y, f.oz + f.z * s + f.x * r); }
  /** A point beside the car: ahead of its middle, to its left. */
  private byCar(a: number, l: number, y: number): THREE.Vector3 { const c = this.g.car, f = Math.sin(c.heading), k = Math.cos(c.heading); return new THREE.Vector3(c.x + f * a + k * l, y, c.z + k * a - f * l); }
  private see(v: View, eye: THREE.Vector3, at: THREE.Vector3): void { v.eye.copy(eye); v.at.copy(at); }
  /** Into somebody's face over the other's shoulder; it creeps closer and round. */
  /** In the street at night: a lamp to one side of the one who speaks. */
  private face3(dx: number, dz: number, side: number): void { if (!this.late || this.here) return; const a = Math.atan2(-dx, -dz) - side * 0.75; this.g.world.key = { x: Math.sin(a), y: 0.8, z: Math.cos(a), power: 2.3, color: 0xffd2a0 }; }
  private over(who: Actor, by: Actor | { x: number; z: number }, side: number, zoom = 1.4, push = 0.06, near = 0.62): Shot {
    return (s, v) => {
      const dx = who.x - by.x, dz = who.z - by.z, d = Math.hypot(dx, dz) || 1, a = -s * 0.026 * side, fx = (dx * Math.cos(a) - dz * Math.sin(a)) / d, fz = (dz * Math.cos(a) + dx * Math.sin(a)) / d;
      v.at.set(who.x + fz * 0.1 * side, 1.52, who.z - fx * 0.1 * side);
      v.eye.set(who.x - fx * (d + near) - fz * 0.5 * side, 1.7, who.z - fz * (d + near) + fx * 0.5 * side).lerp(v.at, Math.min(0.1, s * push * 0.4));
      v.zoom = zoom * (1 + Math.min(0.3, s * push)); v.shake = 0.22;
      this.face3(dx, dz, side);
    };
  }

  // ---- places ---------------------------------------------------------------------------------------

  /** Builds a room with its people and its shaders while the screen is dark. */
  private async build(id: SetId, fill: (s: Stage) => void): Promise<Stage> {
    const g = this.g, w = g.world, s = new Stage({ renderer: w.renderer, few: w.quality === 'low', el: g.el }, ROOMS[id]);
    this.sets.set(id, s);
    s.eyes = (dt) => this.tick(dt);
    fill(s);
    s.resize();
    await this._(Promise.race([w.renderer.compileAsync(s.scene, s.camera).then(() => undefined, () => undefined), new Promise<void>((r) => { window.setTimeout(r, 4000); })]));
    return s;
  }
  private drop(id: SetId): void { const s = this.sets.get(id); if (!s) return; if (this.here === s) { this.here = null; this.g.stage = null; } s.close(); this.sets.delete(id); }
  /** Where the next pictures are taken: a room, or the street. */
  private into(id: SetId | null): void { this.here = id ? this.sets.get(id) ?? null : null; this.here?.settle(); this.g.stage = this.here; }

  private on(id: number): void {
    const p = this.g.city.pose((this.seg = this.g.city.segs[id]), 0, { x: 0, z: 0, tx: 0, tz: 1 });
    this.F = { x: p.tx, z: p.tz, ox: p.x, oz: p.z, heading: Math.atan2(p.tx, p.tz) };
  }
  /** The light of the street: the hour, how hard it rains, how wet the road is. */
  private light(min: number, rainy: number, wet: number): void {
    const g = this.g, w = g.world, few = w.quality === 'low', night = min > 1300 || min < 300;
    this.clock = min; this.rainy = rainy; this.wet = wet; this.late = night ? 1 : 0;
    if (wet) { this.rain ??= new Rain(w.scene, few, g.mesh.lamps); this.mirror ??= new Mirror(few); }
    w.before = wet ? () => this.mirror!.render(w.renderer, w.scene, w.camera, w.real.mesh, this.rain ? [this.rain.group] : []) : null;
    SURF.uWetness.value = wet; SURF.uLampK.value = night ? 95 : 0;
    w.real.veil = rainy; w.dim = night ? 0.42 : 1; g.lights.power = night ? 0.32 : 1; g.mesh.late = this.late;
    if (!night) w.key = null;
    w.setTime(min); g.mesh.setNight(w.night);
    g.peds.away = true;
  }
  /** Moon or lamp: a light that comes from `a` metres ahead, `r` to the right, `y` up. */
  private key(a: number, r: number, y: number, power: number, color: number): void { const f = this.F; this.g.world.key = { x: f.x * a - f.z * r, y, z: f.z * a + f.x * r, power, color }; }
  private drive(f: ((t: number) => On) | null, at = 0): void { this.way = f; this.wayT = at; }
  private actor(who: string, look: PersonLook, p: { x: number; z: number }, heading: number, pose: Pose = 'idle'): Actor {
    const a = new Actor(this.g.place, look, p.x, p.z, heading);
    a.pose = pose;
    this.folk.push(a);
    if (who) this.face[who] = a.p;
    return a;
  }
  private send(a: Actor): void { a.remove(); this.folk = this.folk.filter((q) => q !== a); }

  // ---- what is written ------------------------------------------------------------------------------

  private black(k: number, sec = 0, white = false): void { const s = this.dark.style; s.background = white ? '#fff6e6' : '#000'; s.transition = sec ? `opacity ${sec}s linear` : 'none'; void this.dark.offsetWidth; s.opacity = String(k); }
  private title(big: string, small: string, run?: [number, number], cls = ''): void {
    this.clockEl = h('span', { class: 'film-clock' }, small);
    this.words.className = 'film-title ' + cls;
    this.words.replaceChildren(h('b', null, big), ...(run ? [this.clockEl, h('small', null, small)] : small ? [h('small', null, small)] : []));
    this.words.hidden = false;
    this.clockRun = run ? { from: run[0], to: run[1], t0: this.t + 0.3 } : null;
  }
  private untitle(): void { this.words.hidden = true; this.clockRun = null; }
  private money(n: number | null): void { this.purse.hidden = n === null; if (n !== null) { this.sum.textContent = num(n); this.purse.classList.toggle('low', n < 1_000_000); } }
  private card(text: string, amount: string, cls = ''): HTMLElement { const e = h('div', { class: 'film-card ' + cls }, h('span', null, text), h('b', null, amount)); this.cards.append(e); return e; }

  // ---- one: at night --------------------------------------------------------------------------------

  private hero(s: Stage, x: number, z: number, heading: number, pose: Pose, lift = 0): Actor { const a = s.add('me', LOOKS.student, x, z, heading, pose, lift); this.face.me = a.p; return a; }

  /** Full braking, and the car swings round. */
  private brake = (q: number): On => {
    const k = clamp(q, 0, STOP), s0 = MEET - 2.3 - WAY;
    return { s: q < 0 ? s0 + V0 * q : s0 + V0 * k - (HARD * k * k) / 2, r: -0.25 * ease(k / STOP), turn: -1.08 * ease((k - 0.4) / 1.8), steer: q < 0.1 ? 0 : -0.45, lock: q > 0.12 && q < STOP ? 1 : 0 };
  };

  private async opening(): Promise<void> {
    const g = this.g, sc = this.score;
    this.black(1);
    this.title(t('film.t1'), '23:47');
    sc.rain(0.9, 1.4); sc.drone(0.5); sc.boom(0.8);
    this.on(NIGHT);
    this.light(1427, 1, 1);
    this.key(8, -5, 5, 0.8, 0xaec4ff);
    this.drive((q) => ({ s: 2 + 0.01 * q }));
    this.cut((_, v) => this.see(v, this.P(58, -4.5, 9), this.P(6, 0, 0.6)));
    let driver!: Actor;
    const ready = this.build('wheel', (s) => { driver = this.hero(s, 0, 0, 0, 'phone', -0.36); holdIn(driver.p, 'R', held('call')); });
    await this.wait(1.2); sc.buzz(); sc.heart(60);
    await this.wait(1.15); sc.buzz();
    await ready;
    await this.wait(0.8);
    this.untitle();
    g.setMode('scene');
    this.onPhone = true;
    this.drive((q) => ({ s: 4 + 14.5 * q }));
    this.cut((q, v) => { const k = ease(q / 3.6); this.see(v, this.P(57 - 3 * k, -4.6 + 1.2 * k, 11 - 8.2 * k), this.P(this.now.s + 5, 0, 0.6)); v.zoom = 1.05 + 0.2 * k; v.shake = 0.12; });
    this.black(0, 0.9);
    await this.wait(0.75);
    this.cue['i.2'] = () => { this.into('wheel'); this.cut((q, v) => { v.eye.set(0.36 - 0.05 * q, 1.31, 1.42 - 0.07 * q); v.at.set(0, 1.17, 0); v.zoom = 1.12; v.shake = 0.3; v.roll = -0.03; }); };
    this.cue['i.3'] = () => { this.into(null); this.drive((q) => ({ s: 33 + 16 * q })); let past = false; this.cut((q, v) => { this.see(v, this.P(63, 2.0, 0.5), this.P(Math.min(66, this.now.s), 0, 0.72)); v.zoom = 1.35 - 0.2 * ease(q / 1.8); v.shake = 0.2; v.roll = 0.05; if (!past && this.now.s > 61) { past = true; sc.splash(); } }); };
    this.cue['i.4'] = () => { this.into('wheel'); this.cut((q, v) => { v.eye.set(-0.5, 1.4, 0.98 - 0.05 * q); v.at.set(0.02, 1.2, 0.02); v.zoom = 1.3 + 0.05 * q; v.shake = 0.35; v.roll = 0.04; }); };
    this.cue['i.5'] = () => { this.into(null); this.drive((q) => ({ s: 24 + 16.5 * q, r: 0.12 * Math.sin(q * 1.6) })); sc.riser(3.4); sc.heart(96); this.cut((q, v) => { this.see(v, this.P(this.now.s - 6.6 + 0.5 * q, 0.7 - 0.5 * q, 0.75), this.P(this.now.s + 6, 0, 0.9)); v.zoom = 1.05; v.shake = 0.7; v.roll = 0.02 * Math.sin(q * 2.3); }); };
    await this.say('i.1', 'i.2', 'i.3', 'i.4', 'i.5');
    this.talk.hide();
    this.onPhone = false;

    // somebody steps into the road
    const kur = (this.kur = this.actor('kuryer', LOOKS.kuryer, this.P(MEET, 6.3), this.F.heading - PI / 2, 'carry'));
    void kur.walk(this.P(MEET, 0.25), 3.1, 'carry');
    this.drive(this.brake, -0.95);
    this.cut((q, v) => { this.see(v, this.P(MEET + 5.4 - 0.5 * q, 5.1, 1.3), this.P(MEET - 16, 0.9, 1.05)); v.zoom = 1.3 + 0.12 * q; v.shake = 0.35; v.wide = -0.2; });
    await this.wait(0.5);
    hornSound(1, 0.9, 0.8, 0, 1);
    await this.wait(0.42);
    // he sees him
    this.into('wheel');
    driver.pose = 'drive'; holdIn(driver.p, 'R', null);
    sc.screech(2.1);
    this.cut((q, v) => { v.eye.set(0.16, 1.3, 1.12 - 0.5 * q); v.at.set(0, 1.23, 0); v.zoom = 1.35 + 0.9 * q; v.shake = 1.6; });
    await this.wait(0.46);
    this.into(null);
    this.cut((q, v) => { this.see(v, this.byCar(2.7, 2.0, 0.34), this.byCar(1.1, 0.7, 0.36)); v.zoom = 1.25; v.shake = 1.1; v.roll = -0.12 + 0.1 * q; });
    await this.wait(0.42);
    kur.arrive(); kur.face(this.P(MEET - 5).x, this.P(MEET - 5).z, true); kur.pose = 'fright';
    holdIn(kur.p, 'R', null);
    this.cut((_, v) => { this.see(v, this.P(MEET + 4.4, -2.9, 0.95), this.P(MEET - 1.4, 0.1, 1.0)); v.zoom = 1.05; v.shake = 0.9; v.wide = 0.2; });
    while (this.wayT < 1.36) await this.wait(0.01);
    this.toss(kur, 4.1);
    while (this.wayT < 1.72) await this.wait(0.01);
    // and the world holds its breath
    g.tempo = 0.018;
    sc.hit(); sc.heart(52); sc.rain(0.2, 0.05); sc.drone(0.2, 0.1); sc.tense(0.35, 0.6);
    this.el.classList.add('still');
    g.world.dim = 0.62;
    this.key(5, 7, 4, 2.0, 0xffc890);
    this.cut(this.circle);
    await this.wait(1.0);
    await this.say('i.7');
    this.talk.hide();
    await this.wait(0.75);
  }
  private kur!: Actor;
  /** Round the two of them while nothing else moves. */
  private circle: Shot = (q, v) => {
    const k = ease(q / 6.2), a = mix(-0.5, 2.15, k), r = mix(6.1, 4.8, k);
    this.see(v, this.P(MEET - 1.3 + r * Math.cos(a), r * Math.sin(a), 0.95 + 0.9 * Math.sin(k * PI) + 0.15 * k), this.P(MEET - 0.9, 0.15, 1.12)); v.zoom = 1.04 + 0.12 * k; v.wide = 0.15;
  };
  /** The parcel leaves his hands. */
  private toss(a: Actor, up: number): void {
    const m = new THREE.Mesh(a.p.parcel.geometry, a.p.parcel.material), fx = Math.sin(a.heading), fz = Math.cos(a.heading);
    m.position.set(a.x + fx * 0.35, 1.2, a.z + fz * 0.35); m.castShadow = true;
    this.g.world.scene.add(m);
    this.box = { m, v: new THREE.Vector3(-fx * 0.25, up, -fz * 0.25), spin: 2.6 };
  }

  // ---- two: the same day, from the beginning --------------------------------------------------------

  private async back(): Promise<void> {
    const g = this.g, sc = this.score;
    this.el.classList.remove('still');
    this.el.classList.add('back');
    g.tempo = 1; this.rate = -1.5;
    sc.rewind(1.2); sc.heart(0); sc.tense(0, 0.1); sc.drone(0, 0.2); sc.rain(0, 0.4);
    this.cut((q, v) => { this.circle(Math.max(0, 6.2 - q * 6), v); v.shake = 0.8; v.roll = 0.05 * Math.sin(q * 30); });
    await this.wait(0.95);
    this.black(1, 0.12);
    this.title(t('film.t2'), t('film.t2.s'), [1427, 8 * 60 + 55]);
    for (let i = 0; i < 9; i++) window.setTimeout(() => { if (!this.done) sc.clock(i); }, 330 + i * 120);
    await this.wait(0.3);
    this.el.classList.remove('back');
    this.rate = 1;
    this.drive(null);
    g.hushCar(); g.playing = null;
    this.drop('wheel');
    const ready = this.build('grey', (s) => {
      this.boss = s.add('boshliq', LOOKS.boshliq, 1.75, -2.1, 0, 'give');
      this.boss.p.full = true;
      holdIn(this.boss.p, 'R', held('cash'));
      this.hero(s, 1.5, -0.3, PI, 'idle');
      s.add('', LOOKS.talaba, -0.35, 2.1, PI, 'sit', SEAT);
      this.face.boshliq = this.boss.p;
    });
    await this.wait(1.9);
    await ready;
    this.into('grey');
    sc.hum(0.55); sc.duck(1);
  }
  private boss!: Actor;

  private async payday(): Promise<void> {
    const s = this.here!, me = s.me!, boss = this.boss, sc = this.score;
    me.eye = { x: boss.x, z: boss.z, h: 1.66 }; boss.eye = { x: me.x, z: me.z, h: 1.6 };
    this.cut((q, v) => { v.eye.set(0.15 + 0.05 * q, 1.8, -0.7 - 0.18 * q); v.at.set(0.15, 2.03, -2.8); v.zoom = 1.25; });
    this.untitle(); this.black(0, 0.35);
    sc.clock(0); await this.wait(0.5); sc.clock(1); await this.wait(0.5);
    this.cue['i.8'] = () => { sfx.paper(); this.cut((q, v) => { v.eye.set(1.0, 1.66, 0.5 - 0.06 * q); v.at.set(1.72, 1.38, -2.05); v.zoom = 1.2; v.shake = 0.1; v.wide = 0.3; }); };
    this.cue['i.9'] = () => { me.pose = 'ask'; holdIn(boss.p, 'R', null); boss.p.full = false; boss.pose = 'fold'; holdIn(me.p, 'L', held('cash')); this.cut((q, v) => { v.eye.set(2.2, 1.6, -1.62 + 0.04 * q); v.at.set(1.5, 1.48, -0.3); v.zoom = 1.3; v.shake = 0.1; v.wide = 0.3; }); };
    this.cue['i.10'] = () => { me.pose = 'idle'; boss.pose = 'hips'; this.cut((q, v) => { v.eye.set(1.35 + 0.03 * q, 1.12, -0.72 - 0.07 * q); v.at.set(1.76, 1.58, -2.1); v.zoom = 1.25 + 0.05 * q; v.roll = 0.05; v.wide = 0.3; }); };
    await this.say('i.8', 'i.9', 'i.10');
    this.talk.hide();
    await this.wait(0.25);
  }

  /** What a salary does on the day it comes. */
  private async gone(): Promise<void> {
    const s = this.here!, me = s.me!, sc = this.score;
    me.x = -2.3; me.z = 1.02; me.face(-1.7, 0.22, true); me.lift = SEAT; me.pose = 'sit';
    me.eye = { x: -1.8, z: 0.4, h: 0.95 };
    const near = (d: number, zoom: number, side = 0): void => this.cut((q, v) => { const k = d - 0.05 * q; v.at.set(-2.26, 1.03, 1.0); v.eye.set(-2.26 + 0.95 * k, 1.05 + 0.12 * k, 1.0 - (0.34 + side) * k); v.zoom = zoom; });
    near(1.75, 1);
    this.money(PAY);
    sfx.cash();
    await this.say('i.11');
    this.talk.hide();
    let left = PAY;
    const D = [1.5, 1.7, 1.25, 1.55, 1.1, 1.4], Z = [1.1, 1.35, 1.2, 1.55, 1.3, 1.7];
    for (let i = 0; i < COSTS.length; i++) {
      left -= COSTS[i];
      this.card(t('film.c' + (i + 1)), '−' + num(COSTS[i]), i % 2 ? 'r' : 'l');
      sc.boom(0.32); sfx.whoosh();
      near(D[i], Z[i], (i % 2 ? 0.16 : -0.12));
      this.money(left);
      await this.wait(0.62 - i * 0.055);
    }
    // the room runs away from him
    sc.tense(0.5, 0.5); sc.heart(70);
    this.el.classList.add('alone');
    this.cut((q, v) => { const d = mix(0.95, 2.35, ease(q / 5.2)); v.at.set(-2.26, 1.04, 1.0); v.eye.set(-2.26 + 0.95 * d, 1.05 + 0.08 * d, 1.0 - 0.36 * d); v.zoom = Math.min(2.6, 0.92 * d); });
    await this.say('i.12', 'i.13');
    this.talk.hide();
    await this.wait(0.2);
    this.black(1, 0.35);
    sc.hum(0); sc.tense(0, 0.3); sc.heart(0);
    await this.wait(0.4);
    this.money(null); this.cards.replaceChildren(); this.el.classList.remove('alone');
  }

  // ---- three: five people, one room -----------------------------------------------------------------

  private async home(): Promise<void> {
    const sc = this.score;
    this.title(t('film.t4'), '21:30');
    this.drop('grey');
    const bed = restAt('room').at;
    let ilhom!: Actor, me!: Actor;
    const ready = this.build('dark', (s) => {
      me = this.hero(s, bed[0], bed[1], bed[2], 'rest', bed[3]);
      s.add('doston', LOOKS.doston, -1.95, -1.55, 0, 'rest', 0.5); const bek = s.add('bek', LOOKS.bek, 2.12, -1.2, -PI / 2, 'play', 0.5);
      holdIn(bek.p, 'R', held('phone'));
      ilhom = s.add('ilhom', LOOKS.ilhom, 2.24, -0.3, 0, 'rest', 1.62);
      this.face.ilhom = ilhom.p;
    });
    await this.wait(1.3);
    await ready;
    this.into('dark');
    this.untitle(); this.black(0, 0.3);
    this.outside = true;
    this.cut((q, v) => { v.eye.set(-0.3, 0.62 - 0.03 * q, -0.55 - 0.09 * q); v.at.set(-0.95, 0.42, -2.35); v.zoom = 1.12; v.roll = -0.06; });
    sfx.knock();
    await this.wait(0.6);
    this.cue['i.15'] = () => { sfx.knock(); this.cut((q, v) => { if (this.tall) { v.eye.set(1.2 + 0.04 * q, 2.2, -0.62); v.at.set(2.14, 1.76, -1.62); } else { v.eye.set(1.0 + 0.04 * q, 2.06, 0.5); v.at.set(2.2, 1.86, -0.75); } v.zoom = 1.25; }); };
    this.cue['i.16'] = () => { this.outside = false; this.cut((q, v) => { const k = ease(q / 5); v.eye.set(mix(-1.75, 0.1, k), mix(1.0, 2.45, k), mix(1.62, 5.0, k)); v.at.set(mix(-2.3, 0, k), mix(0.3, 0.75, k), mix(1.45, -0.4, k)); v.zoom = mix(1.35, 1, k); v.wide = k; }); };
    await this.say('i.14', 'i.15', 'i.16');
    this.talk.hide();
    await this.wait(0.7);
    this.black(1, 0.5);
    sc.rain(0.35, 0.5); sc.heart(52);
    await this.wait(0.7);
  }

  // ---- four: half a metre -----------------------------------------------------------------------------

  private async meeting(): Promise<void> {
    const g = this.g, sc = this.score, kur = this.kur;
    this.into(null);
    g.setMode('scene');
    this.on(NIGHT);
    this.light(1427, 1, 1);
    g.world.dim = 0.6;
    this.key(5, 7, 4, 1.0, 0xffc890);
    // where it stopped
    this.drive(this.brake, 1.72);
    { const p = this.P(MEET, 0.25); kur.x = p.x; kur.z = p.z; kur.face(this.P(MEET - 5).x, this.P(MEET - 5).z, true); kur.pose = 'fright'; }
    if (this.box) { const p = this.P(MEET - 0.3, 0.25, 2.04); this.box.m.position.copy(p); this.box.v.set(0, 0.6, 0); }
    g.tempo = 0.018;
    this.cut((q, v) => { this.see(v, this.P(MEET + 4.3 - 0.2 * q, 2.7 - 0.9 * q, 1.0), this.P(MEET - 1, 0.1, 1.1)); v.zoom = 1.1; v.wide = 0.3; v.shake = this.g.tempo > 0.5 ? 0.6 : 0; });
    this.black(0, 0.2);
    await this.wait(0.9);
    g.tempo = 1;
    sc.screech(0.65); sc.rain(0.8, 0.15); sc.heart(110); sfx.whoosh();
    await this.wait(0.46);
    if (this.box) { g.world.scene.remove(this.box.m); this.box = null; }
    kur.pose = 'carry'; sfx.punch();
    await this.wait(0.75);
    sc.heart(66); sc.drone(0.12);
    this.drive(null);
    g.hushCar(); g.playing = null;
    await this.wait(0.55);
    // the driver is out before he knows it
    sfx.door();
    void kur.walk(this.P(MEET + 0.55, 0.5), 0.9, 'carry');
    const p = this.P(MEET - 0.95, -0.45), me = this.actor('me', LOOKS.student, p, 0, 'idle');
    me.face(kur.x, kur.z, true);
    this.key(2.5, -5, 4, 1.7, 0xffd2a0);
    this.cut((q, v) => { this.see(v, this.P(MEET + 0.8 - 0.1 * q, -4.1 + 0.1 * q, 1.35), this.P(MEET - 0.3, 0, 1.15)); v.zoom = 1.12; v.wide = 0.7; v.shake = 0.2; });
    await this.wait(0.9);
    kur.arrive(); kur.face(me.x, me.z); me.face(kur.x, kur.z);
    me.eye = { x: kur.x, z: kur.z }; kur.eye = { x: me.x, z: me.z };
    this.cue['i.17'] = () => this.cut(this.over(kur, me, 1));
    this.cue['i.18'] = () => { sc.heart(0); this.cut(this.over(me, kur, -1)); };
    this.cue['i.20'] = () => { me.pose = 'angry'; this.cut(this.over(me, kur, 1, 1.75, 0.05)); };
    this.cue['i.21'] = () => { me.pose = 'idle'; sc.drone(0, 1); this.key(3, -5, 4, 1.8, 0xffd2a0); this.cut((q, v) => { const a = -1.25 + 0.13 * q, r = 4.0 - 0.12 * q; this.see(v, this.P(MEET - 0.2 + r * Math.cos(a), r * Math.sin(a), 1.35), this.P(MEET - 0.2, 0.05, 1.2)); v.zoom = 1.15; v.wide = 0.7; v.shake = 0.15; }); };
    this.cue['i.22'] = () => this.cut(this.over(me, kur, -1, 1.7));
    this.cue['i.23'] = () => this.cut(this.over(kur, me, 1, 1.55, 0.045));
    this.cue['i.24'] = () => { me.pose = 'ask'; this.cut(this.over(me, kur, 1, 1.6)); };
    this.cue['i.25'] = () => { me.pose = 'idle'; kur.pose = 'give'; kur.p.full = true; holdIn(kur.p, 'R', held('phone')); sfx.cash(); this.card(t('film.phone'), '+' + num(320_000), 'phone').append(h('small', null, t('film.phone.s'))); this.cut(this.over(kur, me, 1, 1.3, 0.09)); };
    this.cue['i.26'] = () => this.cut((q, v) => { const dx = me.x - kur.x, dz = me.z - kur.z, l = Math.hypot(dx, dz); this.face3(dx, dz, 1); const d = mix(0.85, 1.75, ease(q / 3.2)); v.at.set(me.x, 1.55, me.z); v.eye.set(me.x - (dx / l) * d - (dz / l) * 0.16, 1.5, me.z - (dz / l) * d + (dx / l) * 0.16); v.zoom = Math.min(2.7, 1.25 * d); });
    this.cue['i.27'] = () => {
      this.key(4, -6, 5, 1.9, 0xffd2a0);
      this.cards.replaceChildren(); holdIn(kur.p, 'R', null); kur.p.full = false; kur.pose = 'carry';
      this.cut((q, v) => { const k = ease(q / 7); this.see(v, this.P(MEET + 2.6 + 9 * k, -3.4 - 1.5 * k, 1.5 + 11 * k), this.P(MEET - 0.2, 0, 1.2 - 0.7 * k)); v.zoom = 1.1; v.wide = 0.5; v.shake = 0.12; });
    };
    await this.say('i.17', 'i.18', 'i.19', 'i.20', 'i.21', 'i.22', 'i.23', 'i.24', 'i.25', 'i.26', 'i.27');
    this.talk.hide();
    kur.eye = null;
    void kur.walk(this.P(MEET + 1.5, 9), 1.9, 'carry');
    sc.rain(0.4, 2.5);
    await this.wait(2.2);
    this.black(1, 0.9);
    await this.wait(1.0);
  }

  // ---- five: what one parcel can do -------------------------------------------------------------------

  private async dream(): Promise<void> {
    const g = this.g, sc = this.score;
    for (const a of this.folk.slice()) this.send(a);
    const dark = this.sets.get('dark')!;
    this.face.me = dark.me?.p;
    this.into('dark');
    g.hushCar();
    this.cut((q, v) => { const k = ease(q / 5); v.eye.set(mix(-1.3, -1.75, k), mix(1.3, 0.95, k), mix(0.75, 0.95, k)); v.at.set(-2.3, 0.27, 1.42); v.zoom = mix(1.15, 1.6, k); });
    this.black(0, 0.7);
    sc.rain(0.16, 1);
    const said = this.say('i.28');
    await this.wait(1.9);
    sc.hope();
    await said;
    this.talk.hide();
    this.black(1, 0.4, true);
    sc.rain(0, 0.4);
    await this.wait(0.4);
    this.drop('dark');

    // the first door
    const home = g.city.home, out = { x: -home.front.ix, z: -home.front.iz }, l = Math.hypot(out.x, out.z) || 1;
    out.x /= l; out.z /= l;
    const side = { x: -out.z, z: out.x }, spot = (o: number, r: number, y = 0): THREE.Vector3 => new THREE.Vector3(home.doorX + out.x * o + side.x * r, y, home.doorZ + out.z * o + side.z * r);
    this.into(null);
    this.light(470, 0, 0);
    const client = this.actor('', LOOKS.pf1, spot(0.55, 0), Math.atan2(out.x, out.z), 'ask'), me = this.actor('me', AT_WORK, spot(1.75, 0), Math.atan2(-out.x, -out.z), 'give');
    me.eye = { x: client.x, z: client.z }; client.eye = { x: me.x, z: me.z };
    const ready = this.build('studio', (s) => { const a = s.add('me', AT_WORK, -2.0, 1.05, PI * 0.72, 'give'); a.p.full = true; holdIn(a.p, 'R', held('keys')); });
    this.cut((q, v) => { this.see(v, spot(2.9 - 0.12 * q, 2.1 - 0.16 * q, 1.5), spot(1.05, 0, 1.28)); v.zoom = 1.2; v.wide = 0.5; v.shake = 0.12; });
    await this.bar(0.2);
    this.black(0, 0.5, true);
    this.cardUp(t('film.ok'), 35_000);
    const first = this.say('i.29');
    await this.wait(0.8);
    client.pose = 'carry'; me.pose = 'idle';
    await first;
    me.pose = 'wave';
    this.cardUp(t('film.ok'), 42_000);
    await this.bar(0.6);
    // the debt
    client.remove(); this.send(client);
    const qodir = this.actor('qodir', LOOKS.qodir, spot(4.2, 3.4), 0, 'shake');
    { const q = spot(4.2, 4.42); me.x = q.x; me.z = q.z; }
    me.pose = 'shake'; me.face(qodir.x, qodir.z, true); qodir.face(me.x, me.z, true); me.eye = { x: qodir.x, z: qodir.z }; qodir.eye = { x: me.x, z: me.z };
    this.light(560, 0, 0);
    this.cards.replaceChildren();
    this.card(t('film.debt'), '0', 'phone paid');
    sfx.ok();
    this.cut((q, v) => { this.see(v, spot(7.0 - 0.15 * q, 3.2 + 0.35 * q, 1.45), spot(4.2, 3.9, 1.3)); v.zoom = 1.3; v.wide = 0.3; v.shake = 0.12; });
    await this.say('i.30');
    this.talk.hide();
    await this.bar(0.5);
    await ready;
    // a key
    this.cards.replaceChildren();
    this.into('studio');
    this.face.me = this.here!.me!.p;
    this.cut((q, v) => { const k = ease(q / 3.6), a = this.here!.me!; handAt(a.p, 'R', _h); v.eye.set(mix(_h.x + 0.5, 2.3, k), mix(_h.y + 0.3, 1.9, k), mix(_h.z + 0.42, 3.2, k)); v.at.set(mix(_h.x + 0.02, -0.7, k), mix(_h.y, 1.05, k), mix(_h.z, -0.4, k)); v.zoom = mix(1.5, 1, k); v.wide = k; });
    sfx.keys();
    await this.say('i.31');
    this.here!.me!.pose = 'cheer';
    this.talk.hide();
    await this.bar(0.4);
    // and the road, with the sun in it
    for (const a of this.folk.slice()) this.send(a);
    this.into(null);
    g.setMode('scene');
    this.on(DAWN);
    this.light(384, 0, 0.6);
    g.setCar(save().courier.car, true);
    g.world.real.glare = 1; this.el.classList.add('dawn');
    const mid = this.seg.len / 2;
    this.drive((q) => ({ s: mid - 60 + 12 * q, r: 0.2 }));
    // backwards in front of the car, then it goes by
    this.cut((q, v) => { const s = this.now.s, k = ease((q - 1.2) / 6); this.see(v, this.P(s + 10.5 - 4.2 * k, mix(1.5, -2.1, k), mix(0.5, 1.0, k)), this.P(s, mix(-0.4, 0.3, k), mix(1.15, 1.35, k))); v.zoom = mix(1.3, 1.05, k); v.shake = 0.25; });
    this.drop('studio');
    await this.say('i.32');
    this.talk.hide();
    await this.bar(0.15);
    sc.finale();
    this.el.classList.add('end');
    this.title(t('st.name'), t('st.kicker'), undefined, 'name');
    await this.wait(2.9);
    this.black(1, 0.9);
    await this.wait(1.0);
    this.title(t('film.t3'), '');
    await this.wait(1.5);
    this.untitle();
  }
  private cardUp(text: string, n: number): void { sfx.cash(); this.card(text, '+' + num(n), 'up'); }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _h = new THREE.Vector3();
