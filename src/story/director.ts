// From a room for five to a home of one's own: which scene follows which, and what every month brings.
import '../styles/story.css';
import './strings';
import { btn, h, pick, svg } from '../shared/dom';
import { reached } from '../shared/count';
import { t } from '../shared/i18n';
import { sfx, stopClips } from '../shared/audio';
import { persist, restartStory, save, type StorySave } from '../shared/store';
import { ICON, ask, sheet, toast } from '../shared/ui';
import { askName } from '../shared/name';
import { openSetup } from '../shared/setup';
import { allFolk, restOfFolk } from '../engine/folk';
import { holdIn, type PersonLook } from '../engine/people';
import { hasKeys } from '../engine/input';
import { preload } from '../engine/preload';
import { pickQuality } from '../engine/world';
import { bootScreen } from '../shared/boot';
import { cityNeed } from '../courier/need';
import { Game, type Lead } from '../courier/game';
import type { Action } from '../courier/hud';
import type { Errand } from '../courier/street';
import { planRoute } from '../courier/nav';
import { carById, leastOf } from '../courier/config';
import { pauseText } from '../shared/donate';
import { Market } from '../depo/market';
import { SEAT, type Actor } from '../life/actors';
import { LOOKS } from '../life/cast';
import { homeOf, homeRank, insideOf, type HomeId, type Inside } from '../life/data';
import { held } from '../life/held';
import { closeMonth, homeDeposit, nextHome } from '../life/life';
import type { SetId } from '../life/rooms';
import type { Stage } from '../life/stage';
import { byMonths, byParcels, openLife, short, showMonth } from '../life/ui';
import { DOOR, setOf, restAt, thingsAt, visit } from '../life/visit';
import { caption, confetti, endCard, memory, morningCard, shopCard, sumCard, titleCard } from './cards';
import { Corner, kerbSide } from './corner';
import { Film } from './film';
import { signPapers } from './sign';

/** The evening at home, filmed so that the one who came back tired is in the picture. */
const REST: Record<Inside, [number, number, number, number, number, number, number]> = {
  room: [0.35, 1.9, 2.9, -1.95, 0.25, 1.15, 0.88], studio: [-0.4, 1.5, 2.6, 1.5, 0.8, 0, 0.78], one: [-0.4, 1.5, 1.5, 1.7, 0.85, -1.3, 0.88], flat: [-0.6, 1.5, 1.7, 1.1, 0.9, -1.4, 0.86], house: [-0.6, 1.7, 2.6, 0.4, 1, -1.8, 0.95],
};

/** Turns somebody to the one he is talking to, and films him from there. */
function address(a: Actor, to: { x: number; z: number }, now = false): void {
  const dx = to.x - a.x, dz = to.z - a.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d, r = Math.min(1.5, d * 0.85);
  a.face(to.x, to.z, now);
  a.shot = [a.x + fx * r - fz * 0.42, 1.6, a.z + fz * r + fx * 0.42, a.x, 1.42, a.z, 1.12];
}

/** The player has left: whatever was going on ends here. */
class Cut extends Error {}

/** A story day is five minutes long and pays like a whole one. */
const PACE = 2.4, LOAD = 2.4;
/** what the player brings into the first shop, and what one earns there without being there */
const SHARE = 15_000_000, FAST = 0.75;
const LUXURY = ['li', 'm5', 'g63'];
const PI = Math.PI;

interface Day { street: { at: number; what: Errand }[]; calls: { at: number; id: string }[]; table?: boolean }
/** Every month has its own little adventures; after the eighth they come at random. */
const DAYS: Day[] = [
  { street: [], calls: [{ at: 650, id: 's1' }, { at: 1000, id: 'r4' }] },
  { street: [{ at: 556, what: 'toy' }, { at: 900, what: 'ride' }], calls: [{ at: 700, id: 'h1' }, { at: 1050, id: 's3' }] },
  { street: [{ at: 640, what: 'check' }], calls: [{ at: 850, id: 'r1' }, { at: 1080, id: 's2' }] },
  { street: [{ at: 720, what: 'lunch' }], calls: [{ at: 600, id: 's4' }, { at: 980, id: 'r3' }], table: true },
  { street: [{ at: 720, what: 'wc' }], calls: [{ at: 610, id: 'r2' }, { at: 1000, id: 'h3' }] },
  { street: [{ at: 630, what: 'ride' }, { at: 1000, what: 'check' }], calls: [{ at: 830, id: 'h2' }] },
  { street: [{ at: 700, what: 'check' }, { at: 960, what: 'ride' }], calls: [{ at: 1080, id: 's6' }] },
  { street: [{ at: 660, what: 'ride' }, { at: 900, what: 'wc' }], calls: [{ at: 800, id: 'r3' }, { at: 1090, id: 's3' }] },
];
const anyDay = (): Day => ({
  street: [...(Math.random() < 0.35 ? [{ at: 556, what: 'toy' as Errand }] : []), { at: 640 + Math.random() * 60, what: pick(['check', 'ride', 'wc'], Math.random) as Errand }, { at: 930 + Math.random() * 60, what: pick(['check', 'ride', 'lunch'], Math.random) as Errand }],
  calls: [{ at: 800, id: pick(['s1', 's2', 's3', 's4', 'r1', 'r3', 'r4', 'h2', 'h3'], Math.random) }],
});

export class Story implements Lead {
  private g: Game | null = null;
  private mk: Market | null = null;
  private box: HTMLElement | null = null;
  private giveUp: (() => void) | null = null;
  private dead = false;
  private end!: () => void;
  private cut = new Promise<never>((_, no) => { this.end = () => no(new Cut()); });
  /** ends the day that is being played: what it brought */
  private dayDone: ((net: number) => void) | null = null;
  private skip: (() => void) | null = null;
  private onWay: { x: number; z: number; far: number; hint: number; there: () => void } | null = null;
  private bar: HTMLElement;
  private skipBtn: HTMLElement;

  constructor(private root: HTMLElement, private exit: () => void) {
    this.cut.catch(() => undefined);
    this.skipBtn = btn([h('span', null, t('st.skip')), svg(ICON.next)], () => { const f = this.skip; this.skipping(null); sfx.whoosh(); f?.(); }, 'st-skip');
    this.bar = h('div', { class: 'st-bar', hidden: true }, btn(svg(ICON.back), () => this.leave(), 'icon-btn', { 'aria-label': t('ui.menu') }), h('span', { class: 'grow' }), this.skipBtn);
  }

  private get st(): StorySave { return save().story; }
  private saw(id: string): boolean { return this.st.seen.includes(id); }
  private mark(id: string): void { if (!this.saw(id)) this.st.seen.push(id); persist(); }
  private get host(): HTMLElement { return this.g?.el ?? this.mk?.el ?? this.root; }
  private get owner(): boolean { return this.saw('shop'); }

  /** Waits, unless the player leaves. */
  private async _<T>(p: Promise<T> | T): Promise<T> {
    const v = await Promise.race([p, this.cut]);
    if (this.dead) throw new Cut();
    return v as T;
  }
  private sleep(ms: number): Promise<void> { return this._(new Promise<void>((r) => setTimeout(r, ms))); }

  async run(): Promise<void> {
    try {
      await this.city();
      for (;;) {
        const what = await this._(titleCard(this.host, { month: this.st.home.month, begun: !!this.st.at, film: this.st.film, leave: () => this.quit() }));
        if (what === 'film') { await this.film(); this.shut(); continue; }
        if (what === 'again') { restartStory(); this.g!.setCar(save().courier.car); }
        if (!save().named) await this._(askName((c, o) => this.g!.modal(c, o)));
        break;
      }
      if (!this.st.at) this.to('film');
      for (;;) {
        const at = this.st.at;
        if (at === 'film') { await this.film(); this.to('room'); } else if (at === 'room') await this.room();
        else if (at === 'street') await this.meeting();
        else if (at === 'drive') await this.toOffice();
        else if (at === 'office') await this.office();
        else if (at === 'end') await this.ending();
        else await this.month();
      }
    } catch (e) { if (!(e instanceof Cut)) { console.error(e); throw e; } }
  }
  private to(at: string): void { this.st.at = at; persist(); if (at !== 'film') reached('story', 2); }

  // ---- the two games it is played in ----------------------------------------------------------------

  private async city(): Promise<Game> {
    if (this.g) return this.g;
    this.closeShop();
    const need = cityNeed(save().courier.car);
    // the first thing in the story is people, not his car; and soon a Li will stand before the house
    if (!this.st.at) need.later = ['li', ...(need.later ?? [])];
    return this._(new Promise<Game>((done) => {
      this.giveUp = preload(this.root, { ...need, own: this.st.at ? need.own : undefined, tip: t('st.tip') }, () => {
        const g = (this.g = new Game(this.root, () => this.quit(), this));
        g.pace = PACE; g.load = LOAD;
        g.el.append(this.bar);
        return g.warm.then(() => done(g));
      });
    }));
  }
  private async shop(): Promise<Market> {
    this.closeCity();
    this.closeShop();
    const stage = h('div', { class: 'dp-stage' });
    stage.dataset.screen = 'market';
    this.box = h('div', { class: 'depo game-ui' }, stage);
    this.root.append(this.box);
    return this._(new Promise<Market>((done) => {
      const none = (): void => undefined;
      this.giveUp = preload(stage, { cars: ['cobalt', 'damas'], people: true, trees: true, tip: t('mk.tip') }, () => {
        const m = (this.mk = new Market(stage, { role: none, market: none, shop: none, customer: none, exit: none }, { look: this.look, dayOver: (n) => { this.st.shopNet = n; this.dayDone?.(n); }, leave: () => this.leave() }));
        m.el.append(this.bar);
        if (import.meta.env.DEV) (window as unknown as { __mk: Market }).__mk = m;
        done(m);
      });
    }));
  }
  private reel: Film | null = null;
  private closeCity(): void { this.giveUp?.(); this.reel?.close(); this.reel = null; this.bar.remove(); this.g?.dispose(); this.g = null; }
  private closeShop(): void { this.giveUp?.(); this.bar.remove(); this.mk?.dispose(); this.mk = null; this.box?.remove(); this.box = null; }

  /** What the player wears. */
  private get look(): PersonLook { return this.owner ? (this.st.home.shops.length >= 2 ? LOOKS.rich : LOOKS.shopkeeper) : this.g?.me ?? LOOKS.student; }

  private open(id: SetId): Stage {
    if (this.dead) throw new Cut();
    return this.g ? this.g.openStage(id) : this.mk!.openRoom(id);
  }
  private shut(to: 'menu' | 'scene' | 'drive' = 'menu'): void {
    if (this.g) { this.g.closeStage(to); if (to === 'menu') { this.g.hud.show('menu'); this.g.parkAt(this.g.city.home); } } else this.mk?.closeRoom();
  }
  private fade(): Promise<void> { (this.g ?? { curtain: (s: number) => { const e = h('div', { class: 'curtain', style: { animationDuration: s + 's' } }); e.addEventListener('animationend', () => e.remove()); this.host.append(e); } }).curtain(1.4); return this.sleep(560); }

  /** Shows the way out of a scene while there is one. */
  private skipping(f: (() => void) | null): void { this.skip = f; this.bar.hidden = !f && !this.showBar; this.skipBtn.hidden = !f; }
  private showBar = false;
  films(): boolean { return !this.bar.hidden; }
  private barOn(on: boolean): void { this.showBar = on; this.bar.hidden = !on && !this.skip; }

  // ---- the beginning --------------------------------------------------------------------------------

  /** How it came to this: a debt, a wet road, and a man with a parcel. */
  private async film(): Promise<void> {
    await this.city();
    // everybody in it has clothes of his own: on a slow network they may still be on their way
    if (!allFolk()) {
      const wait = bootScreen(this.host, t('film.soon')), few = pickQuality() === 'low';
      try { await this._(Promise.race([restOfFolk(few), this.sleep(12_000)])); } finally { wait.done(); }
    }
    const f = (this.reel = new Film(await this.city()));
    this.barOn(true); this.skipping(() => f.skip());
    await this._(f.play());
    this.reel = null;
    this.skipping(null); this.barOn(false);
    this.st.film = true; persist();
  }

  /** One room, five people, eleven socks. */
  private async room(): Promise<void> {
    const g = await this.city();
    g.dress = LOOKS.student;
    await this.fade();
    const s = this.open('shared'), bed = restAt('room').at, me = s.add('me', LOOKS.student, bed[0], bed[1], bed[2], 'lie', bed[3]), c = this.mates(s);
    this.barOn(true); this.skipping(() => s.rush());
    caption(g.el, 'st.cap.room');
    // what one sees in the morning: the socks on the line, the neighbours, and oneself on the floor
    s.cut(1.9, 1.75, 2.0, -1.6, 1.25, -0.9, 0.95);
    await this._(s.wait(2.5));
    s.cut(-1.95, 1.8, 1.9, 1.6, 1.15, -1.1, 0.95);
    await this._(s.wait(2.3));
    s.cut(-0.35, 1.35, 2.3, -1.85, 0.35, 1.4, 1.1);
    await this._(s.wait(1.4));
    me.x = 0.2; me.z = 0.9; me.lift = 0; address(me, c.doston, true);
    me.pose = 'angry';
    await this._(s.say('a.1'));
    c.doston.pose = 'sit';
    await this._(s.say('a.2'));
    me.pose = 'ask';
    await this._(s.say('a.3', 'a.4'));
    me.pose = 'idle'; address(me, c.bek);
    await this._(s.say('a.5'));
    c.otash.face(me.x, me.z); c.otash.pose = 'give';
    await this._(s.say('a.6'));
    address(me, c.otash);
    await this._(s.say('a.7'));
    c.otash.pose = 'stir'; c.otash.face(0.42, -2);
    await this._(s.say('a.8'));
    address(me, c.ilhom);
    await this._(s.say('a.9'));
    address(me, { x: -0.4, z: -0.9 });
    me.pose = 'cheer';
    await this._(s.say('a.10'));
    me.pose = 'idle';
    await this._(s.say('a.11'));
    s.talk.hide();
    this.skipping(null);
    await this.walkOut(s, 'room', 'st.out');
    this.to('street');
  }
  /** The four one shares the room with. */
  private mates(s: Stage): Record<string, ReturnType<Stage['add']>> {
    const doston = s.add('doston', LOOKS.doston, -1.88, -0.9, PI / 2, 'sit', SEAT + 0.05), bek = s.add('bek', LOOKS.bek, 2.12, -1.2, -PI / 2, 'play', 0.5);
    const otash = s.add('otash', LOOKS.otash, 0.42, -0.95, PI, 'stir'), ilhom = s.add('ilhom', LOOKS.ilhom, 2.24, -0.3, 0, 'lie', 1.62);
    holdIn(bek.p, 'R', held('phone')); holdIn(otash.p, 'R', held('ladle'));
    doston.shot = [-0.6, 1.35, 0.1, -1.9, 0.95, -0.9]; bek.shot = innerWidth < innerHeight ? [1.0, 1.12, -0.6, 2.12, 1.0, -1.2] : [0.7, 1.3, -0.42, 2.12, 1.14, -1.2, 1]; otash.shot = [0.85, 1.55, 0.5, 0.42, 1.32, -0.95]; ilhom.shot = [0.95, 2.4, -0.62, 2.24, 1.76, -1.5, 1.15];
    return { doston, bek, otash, ilhom };
  }
  /** Walk about the home, try things, and leave by the door. */
  private async walkOut(s: Stage, id: HomeId, label: string): Promise<void> {
    const d = DOOR[insideOf(id)];
    if (!this.saw('roam')) { toast(t('st.roam'), 'info', 5200); this.mark('roam'); }
    await this._(new Promise<void>((r) => { s.hasty = false; this.skipping(r); s.roam([...thingsAt(s, id), { x: d.x, z: d.z, y: 2.2, at: d.at, label: t(label), main: true, run: () => { sfx.door(); r(); } }]); }));
    this.skipping(null);
  }

  /** Outside stands a car that costs more than the whole block, and somebody who once smelled of socks. */
  private async meeting(): Promise<void> {
    const g = await this.city(), home = g.city.home, at = kerbSide(home), head = Math.atan2(home.front.dx, home.front.dz);
    g.dress = LOOKS.student;
    await this.fade();
    g.closeStage('scene');
    g.parkAt(home);
    g.clock = 10 * 60;
    const c = new Corner(g), li = c.car('li', { color: 0x16181d, plate: 7 }, at(9.4, 0.1), head);
    this.barOn(true); this.skipping(() => c.rush());
    const boy = c.add('boy', LOOKS.boy, at(8.6, 2.1), at(6, 2.4)), me = c.add('me', LOOKS.student, at(-1.5, 3.1), at(6, 2.6));
    boy.pose = 'fold';
    // the car first, as anybody would look
    const e = at(14.6, 3.0), l = at(9.2, 0.1);
    c.shots.from(e.x, 0.9, e.z, l.x, 0.85, l.z, 1);
    caption(g.el, 'st.cap.street');
    sfx.whoosh();
    await this._(c.wait(2.6));
    const w = at(2.2, 5.6);
    c.shots.from(w.x, 1.7, w.z, me.x, 1.25, me.z, 1.05); c.shots.follow(me);
    await this._(Promise.race([me.walk(at(6.7, 2.45), 1.75), c.wait(6)]));
    me.arrive();
    me.face(boy.x, boy.z); boy.face(me.x, me.z); me.pose = 'wave';
    let off: (() => void) | null = null;
    const show = (n: 1 | 2 | 3 | 4) => (): void => { off?.(); off = memory(g.el, n); };
    c.view = {
      'b.5': () => { const a = at(-3.4, -2.6), b = at(0, 0); c.shots.from(a.x, 1.25, a.z, b.x, 0.75, b.z, 1.05); show(1)(); },
      'b.6': show(2), 'b.7': show(3), 'b.8': show(4),
      'b.9': () => { off?.(); off = null; c.shots.over(me, boy, -1); },
    };
    await this._(c.say('b.1'));
    me.pose = 'idle'; boy.pose = 'idle';
    await this._(c.say('b.2', 'b.3', 'b.4'));
    boy.pose = 'ask';
    await this._(c.say('b.5', 'b.6', 'b.7', 'b.8'));
    (off as (() => void) | null)?.();
    boy.pose = 'idle';
    await this._(c.say('b.9', 'b.10', 'b.11'));
    c.talk.hide();
    // he goes round to the door and is gone
    const q = at(6.0, -4.4);
    c.shots.from(q.x, 1.6, q.z, l.x, 0.9, l.z, 0.95);
    boy.eye = null;
    await this._(Promise.race([boy.walk([at(6.2, 1.6), at(6.2, -1.6), at(9.3, -1.45)], 2.6), c.wait(5)]));
    c.drop('boy'); sfx.door();
    await this._(c.wait(0.7));
    me.face(at(20, 0).x, at(20, 0).z); me.pose = 'cheer';
    li.go = 15; sfx.whoosh();
    await this._(c.wait(2.3));
    this.skipping(null);
    await this.fade();
    c.close();
    this.to('drive');
  }

  /** The first drive: a few hundred metres to the office, with a word of advice on the way. */
  private async toOffice(): Promise<void> {
    const g = await this.city(), hub = g.city.poisOf('hub')[0], f = hub.front, home = g.city.home;
    g.dress = LOOKS.student;
    if (g.stage) g.closeStage('menu');
    g.parkAt(home);
    const r = planRoute(g.city, g.car.x, g.car.z, g.car.heading, { x: f.cx, z: f.cz });
    let long = 0;
    for (let i = 1; i < r.pts.length; i++) long += Math.hypot(r.pts[i].x - r.pts[i - 1].x, r.pts[i].z - r.pts[i - 1].z);
    if (long > 620) {
      // most of the way is no use to anybody: start where the last streets begin
      let left = 430, i = r.pts.length - 1;
      for (; i > 0; i--) { const a = r.pts[i - 1], b = r.pts[i], d = Math.hypot(b.x - a.x, b.z - a.z); if (d < left || d < 1) { left -= d; continue; } const k = left / d, x = b.x + (a.x - b.x) * k, z = b.z + (a.z - b.z) * k; g.car.place(x, z, Math.atan2(b.x - a.x, b.z - a.z)); break; }
      g.camYaw = g.car.heading;
      toast(t('st.near'), 'info', 3000);
    }
    g.energy = 100; g.clock = 11 * 60; g.time = 0;
    this.quietDay();
    g.setMode('drive');
    g.hud.show('play');
    g.refreshHud();
    this.barOn(false); this.skipping(null);
    g.setTarget({ x: f.cx, z: f.cz, r: 14, label: t('st.drive') });
    await this._(new Promise<void>((there) => { this.onWay = { x: f.cx, z: f.cz, far: 26, hint: 0, there }; }));
    this.onWay = null;
    g.setTarget(null);
    if (g.foot.active) { g.foot.leave(true); g.setMode('drive'); }
    this.to('office');
  }
  /** No parcels, no police, no calls. */
  private quietDay(): void { const g = this.g!; g.jobs.rest = true; g.street.plan.length = 0; g.calls.plan.length = 0; }
  tick(): void {
    const g = this.g, w = this.onWay;
    if (!g || !w) return;
    // whoever looks at the city first may take his time: at 21:00 the shift would end, and nobody would be at the office
    if (g.clock > 19 * 60) g.clock = 19 * 60;
    const me = g.mode === 'foot' ? g.foot : g.car, d = Math.hypot(me.x - w.x, me.z - w.z);
    if (w.hint === 0) { w.hint = 1; toast(t(hasKeys() ? 'st.drive.k' : 'st.drive.1'), 'info', 6500); } else if (w.hint === 1 && g.time > 12) { w.hint = 2; toast(t('st.drive.2'), 'info', 5000); } else if (w.hint === 2 && d < 60) { w.hint = 3; toast(t('st.drive.3'), 'good', 5000); }
  }
  actions(out: Action[]): void {
    const g = this.g, w = this.onWay;
    if (!g || !w) return;
    // by car or on foot
    const walks = g.mode === 'foot', me = walks ? g.foot : g.car;
    if (Math.hypot(me.x - w.x, me.z - w.z) < w.far && (walks || Math.abs(g.car.v) < 2)) out.push({ id: 'office', label: t('st.enter'), run: w.there });
  }

  /** Tea, three papers, and everybody who is going to phone from now on. */
  private async office(): Promise<void> {
    const g = await this.city();
    g.dress = LOOKS.student;
    await this.fade();
    const s = this.open('office'), sit = SEAT;
    const me = s.add('me', LOOKS.student, 2.9, 2.6, PI), azamat = s.add('azamat', LOOKS.azamat, -0.3, -2.2, 0, 'sit', sit);
    const sodiq = s.add('sodiq', LOOKS.sodiq, -3.1, 0.55, 1.2, 'fold'), ramil = s.add('ramil', LOOKS.ramil, 1.95, -2.1, 0.1, 'phone'), dev = s.add('shukurillo', LOOKS.shukurillo, 2.42, -0.5, PI / 2, 'sit', sit);
    holdIn(ramil.p, 'R', held('call'));
    azamat.shot = [-0.62, 1.45, -0.1, -0.3, 1.16, -2.2, 1.15];
    this.barOn(true); this.skipping(() => s.rush());
    caption(g.el, 'st.cap.office');
    s.whole();
    await this._(s.wait(1.2));
    azamat.eye = { x: me.x, z: me.z };
    me.shot = [1.0, 1.55, 0.2, 2.2, 1.45, 1.9];
    await this._(Promise.race([me.walk([{ x: 1.3, z: 1.2 }, { x: -1.05, z: 0.5 }], 1.7), s.wait(5)]));
    me.arrive();
    await this._(s.say('c.1'));
    me.x = -1.05; me.z = -0.44; me.heading = PI; me.face(-1.05, -3, true); me.lift = sit; me.pose = 'sit';
    me.shot = [0.55, 1.4, -1.35, -1.05, 1.1, -0.44, 1.1]; me.eye = { x: azamat.x, z: azamat.z, h: 1.2 };
    await this._(s.say('c.2', 'c.3'));
    s.talk.hide();
    if (!s.hasty) await this._(signPapers(g.el));
    await this._(s.say('c.4', 'c.5'));
    // and now the people one is going to hear from every day
    me.lift = 0; me.pose = 'idle'; me.x = -0.75; me.z = 0.35; me.shot = null;
    sodiq.shot = [-0.95, 1.62, 1.0, -2.4, 1.52, 0.45, 1.1]; ramil.shot = [0.15, 1.6, 0.5, 1.2, 1.5, -0.35, 1.15]; dev.shot = [1.36, 1.44, 0.56, 2.42, 1.12, -0.5, 1.12];
    await this._(Promise.race([sodiq.walk({ x: -2.35, z: 0.45 }, 1.6), s.wait(1.4)]));
    sodiq.arrive(); sodiq.pose = 'hips'; me.face(sodiq.x, sodiq.z, true); me.eye = { x: sodiq.x, z: sodiq.z }; sodiq.eye = { x: me.x, z: me.z };
    me.shot = [-2.55, 1.7, -0.35, -0.75, 1.5, 0.35, 1.1];
    await this._(s.say('c.6', 'c.7'));
    sodiq.pose = 'flex';
    await this._(s.say('c.8'));
    sodiq.pose = 'fold';
    holdIn(ramil.p, 'R', null); ramil.pose = 'idle';
    void ramil.walk([{ x: 1.7, z: -1.0 }, { x: 1.2, z: -0.35 }], 1.8).then(() => ramil.face(me.x, me.z));
    s.cut(-1.9, 1.75, 1.7, 0.9, 1.3, -0.6, 1);
    await this._(s.wait(1.5));
    ramil.arrive(); ramil.eye = { x: me.x, z: me.z }; me.face(ramil.x, ramil.z);
    await this._(s.say('c.9'));
    dev.eye = { x: me.x, z: me.z }; dev.heading = -PI * 0.42; dev.face(me.x, me.z, true); me.face(dev.x, dev.z); me.eye = { x: dev.x, z: dev.z };
    me.shot = [0.62, 1.58, 0.72, -0.75, 1.46, 0.35, 1.12];
    await this._(s.say('c.10', 'c.11', 'c.12'));
    // the uniform
    azamat.lift = 0; azamat.pose = 'give'; azamat.x = -1.75; azamat.z = -0.95; azamat.face(me.x, me.z, true); azamat.eye = { x: me.x, z: me.z };
    azamat.shot = [-0.35, 1.68, 1.15, -1.75, 1.5, -0.95, 1.15]; me.eye = { x: azamat.x, z: azamat.z }; me.face(azamat.x, azamat.z);
    await this._(s.say('c.13'));
    s.talk.hide();
    g.curtain(0.9);
    await this._(s.wait(0.42));
    save().courier.sticker = true;
    g.dress = null;
    me.dress(g.me); me.pose = 'cheer';
    me.shot = [-1.35, 1.6, -1.35, -0.75, 1.35, 0.35, 0.92];
    s.cut(...(me.shot.slice(0, 6) as [number, number, number, number, number, number]), 0.9);
    sfx.fanfare();
    confetti(g.el, 40);
    await this._(s.wait(1.5));
    me.pose = 'idle'; azamat.pose = 'idle';
    await this._(s.say('c.14', 'c.15'));
    s.talk.hide();
    this.skipping(null); this.barOn(false);
    await this.fade();
    save().courier.sticker = save().courier.chosen = save().courier.tutorialDone = true;
    g.dress = null;
    g.setCar(save().courier.car);
    this.shut();
    this.to('days');
  }

  // ---- month after month ----------------------------------------------------------------------------

  private async month(): Promise<void> {
    const st = this.st, n = st.day;
    if (!this.g && !this.mk) await this.city();
    // whoever closed the page right after the purchase still gets to walk in
    if (st.home.home !== 'room' && !this.saw('home:' + st.home.home)) { await this.moved(st.home.home, 'room'); await this.fade(); this.shut(); }
    if (n === 7 && this.g && st.net > 600_000 && !this.saw('praise')) await this.praise();
    const what = await this.morning(n);
    let net = 0;
    if (what === 'fast') {
      net = Math.round(((this.owner ? st.shopNet || 9_000_000 : st.net) * FAST) / 1000) * 1000;
      this.g?.curtain(1.6);
      await this.sleep(500);
    } else if (what === 'shop') {
      const m = await this.shop();
      this.barOn(false); this.skipping(null);
      void m;
      net = await this.untilOver();
    } else net = await this.courierDay(n);
    st.fast = what === 'fast';
    await this.evening(net, what);
  }

  private async morning(n: number): Promise<'work' | 'shop' | 'fast'> {
    const st = this.st, l = st.home, shop = this.owner, up = nextHome(l), day = n <= 8 ? n : 0;
    let goal = '', need = 0;
    if (shop && l.shops.length < 3) goal = t('st.day.goalShops', 3 - l.shops.length);
    else if (shop && !LUXURY.includes(st.courier.car)) goal = t('st.day.goalLux');
    else if (up && !l.homeLoan.left) { goal = t('life.home.' + up); need = homeOf(up).rent || homeDeposit(up); } else goal = t('st.day.goalCar');
    const options: { id: 'work' | 'shop' | 'fast'; label: string }[] = shop ? [{ id: 'shop', label: t('st.workShop') }, { id: 'fast', label: t('st.fastShop', short((st.shopNet || 9_000_000) * FAST * 26)) }, { id: 'work', label: t('st.workCar') }] : [{ id: 'work', label: t('st.work') }];
    // now and then the player may let a month pass, but not two in a row
    if (!shop && n > 2 && !st.fast && st.net > 250_000) options.push({ id: 'fast', label: t('st.fast', short(st.net * FAST * 26)) });
    if (this.g) { if (this.g.stage) this.shut(); this.g.setMode('menu'); this.g.hud.show('menu'); this.g.parkAt(this.g.city.home); }
    this.barOn(true); this.skipping(null);
    return this._(morningCard(this.host, { month: l.month, title: shop ? t('st.ds') : t(day ? 'st.d' + day : 'st.dn'), text: shop ? t('st.ds.s') : t(day ? `st.d${day}.s` : 'st.dn.s'), goal, money: st.money, need, options }));
  }

  /** A day on the road. */
  private async courierDay(n: number): Promise<number> {
    const g = await this.city(), day = n <= DAYS.length ? DAYS[n - 1] : anyDay(), s = save().courier;
    this.barOn(false); this.skipping(null);
    g.dress = null;
    g.jobs.rest = false;
    s.sticker = true;
    g.showCar(s.car);
    g.parkAt(g.city.home);
    g.startShift();
    g.street.plan = day.street.map((x) => ({ ...x }));
    g.calls.plan = day.calls.map((x) => ({ ...x }));
    g.calls.table = !!day.table;
    if (n === 1) this.garageHow();
    const got = (this.st.net = await this.untilOver()), x = g.st, income = x.jobs + x.tips + x.bonus;
    await this._(sumCard(g.el, { parcels: x.delivered, income, costs: income - got, net: got }));
    return got;
  }
  private garageHow(): void { this.g!.garage.how(['c.how.1', 'c.how.2', 'c.how.3', 'st.how']); }
  private untilOver(): Promise<number> { return this._(new Promise<number>((r) => { this.dayDone = r; })); }
  dayOver(): void { reached('story', 3); this.dayDone?.(this.g!.daily); }

  /** Home, the bills, a phone call, and what to do with the money. */
  private async evening(net: number, what: 'work' | 'shop' | 'fast'): Promise<void> {
    const st = this.st, l = st.home, cars = save().courier, purse = { get money() { return st.money; }, set money(v: number) { st.money = v; } };
    const was = { home: l.home, car: cars.car };
    await this.fade();
    let s = this.atHome();
    // whoever drives a parcel himself leaves the shop to a manager
    const r = closeMonth(l, purse, net + (what === 'work' && this.owner ? (st.shopNet || 9_000_000) * FAST : 0), what === 'work' ? leastOf(this.g?.st.delivered ?? 0) : 0);
    st.day++;
    persist();
    reached('story', st.day > 3 ? 5 : 4);
    this.barOn(false); this.skipping(null);
    await this.sleep(700);
    await this._(showMonth(r, st.money, this.host));
    if (!this.saw('d1') && this.g && what === 'work') { this.mark('d1'); await this._(s.wait(0.6)); await this._(this.g.calls.line.call('d1')); }
    await this._(openLife({ life: l, purse, shops: this.owner, cars, plates: cars, plus: true, part: 'story', wait: (id) => { const a = byParcels(cars.delivered)(id), b = byMonths(l.month)(id); return a && b && (this.owner ? b : a); }, look: async (id) => { await visit(this.open(setOf(id)), id, this.look); s = this.atHome(); }, go: t('st.on') }, this.host, this.owner ? 'shops' : 'home'));
    persist();
    if (l.home !== was.home) await this.moved(l.home, was.home);
    if (cars.car !== was.car) await this.newCar();
    if (!this.owner && l.own.length > 0 && st.money >= SHARE) await this.firstShop();
    if (this.owner && !this.saw('end') && l.shops.length >= 3 && LUXURY.includes(cars.car)) { this.to('end'); return; }
    if (this.g) { await this.fade(); this.shut(); } else this.mk?.closeRoom();
    this.to('days');
  }

  /** The player on his own sofa, or on the mattress between the others. */
  private atHome(): Stage {
    const id = this.st.home.home, s = this.open(setOf(id)), r = restAt(id), me = s.add('me', this.look, r.at[0], r.at[1], r.at[2], r.pose, r.at[3]);
    if (id === 'room') { this.mates(s); me.shot = null; }
    this.barOn(false); this.skipping(null);
    const v = REST[insideOf(id)], low = innerWidth < innerHeight ? 0.75 : 0; // on a phone the bill covers the lower half
    s.cut(v[0], v[1], v[2], v[3], v[4] - low, v[5], v[6]);
    return s;
  }

  /** The first steps into a new home. */
  private async moved(to: HomeId, from: HomeId): Promise<void> {
    if (homeRank(to) <= homeRank(from) && this.saw('home:' + to)) return;
    this.mark('home:' + to);
    if (to === 'flat' && this.st.home.homeLoan.left) await this.bank();
    await this.fade();
    const s = this.open(setOf(to)), d = DOOR[insideOf(to)], me = s.add('me', this.look, d.at.x * 0.86, d.at.z, Math.atan2(-d.at.x, 0.2));
    this.barOn(true); this.skipping(() => s.rush());
    caption(this.host, 'st.cap.' + insideOf(to));
    s.whole();
    sfx.fanfare(); confetti(this.host);
    if (to === 'studio' || to === 'one') {
      const x = to === 'studio' ? 0.62 : -0.35, z = to === 'studio' ? 1.3 : 0.9, lady = s.add('egasi', LOOKS.egasi, x, z, -PI / 2, 'ask');
      holdIn(lady.p, 'L', held('keys'));
      await this._(Promise.race([me.walk({ x: x - (to === 'studio' ? 1.05 : 1.25), z: z + 0.15 }, 1.5), s.wait(4)]));
      me.arrive(); me.face(lady.x, lady.z); lady.face(me.x, me.z);
      await this._(s.wait(0.5));
      await this._(to === 'studio' ? s.say('e.1', 'e.2', 'e.3', 'e.4', 'e.5') : s.say('e.6', 'e.7', 'e.8'));
      s.talk.hide();
      void lady.walk([d.at], 1.6).then(() => { sfx.door(); s.drop(lady); });
      s.whole();
      await this._(s.wait(1.6));
      s.drop(s.cast.egasi);
    } else if (to === 'flat') {
      await this._(Promise.race([me.walk({ x: -0.9, z: 1.1 }, 1.5), s.wait(4)]));
      me.arrive(); me.pose = 'cheer'; me.face(0.5, 4);
      me.shot = [0.6, 1.6, 2.9, -0.9, 1.45, 1.1, 1.15];
      await this._(s.say('g.1'));
      me.pose = 'idle';
      s.talk.hide(); sfx.knock();
      await this._(s.wait(1));
      const bek = s.add('bek', LOOKS.bek, d.at.x, d.at.z, PI / 2);
      s.whole();
      await this._(Promise.race([bek.walk({ x: -2.3, z: 1.3 }, 1.7), s.wait(2.5)]));
      bek.arrive(); bek.face(me.x, me.z); me.face(bek.x, bek.z); me.shot = null; bek.pose = 'cheer';
      await this._(s.say('g.2'));
      bek.pose = 'idle';
      await this._(s.say('g.3'));
      s.talk.hide();
    } else await this._(s.wait(2.4));
    this.skipping(null);
    await this.walkOut(s, to, 'st.on');
    s.offer([]); s.free = false;
    if (to === 'house') confetti(this.host);
  }

  private async bank(): Promise<void> {
    await this.fade();
    const s = this.open('bank'), me = s.add('me', this.look, 0.6, 1.9, PI), lady = s.add('bank', LOOKS.bank, -1.5, -2.15, 0);
    this.barOn(true); this.skipping(() => s.rush());
    caption(this.host, 'st.cap.bank');
    s.whole();
    await this._(Promise.race([me.walk({ x: -1.5, z: -0.6 }, 1.6), s.wait(4)]));
    me.arrive(); me.face(lady.x, lady.z); lady.eye = { x: me.x, z: me.z };
    me.shot = [-0.72, 1.62, -1.72, -1.5, 1.47, -0.6, 1.08];
    await this._(s.say('f.1', 'f.2', 'f.3', 'f.4'));
    lady.pose = 'give'; holdIn(lady.p, 'R', held('paper')); sfx.paper();
    await this._(s.say('f.5'));
    sfx.till();
    await this._(s.say('f.6'));
    s.talk.hide();
    this.skipping(null);
  }

  /** The new car in front of the house, seen from all sides. */
  private async newCar(): Promise<void> {
    const g = this.g;
    this.mark('car:' + save().courier.car);
    if (!g) { toast(t('st.cap.car') + ' ' + carById(save().courier.car).name, 'good', 3400); sfx.fanfare(); confetti(this.host); await this.sleep(1600); return; }
    await this.fade();
    g.setCar(save().courier.car);
    g.closeStage('scene');
    g.parkAt(g.city.home);
    g.clock = 17 * 60 + 40;
    const c = new Corner(g), at = kerbSide(g.city.home), me = c.add('me', this.look, at(0.4, 1.75), at(0, -4));
    me.pose = 'cheer';
    let a = 0;
    const p = at(0, 0), base = Math.atan2(at(5, -4).x - p.x, at(5, -4).z - p.z), film = g.camScene;
    g.camScene = (dt) => { film?.(dt); a += dt; const q = base + Math.sin(a * 0.5) * 1.0, r = 6.6 - Math.min(1.6, a * 0.35); g.world.camera.position.set(p.x + Math.sin(q) * r, 1.15 + Math.sin(a * 0.4) * 0.35, p.z + Math.cos(q) * r); g.world.camera.lookAt(p.x, 0.8, p.z); g.world.zoom(1.05); };
    toast(t('st.cap.car') + ' ' + carById(save().courier.car).name, 'good', 4200);
    sfx.fanfare(); sfx.horn(); confetti(g.el);
    this.barOn(true); this.skipping(() => c.rush());
    await this._(c.wait(6.5));
    this.skipping(null);
    c.close();
    this.atHome();
  }

  /** Azamat phones with an idea, and Depo+ takes a partner. */
  private async firstShop(): Promise<void> {
    if (this.saw('shop:no' + this.st.home.month)) return;
    const s = this.atHome();
    await this._(s.wait(0.6));
    if (this.g && !this.saw('d2')) { const r = await this._(this.g.calls.line.call('d2')); if (r.ok) this.mark('d2'); }
    if (!(await this._(shopCard(this.host, SHARE, this.st.money >= SHARE)))) { this.mark('shop:no' + this.st.home.month); return; }
    this.st.money -= SHARE;
    this.mark('shop');
    this.st.depo.market.service = 0.95;
    sfx.fanfare(); confetti(this.host);
    toast(t('st.shop.done'), 'good', 4200);
    await this.sleep(1500);
    toast(t('st.shop.done.s'), 'info', 5200);
  }

  /** Sodiq has a good word, for once face to face. */
  private async praise(): Promise<void> {
    this.mark('praise');
    await this.fade();
    const s = this.open('office'), me = s.add('me', this.look, 0.9, 2.3, PI), so = s.add('sodiq', LOOKS.sodiq, -2.2, 0.6, 1.2, 'fold');
    s.add('azamat', LOOKS.azamat, -0.3, -2.2, 0, 'sit', SEAT); s.add('shukurillo', LOOKS.shukurillo, 2.42, -0.5, PI / 2, 'sit', SEAT);
    this.barOn(true); this.skipping(() => s.rush());
    caption(this.host, 'st.cap.praise');
    s.whole();
    await this._(Promise.race([Promise.all([me.walk({ x: 0.35, z: 0.95 }, 1.6), so.walk({ x: -0.95, z: 0.85 }, 1.5)]), s.wait(4)]));
    me.arrive(); so.arrive(); me.face(so.x, so.z); so.face(me.x, me.z); so.pose = 'cheer';
    await this._(s.say('s6.1'));
    so.pose = 'hips';
    await this._(s.say('s6.2', 's6.3'));
    s.talk.hide();
    this.skipping(null);
    await this.fade();
    this.shut();
  }

  /** The same street, the other way round. */
  private async ending(): Promise<void> {
    const g = await this.city(), home = g.city.home, at = kerbSide(home);
    g.dress = LOOKS.rich;
    await this.fade();
    if (g.stage) g.closeStage('scene');
    save().courier.sticker = false;
    g.setCar(save().courier.car);
    g.parkAt(home);
    g.clock = 18 * 60 + 10;
    const c = new Corner(g), me = c.add('me', LOOKS.rich, at(0.9, 2.0), at(-4, 2.4)), kid = c.add('talaba', LOOKS.talaba, at(-9, 2.8), at(0, 2.5));
    this.barOn(true); this.skipping(() => c.rush());
    me.pose = 'fold';
    const e = at(7.4, 1.1), p = at(0, 0.5);
    c.shots.from(e.x, 1.05, e.z, p.x, 0.9, p.z, 1);
    caption(g.el, 'st.cap.end');
    await this._(Promise.race([kid.walk(at(-1.1, 2.5), 1.9), c.wait(5)]));
    kid.arrive(); kid.pose = 'wave'; kid.face(me.x, me.z); me.face(kid.x, kid.z);
    await this._(c.say('z.1'));
    kid.pose = 'idle'; me.pose = 'idle';
    await this._(c.say('z.2', 'z.3', 'z.4'));
    c.talk.hide();
    const q = at(9, -3.4);
    c.shots.from(q.x, 2.2, q.z, p.x, 0.9, p.z, 0.95);
    await this._(c.wait(1.2));
    this.skipping(null); this.barOn(false);
    this.mark('end');
    confetti(g.el, 110); sfx.fanfare();
    await this._(endCard(g.el, { months: this.st.home.month - 1, parcels: save().courier.delivered, shops: this.st.home.shops }));
    c.close();
    g.dress = null;
    save().courier.sticker = true;
    g.setCar(save().courier.car);
    g.setMode('menu'); g.hud.show('menu');
    this.to('days');
  }

  // ---- leaving --------------------------------------------------------------------------------------

  /** The arrow at the top left. */
  leave(): void {
    if (this.dead || document.querySelector('.sheet-wrap')) return;
    const g = this.g, working = !!this.dayDone && !!g && (g.mode === 'drive' || g.mode === 'foot') && !this.onWay && g.st.delivered > 0;
    const o = [{ label: t('st.go'), cls: 'btn btn-primary' }, ...(working ? [{ label: t('st.leave.end'), cls: 'btn' }] : []), { label: t('ui.settings'), cls: 'btn' }, { label: t('ui.menu'), cls: 'btn btn-ghost' }];
    if (g) g.blocking++;
    void ask(t('st.leave.title'), pauseText(t('st.leave.text')), o, this.host).then((r) => {
      if (g) g.blocking--;
      if (working && r === 1) g!.endShift(); else if (r === o.length - 1) this.quit();
      else if (r === o.length - 2) { if (g) g.setup(); else openSetup({ part: 'story', open: (c, q) => { this.mk!.sheetOpen = true; return sheet(c, { ...q, host: this.host, onClose: () => { this.mk!.sheetOpen = false; q.onClose?.(); } }); } }); }
    });
  }
  private quit(): void { persist(); this.exit(); }

  dispose(): void {
    this.dead = true;
    this.end();
    this.giveUp?.();
    this.reel?.close();
    stopClips();
    this.g?.dispose(); this.mk?.dispose();
    this.box?.remove(); this.bar.remove();
    this.root.querySelectorAll('.st-page, .life-page, .st-confetti').forEach((e) => e.remove());
  }
}
