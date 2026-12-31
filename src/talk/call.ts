// A phone call over the game: it rings, and once it is answered the picture splits and both can be seen talking.
import '../styles/call.css';
import * as THREE from 'three';
import { btn, h, svg, vibrate } from '../shared/dom';
import { addTable, t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { asset } from '../engine/pack';
import { holdIn, type Person, type PersonLook } from '../engine/people';
import { LOOKS } from '../life/cast';
import { held } from '../life/held';
import { ROOMS } from '../life/rooms';
import { Stage, type Host } from '../life/stage';
import { Talk } from './talk';

export type Step = string | { pick: string[]; then: string[][] };
export type Caller = 'sodiq' | 'ramil' | 'shukurillo' | 'azamat';
export interface Script { who: Caller; steps: Step[] }
const run = (who: Caller, key: string, n: number, from = 1): Script => ({ who, steps: Array.from({ length: n }, (_, i) => `${key}.${from + i}`) });
const thanks = (key: string): Script => ({ who: 'azamat', steps: [key + '.1', 'b.me'] });

export const CALLS: Record<string, Script> = {
  s1: { who: 'sodiq', steps: ['s1.1', { pick: ['s1.a1', 's1.b1', 's1.c1'], then: [['s1.a2'], ['s1.b2'], ['s1.c2']] }] },
  s2: run('sodiq', 's2', 5), s3: run('sodiq', 's3', 4), s4: run('sodiq', 's4', 5), s5: run('sodiq', 's5', 3), s6: run('sodiq', 's6', 3),
  r1: { who: 'ramil', steps: ['r1.1', 'r1.2', 'r1.3', { pick: ['r1.a1', 'r1.b1'], then: [['r1.a2'], ['r1.b2']] }] },
  r2: run('ramil', 'r2', 3), r3: run('ramil', 'r3', 4), r4: run('ramil', 'r4', 4),
  h1: run('shukurillo', 'h1', 7), h2: run('shukurillo', 'h2', 5), h3: run('shukurillo', 'h3', 4),
  d1: run('azamat', 'd', 3), d2: run('azamat', 'd', 3, 4),
  // so many parcels, so much money
  b25: thanks('b25'), b50: thanks('b50'), b100: thanks('b100'), b200: thanks('b200'), b300: thanks('b300'),
  // where have you been?
  y1: run('sodiq', 'y1', 4), y2: run('ramil', 'y2', 3),
};

addTable({
  'call.in': ['Kiruvchi qo‘ng‘iroq', 'Входящий звонок', 'Incoming call'],
  'call.out': ['Qo‘ng‘iroq qilinmoqda…', 'Вызов…', 'Calling…'],
  'call.yes': ['Javob berish', 'Ответить', 'Answer'],
  'call.no': ['Rad etish', 'Отклонить', 'Decline'],
  'call.end': ['Go‘shakni qo‘yish', 'Положить трубку', 'Hang up'],
  'call.missed': ['Javobsiz qo‘ng‘iroq: {0}', 'Пропущенный: {0}', 'Missed call: {0}'],
  'call.me': ['Siz', 'Вы', 'You'],
  'call.role.sodiq': ['Fargo · koordinator', 'Fargo · координатор', 'Fargo · coordinator'],
  'call.role.ramil': ['Fargo · mijozlar xizmati', 'Fargo · служба поддержки', 'Fargo · customer care'],
  'call.role.shukurillo': ['Fargo · dasturchi', 'Fargo · программист', 'Fargo · developer'],
  'call.role.azamat': ['Fargo · direktor', 'Fargo · директор', 'Fargo · director'],
});

const PI = Math.PI;
type View = [number, number, number, number, number, number];
/** Where each of them stands or sits in the office, and where he is filmed from. */
const SEAT: Record<Caller, { at: [number, number, number, number]; cam: View }> = {
  azamat: { at: [-0.3, -2.18, 0.05, -0.31], cam: [0.2, 1.42, -0.35, -0.3, 1.13, -2.18] },
  sodiq: { at: [-3.1, 0.35, 1.42, 0], cam: [-1.45, 1.66, 1.0, -3.1, 1.52, 0.35] },
  ramil: { at: [1.35, -2.05, 0.02, 0], cam: [1.75, 1.6, -0.35, 1.35, 1.46, -2.05] },
  shukurillo: { at: [2.42, -0.5, -1.0, -0.31], cam: [0.75, 1.36, 0.0, 2.42, 1.09, -0.5] },
};

/** The player during the call: where he is, and from where he is seen. */
export interface Near { scene: THREE.Scene; p: Person; cam: View; step: (dt: number) => void; sky?: THREE.Object3D; done: () => void }

export interface LineHost extends Host {
  /** the player's clothes just now */
  look: () => PersonLook;
  /** on foot or in a room he is filmed there; in the car it is the car */
  near: () => Near | null;
  /** seconds of the game that goes on while the phone rings */
  wait: (sec: number) => Promise<void>;
  /** something else needs the player now: the phone falls silent */
  stop?: () => boolean;
  /** the game stands still from here on, and goes on again */
  hold: (on: boolean) => void;
}

const PHONE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.2.4 2.4.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.6.1.3 0 .7-.2 1z"/></svg>';

/** The telephone of one game. The office at the other end is built once and kept. */
export class Line {
  /** the picture is split and the game waits */
  live = false;
  /** ringing or talking */
  on = false;
  private office: Stage | null = null;
  private cabin: Stage | null = null;
  private worn: PersonLook | null = null;
  private talk: Talk | null = null;
  private near: Near | null = null;
  private who: Caller = 'sodiq';
  private waits: { t: number; r: () => void }[] = [];
  private cams = [new THREE.PerspectiveCamera(30, 1, 0.05, 1800), new THREE.PerspectiveCamera(30, 1, 0.05, 1800)];
  private split = 0;
  private time = 0;
  private ui: HTMLElement | null = null;
  private clock = h('small', { class: 'call-time' });
  private cut: (() => void) | null = null;
  private gone = false;

  constructor(private o: LineHost) {}

  private get far(): Stage { return (this.office ??= new Stage(this.host(), ROOMS.office)); }
  private host(): Host { return { renderer: this.o.renderer, few: this.o.few, el: this.o.el }; }
  private name(who: string): string { return t('who.' + who).split(' · ')[0]; }
  /** Builds the rooms and their shaders ahead of the first call, when a short halt does not matter. */
  prepare(): void {
    const r = this.o.renderer, s = r.getSize(_v), far = this.far, car = this.car();
    // one small picture of each, with somebody in it
    if (!far.cast.sodiq) far.add('sodiq', LOOKS.sodiq, SEAT.sodiq.at[0], SEAT.sodiq.at[1], SEAT.sodiq.at[2], 'idle', 0);
    r.setScissorTest(true);
    this.shot(this.cams[0], SEAT.sodiq.cam, 0, 0, 8, 8, 0); r.render(far.scene, this.cams[0]);
    this.shot(this.cams[1], [0.34, 1.3, 1.62, 0.02, 1.13, 0], 0, 0, 8, 8, 1); r.render(car.scene, this.cams[1]);
    r.setScissorTest(false);
    r.setViewport(0, 0, s.x, s.y);
  }

  private car(): Stage {
    const s = (this.cabin ??= new Stage(this.host(), ROOMS.cabin)), look = this.o.look();
    if (this.worn !== look) { s.drop(s.me ?? undefined); s.add('me', look, 0, 0, 0, 'phone', -0.36); this.worn = look; }
    return s;
  }

  /** Rings (or is dialled) and, once answered, plays the conversation. False: nobody picked up. */
  async call(id: string, mine = false): Promise<{ ok: boolean; picks: number[] }> {
    const c = CALLS[id], none = { ok: false, picks: [] };
    if (this.on || this.gone || !c) return none;
    this.on = true; this.who = c.who;
    try {
      if (!(await this.ring(c.who, mine)) || this.gone) return none;
      return { ok: true, picks: await this.speak(c) };
    } finally { this.on = false; }
  }

  private card(who: Caller, cls: string, ...rest: (HTMLElement | null)[]): HTMLElement {
    const img = h('img', { alt: '', onerror: () => img.remove() }) as HTMLImageElement;
    img.src = asset(`faces/${who}.webp`);
    return h('div', { class: 'call-card ' + cls, role: 'alertdialog', 'aria-label': t('who.' + who) },
      h('div', { class: 'call-face ' + who }, h('span', null, t('who.' + who)[0]), img), h('div', { class: 'call-name' }, h('b', null, this.name(who)), h('small', null, t('call.role.' + who))), ...rest);
  }

  private async ring(who: Caller, mine: boolean): Promise<boolean> {
    let answer: (yes: boolean) => void = () => undefined;
    const said = new Promise<boolean>((r) => { answer = r; });
    this.cut = () => answer(false);
    const el = this.card(who, mine ? 'out' : 'in', h('div', { class: 'call-btns' },
      btn(svg(PHONE), () => answer(false), 'call-no', { 'aria-label': t('call.no') }), mine ? null : btn(svg(PHONE), () => answer(true), 'call-yes', { 'aria-label': t('call.yes') })));
    el.querySelector('small')!.textContent = mine ? t('call.out') : t('call.role.' + who);
    this.o.el.appendChild(el);
    let yes: boolean | null = null;
    void said.then((v) => { yes = v; });
    for (let i = 0; i < (mine ? 1 : 6) && yes === null && !this.gone && !this.o.stop?.(); i++) { sfx.ring(); if (!mine) vibrate([180, 90, 180]); await Promise.race([this.o.wait(mine ? 1.7 : 2.3), said]); }
    el.classList.add('out-now');
    window.setTimeout(() => el.remove(), 200);
    this.cut = null;
    return yes ?? mine;
  }

  private async speak(c: Script): Promise<number[]> {
    this.o.hold(true);
    const far = this.far, seat = SEAT[c.who], picks: number[] = [];
    let a = far.cast[c.who];
    if (!a) a = far.add(c.who, LOOKS[c.who], seat.at[0], seat.at[1], seat.at[2], 'phone', seat.at[3]);
    for (const k in far.cast) { const q = far.cast[k]; if (q !== a) { q.pose = q.lift ? 'sit' : 'idle'; holdIn(q.p, 'R', null); } }
    a.pose = 'phone'; a.heading = seat.at[2]; a.face(a.x + Math.sin(seat.at[2]), a.z + Math.cos(seat.at[2]), true);
    holdIn(a.p, 'R', held('call'));
    this.near = this.o.near();
    if (!this.near) {
      const s = this.car(), m = s.me!;
      this.near = { scene: s.scene, p: m.p, cam: [0.34, 1.3, 1.62, 0.02, 1.13, 0], step: (dt) => s.update(dt), done: () => undefined };
    }
    holdIn(this.near.p, 'R', held('call'));
    const mine = this.near.p, them = a.p;
    this.split = 0; this.time = 0;
    const tag = (cls: string, name: string, role?: string): HTMLElement => h('div', { class: 'call-tag ' + cls }, h('b', null, name), role ? h('small', null, role) : null);
    this.ui = h('div', { class: 'call-live' }, h('i', { class: 'call-line' }), h('div', { class: 'call-far' }, tag('far', this.name(c.who), t('call.role.' + c.who)), this.clock), h('div', { class: 'call-near' }, tag('near', t('call.me'))),
      btn(svg(PHONE), () => { sfx.tap(); this.talk?.close(); }, 'call-no call-end', { 'aria-label': t('call.end') }));
    this.o.el.appendChild(this.ui);
    this.talk = new Talk(this.o.el, { wait: (s) => this.wait(s), cls: 'call-talk', phone: (w) => w !== 'me', with: (w) => { this.ui?.setAttribute('data-says', w === 'me' ? 'me' : 'far'); return w === 'me' ? mine : them; } });
    this.live = true;
    const T = this.talk;
    await this.wait(0.45);
    for (const s of c.steps) {
      if (T.gone) break;
      if (typeof s === 'string') await T.say(s);
      else { const n = await T.pick(...s.pick); if (T.gone) break; picks.push(n); await T.say(...s.then[n]); }
    }
    this.end();
    return picks;
  }

  private end(): void {
    if (!this.live) return;
    this.live = false;
    this.talk?.close(); this.talk = null;
    this.ui?.remove(); this.ui = null;
    for (const w of this.waits) w.r();
    this.waits.length = 0;
    if (this.near) { holdIn(this.near.p, 'R', null); this.near.done(); this.near = null; }
    if (!this.gone) this.o.hold(false);
  }

  private wait(sec: number): Promise<void> { return new Promise((r) => this.waits.push({ t: sec, r })); }

  update(dt: number): void {
    this.time += dt;
    for (let i = this.waits.length - 1; i >= 0; i--) { const w = this.waits[i]; w.t -= dt; if (w.t <= 0) { this.waits.splice(i, 1); w.r(); } }
    if (!this.live) return;
    this.split = Math.min(1, this.split + dt * 3.2);
    this.far.update(dt);
    this.near?.step(dt);
    const s = Math.floor(this.time), text = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    if (this.clock.textContent !== text) this.clock.textContent = text;
  }

  private shot(cam: THREE.PerspectiveCamera, v: View, x: number, y: number, w: number, hh: number, i: number): void {
    const a = w / Math.max(1, hh);
    // head and shoulders, however narrow the half is
    cam.aspect = a;
    cam.fov = (2 * Math.atan(Math.tan(PI / 11.5) * Math.max(1, 0.8 / a)) * 180) / PI;
    cam.updateProjectionMatrix();
    const sway = Math.sin(this.time * 0.7 + i * 2) * 0.012;
    cam.position.set(v[0] + sway, v[1] + sway * 0.6, v[2]);
    cam.lookAt(v[3], v[4], v[5]);
    this.o.renderer.setViewport(x, y, w, hh);
    this.o.renderer.setScissor(x, y, w, hh);
  }

  /** Two pictures in one: the caller above or on the left, the player below or on the right. */
  render(): void {
    const n = this.near, r = this.o.renderer, s = r.getSize(_v), k = this.split * this.split * (3 - 2 * this.split);
    if (!n) return;
    const tall = s.y > s.x, cut = Math.round((tall ? s.y : s.x) * 0.5 * k);
    r.setScissorTest(true);
    if (cut > 2) {
      if (tall) this.shot(this.cams[0], SEAT[this.who].cam, 0, s.y - cut, s.x, cut, 0); else this.shot(this.cams[0], SEAT[this.who].cam, 0, 0, cut, s.y, 0);
      r.render(this.far.scene, this.cams[0]);
    }
    if (tall) this.shot(this.cams[1], n.cam, 0, 0, s.x, s.y - cut, 1); else this.shot(this.cams[1], n.cam, cut, 0, s.x - cut, s.y, 1);
    n.sky?.position.copy(this.cams[1].position);
    r.render(n.scene, this.cams[1]);
    r.setScissorTest(false);
    r.setViewport(0, 0, s.x, s.y);
  }

  close(): void {
    this.gone = true;
    this.cut?.();
    this.end();
    this.office?.close(); this.cabin?.close();
    this.office = this.cabin = null;
    this.o.el.querySelectorAll('.call-card').forEach((e) => e.remove());
  }
}
const _v = new THREE.Vector2();
