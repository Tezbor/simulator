// The courier's day: one object that owns the 3D world, the car, the clock and the rules, and
// hands the rest (work, places, police, walking) to its helpers.
import type { Place as Town } from '../../server/src/wire';
import * as THREE from 'three';
import { btn, h, svg, vibrate } from '../shared/dom';
import { som, t, tr } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { audioOut, sfx, speak, startCar, stopEngine, stopSiren } from '../shared/audio';
import { openSetup } from '../shared/setup';
import type { CheatId } from '../shared/cheats';
import { StreetSound, crashSound, hornSound, kerbSound, prepareCrashes, type CarSound, type CarState } from '../shared/carsound';
import { ICON, ask, sheet, toast, type Sheet, type SheetOpts } from '../shared/ui';
import { getLang } from '../shared/i18n';
import { buildCar, type CarMesh } from '../engine/cars';
import { Input, hasKeys } from '../engine/input';
import { Car, type Bang } from '../engine/dynamics';
import { Fx } from '../engine/fx';
import { NightLights, type LitCar } from '../engine/nightlights';
import { insideSolid, type Solid } from '../engine/solid';
import type { DriveInput } from '../engine/vehicle';
import { World, pickQuality, type Quality } from '../engine/world';
import { City, type Located, type Node as Crossing, type Poi, type Pose, type Segment } from './city';
import { CURB_H, buildCityMesh, type CityMesh } from './citymesh';
import { FINES, KNOCK_REST, RELIABILITY, RULES, SHIFT, SIGNALS, STREET, carById, knockCost, type CarSpec } from './config';
import { Hud, type Action } from './hud';
import { planRoute, walkRoute, type NavTarget, type Route } from './nav';
import { BigMap } from './bigmap';
import { Traffic, type AiCar, type Obstacle } from './traffic';
import { Peds, type Ped } from './peds';
import { Services } from './services';
import { Brawl } from './brawl';
import { pauseText } from '../shared/donate';
import { Temper } from './temper';
import { Throwing } from './throwing';
import { Party } from './party';
import { Biz } from './biz';
import { carryFor } from '../engine/box';
import { Horn } from './horn';
import { Nitro } from './nitro';
import type { Guest } from './together';
import { Dizzy } from './dizzy';
import { KEYS } from './strings.play';
import { Mouth } from './mouth';
import type { Place } from '../life/actors';
import type { HomeId } from '../life/data';
import { ROOMS, type SetId } from '../life/rooms';
import { Stage, type SetOf } from '../life/stage';
import { setOf, visit } from '../life/visit';
import { COURIER_LOOK, VEST, animatePerson, buildPerson, type Person, type PersonLook } from '../engine/people';
import type { Tune } from '../engine/cars';
import { dress, gain, tuneOf } from './parts';
import { levelOf } from './levels';
import { LevelSign } from './sign';
import { onGift } from '../shared/friends';
import { hurry } from '../talk/talk';
import { Calls } from './calls';
import { Street } from './street';
import { Jobs } from './jobs';
import { Places } from './places';
import { Forecourts } from './forecourt';
import { Foot } from './onfoot';
import { Garage } from './garage';
import type { Outing } from './derby';
import { Online } from './online';
import { Kings } from './kings';
import { HALL } from './airfield';
import { SURF } from '../engine/surface';
import { Snow, winter } from '../engine/snow';
import { strobes } from '../engine/tuning';
import { LIVE, reached } from '../shared/count';
import { Progress, dayKey, type Sight } from './progress';
import { Repair } from './repair';
import { Station } from './station';
import { Wreck } from './wreck';
import { Works } from './works';
import { Freight } from './freight';
import type { Load } from '../truck/loads';
import type { Sky } from './sky';
import { Taken } from './taken';
import './strings';
import './strings.free';
import './strings.door';
import './strings.flats';

export type Mode = 'menu' | 'drive' | 'foot' | 'fly' | 'scene' | 'stage' | 'call' | 'race';

export interface Stats {
  jobs: number;
  tips: number;
  /** from his own Depo+ points */
  biz: number;
  fines: number;
  fuel: number;
  food: number;
  repair: number;
  other: number;
  family: number;
  delivered: number;
  failed: number;
  onTime: number;
  km: number;
  kind: number;
  violations: number;
  /** so‘m from daily goals, medals, sights found and punctual deliveries in a row */
  bonus: number;
  /** so‘m for so many parcels altogether: once, not every day */
  miles: number;
  /** stops in a row that were in time */
  run: number;
  /** how often an inspector has turned a blind eye today, and how often a camera has */
  mercies: number;
  shots: number;
  /** turns at a crossing made with the indicator on, and without */
  signals: number;
  noSignal: number;
}

export type MoneyKind = 'jobs' | 'tips' | 'bonus' | 'miles' | 'biz' | 'fines' | 'fuel' | 'food' | 'repair' | 'family' | 'other';

/** The story takes over what the garage does between shifts. */
export interface Lead {
  /** a shift is over */
  dayOver: () => void;
  /** the player wants to leave */
  leave: () => void;
  /** every moment behind the wheel or on foot */
  tick?: (dt: number) => void;
  /** things to do that only the story knows */
  actions?: (out: Action[]) => void;
  /** a film or a scene of its own is on, with its own way out */
  films?: () => boolean;
}

export interface Target extends NavTarget {
  label: string;
  /** how close counts as there */
  r: number;
  /** a private errand: the working day waits for it */
  aside?: boolean;
  /** a place he has marked on the map himself */
  pin?: boolean;
}

/** The lamps a car model may carry besides its headlights. */
interface Lamps { indL?: THREE.Object3D; indR?: THREE.Object3D; brake?: THREE.Object3D }
/** What the sights are called when the city does not name them itself. */
/** how near a sight counts as having seen it, metres */
const SIGHT_R = 70;
/** an angle brought into -π…π */
function angle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const freshStats = (): Stats => ({ jobs: 0, tips: 0, biz: 0, fines: 0, fuel: 0, food: 0, repair: 0, other: 0, family: 0, delivered: 0, failed: 0, onTime: 0, km: 0, kind: 0, violations: 0, bonus: 0, miles: 0, run: 0, mercies: 0, shots: 0, signals: 0, noSignal: 0 });

export class Game {
  el: HTMLElement;
  view: HTMLElement;
  world: World;
  city = new City();
  mesh: CityMesh;
  input: Input;
  hud: Hud;
  traffic: Traffic;
  peds: Peds;
  services: Services;
  /** fists, feet and things that fly */
  brawl: Brawl;
  temper: Temper;
  horn: Horn;
  nitro!: Nitro;
  private dizzy: Dizzy;
  /** a parcel on its way through the air */
  throwing: Throwing;
  /** songs, dances and what else the wheel offers */
  party: Party;
  /** Depo+ points of his own */
  biz: Biz;
  /** who has the word in the street */
  mouth: Mouth;
  street: Street;
  calls: Calls;
  /** missions, and what is paid off for a car: loaded when the city stands */
  works: Works;
  /** the long lorry; not in the story */
  freight: Freight | null = null;
  /** down the highway with that load (index.ts) */
  haul?: (load: Load, cargo: number) => void;
  /** when the car or the driver has had enough */
  wreck: Wreck;
  /** somebody else's car, and the lock on his own */
  taken!: Taken;
  repair: Repair;
  station: Station;
  /** a room that is shown in place of the city */
  stage: Stage | null = null;
  /** the city as a stage for people with something to say */
  place!: Place;
  jobs: Jobs;
  places: Places;
  foot: Foot;
  garage: Garage;
  /** the other players; null in the story and without a server */
  online: Online | null = null;
  prog: Progress;
  map: BigMap;
  /** the sights of the city, named in the player's language */
  sights: Sight[] = [];
  quality: Quality;

  spec!: CarSpec;
  car!: Car;
  carMesh!: CarMesh;

  mode: Mode = 'menu';
  blocking = 0;
  time = 0;
  clock = SHIFT.startMin;
  /** 1 is real time; less slows everything down but the camera of a film */
  tempo = 1;
  /** seconds the last picture took by the clock on the wall */
  real = 0;
  /** a film drives the car and says what is to be heard */
  playing: CarState | null = null;
  /** game minutes per second: the story's days are shorter */
  pace: number = SHIFT.minPerSec;
  /** how many times more parcels an address gets: short days pay like long ones */
  load = 1;
  damage = 0;
  energy = 100;
  health = 100;
  strikes = 0;
  st: Stats = freshStats();
  target: Target | null = null;
  route: Route | null = null;
  /** where the car has been, for whoever follows it */
  trail: { x: number; z: number }[] = [];
  obstacles: Obstacle[] = [];
  yards!: Forecourts;
  private yardCars: AiCar[] = [];
  /** scenes (a filling station queue, a traffic stop) move the camera themselves */
  camScene: ((dt: number) => void) | null = null;
  camYaw = 0;
  /** AI-80 knocks, AI-95 pulls a little better */
  octane = 1;
  /** the turn indicator: -1 left, 1 right, 0 off */
  ind: -1 | 0 | 1 = 0;
  private waits: { t: number; r: () => void }[] = [];
  /** smoke, sparks, broken glass and rubber on the road */
  fume: Fx;
  lights: NightLights;
  private mine = { x: 0, z: 0, heading: 0, len: 4, wid: 1.7 };
  private lit: LitCar[] = [];
  sound: CarSound | null = null;
  private town: StreetSound | null = null;
  private passing: Parameters<StreetSound['update']>[1] = [];
  /** the picture shakes after a hit */
  private shake = 0;
  private scrapeT = 0;
  private bangT = 0;
  private wasSoft = false;
  /** 0 behind the car, 1 further back, 2 from the bonnet */
  camView = 0;
  private camKmh = 0;
  private camPush = 0;
  fumeSky = new THREE.Color();
  private fumeSun = new THREE.Color();

  private raf = 0;
  private last = 0;
  private poseNow: Pose = { x: 0, z: 0, tx: 0, tz: 1 };
  private boxes: Solid[] = [];
  private camBoxes: Solid[] = [];
  private drv: DriveInput = { steer: 0, throttle: 0, brake: 0, handbrake: false };
  private fx = h('div', { class: 'fx' });
  private beacon: THREE.Mesh;
  private ring: THREE.Mesh;
  slow = 0;
  private navT = 0;
  private dayT = 0;
  private actT = 0;
  private acts: Action[] = [];
  private viewKey = -1;
  private stillT = 0;
  private blips: { x: number; z: number; col: string }[] = [];
  private mute: Record<string, number> = {};
  /** when the player drove through a red light lately */
  private reds: number[] = [];
  private wrongT = 0;
  private paveT = 0;
  private lastSeg: Segment | null = null;
  private inNode = false;
  private crashMute = 0;
  private saidTurn = '';
  private menuAng = 0;
  private offVis: () => void;
  private persistT = 0;
  private tired = 0;
  /** all four blinkers, until he switches them off himself */
  private haz = false;
  /** what a secret word has done to this shift */
  lucky = { lion: false, friend: false, turbo: false };
  private indT = 0;
  private indLit = false;
  private indHead = 0;
  private indAge = 0;
  /** the crossing the car is in: the street it came from, its heading then, and the indicator shown */
  private nodeFrom: Segment | null = null;
  private nodeHead = 0;
  private nodeSig = 0;
  private hintSide = 0;

  /** to another city, into a friend's company there if there is one (index.ts) */
  /** To another city; `drive`: down the long road, with parcels in the boot. */
  travel: ((to: Town, room?: string, drive?: boolean) => void) | null = null;

  constructor(private root: HTMLElement, public exit: () => void, public lead: Lead | null = null) {
    this.quality = pickQuality();
    this.view = h('div', { class: 'c-view' });
    this.el = h('div', { class: 'courier game-ui' }, this.view, this.fx, this.skipB);
    root.appendChild(this.el);
    this.world = new World(this.view, this.quality, this.quality === 'low' ? 120 : 170, this.quality === 'low' ? 420 : 620);
    this.mesh = buildCityMesh(this.city, this.quality);
    this.world.scene.add(this.mesh.group);
    { const a = this.city.airport; SURF.uRoof.value.set(a.x - HALL.x - 2, a.z + HALL.z0 - 4, a.x + HALL.x + 2, a.z + HALL.z1 + 2); }
    if (winter()) this.snow = new Snow(this.world.scene, this.quality === 'low');
    this.fume = new Fx(this.world.scene, this.quality === 'low');
    this.lights = new NightLights(this.world.scene, this.quality === 'low');
    this.world.followFocus = true;

    const bm = new THREE.MeshBasicMaterial({ color: 0xed1f2b, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 60, 14, 1, true), bm);
    this.beacon.visible = false;
    this.beacon.renderOrder = 4;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xed1f2b, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
    this.ring.visible = false;
    this.ring.renderOrder = 4;
    this.world.scene.add(this.beacon, this.ring);

    this.hud = new Hud(this.el, this.city, { menu: () => this.askLeave(), phone: () => this.jobs.openPhone(), map: () => this.map.open(), view: () => this.nextView(), signal: (side) => this.signal(side), horn: () => this.horn.toot(), hazard: () => this.hazard() });
    this.input = new Input(this.el, {
      onKey: (k) => this.key(k), labels: { gas: t('c.gas'), brake: t('c.brake') }, hand: t('c.hand'),
      onTap: (k) => { if (this.hall && k === 'hit') this.hall.hit(); else if (k === 'dance') { if (this.mode === 'stage') this.danceHere?.(); else this.party.toggle(); } else if (!this.party.choosing) this.brawl.tap(k); }, taps: { dance: t('c.tap.dance'), jump: t('c.tap.jump'), hit: t('c.tap.hit'), grab: t('c.tap.grab'), throw: t('c.tap.throw'), shout: t('c.tap.shout') },
    });

    this.city.moveHome(save().courier.home.home);
    const home = this.city.home;
    this.sign = new LevelSign(this.world.scene);
    this.offGift = onGift((n) => { this.pay(n, 'bonus', true); if (this.mode === 'menu') this.garage.refresh(); });
    this.setCar(save().courier.car);
    this.parkAt(home);
    this.mesh.fill(this.car.x, this.car.z);
    this.traffic = new Traffic(this.world.scene, this.city, this.quality, this.car.x, this.car.z);
    this.traffic.onSmash = (x, z, k) => {
      const d = Math.hypot(x - this.car.x, z - this.car.z);
      if (d < 60) crashSound((k / 15) * (12 / (12 + d)), this.pan(x, z));
      this.fume.sparks(x, 0.5, z, 0, 0, 0, 0, 8);
    };
    this.peds = new Peds(this.world.scene, this.city, this.quality, this.car.x, this.car.z);
    this.services = new Services(this);
    this.jobs = new Jobs(this);
    this.places = new Places(this);
    this.yards = new Forecourts(this.city, this.world.scene);
    this.foot = new Foot(this);
    this.place = { scene: this.world.scene, camera: this.world.camera, ground: (x, z) => this.city.heightAt(x, z, CURB_H), zoom: (k) => this.world.zoom(k) };
    this.street = new Street(this);
    this.calls = new Calls(this);
    this.mouth = new Mouth(this);
    this.brawl = new Brawl(this);
    this.temper = new Temper(this);
    this.horn = new Horn(this);
    this.nitro = new Nitro(this);
    this.dizzy = new Dizzy(this.world.scene);
    this.throwing = new Throwing(this);
    this.party = new Party(this);
    this.biz = new Biz(this);
    this.wreck = new Wreck(this);
    this.taken = new Taken(this);
    this.repair = new Repair(this);
    this.station = new Station(this);
    this.works = new Works(this);
    if (!this.lead) this.freight = new Freight(this);
    for (const l of this.city.landmarks) {
      this.sights.push({ id: l.id, x: l.x, z: l.z, get name() { return tr(l.name); } });
    }
    this.prog = new Progress(this);
    this.garage = new Garage(this);
    if (LIVE && !this.lead) this.online = new Online(this);
    this.map = new BigMap(this);

    this.offVis = () => { if (document.hidden) { stopEngine(); this.sound = null; stopSiren(); this.town?.stop(); this.town = null; } else { this.last = performance.now(); if (this.mode !== 'menu') this.setMode(this.mode); } };
    document.addEventListener('visibilitychange', this.offVis);
    // Test hook: steps the game from the console. Not on the public address unless ?debug is in the link.
    if (location.hostname !== 'simulator.tezbor.uz' || location.search.includes('debug')) (window as unknown as { __sim?: unknown }).__sim = this.debug();
    if (!this.lead) this.garage.open(); else this.hud.show('menu');
    this.step(0.016);
    this.warm = Promise.race([this.world.renderer.compileAsync(this.world.scene, this.world.camera).then(() => undefined, () => undefined), new Promise<void>((r) => setTimeout(r, 5000))]).then(() => (this.gone ? undefined : this.rehearse())).then(() => {
      if (this.gone) return;
      this.last = performance.now();
      this.raf = requestAnimationFrame((n) => this.frame(n));
    });
  }
  /** Draws the city once in every direction and the telephone's rooms, so that the first drive has nothing left to build. */
  private async rehearse(): Promise<void> {
    const w = this.world, cam = w.camera, c = this.car, gl = w.renderer.getContext(), tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0)), px = new Uint8Array(4), rare = this.services.rare();
    this.traffic.hideNear(0, 0, 0);
    rare.position.set(c.x + c.fx * 14, 0, c.z + c.fz * 14);
    w.scene.add(rare);
    for (let i = 0; i < 4 && !this.gone; i++) {
      const a = c.heading + (i * Math.PI) / 2;
      cam.position.set(c.x - Math.sin(a) * 7, 3.2, c.z - Math.cos(a) * 7);
      cam.lookAt(c.x + Math.sin(a) * 30, 1, c.z + Math.cos(a) * 30);
      w.render();
      // asking for a pixel waits until the card has really drawn
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      await tick();
    }
    w.scene.remove(rare);
    if (!this.gone) { this.calls.line.prepare(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    void prepareCrashes();
  }
  /** the shaders are ready and the first picture can be drawn */
  warm: Promise<void>;
  private gone = false;

  // ---- the car -----------------------------------------------------------------------------------

  setCar(id: string, sticker = save().courier.sticker): void {
    const spec = carById(id), s = save().courier;
    const old = this.car;
    if (this.carMesh) { this.world.scene.remove(this.carMesh.group); this.carMesh.free?.(); }
    this.spec = spec;
    this.carMesh = buildCar({ body: spec.body, model: spec.model, len: spec.len, wid: spec.wid, hgt: spec.hgt, wheelR: spec.wheelR }, this.livery(spec, sticker));
    this.world.scene.add(this.carMesh.group);
    this.car = new Car({ len: spec.len, wid: spec.wid, wheelbase: this.carMesh.wheelbase, top: spec.top / 3.6, accel: spec.accel, grip: spec.grip }, spec.model);
    if (old) { this.car.place(old.x, old.z, old.heading); this.car.yf = this.car.yr = old.y; }
    this.car.apply(this.carMesh, 0.016);
    this.wear();
    this.worn = this.outfit(id);
  }
  /** He gets into another one: this one is left standing, and whoever takes it looks after it. */
  leaveCar(): CarMesh { const m = this.carMesh; m.brake.visible = false; this.carMesh = undefined!; return m; }
  /** Paint, tuning, the mark and the number plate he drives with. */
  livery(spec: CarSpec, sticker = save().courier.sticker): NonNullable<Parameters<typeof buildCar>[1]> { if (this.taken?.ride) return { ...this.taken.ride.look, liveWheels: true }; const s = save().courier, own = s.cars.includes(spec.id); return { ...this.look(spec), brand: sticker ? s.logo : undefined, number: own ? s.plate : undefined, taxi: s.work === 'taxi' && own && spec.id !== 'tank', liveWheels: true }; }
  private worn = '';
  /** in the tuning shop: what is being tried on, and whether the driver is on show instead of the car */
  trying: string[] | null = null;
  fitting = false;
  private model: Person | null = null; private modelKey = '';
  get kit(): string[] { return this.trying ?? save().courier.on; }
  private look(spec: CarSpec): { color: number; tune: Tune } { const own = this.trying || save().courier.cars.includes(spec.id); return tuneOf(own ? this.kit : [], spec.color); }
  private sign!: LevelSign;
  private offGift: () => void = () => undefined;
  /** The driver beside his car, dressed in what he is trying on. */
  private fit(dt: number): boolean {
    const c = this.car, s = this.world.scene, key = this.fitting ? this.kit.join() + save().courier.logo + save().courier.sticker : '';
    if (key !== this.modelKey) { if (this.model) s.remove(this.model.group); this.model = null; this.modelKey = key; if (this.fitting) { this.model = buildPerson(this.me); s.add(this.model.group); } }
    if (!this.model) return false;
    const a = Math.atan2(c.fz, -c.fx), x = c.x + Math.sin(a) * 1.75, z = c.z + Math.cos(a) * 1.75, g = this.model.group;
    g.position.set(x, this.city.heightAt(x, z, CURB_H), z);
    g.rotation.y = a + Math.sin(this.menuAng * 2.2) * 0.75;
    animatePerson(this.model, dt, 0);
    return true;
  }
  /** Something to be proud of: a badge and a line, for a few seconds. */
  banner(picture: string, text: string): void {
    const el = h('div', { class: 'lv-up' }, picture ? h('span', { html: picture }) : null, h('b', null, text));
    this.el.appendChild(el);
    window.setTimeout(() => el.classList.add('out'), 3800); window.setTimeout(() => el.remove(), 4300);
  }
  /** in the garage: how far down the free part of the screen has its middle, and for how long to look at the car from behind */
  middle = 0.5; fromBehind = 0;
  private behindK = 0;
  private outfit(id: string): string { const s = save().courier; return [id, s.plate, s.sticker && s.logo, s.cars.includes(id), this.kit, s.work === 'taxi'].join(); }
  /** The same, but only when the car, its number or its mark has changed. */
  showCar(id: string): void { if (this.worn !== this.outfit(id)) this.setCar(id); }

  /** The marks of earlier days: a damaged car looks it until the workshop has seen it. */
  wear(): void {
    const m = this.carMesh, k = (this.taken?.on ? this.damage : save().courier.damage) / 100, len = this.spec.len / 2, wid = this.spec.wid / 2;
    m.mend?.();
    if (!m.dent || k < 0.06) return;
    const at: [number, number, number, number][] = [[0.5 * wid, len, 0, -1], [-wid, 0.3 * len, 1, 0], [-0.4 * wid, -len, 0, 1], [wid, -0.35 * len, -1, 0], [-0.7 * wid, len, 0.4, -0.9], [wid, 0.55 * len, -1, 0]];
    for (let i = 0; i < Math.ceil(k * 6); i++) { const [x, z, dx, dz] = at[i % at.length]; m.dent(x, 0.55, z, dx, dz, 0.25 + k * 0.4, Math.min(1, k * 1.43)); }
  }

  /** −1 far left … 1 far right, as the driver hears it. */
  pan(x: number, z: number): number {
    const cam = this.world.camera.position, dx = x - cam.x, dz = z - cam.z, d = Math.hypot(dx, dz) || 1, b = this.camYaw;
    return ((-dx * Math.cos(b) + dz * Math.sin(b)) / d) * 0.85;
  }

  parkAt(p: Poi): void {
    this.car.place(p.front.cx, p.front.cz, Math.atan2(p.front.dx, p.front.dz));
    this.refreshCar();
  }
  /** The car has been put somewhere else: flat on its wheels, the camera behind it. */
  refreshCar(): void {
    this.car.y = this.car.yf = this.car.yr = 0;
    this.camYaw = this.car.heading;
    this.car.apply(this.carMesh, 0.016);
    this.carMesh.tow?.straight();
  }

  // ---- a shift -----------------------------------------------------------------------------------

  startShift(): void {
    const s = save().courier;
    carryFor(s.sticker ? s.logo : 'fargo');
    this.st = freshStats();
    this.reds = [];
    this.clock = SHIFT.startMin;
    this.time = 0;
    this.energy = 100;
    this.health = 100;
    this.strikes = 0;
    this.wreck.clear(); this.repair.clear(); this.station.clear(); this.temper.clear(); this.horn.clear(); this.works.begin();
    this.skyward();
    this.haz = false;
    this.lucky = { lion: false, friend: false, turbo: false };
    // whoever left a wreck in the yard last night has a good neighbour
    if (s.damage > 80 || s.flat) { s.damage = Math.min(s.damage, 60); s.flat = false; this.wear(); toast(t('c.start.patched'), 'good', 5200); }
    this.damage = s.damage;
    this.octane = 1;
    this.camScene = null;
    this.lastSeg = null;
    this.trail.length = 0;
    this.mute = {};
    this.setTarget(null);
    this.hud.show('play');
    this.hud.setAlert(null);
    this.online?.begin();
    this.setMode('drive');
    this.jobs.onShiftStart();
    this.street.onShiftStart();
    this.calls.onShiftStart();
    this.biz.onShiftStart();
    this.freight?.begin();
    s.shifts++;
    reached('courier', 2);
    // days in a row, by the player's own calendar
    const today = dayKey();
    if (s.lastPlayed !== today) {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      s.streak = s.lastPlayed === dayKey(y) ? s.streak + 1 : 1;
      s.lastPlayed = today;
    }
    this.ind = 0;
    this.nodeFrom = null;
    this.prog.roll();
    this.prog.won.length = 0;
    this.prog.check();
    this.refreshHud();
  }

  endShift(): void {
    this.sky?.end();
    if (this.mode === 'menu') return;
    this.freight?.end();
    this.taken.clear();
    const s = save().courier;
    reached('courier', s.shifts >= 3 ? 7 : 6);
    s.damage = this.damage;
    // a shift with real work in it and not one violation
    if (this.st.violations === 0 && this.st.delivered >= 2) this.prog.bump('clean');
    this.biz.onShiftEnd();
    const net = this.daily;
    if (net > s.bestShift) s.bestShift = net;
    this.ind = 0;
    this.prog.check();
    this.waits.length = 0;
    this.throwing.clear(); this.party.clear();
    this.foot.leave(true);
    this.brawl.clear();
    this.mouth.clear();
    this.street.clear();
    this.calls.clear();
    this.wreck.clear(); this.repair.clear(); this.station.clear(); this.temper.clear(); this.works.end();
    this.jobs.onShiftEnd();
    this.services.clear();
    if (this.stage) { this.stage.close(this.world.scene); this.stage = null; }
    this.setMode('menu');
    stopEngine(); this.sound = null;
    this.hud.show('menu');
    if (this.lead) this.lead.dayOver(); else this.garage.summary();
  }

  net(): number {
    const s = this.st;
    return s.jobs + s.tips + s.bonus + s.miles + s.biz - s.fines - s.fuel - s.food - s.repair - s.other;
  }
  /** What an ordinary day like this one brings: without the bonuses that come once in a life. */
  get daily(): number { return this.net() - this.st.miles; }

  setMode(m: Mode): void {
    if (this.mode === 'menu' && m !== 'menu') this.traffic.hideNear(0, 0, 0);
    const was = this.mode;
    this.mode = m;
    this.el.dataset.mode = m;
    this.input.setMode(m === 'drive' || m === 'race' ? 'drive' : m === 'fly' ? 'fly' : m === 'foot' || (m === 'stage' && this.stage?.free) ? 'foot' : 'none');
    if (m === 'race' || ((m === 'drive' || m === 'scene') && !this.wreck?.dead)) { if (!this.sound) { this.sound = startCar(this.spec.model); if (m === 'drive' && was !== 'call') this.sound?.starter(); } }
    else { stopEngine(); this.sound = null; }
    if (m === 'drive' || m === 'foot' || m === 'fly' || m === 'scene' || m === 'race') { const a = audioOut(); if (a && !this.town) this.town = new StreetSound(a); }
    else { this.town?.stop(); this.town = null; }
    this.actT = 0;
    if (m !== 'drive' && m !== 'foot' && m !== 'fly') this.hud.setActions([]);
  }

  // ---- money, mood, time -------------------------------------------------------------------------

  pay(amount: number, kind: MoneyKind, quiet = false): void {
    const s = save().courier;
    // nobody gets into debt here: what a purse does not have, it does not pay
    if (amount < 0) amount = -Math.min(-amount, Math.max(0, s.money));
    s.money += amount;
    if (kind === 'jobs' || kind === 'tips' || kind === 'bonus' || kind === 'miles' || kind === 'biz') this.st[kind] += amount; else this.st[kind] -= amount;
    this.hud.setMoney(s.money);
    if ((kind === 'jobs' || kind === 'tips') && amount > 0) this.prog.bump('earned', amount);
    else if (kind === 'family' && amount < 0) this.prog.bump('family', -amount);
    if (!quiet) {
      if (amount > 0) sfx.cash();
      if (amount && !this.hud.flash(amount)) { if (amount > 0) toast('+' + som(amount), 'money'); else toast('−' + som(-amount), 'bad'); }
    }
    this.persistT = 2;
  }

  reliability(delta: number): void {
    const s = save().courier;
    s.reliability = Math.max(0, Math.min(100, s.reliability + delta));
    this.persistT = 2;
  }

  addTime(min: number): void {
    this.clock += min;
    this.energy = Math.max(0, this.energy - min * SHIFT.energyPerMin * 0.5);
  }

  rest(energy: number): void {
    this.energy = Math.min(100, this.energy + energy);
  }

  /** A good word or deed: people remember the courier, and so does the rating. */
  kind(): void {
    this.st.kind++;
    save().courier.kind++;
    this.reliability(RELIABILITY.kind);
    this.prog.bump('kind');
  }

  /** Wait in game time (it stops while a question is open). */
  wait(sec: number): Promise<void> {
    return new Promise((r) => this.waits.push({ t: this.hasty ? 0 : sec, r }));
  }

  // ---- a way out of every scene ----------------------------------------------------------------------

  /** The player has seen enough: until the scene is over nobody says a word and nothing takes time. Whoever writes a scene
   *  need not know about it, except where the first answer of a choice would cost something. */
  hasty = false;
  private skipOn = false;
  private skipB = btn([h('span', null, t('c.skip')), svg(ICON.next)], () => this.skipScene(), 'st-skip scene-skip hidden');
  private seen = 0;
  /** People talk or something is shown, and the player can only watch. */
  private get watching(): boolean {
    const m = this.mode;
    return m === 'scene' || m === 'stage' || (m === 'foot' && (this.jobs.flow || this.foot.held));
  }
  private skipScene(): void {
    sfx.whoosh();
    const s = this.stage;
    if (s?.free) { s.out?.(); return; }
    this.hasty = true;
    hurry(true);
    for (const w of this.waits) w.t = 0;
    this.el.querySelectorAll('.curtain').forEach((e) => e.remove());
    this.el.classList.add('hasty');
    s?.hurry(true);
  }
  /** From here on everything takes its time again. */
  calm(): void {
    if (!this.hasty) return;
    this.hasty = false;
    hurry(false);
    this.stage?.hurry(false);
    this.el.classList.remove('hasty');
  }
  private watch(dt: number): void {
    const on = this.watching;
    if (!on && this.hasty) this.calm();
    this.seen = on ? this.seen + dt : 0;
    const s = this.stage;
    const show = on && !this.hasty && this.seen >= 0.5 && this.blocking <= 0 && !this.lead?.films?.() && !(this.mode === 'stage' && !!s?.free && !s.out);
    if (show === this.skipOn) return;
    this.skipOn = show;
    this.skipB.classList.toggle('hidden', !show);
    this.el.classList.toggle('can-skip', show);
  }

  /** The same, for something small. */
  later(sec: number, f: () => void): void { void this.wait(sec).then(f); }

  // ---- questions that stop the clock ---------------------------------------------------------------

  private sheets = new Set<Sheet>();
  /** The others are waiting on the start: whatever is open closes, a scene runs to its end at once, a mission or a dance is over. */
  makeRoom(): void {
    if (this.derby) return;
    if (this.works.hold) this.works.end();
    for (const s of [...this.sheets]) s.close();
    if (this.map?.on) this.map.close();
    if (this.party.on) this.party.stop();
    if (!this.hasty && (this.stage || this.street.scene || this.camScene)) this.skipScene();
  }
  modal(content: (Node | string)[], opts: SheetOpts = {}): Sheet {
    this.blocking++;
    this.input.setMode('none');
    const s = sheet(content, { ...opts, host: this.el, onClose: () => { this.sheets.delete(s); this.blocking--; if (this.blocking === 0) this.resume(); opts.onClose?.(); } });
    this.sheets.add(s);
    return s;
  }

  /** Something of its own lies over the game, and the game waits. */
  hold(on: boolean): void {
    this.blocking += on ? 1 : -1;
    if (on) this.input.setMode('none'); else if (this.blocking === 0) this.resume();
  }

  async choose(title: string, text: string | Node, options: { label: string; cls?: string }[]): Promise<number> {
    this.blocking++;
    this.input.setMode('none');
    const r = await ask(title, text, options, this.el);
    this.blocking--;
    if (this.blocking === 0) this.resume();
    return r;
  }

  private resume(): void {
    this.last = performance.now();
    if (this.mode === 'drive' || this.mode === 'race') this.input.setMode('drive');
    else if (this.mode === 'fly') this.input.setMode('fly');
    else if (this.mode === 'foot' || (this.mode === 'stage' && this.stage?.steers)) this.input.setMode('foot');
  }

  /** Name, codes, switches, a fresh start. */
  setup(): void {
    openSetup({
      part: this.lead ? 'story' : 'courier', open: (c, o) => this.modal(c, o), live: (id) => this.cheat(id), keys: () => (hasKeys() ? KEYS.map(([k, what]): [string, string] => [k, t(what)]) : []),
      changed: () => { if (this.mode === 'menu') this.garage.refresh(); else this.refreshHud(); },
    });
  }
  /** What a secret word does to the shift that is being driven. False when there is none, a word why not among other players. */
  private cheat(id: CheatId): boolean | string {
    const on = this.mode === 'drive' || this.mode === 'foot';
    if (on && this.online?.line.wanted) return t('c.tg.noCheat');
    if (id === 'fix') { this.damage = 0; this.wear(); this.refreshHud(); this.persistT = 1; return true; }
    if (!on) return false;
    if (id === 'lion') { this.lucky.lion = true; this.energy = this.health = 100; }
    if (id === 'turbo') this.lucky.turbo = true;
    if (id === 'police') { this.lucky.friend = true; if (this.services.hunted) this.services.chase.slip(); }
    this.refreshHud();
    return true;
  }

  private async askLeave(): Promise<void> {
    if (this.lead) { if (!this.blocking) this.lead.leave(); return; }
    if (this.mode === 'menu') { this.exit(); return; }
    if (this.blocking) return;
    const r = await this.choose(t('c.leave.title'), pauseText(t('c.leave.text')), [
      { label: t('c.leave.stay'), cls: 'btn btn-primary' },
      { label: t('c.leave.end'), cls: 'btn' },
      { label: t('ui.settings'), cls: 'btn' },
      { label: t('ui.menu'), cls: 'btn btn-ghost' },
    ]);
    if (r === 1) this.endShift();
    else if (r === 2) this.setup();
    else if (r === 3) { this.taken.clear(); const s = save().courier; s.damage = this.damage; persist(); this.exit(); }
  }

  private key(k: string): void {
    if (this.derby) { if (k === 't') this.online?.tapMic(); else if (k === 'c' || k === 'v') this.nextView(); else this.derby.key?.(k); return; }
    if (this.blocking || this.party.key(k)) return;
    if (k === 'e' || k === 'enter') this.hud.runFirst();
    else if (k === 'p' || k === 'tab') this.jobs.openPhone();
    else if (k === 'm') this.map.open();
    else if (k === 'h') this.horn.toot();
    else if (k === 'j') this.hazard();
    else if (k === 't') this.online?.tapMic();
    else if (k === 'q' && this.mode === 'drive') this.temper.shout();
    else if (k === 'c' || k === 'v') this.nextView();
    else if (k === 'z' || k === ',') this.signal(-1);
    else if (k === 'x' || k === '.') this.signal(1);
    else if (k === 'escape') void this.askLeave();
  }

  // ---- where to ----------------------------------------------------------------------------------

  /** The light over a target that moves. */
  follow(tg: Target): void { if (this.target === tg) { this.beacon.position.set(tg.x, 30, tg.z); this.beacon.visible = Math.hypot(tg.x - this.car.x, tg.z - this.car.z) > 26; this.ring.position.set(tg.x, 0.08, tg.z); } }
  setTarget(tg: Target | null): void {
    this.target = tg;
    this.route = null;
    this.navT = 0;
    this.saidTurn = '';
    this.beacon.visible = this.ring.visible = !!tg;
    if (tg) {
      this.beacon.position.set(tg.x, 30, tg.z);
      this.ring.position.set(tg.x, 0.08, tg.z);
    } else this.hud.setNav(null, '');
  }

  /** Is the car standing at the target's kerb? */
  atTarget(): boolean {
    const tg = this.target;
    return !!tg && this.mode === 'drive' && this.car.kmh < 2 && Math.hypot(this.car.x - tg.x, this.car.z - tg.z) < tg.r;
  }

  /** In front of a workshop, where the mechanic himself does the talking. */
  nearUsta(): boolean { return this.city.poisOf('usta').some((p) => this.nearPoi(p)); }

  nearPoi(p: Poi, extra = 0): boolean {
    return this.car.kmh < 2 && Math.hypot(this.car.x - p.x, this.car.z - p.z) < p.r + extra;
  }

  // ---- rules of the road -------------------------------------------------------------------------

  cool(key: string, sec: number): boolean {
    if ((this.mute[key] ?? -1) > this.time) return false;
    this.mute[key] = this.time + sec;
    return true;
  }

  flash(cls: 'flash' | 'hit' | 'shake' = 'flash'): void {
    this.fx.classList.remove('fx-flash', 'fx-hit', 'fx-shake');
    void this.fx.offsetWidth;
    this.fx.classList.add('fx-' + cls);
  }

  /** The picture shakes. */
  jar(k: number): void { this.shake = Math.max(this.shake, Math.min(1, k)); }
  /** How far it is off just now. */
  jolt(dt: number): { x: number; y: number } {
    this.shake = Math.max(0, this.shake - dt * 1.9);
    const q = this.shake * this.shake, T = this.time * 37;
    this.off.x = Math.sin(T) * q * 0.3; this.off.y = Math.sin(T * 1.31 + 1) * q * 0.24;
    return this.off;
  }
  private off = { x: 0, y: 0 };

  /** Pain. On foot he passes out in the end, and wakes up next to his car. */
  hurt(n: number): void {
    if (this.lucky.lion) return;
    this.health = Math.max(0, this.health - n);
    if (save().settings.vibrate) vibrate(40 + n * 4);
    if (this.health <= 0 && this.foot.active) void this.foot.faint();
  }

  /** 0–1: how much of a wreck the car may look by now, by the damage it has (and `more` to come). */
  private ruin(more = 0): number { return Math.min(1, (this.damage + more) / 70); }

  /** Somebody kicks the player's own car, or stands on it. */
  dentMine(x: number, z: number, k: number): void {
    const c = this.car, dx = x - c.x, dz = z - c.z, lx = dx * c.fz - dz * c.fx, lz = dx * c.fx + dz * c.fz, side = Math.abs(lx) / c.spec.wid > Math.abs(lz) / c.spec.len;
    this.carMesh.dent?.(lx, 0.6, lz, side ? -Math.sign(lx) : 0, side ? 0 : -Math.sign(lz), Math.min(1, k), this.ruin(k * 2));
    this.damage = Math.min(99, this.damage + k);
  }

  /** A dark moment: what happens behind the door stays behind the door. With words: where, and how much later. */
  curtain(sec: number, title?: string, sub?: string): void {
    if (this.hasty) return;
    const el = h('div', { class: 'curtain', style: { animationDuration: sec + 's' } }, title ? h('b', null, title) : null, sub ? h('span', null, sub) : null);
    el.addEventListener('animationend', () => el.remove());
    this.el.appendChild(el);
  }

  /** A fine from a camera: no stop, the bill just arrives. */
  cameraFine(kind: keyof typeof FINES, text: string): void {
    if (this.works.on || this.immune) return;
    sfx.flash();
    this.flash();
    if (this.st.shots++ < RULES.freeShots) { toast(text + ' — ' + t('c.cam.free'), 'info', 4200); return; }
    this.pay(-FINES[kind], 'fines', true);
    toast(text + ' — ' + t('c.fine', som(FINES[kind])), 'bad', 3600);
    this.reliability(RELIABILITY.violation / 2);
    this.st.violations++;
  }

  strike(): void {
    this.strikes++;
    this.refreshHud();
    if (this.strikes >= RULES.strikesToLose) this.station.due = 1.4;
  }

  private rules(dt: number, loc: Located): void {
    const c = this.car;
    const kmh = c.kmh;
    // speed: only the cameras care, and they are announced
    const over = kmh - RULES.limitKmh;
    for (let i = 0; i < this.city.cameras.length; i++) {
      const cam = this.city.cameras[i], dx = cam.x - c.x, dz = cam.z - c.z, d = Math.hypot(dx, dz);
      if (d > RULES.cameraNotice || kmh < 5) continue;
      if (d < 16) {
        if (over > RULES.speedTolerance && this.cool('camFine' + i, 60)) this.cameraFine('speed', t('c.v.speed', Math.round(over)));
      } else if (dx * c.fx + dz * c.fz > d * 0.6 && Math.abs(cam.tx * c.fx + cam.tz * c.fz) > 0.7) {
        if (this.cool('camNear' + i, 45)) { sfx.nav(); toast(t('c.cam.near', Math.round(d / 10) * 10), 'info', 4500); }
        else if (d < RULES.cameraSlow && over > 0 && this.cool('camSlow' + i, 8)) { sfx.nav(); toast(t('c.cam.slow'), 'bad', 3000); }
      }
    }

    // red light: the moment the car enters the crossing
    if (loc.node) {
      if (!this.inNode && this.lastSeg && loc.node.signal && kmh > 9 && c.v > 0 && !this.taken.ride?.cop) {
        if (this.arriving(loc.node, this.lastSeg) && this.city.signal(loc.node, this.lastSeg, this.time) === 'r' && this.cool('red', 6)) {
          this.reds = this.reds.filter((q) => this.time - q < RULES.redWindow);
          this.reds.push(this.time);
          if (this.reds.length < RULES.redAllowed) { if (!this.services.hunted) { sfx.tap(); toast(t('c.hint.red'), 'info', 3200); } }
          else { this.reds = []; this.st.violations++; this.services.pullOver('c.v.red', FINES.redLight, true); }
        }
      }
      // which way the car came in, and whether it was indicating
      if (!this.inNode) { this.nodeFrom = this.lastSeg; this.nodeHead = c.heading; this.nodeSig = this.ind; }
      else if (this.ind !== 0) this.nodeSig = this.ind;
      this.inNode = true;
    } else {
      this.inNode = false;
      if (loc.seg) {
        const from = this.nodeFrom;
        if (from && loc.seg !== from) {
          // out of the crossing on another street: that was a turn (a higher heading is a turn to the left)
          const by = angle(c.heading - this.nodeHead);
          if (Math.abs(by) > 0.75 && Math.abs(by) < 2.5 && kmh > 5 && c.v > 0) this.turned(by > 0 ? -1 : 1);
          this.nodeFrom = null;
        } else if (from) this.nodeFrom = null;
        this.lastSeg = loc.seg;
      }
    }

    // the wrong side of the road
    let wrong = false;
    if (loc.seg && kmh > 14 && c.v > 0) {
      const ax = this.alongStreet(loc);
      const lat = loc.lateral ?? 0;
      // on a one-way street every lane is wrong when driven backwards
      wrong = loc.seg.r === 0 ? ax < -0.5 && loc.seg !== this.city.airport.seg : (ax > 0.5 && lat < -0.8) || (ax < -0.5 && lat > 0.8);
    }
    if (wrong && !this.taken.ride?.cop) {
      this.wrongT += dt;
      if (this.wrongT > 1.1) this.hud.setHint(t('c.hint.wrong'));
      if (this.wrongT > RULES.wrongSec && this.cool('wrong', 60)) {
        this.st.violations++;
        this.services.pullOver('c.v.wrong', FINES.wrongWay, true);
        this.wrongT = 0;
      }
    } else {
      if (this.wrongT > 1.1) this.hud.setHint(null);
      this.wrongT = 0;
    }

    // the pavement is for people
    const blk = loc.block;
    if (blk && blk.kind !== 'station' && kmh > 12) {
      this.paveT += dt;
      if (this.paveT > 1.6 && this.cool('pave', 25)) { sfx.tap(); toast(t('c.hint.pave'), 'info', 3000); }
    } else this.paveT = 0;
  }

  /** Does this street bring traffic into the crossing? (Not when a one-way street is entered from its far end.) */
  private arriving(n: Crossing, seg: Segment): boolean {
    return (seg.b === n && seg.f > 0) || (seg.a === n && seg.r > 0);
  }

  /** 1 when the car points along the street's own direction, −1 when against it. */
  private alongStreet(loc: Located): number {
    if (!loc.seg) return 0;
    const p = this.city.pose(loc.seg, loc.s ?? 0, this.poseNow);
    return this.car.fx * p.tx + this.car.fz * p.tz;
  }

  // ---- the turn indicators -------------------------------------------------------------------------

  /** The stalk: the same side again switches it off. */
  signal(side: -1 | 1): void {
    if (this.mode !== 'drive' || this.blocking) return;
    this.ind = this.ind === side ? 0 : side;
    this.indT = 0;
    this.indAge = 0;
    this.indHead = this.car.heading;
    if (this.ind === 0) sfx.blink(false);
  }

  /** All four at once: on, and off again only by the same button. */
  get hazards(): boolean { return this.haz || (this.foot.active && this.mode === 'foot'); }
  hazard(): void {
    if ((this.mode !== 'drive' && this.mode !== 'foot') || this.blocking) return;
    this.haz = !this.haz;
    this.indT = 0;
    sfx.blink(this.haz);
  }

  /** The car has just turned into another street. */
  private turned(dir: -1 | 1): void {
    if (this.nodeSig === dir) {
      this.st.signals++;
      this.prog.bump('signals');
      this.hud.blinkOk(dir);
      return;
    }
    this.st.noSignal++;
    // with the police behind him he has other worries
    if (!this.services.hunted && this.cool('nosig', SIGNALS.remindSec)) { sfx.tap(); toast(t('c.hint.signal'), 'info', 3800); }
  }

  /** Blink, switch off after the turn, and light the brake lamps. */
  private lamps(dt: number): void {
    const c = this.car;
    const driving = this.mode === 'drive';
    if (this.ind !== 0) {
      if (!driving) this.ind = 0;
      else {
        if (c.kmh > 8) this.indAge += dt;
        const done = -angle(c.heading - this.indHead) * this.ind;
        if ((done > (SIGNALS.cancelDeg * Math.PI) / 180 && Math.abs(this.drv.steer) < 0.2) || this.indAge > SIGNALS.forgetSec) this.ind = 0;
      }
    }
    // a courier leaves the car at the kerb with the hazard lights on
    const hazard = this.haz || (this.foot.active && this.mode === 'foot');
    const on = this.ind !== 0 || hazard;
    this.indT = on ? this.indT + dt : 0;
    const lit = on && (this.indT * SIGNALS.hz) % 1 < 0.5;
    if (lit !== this.indLit) {
      this.indLit = lit;
      if (this.ind !== 0 || (this.haz && driving)) sfx.blink(lit);
    }
    this.hud.setBlink(this.ind, lit, this.ind === 0 ? this.hintSide : 0, this.haz);
    const m = this.carMesh as CarMesh & Lamps;
    if (m.indL) m.indL.visible = lit && (hazard || this.ind < 0);
    if (m.indR) m.indR.visible = lit && (hazard || this.ind > 0);
    if (m.brake) m.brake.visible = this.playing ? this.playing.hand : driving && (c.braking || this.slow > 0);
  }

  /** What a hit looks and sounds like, however small. */
  /** `mild`: it was another player, and that leaves no dents. */
  smash(b: Bang, other: AiCar | null, mild = false): void {
    const c = this.car, k = Math.min(1, b.impact / 14), y = c.y + 0.5;
    if (b.impact > 1.1 && !mild) this.carMesh.dent?.(b.lx, 0.42 + Math.random() * 0.3, b.lz, b.dx, b.dz, k, this.ruin(k * 10));
    if (this.time < this.bangT) return;
    this.bangT = this.time + 0.14;
    this.shake = Math.max(this.shake, Math.min(1, b.impact / 11));
    crashSound(k * (other ? 1 : 0.95), this.pan(b.px, b.pz) * 0.5);
    this.fume.sparks(b.px, y, b.pz, b.nx, b.nz, c.wx, c.wz, Math.round(4 + k * 26));
    if (b.impact > 4) {
      this.fume.shards(b.px, y, b.pz, b.nx, b.nz, c.wx, c.wz, k, this.spec.color);
      if (other) this.fume.shards(b.px, y, b.pz, -b.nx, -b.nz, other.vx, other.vz, k * 0.7, 0xdadada);
      for (let i = 0; i < 3 + k * 6; i++) this.fume.dust(b.px, y - 0.2, b.pz, b.nx * 3, b.nz * 3, 0.5 + k * 0.5);
    }
  }

  /** `cop`: it was a patrol car. That is a matter for chase.ts, not for a protocol. */
  private crash(b: Bang, other: AiCar | null, cop = false): void {
    const impact = b.impact;
    this.smash(b, other);
    if (this.time < this.crashMute) return;
    this.crashMute = this.time + KNOCK_REST;
    const hard = Math.min(1, impact / 13), dead = this.wreck.dead;
    // a patrol car means it
    // in the middle of a mission nobody is left standing by the road, and a tank does not feel it at all
    this.damage = this.armoured ? this.damage : this.works.on || this.freight?.on ? Math.max(this.damage, Math.min(88, this.damage + knockCost(impact) * 0.5)) : Math.min(100, this.damage + knockCost(impact) * (cop ? 1.6 : 1));
    this.flash(impact > 6 ? 'hit' : 'shake');
    if (save().settings.vibrate) vibrate(60 + hard * 160);
    if (impact > 18 && !this.lucky.lion && !this.works.on && !this.armoured) this.health = Math.max(0, this.health - (impact - 18) * 4);
    this.jobs.onCrash(impact);
    this.works.hit(impact);
    this.freight?.hit(impact);
    if (other && !this.armoured && this.cool('angry', 7)) this.traffic.scold(other, (x, z, key) => this.hud.bubble(x, 2.5, z, t(key), 3400, 'b-angry'));
    if (!this.works.on && !this.armoured) this.temper.hit(other, impact);
    if (this.health <= 0) { void this.wreck.hospital(); return; }
    if (!dead) { if (this.wreck.dead) this.wreck.die(); else this.repair.knock(impact); }
    if (other && impact > RULES.crashReport && !this.works.on && !this.armoured && !this.taken.ride?.cop) {
      this.st.violations++;
      this.reliability(RELIABILITY.crash);
      this.services.pullOver('c.v.crash', FINES.crash, false, true);
    }
    if (this.health < 50 && impact > 12) this.services.treat();
    this.refreshHud();
  }

  /** Behind so much steel nothing hurts. */
  get armoured(): boolean { return this.spec.id === 'tank'; }
  /** The police leave a tank alone, unless it is somebody else's. */
  get immune(): boolean { return this.armoured && !this.taken?.ride; }

  /** Over the nails: four soft tyres until somebody mends them. */
  burst(): void {
    const s = save().courier, c = this.car;
    if (s.flat || this.armoured) return;
    s.flat = true;
    this.persistT = 2;
    for (let i = 0; i < 4; i++) window.setTimeout(() => { if (!this.gone) sfx.burst(); }, i * 70);
    for (let i = 0; i < 6; i++) this.fume.dust(c.x, 0.2, c.z, c.wx * 0.4, c.wz * 0.4, 0.8);
    c.loosen();
    this.jar(0.6);
    if (save().settings.vibrate) vibrate([60, 40, 60, 40, 120]);
    toast(t('c.burst'), 'bad', 4200);
  }

  private hitPed(ped: Ped): void {
    const v = Math.abs(this.car.v);
    if (v > RULES.pedKill) {
      kerbSound(1.3);
      this.wreck.knocked(ped, v);
    } else if (v > 0.6 && this.cool('pedbump', 3)) {
      this.car.v = 0;
      kerbSound(0.6);
      this.flash('shake');
      this.peds.knock(ped, 1.2 + v * 0.2);
      this.hud.bubble(ped.x, 2.2, ped.z, t('c.ped.watch'), 2600, 'b-angry');
      this.reliability(v > 4 ? -3 : -1);
    }
  }

  // ---- one frame ---------------------------------------------------------------------------------

  private frame(now: number): void {
    this.raf = requestAnimationFrame((n) => this.frame(n));
    if (document.hidden) { this.last = now; return; }
    const real = (now - this.last) / 1000;
    const dt = Math.min(0.05, Math.max(0.001, real));
    this.last = now;
    this.world.pace.tick(real);
    this.fume.room = this.world.pace.room;
    this.step(dt);
    this.draw();
  }
  draw(): void { if (this.calls.live) this.calls.line.render(); else if (this.stage) this.stage.render(); else this.world.render(); }

  /** Cars that stand about: at the filling stations and in front of a wedding. */
  standing(out: AiCar[], all = false): void { this.yards.bodies(out); this.taken.bodies(out); this.street.toy?.bodies(out); this.freight?.tails(out, all); }

  /** Shows a room; the city stands still meanwhile. */
  openStage(id: SetId | SetOf): Stage {
    this.stage?.close(this.world.scene);
    this.jobs.hush();
    this.stage = new Stage({ renderer: this.world.renderer, few: this.quality === 'low', el: this.el, sky: this.world.real, input: this.input }, typeof id === 'string' ? ROOMS[id] : id);
    this.setMode('stage');
    this.hud.show('scene');
    if (this.hasty) this.stage.hurry(true);
    return this.stage;
  }
  /** Engine off, while people stand next to the car and talk. */
  hushCar(): void { stopEngine(); this.sound = null; }
  /** 0–1: how loud the player's car is, so that people in a film can be heard */
  quietCar(k: number): void { this.sound?.level(k); }
  /** What the player looks like: in the shirt with the logo or not. */
  get me(): PersonLook { return this.dress ?? dress(save().courier.sticker ? VEST[save().courier.logo] : COURIER_LOOK, this.kit); }
  /** in a hall where one may dance: what the button for it does */
  danceHere: (() => void) | null = null;
  /** while he is at a wedding together with the others */
  hall: Guest | null = null;
  /** other clothes, for the story */
  dress: PersonLook | null = null;

  /** Lives somewhere else since the last time: the shift begins there from now on. */
  settle(): void { if (this.city.moveHome(save().courier.home.home)) this.hud.redrawMap(); }

  /** A home from inside; ends where it began. */
  async visit(id: HomeId): Promise<void> {
    const back = this.mode, hud = this.hud.shown, menu = back === 'menu';
    // the garage's page lies over the city, so there is nothing to fade
    if (!menu) { this.curtain(1.1); await this.wait(0.45); }
    const s = this.openStage(setOf(id));
    await visit(s, id, this.me);
    if (!menu) { this.curtain(1.1); await s.wait(0.45); }
    if (s.gone) return;
    this.closeStage(back);
    this.hud.show(hud);
  }
  closeStage(to: Mode = 'drive'): void {
    if (!this.stage) return;
    this.stage.close(this.world.scene);
    this.stage = null;
    this.hud.show('play');
    this.setMode(to);
  }

  private tickWaits(dt: number): void {
    for (let i = this.waits.length - 1; i >= 0; i--) {
      const w = this.waits[i];
      w.t -= dt;
      if (w.t <= 0) { this.waits.splice(i, 1); w.r(); }
    }
  }

  /** Advance the game. Split from `frame` so tests can run it without a visible tab. */
  step(dt: number): void {
    this.online?.update(dt);
    strobes(performance.now() / 1000);
    const menu = this.mode === 'menu', still = (menu && !this.fitting) || (!this.derby && !this.stage && this.mode === 'drive' && this.camView < 2 && this.car.kmh < 4);
    this.sign.update(dt, levelOf(save().courier.delivered), this.car.x, this.carMesh.group.position.y + this.spec.hgt, this.car.z, still, menu ? 0.72 : 0.5);
    const run = this.blocking === 0;
    this.real = dt;
    dt *= this.tempo;
    this.input.update(dt);
    this.watch(dt);
    if (this.calls.live) {
      if (run) { this.time += dt; this.tickWaits(dt); this.calls.line.update(dt); }
      return;
    }
    if (this.stage) {
      if (run) { this.time += dt; this.tickWaits(dt); this.stage?.update(dt); }
      return;
    }
    if (this.derby) { this.race(dt); return; }
    const eye = this.mode === 'fly' && this.sky ? this.sky.eye : this.foot.active ? this.foot : this.car, px = eye.x, pz = eye.z;

    if (this.mode === 'menu') {
      this.time += dt;
      this.menuAng += dt * 0.22;
      // a car of the dealer's whose own body has only now arrived
      if (this.carMesh.better?.()) this.setCar(this.spec.id);
      // the garage panel covers the lower half on a phone, the right side on a wide screen
      const cam = this.world.camera;
      const portrait = cam.aspect < 1;
      const r = portrait ? 8.8 : 8.2;
      // swing to and fro on the road side of the car, where no tree or lamp post stands in the way;
      // a new mark or number is looked at from behind
      this.fromBehind -= dt;
      const k = (this.behindK += ((this.fromBehind > 0 ? 1 : 0) - this.behindK) * Math.min(1, dt * 3.2));
      const side = Math.atan2(this.car.fz, -this.car.fx), back = Math.atan2(-this.car.fx, -this.car.fz) - side;
      const ang = side + Math.sin(this.menuAng) * 1.05 * (1 - k) + Math.atan2(Math.sin(back), Math.cos(back)) * 0.86 * k;
      if (this.fit(dt)) {
        const m = this.model!.group.position, q = portrait ? 4.6 : 3.9;
        cam.position.set(m.x + Math.sin(side) * q, m.y + 1.5, m.z + Math.cos(side) * q);
        cam.lookAt(m.x, m.y + 0.95, m.z);
      } else {
      cam.position.set(this.car.x + Math.sin(ang) * r, 2.6, this.car.z + Math.cos(ang) * r);
      cam.lookAt(this.car.x, portrait ? 0.8 : 0.5, this.car.z);
      }
      this.ambient(dt, px, pz, false);
      this.traffic.hideNear(this.car.x, this.car.z, 26);
    } else if (run) {
      this.time += dt;
      this.tickWaits(dt);
      if (!this.street.scene && !this.wreck.away && !this.works.on) {
        const before = this.clock, day = this.street.aside ? STREET.aside : 1;
        this.clock += dt * this.pace * day;
        if (day < 1) this.jobs.give(dt * (1 - day));
        if (!this.lucky.lion) this.energy = Math.max(0, this.energy - (this.clock - before) * SHIFT.energyPerMin);
      }
      if (this.mode === 'drive') this.drive(dt);
      else if (this.mode === 'foot') this.foot.update(dt);
      this.sky?.update(dt);
      this.ambient(dt, px, pz, true);
      this.services.update(dt);
      this.street.update(dt);
      this.calls.update(dt);
      this.brawl.update(dt);
      this.online?.duel.update(dt);
      this.throwing.update(dt);
      this.party.update(dt);
      this.biz.update(dt);
      this.temper.update(dt);
      this.horn.update(dt);
      this.wreck.update(dt);
      this.repair.update(dt);
      this.station.update(dt);
      this.works.update(dt);
      this.freight?.update(dt);
      this.jobs.update(dt);
      if (this.health < 100) this.health = Math.min(100, this.health + dt * 0.3);
      this.hud.setHealth(this.health);
      this.lead?.tick?.(dt);
      if (this.camScene) this.camScene(dt);
      else if (this.mode === 'drive' || this.mode === 'scene') this.camDrive(dt);
      else if (this.mode === 'foot') this.foot.camera(dt);
      else if (this.mode === 'fly') this.sky?.camera(dt);
      const eye = this.world.camera.position, behind = !this.camScene && this.camView < 2 && (this.mode === 'drive' || this.mode === 'scene');
      this.traffic.under(eye.x, behind ? eye.y : 99, eye.z);
      if (this.mode === 'drive' || this.mode === 'foot' || this.mode === 'fly') this.live(dt);
    }

    // keep the car clear of what lies over the picture: the garage panel, the pedals and buttons
    const cam = this.world.camera;
    const tall = cam.aspect < 1;
    if (this.mode === 'menu') this.shiftView(tall ? 0 : 0.2, tall ? 0.5 - this.middle : 0);
    else if (tall && !this.camScene && (this.mode === 'drive' || this.mode === 'foot')) this.shiftView(0, 0.13);
    else this.shiftView(0, 0);

    this.kings.update(dt);
    this.snow?.update(dt, this.world.night, cam, this.world.renderer.domElement.height);
    this.dayT -= dt;
    if (this.dayT <= 0) {
      this.dayT = 0.5;
      this.world.setTime(this.mode === 'menu' ? SHIFT.startMin : this.works.hour ?? this.clock);
      this.mesh.setNight(this.world.night);
    }
    const me = this.mine;
    me.x = this.car.x; me.z = this.car.z; me.heading = this.car.heading; me.len = this.spec.len; me.wid = this.spec.wid;
    let cars: Parameters<NightLights['update']>[2] = this.traffic.cars;
    if (this.online?.mates.near.length) { this.lit.length = 0; this.online.mates.lit(this.lit); this.lit.push(...this.traffic.cars); cars = this.lit; }
    this.lights.update(this.world.night, me, cars, this.world.camera, this.world.renderer.domElement.height);
    const foc = this.mode === 'fly' && this.sky ? this.sky.eye : this.foot.active ? { x: this.foot.x, z: this.foot.z } : this.car, ahead = this.mode === 'menu' ? 0 : 22;
    this.world.focus.set(foc.x + Math.sin(this.camYaw) * ahead, 0, foc.z + Math.cos(this.camYaw) * ahead);
    const day = 0.5 * (1 - 0.86 * this.world.night);
    this.fume.update(dt, this.fumeSky.setScalar(day), this.fumeSun.copy(this.world.sun.color).multiplyScalar(day));
    if (this.mode !== 'menu') this.hear(dt);
    this.mesh.updateSignals(this.time);
    this.mesh.update(this.world.camera.position.x, this.world.camera.position.z, this.time, this.mode === 'fly' ? this.world.camera.position.y : 0);
    this.lamps(dt);
    if (this.target) {
      const k = 0.85 + Math.sin(this.time * 4) * 0.15;
      this.ring.scale.set(k, 1, k);
    }
    if (this.hud.update(dt, this.world.camera) && this.mode !== 'menu') {
      this.marks();
      if (this.foot.active) this.blips.push({ x: this.car.x, z: this.car.z, col: '#ffffff' });
      this.hud.drawMini(px, pz, this.mode === 'fly' && this.sky ? this.sky.eye.heading : this.foot.active ? this.foot.heading : this.car.heading, this.route, this.blips);
    }
    if (this.persistT > 0) { this.persistT -= dt; if (this.persistT <= 0) persist(); }
  }

  /** he races on the closed track, and the town waits */
  derby: Outing | null = null;
  /** snow in the air, in winter */
  private snow: Snow | null = null;
  /** the best three of the week and what shows them */
  private kings = new Kings(this);
  /** what flies: fetched when a shift begins */
  sky: Sky | null = null;
  private skyward(): void {
    if (this.sky) { this.sky.begin(); return; }
    void import('./sky').then((x) => { if (this.gone || this.sky) return; this.sky = new x.Sky(this); this.sky.begin(); }).catch(() => undefined);
  }
  /** How far the picture reaches: 1 on the ground, more from up there. */
  reach(k: number): void { const f = this.world.scene.fog as THREE.Fog, low = this.quality === 'low'; f.near = (low ? 120 : 170) * k; f.far = (low ? 420 : 620) * k; this.mesh.reach(k); }
  private race(dt: number): void {
    const w = this.world, c = this.car, cam = w.camera;
    this.derby!.update(dt, !!this.online?.line.up);
    if (!this.derby) return;
    this.shiftView(0, cam.aspect < 1 ? 0.13 : 0);
    const e = this.derby.eye, yaw = e?.yaw ?? this.camYaw;
    w.focus.set((e ?? c).x + Math.sin(yaw) * 22, 0, (e ?? c).z + Math.cos(yaw) * 22);
    const day = 0.5 * (1 - 0.86 * w.night);
    this.fume.update(dt, this.fumeSky.setScalar(day), this.fumeSun.copy(w.sun.color).multiplyScalar(day));
    this.hear(dt);
    this.mesh.update(cam.position.x, cam.position.z, this.time);
  }
  /** Are the pillar of light and the ring of the target to be seen? They are put out for the race. */
  signs(): { ring: boolean; beacon: boolean } { const r = { ring: this.ring.visible, beacon: this.beacon.visible }; this.ring.visible = this.beacon.visible = false; return r; }
  /** The town goes on at the very second at which it stopped. */
  afterRace(time: number, s: { ring: boolean; beacon: boolean }): void {
    this.time = time;
    this.ring.visible = s.ring; this.beacon.visible = s.beacon;
    this.bangT = this.crashMute = this.camPull = this.camLag = 0;
    this.camRoom = 1;
    delete this.mute.kerb;
    this.world.setTime(this.clock);
    this.mesh.setNight(this.world.night);
    this.dayT = 0;
  }

  /** Who and what is worth a dot on a map right now. */
  marks(): { x: number; z: number; col: string }[] {
    this.blips.length = 0;
    this.services.blips(this.blips);
    this.street.blips(this.blips);
    this.wreck.blips(this.blips);
    this.taken.blips(this.blips);
    this.works.blips(this.blips);
    this.online?.blips(this.blips);
    this.sky?.blips(this.blips);
    return this.blips;
  }

  private ambient(dt: number, px: number, pz: number, withPlayer: boolean): void {
    const ob = this.obstacles;
    ob.length = 0;
    // first in the list is always the player: the other drivers honk at it
    // a car left standing for a few seconds is something the others drive round
    this.stillT = Math.abs(this.car.v) < 0.4 ? this.stillT + dt : 0;
    // with the blinkers on they understand it at once
    const parked = this.foot.active || this.mode === 'scene' || this.stillT > (this.haz ? 0.3 : 2.5);
    if (this.foot.active) ob.push({ x: this.foot.x, z: this.foot.z, r: 0.5 });
    else ob.push({ x: this.car.x, z: this.car.z, r: this.spec.len * 0.42, still: parked });
    if (this.foot.active) ob.push({ x: this.car.x, z: this.car.z, r: this.spec.len * 0.42, still: true });
    this.services.obstacles(ob);
    this.street.obstacles(ob);
    this.wreck.obstacles(ob);
    this.taken.update(dt);
    this.taken.obstacles(ob);
    this.works.obstacles(ob);
    this.freight?.obstacles(ob);
    this.yards.update(dt, this.car.x, this.car.z, this.traffic.cars);
    this.yards.obstacles(ob);
    if (withPlayer && this.online) { this.online.mates.obstacles(ob); this.online.mates.push(); }
    this.peds.update(dt, this.time, px, pz, withPlayer && this.mode === 'drive' ? this.car : null, ob);
    // stars over everybody who lies there
    this.dizzy.begin();
    if (this.foot.active && this.foot.person?.pose === 'fallen') this.dizzy.over(this.foot.person);
    for (const p of this.peds.list) if (p.p.pose === 'fallen' && Math.hypot(p.x - px, p.z - pz) < 40) this.dizzy.over(p.p);
    if (this.online) for (const m of this.online.mates.near) if (m.person?.pose === 'fallen' && m.far < 40) this.dizzy.over(m.person);
    this.dizzy.end();
    this.traffic.update(dt, this.time, px, pz, ob);
    if (this.traffic.honked) this.temper.hooted(this.traffic.honkAt.x, this.traffic.honkAt.z, this.time - this.horn.at < 4);
    if (this.traffic.honked && (this.mode === 'drive' || this.mode === 'foot')) hornSound(this.traffic.honkPitch, 0.25 + Math.random() * 0.5, 0.12, this.pan(this.traffic.honkAt.x, this.traffic.honkAt.z), Math.random() < 0.45 ? 2 : 1);
  }

  private drive(dt: number): void {
    const c = this.car;
    const inp = this.input.drive;
    const d = this.drv;
    d.steer = inp.steer; d.brake = inp.brake; d.handbrake = inp.handbrake;
    d.throttle = inp.throttle;
    // a forced stop brakes the car but never puts it into reverse
    if (this.slow > 0) { this.slow -= dt; d.throttle = 0; d.brake = c.v > 0.4 ? Math.max(d.brake, 0.5) : 0; }
    // a dead engine: the car rolls out, and the brakes still work
    if (this.wreck.dead) { d.throttle = 0; if (c.v < 0.4) d.brake = 0; c.v -= c.v * Math.min(1, dt * 0.4); }
    // a tired driver reacts late
    if (this.energy < 12) { this.tired += dt; d.steer += Math.sin(this.tired * 1.3) * 0.12; }
    const extra = gain(this.taken.on ? [] : save().courier.on);
    c.powerK = extra.power * (1 - (this.damage / 100) * 0.4) * (this.energy < 12 ? 0.8 : 1) * this.octane * (this.lucky.turbo ? 2.2 : 1) * this.nitro.update(dt);
    c.gripK = extra.grip * (this.lucky.turbo ? 1.5 : 1);
    // on the rims: slow, loose and noisy
    c.flat = save().courier.flat;
    if (c.flat && c.kmh > 6) { d.steer += Math.sin(this.time * 8.3) * 0.07; if (Math.random() < dt * c.kmh * 0.4) { const k = Math.random() < 0.5 ? 1 : -1, r = Math.random() < 0.5 ? 1.2 : -1.2; this.fume.sparks(c.x + c.fx * r + c.fz * k * 0.7, 0.06, c.z + c.fz * r - c.fx * k * 0.7, 0, 0, c.wx, c.wz, 2); } }
    // a badly bent car pulls to one side
    if (this.damage > 45 && c.v > 3) d.steer += (this.damage - 45) * 0.0016;
    const x0 = c.x, z0 = c.z;
    const v0 = Math.abs(c.v);
    c.step(dt, d);

    // lamp posts and young trees do not stop a tank, nor a lorry
    const near = this.city.collidersNear(c.x, c.z, this.boxes), boxes = this.armoured || this.spec.model?.startsWith('rig') ? near : this.mesh.posts(c.x, c.z, near);
    const hb = c.hitBoxes(boxes);
    this.standing(this.yardCars);
    this.brawl.things.run(c.x, c.z, c.wx, c.wz, this.spec.wid * 0.62);
    const hc = this.traffic.collide(c, this.yardCars), hp = this.services.units.length ? this.services.meet(c) : null, hm = this.online?.mates.meet(dt), hw = this.works.meet(c);
    if (this.city.keep(c)) c.v *= 0.6;
    const moved = Math.hypot(c.x - x0, c.z - z0);
    this.st.km += moved / 1000;
    this.prog.drove(moved);

    const loc = this.city.locate(c.x, c.z);
    this.wheels(dt, loc);
    c.apply(this.carMesh, dt);
    this.freight?.tow(dt);

    if (hb && hb.impact > 2.2) this.crash(hb, null);
    else if (hb && hb.impact > 0.7) this.smash(hb, null);
    if (hb && v0 > 2.5) { this.scrapeT = 0.12; if (Math.random() < dt * 24) this.fume.sparks(hb.px, c.y + 0.45, hb.pz, hb.nx, hb.nz, c.wx, c.wz, 2); }
    if (hc) {
      if (hc.hit.impact > 2.2 && v0 > 1.2) this.crash(hc.hit, hc.car);
      else if (hc.hit.impact > 0.6) this.smash(hc.hit, hc.car);
    }
    if (hp && hp.hit.impact > 0.7) { if (hp.hit.impact > 2.2) this.crash(hp.hit, null, true); else this.smash(hp.hit, null); }
    if (hw && hw.impact > 0.7) { if (hw.impact > 2.2) this.crash(hw, null, true); else this.smash(hw, null); }
    // another player's car: it bangs, but nobody is hurt or fined for it
    if (hm && hm.hit.impact > 0.6) { this.smash(hm.hit, null, true); this.online!.bumped(hm.hit.impact); }
    const ped = this.peds.hitBy(c);
    if (ped) this.hitPed(ped);
    if (this.mode !== 'drive') return;
    this.rules(dt, loc);

    const tr = this.trail;
    const lastP = tr[tr.length - 1];
    if (!lastP || Math.hypot(lastP.x - c.x, lastP.z - c.z) > 3) {
      tr.push({ x: c.x, z: c.z });
      if (tr.length > 500) tr.splice(0, 100);
    }

    if (this.energy <= 0 && this.cool('sleep', 30)) void this.places.dozeOff();
  }

  /** Kerbs under each axle, rubber on the road, smoke and dust. */
  private wheels(dt: number, loc: Located): void {
    const c = this.car, L = c.spec.wheelbase, a = L * (1 - c.d.front), b = L * c.d.front, w = c.spec.wid / 2 - 0.13;
    const high = (o: number) => this.city.heightAt(c.x + c.fx * o, c.z + c.fz * o, CURB_H);
    const hf = high(a), hr = high(-b), v = Math.hypot(c.v, c.vy);
    // a wheel going up a kerb kicks the car
    for (const [now, was] of [[hf, c.yf], [hr, c.yr]]) if (Math.abs(now - was) > CURB_H * 0.8 && v > 2.4 && this.cool('kerb', 0.16)) {
      const k = Math.min(1, v / 14);
      c.jolt((now > was ? 0.5 : 0.25) * k + 0.12); kerbSound(0.35 + k * 0.7); this.shake = Math.max(this.shake, 0.16 * k);
    }
    c.yf += (hf - c.yf) * Math.min(1, dt * 18); c.yr += (hr - c.yr) * Math.min(1, dt * 18);
    const kind = loc.block?.kind, soft = !!kind && kind !== 'station';
    c.surf = kind === 'land' ? 0.84 : kind === 'walk' ? 0.93 : 1;
    this.wasSoft = soft && kind === 'land';
    const wx = c.wx, wz = c.wz;
    this.sideways(dt, v);
    this.marksOf(dt, v, a, b, w);
    if (this.damage > 48 && Math.random() < dt * (this.damage - 40) * 0.32) {
      const o = c.spec.len * 0.34;
      this.fume.engine(c.x + c.fx * o, c.y + 0.95, c.z + c.fz * o, wx, wz, Math.max(0, (this.damage - 62) / 38));
    }
  }

  /** Rubber, smoke and dust under the four wheels. */
  private marksOf(dt: number, v: number, a: number, b: number, w: number): void {
    const c = this.car, wx = c.wx, wz = c.wz;
    for (let i = 0; i < 4; i++) {
      const slip = i < 2 ? c.slipF : c.slipR, f = i < 2 ? a : -b, l = i % 2 ? -w : w;
      const x = c.x + c.fx * f + c.fz * l, z = c.z + c.fz * f - c.fx * l, y = i < 2 ? c.yf : c.yr;
      this.fume.skid(i, x, y, z, wx, wz, 0.17, this.wasSoft ? slip * 0.35 : slip);
      if (this.wasSoft) { if (v > 4 && Math.random() < dt * (3 + v * 0.5 + slip * 18)) this.fume.dust(x, y, z, wx, wz, Math.min(1, v / 16)); }
      else if (slip > 0.22 && Math.random() < dt * 34 * slip) this.fume.tyre(x, y, z, wx, wz, slip);
    }
  }
  /** The same on the race track, where the ground is level and hard. */
  rubber(dt: number): void {
    const c = this.car, L = c.spec.wheelbase;
    this.wasSoft = false;
    this.marksOf(dt, Math.hypot(c.v, c.vy), L * (1 - c.d.front), L * c.d.front, c.spec.wid / 2 - 0.13);
  }

  private slideM = 0;
  private slideT = 0;
  /** How far he gets sideways. */
  private sideways(dt: number, v: number): void {
    const c = this.car, on = c.v > 3 && v > 5.5 && Math.abs(Math.atan2(c.vy, c.v)) > 0.2;
    if (on) { this.slideM += v * dt; this.slideT = 0.35; if (this.slideM > 8) this.hud.setSlide(this.slideM); return; }
    if (this.slideM <= 0) return;
    this.slideT -= dt;
    if (this.slideT > 0 && v > 2) return;
    const s = save().courier, m = this.slideM;
    this.slideM = 0;
    if (m <= 8 || this.time < this.bangT + 0.3) { this.hud.setSlide(0); return; }
    const best = m > 20 && m > s.bestDrift;
    if (m > s.bestDrift) { s.bestDrift = Math.round(m); this.persistT = 2; this.prog.check(); }
    this.hud.setSlide(m, best ? 2 : 1);
    if (best) sfx.coin();
  }

  /** Feed the ear: the car, the traffic around it, the sirens. */
  private hear(dt: number): void {
    const c = this.car, d = this.drv, driving = (this.mode === 'drive' || this.mode === 'race') && this.blocking === 0;
    this.scrapeT -= dt;
    this.sound?.update(this.playing ?? {
      rpm: driving ? c.rpm : c.d.idle, redline: c.d.redline, load: driving ? c.load : 0, speed: driving ? c.v : 0, gas: driving && d.throttle > 0.05, gear: c.gear, shifting: c.shiftT > 0,
      slipF: driving ? c.slipF : 0, slipR: driving ? c.slipR : 0, hand: d.handbrake, soft: this.wasSoft && driving, scrape: c.kmh > 9 && (this.scrapeT > 0 || c.flat) ? 0.5 : 0, inside: this.camView === 2 ? 0.6 : 0,
    }, dt);
    const cam = this.world.camera.position, foot = this.foot.active;
    this.traffic.heard(cam.x, cam.z, foot ? 0 : c.wx, foot ? 0 : c.wz, this.passing);
    this.online?.mates.heard(cam.x, cam.z, foot ? 0 : c.wx, foot ? 0 : c.wz, this.passing);
    this.town?.update(dt, this.passing, -Math.cos(this.camYaw), Math.sin(this.camYaw), this.world.night, 0.5);
  }

  nextView(): void { this.camView = (this.camView + 1) % 3; sfx.tap(); }

  /** Slide the picture left and up by a share of the screen, without changing the perspective. */
  private sized: ResizeObserver | null = null;
  private viewW = 0;
  private viewH = 0;
  private shiftView(fx: number, fy: number): void {
    // asked once and then only when it changes: reading it in every frame makes the browser lay out the page again and again
    this.sized ??= new ResizeObserver(() => { this.viewW = this.view.clientWidth; this.viewH = this.view.clientHeight; });
    if (!this.viewW) { this.sized.observe(this.view); this.viewW = this.view.clientWidth; this.viewH = this.view.clientHeight; }
    const cw = this.viewW, ch = this.viewH;
    const key = fx * 1000 + fy + cw * 7 + ch * 13;
    if (key === this.viewKey) return;
    this.viewKey = key;
    const cam = this.world.camera;
    if ((fx === 0 && fy === 0) || cw === 0) cam.clearViewOffset();
    else cam.setViewOffset(cw, ch, Math.min(190, cw * fx), ch * fy, cw, ch);
  }

  private camPull = 0;
  private camLag = 0;
  private camRoom = 1;
  camDrive(dt: number): void {
    const c = this.car, cam = this.world.camera, portrait = cam.aspect < 1, sp = Math.hypot(c.v, c.vy);
    this.camKmh += (c.kmh - this.camKmh) * Math.min(1, dt * 2.2);
    const { x: jx, y: jy } = this.jolt(dt);
    this.camPush += ((this.nitro.active ? 0.14 : 0) - this.camPush) * Math.min(1, dt * 5);
    this.world.zoom(1 - Math.min(0.13, this.camKmh * 0.0013) - this.camPush);
    if (this.camView === 2 && this.mode !== 'scene') {
      this.camYaw = c.heading;
      const o = this.spec.len * 0.16, y = this.spec.hgt * 0.86;
      cam.position.set(c.x + c.fx * o + jx, c.y + y + jy, c.z + c.fz * o);
      cam.lookAt(c.x + c.fx * 14, c.y + y * 0.62, c.z + c.fz * 14);
      return;
    }
    // look where the car is going, not only where it points: that is what makes a slide readable
    const drift = c.v > 3 ? Math.atan2(c.vy, c.v) * 0.6 : 0;
    this.camYaw += angle(c.heading + drift - this.camYaw) * (1 - Math.exp(-dt * (2.4 + Math.min(2.6, sp * 0.16))));
    this.camYaw = angle(this.camYaw);
    const far = this.camView === 1 ? 1.5 : 1, big = this.spec.len - 4.2 + (this.spec.hgt - 1.5) * 1.6;
    // pulling away the car runs ahead a little, braking it comes back. Never straight from one picture to the next: a crash
    // and the end of a hard stop change the speed at once, and the car would seem to hop to and fro
    this.camPull += (Math.max(-0.32, Math.min(0.45, c.accelNow * 0.05)) - this.camPull) * (1 - Math.exp(-dt * 4));
    this.camLag += (this.camPull - this.camLag) * (1 - Math.exp(-dt * 6));
    // over the roof of the trailer, or he would see nothing but its doors
    const long = !!this.carMesh.tow, full = long ? (portrait ? 21 : 24) + this.camLag : ((portrait ? 7.7 : 6.1) + big * 0.8 + this.camKmh * 0.013 + this.camLag) * far;
    let back = full;
    const up = long ? (portrait ? 10 : 9.6) : ((portrait ? 3.5 : 2.35) + big * 0.35) * (far > 1 ? 1.75 : 1);
    const bx = Math.sin(this.camYaw), bz = Math.cos(this.camYaw);
    for (let i = 0; i < 4; i++) {
      const cx = c.x - bx * back, cz = c.z - bz * back;
      const bs = this.city.collidersNear(cx, cz, this.camBoxes);
      if (!bs.some((b) => insideSolid(b, cx, cz, 0.8))) break;
      back *= 0.68;
    }
    // a wall behind him brings the camera near quickly, and it goes back slowly
    const room = back / full;
    this.camRoom += (room - this.camRoom) * (1 - Math.exp(-dt * (room < this.camRoom ? 14 : 3)));
    back = full * this.camRoom;
    cam.position.set(c.x - bx * back + jx, c.y * 0.5 + up + jy, c.z - bz * back);
    const ahead = long ? (portrait ? 12 : 6) : 5;
    cam.lookAt(c.x + bx * ahead, c.y * 0.5 + 1.15, c.z + bz * ahead);
  }

  /** The parts of the screen that follow the player around. */
  private live(dt: number): void {
    const fly = this.mode === 'fly' ? this.sky : null, foot = this.foot.active || !!fly, at = fly ? fly.eye : foot ? this.foot : this.car, px = at.x, pz = at.z, heading = at.heading;
    this.hud.setSpeed(fly ? fly.kmh : foot ? 0 : this.car.kmh);

    this.navT -= dt;
    if (this.navT <= 0) {
      this.navT = 0.35;
      if (this.target) {
        this.route = fly ? null : foot ? walkRoute(this.city, px, pz, heading, this.target) : planRoute(this.city, px, pz, heading, this.target);
        this.hud.timer = this.works.on ? this.works.timer : this.freight?.on ? this.freight.timer : this.jobs.detour ? '' : this.jobs.timeLeft();
        const changed = this.hud.setNav(this.route, this.target.label);
        const r = this.route ?? { turn: 'straight', turnDist: 1e9, total: 1e9 } as Route;
        // the arrow on the dashboard that the next turn asks for
        this.hintSide = !foot && r.turnDist < 75 ? (r.turn === 'left' ? -1 : r.turn === 'right' ? 1 : 0) : 0;
        const say = r.turn + (r.turn === 'arrive' ? '' : r.turnDist < 70 ? ':now' : '');
        if (!foot && (changed || say !== this.saidTurn) && r.turn !== 'straight') {
          if (r.turn === 'arrive' ? r.total < 60 : r.turnDist < 70) {
            if (say !== this.saidTurn) {
              sfx.nav();
              if (save().settings.voice) speak(t(r.turn === 'left' ? 'c.nav.left' : r.turn === 'right' ? 'c.nav.right' : r.turn === 'keepLeft' ? 'c.nav.keepLeft' : r.turn === 'keepRight' ? 'c.nav.keepRight' : r.turn === 'uturn' ? 'c.nav.uturn' : 'c.nav.arrived'), getLang());
            }
            this.saidTurn = say;
          }
        }
      } else this.hintSide = 0;
      // a sight of the city close by
      for (const sg of this.sights) if (Math.abs(sg.x - px) < SIGHT_R && Math.abs(sg.z - pz) < SIGHT_R && Math.hypot(sg.x - px, sg.z - pz) < SIGHT_R) this.prog.near(sg);
      // the light ahead
      const loc = this.city.locate(px, pz);
      let state: 'g' | 'y' | 'r' | null = null;
      let secs = 0;
      if (!foot && loc.seg) {
        const s = loc.seg;
        const along = this.alongStreet(loc);
        if (Math.abs(along) > 0.5) {
          const n = along > 0 ? s.b : s.a;
          const dd = along > 0 ? s.len - (loc.s ?? 0) : loc.s ?? 0;
          if (n.signal && dd < 95 && this.city.lanes(s, along) > 0) {
            state = this.city.signal(n, s, this.time);
            secs = state === 'r' ? this.city.secondsToGreen(n, s, this.time) : 0;
          }
        }
      }
      this.hud.setSignal(state, secs);
      this.hud.setPlace(this.city.streetAt(px, pz).name + ' · ' + this.city.districtAt(px, pz));
      this.hud.setClock(this.clock, this.clock > SHIFT.endMin - 45);
      this.refreshHud();
      if (this.clock >= SHIFT.endMin && !fly && this.blocking === 0 && !this.jobs.busy() && !this.works.on && !this.freight?.on) {
        // the parcel that is already in the car may still be handed over
        if (this.jobs.inHand() && this.clock < SHIFT.endMin + 240) { if (this.cool('last', 90)) toast(t('c.shift.last'), 'info', 4200); } else { toast(t('c.shift.over'), 'info', 3200); this.endShift(); return; }
      }
      if (this.energy < 18 && this.cool('tired', 40)) toast(t('c.hint.tired'), 'bad', 3600);
      if (this.damage > 70 && !this.wreck.dead && this.cool('dmg', 45)) toast(t('c.hint.damage'), 'bad', 3600);
    }

    this.actT -= dt;
    if (this.actT <= 0) {
      this.actT = 0.15;
      const a = this.acts;
      a.length = 0;
      if (fly) { fly.actions(a); this.hud.setActions(a); return; }
      this.wreck.actions(a);
      if (this.works.on) this.works.actions(a);
      else if (!this.wreck.on) {
        this.street.actions(a);
        if (!a.length) this.calls.actions(a);
        if (!a.length) this.lead?.actions?.(a);
      }
      // while an offer is ringing, the offer card is the only thing to press
      if (this.throwing.on) this.throwing.actions(a);
      else if (this.party.on) this.party.actions(a);
      else if (this.works.on) { this.foot.actions(a); this.taken.actions(a); }
      else if (!a.length && !(this.jobs.offer && this.mode === 'drive')) {
        this.works.actions(a);
        this.jobs.actions(a);
        this.freight?.actions(a);
        this.throwing.actions(a);
        this.biz.actions(a);
        this.places.actions(a);
        this.sky?.actions(a);
        this.foot.actions(a);
        this.taken.actions(a);
        this.repair.actions(a);
        this.horn.actions(a);
        this.temper.actions(a);
        this.online?.actions(a);
        this.jobs.asks(a);
      }
      this.hud.setActions(a.slice(0, 3));
    }
  }

  refreshHud(): void {
    const s = save().courier;
    this.hud.setMoney(s.money);
    this.hud.setGauges(this.damage, this.energy, s.reliability, this.strikes);
  }

  /** Slow the car to a stop without the player (a scene is starting). */
  brakeFor(sec: number): void { this.slow = sec; }

  // ---- for tests and tuning ----------------------------------------------------------------------

  private debug(): Record<string, unknown> {
    return {
      g: this, save,
      tp: (x: number, z: number, heading?: number) => { this.car.place(x, z, heading ?? this.car.heading); this.camYaw = this.car.heading; },
      poi: (type: string, i = 0) => { const p = this.city.pois.filter((q) => q.type === type)[i]; if (p) { this.car.place(p.x, p.z, Math.atan2(p.front.dx, p.front.dz)); this.camYaw = this.car.heading; } return p; },
      toTarget: () => { const tg = this.target; if (tg) { const f = tg.front; this.car.place(tg.x, tg.z, f ? Math.atan2(f.dx, f.dz) : this.car.heading); this.camYaw = this.car.heading; } return tg; },
      run: (sec: number, dt = 1 / 30) => { for (let k = 0; k < sec / dt; k++) this.step(dt); this.draw(); },
      set: (o: Partial<Pick<Game, 'damage' | 'energy' | 'clock' | 'health'>>) => Object.assign(this, o),
    };
  }

  dispose(): void {
    this.offGift();
    this.snow?.dispose();
    this.kings.dispose();
    this.derby?.dispose();
    this.gone = true;
    this.map.close();
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.offVis);
    persist();
    stopEngine();
    stopSiren();
    this.garage.dispose();
    this.online?.dispose();
    this.nitro.dispose();
    this.dizzy.dispose();
    this.wreck.clear();
    this.works.dispose();
    this.freight?.dispose();
    this.sky?.dispose();
    this.throwing.dispose();
    this.party.dispose();
    this.brawl.dispose();
    this.street.dispose();
    this.calls.dispose();
    this.stage?.close(this.world.scene);
    this.foot.dispose();
    this.places.dispose();
    this.yards.dispose();
    this.jobs.dispose();
    this.services.dispose();
    this.peds.dispose();
    this.traffic.dispose();
    this.fume.dispose();
    this.lights.dispose();
    this.town?.stop();
    this.carMesh.free?.();
    this.input.dispose();
    this.hud.dispose();
    this.sized?.disconnect();
    this.mesh.dispose();
    this.beacon.geometry.dispose();
    (this.beacon.material as THREE.Material).dispose();
    this.ring.geometry.dispose();
    (this.ring.material as THREE.Material).dispose();
    this.world.dispose();
    this.el.remove();
    delete (window as unknown as { __sim?: unknown }).__sim;
  }
}
