// Mending the car: a mechanic who comes to it and wants more, a tow truck to the workshop, the way there on one's own
// wheels, or a neighbour with sticky tape for whoever has run out of credit.
import { som, t, tr } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { persist, save } from '../shared/store';
import { toast } from '../shared/ui';
import { holdIn } from '../engine/people';
import { LOOKS } from '../life/cast';
import { held } from '../life/held';
import { DEBT, PRICES, REPAIR } from './config';
import type { Game } from './game';
import type { Action } from './hud';

const round1k = (n: number): number => Math.round(n / 1000) * 1000;

export class Repair {
  private busy = false;
  /** a hard knock not long ago: as soon as the car stands, somebody should ask */
  private wish = 0;
  private cool = 0;
  private still = 0;

  constructor(private g: Game) {}

  /** What the workshop takes for the car as it is. */
  get base(): number { return Math.max(20_000, round1k(this.g.damage * PRICES.repairPerPoint)) + (save().courier.flat ? REPAIR.tyres : 0); }
  get spot(): number { return round1k(this.base * REPAIR.spot) + REPAIR.call; }
  get tow(): number { return this.base + REPAIR.tow; }
  /** There is always somebody who lends, up to a point. */
  can(n: number): boolean { return save().courier.money - n >= -DEBT; }
  private get needed(): boolean { return this.g.damage >= 35 || save().courier.flat; }

  /** Everything is whole again, or at least so much of it. */
  mend(left = 0): void {
    const g = this.g, s = save().courier;
    g.damage = s.damage = Math.min(g.damage, left);
    s.flat = false;
    this.wish = 0;
    g.wear();
    g.refreshHud();
    persist();
  }

  /** That was a hard one. */
  knock(impact: number): void { if (impact > 8 && this.g.damage >= REPAIR.knock && this.cool <= 0) this.wish = 40; }

  update(dt: number): void {
    const g = this.g;
    this.cool -= dt;
    if (this.wish <= 0) return;
    this.wish -= dt;
    this.still = g.mode === 'drive' && g.car.kmh < 1 && g.blocking === 0 && !g.services.busy() && !g.street.busy && !g.jobs.busy() && !g.jobs.offer && !g.calls.on && !g.wreck.dead && !g.services.units.some((u) => u.kind === 'ambulance' && !u.leaving) ? this.still + dt : 0;
    if (this.still > 1.6) { this.wish = 0; this.cool = 150; void this.offer(); }
  }

  /** What shall we do with it? */
  async offer(): Promise<void> {
    const g = this.g, dead = g.wreck.dead;
    if (this.busy || g.blocking || (g.mode !== 'drive' && g.mode !== 'foot')) return;
    this.busy = true;
    this.wish = 0;
    const list: { label: string; cls: string; run: () => unknown }[] = [];
    if (this.can(this.spot)) { const n = this.spot; list.push({ label: t('c.rp.spot', som(n), REPAIR.min.spot), cls: 'btn btn-primary', run: () => this.mechanic(n, false) }); }
    if (this.can(this.tow)) { const n = this.tow; list.push({ label: t('c.rp.tow', som(n), REPAIR.min.tow), cls: list.length ? 'btn' : 'btn btn-primary', run: () => this.truck(n) }); }
    if (!list.length) list.push({ label: t('c.rp.tape', REPAIR.min.tape), cls: 'btn btn-primary', run: () => this.mechanic(0, true) });
    if (!dead) list.push({ label: t('c.rp.self', som(this.base)), cls: 'btn', run: () => this.guide() });
    list.push({ label: t(dead && g.mode === 'drive' ? 'c.rp.foot' : 'c.later'), cls: 'btn btn-ghost', run: () => { if (dead && g.mode === 'drive') g.foot.enter(); } });
    sfx.nav();
    const r = await g.choose(t(dead ? 'c.rp.dead' : 'c.rp.title'), t(dead ? 'c.rp.deadText' : save().courier.flat ? 'c.rp.flatText' : 'c.rp.text', Math.round(g.damage)), list);
    this.busy = false;
    if (g.mode === 'drive' || g.mode === 'foot') await list[r]?.run();
  }

  private guide(): void {
    const g = this.g, p = g.city.nearestPoi('usta', g.car.x, g.car.z);
    if (p) g.jobs.setDetour({ x: p.x, z: p.z, front: p.front, label: tr(p.name), r: p.r + 2, aside: true });
  }

  /** On the back of a truck, with a glass of tea on the way. */
  private async truck(price: number): Promise<void> {
    const g = this.g;
    g.wreck.away = true;
    g.setMode('scene');
    sfx.offer();
    g.curtain(3.8, t('c.rp.truck'), t('c.rp.truckText'));
    await g.wait(1.1);
    if (g.mode !== 'scene') return;
    g.pay(-price, 'repair', true);
    g.wreck.settle(REPAIR.min.tow, 0);
    await g.wait(1.6);
    toast(t('c.rp.towDone', som(price)), 'good', 4200);
  }

  /** Somebody comes with a bag of tools and an opinion. */
  private async mechanic(price: number, tape: boolean): Promise<void> {
    const g = this.g, c = g.car, L = c.spec.len / 2;
    g.foot.leave();
    await g.street.show('usta', async (s, on) => {
      g.hushCar();
      const me = on.out(), from = on.at(2.2, L + 6), a = on.add('usta', LOOKS.usta, from.x, from.z, c.heading + Math.PI), at = on.at(0.35, L + 0.55), front = on.at(0, L), eye = on.sight(on.at(2.9, L + 2.2), front);
      holdIn(a.p, 'R', held('bag'));
      on.shots.from(eye.x, 1.7, eye.z, c.x + c.fx * L * 0.7, 1.0, c.z + c.fz * L * 0.7, 1);
      await s.walk(a, on.at(1.3, L + 0.9), 1.9);
      a.face(me.x, me.z);
      await s.say('u.1');
      holdIn(a.p, 'R', null);
      await s.walk(a, at, 1.5);
      a.face(c.x, c.z); a.pose = 'stir';
      on.shots.from(eye.x, 1.55, eye.z, c.x + c.fx * L, 0.95, c.z + c.fz * L, 1.15);
      for (let i = 0; i < 4; i++) { sfx.ratchet(); await s.wait(0.62); }
      sfx.hammer(); await s.wait(0.5); sfx.hammer();
      a.pose = 'idle'; a.face(me.x, me.z);
      await s.say(tape ? 'u.3' : 'u.2');
      a.face(c.x, c.z); a.pose = 'stir';
      for (let i = 0; i < 3; i++) { if (tape) sfx.tape(); else sfx.ratchet(); await s.wait(0.6); }
      this.mend(tape ? REPAIR.taped : 0);
      sfx.hammer(); sfx.starter();
      await s.wait(0.6);
      a.pose = 'idle'; a.face(me.x, me.z);
      await s.say('u.4');
    });
    if (this.g.mode !== 'drive') return;
    if (price) g.pay(-price, 'repair', true);
    g.addTime(tape ? REPAIR.min.tape : REPAIR.min.spot);
    toast(t(price ? 'c.rp.spotDone' : 'c.rp.tapeDone', som(price)), 'good', 4400);
  }

  actions(out: Action[]): void {
    const g = this.g;
    if (!this.needed || this.busy || g.services.busy() || g.street.busy) return;
    if (g.mode === 'drive' ? g.car.kmh > 1.5 || g.jobs.busy() : !g.foot.free || g.foot.loaded || Math.hypot(g.foot.x - g.car.x, g.foot.z - g.car.z) > g.spec.len / 2 + 1.8) return;
    if (g.nearUsta()) return;
    out[g.wreck.dead ? 'unshift' : 'push']({ id: 'mend', label: t('c.rp.act'), cls: g.wreck.dead ? '' : 'btn-dark', run: () => void this.offer() });
  }

  clear(): void { this.busy = false; this.wish = this.cool = this.still = 0; }
}
