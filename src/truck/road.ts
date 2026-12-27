// One trip of the long lorry: Tezride's road (tezride/scenery.ts, path.ts, traffic.ts) with other things on it: a trailer that
// follows the hitch, a load that breaks, one station with diesel, a rival who wants to be first, and cars that want the load.
import * as THREE from 'three';
import { MODEL_DIMS, addBeams, blobMesh, buildCar, type CarDims, type CarMesh } from '../engine/cars';
import { Input, hasKeys } from '../engine/input';
import { HITCH, TRAILER, RIG_DIMS, buildRig, buildTrailer } from '../engine/lorry';
import { World, pickQuality } from '../engine/world';
import type { Disc } from '../engine/vehicle';
import { sfx, setEngine, startEngine, stopEngine } from '../shared/audio';
import { btn, h, mulberry32, vibrate } from '../shared/dom';
import { dist, som, t, tr } from '../shared/i18n';
import { save } from '../shared/store';
import { ask, toast } from '../shared/ui';
import { Bubbles, Flock } from '../tezride/actors';
import { RoadCar } from '../tezride/car';
import { CITIES, ROAD } from '../tezride/config';
import { locate, planRoad, poseAt, sample, sectionAt, type Feature, type Path, type Pose, type RoadPlan, type Spot } from '../tezride/path';
import { buildRoadScene, type RoadScene } from '../tezride/scenery';
import { Traffic } from '../tezride/traffic';
import { ROADS, type Load } from './loads';

const LANE = ROAD.lane / 2, EL = ROAD.lane + ROAD.shoulder;
/** from the hitch to the wheels of the trailer */
const ARM = TRAILER - 2.8, TAIL = HITCH + TRAILER - 0.9, ZONE = 13;
/** what a station charges, and what a fine costs */
const FULL = 300_000, HALF = 170_000, FINE = 60_000, SHOVED = 150_000, CAN = 350_000;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export interface Result { load: Load; cargo: number; first: boolean; shoved: number; spent: number; extra: number; pay: number; bonus: number; sum: number }
interface Bandit { mesh: CarMesh; s: number; d: number; v: number; hp: number; side: number; cool: number; age: number; out: number; discs: Disc[]; half: number; vd: number }
interface Rig { mesh: CarMesh; box: { group: THREE.Group; spin(a: number): void } }
type Card = 'soldier' | 'tyre' | 'melon' | 'dps' | 'tea' | 'sheep';

export class Haul {
  readonly el = h('div', { class: 'tz-drive fu-drive' });
  readonly world: World;
  readonly plan: RoadPlan;
  readonly path: Path;
  readonly car: RoadCar;
  s = 0; d = 0; time = 0;
  cargo = 100; fuel = 58; spent = 0; extra = 0; shoved = 0;
  gang: Bandit[] = [];
  rival = { s: 0, d: -LANE, v: 0, ease: 1 };
  done = false;
  /** a card or a sheet is up, and the road waits */
  held = false;
  readonly finish: number;
  readonly traffic: Traffic;
  private scene: RoadScene;
  private rig: Rig; private his: Rig;
  private input: Input; private bubbles: Bubbles; private flock: Flock | null = null;
  private rnd = mulberry32(Date.now() & 0xfffff);
  private spot: Spot = { s: 0, d: 0, i: 0 };
  private o: Pose = { x: 0, y: 0, z: 0, h: 0, g: 0 };
  /** the wheels of the trailer */
  private axle = { x: 0, z: 0 };
  private boxDiscs: Disc[] = [0, 1, 2, 3, 4].map(() => ({ x: 0, z: 0, r: 1.25 }));
  private hisDiscs: Disc[] = [0, 1, 2, 3, 4, 5].map(() => ({ x: 0, z: 0, r: 1.25 }));
  private waves: { at: number; who: string[] }[];
  private cards: { at: number; id: Card }[];
  private cams: Feature[];
  private raf = 0; private last = 0; private running = false; private off: (() => void)[] = [];
  private look = new THREE.Vector3(); private pos = new THREE.Vector3(); private tmp = new THREE.Vector3(); private camH = 0; private snap = true;
  private marker = new THREE.Group();
  private hud: Record<'cargo' | 'cargoN' | 'fuel' | 'fuelN' | 'kmh' | 'lim' | 'place' | 'gap' | 'me' | 'him' | 'say' | 'goal', HTMLElement>;
  private help: HTMLButtonElement; private card: HTMLElement | null = null; private pick: ((i: number) => void) | null = null;
  private sayT = 0; private goalT = 0; private scrapeT = 0; private hudT = 0; private skyT = -9; private engT = 0; private on = false; private filled = false; private lowTold = false; private missed = false; private passed = false; private boost = 1; private chat = 6; private wrongT = 0; private asked = false; private seized = 0;

  constructor(host: HTMLElement, readonly load: Load, private end: (r: Result) => void, private lost: () => void) {
    host.appendChild(this.el);
    const q = pickQuality(), route = ROADS[load.road], sc = (this.world = new World(this.el, q, 160, 660)).scene;
    this.plan = planRoad(route); this.plan.diesel = true;
    const p = (this.path = this.plan.path);
    this.scene = buildRoadScene(this.plan, route, q);
    sc.add(this.scene.group);
    this.car = new RoadCar({ len: RIG_DIMS.len, wid: RIG_DIMS.wid, wheelbase: 3.7, top: 122 / 3.6, accel: 3.1, grip: 7.5 });
    const rig = (color: number, box: number, white: boolean, open?: boolean, mark = true): Rig => {
      const r = { mesh: buildRig(color, blobMesh, mark), box: buildTrailer(box, white, blobMesh, open) };
      r.mesh.group.rotation.order = r.box.group.rotation.order = 'YXZ';
      sc.add(r.mesh.group, r.box.group);
      return r;
    };
    this.rig = rig(0xc4161f, load.color, load.white, load.open);
    this.his = rig(0x1d5bb0, 0xf2f2ee, false, true, false);
    addBeams(this.rig.mesh);
    if (this.rig.mesh.beams) this.rig.mesh.beams.visible = false;
    this.bubbles = new Bubbles(this.el, 5);
    this.traffic = new Traffic(sc, p, q, this.rnd, { onPass: () => undefined, onNearMiss: () => undefined, onHonk: () => sfx.horn() }, this.plan.startS);
    this.traffic.tail = TAIL;
    this.traffic.spawnEnd = this.plan.enterS - 60;
    const drop = this.plan.features.find((f) => f.kind === 'drop');
    this.finish = drop ? drop.s : p.length - 120;
    this.cams = this.plan.features.filter((f) => f.kind === 'camera').slice(1);
    const sheep = this.plan.features.find((f) => f.kind === 'sheep');
    if (sheep) this.flock = new Flock(sc, p, sheep.s, this.rnd, 11);
    const L = this.finish;
    // the gang comes twice when there are more than two of them; what else happens is drawn anew for every trip
    this.waves = load.gang.length > 2 ? [{ at: L * 0.27, who: load.gang.slice(0, 2) }, { at: L * 0.72, who: load.gang.slice(2) }] : [{ at: L * 0.34, who: load.gang }];
    const deck: Card[] = ['soldier', 'tyre', 'melon', 'dps', 'tea', 'sheep'];
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    this.cards = [0.17, 0.53, 0.86].map((k, i) => ({ at: L * k, id: deck[i] }));

    const cyl = new THREE.CylinderGeometry(0.9, 0.9, 22, 14, 1, true), ring = new THREE.RingGeometry(2.4, 3.1, 30).rotateX(-Math.PI / 2), beam = new THREE.Mesh(cyl, new THREE.MeshBasicMaterial({ color: 0x3d8dff, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beam.position.y = 11;
    this.marker.add(beam, new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0xfbab0e, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false })));
    this.marker.children[1].position.y = 0.1;
    this.marker.visible = false;
    sc.add(this.marker);

    // ---- what stands on the glass ----
    const el = (cls: string, ...kids: (Node | string)[]): HTMLElement => h('div', { class: cls }, ...kids);
    const bar = (k: 'cargo' | 'fuel', icon: string): HTMLElement => { const i = h('i'), n = h('b', null, '100%'); this.hud[k] = i; this.hud[`${k}N`] = n; return el('fu-bar ' + k, h('span', null, icon), h('small', null, t('fu.' + k)), el('fu-track', i), n); };
    this.hud = {} as typeof this.hud;
    const bars = el('fu-bars', bar('cargo', load.icon), bar('fuel', '⛽'));
    const H = this.hud;
    H.me = h('i', { class: 'me' }, '🚛'); H.him = h('i', { class: 'him' }, 'R');
    H.kmh = h('b', null, '0'); H.lim = h('i', null, '70'); H.place = h('b'); H.gap = h('small'); H.say = el('fu-say hidden'); H.goal = el('fu-goal hidden');
    this.help = btn(t('fu.radio'), () => this.radio(), 'btn fu-help hidden');
    this.el.append(
      el('fu-top', btn('❚❚', () => void this.pause(), 'icon-btn fu-pause', { 'aria-label': t('fu.pause') }), el('fu-way', h('small', null, tr(CITIES[route.from].name)), el('fu-line', H.him, H.me), h('small', null, tr(CITIES[route.to].name))), el('fu-place', H.place, H.gap)),
      bars, H.goal, H.say, el('fu-speed', H.kmh, h('small', null, 'km/h'), H.lim), this.help,
      btn('📢', () => this.horn(), 'icon-btn fu-horn', { 'aria-label': t('fu.horn') }));
    this.input = new Input(this.el, { labels: { gas: t('tz.ctl.gas'), brake: t('tz.ctl.brake') }, onKey: (k) => {
      if (this.pick && (k === '1' || k === '2')) this.pick(Number(k) - 1);
      else if (k === 'escape' || k === 'p') void this.pause();
      else if (k === 'h') this.horn();
      else if (k === 'r') this.radio();
    } });
    this.input.setMode('drive');

    this.put(this.plan.startS + 26, -LANE);
    this.rival.s = this.s + 62;
    this.sky(true);
    const vis = (): void => (document.hidden ? this.stop() : this.start());
    document.addEventListener('visibilitychange', vis);
    this.off.push(() => document.removeEventListener('visibilitychange', vis));
    this.goal(t('fu.start', tr(load.name)), 7);
    this.radioSay('fu.r.1', 4.5);
    this.start();
    // whatever this trip needs is drawn once before it moves
    this.tick(0.016);
  }

  start(): void {
    if (this.running || this.done) return;
    this.running = true; this.last = performance.now();
    const f = (now: number): void => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
      this.world.pace.tick((now - this.last) / 1000);
      this.last = now;
      this.tick(dt);
      this.raf = requestAnimationFrame(f);
    };
    this.raf = requestAnimationFrame(f);
  }
  stop(): void { this.running = false; cancelAnimationFrame(this.raf); this.hush(); }
  private hush(): void { if (this.on) { stopEngine(); this.on = false; } }

  /** Puts the lorry straight on the road. */
  put(s: number, d: number): void {
    const o = poseAt(this.path, s, d, this.o);
    this.car.place(o.x, o.z, o.h); this.car.stop();
    this.s = s; this.d = d; this.spot.i = Math.round(s / this.path.step); this.car.y = o.y;
    this.axle.x = o.x - Math.sin(o.h) * (HITCH + ARM); this.axle.z = o.z - Math.cos(o.h) * (HITCH + ARM);
    this.snap = true;
  }

  private tick(dt: number): void {
    if (!this.held && !this.done) this.move(dt);
    this.bubbles.update(this.held ? 0 : dt, this.world.camera, this.el.clientWidth || 1, this.el.clientHeight || 1);
    this.camera(dt);
    this.scene.update(this.s, this.world.camera, this.world.night, this.time);
    this.world.render();
  }

  private move(dt: number): void {
    const p = this.path, car = this.car, inp = this.input.drive;
    this.time += dt;
    this.input.update(dt);
    const ph = sample(p.h, p, this.s), he = wrap(car.heading - ph);
    car.grade = sample(p.g, p, this.s) * Math.cos(he) * 0.6;
    if (car.v > 1.5 && Math.abs(he) < 1.2) {
      const free = Math.abs(inp.steer) < 0.06;
      car.assist = car.v * sample(p.k, p, this.s) * 0.76 + Math.max(-0.3, Math.min(0.3, -he * (free ? 1.6 : 0.3)));
    } else car.assist = 0;
    const gas = this.fuel > 0 ? inp.throttle : 0, was = car.v;
    car.spec.top = (122 / 3.6) * this.boost; car.spec.accel = 3.1 * this.boost;
    car.panic = inp.brake > 0.1 && car.v > 4;
    car.step(dt, gas === inp.throttle ? inp : { ...inp, throttle: 0 });
    locate(p, car.x, car.z, this.spot.i, this.spot, 12);
    this.s = this.spot.s; this.d = this.spot.d;
    car.y = sample(p.y, p, this.s);
    this.edge(1); this.edge(-1);
    if (this.s > p.length - 20 && car.v > 0) car.v = 0;
    if (this.s < 24 && car.v < 0) car.v = 0;

    // the load: every knock, and every bend taken too fast
    const hit = this.traffic.collide(car, this.s);
    if (hit && hit.impact > 0.9) this.knock(hit.impact);
    if (Math.abs(car.feelLat) > 5) this.hurt((Math.abs(car.feelLat) - 5) * 1.6 * dt);
    if (Math.abs(he) > 1.9) { this.wrongT += dt; if (this.wrongT > 2.5) { this.wrongT = 0; toast(t('tz.hint.reset'), 'info'); this.put(this.s, -LANE); } } else this.wrongT = 0;

    // ---- diesel: enough for the way to the station and a little more ----
    const st = this.plan.metan?.s ?? this.finish * 0.6, used = Math.max(0, car.v) * dt * (car.kmh > 104 ? 1.35 : 1);
    this.fuel = Math.max(0, this.fuel - (used * 50) / st);
    if (this.fuel < 22 && !this.lowTold && this.s < st) { this.lowTold = true; toast(t('fu.low'), 'bad', 4200); }
    if (!this.filled) {
      const gap = st - this.s;
      if (gap < 420 && gap > 0) this.goal(t('fu.here') + ' · ' + dist(gap), 0.4);
      if (Math.abs(gap) < ZONE && Math.abs(car.v) < 0.8 && this.d < -ROAD.lane * 0.75) void this.fill();
      if (gap < -60 && !this.missed) { this.missed = true; toast(t('fu.missed'), 'bad', 3600); }
    }
    if (this.fuel <= 0 && Math.abs(car.v) < 0.5) { this.fuel = 34; this.spent += CAN; this.rival.s += 140; sfx.bad(); toast(t('fu.empty'), 'bad', 5200); }

    // ---- what waits along the road ----
    for (const c of this.cams) if (was > 0 && this.s > c.s && this.s - c.s < 12) { this.cams.splice(this.cams.indexOf(c), 1); if (car.kmh > 82) { this.spent += FINE; sfx.flash(); toast(t('fu.fine', som(FINE)), 'bad', 3200); } break; }
    if (this.flock) {
      const gap = this.flock.s - this.s;
      if (gap < 210 && gap > 0) this.flock.start();
      this.flock.update(dt);
      if (this.flock.onRoad && Math.abs(gap) < 7 && Math.abs(this.flock.centre - this.d) < 6 && car.v > 3) { car.v *= 0.5; this.flock.time += 3; this.knock(5); }
    }
    while (this.waves.length && this.s > this.waves[0].at) this.raid(this.waves.shift()!.who);
    if (this.cards.length && this.s > this.cards[0].at && !this.gang.length) this.story(this.cards.shift()!.id);
    this.bandits(dt);
    this.race(dt);
    this.trailer(dt);
    this.traffic.update(dt, this.s, this.d, car.v, false);
    // a car that is still beside the trailer when the lorry comes back in is pushed onto the verge
    for (const c of this.traffic.cars) if (c.active && !c.fixed && c.dir > 0 && this.s - c.s > 1 && this.s - c.s < TAIL + 2 && Math.abs(c.d - this.d) < 2.9 && c.d < this.d) { c.d = Math.max(-EL - 1.4, this.d - 2.9); c.v = Math.min(c.v, Math.max(3, car.v - 3)); }
    // nose to nose with somebody: he gives way
    if (car.v < 4) for (const c of this.traffic.cars) if (c.active && !c.fixed && Math.abs(c.s - this.s) < 13 && Math.abs(c.d - this.d) < 2.9) c.d += (c.d >= this.d ? 1 : -1) * 3.4 * dt;

    car.apply(this.rig.mesh, dt);
    this.rig.mesh.pose?.(0, 0, 0);
    this.rig.mesh.pose?.(car.steerAngle, car.wheelSpin * 0.6, car.wheelSpin * 0.6);
    this.rig.mesh.group.rotation.x = -Math.atan(sample(p.g, p, this.s)) * Math.cos(he);
    const beams = this.rig.mesh.beams, tun = sample(p.tun, p, this.s);
    this.sky(false);
    this.world.sun.intensity *= 1 - 0.9 * tun;
    if (beams) { const k = Math.max(tun, this.world.night > 0.25 ? 1 : 0); beams.visible = k > 0.05; (beams.material as THREE.MeshBasicMaterial).opacity = 0.7 * k; }

    // ---- the end ----
    const left = this.finish - this.s, aim = !this.filled && st > this.s - 20 && st - this.s < 420 ? st : left < 420 ? this.finish : -1;
    this.marker.visible = aim > 0;
    if (aim > 0) { const o = poseAt(p, aim, -(sample(p.er, p, aim) - 2.4), this.o); this.marker.position.set(o.x, o.y, o.z); this.marker.rotation.y += dt; }
    if (left < 420 && left > -30 && aim === this.finish) this.goal(t('tz.obj.drop') + (left > 12 ? ' · ' + dist(left) : ''), 0.4);
    if (Math.abs(left) < ZONE + 3 && Math.abs(car.v) < 1 && this.d < -ROAD.lane * 0.7) { this.over(); return; }
    if (left < -30 && Math.abs(car.v) < 1) { this.put(this.finish - 40, -LANE); }
    this.show(dt);
  }

  private goal(text: string, sec: number): void { this.hud.goal.textContent = text; this.hud.goal.classList.remove('hidden'); this.goalT = sec; }
  private radioSay(key: string, sec = 4): void { this.hud.say.textContent = '📻 ' + t(key); this.hud.say.classList.remove('hidden'); this.sayT = sec; sfx.tap(); }
  /** The load loses so many percent. */
  hurt(n: number): void { this.cargo = Math.max(0, this.cargo - n * this.load.frail); if (this.cargo <= 0 && !this.done) void this.empty(); }
  private knock(impact: number): void {
    if (this.time < this.scrapeT) return;
    this.scrapeT = this.time + 0.8;
    this.hurt(Math.min(11, 0.6 + impact * 0.55));
    if (impact > 9) { sfx.crash(0.8); toast(t('fu.crash'), 'bad'); } else sfx.bump();
    if (save().settings.vibrate) vibrate(impact > 9 ? 160 : 60);
  }

  /** Kerbs, rails, ditches. */
  private edge(side: number): void {
    const p = this.path, car = this.car, lim = side > 0 ? this.scene.limitLeft(this.s) : this.scene.limitRight(this.s), over = this.d * side + car.spec.wid / 2 - lim;
    if (over <= 0) return;
    const ph = sample(p.h, p, this.s), he = wrap(car.heading - ph), vn = car.v * Math.sin(he) * side;
    car.x -= side * over * Math.cos(ph); car.z += side * over * Math.sin(ph);
    if (he * side > 0) car.heading = ph + he * 0.4;
    this.d -= side * over;
    if (vn > 0.8) { car.v *= Math.max(0.7, 1 - vn * 0.04); this.knock(vn); }
  }

  /** The wheels of the trailer go where the hitch pulls them. */
  private trailer(dt: number): void {
    const c = this.car, g = this.rig.box.group, hx = c.x - Math.sin(c.heading) * HITCH, hz = c.z - Math.cos(c.heading) * HITCH, a = this.axle;
    let th = Math.atan2(hx - a.x, hz - a.z);
    // it never folds up against the cab
    const fold = wrap(th - c.heading);
    if (Math.abs(fold) > 1.15) th = c.heading + Math.sign(fold) * 1.15;
    a.x = hx - Math.sin(th) * ARM; a.z = hz - Math.cos(th) * ARM;
    const s1 = Math.max(0, this.s - HITCH - ARM), y1 = sample(this.path.y, this.path, s1);
    g.position.set(hx, c.y, hz);
    g.rotation.set(-Math.atan2(c.y - y1, ARM), th, Math.max(-0.05, Math.min(0.05, c.feelLat * 0.006)));
    this.rig.box.spin(c.wheelSpin * 0.6);
    this.boxDiscs.forEach((q, i) => { const k = 0.4 - (i * (TRAILER - 1.4)) / 4; q.x = hx + Math.sin(th) * k; q.z = hz + Math.cos(th) * k; });
    void dt;
  }

  // ---- Rustam ---------------------------------------------------------------------------------------
  private race(dt: number): void {
    const r = this.rival, p = this.path, gap = r.s - this.s, limit = sectionAt(p, r.s).limit / 3.6;
    // he waits for nobody, yet he is never quite out of reach
    let want = limit * 0.88 * r.ease * (gap > 260 ? 0.8 : gap < -260 ? 1.13 : 1), lane = -LANE;
    if (r.s > this.finish) want = 0;
    let block = Infinity, bv = 0;
    for (const c of this.traffic.cars) if (c.active && c.dir > 0 && !c.fixed && Math.abs(c.d + LANE) < 2.4 && c.s > r.s && c.s - r.s < block) { block = c.s - r.s; bv = c.v; }
    if (this.s > r.s && this.s - TAIL - r.s < block && this.d < 1) { block = this.s - TAIL - r.s; bv = this.car.v; }
    if (block < 60 && bv < want) { if (this.traffic.oncomingGap(r.s) > 260 || r.d > 0.5) lane = LANE; else want = Math.min(want, Math.max(0, bv - (block < 26 ? 2 : 0))); }
    if (r.d > -LANE + 0.4 && this.s > r.s - TAIL && this.s < r.s + 8 && this.d < 0) lane = LANE;
    r.d += Math.max(-1.9 * dt, Math.min(1.9 * dt, lane - r.d));
    r.v += Math.max(-7 * dt, Math.min(1.7 * dt, want - r.v));
    r.s = Math.min(this.finish + 6, r.s + r.v * dt);
    const near = Math.abs(gap) < 620, m = this.his.mesh.group, b = this.his.box.group;
    m.visible = b.visible = near;
    if (near) {
      const o = poseAt(p, r.s, r.d, this.o);
      m.position.set(o.x, o.y, o.z); m.rotation.set(-Math.atan(o.g), o.h, 0);
      this.his.mesh.pose?.(0, r.s / 0.52, r.s / 0.52); this.his.box.spin(r.s / 0.48);
      this.hisDiscs[5].x = o.x + Math.sin(o.h) * 1.5; this.hisDiscs[5].z = o.z + Math.cos(o.h) * 1.5;
      const hx = o.x - Math.sin(o.h) * HITCH, hz = o.z - Math.cos(o.h) * HITCH, hy = o.y, q = poseAt(p, r.s - HITCH - ARM, r.d, this.o), th = Math.atan2(hx - q.x, hz - q.z);
      b.position.set(hx, hy, hz); b.rotation.set(-Math.atan2(hy - q.y, ARM), th, 0);
      for (let i = 0; i < 5; i++) { const k = 0.4 - (i * (TRAILER - 1.4)) / 4; this.hisDiscs[i].x = hx + Math.sin(th) * k; this.hisDiscs[i].z = hz + Math.cos(th) * k; }
      const hit = this.car.hitDiscs(this.hisDiscs, Math.sin(o.h) * r.v, Math.cos(o.h) * r.v);
      if (hit && hit.impact > 0.8) { r.v *= 0.7; this.knock(hit.impact); }
    }
    const ahead = this.s > r.s;
    if (ahead !== this.passed && Math.abs(gap) > 9) { this.passed = ahead; this.radioSay(ahead ? 'fu.r.3' : 'fu.r.2'); }
  }

  // ---- The gang --------------------------------------------------------------------------------------
  private raid(who: string[]): void {
    const dark = [0x17181b, 0x2a2d33, 0x3a1f22];
    who.forEach((id, i) => {
      const dims = (MODEL_DIMS as Record<string, CarDims>)[id] ?? MODEL_DIMS.cobalt, mesh = buildCar(dims, { color: dark[i % 3] });
      mesh.group.rotation.order = 'YXZ';
      this.world.scene.add(mesh.group);
      this.gang.push({ mesh, s: Math.max(20, this.s - 120 - i * 34), d: i % 2 ? -LANE : LANE, v: this.car.v + 10, hp: 100, side: i % 2 ? -1 : 1, cool: 1 + i * 2, age: 0, out: 0, half: dims.len / 2, vd: 0, discs: [0, 1, 2].map(() => ({ x: 0, z: 0, r: dims.wid / 2 })) });
    });
    this.asked = false;
    this.help.classList.remove('hidden');
    sfx.horn();
    this.goal(t('fu.gang.come'), 6);
    this.radioSay('fu.r.4', 4);
    window.setTimeout(() => this.gang[0] && this.shout(this.gang[0], 1), 1800);
  }
  private shout(b: Bandit, n = 1 + Math.floor(this.rnd() * 6)): void { this.bubbles.say(b.mesh.group, t('fu.g.' + n), 2.8, 'shout'); }
  private bandits(dt: number): void {
    const p = this.path, car = this.car, lat = car.v * Math.sin(wrap(car.heading - sample(p.h, p, this.s)));
    for (const b of [...this.gang]) {
      b.age += dt; b.cool -= dt;
      if (b.out > 0) {
        // over the edge, spinning
        b.out += dt; b.s += b.v * dt; b.v *= 1 - dt * 0.9; b.d += Math.sign(b.d + 0.01) * (b.out < 1.6 ? 5 : 0.6) * dt;
        this.stand(b, b.out * Math.max(0, 5 - b.out) * Math.sign(b.d));
        if (this.s - b.s > 200 || b.out > 9) this.drop(b);
        continue;
      }
      if (b.age > 58) { b.v = Math.max(0, b.v - 9 * dt); b.s += b.v * dt; this.stand(b, 0); if (this.s - b.s > 180) { this.drop(b); if (!this.gang.length) toast(t('fu.gang.gone'), 'info'); } continue; }
      // he drives up beside the lorry, now the cab, now the trailer, and leans on it
      const on = this.traffic.oncomingGap(b.s) < 70 && b.side > 0, goalS = this.s - (b.side > 0 ? 3 : 8) + Math.sin(b.age * 0.7) * 4, room = b.side > 0 ? this.scene.limitLeft(b.s) : this.scene.limitRight(b.s);
      const push = b.cool < 0 && Math.abs(b.s - goalS) < 9, touch = 1.25 + (b.mesh.dims.wid || 1.7) / 2;
      b.v += Math.max(-9 * dt, Math.min(6.5 * dt, car.v + (goalS - b.s) * 0.45 - b.v));
      b.v = Math.max(0, Math.min(46, b.v)); b.s += b.v * dt;
      const beside = b.s < this.s + 4.5 + b.half && b.s > this.s - TAIL - b.half;
      let to = this.d + b.side * (touch + (push ? -0.5 : 1.5));
      if (on) to = this.d - touch * 0.2 > 0 ? to : Math.min(to, room - 0.9);
      if (!beside) to = Math.max(-LANE - 0.4, Math.min(LANE, to));
      const v0 = b.vd;
      b.vd += Math.max(-7 * dt, Math.min(7 * dt, Math.max(-4.4, Math.min(4.4, (to - b.d) * 2.4)) - b.vd));
      b.d += b.vd * dt;
      const gap = (b.d - this.d) * b.side - touch;
      if (beside && gap < 0) {
        const mine = lat * b.side, his = -v0 * b.side;
        b.d = this.d + b.side * touch;
        if (mine > 0.22 && mine > his * 0.25) {
          // the lorry wins
          b.vd = b.side * (2.6 + mine * 1.5); b.hp -= 32 + mine * 14; b.cool = 2.4; b.v *= 0.93;
          sfx.crash(0.35); if (save().settings.vibrate) vibrate(50);
          if (b.hp > 0 && this.rnd() < 0.6) this.shout(b);
        } else if (b.cool < 0.1) {
          b.cool = 3 + this.rnd() * 2; b.vd = b.side * 2.4;
          car.heading += b.side * -0.018; this.hurt(2); sfx.bump(); this.seized++;
        }
      }
      // brakes in front of his nose
      if (b.s < this.s - TAIL && b.s + b.half > this.s - TAIL - 1 && Math.abs(b.d - this.d) < 1.8 && b.v - car.v > 5 && b.cool < 1) { b.hp -= 45; b.v = car.v * 0.6; b.cool = 2.5; sfx.crash(0.5); }
      // the verge is soft: a car that is pushed off the asphalt does not get far
      const edge = Math.max(b.d * b.side - room + 0.7, b.d * b.side - EL - 1.1);
      if (b.hp <= 0 || edge > 0.25) {
        b.out = 0.01; this.shoved++; sfx.crash(0.7); sfx.coin(); this.shout(b, 4 + Math.floor(this.rnd() * 3));
        toast(t('fu.gang.out') + ' +' + som(SHOVED), 'good');
        if (!this.gang.some((x) => !x.out)) { this.help.classList.add('hidden'); this.goal(t('fu.gang.done', som(SHOVED * this.shoved)), 4); }
      } else if (edge > 0) b.d -= b.side * edge;
      this.stand(b, 0);
    }
  }
  private stand(b: Bandit, yaw: number): void {
    const o = poseAt(this.path, b.s, b.d, this.o), g = b.mesh.group;
    g.position.set(o.x, o.y + (b.out ? Math.max(0, Math.sin(Math.min(1, b.out / 1.3) * Math.PI)) * 1.3 - (Math.abs(b.d) > EL + 2 ? 0.35 : 0) : 0), o.z);
    g.rotation.set(-Math.atan(o.g), o.h + yaw - Math.atan2(b.vd, Math.max(6, b.v)) * -1, b.out ? Math.sin(Math.min(1, b.out / 1.4) * Math.PI) * 0.5 : 0);
    b.mesh.pose?.(0, b.s / 0.3, b.s / 0.3);
  }
  private drop(b: Bandit): void { b.mesh.group.removeFromParent(); this.gang.splice(this.gang.indexOf(b), 1); if (!this.gang.length) this.help.classList.add('hidden'); }
  /** Once in every raid the other drivers of the road come to help. */
  private radio(): void {
    const b = this.gang.find((x) => !x.out);
    if (!b || this.asked || this.held) return;
    this.asked = true; this.help.classList.add('hidden');
    sfx.horn(); window.setTimeout(() => sfx.horn(), 350); window.setTimeout(() => sfx.horn(), 800);
    b.age = 99; for (const x of this.gang) x.cool = 5;
    this.goal(t('fu.help'), 5);
  }
  private horn(): void { if (this.held) return; sfx.horn(); if (this.flock?.onRoad && this.flock.s - this.s < 120) this.flock.time += 1.4; }

  // ---- Stops and stories --------------------------------------------------------------------------------
  /** Something happens on the way: two answers, both have their price. */
  private story(id: Card): void {
    this.held = true; this.hush(); sfx.offer();
    const done = (i: number): void => {
      if (!this.pick) return;
      this.pick = null; this.card?.remove(); this.card = null; this.held = false;
      const a = i === 0;
      if (id === 'soldier' && a) this.cargo = Math.min(100, this.cargo + 10);
      if (id === 'tyre') { if (a) this.rival.s += 70; else this.hurt(12 / this.load.frail); }
      if (id === 'melon' && a) { this.spent += 50_000; this.rival.s -= 260; }
      if (id === 'dps' && !a) this.spent += 60_000;
      if (id === 'tea') { if (a) { this.boost = 1.12; this.rival.s += 60; } else this.rival.s -= 90; }
      if (id === 'sheep' && a) this.extra += 150_000;
      toast(t(`fu.e.${id}.${i + 1}`), (id === 'tyre' || id === 'dps') && !a ? 'bad' : 'good', 5200);
    };
    this.pick = done;
    const key = (n: number): string => (hasKeys() ? `${n} · ` : '');
    this.card = h('div', { class: 'fu-card' }, h('span', { class: 'fu-pic' }, { soldier: '🪖', tyre: '🛞', melon: '🍈', dps: '👮', tea: '🥟', sheep: '🐑' }[id]), h('p', null, t(`fu.e.${id}`)), btn(key(1) + t(`fu.e.${id}.a`), () => done(0), 'btn btn-primary'), btn(key(2) + t(`fu.e.${id}.b`), () => done(1), 'btn'));
    this.el.append(this.card);
  }
  private async fill(): Promise<void> {
    this.filled = true; this.held = true; this.hush();
    const i = await ask(t('fu.fill.t'), t('fu.fill'), [{ label: `${t('fu.fill.full')} · ${som(FULL)}` }, { label: `${t('fu.fill.half')} · ${som(HALF)}` }, { label: t('fu.fill.no'), cls: 'btn btn-ghost' }], this.el);
    this.held = false;
    if (i === 2) return;
    this.fuel = i === 0 ? 100 : Math.min(100, this.fuel + 50);
    this.spent += i === 0 ? FULL : HALF;
    // Rustam fills up as well
    this.rival.s -= i === 0 ? 40 : 90;
    sfx.fuel();
  }
  private async pause(): Promise<void> {
    if (this.held || this.done) return;
    this.held = true; this.hush();
    const i = await ask(t('fu.pause'), t('fu.pause.t'), [{ label: t('fu.on') }, { label: t('fu.city'), cls: 'btn btn-ghost' }], this.el);
    this.held = false;
    if (i === 1) this.lost();
  }
  private async empty(): Promise<void> {
    this.done = true; this.hush(); sfx.lost();
    const i = await ask(t('fu.lost'), t('fu.lost.t'), [{ label: t('fu.on') }, { label: t('fu.city'), cls: 'btn btn-ghost' }], this.el);
    if (i === 1) { this.lost(); return; }
    // half of it is picked up again, and on he goes
    for (const b of [...this.gang]) this.drop(b);
    this.traffic.clearNear(this.s, 60);
    this.cargo = 55; this.done = false; this.put(this.s, -LANE);
  }
  private over(): void {
    if (this.done) return;
    this.done = true; this.hush();
    this.input.setMode('none');
    const k = Math.round(this.cargo) / 100, first = this.rival.s < this.finish, round = (n: number): number => Math.round(n / 1000) * 1000, pay = round(this.load.pay * Math.max(0.25, k)), bonus = first ? round(this.load.pay * 0.3) : 0;
    const r: Result = { load: this.load, cargo: Math.round(this.cargo), first, shoved: this.shoved, spent: this.spent, extra: this.extra, pay, bonus, sum: 0 };
    r.sum = Math.max(100_000, pay + bonus + this.shoved * SHOVED + this.extra - this.spent);
    this.end(r);
  }

  // ---- Seeing ---------------------------------------------------------------------------------------
  private sky(force: boolean): void {
    if (!force && this.time - this.skyT < 1) { this.world.sun.intensity = this.sun; return; }
    this.skyT = this.time;
    this.world.setTime((this.load.at + (this.s / this.finish) * ROADS[this.load.road].hours * 60) % 1440);
    this.sun = this.world.sun.intensity;
  }
  private sun = 1;
  private camera(dt: number): void {
    const cam = this.world.camera, c = this.car, up = cam.aspect < 1, back = up ? 23 : 21.5, hgt = up ? 9.6 : 8.2;
    if (this.snap) this.camH = c.heading;
    this.camH += wrap(c.heading - this.camH) * Math.min(1, dt * 2.6);
    const fx = Math.sin(this.camH), fz = Math.cos(this.camH), k = this.snap ? 1 : Math.min(1, dt * 9);
    this.pos.lerp(this.tmp.set(c.x - fx * back, c.y + hgt, c.z - fz * back), k);
    this.look.lerp(this.tmp.set(c.x + fx * 13, c.y + 1.2, c.z + fz * 13), k);
    this.snap = false;
    cam.position.copy(this.pos); cam.lookAt(this.look);
  }
  private show(dt: number): void {
    const H = this.hud, car = this.car;
    if (this.sayT > 0 && (this.sayT -= dt) <= 0) H.say.classList.add('hidden');
    if (this.goalT > 0 && (this.goalT -= dt) <= 0) H.goal.classList.add('hidden');
    if (this.gang.length && (this.chat -= dt) < 0) { this.chat = 5 + this.rnd() * 5; const b = this.gang[Math.floor(this.rnd() * this.gang.length)]; if (!b.out) this.shout(b, 1 + Math.floor(this.rnd() * 3)); }
    if (this.time > this.engT) {
      this.engT = this.time + 0.06;
      if (!this.on && save().settings.sound) { startEngine(false); this.on = true; }
      const g = Math.floor(car.kmh / 26);
      setEngine(Math.min(1, 0.12 + ((car.kmh - g * 26) / 26) * 0.32 + g * 0.02), car.thr, false);
    }
    if ((this.hudT -= dt) > 0) return;
    this.hudT = 0.12;
    const lim = sectionAt(this.path, this.s).limit, kmh = Math.round(car.kmh), gap = Math.round(this.s - this.rival.s), set = (e: HTMLElement, s: string): void => { if (e.textContent !== s) e.textContent = s; };
    set(H.kmh, String(kmh)); set(H.lim, String(lim)); H.kmh.parentElement!.classList.toggle('over', kmh > lim + 12);
    for (const [k, n] of [['cargo', this.cargo], ['fuel', this.fuel]] as const) { H[k].style.width = n.toFixed(0) + '%'; set(H[`${k}N`], Math.ceil(n) + '%'); H[k].closest('.fu-bar')!.classList.toggle('low', n < 25); }
    H.me.style.left = Math.min(100, (this.s / this.finish) * 100) + '%'; H.him.style.left = Math.min(100, (this.rival.s / this.finish) * 100) + '%';
    set(H.place, t(gap > 0 ? 'fu.first' : 'fu.second')); set(H.gap, (gap > 0 ? '+' : '−') + dist(Math.abs(gap)));
    H.place.parentElement!.classList.toggle('first', gap > 0);
  }

  dispose(): void {
    this.done = true;
    this.stop();
    for (const f of this.off) f();
    for (const b of [...this.gang]) this.drop(b);
    this.flock?.dispose(); this.traffic.dispose(); this.scene.dispose(); this.bubbles.dispose(); this.input.dispose(); this.world.dispose();
    this.el.remove();
  }
}
