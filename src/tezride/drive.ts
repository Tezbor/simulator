// The drive itself: one continuous road from the pickup point beside the taxi stand to the last
// passenger's door. This file runs the loop, the car, the comfort meter and the people getting
// in and out; what happens along the way is in roadEvents.ts.
import * as THREE from 'three';
import { addBeams, buildCar, type CarMesh } from '../engine/cars';
import { Input } from '../engine/input';
import { POLICE_LOOK, type PersonLook } from '../engine/people';
import type { DriveInput } from '../engine/vehicle';
import { World, pickQuality } from '../engine/world';
import { setEngine, sfx, startEngine, stopEngine } from '../shared/audio';
import { btn, h, mulberry32, vibrate } from '../shared/dom';
import { dist, t, tr } from '../shared/i18n';
import { save } from '../shared/store';
import { sheet, toast, type Sheet } from '../shared/ui';
import { Actor, Bubbles } from './actors';
import { RoadCar, specOf } from './car';
import { CITIES, COMFORT, ROAD } from './config';
import { Hud, type CardOpts } from './hud';
import { locate, planRoad, poseAt, sample, sectionAt, type Feature, type Path, type Pose, type RoadPlan, type Spot } from './path';
import type { Persona } from './people';
import { RoadEvents } from './roadEvents';
import { buildRoadScene, type RoadScene } from './scenery';
import { Traffic, type TCar } from './traffic';
import type { DriveResult, Trip } from './trip';

export type Phase = 'toPickup' | 'boarding' | 'road' | 'toDrop' | 'alighting' | 'done' | 'crashed';

export interface Target {
  kind: 'pickup' | 'drop' | 'stop' | 'metan';
  s: number;
  idx: number;
  /** a stop the trip cannot go on without */
  must: boolean;
}

export interface DriveHooks {
  onDone(r: DriveResult): void;
  onCrash(r: DriveResult): void;
  onQuit(): void;
  onHelp(host: HTMLElement, done: () => void): void;
}

const LANE = ROAD.lane / 2;
const EL = ROAD.lane + ROAD.shoulder;
const ZONE = 10;

function wrap(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const TAXI_DRIVERS: PersonLook[] = [
  { shirt: 0x5a5f66, pants: 0x23262b, skin: 0xc9956a, hair: 0x17120f, hat: 'doppi', hatColor: 0x1b1c1f },
  { shirt: 0x3a6b4a, pants: 0x2c3a52, skin: 0xd6a47a, hair: 0x17120f, hat: 'cap', hatColor: 0x2b2f36 },
  { shirt: 0xf2f2ee, pants: 0x4a4036, skin: 0xc9956a, hair: 0x17120f, hat: 'none' },
  { shirt: 0x2d4a7a, pants: 0x23262b, skin: 0xd6a47a, hair: 0x17120f, hat: 'doppi', hatColor: 0x1b1c1f },
];

export class DriveSession {
  readonly el: HTMLElement;
  world: World;
  plan: RoadPlan;
  path: Path;
  scene: RoadScene;
  car: RoadCar;
  mesh: CarMesh;
  input: Input;
  hud: Hud;
  traffic: Traffic;
  bubbles: Bubbles;
  events: RoadEvents;
  rnd: () => number;

  phase: Phase = 'toPickup';
  /** where the car is: metres along the road, metres left of the centre line */
  s = 0;
  d = 0;
  kmh = 0;
  limit = 70;
  /** seconds of driving, not counting pauses */
  time = 0;
  comfort: number;
  fines = 0;
  fineCount = 0;
  spent = 0;
  lateMin = 0;
  stopScore = 0;
  pitakScore = 0;
  safePasses = 0;
  hardBrakes = 0;
  /** loss of comfort since the last reset: the events watch it while someone sleeps */
  roughness = 0;
  /** how much harder a rough moment is felt right now */
  sensitive = 1;
  target: Target | null = null;
  auto = false;
  autoChoice = 0;
  frozen = false;
  paused = false;
  holding = true;
  riders: Actor[] = [];
  boarded: boolean[] = [];

  private pickups: Feature[];
  private drops: Feature[];
  private finalS: number;
  private spot: Spot = { s: 0, d: 0, i: 0 };
  private pose: Pose = { x: 0, y: 0, z: 0, h: 0, g: 0 };
  private pose2: Pose = { x: 0, y: 0, z: 0, h: 0, g: 0 };
  private autoIn: DriveInput = { steer: 0, throttle: 0, brake: 0, handbrake: false };
  private timers: { at: number; fn: () => void }[] = [];
  private raf = 0;
  private last = 0;
  private running = false;
  private disposed = false;
  private camH = 0;
  private camY = 0;
  private camLook = new THREE.Vector3();
  private camPos = new THREE.Vector3();
  private cine = false;
  private cinePos = new THREE.Vector3();
  private cineLook = new THREE.Vector3();
  private snapCam = true;
  private tmp = new THREE.Vector3();
  private marker: THREE.Group;
  private markerRing: THREE.Mesh;
  private markerGeo: THREE.BufferGeometry[] = [];
  private markerMat: THREE.Material[] = [];
  private pitakS = -1;
  private cabbies: Actor[] = [];
  private grabber: Actor | null = null;
  private officer: Actor | null = null;
  private kids: (Actor | null)[] = [];
  private pitakDone = false;
  private shoutAt = 0;
  private shoutN = 0;
  private skyAt = -10;
  private baseSun = 1;
  private baseHemi = 1;
  private baseEnv = 1;
  private tun = 0;
  private hudAt = 0;
  private engineAt = 0;
  private engineOn = false;
  private calm = 0;
  private praiseAt = 30;
  private sayAt = 0;
  private scrapeAt = 0;
  private stoppedFor = 0;
  private wrongFor = 0;
  private leftLaneAt = -99;
  private nearMissAt = -99;
  private wasBraking = false;
  private lossBrake = 0;
  private lossLat = 0;
  private lossSpeed = 0;
  private lossTail = 0;
  private viewW = 1;
  private viewH = 1;
  private pauseSheet: Sheet | null = null;
  private onVis: () => void;
  private onResize: () => void;
  private overtaking = false;

  constructor(host: HTMLElement, public trip: Trip, private hooks: DriveHooks) {
    this.el = h('div', { class: 'tz-drive' });
    host.appendChild(this.el);
    const quality = pickQuality();
    this.rnd = mulberry32(((Date.now() & 0xffff) * 31 + trip.passengers.length * 7) >>> 0);
    this.world = new World(this.el, quality, 150, 640);
    this.plan = planRoad(trip.route);
    this.path = this.plan.path;
    this.scene = buildRoadScene(this.plan, trip.route, quality);
    this.world.scene.add(this.scene.group);

    const c = trip.car;
    this.car = new RoadCar(specOf(c));
    this.mesh = buildCar({ body: c.body, len: c.len, wid: c.wid, hgt: c.hgt, wheelR: c.wheelR }, { color: c.color, liveWheels: true });
    this.mesh.group.rotation.order = 'YXZ';
    addBeams(this.mesh);
    this.world.scene.add(this.mesh.group);

    this.comfort = COMFORT.start + (trip.seats === 3 ? COMFORT.threeSeats : 0);
    this.pickups = this.plan.features.filter((f) => f.kind === 'pickup').sort((a, b) => (a.idx ?? 0) - (b.idx ?? 0));
    this.drops = this.plan.features.filter((f) => f.kind === 'drop').sort((a, b) => (a.idx ?? 0) - (b.idx ?? 0));
    const lastIdx = trip.passengers.some((p) => p.point === 1) ? 1 : 0;
    this.finalS = this.drops[Math.min(lastIdx, this.drops.length - 1)].s;

    this.input = new Input(this.el, {
      labels: { gas: t('tz.ctl.gas'), brake: t('tz.ctl.brake') },
      onKey: (k) => {
        if (k === 'escape' || k === 'p') this.togglePause();
        else if (this.hud.cardOpen && (k === '1' || k === '2' || k === '3')) this.hud.pick(Number(k) - 1);
      },
    });
    this.hud = new Hud(this.el, trip, () => this.togglePause());
    this.bubbles = new Bubbles(this.el);
    this.traffic = new Traffic(this.world.scene, this.path, quality, this.rnd, {
      onPass: (car) => this.onPass(car),
      onNearMiss: () => this.onNearMiss(),
      onHonk: () => sfx.horn(),
    }, this.plan.startS);
    this.traffic.spawnEnd = this.plan.enterS - 60;

    // the target marker: a beam of light over the bay
    this.marker = new THREE.Group();
    const beamGeo = new THREE.CylinderGeometry(0.55, 0.55, 16, 14, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x3d8dff, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 8;
    const ringGeo = new THREE.RingGeometry(1.7, 2.2, 28).rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfbab0e, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.markerRing = new THREE.Mesh(ringGeo, ringMat);
    this.markerRing.position.y = 0.09;
    this.marker.add(beam, this.markerRing);
    this.marker.visible = false;
    this.markerGeo.push(beamGeo, ringGeo);
    this.markerMat.push(beamMat, ringMat);
    this.world.scene.add(this.marker);

    this.buildPeople();
    this.events = new RoadEvents(this);

    // on the road, in the right-hand lane, ready to go
    this.placeCar(this.plan.startS, -LANE);
    this.boarded = trip.passengers.map(() => false);
    this.setTime(true);

    this.onVis = () => {
      if (document.hidden) this.stopLoop();
      else if (!this.disposed) this.startLoop();
    };
    document.addEventListener('visibilitychange', this.onVis);
    this.onResize = () => {
      this.viewW = this.el.clientWidth || 1;
      this.viewH = this.el.clientHeight || 1;
    };
    window.addEventListener('resize', this.onResize);
    this.onResize();
  }

  // ---- People --------------------------------------------------------------------------------------

  private facingRoad(s: number): number {
    return sample(this.path.h, this.path, s) + Math.PI / 2;
  }

  private buildPeople(): void {
    const sc = this.world.scene;
    const p = this.path;
    // passengers wait at their point
    for (const idx of [0, 1]) {
      const f = this.pickups[idx];
      if (!f) continue;
      const group = this.trip.passengers.map((x, i) => (x.point === idx ? i : -1)).filter((i) => i >= 0);
      const er = sample(p.er, p, f.s);
      group.forEach((pi, k) => {
        const pass = this.trip.passengers[pi];
        const a = new Actor(pass.persona.look, sc);
        const s = f.s + (k - (group.length - 1) / 2) * 1.35;
        a.placeOn(p, s, -(er + 1.0), 0.14, this.facingRoad(s));
        a.pose(k % 2 === 1 ? 'phone' : 'idle');
        this.riders[pi] = a;
        if (pass.persona.child) {
          const kid = new Actor({ shirt: 0xd9a441, pants: 0x2c3a52, skin: pass.persona.look.skin, hair: 0x17120f, hat: 'cap', hatColor: 0xc7201f }, sc, 0.6);
          kid.placeOn(p, s + 0.55, -(er + 1.25), 0.14, this.facingRoad(s));
          this.kids[pi] = kid;
        } else this.kids[pi] = null;
      });
    }
    // the taxi stand: cars in a row, their drivers calling out
    const pitak = this.plan.features.find((f) => f.kind === 'pitak');
    if (pitak) {
      this.pitakS = pitak.s;
      const colors = [0xf5f5f2, 0xe9e7e0, 0xf5f5f2, 0xb9bcc0, 0xf5f5f2];
      [-36, -25, -13, 1, 13].forEach((off, i) => {
        const s = pitak.s + off;
        const er = sample(p.er, p, s);
        this.traffic.addParked(s, -(er - 2.2), { color: colors[i], taxi: true }, i === 3 ? 0.05 : 0);
      });
      [-30, -8, 8].forEach((off, i) => {
        const s = pitak.s + off;
        const er = sample(p.er, p, s);
        const a = new Actor(TAXI_DRIVERS[i], sc);
        a.placeOn(p, s, -(er - 4.1), 0.02, sample(p.h, p, s) + Math.PI * 0.8);
        a.pose('wave');
        this.cabbies.push(a);
      });
      const f0 = this.pickups[0];
      if (f0) {
        const er = sample(p.er, p, f0.s);
        const g = new Actor(TAXI_DRIVERS[3], sc);
        g.placeOn(p, f0.s - 6.5, -(er + 1.2), 0.14, sample(p.h, p, f0.s) + Math.PI * 0.8);
        g.pose('wave');
        this.grabber = g;
      }
    }
    const ypx = this.plan.features.find((f) => f.kind === 'ypx');
    if (ypx) {
      const a = new Actor(POLICE_LOOK, sc);
      a.placeOn(p, ypx.s - 3, -(EL + 1.1), 0.02, sample(p.h, p, ypx.s) + Math.PI * 0.75);
      this.officer = a;
    }
  }

  get officerObj(): THREE.Object3D | null {
    return this.officer ? this.officer.obj : null;
  }

  /** Indices of passengers who are in the car. */
  aboard(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.boarded.length; i++) if (this.boarded[i]) out.push(i);
    return out;
  }

  randomAboard(): Persona | null {
    const a = this.aboard();
    if (!a.length) return null;
    return this.trip.passengers[a[Math.floor(this.rnd() * a.length)]].persona;
  }

  // ---- Small services for the events ----------------------------------------------------------------

  after(sec: number, fn: () => void): void {
    this.timers.push({ at: this.time + sec, fn });
  }

  addComfort(n: number): void {
    this.comfort = Math.max(0, Math.min(100, this.comfort + n));
    if (n < 0) this.roughness -= n;
  }

  say(who: Persona | null, text: string, ms = 3400): void {
    this.hud.say(who, text, ms);
    this.sayAt = this.time + ms / 1000 + 2.5;
  }

  /** A decision: the world stands still until it is made. */
  ask(o: CardOpts): Promise<number> {
    this.frozen = true;
    this.input.setMode('none');
    this.quietEngine();
    return this.hud.card(o).then((i) => {
      this.frozen = false;
      if (!this.holding && !this.paused) this.input.setMode('drive');
      return i;
    });
  }

  /** Fade to black, do something, fade back in. */
  cut(fn: () => void, back?: () => void): void {
    this.hud.fade(true);
    this.after(0.55, () => {
      fn();
      this.snapCam = true;
      this.after(0.35, () => {
        this.hud.fade(false);
        back?.();
      });
    });
  }

  hold(on: boolean): void {
    this.holding = on;
    if (on) {
      this.car.stop();
      this.input.setMode('none');
    } else if (!this.frozen && !this.paused) this.input.setMode('drive');
  }

  setTarget(target: Target | null): void {
    this.target = target;
    this.stoppedFor = 0;
    if (!target) {
      this.marker.visible = false;
      this.hud.setObjective(null);
      this.hud.hint(null);
      return;
    }
    const er = sample(this.path.er, this.path, target.s);
    const o = poseAt(this.path, target.s, -(er - 2.6), this.pose2);
    this.marker.position.set(o.x, o.y, o.z);
    this.marker.visible = true;
  }

  minutes(): number {
    const k = Math.max(0, Math.min(1, (this.s - this.plan.startS) / Math.max(1, this.finalS - this.plan.startS)));
    return this.trip.depart + k * this.trip.route.hours * 60 + this.lateMin;
  }

  progress(): number {
    return Math.max(0, Math.min(1, (this.s - this.plan.startS) / Math.max(1, this.finalS - this.plan.startS)));
  }

  result(finished: boolean): DriveResult {
    return {
      finished, comfort: Math.round(this.comfort), fines: this.fines, fineCount: this.fineCount, pitak: this.pitakScore, stop: this.stopScore,
      spent: this.spent, late: this.lateMin, arrive: this.minutes(), seconds: this.time, safePasses: this.safePasses, hardBrakes: this.hardBrakes,
    };
  }

  // ---- Start, stop, pause ---------------------------------------------------------------------------

  start(): void {
    this.phase = 'toPickup';
    this.setTarget({ kind: 'pickup', s: this.pickups[0].s, idx: 0, must: true });
    this.hold(false);
    toast(t('tz.go.pickup'), 'info', 3200);
    this.startLoop();
  }

  private startLoop(): void {
    if (this.running || this.disposed || document.hidden) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private stopLoop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.quietEngine();
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.world.pace.tick((now - this.last) / 1000);
    this.last = now;
    this.tick(dt, true);
    this.raf = requestAnimationFrame(this.frame);
  };

  private quietEngine(): void {
    if (this.engineOn) {
      stopEngine();
      this.engineOn = false;
    }
  }

  togglePause(): void {
    if (this.phase === 'done' || this.phase === 'crashed' || this.frozen) return;
    if (this.paused) {
      this.pauseSheet?.close();
      return;
    }
    this.paused = true;
    this.input.setMode('none');
    this.quietEngine();
    const resume = (): void => {
      this.paused = false;
      this.pauseSheet = null;
      if (!this.holding && !this.frozen) this.input.setMode('drive');
    };
    const s = sheet(
      [
        h('p', { class: 'sheet-text' }, t('tz.pause.text')),
        h(
          'div',
          { class: 'sheet-actions' },
          btn(t('tz.pause.resume'), () => s.close(), 'btn btn-primary btn-lg'),
          btn(t('tz.pause.reset'), () => {
            s.close();
            this.respawn(this.s, false);
          }, 'btn'),
          btn(t('tz.pause.help'), () => {
            s.el.remove();
            this.hooks.onHelp(this.el, () => resume());
          }, 'btn'),
          btn(t('tz.pause.quit'), () => {
            s.el.remove();
            this.hooks.onQuit();
          }, 'btn btn-ghost'),
        ),
      ],
      { title: t('tz.pause.title'), host: this.el, onClose: resume },
    );
    this.pauseSheet = s;
  }

  // ---- The car on the road --------------------------------------------------------------------------

  placeCar(s: number, d: number): void {
    const o = poseAt(this.path, s, d, this.pose);
    this.car.place(o.x, o.z, o.h);
    this.car.stop();
    this.car.y = o.y;
    this.spot.i = Math.round(s / this.path.step);
    this.spot.s = s;
    this.spot.d = d;
    this.s = s;
    this.d = d;
    this.camH = o.h;
    this.snapCam = true;
    this.wrongFor = 0;
  }

  /** Put the car back in its lane: after driving past a stop, or when it is stuck. */
  respawn(s: number, withCut = true): void {
    const to = Math.max(this.plan.startS, Math.min(this.path.length - 30, s));
    const go = (): void => {
      this.traffic.clearNear(to, 70);
      this.placeCar(to, -LANE);
    };
    if (withCut) this.cut(go);
    else go();
  }

  teleport(s: number): void {
    const to = Math.max(this.plan.startS, Math.min(this.path.length - 30, s));
    this.traffic.clearNear(to, 90);
    this.placeCar(to, -LANE);
  }

  /** For tests: everyone aboard, the car on the open road just before the city of arrival. */
  async debugToArrival(): Promise<void> {
    if (this.phase === 'done' || this.phase === 'crashed') return;
    if (this.hud.cardOpen) {
      this.hud.pick(0);
      for (let i = 0; i < 6; i++) await Promise.resolve();
    }
    this.timers.length = 0;
    this.frozen = false;
    this.cine = false;
    this.hud.show(true);
    this.hud.fade(false);
    this.pitakDone = true;
    this.trip.passengers.forEach((_, i) => {
      this.riders[i].setInside(true);
      this.kids[i]?.setInside(true);
      this.boarded[i] = true;
      this.hud.setBoarded(i, true, this.comfort);
    });
    this.phase = 'road';
    this.setTarget(null);
    this.hold(false);
    this.teleport(this.plan.enterS - 150);
    this.events.start();
    this.events.resync();
    this.setTime(true);
  }

  private setTime(force = false): void {
    if (!force && this.time - this.skyAt < 2) return;
    this.skyAt = this.time;
    this.world.setTime(this.minutes());
    this.baseSun = this.world.sun.intensity;
    this.baseHemi = this.world.hemi.intensity;
    this.baseEnv = this.world.scene.environmentIntensity;
  }

  private runTimers(): void {
    const list = this.timers;
    for (let i = 0; i < list.length; i++) {
      if (list[i].at <= this.time) {
        const fn = list[i].fn;
        list.splice(i, 1);
        i--;
        fn();
      }
    }
  }

  tick(dt: number, render: boolean): void {
    if (this.disposed) return;
    if (this.auto && this.hud.cardOpen) this.hud.pick(this.autoChoice);
    if (!this.paused && !this.frozen) {
      this.time += dt;
      this.runTimers();
      this.simulate(dt);
    }
    this.updateCamera(dt);
    this.scene.update(this.s, this.world.camera, this.world.night, this.time);
    this.bubbles.update(dt, this.world.camera, this.viewW, this.viewH);
    if (render) this.world.render();
  }

  private autopilot(): DriveInput {
    const inp = this.autoIn;
    const p = this.path;
    const v = this.car.v;
    let wantD = -LANE;
    let wantV = (this.limit - 4) / 3.6;
    // slow for bends
    const kAhead = Math.max(Math.abs(sample(p.k, p, this.s + 20)), Math.abs(sample(p.k, p, this.s + 45)), Math.abs(sample(p.k, p, this.s)));
    if (kAhead > 1e-4) wantV = Math.min(wantV, Math.sqrt(3.2 / kAhead));
    // the next limit is lower: be at it when the sign comes
    const next = sectionAt(p, this.s + 70).limit;
    if (next < this.limit) wantV = Math.min(wantV, (next - 4) / 3.6);

    const tg = this.target;
    if (tg) {
      const gap = tg.s - this.s;
      if (gap < 75 && gap > -ZONE) {
        const er = sample(p.er, p, tg.s);
        wantD = -(er - 2.6);
        wantV = Math.min(wantV, gap > 1.5 ? Math.max(1.6, Math.sqrt(2 * 2.4 * Math.max(0, gap - 1))) : 0);
      }
    }
    // a slow vehicle ahead: pass it when the other lane is empty and the line allows
    const ahead = this.traffic.aheadOf(this.s, -LANE, this.car.spec.len / 2);
    const sec = sectionAt(p, this.s);
    const open = sec.region === 'steppe' || sec.region === 'valley';
    if (this.overtaking) {
      if (!this.traffic.laneBusy(this.s, 12, 16) || this.traffic.oncomingGap(this.s) < 150) this.overtaking = false;
    } else if (open && !tg && ahead.found && ahead.gap < 34 && ahead.v < wantV * 0.8 && this.traffic.oncomingGap(this.s) > 420 && sectionAt(p, this.s + 260).region === sec.region) {
      this.overtaking = true;
    }
    if (this.overtaking) wantD = LANE;
    else if (ahead.found && ahead.gap < 10 + v * 1.4) wantV = Math.min(wantV, Math.max(0, ahead.v - (ahead.gap < 8 ? 2 : 0)));
    const fl = this.events.flock;
    if (fl && fl.time < fl.duration * 0.86) {
      const gap = fl.s - 13 - this.s;
      if (gap > -6 && gap < 150 && (fl.time >= 0 || gap < 120)) wantV = Math.min(wantV, gap > 1 ? Math.sqrt(2 * 2.6 * gap) : 0);
    }

    const ph = sample(p.h, p, this.s);
    const aim = ph + Math.max(-0.22, Math.min(0.22, (wantD - this.d) * 0.07));
    const he = wrap(aim - this.car.heading);
    inp.steer = Math.max(-1, Math.min(1, -he * 3.2));
    inp.throttle = v < wantV - 0.4 ? 1 : 0;
    inp.brake = v > wantV + 1.2 || (wantV === 0 && v > 0.05) ? 1 : 0;
    inp.handbrake = false;
    return inp;
  }

  private simulate(dt: number): void {
    const p = this.path;
    const car = this.car;
    const driving = !this.holding && (this.phase === 'toPickup' || this.phase === 'road' || this.phase === 'toDrop');
    this.input.update(dt);
    const hw = car.spec.wid / 2;

    if (driving) {
      const inp = this.auto ? this.autopilot() : this.input.drive;
      const ph = sample(p.h, p, this.s);
      const he = wrap(car.heading - ph);
      const fwd = Math.cos(he);
      car.grade = sample(p.g, p, this.s) * fwd;
      if (car.v > 1.5 && Math.abs(he) < 1.2) {
        const free = Math.abs(inp.steer) < 0.06;
        car.assist = car.v * sample(p.k, p, this.s) * 0.72 + Math.max(-0.3, Math.min(0.3, -he * (free ? 1.5 : 0.25)));
      } else car.assist = 0;

      // brake hard only when something is close ahead
      const ahead = this.traffic.aheadOf(this.s, this.d, car.spec.len / 2);
      let panic = false;
      if (ahead.found && car.v > ahead.v) {
        const closing = car.v - ahead.v;
        panic = (closing * closing) / (2 * Math.max(0.5, ahead.gap - 1.5)) > 3.4;
      }
      const fl = this.events.flock;
      if (fl && fl.onRoad) {
        const gap = fl.s - 7 - this.s;
        if (gap > 0 && (car.v * car.v) / (2 * Math.max(0.5, gap)) > 3.4) panic = true;
      }
      car.panic = panic;
      car.step(dt, inp);

      locate(p, car.x, car.z, this.spot.i, this.spot, 12);
      this.s = this.spot.s;
      this.d = this.spot.d;
      car.y = sample(p.y, p, this.s);

      // kerbs, rails, tunnel walls and ditches
      if (this.edge(1, hw) || this.edge(-1, hw)) return;
      // the end of the road and its beginning
      if (this.s > p.length - 14 && car.v > 0) car.v = 0;
      if (this.s < 10 && car.v < 0) car.v = 0;

      // other cars
      const hit = this.traffic.collide(car, this.s);
      if (hit && hit.impact > 0.8) {
        if (hit.impact > COMFORT.crash) {
          this.crash();
          return;
        }
        if (this.time > this.scrapeAt) {
          this.scrapeAt = this.time + 0.8;
          if (this.riding()) this.addComfort(-COMFORT.bump * (0.5 + hit.impact / COMFORT.crash));
          sfx.bump();
          if (save().settings.vibrate) vibrate(80);
          this.chatter('tz.say.bump');
        }
      }

      this.kmh = car.kmh;
      this.limit = sectionAt(p, this.s).limit;
      this.feel(dt, ahead.found ? ahead.gap : Infinity);
      this.objective(dt);
      if (this.phase === 'crashed') return;

      // facing the wrong way or wedged: put the car back
      if (Math.abs(he) > 1.9 && this.time > 3) {
        this.wrongFor += dt;
        if (this.wrongFor > 2.5) {
          this.wrongFor = 0;
          toast(t('tz.hint.reset'), 'info');
          this.respawn(this.s);
        }
      } else this.wrongFor = 0;
      if (this.d > 0.4) this.leftLaneAt = this.time;
    } else {
      car.assist = 0;
      car.v = 0;
      this.kmh = 0;
    }

    car.apply(this.mesh, dt);
    this.mesh.group.rotation.x = -Math.atan(sample(p.g, p, this.s)) * Math.cos(wrap(car.heading - sample(p.h, p, this.s)));
    const quiet = this.phase === 'done' || this.phase === 'crashed';
    this.traffic.update(dt, this.s, this.d, car.v, quiet);

    // people
    for (let i = 0; i < this.riders.length; i++) {
      this.riders[i]?.update(dt);
      this.kids[i]?.update(dt);
    }
    if (this.pitakS >= 0 && this.s < this.pitakS + 260) {
      for (const a of this.cabbies) a.update(dt);
      this.grabber?.update(dt);
      this.shouts();
    }
    this.officer?.update(dt);
    if (this.phase === 'road' || this.phase === 'toDrop') this.events.update(dt);

    // the tunnel is dark; evening comes on the way
    this.setTime();
    const tun = sample(p.tun, p, this.s);
    this.tun += (tun - this.tun) * Math.min(1, dt * 3);
    this.world.sun.intensity = this.baseSun * (1 - 0.9 * this.tun);
    this.world.hemi.intensity = this.baseHemi * (1 + 1.1 * this.tun); // the lamps under the roof
    this.world.scene.environmentIntensity = this.baseEnv * (1 - 0.82 * this.tun);
    const beams = this.mesh.beams;
    if (beams) {
      const on = Math.max(this.tun, this.world.night > 0.25 ? 1 : 0);
      beams.visible = on > 0.05;
      (beams.material as THREE.MeshBasicMaterial).opacity = 0.7 * on;
    }
    this.markerRing.rotation.y += dt * 1.6;

    // HUD, a few times a second for what is slow to change
    this.hud.setSpeed(this.kmh, this.limit, this.kmh > this.limit + COMFORT.speedTol);
    this.hud.setComfort(this.comfort);
    if (this.time > this.hudAt) {
      this.hudAt = this.time + 0.25;
      const k = this.progress();
      this.hud.setProgress(k, this.trip.route.km * (1 - k), this.minutes());
      const tg = this.target;
      if (tg) {
        const gap = tg.s - this.s;
        this.hud.setObjective(t('tz.obj.' + tg.kind), gap > 12 ? dist(gap) : '', false);
      }
      this.events.slow();
    }
    if (driving && this.time > this.engineAt) {
      this.engineAt = this.time + 0.06;
      const electric = this.trip.car.fuel === 'electric';
      if (!this.engineOn && save().settings.sound) {
        startEngine(electric);
        this.engineOn = true;
      }
      const gear = Math.floor(this.kmh / 38);
      setEngine(Math.min(1, 0.2 + ((this.kmh - gear * 38) / 38) * 0.45 + gear * 0.04), car.thr, electric);
    } else if (!driving) this.quietEngine();
  }

  /** Keep the car between the kerbs, rails, tunnel walls and ditches. True if the hit ended the trip. */
  private edge(side: number, hw: number): boolean {
    const p = this.path;
    const car = this.car;
    const lim = side > 0 ? this.scene.limitLeft(this.s) : this.scene.limitRight(this.s);
    const over = this.d * side + hw - lim;
    if (over <= 0) return false;
    const i = this.spot.i;
    const paved = side > 0 ? EL : p.er[i];
    const hard = lim - paved < 1.0 || p.tun[i] > 0.5;
    const ph = sample(p.h, p, this.s);
    const he = wrap(car.heading - ph);
    const vn = car.v * Math.sin(he) * side;
    car.x -= side * over * Math.cos(ph);
    car.z += side * over * Math.sin(ph);
    if (he * side > 0) car.heading = ph + he * 0.4;
    this.d -= side * over;
    if (hard) {
      if (vn > COMFORT.crash * 0.8) {
        this.crash();
        return true;
      }
      if (vn > 0.8 && this.time > this.scrapeAt) {
        this.scrapeAt = this.time + 0.8;
        car.v *= Math.max(0.6, 1 - vn * 0.06);
        if (this.riding()) this.addComfort(-COMFORT.rail * Math.max(0.4, Math.min(1.6, vn / 4)));
        sfx.bump();
        if (save().settings.vibrate) vibrate(60);
        this.chatter('tz.say.bump');
      }
    } else if (this.time > this.scrapeAt) {
      this.scrapeAt = this.time + 1.4;
      car.v *= 0.9;
      if (this.riding()) this.addComfort(-3);
    }
    return false;
  }

  /** Is anybody in the car? */
  riding(): boolean {
    for (let i = 0; i < this.boarded.length; i++) if (this.boarded[i]) return true;
    return false;
  }

  // ---- Comfort: what the passengers feel -------------------------------------------------------------

  /** A passenger remarks on the driving, but not too often. */
  private chatter(key: string): void {
    if (this.time < this.sayAt || this.hud.cardOpen) return;
    const who = this.randomAboard();
    if (!who) return;
    this.say(who, t(key + (this.rnd() < 0.5 ? '.a' : '.b')));
  }

  private feel(dt: number, gapAhead: number): void {
    const car = this.car;
    const riding = this.riding();
    const soft = 1 - this.trip.car.soft * 0.5;
    let loss = 0;
    const decel = -car.feelLong;
    if (decel > COMFORT.brake) {
      const l = (decel - COMFORT.brake) * 2.6 * dt;
      loss += l;
      this.lossBrake += l;
      if (!this.wasBraking) {
        this.wasBraking = true;
        this.hardBrakes++;
      }
    } else if (decel < 3) this.wasBraking = false;
    const lat = Math.abs(car.feelLat);
    if (lat > COMFORT.lateral) {
      const l = (lat - COMFORT.lateral) * 2.2 * dt;
      loss += l;
      this.lossLat += l;
    }
    const over = this.kmh - this.limit - COMFORT.speedTol;
    if (over > 0) {
      const l = Math.min(3, over / 8 + 0.4) * dt;
      loss += l;
      this.lossSpeed += l;
    }
    if (gapAhead < Infinity && car.v > 8 && gapAhead / car.v < COMFORT.tailgateSec) {
      loss += 2 * dt;
      this.lossTail += 2 * dt;
    }
    // wheels off the asphalt
    const er = sample(this.path.er, this.path, this.s);
    const hw = car.spec.wid / 2;
    if ((this.d + hw > EL + 0.35 || -this.d + hw > er + 0.35) && car.v > 4) {
      loss += 2.5 * dt;
      car.v -= 2.2 * dt;
    }
    if (!riding) {
      this.lossBrake = this.lossLat = this.lossSpeed = this.lossTail = 0;
      return;
    }
    loss *= soft * this.sensitive;
    if (loss > 0) {
      this.comfort = Math.max(0, this.comfort - loss);
      this.roughness += loss;
      this.calm = 0;
    } else {
      this.calm += dt;
      if (this.calm > 2 && this.kmh > 25) this.comfort = Math.min(100, this.comfort + COMFORT.regain * dt);
    }
    if (this.lossBrake > 1.6) {
      this.lossBrake = 0;
      this.chatter('tz.say.brake');
    } else if (this.lossLat > 2.2) {
      this.lossLat = 0;
      this.chatter('tz.say.swerve');
    } else if (this.lossSpeed > 3) {
      this.lossSpeed = 0;
      this.chatter('tz.say.speed');
    } else if (this.lossTail > 2.5) {
      this.lossTail = 0;
      this.chatter('tz.say.tail');
    }
    if (this.calm > this.praiseAt && this.comfort > 84 && this.phase === 'road') {
      this.praiseAt = this.calm + 55;
      this.chatter('tz.say.good');
    }
    if (this.calm < 1) this.praiseAt = 30;
  }

  private onPass(car: TCar): void {
    if (this.phase !== 'road' && this.phase !== 'toDrop') return;
    if (this.time - this.leftLaneAt > 5 || this.time - this.nearMissAt < 7) return;
    this.safePasses++;
    if (this.riding()) this.addComfort(car.kind === 'tractor' ? 2 : 1.2);
    if (this.safePasses <= 2) toast(t('tz.pass.good'), 'good', 1800);
  }

  private onNearMiss(): void {
    if (this.time - this.nearMissAt < 2) return;
    this.nearMissAt = this.time;
    if (this.riding()) {
      this.addComfort(-COMFORT.nearMiss);
      this.sayAt = 0;
      this.chatter('tz.say.near');
    }
    if (save().settings.vibrate) vibrate([40, 40, 40]);
  }

  // ---- Stops: pickup, drop-off and the stops passengers ask for ----------------------------------------

  private objective(dt: number): void {
    // the arrival city: time to find the drop-off point
    if (this.phase === 'road' && this.s > this.plan.enterS - 40) {
      this.phase = 'toDrop';
      this.setTarget({ kind: 'drop', s: this.drops[0].s, idx: 0, must: true });
      toast(t('tz.go.drop', tr(CITIES[this.trip.route.to].name)), 'good', 3000);
    }
    const tg = this.target;
    if (!tg) return;
    const gap = tg.s - this.s;
    if (gap < -(ZONE + 24)) {
      if (tg.must) {
        toast(t('tz.hint.missed'), 'info', 2600);
        this.respawn(tg.s - 52);
      } else {
        this.setTarget(null);
        this.events.onMissed(tg);
      }
      return;
    }
    if (Math.abs(gap) < 70) {
      const inBay = this.d < -(EL - 0.6);
      const inZone = Math.abs(gap) < ZONE;
      if (inZone && Math.abs(this.car.v) < 0.35) {
        this.stoppedFor += dt;
        // in the bay at once; in the lane after a patient moment, so nobody is stuck
        if ((inBay && this.stoppedFor > 0.25) || (this.d < -0.6 && this.stoppedFor > 2.6)) {
          this.setTarget(null);
          sfx.ok();
          this.arrive(tg);
          return;
        }
      } else this.stoppedFor = 0;
      this.hud.hint(inZone ? (inBay ? t('tz.hint.stop') : t('tz.hint.right')) : gap > 0 ? t('tz.hint.bay') : t('tz.hint.stop'));
    } else this.hud.hint(null);
  }

  private arrive(tg: Target): void {
    if (tg.kind === 'pickup') this.boardAt(tg.idx);
    else if (tg.kind === 'drop') this.dropAt(tg.idx);
    else this.events.onStopped(tg);
  }

  private setCine(): void {
    const c = this.car;
    const fx = c.fx, fz = c.fz;
    const nx = Math.cos(c.heading), nz = -Math.sin(c.heading);
    const wide = this.world.camera.aspect < 1 ? 1.35 : 1;
    this.cinePos.set(c.x + fx * 6.4 * wide + nx * 4.6 * wide, c.y + 2.5 * wide, c.z + fz * 6.4 * wide + nz * 4.6 * wide);
    this.cineLook.set(c.x - nx * 2.6 - fx * 0.5, c.y + 1.0, c.z - nz * 2.6 - fz * 0.5);
    this.cine = true;
    this.hud.show(false);
  }

  private endCine(): void {
    this.cine = false;
    this.hud.show(true);
  }

  private door(k: number, out: Pose): Pose {
    const c = this.car;
    const nx = Math.cos(c.heading), nz = -Math.sin(c.heading);
    const side = c.spec.wid / 2 + 0.45;
    const along = k % 2 === 0 ? 0.45 : -0.75;
    out.x = c.x - nx * side + c.fx * along;
    out.z = c.z - nz * side + c.fz * along;
    out.y = c.y;
    return out;
  }

  private groupAt(idx: number): number[] {
    const out: number[] = [];
    this.trip.passengers.forEach((p, i) => {
      if (p.point === idx) out.push(i);
    });
    return out;
  }

  private boardAt(idx: number): void {
    this.phase = 'boarding';
    this.hold(true);
    this.setCine();
    const group = this.groupAt(idx);
    const go = (): void => {
      group.forEach((pi, k) => {
        this.after(0.4 + k * 0.85, () => {
          const a = this.riders[pi];
          const o = this.door(k, this.pose2);
          a.pose('idle');
          a.walkTo(o.x, o.z, 1.8, () => {
            a.vanish(true);
            sfx.door();
            this.boarded[pi] = true;
            this.hud.setBoarded(pi, true, this.comfort);
          }, o.y + 0.02);
          const kid = this.kids[pi];
          if (kid) kid.walkTo(o.x - this.car.fx * 0.6, o.z - this.car.fz * 0.6, 1.9, () => kid.vanish(true), o.y + 0.02);
        });
      });
      const check = (): void => {
        if (group.every((pi) => this.boarded[pi])) this.after(0.9, () => this.afterBoard(idx));
        else this.after(0.3, check);
      };
      this.after(1.2, check);
    };
    const first = this.riders[group[0]];
    if (idx === 0 && this.grabber && !this.pitakDone) this.pitakScene(first, group[0], go);
    else {
      if (first) this.bubbles.say(first.obj, t('tz.board.hello'), 2.2);
      go();
    }
  }

  /** A taxi driver tries to win the passenger over. How the driver answers is the player's choice. */
  private pitakScene(first: Actor, pi: number, go: () => void): void {
    this.pitakDone = true;
    const g = this.grabber!;
    const city = tr(CITIES[this.trip.route.to].name);
    const who = this.trip.passengers[pi].persona;
    g.pose('idle');
    g.walkTo(first.x - this.car.fx * 1.3, first.z - this.car.fz * 1.3, 2.2, () => {
      g.face(first.x, first.z);
      g.pose('wave');
    });
    this.bubbles.say(g.obj, t('tz.pitak.grab', city), 3.2, 'shout');
    this.after(2.0, () => this.bubbles.say(first.obj, t('tz.pitak.pax'), 2.8));
    this.after(3.9, () => this.bubbles.say(g.obj, t('tz.pitak.grab2'), 2.6, 'shout'));
    this.after(5.6, () => {
      void this.ask({
        kicker: t('tz.pitak.k'),
        text: t('tz.pitak.q', who.name),
        options: [
          { label: t('tz.pitak.o.calm'), cls: 'btn-primary' },
          { label: t('tz.pitak.o.joke') },
          { label: t('tz.pitak.o.snap') },
        ],
      }).then((i) => {
        if (i === 0) {
          this.pitakScore = 1;
          this.addComfort(2);
          this.bubbles.say(g.obj, t('tz.pitak.r.calm'), 2.6);
        } else if (i === 1) {
          this.pitakScore = 2;
          this.addComfort(3);
          this.bubbles.say(g.obj, t('tz.pitak.r.joke'), 2.6);
          sfx.ok();
        } else {
          this.pitakScore = -1;
          this.addComfort(-6);
          g.pose('idle');
          this.bubbles.say(g.obj, t('tz.pitak.r.snap'), 2.6);
          this.after(1.0, () => this.bubbles.say(first.obj, t('tz.pitak.r.pax'), 2.4));
          sfx.bad();
        }
        this.after(i === 2 ? 2.6 : 1.7, go);
      });
    });
  }

  private afterBoard(idx: number): void {
    this.endCine();
    const next = idx + 1;
    if (this.pickups[next] && this.groupAt(next).length) {
      this.phase = 'toPickup';
      this.setTarget({ kind: 'pickup', s: this.pickups[next].s, idx: next, must: true });
      this.hold(false);
      toast(t('tz.go.pickup2'), 'info', 2600);
    } else {
      this.phase = 'road';
      this.hold(false);
      toast(t('tz.go.road'), 'good', 2600);
      this.events.start();
    }
  }

  private dropAt(idx: number): void {
    this.phase = 'alighting';
    this.hold(true);
    this.setCine();
    const f = this.drops[idx];
    const group = this.groupAt(idx);
    const er = sample(this.path.er, this.path, f.s);
    group.forEach((pi, k) => {
      this.after(0.5 + k * 0.8, () => {
        const a = this.riders[pi];
        const o = this.door(k, this.pose2);
        a.place(o.x, o.y + 0.02, o.z);
        a.setInside(false);
        a.pose('idle');
        sfx.door();
        this.boarded[pi] = false;
        this.hud.setBoarded(pi, false, this.comfort);
        const to = poseAt(this.path, this.s + 1.5 + (k - (group.length - 1) / 2) * 1.5, -(er + 1.1), this.pose);
        a.walkTo(to.x, to.z, 1.6, () => {
          a.face(this.car.x, this.car.z);
          a.pose('wave');
          this.bubbles.say(a.obj, t('tz.bye.' + (k % 3)), 2.6);
        }, to.y + 0.14);
        const kid = this.kids[pi];
        if (kid) {
          kid.place(o.x, o.y + 0.02, o.z);
          kid.setInside(false);
          kid.walkTo(to.x + this.car.fx * 0.7, to.z + this.car.fz * 0.7, 1.7, () => kid.pose('wave'), to.y + 0.14);
        }
      });
    });
    this.after(0.5 + group.length * 0.8 + 3.2, () => this.afterDrop(idx));
  }

  private afterDrop(idx: number): void {
    const next = idx + 1;
    if (this.drops[next] && this.groupAt(next).length) {
      this.endCine();
      this.phase = 'toDrop';
      this.setTarget({ kind: 'drop', s: this.drops[next].s, idx: next, must: true });
      this.hold(false);
      toast(t('tz.go.drop2'), 'info', 2600);
      return;
    }
    this.phase = 'done';
    sfx.fanfare();
    this.after(0.5, () => this.hud.fade(true));
    this.after(1.2, () => this.hooks.onDone(this.result(true)));
  }

  private crash(): void {
    if (this.phase === 'crashed' || this.phase === 'done') return;
    this.phase = 'crashed';
    this.hold(true);
    this.quietEngine();
    this.setTarget(null);
    sfx.crash(1);
    if (save().settings.vibrate) vibrate([120, 60, 120]);
    this.hud.flash();
    this.comfort = Math.min(this.comfort, 10);
    this.after(0.9, () => this.hud.fade(true));
    this.after(1.7, () => this.hooks.onCrash(this.result(false)));
  }

  private shouts(): void {
    if (this.phase !== 'toPickup' || this.time < this.shoutAt) return;
    const gap = this.pitakS - this.s;
    if (gap > 120 || gap < -70) return;
    this.shoutAt = this.time + 1.1 + this.rnd() * 0.7;
    const city = tr(CITIES[this.trip.route.to].name);
    const n = this.shoutN++;
    const who = n % 4 === 3 && this.grabber ? this.grabber : this.cabbies[n % this.cabbies.length];
    if (who) this.bubbles.say(who.obj, t('tz.pitak.s' + (n % 5), city), 2.3, 'shout');
  }

  // ---- Camera ----------------------------------------------------------------------------------------

  private updateCamera(dt: number): void {
    const cam = this.world.camera;
    const c = this.car;
    if (this.cine) {
      const k = Math.min(1, dt * 2.6);
      this.camPos.lerp(this.cinePos, k);
      this.camLook.lerp(this.cineLook, k);
      cam.position.copy(this.camPos);
      cam.lookAt(this.camLook);
      return;
    }
    const portrait = cam.aspect < 1;
    const back = portrait ? 9.2 : 7.6;
    const up = portrait ? 4.3 : 3.1;
    if (this.snapCam) {
      this.camH = c.heading;
      this.camY = c.y;
    }
    this.camH += wrap(c.heading - this.camH) * Math.min(1, dt * 3.4);
    this.camY += (c.y - this.camY) * Math.min(1, dt * 5);
    const fx = Math.sin(this.camH), fz = Math.cos(this.camH);
    this.tmp.set(c.x - fx * back, this.camY + up, c.z - fz * back);
    if (this.snapCam) this.camPos.copy(this.tmp);
    else this.camPos.lerp(this.tmp, Math.min(1, dt * 9));
    this.tmp.set(c.x + fx * 9, this.camY + 1.1, c.z + fz * 9);
    if (this.snapCam) this.camLook.copy(this.tmp);
    else this.camLook.lerp(this.tmp, Math.min(1, dt * 9));
    this.snapCam = false;
    cam.position.copy(this.camPos);
    cam.lookAt(this.camLook);
  }

  // ---- For tests and for the curious -------------------------------------------------------------------

  /** Run the game for `seconds` without waiting for the screen: used by `window.__tz`. */
  async advance(seconds: number): Promise<void> {
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n && !this.disposed; i++) {
      this.tick(1 / 60, false);
      if (this.hud.cardOpen || this.frozen || i % 240 === 0) {
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      }
      if (this.phase === 'done' || this.phase === 'crashed') {
        if (!this.timers.length) break;
      }
    }
    if (!this.disposed) this.tick(0.001, true);
  }

  relabel(): void {
    this.hud.relabel();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();
    document.removeEventListener('visibilitychange', this.onVis);
    window.removeEventListener('resize', this.onResize);
    this.pauseSheet?.el.remove();
    this.events.dispose();
    this.traffic.dispose();
    for (const a of this.riders) a?.dispose();
    for (const a of this.kids) a?.dispose();
    for (const a of this.cabbies) a.dispose();
    this.grabber?.dispose();
    this.officer?.dispose();
    this.mesh.group.removeFromParent();
    const beams = this.mesh.beams;
    if (beams) {
      beams.geometry.dispose();
      (beams.material as THREE.Material).dispose();
    }
    for (const g of this.markerGeo) g.dispose();
    for (const m of this.markerMat) m.dispose();
    this.scene.dispose();
    this.bubbles.dispose();
    this.hud.dispose();
    this.input.dispose();
    this.world.dispose();
    this.el.remove();
  }
}
