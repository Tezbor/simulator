// Somebody else's car. Any car of the town can be stopped and driven off in; the player's own stays where he left it.
// While he sits in a car that is not his the police keep finding him and no orders come, so his own car is what earns.
// Cars of real players have a lock: whoever tries the door is reported to the owner, who can lock it or tell him off.
// He can also be pulled out from behind the wheel. Whoever has lost his car rings 102 and may go after it himself, in a
// patrol car. Nobody ever loses a car for good: sooner or later the police bring it back.
import type { CarLook, CarMesh } from '../engine/cars';
import type { Brand } from '../engine/brand';
import { isCraft } from '../engine/craft';
import { driveOf } from '../engine/dynamics';
import { roundsOf } from '../engine/lorry';
import { setSirenVolume, sfx, startSiren, stopSiren } from '../shared/audio';
import { btn, h, vibrate } from '../shared/dom';
import { t } from '../shared/i18n';
import { save } from '../shared/store';
import { toast } from '../shared/ui';
import { CARS, lorryId, LIVERY, PATROL, SERVICE_CARS, STREET_CARS, TAKE, carById, type CarSpec } from './config';
import type { Game, Target } from './game';
import type { Action } from './hud';
import type { Mate } from './mates';
import { tuneOf } from './parts';
import type { Unit } from './services';
import type { AiCar, Obstacle } from './traffic';
import { FOOT, INSIDE, WHEEL } from '../../server/src/wire';
import './strings.taken';

/** What he drives when it is not his. */
export interface Ride { id: string; look: Pick<CarLook, 'color' | 'taxi' | 'tune' | 'brand' | 'number' | 'plate' | 'lightbar' | 'stripe'>; /** a patrol car, lent to somebody who is after his own */ cop?: boolean; /** the lorry he works with (freight.ts): nobody is after it, and nobody can take it */ job?: boolean; /** a tank: until when it has fuel (performance.now) */ dry?: number; /** the player it was taken from */ from?: number }
/** His own car while somebody else has it. `near`: seconds he has been close behind it; `got`: when he had caught him. */
interface Lost { id: number; name: string; till: number; near: number; got: number; tg: Target | null; siren: boolean }
/** A car that he has left standing: his own (`ride` null), or one he has had enough of. */
interface Left { mesh: CarMesh; x: number; z: number; heading: number; len: number; wid: number; mass: number; v: number; spec: CarSpec; ride: Ride | null; damage: number; flat: boolean }
type Street = AiCar & { make?: { d: { model?: string; body: string }; look: CarLook } };

const KNOWN = [...CARS, ...STREET_CARS];
/** What the garage calls a car of the street; one that nobody knows is the commonest of its kind. */
function specOf(c: Street): CarSpec { const d = c.make?.d; if (c.long) return carById(lorryId(d?.model)); if (c.bus) return SERVICE_CARS[0]; return KNOWN.find((q) => q.id === d?.model || q.model === d?.model) ?? carById(d?.body === 'van' ? 'damas' : 'cobalt'); }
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
  private card: { el: HTMLElement; who: number; till: number; late: () => void; wheel: boolean } | null = null;
  /** his car was driven off a while ago: it is brought to him for nothing */
  free = false;
  lost: Lost | null = null;
  /** until when nobody can pull him out again (performance.now) */
  private spared = 0;
  private cardFrom = { x: 0, z: 0 };

  constructor(private g: Game) {}

  get on(): boolean { return !!this.ride; }
  /** it is somebody else's, and they want it back */
  get hot(): boolean { return !!this.ride && !this.ride.cop && !this.ride.job; }
  /** the lorry of his work: he sits in it, or it stands where he has left it */
  get job(): boolean { return !!this.ride?.job || this.left.some((l) => l.ride?.job); }
  /** Something to work with. His own car waits. */
  lend(id: string, look: Ride['look'], at: { x: number; z: number; heading: number }): void { this.into(id, { id, look, job: true }, at, 0, false); }
  /** The same lorry, with or without what it pulls. */
  change(id: string): void { if (this.ride) { this.ride.id = id; this.g.setCar(id); } }
  tails(out: AiCar[]): void { for (const l of this.left) if (l.mesh.tow) out.push(l.mesh.tow.tail as unknown as AiCar); }
  /** Where his own car stands, when it is not the one he drives. */
  get own(): Left | null { return this.left.find((l) => !l.ride) ?? null; }

  // ---- getting in and out --------------------------------------------------------------------------------------

  /** The car he has had until now stays where it is. */
  private park(): void {
    const g = this.g, c = g.car, s = g.spec;
    this.hand();
    this.left.push({ mesh: g.leaveCar(), x: c.x, z: c.z, heading: c.heading, len: s.len, wid: s.wid, mass: driveOf(s.model).mass, v: 0, spec: s, ride: this.ride, damage: g.damage, flat: save().courier.flat });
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

  /** Whoever it belongs to gets it back. */
  private hand(): void { const r = this.ride; if (r?.from !== undefined) { this.g.online?.tell2('back', r.from); r.from = undefined; } }

  private free4(): boolean { const g = this.g; return !this.busy && g.mode === 'foot' && g.foot.free && !g.works.m?.borrowed && !g.party.on && !g.derby && !g.lucky.friend && !g.wreck.away; }

  /** One that he has driven before: nobody sits in it. */
  private again(l: Left): void {
    const g = this.g;
    if (g.brawl.lost) { toast(t('c.fr.left'), 'bad', 3200); return; }
    sfx.door();
    const { x, z, heading, spec, ride, damage, flat } = l;
    this.remove(l);
    this.into(spec.id, ride, { x, z, heading }, damage, flat);
    if (!ride) this.locked = false; else if (!ride.cop && !ride.job) this.heat();
  }

  /** Out with the driver, in with the courier. */
  private async take(c: Street, town: boolean): Promise<void> {
    const g = this.g, f = g.foot, mine = ++this.epoch;
    if (g.brawl.lost) { toast(t('c.fr.left'), 'bad', 3200); return; }
    this.busy = true;
    c.hold = Math.max(c.hold, 5); c.v = 0;
    f.hold(true); f.turnTo(c.x, c.z);
    sfx.door();
    // he may be out already, and angry
    const p = g.peds.list.find((q) => (q.home as unknown) === c && q.state !== 'down') ?? g.peds.stepOut(c), key = 'tkn.hey' + (1 + Math.floor(Math.random() * 4));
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
    if (g.works.on) { toast(t('tkn.job', spec.name), 'good', 4200); return; }
    toast(t('tkn.got', spec.name), 'bad', 5200);
    if (!this.told) { this.told = true; g.later(6, () => { if (this.on) toast(t('tkn.map'), 'info', 4600); }); }
    this.heat();
    g.later(1.6, () => { if (this.on) g.services.chase.stolen(); });
  }

  /** A car with lights on the roof: nobody sits in it, but somebody runs after him. */
  private grab(u: Unit): void {
    const g = this.g, cop = u.kind === 'police', id = cop ? PATROL.id : 'medic';
    if (g.brawl.lost) { toast(t('c.fr.left'), 'bad', 3200); return; }
    if (!g.services.units.includes(u)) return;
    const at = { x: u.x, z: u.z, heading: u.heading }, o = u.crew[0];
    g.mouth.text(cop ? 'tkn.heyCop' : 'tkn.heyMed', o ? { x: o.x, z: o.z } : at, 'b-angry');
    sfx.door();
    g.services.snatch(u);
    this.into(id, { id, look: { color: carById(id).color, ...LIVERY[id] } }, at, 0, false);
    vibrate([40, 40, 80]);
    toast(t(cop ? 'tkn.gotCop' : 'tkn.gotMed'), 'bad', 5200);
    this.heat();
    g.later(1.2, () => { if (this.on) g.services.chase.stolen('', false, cop ? 4 : 3); });
  }

  /** From now on a patrol may know the car again at any time. */
  private heat(): void { this.wantedT = TAKE.calm[0] + Math.random() * (TAKE.calm[1] - TAKE.calm[0]); }

  /** The car goes back to whom it belongs to, and he has his own again: at `here`, or wherever it stands. To be done behind a curtain. */
  giveUp(here = false): void {
    const g = this.g, own = this.own;
    this.epoch++; this.busy = false;
    this.ask4(null); this.door = null;
    this.hand();
    if (this.lost) {
      // it has been out of the town until now: it stands at the kerb near him again
      this.hush();
      const at = this.kerb();
      if (own) Object.assign(own, at); else { const yaw = g.camYaw; g.car.place(at.x, at.z, at.heading); g.car.v = 0; g.refreshCar(); g.carMesh.group.visible = true; if (g.foot.active) g.camYaw = yaw; }
    }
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
    if (!this.ride || this.ride.job) return;
    g.curtain(1.5);
    g.later(0.5, () => { if (!this.ride) return; this.giveUp(true); toast(t('tkn.home'), 'info', 5200); });
  }
  clear(): void { this.giveUp(); this.spared = 0; this.locked = false; this.free = false; this.told = false; }

  // ---- every picture ------------------------------------------------------------------------------------------

  update(dt: number): void {
    const g = this.g, now = performance.now();
    for (const l of [...this.left]) if (l.ride && near(l, g.services.me) > TAKE.far) this.remove(l);
    if (this.door && now > this.door.till) this.shut(false);
    const card = this.card;
    if (card && card.wheel && (g.mode === 'fly' ? !g.sky?.landed : Math.abs(g.car.v) > 4.5 || near(g.car, this.cardFrom) > 6)) { g.online?.tell2('no', card.who); this.ask4(null); toast(t('tkn.fled'), 'good', 2600); }
    else if (card && now > card.till) { this.ask4(null); card.late(); }
    this.after(dt, now);
    this.empty(now);
    // behind his own wheel again: open, and nothing is owed to him
    if (!this.ride && g.mode === 'drive') this.locked = this.free = false;
    if (!this.hot || g.mode !== 'drive' || g.works.on || g.wreck.dead || g.services.chase.busy) return;
    // out of sight is not forgotten: every patrol has the number
    this.wantedT -= dt;
    if (this.wantedT <= 0) { this.heat(); g.services.chase.stolen('tkn.seen', true); }
  }
  /** A stolen tank drinks. When it is dry the police only have to pick him up. */
  private empty(now: number): void {
    const g = this.g, r = this.ride;
    if (!r?.dry || now < r.dry || g.blocking || g.works.on || g.wreck.away || (g.mode !== 'drive' && g.mode !== 'foot')) return;
    r.dry = undefined;
    toast(t('tkn.isDry'), 'bad', 5200);
    if (g.mode === 'drive' && g.services.hunted && g.services.chase.nab()) return;
    this.seized();
  }
  /** He has shaken them off, for now. */
  escaped(): void { this.heat(); toast(t('tkn.away'), 'good', 4600); }

  bodies(out: AiCar[]): void { for (const l of this.left) out.push(l as unknown as AiCar); }
  obstacles(out: Obstacle[]): void { for (const l of this.left) if (l.mesh.tow) roundsOf(l.mesh.tow.tail, (x, z, r) => out.push({ x, z, r, still: true })); for (const l of this.left) out.push({ x: l.x, z: l.z, r: l.len * 0.42, still: true }); }
  blips(out: { x: number; z: number; col: string }[]): void { const o = this.own, l = this.lost, m = l && this.g.online?.mates.list.get(l.id); if (m) out.push({ x: m.x, z: m.z, col: performance.now() % 600 < 300 ? '#ff3b30' : '#ffffff' }); else if (o) out.push({ x: o.x, z: o.z, col: '#ffffff' }); }

  actions(out: Action[]): void {
    const g = this.g, f = g.foot;
    if (!this.free4()) return;
    const o = g.online;
    if (this.lost && !this.ride && !g.works.on) { out.unshift({ id: 'cop', label: t('tkn.cop'), cls: 'btn-go', run: () => this.join() }); }
    // his own car, and somebody about who might like it
    if (!this.ride && !this.lost && !this.locked && !g.wreck.dead && o?.line.up && o.mates.list.size && near(f, g.car) < 14) out.push({ id: 'lock', label: t('tkn.lock'), cls: 'btn-dark', run: () => this.lock() });
    const at = (c: { x: number; z: number; len: number }): boolean => near(f, c) < c.len / 2 + TAKE.reach, own = out.some((a) => a.id === 'in');
    if (!own) for (const l of this.left) if (at(l) && l.damage < 100) { this.first(out, { id: 'in', label: l.ride ? t('tkn.back', l.spec.name) : t('tkn.own'), run: () => this.again(l) }); return; }
    // of all the cars within reach the one he stands nearest to
    let best: Street | null = null, town = true, bd = 1e9, unit: Unit | null = null;
    // the police walk after him, and their car stands there open
    if (!g.works.on && !this.lost) for (const u of g.services.units) if ((u.kind === 'police' || u.kind === 'ambulance') && !u.run.out && !u.run.post && Math.abs(u.v) < 1.5 && at(u.body) && near(f, u) < bd) { unit = u; bd = near(f, u); }
    for (const c of g.traffic.cars) if (!c.flat && Math.abs(c.v) < TAKE.slow && at(c) && near(f, c) < bd) { best = c; unit = null; bd = near(f, c); }
    g.yards.bodies(this.yard);
    for (const c of this.yard) if (at(c) && near(f, c) < bd) { best = c; unit = null; bd = near(f, c); town = false; }
    if (unit) { const u = unit; this.first(out, { id: 'take', label: t(u.kind === 'police' ? 'tkn.takeCop' : 'tkn.takeMed'), run: () => this.grab(u) }); return; }
    if (best && !(own && near(f, g.car) < bd)) { const c = best, w = town; this.first(out, { id: 'take', label: t('tkn.take', specOf(c).name), run: () => void this.take(c, w) }); return; }
    if (!o?.line.up || this.door || g.works.on || this.lost) return;
    for (const m of o.mates.near) {
      if (m.far > 12) break;
      if (!m.car.on || !m.body.mesh || !at({ x: m.car.x, z: m.car.z, len: m.spec.len })) continue;
      const sits = m.where === WHEEL;
      // one that flies has to stand on the ground
      if (isCraft(m.spec.id) && (!sits || (m.last?.pose ?? 0) > 0)) continue;
      if (sits ? Math.abs(m.speed) > 2 : m.where !== FOOT && m.where !== INSIDE) continue;
      this.first(out, { id: 'try' + m.id, label: t(sits ? 'tkn.pull' : 'tkn.try', m.name), run: () => this.pull(m, sits) });
      return;
    }
  }
  /** Before the greetings, but after whatever his work wants of him. */
  private first(out: Action[], a: Action): void {
    const i = out.findIndex((q) => q.id === 'hi' || q.id === 'lock' || q.cls === 'btn-dark'), at = i < 0 ? out.length : i;
    a.cls = at ? 'btn-dark' : 'btn-go';
    out.splice(at, 0, a);
  }

  // ---- cars of real players: he at theirs ------------------------------------------------------------------------

  /** `sits`: the owner is behind the wheel. */
  private pull(m: Mate, sits: boolean): void {
    this.door = { m, till: performance.now() + (sits ? (m.spec.id === 'tank' ? TAKE.heavy : TAKE.pull) : TAKE.ask) * 1000 + 2500 };
    sfx.knock();
    toast(t(sits ? 'tkn.pulling' : 'tkn.trying', m.name), 'info', 2600);
    this.g.online!.tell2(sits ? 'pull' : 'try', m.id);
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
    if (isCraft(spec.id)) { if (g.sky) { toast(t('tkn.gotMate', m.name, t('sky.n.' + spec.id)), 'bad', 5200); g.sky.seize(spec.id, c.x, c.z, c.heading); } return; }
    const { color, tune } = tuneOf(m.kit, spec.color);
    sfx.door();
    this.into(spec.id, { id: spec.id, look: { color, tune, ...LIVERY[spec.id], brand: (['fargo', 'tezbor', 'tezride'] as string[]).includes(m.logo) ? m.logo as Brand : undefined, number: m.plate }, from: m.id, ...(spec.id === 'tank' ? { dry: performance.now() + TAKE.dry * 1000 } : {}) }, { x: c.x, z: c.z, heading: c.heading }, 0, false);
    vibrate([40, 40, 80]);
    toast(t('tkn.gotMate', m.name, spec.name), 'bad', 5200);
    this.heat();
    const tank = spec.id === 'tank';
    if (tank) g.later(5.4, () => { if (this.on) toast(t('tkn.dry', TAKE.dry), 'info', 5200); });
    g.later(1.2, () => { if (this.on) g.services.chase.stolen('', false, tank ? 4 : 2); });
  }

  // ---- they at his ------------------------------------------------------------------------------------------------

  lock(): void { this.locked = true; sfx.blink(true); this.g.later(0.25, () => sfx.blink(false)); toast(t('tkn.locked'), 'good', 2200); this.ask4(null); }

  /** Something about a car from somebody near by: `car.<what>.<whom>`. */
  heard(m: Mate, k: string): void {
    const g = this.g, [, what, id] = k.split('.'), o = g.online!;
    if (Number(id) !== o.id) return;
    if (what === 'try' || what === 'pull') {
      const sits = what === 'pull', now = performance.now(), busy = g.works.on || g.wreck.away || g.wreck.dead || !!g.derby || !!this.lost || !!this.ride?.cop || !!this.ride?.job || now < this.spared, air = g.mode === 'fly' ? g.sky?.landed ?? null : null;
      const theirs = sits ? g.mode === 'drive' || !!air : g.foot.active && !this.ride && !this.lost;
      // an order on the way, a mission, the police behind him, a newcomer: his doors are locked
      const open = sits ? theirs && !busy && g.blocking === 0 && (!!air || Math.abs(g.car.v) < 3) && !g.jobs.inHand() && !g.jobs.busy() && !g.services.busy() && save().courier.delivered >= TAKE.least : (g.mode === 'foot' || g.mode === 'stage') && !busy && theirs && !this.locked;
      if (!open || this.card || near(m, air ?? g.car) > 14) { o.tell2('no', m.id); if (theirs) { this.alarm(); toast(t(sits ? 'tkn.held' : 'tkn.saved', m.name), 'info', 3600); } return; }
      this.ask4(m, sits);
    } else if (what === 'kick') {
      if (g.mode !== 'drive' || near(m, g.car) > 9) return;
      g.dentMine(m.x, m.z, 0.12); g.jar(0.3); sfx.tin(1);
      if (g.cool('kicked', 6)) toast(t('tkn.kicked', m.name), 'bad', 3600);
    } else if (what === 'back') { if (this.lost?.id === m.id) this.found('tkn.returned'); }
    else if (what === 'end') { if (this.ride?.from === m.id) this.ride.from = undefined; }
    else if (what === 'hunt') { if (this.ride?.from === m.id) { toast(t('tkn.hunted', m.name), 'bad', 5200); g.services.chase.stolen(); } }
    else if (what === 'got') { if (this.ride?.from === m.id) { toast(t('tkn.caught', m.name), 'bad', 4600); this.hand(); if (!g.services.chase.nab()) this.seized(); } }
    else if (this.door?.m === m) {
      if (what === 'ok') this.drive(m); else if (what === 'no' || what === 'hey') this.shut(what === 'hey');
    }
  }
  /** The question to the owner: a few seconds, and then it is too late. `sits`: he is in it himself. */
  private ask4(m: Mate | null, sits = false): void {
    this.card?.el.remove(); this.card = null;
    if (!m) return;
    const g = this.g, o = g.online!, no = (k: string): void => { o.tell2(k, m.id); this.ask4(null); };
    this.cardFrom = { x: g.car.x, z: g.car.z };
    const sec = !sits ? TAKE.ask : g.armoured && g.mode === 'drive' ? TAKE.heavy : TAKE.pull;
    this.show(m.id, t(sits ? 'tkn.ask.out' : 'tkn.ask', m.name), sec, () => this.robbed(m.id), sits
      ? [[t('tkn.ask.hold'), () => { no('no'); sfx.blink(true); toast(t('tkn.locked'), 'good', 2200); }]]
      : [[t('tkn.ask.lock'), () => { no('no'); this.lock(); }], [t('tkn.ask.tell'), () => { no('hey'); g.mouth.text('tkn.tell', g.foot.at, 'b-me'); this.alarm(); }]], sits);
    this.alarm();
    vibrate([120, 80, 120]);
  }
  private show(who: number, text: string, sec: number, late: () => void, todo: [string, () => void][], wheel = false): void {
    this.card?.el.remove();
    const el = h('div', { class: 'tkn-ask' + (todo.length < 2 ? ' one' : ''), role: 'alertdialog' }, h('b', null, text), h('i', { style: `animation-duration:${sec}s` }), h('div', null, ...todo.map(([l, f], i) => btn(l, f, i ? 'btn' : 'btn btn-go'))));
    this.g.el.appendChild(el);
    this.card = { el, who, till: performance.now() + sec * 1000, late, wheel };
  }

  /** Too late: somebody else has it. */
  private robbed(id: number): void {
    const g = this.g, o = g.online, m = o?.mates.list.get(id);
    const air = g.mode === 'fly' ? g.sky?.landed ?? null : null;
    if (!m || this.ride?.cop || this.ride?.job || this.lost || !o!.line.up || near(m, air ?? g.car) > 14 || (g.mode === 'fly' && !air)) return;
    o!.tell2('ok', id);
    this.spared = performance.now() + TAKE.spare * 1000;
    sfx.lost();
    // his own machine waits for him at the airport again
    if (air) { g.sky!.lose(); toast(t('tkn.lostAir', m.name), 'bad', 6200); return; }
    this.free = true;
    if (g.mode === 'drive') {
      const c = g.car;
      c.v = 0;
      g.foot.enter();
      // out with him, and on to the road
      g.foot.fall(0.9, c.fz * 3.2, -c.fx * 3.2, 1.2);
      g.jar(0.6); g.flash('hit');
    }
    // easy come, easy go: it was not his either
    if (this.ride) { this.giveUp(); toast(t('tkn.lostRide', m.name), 'bad', 6200); return; }
    // with a parcel in his arms he has no time for this: it is found at once
    if (g.mode !== 'foot' || g.works.on || g.jobs.inHand() || g.jobs.busy()) { this.away(); this.home(200); toast(t('tkn.lost', m.name), 'bad', 6200); return; }
    this.lost = { id, name: m.name, till: performance.now() + TAKE.wait * 1000, near: 0, got: 0, tg: null, siren: false };
    this.away();
    g.mouth.text('tkn.mine', g.foot.at, 'b-me');
    this.show(id, t('tkn.gone', m.name), 14, () => this.ring(), [[t('tkn.chase'), () => { this.ask4(null); this.ring(); this.join(); }], [t('tkn.wait'), () => { this.ask4(null); this.ring(); }]]);
  }
  /** His car is not here any more: far outside the town, where nobody meets it. */
  private away(): void {
    const g = this.g, yaw = g.camYaw;
    g.car.place(g.city.bounds.x0 - 900, g.city.bounds.z0 - 900, 0); g.car.v = 0; g.refreshCar();
    g.carMesh.group.visible = false;
    g.camYaw = yaw;
  }
  /** A free place at the kerb, some `far` metres from him. */
  private kerb(far = 30): { x: number; z: number; heading: number } {
    const g = this.g, me = g.services.me;
    let best = { x: me.x, z: me.z, heading: 0 }, bd = 1e9;
    for (const s of g.city.segs) {
      if (!s.open || s.len < 40) continue;
      for (const u of far > 90 ? [s.len / 2] : [s.len * 0.25, s.len / 2, s.len * 0.75]) {
        const q = g.city.pose(s, u, { x: 0, z: 0, tx: 0, tz: 0 }), d = Math.abs(Math.hypot(q.x - me.x, q.z - me.z) - far), k = s.road.half - 1.2, side = g.city.lanes(s, 1) ? 1 : -1;
        if (d < bd) { bd = d; best = { x: q.x - q.tz * k * side, z: q.z + q.tx * k * side, heading: Math.atan2(q.tx * side, q.tz * side) }; }
      }
    }
    return best;
  }
  private home(far: number): void { const g = this.g, at = this.kerb(far), yaw = g.camYaw; g.traffic.hideNear(at.x, at.z, 9); g.car.place(at.x, at.z, at.heading); g.car.v = 0; g.refreshCar(); g.carMesh.group.visible = true; g.traffic.hideNear(0, 0, 0); g.camYaw = yaw; }

  // ---- after the thief ------------------------------------------------------------------------------------------

  /** He rings 102: the thief hears of it. */
  private ring(): void { const l = this.lost; if (!l) return; this.g.online?.tell2('hunt', l.id); sfx.raise(); toast(t('tkn.rang'), 'info', 4200); }
  /** Into a patrol car, and after him. */
  private join(): void {
    const g = this.g, l = this.lost;
    if (!l || !this.free4()) return;
    this.busy = true;
    g.curtain(1.1, t('tkn.lent'));
    g.later(0.45, () => {
      this.busy = false;
      if (!this.lost || g.mode !== 'foot') return;
      const at = this.kerb(45), m = g.online?.mates.list.get(l.id);
      g.traffic.hideNear(at.x, at.z, 12);
      // facing the way he went, if the street allows it
      this.into(PATROL.id, { id: PATROL.id, look: { color: 0xf7f7f5, stripe: 0x1d53c9, lightbar: 'police' }, cop: true }, at, 0, false);
      g.traffic.hideNear(0, 0, 0);
      g.camYaw = at.heading;
      if (m) { l.tg = { x: m.x, z: m.z, label: l.name, r: 1, aside: true }; g.setTarget(l.tg); }
      // whoever drives after him has more time, and the thief a head start
      l.till = performance.now() + TAKE.hunt * 1000; l.near = -TAKE.head;
      l.siren = true; startSiren('police');
      toast(t('tkn.go', l.name), 'info', 6200);
    });
  }
  private after(dt: number, now: number): void {
    const g = this.g, l = this.lost;
    if (!l) return;
    const m = g.online?.line.up ? g.online.mates.list.get(l.id) : null;
    if (!m || now > l.till || (l.got && now > l.got + 2500)) { if (g.blocking === 0 && (g.mode === 'foot' || g.mode === 'drive')) this.found(l.got ? 'tkn.returned' : 'tkn.found'); return; }
    if (!this.ride?.cop) return;
    const on = now % 360 < 180, q = g.carMesh;
    if (q.barA) q.barA.visible = on;
    if (q.barB) q.barB.visible = !on;
    if (l.siren) setSirenVolume(g.mode === 'drive' ? 0.045 : 0.02, 0, 0, 14);
    if (l.tg) { l.tg.x = m.x; l.tg.z = m.z; g.follow(l.tg); }
    if (g.mode !== 'drive' || g.blocking || l.got) return;
    const d = near(g.car, m), close = d < TAKE.near;
    l.near = l.near < 0 ? l.near + dt : close ? l.near + dt : Math.max(0, l.near - dt * 0.6);
    g.hud.setAlert(close && l.near > 0 ? t('tkn.hold', Math.min(99, Math.round((l.near / TAKE.hold) * 100))) : t('tkn.far', l.name, Math.round(d / 10) * 10), 'police');
    if (l.near < TAKE.hold) return;
    l.got = now;
    sfx.fanfare(); g.jar(0.4);
    g.online!.tell2('got', l.id);
    g.pay(TAKE.thanks, 'bonus', true);
  }
  /** The siren and the arrow are gone. */
  private hush(): void {
    const g = this.g, l = this.lost;
    this.lost = null;
    if (!l) return;
    if (l.siren) stopSiren();
    if (l.tg) { g.setTarget(null); g.jobs.sync(); }
    g.hud.setAlert(null);
    this.ask4(null);
    g.online?.tell2('end', l.id);
  }
  /** It is his again. */
  private found(text: string): void {
    const g = this.g, cop = !!this.ride;
    if (!this.lost) return;
    if (cop) g.curtain(1.2);
    const go = (): void => { if (!this.lost) return; this.giveUp(g.mode === 'drive'); this.free = false; sfx.ok(); toast(t(text), 'good', 6200); };
    if (cop) g.later(0.4, go); else go();
  }
}
