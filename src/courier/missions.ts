// The missions: somebody phones, something has gone wrong, and only one courier can put it right. The scripts are in
// missions.data.ts; here is what they may do. A step that fails is tried again from its own beginning and gets easier.
import type { Car } from '../engine/dynamics';
import '../styles/missions.css';
import { btn, h, svg, vibrate } from '../shared/dom';
import { addTable, som, t, tr } from '../shared/i18n';
import { reached } from '../shared/count';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { ICON, toast } from '../shared/ui';
import { LINES, NAMES } from '../talk/all';
import { MISSION_LINES, MISSION_NAMES } from '../talk/lines.mission';
import { Talk, lineOf, voice } from '../talk/talk';
import { buildPerson, animatePerson, type Person, type PersonLook } from '../engine/people';
import { LOOKS } from '../life/cast';
import { facePicture } from '../life/thumbs';
import { Cannon } from './cannon';
import { carById } from './config';
import { Credit } from './credit';
import { lanePoint, type LanePoint } from './traffic';
import { mmss } from './jobs';
import { hurtCar } from './patrol';
import { FRIEND, Gang, Runaway, byRoad, roadSpot, type Make, type Rider } from './pack';
import { BIG, CHAPTERS, CONTRACTS, MISSIONS, PARTS, type Mission } from './missions.data';
import { MISSION_LOOKS } from './missions.cast';
import type { Action } from './hud';
import type { Game } from './game';
import type { Works } from './works';
import './strings.missions';
import { Rings } from './rings';
import { openGames } from './games';

type Tr = [string, string, string];
type Spot = string;
type Said = string | { pick: string[]; then: string[][]; /** which answer it was */ got?: (n: number) => void };
type M2 = Omit<Make, 'does' | 'look'> & { look?: string; near?: number };
export interface Go { text: Tr; time?: number; gentle?: boolean; keep?: number; who?: string; turn?: string[]; least?: number; far?: number }
export type M = Missions;

/** The mission was left, or the shift is over: whoever still waits stops here. */
class Cut extends Error {}
/** One try at a step. */
interface Try { tick: (dt: number) => void; end?: () => void; blips?: (out: { x: number; z: number; col: string }[]) => void }
type Over = (why: string | null) => void;

Object.assign(LINES, MISSION_LINES);
Object.assign(NAMES, MISSION_NAMES);
addTable(Object.fromEntries(Object.entries(MISSION_LINES).map(([k, l]) => ['v.' + k, [l[1], l[2], l[3]] as Tr])));
addTable(Object.fromEntries(Object.entries(MISSION_NAMES).map(([k, n]) => ['who.' + k, n])));

export const lookOf = (who: string): PersonLook => MISSION_LOOKS[who] ?? LOOKS[who] ?? LOOKS.aka;
const nameOf = (who: string): string => t('who.' + who).split(' · ')[0];
const full = (n: number, all: number): string => '●'.repeat(Math.max(0, n)) + '○'.repeat(Math.max(0, all - n));
/** metres a second that a mission counts on */
const PACE = 10;

/** Whatever he drives at the moment: in the middle of a step he may change to another car. */
const wheel = (g: Game): Car => new Proxy({} as Car, { get: (_, k) => { const v = Reflect.get(g.car, k, g.car); return typeof v === 'function' ? v.bind(g.car) : v; }, set: (_, k, v) => Reflect.set(g.car, k, v) });

export class Missions {
  gang: Gang;
  cannon: Cannon;
  credit: Credit;
  private talk: Talk;
  private cur: Try | null = null;
  private epoch = 0;
  private ease = 0;
  /** seconds till the next one rings */
  private gap = 5;
  private card: HTMLElement | null = null;
  private now: { title: string; quit: () => void } | null = null;
  private lent = '';
  /** he drives something the mission has given him, and stays in it */
  get borrowed(): boolean { return !!this.lent; }
  private was = { damage: 0, flat: false };
  private waiting: { p: Person; x: number; z: number } | null = null;
  private shocks: number[] = [];
  private said = '';
  /** hard knocks since this one began */
  knocks = 0;

  constructor(private g: Game, private w: Works) {
    this.gang = new Gang(g);
    this.cannon = new Cannon(g, this.gang);
    this.credit = new Credit(g, this);
    this.talk = new Talk(g.el, { wait: (s) => g.wait(s), cls: 'low', phone: (who) => who !== 'me' });
  }

  private get ms() { return save().courier.ms; }

  // ---- when --------------------------------------------------------------------------------------------------

  begin(): void { this.gap = this.ms.n || this.ms.met ? 22 : 4; this.credit.begin(); }
  end(): void {
    this.epoch++;
    this.over();
    this.card?.remove(); this.card = null;
    this.credit.end();
  }
  delivered(): void { this.gap = Math.min(this.gap, 9); this.credit.look(); }

  /** Nothing else is going on. */
  idle(): boolean { return this.free() && !this.card; }
  private free(): boolean {
    const g = this.g;
    return g.mode === 'drive' && !g.freight?.on && !g.taken.lost && g.blocking === 0 && !g.derby && !g.online?.ringing && !g.stage && !g.camScene && !this.w.on && !g.jobs.busy() && !g.jobs.inHand() && !g.jobs.offer && !g.jobs.flow && !g.services.busy() && !g.services.hunted && !g.street.busy && !g.street.scene && !g.calls.on && !g.wreck.dead && !g.party.on && !g.lead?.films?.();
  }

  update(dt: number): void {
    const g = this.g;
    this.gang.update(dt);
    this.cannon.update(dt, g.carMesh, g.armoured);
    if (g.armoured && g.mode === 'drive' && Math.abs(g.car.v) > 1.2) this.tracks();
    this.credit.update(dt);
    if (this.waiting) { const q = this.waiting, me = g.services.me; q.p.group.rotation.y = Math.atan2(me.x - q.x, me.z - q.z); q.p.pose = Math.hypot(me.x - q.x, me.z - q.z) < 45 ? 'wave' : 'idle'; animatePerson(q.p, dt, 0); }
    if (g.street.scene || g.blocking) return;
    this.cur?.tick(dt);
    if (this.w.on || this.card || this.w.asking) return;
    this.gap -= dt;
    if (this.gap > 0) return;
    if (!this.free() || (g.jobs.calm && this.ms.met)) { this.gap = 3; return; }
    this.gap = 200;
    void this.ring();
  }

  /** What lies in the way of the tank. */
  private tracks(): void {
    const g = this.g, c = g.car, L = c.spec.len / 2 + 0.9, W = c.spec.wid / 2;
    const under = (x: number, z: number, wid: number): boolean => { const dx = x - c.x, dz = z - c.z, al = dx * c.fx + dz * c.fz, si = dx * c.fz - dz * c.fx; return Math.abs(si) < W + wid * 0.45 && Math.abs(al) < L + 1.4 && al * Math.sign(c.v) > -1; };
    for (const q of g.traffic.cars) if (!q.flat && Math.abs(q.x - c.x) < 8 && Math.abs(q.z - c.z) < 8 && under(q.x, q.z, q.wid)) this.cannon.crush(q);
    for (const u of this.gang.up()) if (u.col !== FRIEND && Math.abs(u.x - c.x) < 8 && Math.abs(u.z - c.z) < 8 && under(u.x, u.z, u.body.wid)) {
      if (u.tough > 2) { if (g.cool('ram' + u.does, 1.2)) hurtCar(g, this.gang, u, 12); continue; }
      hurtCar(g, this.gang, u, 200);
      g.traffic.squash(u.body);
      this.cannon.count++;
    }
  }

  // ---- the call -----------------------------------------------------------------------------------------------

  /** What comes next: the story, and after it one contract harder than the other. */
  private next(): { m: Mission; k: number; n: number } {
    const ms = this.ms, x = MISSIONS[ms.n];
    if (x) return { m: x, k: 1, n: ms.n + 1 };
    // it gets harder for a long time, and dearer for ever; every tenth is two in one, for five times the money
    const k = 1 + Math.min(4, ms.x * 0.05), big = ms.x % 10 === 9, at = (i: number) => CONTRACTS[(i * 5 + Math.floor(i / CONTRACTS.length) * 2) % CONTRACTS.length], c = at(ms.x), d = at(ms.x + 4);
    const pay = Math.round((3 + ms.x * 0.45) * (big ? 5 : 1)) * 1_000_000;
    return { m: { key: c.key, who: c.who, title: big ? BIG : c.title, pay, run: async (m) => { await c.run(m, k); if (big && d !== c) await d.run(m, k); } }, k, n: 0 };
  }
  private kicker(n: number): string { return n ? t('ms.n', n, MISSIONS.length) : t('ms.x', this.ms.x + 1) + ' · ' + rank(this.ms.x); }

  private async ring(): Promise<void> {
    const g = this.g, { m, n } = this.next(), mine = this.epoch, first = m.key + '.0', id = LINES[first] ? first : m.key;
    let say: (yes: boolean | null) => void = () => undefined;
    const said = new Promise<boolean | null>((r) => { say = r; });
    this.w.ringing = true;
    reached('missions', 1);
    const img = h('img', { alt: '', class: 'ms-face' });
    void facePicture(m.who, lookOf(m.who)).then((u) => { img.src = u; }).catch(() => undefined);
    const card = (this.card = h('div', { class: 'ms-card', role: 'alertdialog', 'aria-label': tr(m.title) },
      h('div', { class: 'ms-top' }, h('div', { class: 'ms-pic' }, h('span', null, nameOf(m.who)[0]), img), h('div', { class: 'ms-who' }, h('small', null, this.kicker(n) + ' · ' + nameOf(m.who)), h('b', null, tr(m.title)))),
      h('p', { class: 'ms-hook' }, lineOf(id)),
      h('div', { class: 'ms-pay' }, h('b', null, '+' + som(m.pay)), h('span', null, t('ms.plus', 5)), n && n % 5 === 0 && n < 30 ? h('span', { class: 'gold' }, t('ms.crate')) : null),
      h('div', { class: 'ms-btns' }, btn(t('ms.later'), () => { sfx.tap(); say(false); }, 'btn btn-dark'), btn(t('ms.yes'), () => { sfx.ok(); say(true); }, 'btn btn-go'))));
    g.el.appendChild(card);
    sfx.ring(); vibrate([180, 90, 180]);
    void g.wait(0.9).then(() => { if (this.card === card) { g.mouth.mute(6); void voice(id, { phone: true, volume: 0.95 }); } });
    // whoever does not answer is phoned again later; a newcomer has all the time in the world
    const yes = await Promise.race([said, g.wait(this.ms.met ? 24 : 600).then(() => null)]);
    card.classList.add('out');
    window.setTimeout(() => card.remove(), 220);
    if (this.card === card) this.card = null;
    if (mine !== this.epoch) return;
    this.w.ringing = false;
    this.ms.met = true;
    persist();
    if (yes) void this.play(m, n);
    else if (yes === false) { this.gap = 240; g.jobs.wake(1); } else this.gap = 90;
  }

  /** He has taken other work: whoever is ringing hangs up. */
  hush(): void { if (this.card) { this.card.remove(); this.card = null; this.w.ringing = false; } }
  /** From the phone, or straight after the last one. */
  start(m?: Mission): void {
    const g = this.g, x = m ? { m, n: -1 } : this.next();
    if (this.w.on || g.derby) return;
    if (g.jobs.inHand() || g.jobs.busy() || g.jobs.flow || g.freight?.on) { sfx.bad(); toast(t('ms.busy'), 'info', 3400); return; }
    if (g.taken.lost) g.taken.giveUp();
    if (g.foot.active) { g.curtain(0.8); g.foot.leave(true); g.setMode('drive'); g.jobs.onEnterCar(); }
    this.card?.remove(); this.card = null; this.w.ringing = false;
    this.ms.met = true;
    void this.play(x.m, x.n);
  }

  // ---- playing one ---------------------------------------------------------------------------------------------

  /** `n`: its number in the story, 0 for a contract, −1 for something of its own. */
  async play(m: Mission, n: number): Promise<boolean> {
    const g = this.g, w = this.w, mine = ++this.epoch;
    w.on = true; w.ringing = false;
    if (g.taken.on || g.taken.lost) { g.curtain(0.9); g.taken.giveUp(); }
    this.was = { damage: g.damage, flat: save().courier.flat };
    this.ease = 0; this.knocks = 0;
    this.now = { title: (n > 0 ? this.kicker(n) + ': ' : '') + tr(m.title), quit: () => void this.leave() };
    g.jobs.hush(); g.jobs.closeOffer();
    g.street.stop(); g.hud.setHint(null);
    if (n >= 0) this.title(n, m);
    try {
      await m.run(this);
      if (mine !== this.epoch) return false;
      await this.g.wait(0.5);
    } catch (e) {
      if (!(e instanceof Cut)) { this.over(); throw e; }
      if (mine === this.epoch) { this.over(); this.gap = 60; }
      return false;
    }
    if (mine !== this.epoch) return false;
    this.over();
    if (n >= 0) this.won(m, n);
    return true;
  }
  /** Its name across the picture, the way a film begins. */
  private title(n: number, m: Mission): void {
    const ch = Math.floor((n - 1) / 5), el = h('div', { class: 'ms-title' }, h('small', null, n && (n - 1) % 5 === 0 ? t('ms.chapter', ch + 1, tr(CHAPTERS[ch])) : this.kicker(n)), h('b', null, tr(m.title)));
    this.g.el.appendChild(el);
    sfx.whoosh();
    window.setTimeout(() => el.classList.add('out'), 2300); window.setTimeout(() => el.remove(), 2800);
  }
  private over(): void {
    const g = this.g, w = this.w, on = w.on;
    this.cur?.end?.(); this.cur = null;
    this.gang.clear(); this.cannon.clear();
    this.g.sky?.ground();
    this.wait4(null);
    this.talk.stop(); this.talk.hide();
    w.on = false; w.hour = null; w.timer = '';
    this.now = null; this.shocks.length = 0;
    if (!on) return;
    // the one he took for it goes back, and his own comes to him
    if (g.taken.on) { g.curtain(0.9); g.taken.giveUp(true); g.taken.free = g.foot.active; }
    if (this.lent) { const id = this.w.rig; this.lent = ''; g.curtain(0.9); g.setCar(id); g.refreshCar(); }
    // the old mechanic sees to the dents: a mission costs nothing
    g.damage = this.was.damage; save().courier.flat = this.was.flat;
    g.wear();
    g.hud.setAlert(null);
    g.setTarget(null);
    if (g.mode !== 'menu') { g.jobs.sync(); g.jobs.wake(this.w.side ? 40 : 6); }
  }
  private won(m: Mission, n: number): void {
    const g = this.g, s = save().courier, ms = s.ms;
    if (n) { ms.n = Math.max(ms.n, n); reached('missions', n + 1); } else ms.x++;
    sfx.fanfare();
    g.pay(m.pay, 'bonus', true);
    const tank = n === 30 && !s.cars.includes('tank');
    if (tank) s.cars = [...s.cars, 'tank'];
    const air = n === MISSIONS.length && !!g.sky?.present('heli');
    g.jobs.grow(5);
    persist();
    const next = this.next(), crate = n && n % 5 === 0 && n < 30 ? n / 5 : 0;
    this.gap = 150;
    const c = g.modal([
      h('div', { class: 'ms-won' }, h('small', null, n ? t('ms.n', n, MISSIONS.length) : t('ms.x', ms.x) + ' · ' + rank(ms.x)), h('h2', null, tr(m.title)), h('b', { class: 'ms-sum' }, '+' + som(m.pay)), h('span', null, t('ms.plus', 5))),
      crate ? h('div', { class: 'ms-got' }, crates(crate), h('b', null, tr(PARTS[crate - 1])), h('small', null, t('tk.parts', crate))) : null,
      tank ? h('div', { class: 'ms-got' }, h('b', null, t('tk.got'))) : null,
      air ? h('div', { class: 'ms-got' }, h('b', null, '🚁 ' + t('ms.air'))) : null,
      !n && ms.x % 10 === 0 ? h('div', { class: 'ms-got' }, h('b', null, '⭐ ' + t('ms.rank', rank(ms.x)))) : null,
      n && n < MISSIONS.length ? h('div', { class: 'bar' }, h('i', { style: { width: (n / MISSIONS.length) * 100 + '%' } })) : null,
      btn([svg(ICON.play), h('span', null, h('small', null, t('ms.next')), tr(next.m.title))], () => { c.close(); this.start(); }, 'btn btn-go btn-lg btn-block ms-next'),
      btn(t('ms.rest'), () => { sfx.tap(); c.close(); }, 'btn btn-ghost btn-block'),
    ].filter((x) => x !== null) as Node[], { title: t('ms.done'), dismissable: true, cls: 'ms-sheet' });
  }
  /** Out of it by his own wish. */
  private async leave(): Promise<void> {
    const mine = this.epoch, r = await this.g.choose(tr0(this.now?.title), t('ms.quit.ask'), [{ label: t('ui.back'), cls: 'btn btn-primary' }, { label: t('ms.quit'), cls: 'btn btn-danger' }]);
    if (r === 1 && mine === this.epoch) { this.epoch++; this.over(); this.gap = 90; }
  }

  // ---- one step -------------------------------------------------------------------------------------------------

  private ok<T>(mine: number, v: T): T { if (mine !== this.epoch) throw new Cut(); return v; }
  /** Runs a step until it is done, however many tries it takes. `once`: only one, and says how it went. */
  async step(make: (over: Over, ease: number) => Try, once = false): Promise<string | null> {
    const mine = this.epoch;
    for (let i = 0; ; i++) {
      const why = await new Promise<string | null>((res) => {
        let done = false;
        const over: Over = (r) => { if (done) return; done = true; res(r); };
        this.cur = null;
        const q = make(over, this.ease);
        if (!done) this.cur = q; else q.end?.();
      });
      if (mine !== this.epoch) throw new Cut();
      const c = this.cur as Try | null;
      c?.end?.(); this.cur = null;
      this.g.hud.setAlert(null); this.said = ''; this.w.timer = ''; this.shocks.length = 0;
      this.g.setTarget(null);
      if (!why) { sfx.ok(); return null; }
      if (once) return why;
      this.wait4(null); this.gang.clear();
      sfx.lost();
      this.ease = Math.min(3, this.ease + 1);
      const r = await this.g.choose(t('ms.fail'), t('ms.f.' + why) + (i > 0 ? ' ' + t('ms.easy') : ''), [{ label: t('ms.again'), cls: 'btn btn-go btn-lg' }, { label: t('ms.quit'), cls: 'btn btn-ghost' }, ...(i > 1 ? [{ label: t('ms.pass'), cls: 'btn btn-ghost' }] : [])]);
      this.ok(mine, 0);
      if (r === 1) throw new Cut();
      // nobody is stuck for ever: after the third time the story goes on without this part
      if (r === 2) return null;
    }
  }
  /** What has to be done, in one line at the edge of the picture. */
  private goal(text: string, warn = false): void { const k = text + warn; if (k === this.said) return; this.said = k; this.g.hud.setAlert(text, warn ? 'warn' : 'info'); }
  private goTo(x: number, z: number, label: string, r = 11, quiet = false): { x: number; z: number } {
    const tg = { x, z, label, r };
    this.g.setTarget(tg);
    if (quiet) this.g.signs();
    return tg;
  }
  private far(x: number, z: number): number { const c = this.g.services.me; return Math.hypot(c.x - x, c.z - z); }

  /** addr:180-420 · hall, usta … · lm:tvtower · here */
  private spot(at: Spot, least = 0): { x: number; z: number; dx: number; dz: number; label: string } {
    const g = this.g, c = g.car, [k, v] = at.split(':');
    const f = (q: { cx: number; cz: number; ix: number; iz: number }, label: string): { x: number; z: number; dx: number; dz: number; label: string } => ({ x: q.cx, z: q.cz, dx: q.ix, dz: q.iz, label });
    if (k === 'addr') {
      const [lo, hi] = v.split('-').map(Number), all = g.city.addressable().filter((b) => { const d = Math.hypot(b.front.cx - c.x, b.front.cz - c.z); return d > lo && d < hi; });
      for (let i = 0; i < 6 && all.length; i++) { const b = all[Math.floor(Math.random() * all.length)]; if (byRoad(g, b.front.cx, b.front.cz) < hi * 3) return f(b.front, g.city.address(b)); }
      const q = roadSpot(g, c.x, c.z, lo);
      return { ...q, dx: 0, dz: 0, label: g.city.streetAt(q.x, q.z).name };
    }
    if (k === 'lm') {
      const l = g.city.landmarks.find((x) => x.id === v) ?? g.city.landmarks[0], n = g.city.nearestSeg(l.x, l.z), out: LanePoint = { x: 0, z: 0, heading: 0 }, dir = n.seg.f > 0 ? 1 : -1;
      lanePoint(g.city, n.seg, dir, Math.max(0, g.city.lanes(n.seg, dir) - 1), Math.max(6, Math.min(n.seg.len - 6, n.s)), out);
      return { x: out.x, z: out.z, dx: 0, dz: 0, label: tr(l.name) };
    }
    if (k === 'at' && this.fixed?.at === at) return this.fixed;
    if (k === 'here') return { x: c.x, z: c.z, dx: 0, dz: 0, label: '' };
    const list = (k === 'hub' ? [g.city.hub] : g.city.poisOf(k as 'hall')).map((p) => ({ p, d: Math.hypot(p.front.cx - c.x, p.front.cz - c.z) })).sort((a, b) => a.d - b.d);
    const p = (list.find((x) => x.d >= least) ?? list[list.length - 1]).p;
    return f(p.front, tr(p.name));
  }
  private fixed: { at: Spot; x: number; z: number; dx: number; dz: number; label: string } | null = null;
  /** Settles on a place now, so that a script can put something there and come back to it. */
  place(at: Spot): { at: Spot; x: number; z: number; dx: number; dz: number } {
    const q = this.spot(at);
    return (this.fixed = { ...q, at: `at:${q.x.toFixed(1)},${q.z.toFixed(1)}` });
  }
  /** Whoever waited at the kerb is in the car now. */
  calm(): void { this.wait4(null); }
  /** Somebody who looks out for him at the kerb. */
  private wait4(who: string | null, x = 0, z = 0): void {
    if (this.waiting) { this.g.world.scene.remove(this.waiting.p.group); this.waiting = null; }
    if (!who) return;
    const p = buildPerson(lookOf(who));
    p.group.position.set(x, this.g.city.heightAt(x, z, 0.14), z);
    this.g.world.scene.add(p.group);
    this.waiting = { p, x, z };
  }

  // ---- what a script may ask for -----------------------------------------------------------------------------------

  night(): void { this.w.hour = 22 * 60 + 20; }

  /** Over the phone, while he drives. */
  async say(...ids: string[]): Promise<void> {
    const mine = this.epoch;
    this.g.mouth.mute(4);
    await this.talk.say(...ids);
    this.ok(mine, 0);
  }
  /** Face to face, next to the car. */
  async meet(who: string | string[] | null, ...lines: Said[]): Promise<void> {
    const g = this.g, mine = this.epoch, all = who === null ? [] : Array.isArray(who) ? who : [who];
    this.talk.stop(); this.talk.hide();
    if (g.foot.active) { g.foot.leave(true); g.setMode('drive'); }
    for (let i = 0; i < 40 && (g.blocking > 0 || g.car.kmh > 2 || g.camScene); i++) { g.brakeFor(0.3); await g.wait(0.1); this.ok(mine, 0); }
    this.wait4(null);
    await g.street.show(all[0] ?? 'me', async (s, on) => {
      on.out();
      all.forEach((id, i) => { const q = on.at(2.7 + i * 0.35, 1.2 - i * 1.1); on.add(id, lookOf(id), q.x, q.z, g.car.heading - Math.PI / 2); });
      for (const l of lines) {
        if (typeof l === 'string') await s.say(l);
        else { const n = await s.pick(...l.pick); l.got?.(n); await s.say(...l.then[n]); }
      }
    });
    this.ok(mine, 0);
  }
  /** Another car for the time being. */
  async lend(id: string): Promise<void> {
    const g = this.g, mine = this.epoch;
    if (this.lent === id) return;
    g.car.v = 0;
    g.curtain(1.1);
    await g.wait(0.45);
    this.ok(mine, 0);
    if (g.taken.on) g.taken.giveUp(true);
    this.lent = id;
    g.damage = 0;
    g.setCar(id); g.refreshCar();
    sfx.fanfare();
    toast(t('ms.lent', carById(id).name), 'good', 3400);
    await g.wait(0.7);
    this.ok(mine, 0);
  }

  async go(at: Spot, o: Go): Promise<void> {
    await this.step((over, ease) => {
      const g = this.g, q = this.spot(at, o.least), label = q.label || tr(o.text);
      this.goTo(q.x, q.z, label);
      if (o.who) this.wait4(o.who, q.x + q.dx * 3.4, q.z + q.dz * 3.4);
      const road = byRoad(g, q.x, q.z), way = Number.isFinite(road) ? road : this.far(q.x, q.z) * 1.5;
      const soft = 1 + ease * 0.3, all = o.gentle ? 3 + ease : 0, safe = g.damage;
      let left = o.time ? (way / PACE + 16) * o.time * soft : 0, cups = all, slow = 0, start = 7, beep = 0, turned = false;
      void safe;
      return { tick: (dt) => {
        const d = this.far(q.x, q.z), kmh = g.car.kmh;
        let text = tr(o.text), warn = false;
        if (o.time) { left -= dt; this.w.timer = mmss(Math.max(0, left)); if (left < 10) warn = true; if (left <= 0) return over('time'); }
        while (this.shocks.length) { if (this.shocks.shift()! > 4.2) { cups--; sfx.bad(); vibrate(120); if (all && cups > 0) toast(full(cups, all), 'bad', 1800); } if (all && cups <= 0) return over('broke'); }
        if (all) text += '  ' + full(cups, all);
        if (o.keep && d > 70) {
          start -= dt;
          const low = start <= 0 && kmh < o.keep;
          slow = low ? slow + dt : Math.max(0, slow - dt * 1.5);
          beep -= dt;
          if (beep <= 0) { beep = low ? 0.28 : 1; sfx.tick(); }
          if (low) { text = t('ms.fast') + ' ' + '●'.repeat(Math.max(1, Math.ceil(5 + ease - slow))); warn = true; }
          if (slow > 5 + ease) { g.fume.flash(g.car.x, 1.2, g.car.z, 3); sfx.boom?.(0.5); return over('boom'); }
        }
        this.goal(text, warn);
        // half way there it turns out to be somewhere else
        if (o.turn && !turned && d < 130) { turned = true; this.say(...o.turn).catch(() => undefined); return over(null); }
        if (d < (o.far ?? 0) || (d < 12 && kmh < 26 && g.mode === 'drive') || (g.mode === 'foot' && d < 4)) { if (!o.far) g.brakeFor(1.2); over(null); }
      } };
    });
  }

  private make(m: M2, does: Make['does'], extra: Partial<Make> = {}): Make { return { model: m.model, color: m.color, top: m.top, tough: m.tough, does, look: m.look ? lookOf(m.look) : undefined, col: m.col, ...extra }; }

  /** Through rings of light over the roofs, in a machine that somebody lends. */
  async fly(id: 'heli' | 'jet' | 'mig', n: number, secs: number, text: Tr): Promise<void> {
    const g = this.g, mine = this.epoch, sky = g.sky;
    if (!sky) return;
    g.curtain(1.2);
    await g.wait(0.5);
    this.ok(mine, 0);
    await this.step((over, ease) => {
      const c = wheel(g), big = id === 'heli' ? 9 : id === 'jet' ? 17 : 20, gap = id === 'heli' ? 150 : id === 'jet' ? 420 : 520, b = g.city.bounds, at: { x: number; y: number; z: number; h: number }[] = [];
      let x = c.x, z = c.z, h0 = Math.atan2((b.x0 + b.x1) / 2 - x, (b.z0 + b.z1) / 2 - z) + (Math.random() - 0.5), y = id === 'heli' ? 55 : 130;
      for (let i = 0; i < n; i++) {
        h0 += (Math.random() - 0.5) * (id === 'heli' ? 1.5 : 0.7);
        const out = x + Math.sin(h0) * gap < b.x0 + 80 || x + Math.sin(h0) * gap > b.x1 - 80 || z + Math.cos(h0) * gap < b.z0 + 80 || z + Math.cos(h0) * gap > b.z1 - 80;
        if (out) h0 = Math.atan2((b.x0 + b.x1) / 2 - x, (b.z0 + b.z1) / 2 - z);
        x += Math.sin(h0) * gap; z += Math.cos(h0) * gap; y = Math.max(id === 'heli' ? 38 : 80, Math.min(id === 'heli' ? 95 : 190, y + (Math.random() - 0.5) * (id === 'heli' ? 34 : 50)));
        at.push({ x, y, z, h: h0 });
      }
      const rings = new Rings(g.world.scene, at, big);
      sky.lift(id, at[0]);
      g.setTarget(null);
      let left = secs * (1 + ease * 0.35), i = 0, down = 0;
      return {
        tick: (dt) => {
          left -= dt; this.w.timer = mmss(Math.max(0, left));
          this.goal(`${tr(text)} · ${i}/${n}`, left < 12);
          rings.update(dt, i);
          const e = sky.eye, q = at[i], near = Math.hypot(e.x - q.x, sky.y - q.y, e.z - q.z);
          if (sky.in && near < big + 2 + ease * 3) { i++; sfx.coin(); vibrate(40); g.fume.flash(q.x, q.y, q.z, 3); if (i >= n) return over(null); }
          // out of the machine: whoever hangs on a parachute has failed
          if (!sky.in && (down += dt) > 2.6) return over('fly');
          if (left <= 0) over('time');
        },
        end: () => rings.dispose(),
        blips: (o) => { const q = at[i]; if (q) o.push({ x: q.x, z: q.z, col: '#ffd24a' }); },
      };
    });
    g.curtain(1.2);
    await g.wait(0.5);
    sky.ground();
    this.ok(mine, 0);
    await g.wait(0.4);
  }

  /** Drive into somebody until his car gives up. */
  async ram(m: M2, text: Tr): Promise<void> {
    await this.step((over, ease) => {
      const g = this.g, c = wheel(g), near = m.near ?? 45, u = this.gang.add(this.make(m, 'flee', { top: (m.top ?? 20) * (1 - ease * 0.12), tough: (m.tough ?? 1) * (1 - ease * 0.15) }), roadSpot(g, c.x, c.z, near, c.heading));
      const tg = this.goTo(u.x, u.z, tr(text), 0, true);
      let lost = 0, time = 0;
      this.gang.onOut = () => { g.jar(0.5); };
      return { tick: (dt) => {
        time += dt;
        tg.x = u.x; tg.z = u.z;
        if (u.run.out) { this.gang.onOut = () => undefined; return over(null); }
        const d = this.far(u.x, u.z);
        // pressed against him with the pedal down: that wears him out too
        if (d < 6 && g.mode === 'drive' && g.input.drive.throttle > 0.3) hurtCar(g, this.gang, u, dt * 8 / u.tough);
        lost = d > 330 ? lost + dt : 0;
        this.goal(`${tr(text)} · ${t('ms.d.m', Math.round(d))}  ${full(Math.ceil(u.run.hp / 25), 4)}`, d > 180);
        // he tires: nobody is hunted for ever
        if (time > 30) u.top = Math.max(7, u.top - dt * 0.09);
        if (lost > 9) over('gone');
      } };
    });
    await this.g.wait(0.8);
  }

  /** Keep behind somebody, neither too near nor too far. */
  async tail(m: M2, text: Tr, secs: number): Promise<void> {
    await this.step((over, ease) => {
      const g = this.g, c = wheel(g), u = this.gang.add(this.make(m, 'flee', { top: m.top ?? 12 }), roadSpot(g, c.x, c.z, 48, c.heading));
      u.calm = true;
      const tg = this.goTo(u.x, u.z, tr(text), 0, true);
      let left = secs * (1 - ease * 0.15), seen = 0, lost = 0, start = 6;
      return { tick: (dt) => {
        tg.x = u.x; tg.z = u.z;
        const d = this.far(u.x, u.z);
        start -= dt;
        if (d < 135) left -= dt;
        seen = d < 13 && start < 0 ? seen + dt : Math.max(0, seen - dt * 0.6);
        lost = d > 135 ? lost + dt : 0;
        this.w.timer = mmss(Math.max(0, left));
        this.goal(d < 17 ? t('ms.close') + ' ' + full(Math.ceil(5 + ease - seen), 5) : d > 110 ? t('ms.wide') : `${tr(text)} · ${t('ms.d.m', Math.round(d))}`, d < 17 || d > 110);
        if (seen > 5 + ease * 2) return over('seen');
        if (lost > 14 + ease * 4) return over('gone');
        if (left <= 0) over(null);
      } };
    });
  }

  /** They come after him: hold out, or put them all out of action. */
  async lose(n: number, secs: number, text: Tr, m: M2, once = false): Promise<string | null> {
    return this.step((over, ease) => {
      const g = this.g, c = wheel(g);
      let left = secs * (1 - ease * 0.15), held = 0;
      for (let i = 0; i < n; i++) this.gang.add(this.make(m, 'hunt', { top: (m.top ?? 24) * (1 - ease * 0.08), tough: 0.8 }), roadSpot(g, c.x, c.z, 55 + i * 22, c.heading + Math.PI));
      this.clear();
      return { tick: (dt) => {
        left -= dt;
        const up = this.gang.up('hunt'), me = g.services.me, near = up.some((u) => Math.hypot(u.x - me.x, u.z - me.z) < 7.5);
        held = near && g.car.kmh < 6 ? held + dt : Math.max(0, held - dt * 1.4);
        this.goal(held > 0.6 ? t('ms.fast') + ' ' + full(Math.ceil(4 + ease - held), 4) : `${tr(text)} · ${mmss(Math.max(0, left))}`, held > 0.6);
        if (held > 4 + ease) return over('caught');
        if (left <= 0 || !up.length) over(null);
      } };
    }, once).then((r) => { this.gang.clear(); return r; });
  }
  private clear(): void { this.g.setTarget(null); }

  async race(at: Spot, m: M2, text: Tr): Promise<void> {
    await this.step((over, ease) => {
      const g = this.g, c = wheel(g);
      let q = this.spot(at);
      // he may be standing right next to it
      if (byRoad(g, q.x, q.z) < 420) q = this.spot('addr:480-900');
      const u = this.gang.add(this.make(m, 'goal', { top: (m.top ?? 21) * (1 - ease * 0.17) }), roadSpot(g, c.x, c.z, 16, c.heading));
      this.gang.send(u, { x: q.x, z: q.z });
      this.goTo(q.x, q.z, q.label || tr(text));
      return { tick: () => {
        const d = this.far(q.x, q.z), his = Math.hypot(u.x - q.x, u.z - q.z);
        this.goal(`${tr(text)} · ${d <= his ? '1' : '2'}/2`, d > his + 40);
        if (d < 24) { g.brakeFor(1.6); return over(null); }
        if (u.home && d > 40) over('late');
        // whoever breaks down has lost
        if (u.run.out) u.dest = null;
      } };
    });
    this.gang.clear();
  }

  /** A friend's lorry has to arrive, and somebody minds. */
  async haul(cars: string[], text: Tr, line?: string): Promise<void> {
    await this.step((over, ease) => {
      const g = this.g, c = wheel(g), u = this.gang.add({ model: 'truck', color: 0xd4212b, does: 'goal', look: null, col: FRIEND, top: 10.5 }, roadSpot(g, c.x, c.z, 30, c.heading));
      const dest = roadSpot(g, u.x, u.z, 620, u.heading), start = byRoad(g, dest.x, dest.z);
      u.calm = true;
      this.gang.send(u, dest);
      const tg = this.goTo(u.x, u.z, tr(text), 0, true), todo = [...cars];
      let load = 100, time = 0, next = 6, away = 0, said = false;
      void start;
      return { tick: (dt) => {
        time += dt; next -= dt;
        const up = this.gang.up('hunt'), d = this.far(u.x, u.z);
        // the arrow shows whom to ram: the one closest to the lorry
        let foe = u, least = 45;
        for (const q of up) { const e = Math.hypot(q.x - u.x, q.z - u.z); if (e < least) { least = e; foe = q; } }
        tg.x = foe.x; tg.z = foe.z;
        if (todo.length && next <= 0 && up.length < 2 + (cars.length > 4 ? 1 : 0)) {
          const q = this.gang.add({ model: todo.shift()!, color: 0x15161a, does: 'hunt', top: 21 * (1 - ease * 0.08), tough: 0.5 }, roadSpot(g, u.x, u.z, 70, u.heading + Math.PI));
          q.after = u; next = 9;
          sfx.whoosh();
          if (line && !said && todo.length < cars.length / 2) { said = true; this.say(line).catch(() => undefined); }
        }
        // a lorry is not helpless: whoever leans on it wears out as well, only slower than under the player's bumper
        for (const q of up) if (Math.hypot(q.x - u.x, q.z - u.z) < 6) { load -= dt * 1.8 / (1 + ease * 0.4); hurtCar(g, this.gang, q, dt * 3.2 * (1 + ease * 0.4)); }
        away = d > 210 ? away + dt : 0;
        this.goal(`${tr(text)} · ${Math.max(0, Math.round(load))}%${up.length ? '  ' + '▲'.repeat(up.length) : ''}`, load < 40 || away > 0);
        if (load <= 0) return over('lost');
        if (away > 14) return over('far');
        if ((u.home || time > 170) && !up.length || (!todo.length && !up.length && time > 25)) over(null);
      } };
    });
    this.gang.clear();
  }

  /** After somebody who runs. */
  async nab(who: string, text: Tr, fast: number): Promise<void> {
    await this.step((over, ease) => {
      const g = this.g, c = wheel(g), q = roadSpot(g, c.x, c.z, 60, c.heading), r = new Runaway(g, lookOf(who), q.x, q.z, fast * (1 - ease * 0.1));
      const tg = this.goTo(r.x, r.z, tr(text), 0, true);
      let lost = 0;
      return { tick: (dt) => {
        r.update(dt);
        tg.x = r.x; tg.z = r.z;
        const d = this.far(r.x, r.z), foot = g.foot.active;
        lost = d > 190 ? lost + dt : 0;
        this.goal(!foot && d < 30 ? t('ms.walk') : foot && d > 75 ? t('ms.car') : `${tr(text)} · ${t('ms.d.m', Math.round(d))}`, d > 120);
        if (foot && d < 1.9) { sfx.ok(); g.jar(0.3); return over(null); }
        if (lost > 12) over('gone');
      }, end: () => r.dispose(), blips: (out) => out.push({ x: r.x, z: r.z, col: '#ff3b30' }) };
    });
    const g = this.g, f = g.foot;
    if (!f.active) return;
    const q = roadSpot(g, f.x, f.z, 10);
    g.curtain(0.9);
    await g.wait(0.4);
    f.leave(true);
    g.car.place(q.x, q.z, q.heading); g.refreshCar();
    g.setMode('drive');
  }

  /** `n` things are in some of `of` places. */
  async find(at: Spot, n: number, of: number, text: Tr): Promise<void> {
    await this.step((over) => {
      const g = this.g, o = this.spot(at), all = Array.from({ length: of }, (_, i) => ({ ...roadSpot(g, o.x, o.z, 90 + (i % 3) * 45, (i / of) * 6.28 + 0.4), seen: false, has: i < n }));
      for (let i = of - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), a = all[i].has; all[i].has = all[j].has; all[j].has = a; }
      // the last place he looks in is always the right one: the first never is
      let got = 0, tg = null as (typeof all)[number] | null, stay = 0, bad = 0;
      const pickNext = (): void => { const left = all.filter((q) => !q.seen).sort((a, b) => this.far(a.x, a.z) - this.far(b.x, b.z)); tg = left[0] ?? null; if (tg) this.goTo(tg.x, tg.z, tr(text), 9); };
      pickNext();
      return { tick: (dt) => {
        this.goal(`${tr(text)} · ${got}/${n}`);
        const q = all.find((x) => !x.seen && this.far(x.x, x.z) < 10);
        if (!q) { stay = 0; if (!tg) over(null); return; }
        if (g.mode === 'drive' && g.car.kmh > 14) return;
        stay += dt;
        if (stay < 0.5) return;
        stay = 0; q.seen = true;
        if (q.has) { got++; sfx.coin(); toast(t('ms.find.yes', got, n), 'good', 2600); } else { sfx.bad(); toast(t('ms.find.no.' + (1 + (bad++ % 3))), 'info', 2600); }
        if (got >= n) return over(null);
        pickNext();
      }, blips: (out) => { for (const q of all) if (!q.seen) out.push({ x: q.x, z: q.z, col: '#ffd23f' }); } };
    });
  }

  /** So many cars under the tracks. */
  async smash(n: number, secs: number, text: Tr): Promise<void> {
    await this.step((over, ease) => {
      const from = this.cannon.count, need = Math.max(3, n - ease * 2);
      let left = secs * (1 + ease * 0.3);
      this.clear();
      return { tick: (dt) => {
        left -= dt;
        const got = Math.min(need, this.cannon.count - from);
        this.goal(`${tr(text)} · ${got}/${need} · ${mmss(Math.max(0, left))}`, left < 15);
        if (got >= need) return over(null);
        if (left <= 0) over('time');
      } };
    });
  }

  /** Cars across the road, and he has to get through. */
  async block(n: number, i: number, text: Tr): Promise<void> {
    await this.step((over) => {
      const g = this.g, c = wheel(g), q = roadSpot(g, c.x, c.z, 230, c.heading + (i - 1) * 0.9), sx = Math.cos(q.heading), sz = -Math.sin(q.heading), list: Rider[] = [];
      for (let k = 0; k < n; k++) {
        const side = (k - (n - 1) / 2) * 2.7, back = (k % 2) * 3.2, u = this.gang.add({ model: ['nexia', 'cobalt', 'damas', 'lacetti'][k % 4], color: [0x15161a, 0x8b9096, 0xf4f4f2][k % 3], does: 'hunt', tough: 0.5, col: '#ff3b30' }, { x: q.x + sx * side - Math.sin(q.heading) * back, z: q.z + sz * side - Math.cos(q.heading) * back, heading: q.heading + Math.PI / 2 });
        u.run.post = true;
        list.push(u);
      }
      this.goTo(q.x, q.z, tr(text), 14);
      return { tick: () => {
        const up = list.filter((u) => !u.run.out).length;
        this.goal(`${tr(text)} · ${t('ms.left', up)}`);
        if (!up) over(null);
      } };
    });
    await this.g.wait(0.6);
    this.gang.clear();
  }

  /** All at once, and all of them have to go. */
  async wave(cars: M2[], text: Tr): Promise<void> {
    await this.step((over) => {
      const g = this.g, c = wheel(g);
      cars.forEach((m, i) => { const u = this.gang.add(this.make(m, 'hunt', { top: m.top ?? 18, tough: m.tough ?? 0.8 }), roadSpot(g, c.x, c.z, 75 + i * 12, c.heading + (i / cars.length) * 6.28)); u.near = true; });
      return { tick: () => {
        const up = this.gang.up('hunt');
        const boss = up.length === 1 && up[0].tough > 2 ? '  ' + full(Math.ceil(up[0].run.hp / 20), 5) : '';
        this.goal(`${tr(text)} · ${t('ms.left', up.length)}${boss}`);
        if (!up.length) over(null);
      } };
    });
    await this.g.wait(0.7);
    this.gang.clear();
  }

  // ---- hands and eyes --------------------------------------------------------------------------------------------------

  hit(impact: number): void { if (this.w.on) { this.shocks.push(impact); if (impact > 5) this.knocks++; } }

  actions(out: Action[]): void {
    const g = this.g;
    if (g.armoured && g.mode === 'drive') out.push({ id: 'fire', label: t('tk.fire'), cls: 'btn btn-fire', run: () => { this.cannon.fire(); } });
    if (this.w.on || !this.free() || this.card) return;
    const { m, n } = this.next();
    // before the mission is his, there is work to be had as well
    out.push({ id: 'ms' + n + m.key, label: n ? t('ms.open', n, tr(m.title)) : t('ms.openx', tr(m.title)), cls: 'btn btn-dark', run: () => this.start() });
  }
  blips(out: { x: number; z: number; col: string }[]): void { this.gang.blips(out); this.cur?.blips?.(out); }

  /** The way to the games: against bots at once, against players when there are any. */
  private arena(close: () => void): HTMLElement {
    const g = this.g;
    return h('div', { class: 'ms-arena' }, h('b', null, '🎮 ' + t('fd.title')), h('small', null, t('fd.about')), h('div', null, btn(t('fd.play'), () => { close(); window.setTimeout(() => openGames(g), 90); }, 'btn btn-go')));
  }

  // ---- in the phone -----------------------------------------------------------------------------------------------------

  tab(body: HTMLElement, close: () => void): void {
    const ms = this.ms, { m, n } = this.next();
    if (this.now) {
      const now = this.now;
      body.append(h('div', { class: 'ms-now' }, h('small', null, t('ms.tab.now')), h('b', null, now.title)), btn(t('ms.quit'), () => { close(); window.setTimeout(() => now.quit(), 60); }, 'btn btn-ghost btn-block'));
      return;
    }
    const img = h('img', { alt: '', class: 'ms-face' });
    void facePicture(m.who, lookOf(m.who)).then((u) => { img.src = u; }).catch(() => undefined);
    const id = LINES[m.key + '.0'] ? m.key + '.0' : m.key;
    body.append(h('div', { class: 'ms-now' }, h('div', { class: 'ms-top' }, h('div', { class: 'ms-pic' }, h('span', null, nameOf(m.who)[0]), img), h('div', { class: 'ms-who' }, h('small', null, this.kicker(n) + ' · ' + nameOf(m.who)), h('b', null, tr(m.title)))),
      h('p', null, lineOf(id)), h('div', { class: 'ms-pay' }, h('b', null, '+' + som(m.pay)), h('span', null, t('ms.plus', 5))), btn(t('ms.start'), () => { close(); this.start(); }, 'btn btn-go btn-block')));
    this.credit.tab(body, close);
    body.append(this.arena(close));
    const parts = Math.min(5, Math.floor(ms.n / 5));
    body.append(h('div', { class: 'ms-crates' }, crates(parts), h('b', null, t('tk.parts', parts)), h('small', null, t('tk.how'))));
    if (ms.n >= MISSIONS.length) { body.append(h('p', { class: 'ph-foot' }, t('ms.tab.end', String(ms.x)) + ' ' + rank(ms.x))); return; }
    body.append(h('ol', { class: 'ms-chapters' }, CHAPTERS.map((c, i) => { const k = Math.max(0, Math.min(5, ms.n - i * 5)); return h('li', { class: k === 5 ? 'done' : ms.n >= i * 5 ? 'now' : '' }, h('b', null, t('ms.chapter', i + 1, ms.n >= i * 5 ? tr(c) : '…')), h('small', null, full(k, 5))); })));
  }
}
/** What they call him after so many contracts: a new name every ten, and then stars without end. */
const RANKS: Tr[] = [['Yangi kelgan', 'Новичок', 'Newcomer'], ['Tezkor', 'Шустрый', 'Swift one'], ['Ishonchli', 'Надёжный', 'Trusted'], ['Usta', 'Мастер', 'Master'], ['Tulpor', 'Тулпар', 'Winged horse'], ['Burgut', 'Беркут', 'Eagle'], ['Bo‘ron', 'Буран', 'Blizzard'], ['Sardor', 'Сардор', 'Commander'], ['Afsona', 'Легенда', 'Legend'], ['Shahar xo‘jayini', 'Хозяин города', 'Lord of the city']];
export const rank = (x: number): string => { const i = Math.floor(x / 10), n = i - RANKS.length + 1; return tr(RANKS[Math.min(i, RANKS.length - 1)]) + (n > 0 ? ' ' + (n > 5 ? '★×' + n : '★'.repeat(n)) : ''); };
const tr0 = (s?: string): string => s ?? '';
/** Five crates; so many are open. */
export function crates(n: number): HTMLElement { return h('div', { class: 'crates' }, Array.from({ length: 5 }, (_, i) => h('i', { class: i < n ? 'on' : '' }, i < n ? '✓' : '?'))); }
