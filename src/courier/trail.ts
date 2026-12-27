// The long road to another city, driven in one's own car (tezride/scenery.ts, path.ts, traffic.ts). A parcel lies in the boot:
// what arrives whole is paid for. Overtaking and driving close by earn something too. Whoever has had enough skips the rest.
import * as THREE from 'three';
import '../styles/controls.css';
import '../styles/tezride.css';
import '../styles/truck.css';
import '../styles/trail.css';
import '../tezride/strings';
import '../truck/strings';
import { addBeams, buildCar, type CarMesh } from '../engine/cars';
import { Input, hasKeys } from '../engine/input';
import { World, pickQuality } from '../engine/world';
import { setEngine, sfx, startEngine, stopEngine } from '../shared/audio';
import { btn, h, mulberry32, vibrate } from '../shared/dom';
import { addTable, dist, som, t, tr } from '../shared/i18n';
import { save } from '../shared/store';
import { ask, toast } from '../shared/ui';
import { Flock } from '../tezride/actors';
import { RoadCar } from '../tezride/car';
import { ROAD } from '../tezride/config';
import { locate, planRoad, poseAt, sample, sectionAt, type Feature, type Path, type Pose, type RoadPlan, type Spot } from '../tezride/path';
import { buildRoadScene, type RoadScene } from '../tezride/scenery';
import { Traffic } from '../tezride/traffic';
import type { CarSpec } from './config';
import { PLACE_NAME } from './place';
import { payFor, type Way } from './ways';

addTable({
  'tl.start': ['Yuk: {0} posilka. Butun yetsa {1}', 'Груз: {0} посылок. Довезёте целыми: {1}', '{0} parcels on board. Bring them whole: {1}'],
  'tl.pass': ['Quvib o‘tdingiz', 'Обгон', 'Overtaken'], 'tl.near': ['Qil ustida!', 'На волосок!', 'A hair’s breadth!'],
  'tl.combo': ['{0} × {1}', '{0} × {1}', '{0} × {1}'], 'tl.via': ['{0} orqali o‘tyapsiz', 'Проезжаем: {0}', 'Passing through {0}'],
  'tl.knock': ['Posilka zarb yedi: −{0}%', 'Посылкам досталось: −{0}%', 'The parcels took a knock: −{0}%'],
  'tl.skip': ['O‘tkazib yuborish', 'Пропустить', 'Skip'], 'tl.skip.t': ['Qolgan yo‘l o‘tkazib yuborilsinmi?', 'Пропустить остаток пути?', 'Skip the rest of the way?'],
  'tl.skip.s': ['Bosib o‘tgan yo‘lingiz uchun haq olasiz: {0}', 'За пройденный путь заплатят: {0}', 'You are paid for the part you drove: {0}'],
  'tl.on': ['Haydayman', 'Поеду дальше', 'Drive on'],
  'tl.there': ['{0}ga yetib keldingiz!', 'Добрались: {0}!', 'You have reached {0}!'], 'tl.whole': ['Posilkalar', 'Посылки', 'Parcels'],
  'tl.style': ['Mahorat uchun', 'За мастерство', 'For skill'], 'tl.fines': ['Jarimalar', 'Штрафы', 'Fines'], 'tl.in': ['Shaharga kirish', 'В город', 'Into the city'], 'tl.time': ['Yo‘lda', 'В пути', 'On the road'],
});

export interface Dress { spec: CarSpec; opts: NonNullable<Parameters<typeof buildCar>[1]> }
export interface Trip { pay: number; bonus: number; fines: number; whole: number; sum: number; /** the share of the way he drove */ part: number }
type Card = 'soldier' | 'melon' | 'tea' | 'sheep';

const LANE = ROAD.lane / 2, FINE = 60_000, PASS = 8000, NEAR = 20_000;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class Trail {
  readonly el = h('div', { class: 'tz-drive fu-drive tl-drive' });
  readonly world: World; readonly plan: RoadPlan; readonly path: Path; readonly car: RoadCar; readonly traffic: Traffic; readonly finish: number;
  s = 0; d = 0; time = 0; cargo = 100; bonus = 0; fines = 0; done = false;
  private held = false;
  private scene: RoadScene; private mesh: CarMesh; private input: Input; private flock: Flock | null = null;
  private rnd = mulberry32(Date.now() & 0xfffff);
  private spot: Spot = { s: 0, d: 0, i: 0 }; private o: Pose = { x: 0, y: 0, z: 0, h: 0, g: 0 };
  private cams: Feature[]; private cards: { at: number; id: Card }[]; private names: { at: number; name: string }[];
  private raf = 0; private last = 0; private running = false; private off: (() => void)[] = [];
  private look = new THREE.Vector3(); private pos = new THREE.Vector3(); private tmp = new THREE.Vector3(); private camH = 0; private snap = true;
  private hud: Record<'cargo' | 'cargoN' | 'kmh' | 'lim' | 'me' | 'goal' | 'left' | 'pop', HTMLElement>;
  private card: HTMLElement | null = null; private pick: ((i: number) => void) | null = null;
  private goalT = 0; private knockT = 0; private hudT = 0; private skyT = -9; private engT = 0; private wrongT = 0; private popT = 0; private combo = 0; private comboT = 0; private on = false; private sun = 1; private boost = 1;
  private readonly top: number; private readonly pull: number; private readonly start0: number;

  constructor(host: HTMLElement, readonly way: Way, dress: Dress, parcels: number, private end: (r: Trip) => void) {
    host.appendChild(this.el);
    const q = pickQuality(), { route } = way, spec = dress.spec, sc = (this.world = new World(this.el, q, 160, 660)).scene;
    this.plan = planRoad(route);
    const p = (this.path = this.plan.path);
    this.scene = buildRoadScene(this.plan, route, q);
    sc.add(this.scene.group);
    // on the open road even the smallest car keeps up, and the fastest one still gets round the bends
    this.top = Math.min(235, Math.max(150, spec.top)) / 3.6; this.pull = Math.min(6.8, Math.max(4.7, spec.accel));
    this.car = new RoadCar({ len: spec.len, wid: spec.wid, wheelbase: spec.len * 0.58, top: this.top, accel: this.pull, grip: Math.max(8.8, spec.grip) });
    this.mesh = buildCar({ body: spec.body, model: spec.model, len: spec.len, wid: spec.wid, hgt: spec.hgt, wheelR: spec.wheelR }, dress.opts);
    this.mesh.group.rotation.order = 'YXZ';
    sc.add(this.mesh.group);
    addBeams(this.mesh);
    if (this.mesh.beams) this.mesh.beams.visible = false;
    this.traffic = new Traffic(sc, p, q, this.rnd, { onPass: () => this.style(PASS, 'tl.pass'), onNearMiss: () => this.style(NEAR, 'tl.near'), onHonk: () => sfx.horn() }, this.plan.startS);
    this.finish = p.length - 190;
    this.traffic.spawnEnd = this.finish - 120;
    this.cams = this.plan.features.filter((f) => f.kind === 'camera');
    const sheep = this.plan.features.find((f) => f.kind === 'sheep');
    if (sheep) this.flock = new Flock(sc, p, sheep.s, this.rnd, 11);
    const deck = (['soldier', 'melon', 'tea', 'sheep'] as Card[]).sort(() => this.rnd() - 0.5), L = this.finish;
    this.cards = (L > 6000 ? [0.24, 0.52, 0.8] : L > 3600 ? [0.3, 0.68] : [0.5]).map((k, i) => ({ at: L * k, id: deck[i] }));
    this.names = p.sections.filter((s) => s.name && s.index && s.index < p.sections.length - 1).map((s) => ({ at: s.s0, name: s.name! }));

    const el = (cls: string, ...kids: (Node | string)[]): HTMLElement => h('div', { class: cls }, ...kids), i = h('i'), n = h('b', null, '100%');
    const H = (this.hud = { cargo: i, cargoN: n, kmh: h('b', null, '0'), lim: h('i', null, '70'), me: h('i', { class: 'me' }, '🚗'), goal: el('fu-goal hidden'), left: h('small'), pop: el('tl-pop') });
    this.el.append(
      el('fu-top', el('fu-way', h('small', null, tr(PLACE_NAME[route.from as keyof typeof PLACE_NAME])), el('fu-line', H.me), h('small', null, tr(PLACE_NAME[route.to as keyof typeof PLACE_NAME]))),
        btn(t('tl.skip') + ' ⏭', () => void this.skip(), 'btn tl-skip')),
      el('fu-bars', el('fu-bar cargo', h('span', null, '📦'), h('small', null, t('fu.cargo')), el('fu-track', i), n), el('fu-bar', h('span', null, '🏁'), H.left)),
      H.goal, H.pop, el('fu-speed', H.kmh, h('small', null, 'km/h'), H.lim), btn('📢', () => this.horn(), 'icon-btn fu-horn', { 'aria-label': t('fu.horn') }));
    this.input = new Input(this.el, { labels: { gas: t('tz.ctl.gas'), brake: t('tz.ctl.brake') }, onKey: (k) => {
      if (this.pick && (k === '1' || k === '2')) this.pick(Number(k) - 1);
      else if (k === 'escape' || k === 'p') void this.skip();
      else if (k === 'h') this.horn();
    } });
    this.input.setMode('drive');
    this.start0 = this.plan.startS + 26;
    this.put(this.start0, -LANE);
    this.sky(true);
    const vis = (): void => (document.hidden ? this.stop() : this.start());
    document.addEventListener('visibilitychange', vis);
    this.off.push(() => document.removeEventListener('visibilitychange', vis));
    this.goal(t('tl.start', parcels, som(payFor(way.km))), 7);
    this.start();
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
  put(s: number, d: number): void {
    const o = poseAt(this.path, s, d, this.o);
    this.car.place(o.x, o.z, o.h); this.car.stop();
    this.s = s; this.d = d; this.spot.i = Math.round(s / this.path.step); this.car.y = o.y; this.snap = true;
  }

  private tick(dt: number): void {
    if (!this.held) this.move(dt);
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
      car.assist = car.v * sample(p.k, p, this.s) * 0.84 + Math.max(-0.3, Math.min(0.3, -he * (free ? 1.8 : 0.3)));
    } else car.assist = 0;
    car.spec.top = this.top * this.boost; car.spec.accel = this.pull * this.boost;
    car.panic = inp.brake > 0.1 && car.v > 4;
    // over the line he rolls on by himself
    car.step(dt, this.done ? { steer: 0, throttle: car.v < 14 ? 0.5 : 0, brake: 0, handbrake: false } : inp);
    locate(p, car.x, car.z, this.spot.i, this.spot, 12);
    const was = this.s;
    this.s = this.spot.s; this.d = this.spot.d;
    car.y = sample(p.y, p, this.s);
    this.edge(1); this.edge(-1);
    if (this.s > p.length - 20 && car.v > 0) car.v = 0;
    if (this.s < 24 && car.v < 0) car.v = 0;
    const hit = this.traffic.collide(car, this.s);
    if (hit && hit.impact > 0.9) this.knock(hit.impact);
    if (Math.abs(he) > 1.9) { this.wrongT += dt; if (this.wrongT > 2.5) { this.wrongT = 0; toast(t('tz.hint.reset'), 'info'); this.put(this.s, -LANE); } } else this.wrongT = 0;

    if (!this.done) {
      for (const c of this.cams) if (was <= c.s && this.s > c.s && this.s - c.s < 12) {
        this.cams.splice(this.cams.indexOf(c), 1);
        if (car.kmh > sectionAt(p, c.s).limit + 25) { this.fines += FINE; sfx.flash(); toast(t('fu.fine', som(FINE)), 'bad', 3200); }
        break;
      }
      while (this.names.length && this.s > this.names[0].at) this.goal(t('tl.via', this.names.shift()!.name), 3);
      if (this.cards.length && this.s > this.cards[0].at && this.traffic.oncomingGap(this.s) > 40) this.story(this.cards.shift()!.id);
      if (this.s >= this.finish) this.arrive(1);
    }
    if (this.flock) {
      const gap = this.flock.s - this.s;
      if (gap < 230 && gap > 0) this.flock.start();
      this.flock.update(dt);
      if (this.flock.onRoad && Math.abs(gap) < 7 && Math.abs(this.flock.centre - this.d) < 6 && car.v > 3) { car.v *= 0.5; this.flock.time += 3; this.knock(5); }
    }
    this.traffic.update(dt, this.s, this.d, car.v, false);
    if (car.v < 4) for (const c of this.traffic.cars) if (c.active && !c.fixed && Math.abs(c.s - this.s) < 11 && Math.abs(c.d - this.d) < 2.4) c.d += (c.d >= this.d ? 1 : -1) * 3.4 * dt;
    if (this.combo && (this.comboT -= dt) <= 0) this.combo = 0;

    car.apply(this.mesh, dt);
    this.mesh.group.rotation.x = -Math.atan(sample(p.g, p, this.s)) * Math.cos(he);
    const beams = this.mesh.beams, tun = sample(p.tun, p, this.s);
    this.sky(false);
    this.world.sun.intensity *= 1 - 0.9 * tun;
    if (beams) { const k = Math.max(tun, this.world.night > 0.25 ? 1 : 0); beams.visible = k > 0.05; (beams.material as THREE.MeshBasicMaterial).opacity = 0.7 * k; }
    this.show(dt);
  }

  private goal(text: string, sec: number): void { this.hud.goal.textContent = text; this.hud.goal.classList.remove('hidden'); this.goalT = sec; }
  /** Money for driving well: the more in a row, the more it is worth. */
  private style(n: number, key: string): void {
    if (this.done || this.car.kmh < 70) return;
    this.combo = Math.min(5, this.combo + 1); this.comboT = 7;
    this.bonus += n * this.combo;
    const e = this.hud.pop;
    e.className = 'tl-pop'; void e.offsetWidth;
    e.replaceChildren(h('b', null, '+' + som(n * this.combo)), h('small', null, this.combo > 1 ? t('tl.combo', t(key), this.combo) : t(key)));
    e.className = 'tl-pop show'; this.popT = 1.5;
    sfx.coin();
  }
  private knock(impact: number): void {
    if (this.time < this.knockT || this.done) return;
    this.knockT = this.time + 0.9; this.combo = 0;
    const n = Math.round(Math.min(14, 1 + impact * 0.8));
    this.cargo = Math.max(20, this.cargo - n);
    if (impact > 7) { sfx.crash(Math.min(1, impact / 14)); toast(t('tl.knock', n), 'bad'); } else sfx.bump();
    if (save().settings.vibrate) vibrate(impact > 9 ? 160 : 60);
  }
  private edge(side: number): void {
    const p = this.path, car = this.car, lim = side > 0 ? this.scene.limitLeft(this.s) : this.scene.limitRight(this.s), over = this.d * side + car.spec.wid / 2 - lim;
    if (over <= 0) return;
    const ph = sample(p.h, p, this.s), he = wrap(car.heading - ph), vn = car.v * Math.sin(he) * side;
    car.x -= side * over * Math.cos(ph); car.z += side * over * Math.sin(ph);
    if (he * side > 0) car.heading = ph + he * 0.4;
    this.d -= side * over;
    if (vn > 0.8) { car.v *= Math.max(0.72, 1 - vn * 0.04); this.knock(vn); }
  }
  private horn(): void { if (this.held) return; sfx.horn(); if (this.flock?.onRoad && this.flock.s - this.s < 120) this.flock.time += 1.4; }

  private story(id: Card): void {
    this.held = true; this.hush(); sfx.offer();
    const say: Record<Card, [string, string]> = { soldier: ['🪖', ''], melon: ['🍈', ''], tea: ['🥟', ''], sheep: ['🐑', ''] };
    this.pick = (i) => {
      this.pick = null; this.card?.remove(); this.card = null; this.held = false; this.last = performance.now();
      if (i) { sfx.tap(); return; }
      if (id === 'soldier') { this.cargo = Math.min(100, this.cargo + 10); this.bonus += 50_000; }
      if (id === 'melon') { this.fines += 50_000; this.bonus += 120_000; }
      if (id === 'tea') this.boost = 1.12;
      if (id === 'sheep') this.bonus += 150_000;
      sfx.ok();
      if (id === 'soldier' || id === 'sheep') toast(t(`fu.e.${id}.1`), 'good', 4600);
    };
    const key = (n: number): string => (hasKeys() ? `${n} · ` : ''), pick = (i: number) => (): void => this.pick?.(i);
    this.card = h('div', { class: 'fu-card' }, h('span', { class: 'fu-pic' }, say[id][0]), h('p', null, t(`fu.e.${id}`)), btn(key(1) + t(`fu.e.${id}.a`), pick(0), 'btn btn-primary'), btn(key(2) + t(`fu.e.${id}.b`), pick(1), 'btn'));
    this.el.append(this.card);
  }
  private reckon(part: number): Trip {
    const round = (n: number): number => Math.round(n / 1000) * 1000, pay = round(payFor(this.way.km) * part * (this.cargo / 100)), r = { pay, bonus: this.bonus, fines: this.fines, whole: Math.round(this.cargo), part, sum: 0 };
    r.sum = Math.max(0, pay + r.bonus - r.fines);
    return r;
  }
  private async skip(): Promise<void> {
    if (this.held || this.done) return;
    this.held = true; this.hush();
    // what he has driven so far is paid for by half, as somebody else brings the rest
    const part = Math.max(0, Math.min(1, (this.s - this.start0) / (this.finish - this.start0))) * 0.5;
    const i = await ask(t('tl.skip.t'), t('tl.skip.s', som(this.reckon(part).sum)), [{ label: t('tl.on') }, { label: t('tl.skip'), cls: 'btn btn-ghost' }], this.el);
    this.held = false; this.last = performance.now();
    if (i === 1) { this.done = true; this.stop(); this.end(this.reckon(part)); }
  }
  /** Over the line: the car rolls on into the town while he reads what he has earned. */
  private arrive(part: number): void {
    this.done = true; this.input.setMode('none'); this.hush(); sfx.fanfare();
    const r = this.reckon(part), to = tr(PLACE_NAME[this.way.route.to as keyof typeof PLACE_NAME]), row = (a: string, b: string): HTMLElement => h('li', null, h('span', null, a), h('b', null, b)), m = Math.floor(this.time / 60);
    this.hud.goal.classList.add('hidden');
    this.el.append(h('div', { class: 'fu-over' }, h('div', { class: 'fu-done' }, h('h2', null, t('tl.there', to)), h('strong', { class: 'fu-sum' }, '+' + som(r.sum)),
      h('ul', null, row(`${t('tl.whole')} · ${r.whole}%`, som(r.pay)), r.bonus ? row(t('tl.style'), '+' + som(r.bonus)) : null, r.fines ? row(t('tl.fines'), '−' + som(r.fines)) : null, row(t('tl.time'), `${m}:${String(Math.floor(this.time % 60)).padStart(2, '0')}`)),
      btn(t('tl.in'), () => { this.stop(); this.end(r); }, 'btn btn-primary btn-lg'))));
  }

  private sky(force: boolean): void {
    if (!force && this.time - this.skyT < 1) { this.world.sun.intensity = this.sun; return; }
    this.skyT = this.time;
    this.world.setTime((9 * 60 + Math.min(10, this.way.route.hours) * 60 * (this.s / this.finish)) % 1440);
    this.sun = this.world.sun.intensity;
  }
  private camera(dt: number): void {
    const cam = this.world.camera, c = this.car, up = cam.aspect < 1, back = (up ? 8.6 : 7.4) + Math.min(2.4, c.v * 0.04), hgt = up ? 3.7 : 3;
    if (this.snap) this.camH = c.heading;
    this.camH += wrap(c.heading - this.camH) * Math.min(1, dt * 4.2);
    const fx = Math.sin(this.camH), fz = Math.cos(this.camH), k = this.snap ? 1 : Math.min(1, dt * 14);
    this.pos.lerp(this.tmp.set(c.x - fx * back, c.y + hgt, c.z - fz * back), k);
    this.look.lerp(this.tmp.set(c.x + fx * 9, c.y + 1.1, c.z + fz * 9), k);
    this.snap = false;
    cam.position.copy(this.pos); cam.lookAt(this.look);
  }
  private show(dt: number): void {
    const H = this.hud, car = this.car;
    if (this.goalT > 0 && (this.goalT -= dt) <= 0) H.goal.classList.add('hidden');
    if (this.popT > 0 && (this.popT -= dt) <= 0) H.pop.className = 'tl-pop';
    if (this.time > this.engT && !this.done) {
      this.engT = this.time + 0.06;
      if (!this.on && save().settings.sound) { startEngine(false); this.on = true; }
      const g = Math.floor(car.kmh / 38);
      setEngine(Math.min(1, 0.14 + ((car.kmh - g * 38) / 38) * 0.4 + g * 0.03), car.thr, false);
    }
    if ((this.hudT -= dt) > 0) return;
    this.hudT = 0.12;
    const lim = sectionAt(this.path, this.s).limit, kmh = Math.round(car.kmh), set = (e: HTMLElement, s: string): void => { if (e.textContent !== s) e.textContent = s; };
    set(H.kmh, String(kmh)); set(H.lim, String(lim)); H.kmh.parentElement!.classList.toggle('over', kmh > lim + 25);
    H.cargo.style.width = this.cargo.toFixed(0) + '%'; set(H.cargoN, Math.ceil(this.cargo) + '%'); H.cargo.closest('.fu-bar')!.classList.toggle('low', this.cargo < 45);
    H.me.style.left = Math.min(100, (this.s / this.finish) * 100) + '%'; set(H.left, dist(Math.max(0, this.finish - this.s)));
  }
  dispose(): void {
    this.done = true;
    this.stop();
    for (const f of this.off) f();
    this.flock?.dispose(); this.traffic.dispose(); this.scene.dispose(); this.input.dispose(); this.mesh.free?.(); this.world.dispose();
    this.el.remove();
  }
}
