// The long lorry as part of the town. At the depot beside the airport somebody takes a load, hitches the trailer and drives
// through the streets that everybody drives through; behind the frame over the last big street the highway begins
// (../truck/road.ts), and it ends in the streets of the other city, where the load goes to the depot of that town.
import { buildTrailer, roundsOf, BOXES, type Tail } from '../engine/lorry';
import { blobMesh, type CarMesh } from '../engine/cars';
import { pushOut, type Push, type Solid } from '../engine/solid';
import { sfx } from '../shared/audio';
import { reached } from '../shared/count';
import { btn, h, vibrate } from '../shared/dom';
import { som, t, tr } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { countUp, toast, type Sheet } from '../shared/ui';
import { LOADS, SHOVED, carry, loadsFrom, settle, type Load, type Trip } from '../truck/loads';
import '../truck/strings';
import '../styles/truck.css';
import { GATE, YARD } from './airfield';
import type { Game, Target } from './game';
import type { Action } from './hud';
import { planRoute } from './nav';
import { PLACE_NAME } from './place';
import type { AiCar, Obstacle } from './traffic';
import { LADDER_AT } from './work';

type Stage = 'hitch' | 'gate' | 'bay';
interface Parked { mesh: CarMesh | null; group: { position: { set(x: number, y: number, z: number): void }; rotation: { y: number } }; tail: Tail; ramp: number }
/** the last stretch through the other town is no longer than this */
const LAST = 1900, LORRY = 'fura';

export class Freight {
  stage: Stage | null = null;
  load: Load | null = null;
  /** what is left of the load, 0–100 */
  cargo = 100;
  private trip: Trip | null = null;
  private ramp = 0;
  private tg: Target | null = null;
  private yard: Parked[] = [];
  private busy = false;
  private epoch = 0;
  private hits: Solid[] = [];
  private way: Push = { nx: 0, nz: 0, pen: 0 };

  constructor(private g: Game) {}

  get on(): boolean { return this.stage !== null; }
  /** What the navigation shows beside the way. */
  get timer(): string { return this.stage === 'hitch' ? '' : t('fr.cargo', Math.round(this.cargo)); }
  private get at(): { x: number; z: number } { return this.g.city.airport; }
  private inside(p: { x: number; z: number }): boolean { const a = this.at, x = p.x - a.x, z = p.z - a.z; return x > YARD.x0 - 4 && x < YARD.x1 && z > YARD.z0 && z < YARD.z1 + 2; }

  // ---- to the depot ---------------------------------------------------------------------------------------------

  /** A shift begins: he may have come down the highway, or have asked for this work. */
  begin(): void {
    const trip = carry.trip, start = carry.start;
    this.end();
    carry.trip = null; carry.start = false;
    if (trip && trip.to === this.g.city.place.id) this.arrive(trip); else if (start) this.goThere();
  }
  /** From the list of jobs in the phone. */
  async call(): Promise<void> {
    const g = this.g;
    if (this.on) return;
    if (this.inside(g.foot.active ? g.foot : g.car)) { this.open(); return; }
    const i = await g.choose(t('fr.how'), t('fr.sub'), [{ label: t('fr.now') }, { label: t('fr.drive'), cls: 'btn' }]);
    if (i < 0 || this.on || g.mode === 'menu') return;
    if (i === 1) { const p = g.city.poisOf('freight')[0]; g.jobs.setDetour({ x: p.x, z: p.z, front: null, label: tr(p.name), r: p.r, pin: true }); return; }
    if (g.mode !== 'drive' || g.taken.on || g.services.busy() || g.jobs.busy()) { toast(t('fr.busy'), 'info', 3200); return; }
    g.curtain(1.2);
    g.later(0.5, () => { if (g.mode === 'drive' && !this.on) this.goThere(); });
  }
  private goThere(): void { this.own(); this.g.later(0.5, () => { if (this.g.mode !== 'menu' && !this.on) this.open(); }); }
  /** His own car in its place beside the dispatcher. */
  private own(): void { const g = this.g, a = this.at; this.put(a.x + YARD.car[0], a.z + YARD.car[1], Math.PI); g.jobs.setDetour(null); }
  private put(x: number, z: number, heading: number): void { const g = this.g; g.mesh.fill(x, z); g.traffic.hideNear(0, 0, 0); g.car.place(x, z, heading); g.car.v = 0; g.refreshCar(); g.online?.landed(); }

  /** The loads there are. */
  open(): void {
    const g = this.g, n = save().courier.jobs.truck, list = loadsFrom(g.city.place.id);
    sfx.tap();
    const s: Sheet = g.modal([h('p', { class: 'fr-sub' }, t('fr.sub')), ...list.map((l) => {
      const open = n >= l.need;
      return btn(h('span', { class: 'fu-load' }, h('i', null, open ? l.icon : '🔒'), h('span', null, h('b', null, tr(l.name)), h('small', null, open ? tr(l.about) : t('fu.need', l.need - n)),
        h('em', null, `→ ${tr(PLACE_NAME[l.to])} · ${t('fu.gang', l.gang.length)}${l.frail > 1.3 ? ' · ' + t('fu.frail') : ''}`)), h('strong', null, som(l.pay))), () => { if (open) { s.close(); this.take(l); } }, 'fu-row' + (open ? '' : ' shut'));
    })], { title: t('fr.name'), dismissable: true, cls: 'fr-sheet' });
  }

  private take(l: Load): void {
    const g = this.g, a = this.at, mine = ++this.epoch;
    if (this.busy || this.on) return;
    if (g.taken.on || g.services.busy() || g.jobs.busy() || g.jobs.inHand()) { toast(t('fr.busy'), 'info', 3200); return; }
    this.busy = true; sfx.ok(); g.curtain(1.1); g.works.m?.hush();
    g.later(0.5, () => {
      this.busy = false;
      if (mine !== this.epoch || (g.mode !== 'drive' && g.mode !== 'foot')) return;
      this.load = l; this.cargo = 100; this.trip = null; this.ramp = 1; this.stage = 'hitch';
      this.furnish(true);
      g.taken.lend(LORRY, { color: 0xc4161f }, { x: a.x + YARD.lorry[0], z: a.z + YARD.lorry[1], heading: Math.PI / 2 });
      this.aim({ x: a.x + YARD.ramps[1], z: a.z + YARD.stop, label: t('fr.hitch', tr(l.name)), r: 8 });
      toast(t('fr.hitch', tr(l.name)), 'info', 5200);
    });
  }

  private aim(tg: Target | null): void { this.tg = tg; this.g.jobs.setDetour(tg); }

  // ---- the trailers in the yard ------------------------------------------------------------------------------------

  private furnish(anew = false): void {
    const g = this.g, a = this.at, c = g.foot.active ? g.foot : g.car, near = Math.hypot(c.x - a.x - 120, c.z - a.z - 40) < 420;
    if ((anew || !near) && this.yard.length) { for (const p of this.yard) g.world.scene.remove(p.tail.mesh.group); this.yard.length = 0; }
    if (!near || this.yard.length) return;
    const own = this.stage === 'hitch' ? this.load!.box : '', rest = ['fargo', 'phones', 'osh', 'melon', 'glass'];
    YARD.ramps.forEach((x, i) => {
      if (i === 1 ? this.stage === 'gate' : i > 2 && g.quality === 'low') return;
      const k = BOXES[i === 1 && own ? own : rest[i]], cart = buildTrailer(k.color, k.white, blobMesh, k.open, true).group, X = a.x + x, Z = a.z + YARD.hitch;
      cart.position.set(X, 0, Z); cart.rotation.y = Math.PI;
      g.world.scene.add(cart);
      this.yard.push({ mesh: null, group: cart, ramp: i, tail: { x: X, z: Z + 4.8, heading: Math.PI, len: 11.4, wid: 2.5, mass: 40_000, v: 0, vx: 0, vz: 0, w: 0, loose: false, mesh: { dims: { hgt: 3.9 }, group: cart } } });
    });
  }

  // ---- every picture -------------------------------------------------------------------------------------------------

  private slow = 0;
  /** seconds on the gas without moving */
  private wedged = 0;
  update(dt: number): void {
    const g = this.g;
    if ((this.slow -= dt) <= 0) { this.slow = 0.5; this.furnish(); }
    if (!this.stage || this.busy) return;
    // the lorry is not his any more: he has taken his own car, the police have it, or he has walked away from it
    if (!g.taken.job) { this.end(); return; }
    if (this.tg && !g.jobs.detour && !g.blocking) g.jobs.setDetour(this.tg);
    if (g.mode !== 'drive' || !g.taken.ride?.job || g.blocking) return;
    const c = g.car, tg = this.tg!, d = Math.hypot(c.x - tg.x, c.z - tg.z), still = Math.abs(c.v) < 1.2;
    if (this.stage === 'hitch') { if (d < 8 && still) this.hitch(); }
    else if (this.stage === 'gate') {
      if (d < 14) { if (g.services.busy() || g.services.hunted) { if (g.cool('frcop', 8)) toast(t('fr.cop'), 'bad', 3600); } else this.leave(); }
    } else if (d < 11 && still) this.unload();
  }
  /** A knock: what is in the box feels it. */
  hit(impact: number): void {
    if (this.stage !== 'gate' && this.stage !== 'bay') return;
    this.cargo = Math.max(10, this.cargo - Math.min(9, 0.4 + impact * 0.45) * this.load!.frail);
  }
  /** The wheels of whatever he pulls, and what the box pushes aside. */
  tow(dt: number): void {
    const g = this.g, w = g.carMesh.tow;
    if (!w) return;
    // wedged between cars with a trailer behind him he would never get out: after a few seconds on the gas they clear off
    if (g.input.drive.throttle > 0.3 && Math.abs(g.car.v) < 0.6) { if ((this.wedged += dt) > 3.5) { this.wedged = 0; const c = g.car, n = g.traffic.cars.length; for (const k of [6, 13]) g.traffic.clearAround(c.x + c.fx * k, c.z + c.fz * k, 8.5, c.x, c.z); if (n && g.cool('frway', 25)) toast(t('fr.way'), 'info', 2600); } } else if (Math.abs(g.car.v) > 2) this.wedged = 0;
    w.follow(dt, (p, r) => {
      for (const s of g.city.collidersNear(p.x, p.z, this.hits)) if (pushOut(s, p.x, p.z, r, this.way)) { p.x += this.way.nx * this.way.pen; p.z += this.way.nz * this.way.pen; }
    });
    if (Math.abs(g.car.v) > 0.4) { const x = w.tail.x, z = w.tail.z; g.traffic.brushed(w.tail as unknown as AiCar); w.tail.x = x; w.tail.z = z; }
  }

  private hitch(): void {
    const g = this.g, a = this.at, l = this.load!, mine = ++this.epoch;
    this.busy = true; g.car.v = 0;
    g.curtain(1.4, t('fr.hitching'));
    sfx.knock();
    g.later(0.6, () => {
      this.busy = false;
      if (mine !== this.epoch || g.mode !== 'drive' || !g.taken.ride?.job) return;
      this.stage = 'gate';
      this.furnish(true);
      g.taken.change(`${LORRY}_${l.box}`);
      this.put(a.x + YARD.ramps[1], a.z + YARD.hitch - 1.7, Math.PI);
      vibrate([30, 60, 90]);
      const o = g.city.gate;
      this.aim({ x: o.x, z: o.z, label: t('fr.out', tr(PLACE_NAME[l.to])), r: 14, long: true });
      toast(t('fr.hitched'), 'good', 5600);
    });
  }

  /** Out of the town. */
  private leave(): void {
    const g = this.g, l = this.load!;
    this.busy = true;
    sfx.ok(); g.curtain(1);
    g.later(0.35, () => { if (this.stage === 'gate' && g.mode === 'drive') g.haul?.(l, this.cargo); else this.busy = false; });
  }

  /** Down from the highway, with the same trailer. */
  private arrive(trip: Trip): void {
    const g = this.g, [x, z, heading] = GATE[g.city.place.id].in, a = this.at, end = { x: a.x + YARD.bay, z: a.z + YARD.stop - 4 };
    this.trip = trip; this.load = trip.load; this.cargo = trip.cargo; this.stage = 'bay';
    this.own();
    g.taken.lend(`${LORRY}_${trip.load.box}`, { color: 0xc4161f }, this.lastMile({ x, z, heading }, end));
    g.mesh.fill(g.car.x, g.car.z); g.traffic.hideNear(0, 0, 0);
    this.aim({ ...end, label: t('fr.bay'), r: 11, long: true });
    g.banner('', t('fr.in', tr(PLACE_NAME[g.city.place.id])));
  }
  /** Where he comes into the picture: at the edge of the town, or further in where that would be a long way. */
  private lastMile(from: { x: number; z: number; heading: number }, to: { x: number; z: number }): { x: number; z: number; heading: number } {
    const c = this.g.city, r = planRoute(c, from.x, from.z, from.heading, { ...to, long: true });
    let left = 0, best = from;
    for (let i = r.pts.length - 1; i > 0; i--) {
      const p = r.pts[i - 1], q = r.pts[i], n = Math.hypot(q.x - p.x, q.z - p.z);
      left += n;
      if (left < LAST * 0.75 || n < 1) continue;
      const loc = c.locate(p.x, p.z), s = loc.seg;
      if (!s || s.len < 70 || (loc.s ?? 0) < 30 || s.len - (loc.s ?? 0) < 30) { if (left > LAST * 1.4) break; continue; }
      const u = { x: 0, z: 0, tx: 0, tz: 0 }; c.pose(s, loc.s!, u);
      const dir = (q.x - p.x) * u.tx + (q.z - p.z) * u.tz > 0 ? 1 : -1, k = c.lanes(s, -dir) ? s.road.half * 0.5 : 0;
      best = { x: u.x - u.tz * k * dir, z: u.z + u.tx * k * dir, heading: Math.atan2(u.tx * dir, u.tz * dir) };
      if (left > LAST) break;
    }
    return r.total < LAST * 1.35 ? this.lane(from) : best;
  }
  private lane(p: { x: number; z: number; heading: number }): { x: number; z: number; heading: number } {
    const c = this.g.city, n = c.nearestSeg(p.x, p.z, false), u = { x: 0, z: 0, tx: 0, tz: 0 };
    c.pose(n.seg, n.s, u);
    const dir = Math.sin(p.heading) * u.tx + Math.cos(p.heading) * u.tz > 0 ? 1 : -1, k = c.lanes(n.seg, -dir) ? n.seg.road.half * 0.5 : 0;
    return { x: u.x - u.tz * k * dir, z: u.z + u.tx * k * dir, heading: Math.atan2(u.tx * dir, u.tz * dir) };
  }

  private unload(): void {
    const g = this.g, trip: Trip = { ...this.trip!, cargo: Math.round(this.cargo) }, mine = ++this.epoch;
    this.busy = true; g.car.v = 0;
    g.curtain(1.6, t('fr.unload'));
    g.later(0.7, () => {
      this.busy = false;
      if (mine !== this.epoch || g.mode === 'menu') return;
      this.end();
      g.taken.giveUp(true);
      this.paid(trip);
    });
  }
  private paid(r: Trip): void {
    const g = this.g, s = save().courier, was = s.jobs.truck, m = settle(r), extra = r.load.id === 'fargo' ? 15 : 0;
    s.jobs.truck++; s.delivered += extra; s.life.earned += m.sum;
    g.pay(m.sum, 'jobs', true);
    if (extra) reached('courier', s.delivered >= 100 ? 8 : 5);
    reached('work', LADDER_AT(s.jobs));
    persist();
    if (r.first) sfx.fanfare(); else sfx.cash();
    const open = LOADS.find((l) => l.need === was + 1), row = (a: string, b: string, cls = ''): HTMLElement => h('li', { class: cls }, h('span', null, a), h('b', null, b)), sum = h('strong', { class: 'fu-sum' }, '0');
    const sheet: Sheet = g.modal([h('div', { class: 'fr-done' }, h('p', null, r.load.id === 'secret' ? t('fu.secret') : t(r.first ? 'fu.win' : 'fu.lose')), sum,
      h('ul', null, row(t('fu.pay', r.cargo), som(m.pay)), m.bonus ? row(t('fu.bonus'), '+' + som(m.bonus), 'good') : null, r.shoved ? row(t('fu.shoved'), '+' + som(r.shoved * SHOVED), 'good') : null, r.extra ? row('🐑', '+' + som(r.extra), 'good') : null, r.spent ? row(t('fu.spent'), '−' + som(r.spent), 'bad') : null),
      extra ? h('p', { class: 'fu-new' }, '📦 ' + t('fu.parcels', extra)) : null, open && g.city.place.id !== 'toshkent' ? h('p', { class: 'fu-new' }, `${open.icon} ` + t('fu.open', tr(open.name))) : null,
      btn(t('fu.next'), () => { sheet.close(); this.open(); }, 'btn btn-primary'), btn(t('fr.car'), () => sheet.close(), 'btn btn-ghost'))], { title: t('fu.done'), dismissable: true });
    countUp(sum, 0, m.sum, som, 900);
  }

  actions(out: Action[]): void {
    const g = this.g;
    if (this.busy) return;
    if (this.stage) {
      if (g.mode === 'foot' && g.taken.ride?.job && Math.hypot(g.foot.x - g.car.x, g.foot.z - g.car.z) < 14) out.push({ id: 'frquit', label: t('fr.quit'), cls: 'btn-dark', run: () => this.quit() });
      return;
    }
    const foot = g.mode === 'foot';
    if ((!foot && (g.mode !== 'drive' || g.car.kmh > 4)) || g.taken.on || g.taken.lost || !this.inside(foot ? g.foot : g.car) || g.jobs.busy() || g.jobs.inHand()) return;
    out.push({ id: 'freight', label: t('fr.take'), cls: 'btn-go', run: () => this.open() });
  }
  private quit(): void {
    const g = this.g;
    g.curtain(1);
    g.later(0.4, () => { if (!this.stage) return; this.end(); g.taken.giveUp(true); toast(t('fr.left'), 'info', 4600); });
  }

  /** Every trailer that somebody could run into: his own (`mine`), those of the traffic and of the others, those in the yard. */
  tails(out: AiCar[], mine: boolean): void {
    const g = this.g, add = (m: CarMesh | null | undefined): void => { if (m?.tow && m.group.visible) out.push(m.tow.tail as unknown as AiCar); };
    if (mine) add(g.carMesh);
    for (const c of g.traffic.cars) if (!c.flat) add(c.mesh);
    if (g.online) for (const m of g.online.mates.near) { if (m.far > 90) break; if (m.car.on) add(m.mesh); }
    g.taken.tails(out);
    for (const p of this.yard) out.push(p.tail as unknown as AiCar);
  }
  obstacles(out: Obstacle[]): void {
    const g = this.g, still = Math.abs(g.car.v) < 0.4, own = g.carMesh.tow;
    if (own) roundsOf(own.tail, (x, z, r) => out.push({ x, z, r, still }));
    if (g.online) for (const m of g.online.mates.near) { if (m.far > 170) break; if (m.car.on && m.mesh?.tow) roundsOf(m.mesh.tow.tail, (x, z, r) => out.push({ x, z, r })); }
  }

  end(): void {
    this.epoch++; this.busy = false;
    const had = this.stage;
    this.stage = null; this.load = null; this.trip = null;
    if (this.tg) { this.tg = null; this.g.jobs.setDetour(null); }
    if (had) this.furnish(true);
  }
  dispose(): void { this.stage = null; for (const p of this.yard) this.g.world.scene.remove(p.tail.mesh.group); this.yard.length = 0; }
}

