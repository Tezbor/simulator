// Somebody else's car. Any car of the town can be stopped and driven off in; the player's own stays where he left it.
// While he sits in a car that is not his the police keep finding him and no orders come, so his own car is what earns.
// Cars of real players have a lock: whoever tries the door is reported to the owner, who can lock it or tell him off.
// Nobody ever loses a car: one that was driven off stands in a street near by again.
import type { CarLook, CarMesh } from '../engine/cars';
import type { Brand } from '../engine/brand';
import { isCraft } from '../engine/craft';
import { sfx } from '../shared/audio';
import { btn, h, vibrate } from '../shared/dom';
import { t } from '../shared/i18n';
import { save } from '../shared/store';
import { toast } from '../shared/ui';
import { CARS, STREET_CARS, TAKE, carById, type CarSpec } from './config';
import type { Game } from './game';
import type { Action } from './hud';
import type { Mate } from './mates';
import { tuneOf } from './parts';
import type { AiCar, Obstacle } from './traffic';
import { FOOT, INSIDE } from '../../server/src/wire';
import './strings.taken';

/** What he drives when it is not his. */
export interface Ride { id: string; look: Pick<CarLook, 'color' | 'taxi' | 'tune' | 'brand' | 'number' | 'plate'> }
/** A car that he has left standing: his own (`ride` null), or one he has had enough of. */
interface Left { mesh: CarMesh; x: number; z: number; heading: number; len: number; wid: number; mass: number; v: number; spec: CarSpec; ride: Ride | null; damage: number; flat: boolean }
type Street = AiCar & { make?: { d: { model?: string; body: string }; look: CarLook } };

const KNOWN = [...CARS, ...STREET_CARS];
/** What the garage calls a car of the street; one that nobody knows is the commonest of its kind. */
function specOf(c: Street): CarSpec { const d = c.make?.d; return KNOWN.find((q) => q.id === d?.model || q.model === d?.model) ?? carById(d?.body === 'van' ? 'damas' : 'cobalt'); }
/** a tank and a tow truck stay with whoever drives them */
const NEVER = ['tank', 'evak'];
const near = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

export class Taken {
  /** the car that is not his, while it is the one he drives or has last driven */
  ride: Ride | null = null;
  /** his own car is locked until he gets in again */
  locked = false;
  private left: Left[] = [];
  private busy = false;
  private epoch = 0;
  private wantedT = 0;
  private told = false;
  private yard: AiCar[] = [];
  /** whose door he is trying, and until when an answer may come (performance.now) */
  private door: { m: Mate; till: number } | null = null;
  private card: { el: HTMLElement; who: number; till: number } | null = null;
  /** his car was driven off a while ago: it is brought to him for nothing */
  free = false;

  constructor(private g: Game) {}

  get on(): boolean { return !!this.ride; }
  /** Where his own car stands, when it is not the one he drives. */
  get own(): Left | null { return this.left.find((l) => !l.ride) ?? null; }

  // ---- getting in and out --------------------------------------------------------------------------------------

  /** The car he has had until now stays where it is. */
  private park(): void {
    const g = this.g, c = g.car, s = g.spec;
    this.left.push({ mesh: g.leaveCar(), x: c.x, z: c.z, heading: c.heading, len: s.len, wid: s.wid, mass: 1500, v: 0, spec: s, ride: this.ride, damage: g.damage, flat: save().courier.flat });
    const old = this.left.filter((l) => l.ride);
    if (old.length > TAKE.most) this.remove(old[0]);
  }
  private remove(l: Left): void { const i = this.left.indexOf(l); if (i >= 0) this.left.splice(i, 1); this.g.world.scene.remove(l.mesh.group); l.mesh.free?.(); }

  /** Behind the wheel of `id`, which stands there. */
  private into(id: string, ride: Ride | null, at: { x: number; z: number; heading: number }, damage: number, flat: boolean): void {
    const g = this.g;
    this.park();
    this.ride = ride;
    g.damage = damage; save().courier.flat = flat;
    g.setCar(id);
    g.car.place(at.x, at.z, at.heading); g.refreshCar();
    if (g.wreck.on) g.wreck.drop();
    g.foot.hold(false);
    g.foot.leave();
    g.refreshHud();
  }

  private free4(): boolean { const g = this.g; return !this.busy && g.mode === 'foot' && g.foot.free && !g.works.on && !g.party.on && !g.derby && !g.armoured && !g.lucky.friend && !g.wreck.away; }

  /** One that he has driven before: nobody sits in it. */
  private again(l: Left): void {
    const g = this.g;
    if (g.brawl.lost) { toast(t('c.fr.left'), 'bad', 3200); return; }
    sfx.door();
    const { x, z, heading, spec, ride, damage, flat } = l;
    this.remove(l);
    this.into(spec.id, ride, { x, z, heading }, damage, flat);
    if (!ride) this.locked = false; else this.heat();
  }

  /** Out with the driver, in with the courier. */
  private async take(c: Street, town: boolean): Promise<void> {
    const g = this.g, f = g.foot, mine = ++this.epoch;
    if (g.brawl.lost) { toast(t('c.fr.left'), 'bad', 3200); return; }
    this.busy = true;
    c.hold = Math.max(c.hold, 5); c.v = 0;
    f.hold(true); f.turnTo(c.x, c.z);
    sfx.door();
    const p = g.peds.stepOut(c), key = 'tkn.hey' + (1 + Math.floor(Math.random() * 4));
    if (p) {
      p.home = null;
      // he steps back to let the driver out
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1;
      if (near(f, p) < 1) f.put(p.x + (dx / d) * 0.95, p.z + (dz / d) * 0.95, Math.atan2(-dx, -dz));
    }
    g.mouth.text(key, p ?? { x: c.x, z: c.z }, 'b-angry');
    await g.wait(0.6);
    this.busy = false;
    if (mine !== this.epoch) return;
    f.hold(false);
    // something has come between: he was knocked down, or the car is not there any more
    if (g.mode !== 'foot' || !f.free || near(f, c) > c.len / 2 + 4) { if (p) g.peds.watch(p, 'angry', 3); return; }
    const spec = specOf(c), look = c.make?.look, at = { x: c.x, z: c.z, heading: c.heading }, dents = c.loose ? 25 : 0;
    if (town) g.traffic.gone(c); else g.yards.drop(c);
    this.into(spec.id, { id: spec.id, look: { color: look?.color ?? spec.color, taxi: look?.taxi, plate: Math.floor(Math.random() * 60) } }, at, dents, false);
    if (p) g.peds.chase(p, 7);
    vibrate([40, 40, 80]);
    toast(t('tkn.got', spec.name), 'bad', 5200);
    if (!this.told) { this.told = true; g.later(6, () => { if (this.on) toast(t('tkn.map'), 'info', 4600); }); }
    this.heat();
    g.later(1.6, () => { if (this.on) g.services.chase.stolen(); });
  }

  /** From now on a patrol may know the car again at any time. */
  private heat(): void { this.wantedT = TAKE.calm[0] + Math.random() * (TAKE.calm[1] - TAKE.calm[0]); }

  /** The car goes back to whom it belongs to, and he has his own again: at `here`, or wherever it stands. To be done behind a curtain. */
  giveUp(here = false): void {
    const g = this.g, own = this.own;
    this.epoch++; this.busy = false;
    this.ask4(null); this.door = null;
    if (this.ride && own) {
      const c = g.car, walks = g.foot.active || g.mode === 'fly', at = walks && !(here && near(g.foot, c) < 60) ? { x: own.x, z: own.z, heading: own.heading } : { x: c.x, z: c.z, heading: c.heading }, yaw = g.camYaw;
      this.ride = null;
      g.damage = own.damage; save().courier.flat = own.flat;
      g.setCar(own.spec.id);
      g.car.place(at.x, at.z, at.heading); g.refreshCar();
      if (walks) g.camYaw = yaw;
      g.refreshHud();
    }
    this.ride = null;
    for (const l of [...this.left]) this.remove(l);
  }
  /** The police have caught him with it. */
  seized(): void {
    const g = this.g;
    if (!this.ride) return;
    g.curtain(1.5);
    g.later(0.5, () => { if (!this.ride) return; this.giveUp(true); toast(t('tkn.home'), 'info', 5200); });
  }
  clear(): void { this.giveUp(); this.locked = false; this.free = false; this.told = false; }

  // ---- every picture ------------------------------------------------------------------------------------------

  update(dt: number): void {
    const g = this.g, now = performance.now();
    for (const l of [...this.left]) if (l.ride && near(l, g.services.me) > TAKE.far) this.remove(l);
    if (this.door && now > this.door.till) this.shut(false);
    if (this.card && now > this.card.till) { const id = this.card.who; this.ask4(null); this.robbed(id); }
    // behind his own wheel again: open, and nothing is owed to him
    if (!this.ride && g.mode === 'drive') this.locked = this.free = false;
    if (!this.ride || g.mode !== 'drive' || g.wreck.dead || g.services.chase.busy) return;
    // out of sight is not forgotten: every patrol has the number
    this.wantedT -= dt;
    if (this.wantedT <= 0) { this.heat(); g.services.chase.stolen('tkn.seen', true); }
  }
  /** He has shaken them off, for now. */
  escaped(): void { this.heat(); toast(t('tkn.away'), 'good', 4600); }

  bodies(out: AiCar[]): void { for (const l of this.left) out.push(l as unknown as AiCar); }
  obstacles(out: Obstacle[]): void { for (const l of this.left) out.push({ x: l.x, z: l.z, r: l.len * 0.42, still: true }); }
  blips(out: { x: number; z: number; col: string }[]): void { const o = this.own; if (o) out.push({ x: o.x, z: o.z, col: '#ffffff' }); }

  actions(out: Action[]): void {
    const g = this.g, f = g.foot;
    if (!this.free4()) return;
    const o = g.online;
    // his own car, and somebody about who might like it
    if (!this.ride && !this.locked && !g.wreck.dead && o?.line.up && o.mates.list.size && near(f, g.car) < 14) out.push({ id: 'lock', label: t('tkn.lock'), cls: 'btn-dark', run: () => this.lock() });
    if (out.some((a) => a.id === 'in')) return;
    const at = (c: { x: number; z: number; len: number }): boolean => near(f, c) < c.len / 2 + TAKE.reach;
    for (const l of this.left) if (at(l) && l.damage < 100) { out.push({ id: 'in', label: l.ride ? t('tkn.back', l.spec.name) : t('tkn.own'), cls: out.length ? 'btn-dark' : 'btn-go', run: () => this.again(l) }); return; }
    for (const c of g.traffic.cars) if (!c.bus && !c.flat && Math.abs(c.v) < TAKE.slow && at(c)) { this.offer(out, c, true); return; }
    g.yards.bodies(this.yard);
    for (const c of this.yard) if (at(c)) { this.offer(out, c, false); return; }
    if (o?.line.up) for (const m of o.mates.near) if (!this.door && (m.where === FOOT || m.where === INSIDE) && m.car.on && m.body.mesh && !NEVER.includes(m.spec.id) && !isCraft(m.spec.id) && at({ x: m.car.x, z: m.car.z, len: m.spec.len })) { out.push({ id: 'try' + m.id, label: t('tkn.try', m.name), cls: 'btn-dark', run: () => this.pull(m) }); return; }
  }
  private offer(out: Action[], c: Street, town: boolean): void { out.push({ id: 'take', label: t('tkn.take', specOf(c).name), cls: 'btn-dark', run: () => void this.take(c, town) }); }

  // ---- cars of real players: he at theirs ------------------------------------------------------------------------

  private pull(m: Mate): void {
    this.door = { m, till: performance.now() + TAKE.ask * 1000 + 2500 };
    sfx.knock();
    toast(t('tkn.trying'), 'info', 2600);
    this.g.online!.did('car.try.' + m.id);
  }
  /** No luck: it is locked, or nobody has answered for it. */
  private shut(told: boolean): void {
    const d = this.door, g = this.g;
    this.door = null;
    if (!d) return;
    this.alarm();
    toast(told ? t('tkn.told', d.m.name) : t('tkn.shut'), 'bad', 3800);
    if (near(g.foot, d.m.car) < 25) g.services.report('c.v.steal', 'theft');
  }
  private alarm(): void { for (let i = 0; i < 4; i++) this.g.later(i * 0.42, () => sfx.horn()); }
  private drive(m: Mate): void {
    const g = this.g, spec = m.spec, c = m.car;
    this.door = null;
    if (!this.free4() || near(g.foot, c) > spec.len / 2 + 4) return;
    const { color, tune } = tuneOf(m.kit, spec.color);
    sfx.door();
    this.into(spec.id, { id: spec.id, look: { color, tune, brand: (['fargo', 'tezbor', 'tezride'] as string[]).includes(m.logo) ? m.logo as Brand : undefined, number: m.plate } }, { x: c.x, z: c.z, heading: c.heading }, 0, false);
    toast(t('tkn.got', spec.name), 'bad', 5200);
    this.heat();
    g.later(1.2, () => { if (this.on) g.services.chase.stolen(); });
  }

  // ---- they at his ------------------------------------------------------------------------------------------------

  lock(): void { this.locked = true; sfx.blink(true); this.g.later(0.25, () => sfx.blink(false)); toast(t('tkn.locked'), 'good', 2200); this.ask4(null); }

  /** Something about a car from somebody near by: `car.<what>.<whom>`. */
  heard(m: Mate, k: string): void {
    const g = this.g, [, what, id] = k.split('.'), o = g.online!;
    if (Number(id) !== o.id) return;
    if (what === 'try') {
      const answers = (g.mode === 'foot' || g.mode === 'stage') && !g.works.on && !g.wreck.away && !g.derby, theirs = g.foot.active && !this.ride;
      if (this.locked || !answers || !theirs || this.card || near(m, g.car) > 12) { o.did('car.no.' + m.id); if (theirs) { this.alarm(); toast(t('tkn.saved', m.name), 'info', 3600); } return; }
      this.ask4(m);
    } else if (this.door?.m === m) {
      if (what === 'ok') this.drive(m); else this.shut(what === 'hey');
    }
  }
  /** The question to the owner: a few seconds, and then it is too late. */
  private ask4(m: Mate | null): void {
    this.card?.el.remove(); this.card = null;
    if (!m) return;
    const g = this.g, o = g.online!, no = (k: string): void => { o.did(`car.${k}.${m.id}`); this.ask4(null); };
    const el = h('div', { class: 'tkn-ask', role: 'alertdialog' }, h('b', null, t('tkn.ask', m.name)), h('i', { style: `animation-duration:${TAKE.ask}s` }),
      h('div', null, btn(t('tkn.ask.lock'), () => { no('no'); this.lock(); }, 'btn btn-go'),
        btn(t('tkn.ask.tell'), () => { no('hey'); g.mouth.text('tkn.tell', g.foot.at, 'b-me'); this.alarm(); }, 'btn')));
    g.el.appendChild(el);
    this.card = { el, who: m.id, till: performance.now() + TAKE.ask * 1000 };
    this.alarm();
    vibrate([120, 80, 120]);
  }
  /** Too late. It is found again at once, a few streets on. */
  private robbed(id: number): void {
    const g = this.g, m = g.online?.mates.list.get(id);
    if (!m || this.ride) return;
    if (near(m, g.car) > 12 || !g.online!.line.up) return;
    g.online!.did('car.ok.' + id);
    let best = null as { x: number; z: number; heading: number } | null, bd = 1e9;
    for (const s of g.city.segs) {
      if (!s.open || s.len < 40) continue;
      const q = g.city.pose(s, s.len / 2, { x: 0, z: 0, tx: 0, tz: 0 }), d = Math.abs(Math.hypot(q.x - g.car.x, q.z - g.car.z) - 200), k = s.road.half - 1.2, side = g.city.lanes(s, 1) ? 1 : -1;
      if (d < bd) { bd = d; best = { x: q.x - q.tz * k * side, z: q.z + q.tx * k * side, heading: Math.atan2(q.tx * side, q.tz * side) }; }
    }
    if (best) { const yaw = g.camYaw; g.car.place(best.x, best.z, best.heading); g.refreshCar(); g.camYaw = yaw; }
    this.free = true;
    sfx.lost();
    toast(t('tkn.lost', m.name), 'bad', 6200);
  }
}
