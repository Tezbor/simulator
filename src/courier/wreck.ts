// The car has had it, or the driver has. Nobody is sent back to the start: he gets out and runs, saves what parcels he
// can carry, wakes up in a hospital three hours later, and the day goes on.
import { h, vibrate } from '../shared/dom';
import { som, t, tr } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { persist, save } from '../shared/store';
import { toast } from '../shared/ui';
import { MODEL_DIMS, buildCar, type CarMesh } from '../engine/cars';
import { Actor } from '../life/actors';
import { LOOKS } from '../life/cast';
import type { Poi } from './city';
import { PRICES, RELIABILITY, SHIFT, WRECK } from './config';
import { draw } from './skits';
import type { Game } from './game';
import type { Action } from './hud';
import { planRoute } from './nav';
import type { Ped } from './peds';
import type { Kerb } from './street';
import type { Obstacle } from './traffic';

/** Where parcels are safe, and who waits there with open arms. */
interface Haven { x: number; z: number; poi: Poi | null; man: Actor }
/** The police behind him and a car that does not move. */
interface Run { to: Haven; safe: boolean; hint: string }

export class Wreck {
  private run: Run | null = null;
  /** a colleague's Damas at the kerb */
  van: { mesh: CarMesh; x: number; z: number; heading: number } | null = null;
  private man: Actor | null = null;
  private still = 0;
  /** he is somewhere else just now: in a bed, at the station, in a tow truck */
  away = false;
  private epoch = 0;

  constructor(private g: Game) {}

  /** The engine will not start again until somebody has seen to it. */
  get dead(): boolean { return this.g.damage >= 100; }
  /** Has the shift ended since? Whoever waits for something asks this first. */
  guard(): () => boolean { const mine = this.epoch; return () => mine === this.epoch; }
  /** On the run without a car. */
  get on(): boolean { return !!this.run; }

  /** Where he is, for his voice. */
  readonly me = ((w: Wreck) => ({ get x() { return w.g.services.me.x; }, get z() { return w.g.services.me.z; }, get p() { return w.g.foot.active ? w.g.foot.person : null; } }))(this);

  /** That was one knock too many. */
  die(): void {
    const g = this.g;
    this.still = 0;
    g.hushCar();
    sfx.stall();
    g.mouth.say(this.g.services.hunted ? 'wr.1' : 'x.d8', this.me, 'b-me', true);
    toast(t('c.wr.dead'), 'bad', 4200);
    g.services.chase.gape(WRECK.gape);
    g.street.stop(true);
  }

  update(dt: number): void {
    const g = this.g, c = g.car;
    this.man?.update(dt);
    if (this.away) return;
    if (this.dead && g.mode !== 'drive' && Math.random() < dt * 12) { const o = c.spec.len * 0.34; g.fume.engine(c.x + c.fx * o, c.y + 0.95, c.z + c.fz * o, 0, 0, 0.9); }
    const free = g.mode === 'drive' || g.mode === 'foot', hunted = g.services.hunted;
    if (this.run) { if (!hunted) { if (!g.services.busy()) this.over(); } else if (free) this.running(this.run); return; }
    if (this.van && Math.hypot(this.van.x - this.me.x, this.van.z - this.me.z) > 110) this.sendAway();
    if (!this.dead || !free) return;
    // not his to be mended: out and into the next one
    if (g.taken.on) { if (g.mode === 'drive' && c.kmh < 4 && g.cool('tkndead', 20)) toast(t('tkn.dead'), 'bad', 4600); return; }
    if (hunted) { this.begin(); return; }
    // nobody is after him: what now?
    this.still = g.mode === 'drive' && c.kmh < 1 && g.blocking === 0 && !g.services.busy() && !g.street.busy ? this.still + dt : 0;
    if (this.still > 1.3 && this.still < 90) { this.still = 100; void g.repair.offer(); }
  }

  // ---- on foot, with the parcels -----------------------------------------------------------------------------

  private begin(): void {
    const g = this.g, to = this.haven();
    this.run = { to, safe: false, hint: '' };
    g.jobs.setDetour({ x: to.x, z: to.z, label: to.poi ? tr(to.poi.name) : t('c.wr.van'), r: 3 });
  }

  /** A Depo+ point round the corner, or a colleague with his Damas. */
  private haven(): Haven {
    const g = this.g, me = g.services.me, city = g.city, by = (x: number, z: number): number => planRoute(city, me.x, me.z, me.heading, { x, z }).total;
    this.sendAway();
    const points = city.poisOf('depo').map((p) => ({ p, x: p.doorX - p.front.ix * 1.5, z: p.doorZ - p.front.iz * 1.5 })).filter((q) => Math.hypot(q.x - me.x, q.z - me.z) < WRECK.near).map((q) => ({ ...q, d: by(q.x, q.z) })).sort((a, b) => a.d - b.d);
    let near = points[0] && points[0].d < WRECK.near * 1.2 ? points[0] : null;
    if (!near) {
      const k = this.kerb();
      if (k) {
        const mesh = buildCar(MODEL_DIMS.damas, { color: 0xf4f4f0, brand: 'fargo' }), heading = Math.atan2(k.tx, k.tz);
        mesh.group.position.set(k.x, 0, k.z); mesh.group.rotation.y = heading;
        g.world.scene.add(mesh.group);
        this.van = { mesh, x: k.x, z: k.z, heading };
        // he stands at the rear, on the side of the pavement
        const x = k.x + k.nx * 1.75 - k.tx * 1.1, z = k.z + k.nz * 1.75 - k.tz * 1.1;
        return { x: x + k.nx * 0.2, z: z + k.nz * 0.2, poi: null, man: this.helper('kuryer', x, z) };
      }
      const p = city.nearestPoi('depo', me.x, me.z)!;
      near = { p, x: p.doorX - p.front.ix * 1.5, z: p.doorZ - p.front.iz * 1.5, d: 0 };
    }
    return { x: near.x, z: near.z, poi: near.p, man: this.helper('shopkeeper', near.p.doorX, near.p.doorZ) };
  }
  private helper(who: string, x: number, z: number): Actor {
    const me = this.me, a = (this.man = new Actor(this.g.place, LOOKS[who], x, z, Math.atan2(me.x - x, me.z - z)));
    a.pose = 'wave';
    return a;
  }

  /** A free kerb a minute's run from here, and not past the patrols. */
  private kerb(): Kerb | null {
    const g = this.g, me = g.services.me, city = g.city, p = { x: 0, z: 0, tx: 0, tz: 0 }, list: { k: Kerb; n: number }[] = [], cops = g.services.units.filter((u) => u.kind === 'police');
    for (const s of city.segs) {
      if (!s.open || s.road.cls > 2 || s.len < 44 || Math.abs((s.pts[0] as number) - me.x) > 420) continue;
      for (let at = 21; at < s.len - 19; at += 22) {
        city.pose(s, at, p);
        const dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz);
        if (d < WRECK.van[0] * 0.75 || d > WRECK.van[1]) continue;
        let n = Math.abs(d - 105);
        for (const u of cops) { const ux = u.x - me.x, uz = u.z - me.z, l = Math.hypot(ux, uz); if (l < 70 && l > 1) n += Math.max(0, (ux * dx + uz * dz) / (l * d)) * 45; }
        for (const k of [1, -1]) { const q = g.street.kerb(p.x, p.z, p.tx * k, p.tz * k, 9); if (q) list.push({ k: q, n: n + (k < 0 ? 1 : 0) }); }
      }
    }
    list.sort((a, b) => a.n - b.n);
    for (const q of list.slice(0, 6)) { const d = planRoute(city, me.x, me.z, me.heading, { x: q.k.x, z: q.k.z }).total; if (d > WRECK.van[0] && d < WRECK.van[1] * 1.6) return q.k; }
    return list[0]?.k ?? null;
  }

  private running(r: Run): void {
    const g = this.g, f = g.foot, me = this.me, d = Math.hypot(me.x - r.to.x, me.z - r.to.z);
    const hint = !f.active ? 'c.wr.getOut' : r.safe ? (r.to.poi ? 'c.wr.safeNow' : 'c.wr.jumpIn') : f.loaded ? (r.to.poi ? 'c.wr.runDepo' : 'c.wr.runVan') : g.brawl.lost ? 'c.fr.box' : 'c.wr.grab';
    if (hint !== r.hint) { r.hint = hint; g.hud.setHint(t(hint)); }
    r.to.man.face(me.x, me.z);
    if (d < 30 && !r.safe && !r.to.poi && f.active) g.mouth.once('k.1', r.to.man);
    if (d < 2.6 && f.active && f.loaded && f.free && !r.safe) this.deliver(r);
  }

  private take(): void {
    const g = this.g;
    sfx.door();
    g.foot.carry(true, WRECK.stack);
    g.mouth.say(Math.random() < 0.6 ? 'wr.2' : 'wr.3', g.foot.at, 'b-me', true);
  }

  /** Out of his arms and into good hands. */
  private deliver(r: Run): void {
    const g = this.g, man = r.to.man;
    r.safe = true;
    g.foot.carry(false);
    man.pose = 'carry'; man.p.pose = 'carry';
    const n = g.jobs.rescue();
    g.pay(WRECK.reward, 'bonus', true);
    sfx.fanfare(); vibrate([40, 40, 90]);
    toast(t(n ? 'c.wr.saved' : 'c.wr.savedOld', som(WRECK.reward + n)), 'money', 5200);
    g.reliability(RELIABILITY.kind * 3);
    save().courier.life.rescued++;
    if (!r.to.poi) g.mouth.say('k.2', man, '', true);
    // even the officers have seen it
    g.services.chase.mercy = true;
    g.jobs.setDetour(null);
  }

  /** Into the Damas and off. */
  private async ride(): Promise<void> {
    const g = this.g, r = this.run, van = this.van;
    if (!r || !van || this.away) return;
    if (g.foot.loaded) this.deliver(r);
    this.away = true;
    const ok = this.guard();
    g.foot.hold(true);
    sfx.door();
    g.mouth.say('k.3', r.to.man, '', true);
    await g.wait(1.7);
    if (!ok()) return;
    g.curtain(3.6, t('c.wr.ride'), t('c.wr.rideText'));
    await g.wait(1.1);
    if (!ok()) return;
    const fine = g.services.chase.slip();
    this.settle(WRECK.ride, 60);
    g.services.chase.post(fine);
    await g.wait(1.4);
    if (ok()) toast(t('c.wr.towed'), 'good', 5200);
  }

  /** The chase is over, one way or the other. */
  private over(): void {
    const g = this.g;
    this.run = null;
    g.hud.setHint(null);
    if (this.man) this.man.pose = 'wave';
    g.jobs.setDetour(null);
    // what he still has in his arms he may now carry to the customer in peace
    if (g.foot.loaded) { if (g.jobs.working) g.foot.carry(true); else g.foot.carry(false); }
  }

  /** He has found himself another car. */
  drop(): void { if (this.run) this.over(); this.sendAway(); }

  private sendAway(): void {
    if (this.van) { this.g.world.scene.remove(this.van.mesh.group); this.van.mesh.free?.(); this.van = null; }
    this.man?.remove();
    this.man = null;
  }

  // ---- hours later ----------------------------------------------------------------------------------------------

  /** Hours go by, but never the whole day. */
  later(min: number): void { const g = this.g; g.clock = Math.max(g.clock + 5, Math.min(g.clock + min, SHIFT.endMin - 75)); }

  /** Everything is over, the car stands in front of the nearest workshop and drives again, and he sits in it. To be done behind a curtain. */
  settle(min: number, damage: number, at?: Poi): void {
    const g = this.g, s = save().courier;
    g.taken.giveUp();
    g.foot.hold(false);
    g.foot.leave(true);
    g.brawl.clear(); g.mouth.clear(); g.services.clear();
    this.run = null;
    this.sendAway();
    g.street.stop();
    g.jobs.hush(); g.jobs.setDetour(null); g.jobs.onEnterCar(); g.jobs.soon();
    g.jobs.give(75);
    g.calls.quiet(12);
    g.parkAt(at ?? g.city.nearestPoi('usta', g.car.x, g.car.z) ?? g.city.home);
    g.trail.length = 0;
    g.traffic.hideNear(g.car.x, g.car.z, 26);
    g.damage = s.damage = Math.min(g.damage, damage);
    s.flat = false;
    g.wear();
    this.later(min);
    this.away = false;
    this.still = 0;
    if (g.stage) g.closeStage('drive'); else g.setMode('drive');
    g.hud.show('play'); g.hud.setAlert(null); g.hud.setHint(null);
    g.refreshHud();
    persist();
  }

  /** The knock was too much for him: he wakes up in a bed. */
  async hospital(): Promise<void> {
    const g = this.g;
    if (this.away) return;
    this.away = true;
    const ok = this.guard();
    g.car.v = 0;
    g.setMode('scene');
    g.hud.show('scene');
    sfx.faint();
    vibrate([120, 60, 240]);
    await g.wait(0.8);
    if (!ok()) return;
    g.curtain(4.4, t('c.hs.title'), t('c.hs.later'));
    await g.wait(1.3);
    if (!ok()) return;
    const fine = g.services.chase.bill();
    this.settle(WRECK.hospital, 60);
    g.health = 100;
    g.energy = Math.max(g.energy, 70);
    await g.wait(2.3);
    if (!ok()) return;
    const row = (k: string, n: number): HTMLElement => h('li', null, h('span', null, t(k)), h('b', null, som(n)));
    await g.choose(t('c.hs.title'), h('div', { class: 'proto' }, h('p', { class: 'proto-say' }, t('c.hs.doctor' + draw('doctor', ['1', '2', '3', '4', '5', '6', '7', '8', '9']))),
      h('ul', { class: 'proto-list' }, row('c.hs.bill', PRICES.hospital), fine ? row('c.hs.fine', fine) : null)), [{ label: t('c.hs.go'), cls: 'btn btn-primary' }]);
    if (!ok()) return;
    g.pay(-PRICES.hospital, 'other', true);
    if (fine) g.pay(-fine, 'fines', true);
    void g.calls.flood('y2');
  }

  /** Asleep at speed: the car rolls out by itself, and an hour later somebody knocks on the window. */
  async asleep(): Promise<void> {
    const g = this.g, c = g.car;
    if (this.away) return;
    this.away = true;
    const ok = this.guard();
    g.setMode('scene');
    g.hud.show('scene');
    g.curtain(4.2, t('c.sl.title'), t('c.sl.later'));
    await g.wait(1.2);
    if (!ok()) return;
    // the kerb was softer than it might have been
    const n = g.city.nearestSeg(c.x, c.z), p = g.city.pose(n.seg, Math.max(9, Math.min(n.seg.len - 9, n.s)), { x: 0, z: 0, tx: 0, tz: 0 }), dir = n.seg.r === 0 || p.tx * c.fx + p.tz * c.fz >= 0 ? 1 : -1, off = n.seg.road.half - 1.2;
    c.place(p.x - p.tz * dir * off, p.z + p.tx * dir * off, Math.atan2(p.tx * dir, p.tz * dir));
    g.camYaw = c.heading;
    g.damage = Math.min(99, g.damage + 6);
    g.carMesh.dent?.(0.4, 0.5, c.spec.len / 2, 0, -1, 0.35);
    g.traffic.hideNear(c.x, c.z, 24);
    this.later(WRECK.nap);
    g.energy = 40;
    c.apply(g.carMesh, 0.016);
    await g.wait(2);
    if (!ok()) return;
    await g.street.show('pm1', async (s, on) => {
      const from = on.at(-6.5, 5), a = on.add('pm1', LOOKS.pm1, from.x, from.z, c.heading + Math.PI), win = on.at(-(c.spec.wid / 2 + 0.6), 0.25), eye = on.sight(on.at(-3.1, 2.7), c);
      on.shots.from(eye.x, 1.75, eye.z, c.x, 1.25, c.z, 1.1);
      await s.walk(a, win, 1.8);
      a.face(c.x, c.z);
      a.pose = 'punch'; sfx.knock();
      await s.wait(0.7);
      sfx.knock();
      a.pose = 'angry';
      await s.say('zz.1');
      a.pose = 'wave';
      await s.wait(0.5);
    });
    this.away = false;
    if (!ok()) return;
    if (g.mode === 'scene') g.setMode('drive');
    g.hud.show('play');
    toast(t('c.sl.done'), 'info', 5200);
  }

  /** Somebody lies in the road. That is not a joke: help first, and it will cost him. */
  knocked(ped: Ped, v: number): void {
    const g = this.g, c = g.car, s = g.services;
    g.peds.knock(ped, 60, c.wx * 0.45, c.wz * 0.45);
    c.v *= 0.35; c.vy *= 0.4;
    g.flash('hit'); g.jar(0.8);
    vibrate([120, 60, 240]);
    g.reliability(RELIABILITY.ped);
    g.st.violations++;
    toast(t('c.pd.sober'), 'bad', 7000);
    s.report('c.v.ped', 'ped', true);
    void s.aid(ped);
    if (v > 16) g.brakeFor(0.8);
  }

  actions(out: Action[]): void {
    const g = this.g, r = this.run, c = g.car;
    if (this.away || g.blocking) return;
    if (!r) return;
    if (g.mode === 'drive') { if (c.kmh < 5) out.push({ id: 'wrOut', label: t('c.wr.out'), run: () => g.foot.enter() }); return; }
    if (!g.foot.free) return;
    if (!g.foot.loaded && !r.safe && !g.brawl.lost && Math.hypot(g.foot.x - c.x, g.foot.z - c.z) < c.spec.len / 2 + 1.7) out.push({ id: 'wrTake', label: t('c.wr.take'), run: () => this.take() });
    if (this.van && Math.hypot(g.foot.x - this.van.x, g.foot.z - this.van.z) < 3.4) out.push({ id: 'wrRide', label: t('c.wr.jump'), run: () => void this.ride() });
  }

  obstacles(out: Obstacle[]): void { if (this.van) out.push({ x: this.van.x, z: this.van.z, r: 1.9, still: true }); }
  blips(out: { x: number; z: number; col: string }[]): void { if (this.run) out.push({ x: this.run.to.x, z: this.run.to.z, col: '#3ddc64' }); }

  clear(): void {
    this.epoch++;
    this.run = null;
    this.away = false;
    this.still = 0;
    this.sendAway();
  }
}
