// The traffic police (102) and a driver who stops, or does not. He keeps the wheel all the time: the officer gets
// out and walks to the window, and until the two of them talk the courier can put it into reverse and go.
// Then there are stars, sirens and more patrols, until they have lost sight of him, or he stands still.
import { h } from '../shared/dom';
import { som, t } from '../shared/i18n';
import { sfx, stopSiren } from '../shared/audio';
import { toast } from '../shared/ui';
import { insideSolid, type Solid } from '../engine/solid';
import { CHASE, FINES, RELIABILITY } from './config';
import type { Game } from './game';
import { plateFame } from './plates';
import type { Services, Unit, Walker } from './services';
import { hush, police, type PoliceLine } from './voice';

interface Item { key: string; fine: number; n: number }

interface Wanted {
  items: Item[];
  strike: boolean;
  /** 1 a word with the driver … 5 the whole district */
  stars: number;
  phase: 'follow' | 'window' | 'talk' | 'hunt';
  /** seconds left to stop like a decent person, or for the officer to get to the window */
  t: number;
  still: number;
  /** seconds since anybody saw him, and seconds the hunt has lasted */
  unseen: number;
  hunted: number;
  /** where it began, and where he stood when the officer got out */
  sx: number;
  sz: number;
  ax: number;
  az: number;
  lead: Unit;
  said: 'stop1' | 'stop2' | 'stop3' | null;
  moreT: number;
  starT: number;
}

export class Chase {
  private w: Wanted | null = null;
  /** somebody rang 102: a patrol is on its way to a place */
  private call: { t: number; items: Item[]; x: number; z: number; wait: number } | null = null;
  /** he got away, but the number was written down */
  private letters: { t: number; fine: number }[] = [];
  private lookT = 0;
  private boxes: Solid[] = [];
  private held = 0;

  constructor(private g: Game, private s: Services) {}

  get on(): boolean { return !!this.w; }
  /** Sirens, stars, no time for anything else. */
  get hunted(): boolean { return this.w?.phase === 'hunt'; }
  get stars(): number { return this.w?.stars ?? 0; }

  private add(key: string, fine: number): void {
    const l = (this.w ?? this.call)!.items, known = l.find((i) => i.key === key);
    if (known) { if (known.n < 3) { known.n++; known.fine += fine; } } else l.push({ key, fine, n: 1 });
  }

  private begin(items: Item[], strike: boolean, lead: Unit, sec: number): void {
    const me = this.s.me;
    this.w = { items, strike, stars: 1, phase: 'follow', t: sec, still: 0, unseen: 0, hunted: 0, sx: me.x, sz: me.z, ax: me.x, az: me.z, lead, said: null, moreT: 0, starT: 0 };
  }

  /** A patrol saw it: pull over, papers, protocol. */
  pullOver(key: string, fine: number, strike: boolean, crash = false): void {
    const g = this.g, w = this.w;
    if (g.mode === 'over' || g.mode === 'menu') return;
    if (w) { this.add(key, fine); w.strike = w.strike || strike; if (w.phase === 'hunt') this.star(); return; }
    const c = g.car, tr = g.trail, i0 = Math.max(0, tr.length - 26), from = tr.length > 6 ? tr[i0] : { x: c.x - c.fx * 40, z: c.z - c.fz * 40 };
    const u = this.s.spawn('police', from.x, from.z, c.heading, null, 8.5);
    u.pi = i0 + 1;
    this.begin([{ key, fine, n: 1 }], strike, u, crash ? 30 : 24);
    toast(t('c.police.seen'), 'bad', 3000);
  }

  /** Somebody complains about him. `now`: the police saw it with their own eyes. */
  report(key: string, kind: keyof typeof FINES, now = false): void {
    const g = this.g, me = this.s.me;
    if (g.mode === 'over' || g.mode === 'menu') return;
    if (this.w) { this.add(key, FINES[kind]); if (this.w.phase === 'hunt') this.star(); return; }
    if (this.call) { this.add(key, FINES[kind]); this.call.t = Math.min(this.call.t, now ? 1 : 4); return; }
    this.call = { t: now ? 1 : CHASE.callSec[0] + Math.random() * (CHASE.callSec[1] - CHASE.callSec[0]), items: [{ key, fine: FINES[kind], n: 1 }], x: me.x, z: me.z, wait: 0 };
    if (!now) toast(t('c.po.called'), 'bad', 4200);
  }

  /** One star more, but not at every bump. */
  private star(n = 1, least = 0): void {
    const w = this.w!;
    if (w.starT > 0 && w.stars >= least) return;
    const was = w.stars;
    w.stars = Math.min(5, Math.max(least, w.stars + n));
    w.starT = 6;
    if (w.stars > was) { sfx.raise(); this.g.hud.setStars(w.stars, false); }
  }

  // ---- off ------------------------------------------------------------------------------------------------

  /** The courier has decided against it. */
  private flee(head = 0): void {
    const g = this.g, w = this.w!;
    const first = w.phase !== 'hunt';
    w.phase = 'hunt';
    w.unseen = 0; w.still = 0; w.moreT = 1.5;
    if (first) {
      this.add('c.v.flee', FINES.fleeing);
      w.stars = Math.min(5, Math.max(2, w.stars + 1));
      w.starT = 6;
      sfx.raise();
      police('stop3');
      toast(t('c.po.flee'), 'bad', 3600);
      g.reliability(-1);
    }
    for (const u of this.s.units) if (u.kind === 'police') { if (u.crew.length) this.s.board(u, 3.2 + head); u.path ??= null; }
  }

  /** The car hit a patrol car. */
  rammed(u: Unit, impact: number): void {
    if (impact < 2.4) return;
    u.stun = Math.max(u.stun, Math.min(2.6, impact * 0.22));
    if (!this.w) { if (impact > 5) this.report('c.v.ram', 'police', true); return; }
    if (this.w.starT > 0 && this.w.stars > 1) return;
    this.add('c.v.ram', FINES.police);
    if (this.w.phase === 'hunt') this.star(); else this.flee();
  }

  /** An officer got a fist, or a tomato. */
  cuffed(o: Walker, hard: number): void {
    const g = this.g;
    if (hard > 0.3) { o.down = 1.6 + hard; o.p.pose = 'fallen'; }
    if (!this.w) { this.report('c.v.cop', 'cop', true); return; }
    this.add('c.v.cop', FINES.cop);
    if (this.w.phase !== 'hunt') this.flee();
    this.star(1, 3);
    g.mouth.text('c.po.ouch', o, 'b-angry');
  }

  // ---- every frame --------------------------------------------------------------------------------------------

  /** Is there nothing but air between a point and him? */
  private sees(x: number, z: number): boolean {
    const me = this.s.me, dx = me.x - x, dz = me.z - z, d = Math.hypot(dx, dz);
    if (d > (me.foot ? CHASE.seesFoot : CHASE.seesCar)) return false;
    if (d < 13) return true;
    for (let k = 7; k < d - 2; k += 7) { const qx = x + (dx * k) / d, qz = z + (dz * k) / d; if (this.g.city.collidersNear(qx, qz, this.boxes).some((b) => insideSolid(b, qx, qz))) return false; }
    return true;
  }

  /** Where the officer stands to talk: at the driver's window, or an arm's length from a man on foot. */
  private beside(o: { x: number; z: number }): { x: number; z: number } {
    const g = this.g, c = g.car, f = g.foot;
    if (!f.active) return { x: c.x + c.fz * (c.spec.wid / 2 + 0.65), z: c.z - c.fx * (c.spec.wid / 2 + 0.65) };
    const d = Math.hypot(o.x - f.x, o.z - f.z) || 1;
    return { x: f.x + ((o.x - f.x) / d) * 0.95, z: f.z + ((o.z - f.z) / d) * 0.95 };
  }

  update(dt: number): void {
    const g = this.g;
    for (let i = this.letters.length - 1; i >= 0; i--) {
      const l = this.letters[i];
      l.t -= dt;
      if (l.t > 0 || this.w || g.blocking) continue;
      this.letters.splice(i, 1);
      sfx.nav();
      g.pay(-l.fine, 'fines', true);
      toast(t(plateFame() > 0 ? 'c.po.letterVip' : 'c.po.letter', som(l.fine)), 'bad', 6200);
    }
    const q = this.call;
    if (q && !this.w && (g.mode === 'drive' || g.mode === 'foot')) {
      q.t -= dt;
      if (q.t <= 0) {
        const me = this.s.me;
        this.call = null;
        if (Math.hypot(me.x - q.x, me.z - q.z) > CHASE.gone) toast(t('c.po.gone'), 'good', 4600);
        else { this.begin(q.items, false, this.s.dispatch('police', 2.6, 8.5), 26); toast(t('c.po.comes'), 'bad', 3400); }
      }
    }
    const w = this.w;
    if (!w) return;
    w.starT -= dt;
    if (g.mode === 'over') return;
    if (w.phase === 'follow') this.follow(dt, w); else if (w.phase === 'window') this.window(dt, w); else if (w.phase === 'hunt') this.hunt(dt, w);
    if (this.w) g.hud.setStars(this.w.stars, this.w.phase === 'hunt' && this.w.unseen > 0.6);
  }

  private follow(dt: number, w: Wanted): void {
    const g = this.g, me = this.s.me, u = w.lead, d = Math.hypot(me.x - u.x, me.z - u.z);
    const stands = me.foot ? me.v < 4.4 : g.mode === 'scene' || g.car.kmh < 3;
    // a driver who has stopped is obeying: the clock runs only while the car moves
    if (stands) w.still += dt; else { w.still = 0; w.t -= dt; }
    const order = w.t < 8 ? 'stop3' : w.t < 16 ? 'stop2' : 'stop1';
    if (d < 70 && order !== w.said && (w.still <= 0 || !w.said)) { w.said = order; police(order); }
    g.hud.setAlert(w.said ? t('c.police.pull', Math.max(0, Math.ceil(w.t)), t('c.vp.' + w.said)) : t('c.po.comes'), 'police');
    // the patrol is normally right behind; if it is held up, it still finds a stopped car
    if (w.still > 0.9 && (d < (me.foot ? 24 : 45) || (w.still > (u.path ? 14 : 2.5)))) {
      w.phase = 'window';
      w.t = 7; w.ax = me.x; w.az = me.z;
      return;
    }
    if (w.t <= 0 || Math.hypot(me.x - w.sx, me.z - w.sz) > 340) this.flee();
  }

  /** The officer is on his way to the window. The engine is still running… */
  private window(dt: number, w: Wanted): void {
    const g = this.g, me = this.s.me, u = w.lead, gone = Math.hypot(me.x - w.ax, me.z - w.az);
    if (g.mode === 'scene') { w.ax = me.x; w.az = me.z; }
    if (me.foot ? me.v > 4.4 && gone > 7 : g.car.kmh > 9 || gone > 5) { this.flee(); return; }
    g.hud.setAlert(t(me.foot ? 'c.po.waitFoot' : 'c.po.wait'), 'police');
    w.t -= dt;
    if (!u.crew.length) {
      if (!u.arrived && w.t > 0) return;
      if (!u.arrived) this.s.bring(u, 9);
      this.s.crew(u, 1, me.x, me.z);
      const o = u.crew[0];
      o.after = () => this.beside(o);
      w.t = 11;
      return;
    }
    const o = u.crew[0], q = this.beside(o);
    if (o.down <= 0 && (Math.hypot(o.x - q.x, o.z - q.z) < 0.5 || w.t <= 0) && g.blocking === 0) void this.talk(false);
  }

  private hunt(dt: number, w: Wanted): void {
    const g = this.g, me = this.s.me, units = this.s.units.filter((u) => u.kind === 'police' && !u.leaving);
    w.hunted += dt;
    this.lookT -= dt;
    if (this.lookT <= 0) {
      this.lookT = 0.22;
      const seen = units.some((u) => this.sees(u.x, u.z) || u.crew.some((o) => this.sees(o.x, o.z)));
      w.unseen = seen ? 0 : w.unseen + 0.22;
      for (const u of units) {
        u.search = w.unseen > 2;
        // hopelessly behind: somebody else has to go on
        if (Math.hypot(u.x - me.x, u.z - me.z) > 280) this.s.remove(u);
      }
    }
    const left = CHASE.lose[w.stars] - w.unseen;
    if (left <= 0) { this.away(w); return; }
    g.hud.setAlert(w.unseen > 0.6 ? t('c.po.hide', Math.ceil(left)) : t('c.po.hunt'), 'police');
    if (w.hunted > CHASE.angrier && w.stars < 3 && w.unseen === 0) { w.hunted = 0; w.starT = 0; this.star(); }
    w.moreT -= dt;
    if (w.moreT <= 0 && units.length < Math.min(g.quality === 'low' ? 2 : 3, w.stars)) { w.moreT = 9; this.s.dispatch('police', units.length % 2 ? 0.2 : 2.7, 8.5 + units.length * 2.5); }

    // stand still, and they are at the door
    const stands = me.foot || g.car.kmh < 5;
    w.still = stands ? w.still + dt : 0;
    for (const u of units) {
      const d = Math.hypot(u.x - me.x, u.z - me.z);
      if (!u.crew.length && !u.boarding && w.still > 0.8 && d < (me.foot ? 28 : 17) && u.v < 3) {
        this.s.crew(u, 1, me.x, me.z);
        const o = u.crew[0];
        o.after = () => (g.foot.active ? { x: g.foot.x, z: g.foot.z } : this.beside(o));
        o.speed = CHASE.copRun;
      } else if (u.crew.length && !u.boarding && !me.foot && (g.car.kmh > 9 || d > 26)) this.s.board(u, 2.6);
      else if (u.crew.length && me.foot && Math.hypot(u.crew[0].x - me.x, u.crew[0].z - me.z) > 44) this.s.board(u, 2.6);
    }
    let near = false;
    for (const u of units) for (const o of u.crew) {
      if (o.down > 0 || u.boarding) continue;
      const q = this.beside(o), d = me.foot ? Math.hypot(o.x - me.x, o.z - me.z) : Math.hypot(o.x - q.x, o.z - q.z);
      // on the roof of a car nobody can reach him
      if (d < (me.foot ? 1.25 : 0.8) && (!me.foot || g.foot.y < 0.55)) near = true;
    }
    this.held = near ? this.held + dt : 0;
    if (this.held > (me.foot ? 0.28 : 0.5) && g.blocking === 0 && (g.mode === 'drive' || g.mode === 'foot')) { this.held = 0; void this.talk(true); }
  }

  // ---- how it ends -------------------------------------------------------------------------------------------------

  private leave(): void {
    for (const u of [...this.s.units]) if (u.kind === 'police' && !u.leaving) this.s.sendOff(u);
    this.w = null;
    this.held = 0;
    this.g.hud.setAlert(null);
    this.g.hud.setStars(0, false);
    this.s.quiet();
  }

  /** Nobody has seen him for long enough. */
  private away(w: Wanted): void {
    const g = this.g, fame = plateFame(), fine = w.items.filter((i) => i.key !== 'c.v.flee').reduce((a, i) => a + i.fine, 0);
    this.leave();
    sfx.fanfare();
    toast(t('c.po.away'), 'good', 4600);
    // a number like 777 UZZ is not forgotten so easily
    if (fine && Math.random() < CHASE.letter + fame * 0.5) this.letters.push({ t: 45 + Math.random() * 60, fine });
  }

  private async talk(caught: boolean): Promise<void> {
    const w = this.w!, g = this.g, foot = g.foot.active, o = this.s.units.filter((u) => u.kind === 'police').flatMap((u) => u.crew).sort((a, b) => Math.hypot(a.x - this.s.me.x, a.z - this.s.me.z) - Math.hypot(b.x - this.s.me.x, b.z - this.s.me.z))[0];
    w.phase = 'talk';
    if (caught && w.stars >= 5) { g.hud.setStars(0, false); this.w = null; g.gameOver('arrest'); return; }
    if (foot) g.foot.hold(true); else { g.car.v = 0; g.setMode('scene'); }
    const total = w.items.reduce((a, b) => a + b.fine, 0), strike = w.strike || caught;
    const words: PoliceLine[] = caught ? ['papers'] : ['hello', 'papers'];
    if (w.items.some((it) => it.key === 'c.v.red')) words.push('red');
    police(...words);
    if (o) { o.after = null; o.p.pose = caught ? 'hips' : 'wave'; o.p.group.rotation.y = Math.atan2(this.s.me.x - o.x, this.s.me.z - o.z); }
    const list = h('div', { class: 'proto' },
      h('p', { class: 'proto-say' }, words.map((l) => t('c.vp.' + l)).join(' ')),
      h('p', { class: 'sheet-text' }, t(caught ? 'c.po.caught' : plateFame() > 0.4 ? 'c.po.introVip' : 'c.police.intro')),
      h('ul', { class: 'proto-list' }, w.items.map((it) => h('li', null, h('span', null, t(it.key), it.n > 1 ? ' ×' + it.n : ''), h('b', null, som(it.fine))))),
      h('div', { class: 'proto-total' }, h('span', null, t('c.police.total')), h('b', null, som(total))),
      strike ? h('p', { class: 'proto-strike' }, t('c.police.strike')) : null,
    );
    const r = await g.choose(t('c.police.title'), list, [
      { label: t('c.police.sorry'), cls: 'btn btn-primary' },
      { label: t('c.police.argue'), cls: 'btn' },
      ...(w.stars < 4 ? [{ label: t(foot ? 'c.po.run' : 'c.po.gas'), cls: 'btn btn-danger' }] : []),
    ]);
    if (this.w !== w || g.mode === 'over' || g.mode === 'menu') return;
    hush();
    if (foot) g.foot.hold(false); else if (g.mode === 'scene') g.setMode('drive');
    if (r === 2) {
      // the officer steps back: he did not expect that
      if (o) { o.p.pose = 'fright'; o.down = 1.1; o.dodge = true; }
      if (caught) { w.phase = 'hunt'; w.starT = 0; this.star(); w.still = -1.2; this.held = 0; for (const u of this.s.units) if (u.kind === 'police' && u.crew.length && !foot) this.s.board(u, 3.6); } else this.flee(1);
      return;
    }
    if (o) o.p.pose = 'idle';
    g.pay(-total, 'fines', true);
    toast(t('c.fine', som(total)), 'bad', 3200);
    g.reliability(RELIABILITY.violation);
    if (r === 1) { g.addTime(25); toast(t('c.police.argued'), 'info', 4200); } else if (o) { g.hud.bubble(o.x, 2.3, o.z, t('c.vp.bye'), 2600); police('bye'); }
    this.leave();
    if (strike) g.strike();
  }

  clear(): void {
    this.w = null; this.call = null; this.held = 0;
    this.letters.length = 0;
    this.g.hud.setStars(0, false);
    stopSiren();
  }
}
