// The field: a walled place outside the town where the players meet for a game together. There are five: a battle of cars with
// tomatoes, fireworks and melons, football with cars, police against thieves, a platform from which one pushes the others into
// the pool, and paintball on foot. Against other players the server counts (server/src/rooms.ts), alone it is done here.
import * as THREE from 'three';
import '../styles/field.css';
import './strings.arena';
import './strings.field';
import { ARM, COPS, PITCH, PLAY, SUMO, WAR, roll, sumoR, type Act, type Ball, type Field as Kind, type Heat } from '../../server/src/wire';
import { btn, h, svg, vibrate } from '../shared/dom';
import { som, t } from '../shared/i18n';
import { playerName } from '../shared/name';
import { sfx, setSirenVolume } from '../shared/audio';
import { ICON, type Sheet } from '../shared/ui';
import { Builder, canvasTexture } from '../engine/geo';
import { paintMark } from '../engine/brand';
import { KIND, groundMaterial, kinds } from '../engine/surface';
import { insideSolid, pushOut, type Box, type Push, type Solid } from '../engine/solid';
import { buildCar, type CarMesh } from '../engine/cars';
import { animatePerson, buildPerson, type Person } from '../engine/people';
import type { DriveInput } from '../engine/vehicle';
import { carById } from './config';
import { prizeFor, type Outing } from './derby';
import { mmss } from './jobs';
import { OUT } from './place';
import type { Fighter } from './together';
import type { Game, Mode } from './game';

/** where it lies: outside the town */
const CX = 420, CZ = OUT, NOON = 11 * 60, TOP = 1.6;
const C = { sand: 0xc2ab7c, grass: 0x6fa04e, dark: 0x5f9142, road: 0x5c6066, wall: 0xd8d2c4, red: 0xd8232f, blue: 0x2f7bff, rust: 0xb5673a, steel: 0x3a3f46, white: 0xf2f2ee, water: 0x2aa7c9, tile: 0xe9e2d0 };
const SIDE = [0xe0242f, 0x2f7bff], SIDE_CSS = ['#ec1f2d', '#2f7bff'];
/** x, z, width, depth, height, colour: every one stands on the other side too, so that no corner is better than another */
type Thing = [number, number, number, number, number, number];
interface Place { rx: number; rz: number; things: Thing[]; spots: [number, number][] }
const PLACES: Record<Kind, Place> = {
  war: { rx: 62, rz: 62, things: [[0, 0, 9, 9, 3, C.wall], [22, 4, 3, 14, 2.4, C.red], [6, 27, 14, 3, 2.4, C.blue], [36, 30, 6, 6, 2.2, C.rust], [33, -16, 12, 3, 2.4, C.rust], [12, -38, 3, 12, 2.4, C.blue], [50, 6, 3, 10, 2.2, C.wall]], spots: [[0, 14], [14, -12], [-14, 12], [44, 44], [-44, -44], [44, -44], [-44, 44], [28, 14], [-28, -14]] },
  ball: { rx: PITCH.x, rz: PITCH.z, things: [], spots: [] },
  cops: { rx: 78, rz: 62, things: [[14, 12, 16, 12, 4.5, C.wall], [40, 12, 16, 12, 5.5, C.rust], [64, 12, 12, 12, 4, C.tile], [14, 38, 16, 14, 5, C.tile], [40, 38, 16, 14, 4, C.wall], [64, 38, 12, 14, 5.5, C.rust], [14, -12, 16, 12, 5, C.rust], [40, -12, 16, 12, 4, C.tile], [64, -12, 12, 12, 5, C.wall], [14, -38, 16, 14, 4, C.wall], [40, -38, 16, 14, 5.5, C.tile], [64, -38, 12, 14, 4.5, C.rust]], spots: [] },
  sumo: { rx: 60, rz: 60, things: [], spots: [] },
  paint: { rx: 34, rz: 24, things: [[0, 0, 5, 5, 1.9, C.rust], [10, 9, 6, 1.6, 1.5, C.red], [9, -8, 1.6, 6, 1.5, C.blue], [20, 2, 1.8, 8, 1.6, C.wall], [20, 16, 5, 1.8, 1.5, C.blue], [21, -15, 5, 1.8, 1.5, C.red], [1, 16, 4, 1.8, 1.6, C.wall], [28, 8, 1.6, 4, 1.4, C.rust], [28, -7, 1.6, 4, 1.4, C.wall]], spots: [] },
};
const angle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

interface Bot { x: number; z: number; vx: number; vz: number; heading: number; v: number; kx: number; kz: number; gx: number; gz: number; goT: number; wait: number; stuck: number; skill: number; len: number; wid: number; mesh: CarMesh | null; man: Person | null; spin: number }
interface Foe { id: number; name: string; pts: number; hp: number; out: number; safe: number; shield: number; side: number; /** off the platform */ fell: number; bot: Bot | null; ring: THREE.Mesh; tag: HTMLElement | null; lit: THREE.Group | null }
interface Shot { w: number; by: Foe; x: number; z: number; y: number; vx: number; vz: number; vy: number; left: number; mesh: THREE.Mesh }
interface Melon { by: Foe; x: number; z: number; at: number; mesh: THREE.Mesh }
interface At { x: number; z: number; vx: number; vz: number; heading: number }

export interface Entry { ids: number[]; id: number; go: number; sides?: Record<number, 0 | 1>; send: ((x: Act) => void) | null; quit: () => void; name: (id: number) => string }
const BOTS = ['Matiz aka', 'Damasbek', 'Tikochi', 'Nexiya opa', 'Labo tog‘a', 'Gonshik', 'Jentra xola'], BOT_CARS = ['matiz', 'damas', 'tico', 'nexia', 'spark', 'cobalt', 'gentra'];
const MANY: Record<Kind, number> = { war: 5, ball: 4, cops: 6, sumo: 6, paint: 6 };
/** Against the bots. */
export const alone = (k: Kind): Entry => {
  const ids = Array.from({ length: MANY[k] }, (_, i) => i), cop = Math.floor(Math.random() * 3), sides: Record<number, 0 | 1> = {};
  for (const i of ids) sides[i] = k === 'cops' ? (i === cop || i === 5 ? 1 : 0) : ((i % 2) as 0 | 1);
  return { ids, id: 0, go: performance.now() + 5200, sides, send: null, quit: () => undefined, name: (id) => (id ? BOTS[(id - 1) % BOTS.length] : playerName() || t('ta.you')) };
};

const push: Push = { nx: 0, nz: 0, pen: 0 };
const G = {
  tomato: new THREE.SphereGeometry(0.28, 10, 8), paint: new THREE.SphereGeometry(0.11, 8, 6), rocket: new THREE.ConeGeometry(0.2, 1.1, 8).rotateX(Math.PI / 2), melon: new THREE.SphereGeometry(0.55, 14, 10).scale(1, 0.82, 1.25),
  splat: new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), ring: new THREE.RingGeometry(1.5, 1.75, 40).rotateX(-Math.PI / 2), box: new THREE.BoxGeometry(1.3, 1.3, 1.3), bubble: new THREE.SphereGeometry(2.6, 20, 14), lamp: new THREE.BoxGeometry(0.5, 0.2, 0.3), gun: new THREE.CylinderGeometry(0.05, 0.05, 0.42, 8).rotateX(Math.PI / 2),
};

export class Field implements Outing, Fighter {
  private p: Place;
  private back: { mode: Mode; foot: boolean; x: number; z: number; heading: number; yaw: number; time: number; car: string; ring: boolean; beacon: boolean };
  private group = new THREE.Group();
  private trash: { dispose: () => void }[] = [];
  private walls: Box[] = [];
  private looks: { b: Box; hgt: number; col: number }[] = [];
  private foes = new Map<number, Foe>();
  private me: Foe;
  private order: Foe[] = [];
  private drv: DriveInput = { steer: 0, throttle: 0, brake: 0, handbrake: false };
  private on = false; private count = 9; private overT = -1; private lostT = 0; private listT = 0; private sayT = 0; private warned = false; private gone = false;
  private heat: Heat | null = null;
  private sheet: Sheet | null = null;
  private flying: Shot[] = [];
  private melons: Melon[] = [];
  private splats: THREE.Mesh[] = []; private splatN = 0;
  private boxes: { mesh: THREE.Mesh; till: number }[] = [];
  private arms = [0, 0, 0, 0, 0];
  private loadT = 0; private holding = false; private keyed = false; private ramT = 0; private askT = 0; private kickT = 0; private catchT = 0; private hornT = 0;
  private ball: (Ball & { still: number; ex: number; ez: number; mesh: THREE.Mesh }) | null = null;
  private disc: THREE.Mesh | null = null;
  private score: [number, number] = [0, 0];
  /** who has touched the ball last */
  private last: Foe | null = null;
  /** after a goal everybody goes back to his half */
  private backT = 0;
  private v = new THREE.Vector3();
  private mats = new Map<number, THREE.MeshStandardMaterial>();
  private ui: HTMLElement;
  private placeEl = h('b'); private ptsEl = h('b'); private timeEl = h('span');
  private big = h('div', { class: 'dr-big' }); private list = h('div', { class: 'dr-list' }); private life = h('div', { class: 'fd-life' }, h('i'));
  private map = h('canvas', { class: 'dr-map', width: 200, height: 200 });
  private fireB: HTMLButtonElement; private picks: HTMLButtonElement[] = [];
  private quitB: HTMLElement; private sure = 0;
  private arrow = h('div', { class: 'fd-arrow hidden', html: '<svg viewBox="0 0 24 24"><path d="M12 2l8 18-8-5-8 5z" fill="currentColor"/></svg>' });

  // ---- on foot (paintball): the same shape as a fighter in a hall, so that the others see him walk ------------------------
  readonly held = null; readonly loaded = false; readonly y = 0;
  active: boolean; x = 0; z = 0; heading = 0; vx = 0; vz = 0; down = 0; reel = 0; pace = 0;
  person: Person | null = null;
  private yaw = 0; private aimT = 0;

  constructor(private g: Game, private kind: Kind, private e: Entry) {
    g.taken.giveUp();
    const c = g.car, f = g.foot;
    this.p = PLACES[kind];
    this.active = kind === 'paint';
    this.back = { mode: g.mode, foot: f.active, x: c.x, z: c.z, heading: c.heading, yaw: g.camYaw, time: g.time, car: g.spec.id, ...g.signs() };
    g.curtain(1.1, t('cb.k.' + kind), '');
    setSirenVolume(0);
    f.active = false;
    if (f.person) f.person.group.visible = false;
    this.build();
    // the tank stays at home: it would push everybody about
    if (g.armoured && !this.active) g.setCar('cobalt');
    for (const id of e.ids) this.foes.set(id, this.foe(id));
    this.me = this.foes.get(e.id) ?? this.foe(e.id);
    this.foes.set(e.id, this.me);
    if (!e.send) for (const q of this.foes.values()) if (q !== this.me) q.bot = this.robot(q);
    this.put(this.me, this.start(this.me));
    if (this.active) {
      this.person = buildPerson(g.me); g.world.scene.add(this.person.group); this.hand(this.person, this.me.side);
      g.hall = this;
    }
    g.world.setTime(NOON); g.mesh.setNight(g.world.night);
    this.quitB = h('button', { type: 'button', class: 'icon-btn dr-quit', 'aria-label': t('c.dr.quit'), onclick: () => this.leaveAsk() }, svg(ICON.close), h('span', null, t('c.dr.quit')));
    this.fireB = btn(t('fd.fire'), () => undefined, 'btn btn-fire ta-fire');
    this.fireB.addEventListener('pointerdown', (x) => { x.preventDefault(); this.holding = true; this.fireB.setPointerCapture?.(x.pointerId); });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) this.fireB.addEventListener(k, () => { this.holding = false; });
    this.picks = [[ARM.rocket, '🚀'], [ARM.melon, '🍈'], [ARM.shield, '🛡️']].map(([w, icon]) => { const b = h('button', { type: 'button', class: 'fd-pick', 'data-n': '0' }, h('span', null, icon), h('i', null, '0')) as HTMLButtonElement; b.addEventListener('pointerdown', (x) => { x.preventDefault(); this.use(w as number); }); return b; });
    const team = kind === 'ball' || kind === 'paint', war = kind === 'war', shoots = war || kind === 'paint';
    this.ui = h('div', { class: 'derby arena field fd-' + kind },
      h('div', { class: 'dr-top' }, h('div', { class: 'dr-place' + (team ? ' fd-score' : '') }, this.placeEl, team ? null : h('small', null, kind === 'cops' || kind === 'sumo' ? '' : t('c.dr.place'))), h('div', { class: 'dr-lap' }, this.ptsEl, this.timeEl), shoots ? this.life : null),
      this.list, this.map, this.arrow, shoots ? this.fireB : null, war ? h('div', { class: 'fd-picks' }, ...this.picks) : null, this.quitB, this.big);
    g.el.appendChild(this.ui);
    g.setMode('race');
    g.input.setMode('none');
    window.addEventListener('keyup', this.freed); window.addEventListener('blur', this.freed);
    this.rank(); this.lives();
  }
  private freed = (): void => { if (this.keyed) this.keyed = this.holding = false; };

  // ---- what stands there -----------------------------------------------------------------------------------------------

  private mat(col: number, glow = 0): THREE.MeshStandardMaterial {
    const k = col * 4 + (glow ? 1 : 0);
    let m = this.mats.get(k);
    if (!m) { m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, emissive: glow ? col : 0, emissiveIntensity: glow }); this.mats.set(k, m); this.trash.push(m); }
    return m;
  }
  private build(): void {
    const { rx, rz, things } = this.p, kind = this.kind, put = (geo: THREE.BufferGeometry, m: THREE.Material, cast = false): THREE.Mesh => { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; o.castShadow = cast; this.group.add(o); this.trash.push(geo, m); return o; };
    const land = new Builder(), solid = new Builder(), far = 150, floor = kind === 'ball' ? C.grass : kind === 'cops' ? C.road : kind === 'sumo' ? C.water : C.sand;
    for (const [x0, z0, x1, z1] of [[-rx - far, -rz - far, rx + far, -rz], [-rx - far, rz, rx + far, rz + far], [-rx - far, -rz, -rx, rz], [rx, -rz, rx + far, rz]]) land.floor(CX + x0, CZ + z0, CX + x1, CZ + z1, 0.004, C.grass);
    if (kind === 'ball') for (let i = 0; i < 10; i++) land.floor(CX - rx + i * 8, CZ - rz, CX - rx + (i + 1) * 8, CZ + rz, 0.004, i % 2 ? C.grass : C.dark);
    else if (kind !== 'sumo') land.floor(CX - rx, CZ - rz, CX + rx, CZ + rz, 0.004, floor);
    put(kinds(land.build(), new Map([[C.sand, KIND.soil], [C.grass, KIND.grass], [C.dark, KIND.grass]])), groundMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const box = new THREE.BoxGeometry(1, 1, 1), m4 = new THREE.Matrix4();
    const block = (x: number, y: number, z: number, w: number, hh: number, d: number, col: number): void => solid.add(box, m4.makeScale(w, hh, d).setPosition(CX + x, y, CZ + z), col);
    for (const [x, z, w, d, hgt, col] of things) for (const s of x || z ? [1, -1] : [1]) {
      const b = { x0: CX + x * s - w / 2, x1: CX + x * s + w / 2, z0: CZ + z * s - d / 2, z1: CZ + z * s + d / 2 };
      if (this.walls.some((o) => o.x0 === b.x0 && o.z0 === b.z0)) continue;
      this.walls.push(b); this.looks.push({ b, hgt, col });
      block(x * s, hgt / 2, z * s, w, hgt, d, col); block(x * s, hgt + 0.06, z * s, w + 0.25, 0.14, d + 0.25, C.steel);
      // houses of the mahalla: doors and windows, painted on in relief
      if (kind === 'cops') for (const q of [-1, 1]) { for (let i = -1; i <= 1; i++) block(x * s + i * (w / 3.4), hgt * 0.55, z * s + q * (d / 2 + 0.03), i ? 1.7 : 1.3, i ? 1.4 : hgt * 0.8, 0.08, i ? 0x8fc4dd : 0x5a3a22); block(x * s + q * (w / 2 + 0.03), hgt * 0.55, z * s, 0.08, 1.4, 2.2, 0x8fc4dd); }
      if (kind === 'paint') { block(x * s, hgt * 0.62, z * s, w + 0.1, 0.18, d + 0.1, C.white); }
    }
    const goal = kind === 'ball' ? PITCH.goal : 0, low = kind === 'paint' ? 1.6 : kind === 'ball' ? 1.5 : 2.2;
    for (const s of [-1, 1]) {
      for (let q = -rx + 2.5; q < rx; q += 5) block(q, low / 2, s * (rz + 0.4), 4.95, low, 0.8, Math.round((q + rx) / 5) % 2 ? C.white : C.red);
      for (let q = -rz + 2; q < rz; q += 4) if (Math.abs(q) > goal) block(s * (rx + 0.4), low / 2, q, 0.8, low, 3.95, Math.round((q + rz) / 4) % 2 ? C.white : kind === 'ball' ? SIDE[s < 0 ? 0 : 1] : C.red);
      if (goal) {
        const col = SIDE[s < 0 ? 0 : 1];
        for (const q of [-1, 1]) block(s * rx, 2, q * goal, 0.4, 4, 0.4, C.white);
        block(s * rx, 4, 0, 0.4, 0.4, goal * 2 + 0.4, C.white);
        block(s * (rx + 6), 1.8, 0, 0.3, 3.6, goal * 2, col); for (const q of [-1, 1]) block(s * (rx + 3), 1.8, q * goal, 6, 3.6, 0.3, col);
      }
      for (const q of [-1, 1]) { block(s * (rx + 2), 5, q * (rz + 2), 0.5, 10, 0.5, C.steel); block(s * (rx + 1.4), 10, q * (rz + 1.4), 2.4, 1.2, 2.4, C.white); }
    }
    if (kind === 'ball') {
      for (const x of [-rx + 0.2, 0, rx - 0.2]) block(x, 0.012, 0, 0.3, 0.012, rz * 2, C.white);
      const ring = put(new THREE.RingGeometry(6.8, 7.1, 60).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.white })); ring.position.set(CX, 0.03, CZ);
    }
    // round it all: walls to drive against. Behind a goal there is a pocket.
    const B = 6, W = (x0: number, x1: number, z0: number, z1: number): void => { this.walls.push({ x0: CX + x0, x1: CX + x1, z0: CZ + z0, z1: CZ + z1 }); };
    W(-rx - B, rx + B, -rz - B, -rz); W(-rx - B, rx + B, rz, rz + B);
    if (goal) for (const s of [-1, 1]) { const a = s * rx, b = s * (rx + B), x0 = Math.min(a, b), x1 = Math.max(a, b); W(x0, x1, -rz, -goal); W(x0, x1, goal, rz); W(x0 + s * B, x1 + s * B, -goal, goal); }
    else { W(-rx - B, -rx, -rz, rz); W(rx, rx + B, -rz, rz); }
    box.dispose();
    put(solid.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), true);
    if (kind === 'sumo') {
      const water = put(new THREE.PlaneGeometry(rx * 2, rz * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: C.water, roughness: 0.12, metalness: 0.1 })); water.position.set(CX, 0.05, CZ);
      const tex = canvasTexture(512, 512, (x, w) => { const m = w / 2; x.fillStyle = '#e9e2d0'; x.fillRect(0, 0, w, w); for (let i = 7; i > 0; i--) { x.beginPath(); x.arc(m, m, (m * i) / 7, 0, 7); x.fillStyle = i % 2 ? '#d8232f' : '#f4efe2'; x.fill(); } x.fillStyle = '#1d4f8f'; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; x.save(); x.translate(m + Math.cos(a) * m * 0.78, m + Math.sin(a) * m * 0.78); x.rotate(a + Math.PI / 4); x.fillRect(-14, -14, 28, 28); x.restore(); } }, false);
      this.trash.push(tex);
      const side = new THREE.MeshStandardMaterial({ color: 0xb9b09a, roughness: 0.8 }), top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), geo = new THREE.CylinderGeometry(1, 1.03, TOP, 72);
      this.disc = new THREE.Mesh(geo, [side, top, side]); this.disc.receiveShadow = true; this.disc.position.set(CX, TOP / 2, CZ); this.disc.scale.set(SUMO.from, 1, SUMO.from);
      this.group.add(this.disc); this.trash.push(geo, side, top);
    }
    if (kind === 'ball') {
      const tex = canvasTexture(256, 128, (x, w, hh) => { x.fillStyle = '#fafafa'; x.fillRect(0, 0, w, hh); x.fillStyle = '#16181c'; for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(((i + (r % 2) / 2) * w) / 6 + 12, r * 36 + 10, 11, 0, 7); x.fill(); } }, false), geo = new THREE.SphereGeometry(PITCH.r, 26, 18), m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }), mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = true; this.group.add(mesh); this.trash.push(tex, geo, m);
      this.ball = { x: 0, z: 0, vx: 0, vz: 0, still: 0, ex: 0, ez: 0, mesh };
    }
    if (this.p.spots.length) {
      const tex = canvasTexture(128, 128, (x, w) => { x.fillStyle = '#f7b500'; x.fillRect(0, 0, w, w); x.strokeStyle = '#7a4d00'; x.lineWidth = 12; x.strokeRect(6, 6, w - 12, w - 12); x.fillStyle = '#fff'; x.font = '900 92px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', w / 2, w / 2 + 6); }, false), m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: 0x7a4d00, emissiveIntensity: 0.35 });
      this.trash.push(tex, m);
      for (const [x, z] of this.p.spots) { const o = new THREE.Mesh(G.box, m); o.castShadow = true; o.position.set(CX + x, 1.1, CZ + z); this.group.add(o); this.boxes.push({ mesh: o, till: 0 }); }
    }
    const tex = canvasTexture(1024, 160, (x, w, hh) => { x.fillStyle = '#c4161f'; x.fillRect(0, 0, w, hh); paintMark(x, 'fargo', true, w / 2 - 330, hh / 2 - 48, 660, () => undefined); }, false), sign = new THREE.MeshBasicMaterial({ map: tex }), sg = new THREE.PlaneGeometry(20, 3.1);
    this.trash.push(tex, sign, sg);
    for (const s of [-1, 1]) { const m = new THREE.Mesh(sg, sign); m.position.set(CX, low + 2, CZ + s * (rz + 0.9)); m.rotation.y = s > 0 ? Math.PI : 0; this.group.add(m); }
    this.g.world.scene.add(this.group);
  }

  // ---- who is there ----------------------------------------------------------------------------------------------------

  private foe(id: number): Foe {
    const side = this.kind === 'war' || this.kind === 'sumo' ? -1 : this.e.sides?.[id] ?? this.e.ids.indexOf(id) % 2, ring = new THREE.Mesh(G.ring, this.mat(side < 0 ? (id === this.e.id ? 0xffd23f : 0xffffff) : SIDE[side], 0.5));
    ring.visible = side >= 0; if (this.active) ring.scale.setScalar(0.36);
    this.group.add(ring);
    return { id, name: this.e.name(id), pts: 0, hp: WAR.hp, out: 0, safe: 0, shield: 0, side, fell: 0, bot: null, ring, tag: null, lit: null };
  }
  /** Where he stands when it begins, or begins anew for him. */
  private start(q: Foe): { x: number; z: number; heading: number } {
    const all = this.e.ids, k = this.kind, i = all.indexOf(q.id), mates = all.filter((id) => (this.foes.get(id)?.side ?? this.e.sides?.[id]) === q.side), n = Math.max(0, mates.indexOf(q.id));
    if (k === 'ball' || k === 'paint') { const s = q.side ? 1 : -1, x = s * (k === 'ball' ? 17 + (n % 2) * 9 : 30.5), z = (n - (mates.length - 1) / 2) * (k === 'ball' ? 7 : 4); return { x: CX + x, z: CZ + clamp(z, -this.p.rz + 3, this.p.rz - 3), heading: s > 0 ? -Math.PI / 2 : Math.PI / 2 }; }
    if (k === 'cops') { const x = q.side ? (n - 1) * 5 : (i % 2 ? 1 : -1) * 52, z = q.side ? 0 : [25, -25, 0, 50, -50][Math.floor(i / 2) % 5]; return { x: CX + x, z: CZ + z, heading: x > 0 ? -Math.PI / 2 : Math.PI / 2 }; }
    const a = (i / Math.max(2, all.length)) * Math.PI * 2 + 0.3, r = k === 'sumo' ? 23 : 53, x = Math.sin(a) * r, z = Math.cos(a) * r;
    return { x: CX + x, z: CZ + z, heading: a + Math.PI };
  }
  private put(q: Foe, p: { x: number; z: number; heading: number }): void {
    if (q.bot) { Object.assign(q.bot, p, { v: 0, vx: 0, vz: 0, kx: 0, kz: 0, goT: 0 }); return; }
    if (q !== this.me) return;
    if (this.active) { this.x = p.x; this.z = p.z; this.heading = this.yaw = p.heading; this.vx = this.vz = 0; return; }
    const c = this.g.car;
    c.place(p.x, p.z, p.heading); this.vx = this.vz = 0; c.yf = c.yr = this.level;
    this.g.refreshCar(); this.g.carMesh.group.visible = true; this.g.camYaw = p.heading;
  }
  /** how high the ground is that one drives on */
  get level(): number { return this.kind === 'sumo' ? TOP : 0; }
  private robot(q: Foe): Bot {
    const p = this.start(q), n = q.id, b: Bot = { ...p, vx: 0, vz: 0, v: 0, kx: 0, kz: 0, gx: CX, gz: CZ, goT: 0, wait: 1 + n * 0.4, stuck: 0, skill: 0.72 + (n % 4) * 0.08, len: 4, wid: 1.7, mesh: null, man: null, spin: 0 };
    if (this.active) {
      const L = [0x1f8a4c, 0x7b4bb3, 0xd17a1d, 0x2c6fb7, 0x8f2f3b];
      b.man = buildPerson({ shirt: L[n % 5], pants: 0x2f3b52, skin: 0xc9956a, hair: 0x1c1512 }); this.hand(b.man, q.side); this.group.add(b.man.group); return b;
    }
    const s = carById(BOT_CARS[(n - 1) % BOT_CARS.length]) ?? carById('cobalt');
    b.len = s.len; b.wid = s.wid;
    b.mesh = buildCar({ body: s.body, model: s.model, len: s.len, wid: s.wid, hgt: s.hgt, wheelR: s.wheelR }, { color: [0x2f7bff, 0xf59e0b, 0x17a34a, 0xa855f7, 0xec4899, 0x0ea5b7, 0xf2f2ee][(n - 1) % 7] });
    this.g.world.scene.add(b.mesh.group);
    return b;
  }
  /** The marker he shoots paint with: a toy in the colour of his side. */
  private hand(p: Person, side: number): void { const m = new THREE.Mesh(G.gun, this.mat(SIDE[Math.max(0, side)], 0.3)); m.position.set(0, -0.3, 0.12); (p.bones[5] ?? p.group).add(m); }

  private alive(q: Foe): boolean { return !q.fell && performance.now() >= q.out; }
  private at(q: Foe): At | null {
    if (q === this.me) return this.active ? this : { x: this.g.car.x, z: this.g.car.z, vx: this.g.car.wx, vz: this.g.car.wz, heading: this.g.car.heading };
    if (q.bot) return q.bot;
    const m = this.g.online?.mates.list.get(q.id), s = this.active ? m?.man : m?.car;
    if (!m?.last || !s?.on || Math.abs(s.x - CX) > this.p.rx + 9 || Math.abs(s.z - CZ) > this.p.rz + 9) return null;
    return { x: s.x, z: s.z, vx: m.last.vx, vz: m.last.vz, heading: s.heading };
  }
  private near(x: number, z: number, r = 8): Solid[] { const out: Solid[] = []; for (const b of this.walls) if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) out.push(b); return out; }
  private clear(ax: number, az: number, bx: number, bz: number, pad = 0): boolean { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 1.2); for (let i = 1; i < n; i++) { const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n; if (this.walls.some((b) => insideSolid(b, x, z, pad))) return false; } return true; }
  private enemy(a: Foe, b: Foe): boolean { return a !== b && (a.side < 0 || a.side !== b.side); }

  has(id: number): boolean { return !!this.e.send && this.foes.has(id); }
  placeOf(id: number): number { return this.kind === 'war' ? this.order.findIndex((q) => q.id === id) + 1 : 0; }
  /** bumping is counted here, not by the town */
  air(): boolean { return true; }
  /** the point the light and the sound follow */
  get eye(): { x: number; z: number; yaw: number } | null { return this.active ? { x: this.x, z: this.z, yaw: this.yaw } : null; }

  // ---- what they do to each other -------------------------------------------------------------------------------------------

  key(k: string): void {
    if (k === 'f' || k === 'e' || k === 'enter') this.keyed = this.holding = true;
    else if (k === '1') this.use(ARM.rocket); else if (k === '2') this.use(ARM.melon); else if (k === '3') this.use(ARM.shield);
  }
  /** the round button of a walker */
  hit(): void { this.fire(this.me, ARM.paint); }
  turnTo(x: number, z: number): void { this.heading = Math.atan2(x - this.x, z - this.z); }
  fall(): void { /* paint knocks nobody over */ }

  private use(w: number): void {
    if (this.arms[w] <= 0) { sfx.bad(); return; }
    if (this.fire(this.me, w)) { this.arms[w]--; this.shelf(); }
  }
  private shelf(): void { this.picks.forEach((b, i) => { const n = this.arms[[ARM.rocket, ARM.melon, ARM.shield][i]]; b.dataset.n = String(Math.min(1, n)); b.lastElementChild!.textContent = String(n); }); }
  /** The best one to aim at: before him, near, and not behind a wall. */
  private target(q: Foe, wide = 0.55, most = 58): { p: At; q: Foe } | null {
    const a = this.at(q);
    if (!a) return null;
    let best: { p: At; q: Foe } | null = null, bk = 1e9;
    for (const o of this.foes.values()) {
      if (!this.enemy(q, o) || !this.alive(o)) continue;
      const p = this.at(o);
      if (!p) continue;
      const d = Math.hypot(p.x - a.x, p.z - a.z), off = Math.abs(angle(Math.atan2(p.x - a.x, p.z - a.z) - (q === this.me && this.active ? this.yaw : a.heading)));
      if (d > most || off > wide || !this.clear(a.x, a.z, p.x, p.z)) continue;
      const k = off * 30 + d;
      if (k < bk) { bk = k; best = { p, q: o }; }
    }
    return best;
  }
  private fire(q: Foe, w: number, miss = 0): boolean {
    const a = this.at(q), mine = q === this.me;
    if (!a || !this.on || !this.alive(q) || (mine && (this.sheet || this.loadT > 0))) return false;
    if ((this.kind === 'war') === (w === ARM.paint) || (this.kind !== 'war' && this.kind !== 'paint')) return false;
    if (mine) this.loadT = WAR.load[w] / 1000;
    let dir = mine && this.active ? this.yaw : a.heading;
    if (w !== ARM.melon && w !== ARM.shield) {
      const m = this.target(q, w === ARM.paint ? 0.4 : 0.6), v = SPEED[w];
      if (m) { const d = Math.hypot(m.p.x - a.x, m.p.z - a.z) / v; dir = Math.atan2(m.p.x + m.p.vx * d - a.x, m.p.z + m.p.vz * d - a.z); }
    }
    dir += (Math.random() - 0.5) * miss;
    if (mine && this.active) { this.heading = dir; this.aimT = 0.4; }
    this.shoot(q, w, a.x, a.z, dir);
    if (mine) this.e.send?.({ k: 'fire', w, x: Math.round(a.x * 100) / 100, z: Math.round(a.z * 100) / 100, a: Math.round(angle(dir) * 1000) / 1000 });
    return true;
  }
  /** What everybody sees of it. */
  private shoot(q: Foe, w: number, x: number, z: number, a: number): void {
    const fx = Math.sin(a), fz = Math.cos(a), g = this.g, me = this.at(this.me), far = me ? Math.hypot(me.x - x, me.z - z) : 0, vol = Math.max(0.1, 1 - far / 70);
    if (w === ARM.shield) { q.shield = performance.now() + WAR.shield; if (q === this.me) sfx.nitro(); return; }
    if (w === ARM.melon) {
      const m = new THREE.Mesh(G.melon, this.mat(0xb7c94a)); m.position.set(x - fx * 3.4, 0.45, z - fz * 3.4); m.castShadow = true; this.group.add(m);
      this.melons.push({ by: q, x: m.position.x, z: m.position.z, at: performance.now() + 900, mesh: m });
      if (this.melons.length > 40) this.drop(this.melons[0]);
      if (vol > 0.4) sfx.knock();
      return;
    }
    const paint = w === ARM.paint, rocket = w === ARM.rocket, mesh = new THREE.Mesh(paint ? G.paint : rocket ? G.rocket : G.tomato, paint ? this.mat(SIDE[Math.max(0, q.side)], 0.4) : rocket ? this.mat(0xffc02e, 0.6) : this.mat(0xe0301e)), v = SPEED[w], from = paint ? 0.7 : 2.3;
    mesh.position.set(x + fx * from, paint ? 1.35 : 1.25, z + fz * from); mesh.rotation.y = a;
    this.group.add(mesh);
    this.flying.push({ w, by: q, x: mesh.position.x, z: mesh.position.z, y: mesh.position.y, vx: fx * v, vz: fz * v, vy: paint ? 1.2 : rocket ? 0 : 2, left: rocket ? 2.4 : 1.6, mesh });
    if (far < 60) { if (rocket) sfx.whoosh(); else sfx.swing(); }
  }
  private splat(x: number, y: number, z: number, col: number, r = 0.7): void {
    let m = this.splats[this.splatN % 50];
    if (!m) { m = new THREE.Mesh(G.splat, this.mat(col)); this.splats.push(m); this.group.add(m); } else m.material = this.mat(col);
    this.splatN++;
    const k = r * rnd(0.7, 1.2);
    m.position.set(x + rnd(-0.3, 0.3), y > 0.5 ? y : 0.02 + (this.splatN % 50) * 0.0006, z + rnd(-0.3, 0.3)); m.scale.set(k, 1, k * rnd(0.6, 1)); m.rotation.y = rnd(0, 6);
  }
  private fly(dt: number): void {
    const g = this.g;
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const s = this.flying[i];
      s.left -= dt;
      if (s.w === ARM.rocket) {
        // fireworks go after whoever is before them
        const a = Math.atan2(s.vx, s.vz); let best: At | null = null, bd = 45;
        for (const o of this.foes.values()) { const p = this.enemy(s.by, o) && this.alive(o) ? this.at(o) : null; if (!p) continue; const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < bd && Math.abs(angle(Math.atan2(p.x - s.x, p.z - s.z) - a)) < 1) { bd = d; best = p; } }
        if (best) { const w = a + clamp(angle(Math.atan2(best.x - s.x, best.z - s.z) - a), -1, 1) * Math.min(1, dt * 3.6), v = SPEED[ARM.rocket]; s.vx = Math.sin(w) * v; s.vz = Math.cos(w) * v; }
        s.mesh.rotation.y = Math.atan2(s.vx, s.vz);
        if (Math.random() < dt * 60) g.fume.engine(s.x, s.y, s.z, -s.vx * 0.1, -s.vz * 0.1, 0.35);
      } else s.vy -= dt * (s.w === ARM.paint ? 5 : 7);
      s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt;
      s.mesh.position.set(s.x, s.y, s.z);
      let end = s.left <= 0 || s.y < 0.06, who: Foe | null = null;
      if (!end && this.walls.some((b) => insideSolid(b, s.x, s.z, 0)) && s.y < 2.4) end = true;
      for (const o of this.foes.values()) {
        if (who || !this.alive(o) || (o === s.by) || (s.by.side >= 0 && o.side === s.by.side)) continue;
        const p = this.at(o);
        if (p && Math.hypot(p.x - s.x, p.z - s.z) < (this.active ? 0.62 : 2.1) && s.y < 2.3) who = o;
      }
      if (!end && !who) continue;
      s.mesh.removeFromParent(); this.flying.splice(i, 1);
      if (s.w === ARM.rocket) { g.fume.flash(s.x, 1.2, s.z, 5); g.fume.sparks(s.x, 1.2, s.z, 0, 0, 0, 0, 14); if (this.dist(s.x, s.z) < 60) sfx.boom(0.6); }
      else { this.splat(s.x, who || s.y > 0.4 ? 0 : 0, s.z, s.w === ARM.paint ? SIDE[Math.max(0, s.by.side)] : 0xd62a18, s.w === ARM.paint ? 0.35 : 0.9); if (this.dist(s.x, s.z) < 40) sfx.splat(); }
      if (who) this.strike(s.by, who, s.w);
    }
    const now = performance.now();
    for (const m of [...this.melons]) {
      if (now < m.at) { m.mesh.rotation.y += dt * 4; continue; }
      for (const o of this.foes.values()) { if (!this.alive(o)) continue; const p = this.at(o); if (p && Math.hypot(p.x - m.x, p.z - m.z) < 2.4) { if (m.by === this.me || !this.e.send) this.strike(m.by, o, ARM.melon); this.pop(m); break; } }
    }
  }
  private dist(x: number, z: number): number { const p = this.at(this.me); return p ? Math.hypot(p.x - x, p.z - z) : 0; }
  private drop(m: Melon): void { m.mesh.removeFromParent(); this.melons = this.melons.filter((q) => q !== m); }
  private pop(m: Melon): void { this.drop(m); this.g.fume.flash(m.x, 0.8, m.z, 5); for (let i = 0; i < 6; i++) this.splat(m.x + rnd(-2.4, 2.4), 0, m.z + rnd(-2.4, 2.4), i % 2 ? 0xffd9a0 : 0xb7c94a, 0.8); if (this.dist(m.x, m.z) < 70) sfx.boom(0.7); }
  /** `by` has struck `q`. Each page speaks for its own player only; alone the bots are judged here as well. */
  private strike(by: Foe, q: Foe, w: number): void {
    if (this.e.send) { if (by === this.me) this.e.send({ k: 'hit', w, id: q.id }); return; }
    const now = performance.now();
    if (now < q.shield || now < q.safe || !this.on) return;
    // a bot does not hurt as much as a player
    const hp = Math.max(0, q.hp - WAR.hurt[w] * (by.bot && q === this.me ? 0.6 : 1));
    this.struck(by, q, w, hp);
    if (!hp && this.kind === 'paint') this.score[by.side as 0 | 1]++;
  }
  private struck(by: Foe, q: Foe, w: number, hp: number): void {
    const g = this.g, p = this.at(q), now = performance.now(), paint = w === ARM.paint;
    if (by !== q) by.pts += hp > 0 ? WAR.hit : WAR.last;
    q.hp = hp;
    if (p && !paint) g.fume.sparks(p.x, 1.1, p.z, 0, 0, 0, 0, w === ARM.tomato ? 4 : 14);
    if (hp <= 0) {
      q.out = now + WAR.rest; q.safe = q.out + 1500; q.hp = WAR.hp; q.shield = 0;
      if (p && !paint) { g.fume.flash(p.x, 1.4, p.z, 8); for (let i = 0; i < 14; i++) g.fume.engine(p.x + rnd(-2, 2), rnd(0.6, 2.4), p.z + rnd(-2, 2), rnd(-4, 4), rnd(-4, 4), 1); g.fume.shards(p.x, 1, p.z, 0, 0, 0, 0, 1, 0x333333); sfx.boom(q === this.me ? 1 : 0.7); }
      if (by === this.me && by !== q) { this.shout(t(paint ? 'fd.paint.kill' : 'fd.kill', q.name), 'good', 1.6); sfx.coin(); }
    } else if (by === this.me && by !== q) sfx.ok();
    if (q === this.me) {
      g.jar(paint || w === ARM.tomato ? 0.25 : 0.9); vibrate(hp <= 0 ? [200, 60, 200] : 60);
      if (paint || w === ARM.tomato) this.dirty(paint ? SIDE_CSS[Math.max(0, by.side)] : '#d62a18'); else { this.ui.classList.remove('hurt'); void this.ui.offsetWidth; this.ui.classList.add('hurt'); }
      if (hp <= 0) { this.shout(t(paint ? 'fd.wet' : 'fd.dead'), 'info', 3); g.input.setMode('none'); this.holding = false; this.arms = [0, 0, 0, 0, 0]; this.shelf(); }
      this.lives();
    }
    this.rank();
  }
  /** Something has landed on his windscreen. */
  private dirty(col: string): void {
    if (this.ui.querySelectorAll('.fd-splat').length > 5) return;
    const s = h('div', { class: 'fd-splat', style: { left: rnd(12, 78) + '%', top: rnd(16, 58) + '%', width: rnd(90, 170) + 'px', color: col }, html: '<svg viewBox="0 0 100 100"><path fill="currentColor" d="M50 14c9 0 8 12 16 14s16-8 21-1-6 13-3 21 15 9 12 18-15 2-20 9 2 17-6 21-12-9-20-9-13 12-21 7 1-14-4-21-18-3-19-12 13-9 14-17-12-13-6-20 14 3 21 0 6-10 15-10Z"/><circle cx="16" cy="82" r="6" fill="currentColor"/><circle cx="88" cy="86" r="4" fill="currentColor"/></svg>' });
    this.ui.prepend(s);
    window.setTimeout(() => s.remove(), 2600);
  }
  private fresh(q: Foe): void {
    q.out = 0;
    let p = this.start(q);
    if (this.kind === 'war') {
      const others = [...this.foes.values()].filter((f) => f !== q && this.alive(f)).map((f) => this.at(f)).filter((x): x is At => !!x);
      let bd = -1;
      for (let i = 0; i < 10; i++) { const a = i * 0.628 + 0.3, x = CX + Math.sin(a) * 53, z = CZ + Math.cos(a) * 53, d = Math.min(200, ...others.map((o) => Math.hypot(o.x - x, o.z - z))); if (d > bd) { bd = d; p = { x, z, heading: a + Math.PI }; } }
    }
    this.put(q, p);
    if (q.bot?.mesh) q.bot.mesh.group.visible = true;
    if (q === this.me) { if (this.on && !this.sheet && this.overT < 0) this.g.input.setMode(this.active ? 'foot' : 'drive'); this.lives(); }
  }

  /** From the server, or from the referee for a game alone. */
  act(m: Act & { by: number; hp?: number }): void {
    const by = this.foes.get(m.by), q = m.id === undefined ? null : this.foes.get(m.id), now = performance.now();
    if (m.k === 'goal') { this.goal(m.id === 1 ? 1 : 0, by ?? null); return; }
    if (!by) return;
    if (m.k === 'fire') { const p = this.at(by); this.shoot(by, m.w ?? 0, p?.x ?? m.x ?? 0, p?.z ?? m.z ?? 0, m.a ?? 0); }
    else if (m.k === 'take') {
      const b = this.boxes[(m.id ?? 1) - 1], w = m.w ?? 1;
      if (b) b.till = now + WAR.again;
      if (w === ARM.fix) by.hp = m.hp ?? by.hp;
      if (by === this.me) { if (w !== ARM.fix) this.arms[w] = Math.min(9, this.arms[w] + (w === ARM.shield ? 1 : 3)); this.shelf(); this.lives(); sfx.coin(); this.shout(t('fd.got.' + w), 'good', 1.3); }
    } else if (m.k === 'kick' && this.ball) {
      const b = this.ball, x = b.x, z = b.z;
      Object.assign(b, { x: m.x, z: m.z, vx: m.a, vz: m.b });
      roll(b, Math.min(0.25, (this.g.online?.line.rtt ?? 0) / 1000));
      b.ex += x - b.x; b.ez += z - b.z; this.last = by;
      sfx.ball();
    } else if (m.k === 'out') this.wet(by);
    else if (m.k === 'hit' && q) {
      if (this.kind !== 'cops') {
        if (m.w === ARM.melon) { const p = this.at(q), near = p && this.melons.filter((o) => o.by === by).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; if (p && near && Math.hypot(near.x - p.x, near.z - p.z) < 9) this.pop(near); }
        this.struck(by, q, m.w ?? 0, m.hp ?? 0); return;
      }
      this.turn(q, 1); by.pts += COPS.take;
      if (q === this.me) { this.shout(t('fd.me'), 'info', 3); sfx.whistle(); vibrate(160); } else if (by === this.me) { this.shout(t('fd.caught', q.name), 'good', 1.8); sfx.coin(); } else this.shout(t('fd.other', q.name), 'info', 1.6);
      this.rank();
    }
  }
  private turn(q: Foe, side: number): void { q.side = side; q.ring.material = this.mat(SIDE[side], 0.5); }
  private goal(side: 0 | 1, by: Foe | null): void {
    const b = this.ball;
    if (b) { this.g.fume.flash(CX + b.x, 2, CZ + b.z, 7); Object.assign(b, { x: 0, z: 0, vx: 0, vz: 0, ex: 0, ez: 0, still: performance.now() + PITCH.after }); }
    if (!this.e.send) { this.score[side]++; if (by && by.side === side) by.pts += 3; }
    this.backT = performance.now() + 1700;
    const ours = side === this.me.side;
    this.shout(t(ours ? 'fd.goal' : 'fd.own') + (by && by.side === side ? '\n' + by.name : ''), ours ? 'go' : 'info', 2.6);
    if (ours) sfx.fanfare(); else sfx.whistle();
    this.rank();
  }
  /** Off the platform and into the water. */
  private wet(q: Foe): void {
    if (q.fell) return;
    q.fell = performance.now();
    const p = this.at(q), g = this.g;
    if (p) { for (let i = 0; i < 10; i++) g.fume.dust(p.x + rnd(-2, 2), 0.4, p.z + rnd(-2, 2), rnd(-3, 3), rnd(-3, 3), 0.8); }
    sfx.spray(1); sfx.bump();
    if (q === this.me) { this.shout(t('fd.mewet'), 'info', 3); g.input.setMode('none'); vibrate([120, 60, 160]); } else this.shout(t('fd.splash', q.name), 'good', 1.8);
    if (!this.e.send) q.pts = Math.max(1, Math.round((performance.now() - this.e.go) / 1000));
    this.rank();
  }

  // ---- every picture ----------------------------------------------------------------------------------------------------------

  news(heat: Heat): void {
    this.heat = heat;
    for (const q of [...this.foes.values()]) if (q !== this.me && !heat.in.includes(q.id)) this.away(q);
    if (heat.tm) for (const q of this.foes.values()) { const s = heat.tm[q.id]; if (s !== undefined && s !== q.side) this.turn(q, s); }
    if (heat.sc) this.score = [...heat.sc] as [number, number];
    if (this.kind !== 'war' && this.kind !== 'paint') for (const [id, , pts] of heat.list) { const q = this.foes.get(id); if (q) q.pts = pts; }
    if (heat.s === 'end' && this.overT < 0) this.end();
    this.rank();
  }
  private away(q: Foe): void { q.ring.removeFromParent(); q.tag?.remove(); q.lit?.removeFromParent(); this.foes.delete(q.id); }
  private get left(): number { return Math.max(0, (this.e.go + PLAY[this.kind].run - performance.now()) / 1000); }
  private get sec(): number { return (performance.now() - this.e.go) / 1000; }

  update(dt: number, up: boolean): void {
    const g = this.g, now = performance.now();
    g.time += dt;
    this.lights(now);
    this.loadT -= dt; this.ramT -= dt; this.askT -= dt; this.kickT -= dt; this.catchT -= dt;
    for (const q of this.foes.values()) if (q.out && now >= q.out) this.fresh(q);
    if (this.holding) this.fire(this.me, this.kind === 'paint' ? ARM.paint : ARM.tomato);
    if (this.active) this.walk(dt); else this.drive(dt, now);
    for (const q of this.foes.values()) if (q.bot) this.think(q, q.bot, dt, now);
    this.rules(dt, now);
    this.fly(dt);
    if (this.active) this.camera(dt); else if (this.me.fell) this.watch(dt); else g.camDrive(dt);
    this.paint(now);
    this.listT -= dt;
    if (this.listT <= 0) { this.listT = 0.12; this.draw(now); this.top(); }
    this.sayT -= dt;
    if (this.sayT <= 0 && this.on && this.big.classList.contains('show')) this.big.className = 'dr-big';
    if (this.sure && now > this.sure) { this.sure = 0; this.quitB.classList.remove('ask'); }
    if (this.e.send) { this.lostT = up ? 0 : this.lostT + dt; if (this.lostT > 12) { this.leave(); return; } }
    if (this.on && !this.warned && this.left < 30) { this.warned = true; this.shout(t('ta.last'), 'good', 2); sfx.nav(); }
    if (this.on && !this.e.send && this.overT < 0 && (this.left <= 0 || this.decided())) this.end();
    if (this.overT >= 0 && !this.sheet) { this.overT -= dt; if (this.overT < 0) { this.overT = 0; this.podium(); } }
  }
  /** Alone: is there nothing left to play for? */
  private decided(): boolean { const l = [...this.foes.values()]; return this.kind === 'cops' ? !l.some((q) => !q.side) : this.kind === 'sumo' ? l.filter((q) => !q.fell).length < 2 : false; }
  private end(): void {
    if (!this.e.send) { const s = Math.round(this.sec); for (const q of this.foes.values()) { if (this.kind === 'sumo' && !q.fell) q.pts = s + 5; if (this.kind === 'cops' && !q.side) q.pts += COPS.take; } this.rank(); }
    this.overT = 1.4; this.on = false; this.holding = false; this.g.input.setMode('none'); this.shout(t('fd.over'), 'go', 9); sfx.whistle();
  }
  private how(): string {
    const k = this.kind, his = this.me.side ? 'fd.red' : 'fd.blue';
    return k === 'cops' ? t(this.me.side ? 'fd.cop.how' : 'fd.thief.how') : k === 'ball' ? t('fd.ball.how', t(his)) : k === 'paint' ? t('fd.paint.how', t(his + 'A')) : t(`fd.${k}.how`);
  }
  private lights(now: number): void {
    if (this.on || this.overT >= 0 || this.sheet) return;
    const n = Math.ceil((this.e.go - now) / 1000);
    if (n <= 0) { this.on = true; this.g.input.setMode(this.active ? 'foot' : 'drive'); this.shout(this.kind === 'cops' ? t('fd.hide', COPS.hide) : t('c.dr.go'), 'go', 1.6); sfx.whistle(); return; }
    if (n === this.count) return;
    this.count = n;
    if (n <= 3) { this.shout(String(n), 'num', 2); sfx.scan(); } else if (n < 9) this.shout(this.how(), 'info', 6);
  }
  /** The police wait until the thieves are away. */
  private frozen(q: Foe): boolean { return this.kind === 'cops' && q.side === 1 && this.sec < COPS.hide; }

  private drive(dt: number, now: number): void {
    const g = this.g, c = g.car, d = this.drv, inp = g.input.drive, me = this.me, sumo = this.kind === 'sumo';
    if (now < me.out) { c.v = 0; g.carMesh.group.visible = false; if (Math.random() < dt * 14) g.fume.engine(c.x, 1, c.z, 0, 0, 0.9); return; }
    if (me.fell) {
      // he goes under, and bobs up a little
      const s = (now - me.fell) / 1000; c.x += (c.wx * dt) / (1 + s * 3); c.z += (c.wz * dt) / (1 + s * 3); c.v *= Math.exp(-dt * 2);
      c.yf = Math.max(-0.75, TOP - 5 * s * s) - 0.12 * Math.sin(s * 2); c.yr = c.yf + 0.25; c.apply(g.carMesh, dt); return;
    }
    const free = this.on && !g.blocking && !this.sheet && !this.frozen(me);
    d.steer = free ? inp.steer : 0; d.throttle = free ? inp.throttle : 0; d.brake = free ? inp.brake : Math.abs(c.v) > 0.3 ? 1 : 0; d.handbrake = free && inp.handbrake;
    if (c.kmh > (sumo ? 62 : 88)) d.throttle = 0;
    c.powerK = this.kind === 'ball' ? 1.45 : 1.3; c.gripK = 1.2; c.surf = 1;
    c.step(dt, d);
    // what the others' bumpers have given him
    const k = Math.exp(-dt * (sumo ? 2.1 : 4));
    c.x += this.vx * dt; c.z += this.vz * dt; this.vx *= k; this.vz *= k;
    for (const q of this.foes.values()) {
      if (q === me || !this.alive(q)) continue;
      const p = this.at(q);
      if (!p) continue;
      const dx = c.x - p.x, dz = c.z - p.z, far = Math.hypot(dx, dz) || 1, R = (c.spec.len + 4.1) * 0.43;
      if (far >= R) continue;
      const nx = dx / far, nz = dz / far, his = p.vx * nx + p.vz * nz, mine = c.wx * nx + c.wz * nz, a = his - mine, half = q.bot ? 0.5 : 0.7;
      c.x += nx * (R - far) * half; c.z += nz * (R - far) * half;
      if (q.bot) { q.bot.x -= nx * (R - far) * half; q.bot.z -= nz * (R - far) * half; }
      if (a <= 0.6) continue;
      const E = sumo ? 1.25 : 0.8, give = Math.max(0, his) * E + 0.8;
      this.vx += nx * give; this.vz += nz * give;
      if (q.bot) { const b = Math.max(0, -mine) * E + 0.8; q.bot.kx -= nx * b; q.bot.kz -= nz * b; q.bot.v *= 0.4; }
      c.v *= 0.45;
      if (a > 3) { sfx.bump(); g.jar(Math.min(0.8, a / 16)); g.fume.sparks((c.x + p.x) / 2, 0.8, (c.z + p.z) / 2, 0, 0, 0, 0, 6); vibrate(30); }
      if (this.kind === 'war' && this.on && this.ramT <= 0 && -mine > 9 && -mine > his) { this.ramT = 1; this.strike(me, q, ARM.ram); }
    }
    const hit = c.hitBoxes(this.near(c.x, c.z));
    if (hit && hit.impact > 0.9) { g.smash(hit, null, true); g.input.active = true; }
    c.yf = c.yr = this.level;
    g.rubber(dt);
    c.apply(g.carMesh, dt);
    if (now < me.safe) g.carMesh.group.visible = Math.floor(now / 90) % 2 === 0; else g.carMesh.group.visible = true;
  }

  /** On foot: the stick, the walls, and the marker in his hand. */
  private walk(dt: number): void {
    const p = this.person!, m = this.g.input.move, l = Math.hypot(m.x, m.y), free = this.on && this.alive(this.me) && !this.sheet && !this.g.blocking;
    let wx = 0, wz = 0;
    this.aimT -= dt;
    if (free && l > 0.12) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), dx = fx * m.y - fz * m.x, dz = fz * m.y + fx * m.x, sp = this.g.input.run ? 6.4 : 4.6 * Math.min(1, l), want = Math.atan2(dx, dz), dy = angle(want - this.yaw);
      wx = (dx / l) * sp; wz = (dz / l) * sp;
      if (this.aimT <= 0) this.heading += angle(want - this.heading) * Math.min(1, dt * 14);
      if (Math.abs(dy) < 2.2) this.yaw += dy * Math.min(1, dt * 1.7);
    }
    // the view turns to whoever is near and in sight, so that one thumb is enough
    const aim = free ? this.target(this.me, 0.9, 24) : null;
    if (aim) this.yaw += angle(Math.atan2(aim.p.x - this.x, aim.p.z - this.z) - this.yaw) * Math.min(1, dt * 1.6);
    const k = 1 - Math.exp(-dt * 12);
    this.vx += (wx - this.vx) * k; this.vz += (wz - this.vz) * k; this.pace = Math.hypot(this.vx, this.vz); if (this.pace < 0.05) this.vx = this.vz = this.pace = 0;
    this.x += this.vx * dt; this.z += this.vz * dt;
    for (const s of this.near(this.x, this.z, 3)) if (pushOut(s, this.x, this.z, 0.38, push)) { this.x += push.nx * push.pen; this.z += push.nz * push.pen; }
    const out = !this.alive(this.me);
    p.pose = out ? 'fallen' : this.aimT > 0 ? 'give' : 'idle';
    p.group.position.set(this.x, 0, this.z); p.group.rotation.y = this.heading;
    p.group.visible = performance.now() >= this.me.safe || out || Math.floor(performance.now() / 90) % 2 === 0;
    animatePerson(p, dt, this.pace);
  }
  private camera(_dt: number): void {
    const cam = this.g.world.camera, tall = cam.aspect < 1, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let back = tall ? 6.2 : 5;
    for (let i = 0; i < 4 && this.walls.some((b) => insideSolid(b, this.x - fx * back, this.z - fz * back, 0.3)); i++) back *= 0.7;
    this.g.world.zoom(1);
    cam.position.set(this.x - fx * back - fz * 0.5, 3, this.z - fz * back + fx * 0.5); cam.lookAt(this.x + fx * 5, 1.1, this.z + fz * 5);
  }
  /** From the edge of the pool he sees how it ends. */
  private watch(dt: number): void { const cam = this.g.world.camera; this.v.set(CX + Math.sin(this.sec * 0.12) * 40, 21, CZ + Math.cos(this.sec * 0.12) * 40); this.g.world.zoom(1); cam.position.lerp(this.v, Math.min(1, dt * 1.6)); cam.lookAt(CX, TOP, CZ); }

  // ---- the rules of each game -----------------------------------------------------------------------------------------------------

  private rules(dt: number, now: number): void {
    const me = this.at(this.me)!, g = this.g;
    if (this.kind === 'war') {
      this.boxes.forEach((b, i) => {
        b.mesh.visible = now >= b.till; b.mesh.rotation.y += dt * 1.6; b.mesh.position.y = 1.15 + Math.sin(now / 300 + i) * 0.14;
        if (!b.mesh.visible || !this.on) return;
        const p = b.mesh.position;
        if (this.e.send) { if (this.askT <= 0 && this.alive(this.me) && Math.hypot(p.x - me.x, p.z - me.z) < 3) { this.askT = 0.4; this.e.send({ k: 'take', id: i + 1 }); } return; }
        for (const q of this.foes.values()) {
          const o = this.alive(q) ? this.at(q) : null;
          if (!o || Math.hypot(p.x - o.x, p.z - o.z) > 3) continue;
          const w = [ARM.rocket, ARM.melon, ARM.rocket, ARM.shield, ARM.fix, ARM.melon][Math.floor(Math.random() * 6)];
          this.act({ k: 'take', by: q.id, id: i + 1, w, hp: Math.min(WAR.hp, q.hp + WAR.fix) });
          if (q.bot && w === ARM.shield) q.shield = now + WAR.shield;
          break;
        }
      });
    } else if (this.ball) this.football(dt, now);
    else if (this.kind === 'cops' && this.on && this.sec > COPS.hide) {
      if (!this.warned && this.count !== -1) { this.count = -1; this.shout(t('fd.go'), 'info', 1.6); }
      const near = (q: Foe): Foe | null => { const a = this.at(q); if (!a) return null; for (const o of this.foes.values()) { if (o.side || o === q) continue; const p = this.at(o); if (p && Math.hypot(p.x - a.x, p.z - a.z) < 4.6) return o; } return null; };
      if (this.e.send) { if (this.me.side && this.catchT <= 0) { const o = near(this.me); if (o) { this.catchT = 0.3; this.e.send({ k: 'hit', id: o.id }); } } }
      else for (const q of this.foes.values()) if (q.side === 1) { const o = near(q); if (o) { o.pts += Math.round(this.sec); this.act({ k: 'hit', by: q.id, id: o.id }); } }
      // an officer is close: the thief hears him
      this.hornT -= dt;
      if (!this.me.side && this.hornT <= 0) { this.hornT = 0.55; for (const q of this.foes.values()) { const p = q.side ? this.at(q) : null; if (p && Math.hypot(p.x - me.x, p.z - me.z) < 26) { sfx.blink(true); this.hornT = 0.3; break; } } }
    } else if (this.kind === 'sumo') {
      const r = this.on || this.overT >= 0 ? sumoR(this.sec) : SUMO.from;
      this.disc!.scale.set(r, 1, r);
      if (this.on) for (const q of this.foes.values()) {
        if (q.fell || (this.e.send && q !== this.me)) continue;
        const p = this.at(q);
        if (p && Math.hypot(p.x - CX, p.z - CZ) > r + 0.4) { this.e.send?.({ k: 'out' }); this.wet(q); }
      }
    }
    void g;
  }
  private football(dt: number, now: number): void {
    const b = this.ball!, R = PITCH.r;
    if (this.backT && now > this.backT && this.on) { this.backT = 0; this.g.curtain(0.5); for (const q of this.foes.values()) if (q === this.me || q.bot) this.put(q, this.start(q)); }
    if (this.on && now >= b.still) {
      const side = roll(b, dt);
      if (side >= 0) { if (!this.e.send) this.act({ k: 'goal', by: this.last?.id ?? -1, id: side }); else { b.vx = b.vz = 0; } }
      for (const q of this.foes.values()) {
        if (q !== this.me && !q.bot) continue;
        const p = this.at(q);
        if (!p || (q === this.me && this.kickT > 0)) continue;
        const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
        for (const o of [1.3, -1.3]) {
          const cx = p.x + fx * o - CX, cz = p.z + fz * o - CZ, dx = b.x - cx, dz = b.z - cz, d = Math.hypot(dx, dz) || 1, r = R + 1.05;
          if (d >= r) continue;
          const nx = dx / d, nz = dz / d, push2 = Math.max(0, (p.vx - b.vx) * nx + (p.vz - b.vz) * nz);
          b.x = cx + nx * r; b.z = cz + nz * r;
          b.vx += nx * (push2 * 1.45 + 1.5); b.vz += nz * (push2 * 1.45 + 1.5);
          const v = Math.hypot(b.vx, b.vz); if (v > 38) { b.vx *= 38 / v; b.vz *= 38 / v; }
          this.last = q;
          if (push2 > 2) sfx.ball();
          if (q === this.me) { this.kickT = 0.09; this.e.send?.({ k: 'kick', x: Math.round(b.x * 100) / 100, z: Math.round(b.z * 100) / 100, a: Math.round(b.vx * 100) / 100, b: Math.round(b.vz * 100) / 100 }); }
          break;
        }
      }
    }
    const k = Math.exp(-dt * 7);
    b.ex *= k; b.ez *= k;
    const m = b.mesh;
    m.position.set(CX + b.x + b.ex, R, CZ + b.z + b.ez);
    const v = Math.hypot(b.vx, b.vz);
    if (v > 0.1) m.rotateOnWorldAxis(this.v.set(b.vz / v, 0, -b.vx / v), (v * dt) / R);
  }

  // ---- the bots ---------------------------------------------------------------------------------------------------------------------

  private think(q: Foe, b: Bot, dt: number, now: number): void {
    const g = this.g, body = b.mesh?.group ?? b.man!.group, rest = now < q.out;
    if (q.fell) { const s = (now - q.fell) / 1000; body.position.y = Math.max(-0.75, TOP - 5 * s * s) - 0.12 * Math.sin(s * 2); body.rotation.x = Math.min(0.12, s); b.x += (b.vx * dt) / (1 + s * 3); b.z += (b.vz * dt) / (1 + s * 3); body.position.x = b.x; body.position.z = b.z; return; }
    if (rest && b.mesh) { body.visible = false; if (Math.random() < dt * 14) g.fume.engine(b.x, 1, b.z, 0, 0, 0.9); return; }
    b.goT -= dt; b.wait -= dt;
    const go = this.on && !rest && !this.frozen(q), sees = this.kind === 'war' || this.kind === 'paint' ? this.target(q, 3.2, this.active ? 26 : 60) : null;
    if (go) this.plan(q, b, sees);
    const top = this.active ? 3.6 : this.kind === 'sumo' ? 12.5 * b.skill : (this.kind === 'cops' ? 17.5 : this.kind === 'ball' ? 18 : 15) * b.skill, w = angle(Math.atan2(b.gx - b.x, b.gz - b.z) - b.heading), far = Math.hypot(b.gx - b.x, b.gz - b.z);
    const want = go && far > 1.2 ? (Math.abs(w) > 1.1 && !this.active ? 5 : top) : 0;
    b.heading = angle(b.heading + clamp(w, -1, 1) * dt * (this.active ? 6 : 2.6));
    b.v += clamp(want - b.v, -18 * dt, (this.active ? 20 : 9) * dt);
    const k = Math.exp(-dt * (this.kind === 'sumo' ? 2.1 : 4)), x0 = b.x, z0 = b.z, r = this.active ? 0.38 : 1.7;
    b.kx *= k; b.kz *= k;
    b.vx = Math.sin(b.heading) * b.v + b.kx; b.vz = Math.cos(b.heading) * b.v + b.kz;
    b.x += b.vx * dt; b.z += b.vz * dt;
    for (const s of this.near(b.x, b.z)) if (pushOut(s, b.x, b.z, r, push)) { b.x += push.nx * push.pen; b.z += push.nz * push.pen; }
    for (const o of this.foes.values()) if (o.bot && o !== q && !o.fell && this.alive(o)) { const dx = b.x - o.bot.x, dz = b.z - o.bot.z, d = Math.hypot(dx, dz) || 1, R = this.active ? 0.8 : 3.5; if (d < R) { const p = (R - d) / 2, a = Math.max(0, (o.bot.vx - b.vx) * (dx / d) + (o.bot.vz - b.vz) * (dz / d)) * (this.kind === 'sumo' ? 0.8 : 0.3); b.x += (dx / d) * p; b.z += (dz / d) * p; o.bot.x -= (dx / d) * p; o.bot.z -= (dz / d) * p; b.kx += (dx / d) * a; b.kz += (dz / d) * a; o.bot.kx -= (dx / d) * a; o.bot.kz -= (dz / d) * a; } }
    if (want && Math.hypot(b.x - x0, b.z - z0) < 0.8 * dt) { b.stuck += dt; if (b.stuck > 0.7) { b.stuck = 0; b.gx = b.x - Math.sin(b.heading) * 9 + rnd(-6, 6); b.gz = b.z - Math.cos(b.heading) * 9 + rnd(-6, 6); b.goT = 1.4; b.heading = angle(b.heading + rnd(1.4, 2.2)); } } else b.stuck = 0;
    // what he throws at somebody in front of him
    if (go && sees && b.wait <= 0 && Math.abs(angle(Math.atan2(sees.p.x - b.x, sees.p.z - b.z) - b.heading)) < (this.active ? 0.5 : 0.35)) {
      const lucky = !this.active && Math.random() < 0.12;
      b.wait = this.active ? rnd(0.8, 1.7) : rnd(0.7, 1.5);
      this.fire(q, this.active ? ARM.paint : lucky ? ARM.rocket : ARM.tomato, this.active ? 0.22 : 0.16);
    } else if (go && this.kind === 'war' && b.wait < -4 && Math.random() < dt * 0.3) { b.wait = 1; this.fire(q, ARM.melon); }
    body.visible = now >= q.safe || Math.floor(now / 90) % 2 === 0;
    body.position.set(b.x, this.level, b.z); body.rotation.y = b.heading;
    if (b.mesh) { b.spin += (b.v * dt) / 0.3; b.mesh.pose?.(clamp(w, -0.5, 0.5), b.spin, b.spin); if (!b.mesh.pose && b.mesh.wheels.length === 4) for (let i = 0; i < 4; i++) { b.mesh.wheels[i].rotation.y = i < 2 ? clamp(w, -0.5, 0.5) : 0; b.mesh.wheels[i].children[0].rotation.x = b.spin; } }
    else { b.man!.pose = rest ? 'fallen' : sees && b.wait > 0.4 ? 'give' : 'idle'; animatePerson(b.man!, dt, rest ? 0 : Math.abs(b.v)); }
  }
  /** Where he wants to go. */
  private plan(q: Foe, b: Bot, sees: { p: At } | null): void {
    const roam = (): void => { for (let i = 0; i < 14; i++) { const x = CX + rnd(-1, 1) * (this.p.rx - 5), z = CZ + rnd(-1, 1) * (this.p.rz - 5); b.gx = x; b.gz = z; b.goT = rnd(3, 6); if (!this.walls.some((s) => insideSolid(s, x, z, 2.4)) && this.clear(b.x, b.z, x, z, this.active ? 0.5 : 1.6)) return; } };
    if (this.kind === 'ball') {
      const o = this.ball!, s = q.side ? -1 : 1, gx = s * PITCH.x, mates = [...this.foes.values()].filter((f) => f.side === q.side && f.bot), chase = mates[0] === q || Math.hypot(o.x + CX - b.x, o.z + CZ - b.z) < 14;
      if (!chase) { b.gx = CX - s * 24; b.gz = CZ + clamp(o.z, -8, 8); return; }
      // out of a corner it rolls by itself, if nobody stands there
      if (Math.abs(o.x) > PITCH.x - 7 && Math.abs(o.z) > PITCH.goal + 1) { b.gx = CX + Math.sign(o.x) * (PITCH.x - 18); b.gz = CZ + Math.sign(o.z) * 4; return; }
      // behind the ball, seen from the goal, and then through it
      const dx = gx - o.x, dz = -o.z, l = Math.hypot(dx, dz) || 1, bx = o.x - (dx / l) * 5 + CX, bz = o.z - (dz / l) * 5 + CZ, ready = ((b.x - CX - o.x) * dx + (b.z - CZ - o.z) * dz) / l < -2.4 && Math.abs(((b.x - CX - o.x) * dz - (b.z - CZ - o.z) * dx) / l) < 2.6;
      b.gx = clamp(ready ? o.x + (dx / l) * 6 + CX : bx, CX - this.p.rx + 2, CX + this.p.rx - 2); b.gz = clamp(ready ? o.z + (dz / l) * 6 + CZ : bz, CZ - this.p.rz + 2, CZ + this.p.rz - 2);
      return;
    }
    if (this.kind === 'sumo') {
      const r = sumoR(this.sec), out = Math.hypot(b.x - CX, b.z - CZ);
      if (out > r - 6) { b.gx = CX; b.gz = CZ; b.goT = 0.8; return; }
      if (b.goT > 0) return;
      const l = [...this.foes.values()].filter((f) => f !== q && !f.fell).map((f) => this.at(f)).filter((p): p is At => !!p), p = l[Math.floor(Math.random() * l.length)];
      if (p) { b.gx = p.x; b.gz = p.z; } b.goT = rnd(0.5, 1.1);
      return;
    }
    if (this.kind === 'cops') {
      const l = [...this.foes.values()].filter((f) => f.side !== q.side).map((f) => this.at(f)).filter((p): p is At => !!p).sort((x, y) => Math.hypot(x.x - b.x, x.z - b.z) - Math.hypot(y.x - b.x, y.z - b.z)), p = l[0], d = p ? Math.hypot(p.x - b.x, p.z - b.z) : 99;
      if (q.side && p && this.clear(b.x, b.z, p.x, p.z, 1.2)) { b.gx = p.x + p.vx * 0.4; b.gz = p.z + p.vz * 0.4; b.goT = 0.2; return; }
      if (b.goT > 0 && Math.hypot(b.gx - b.x, b.gz - b.z) > 4 && (q.side || d > 18 || b.goT < 2.2)) return;
      // along the streets between the houses, away from the police or towards the thief
      let bk = -1e9;
      const X = [0, 26, 52, 73, -26, -52, -73], Z = [0, 25, -25, 53, -53];
      for (const x of X) for (const z of Z) {
        const px = CX + x, pz = CZ + z, me = Math.hypot(px - b.x, pz - b.z);
        if (me < 8 || me > 48 || !this.clear(b.x, b.z, px, pz, 1.7)) continue;
        const k = (p ? Math.hypot(px - p.x, pz - p.z) * (q.side ? -1 : 1) : 0) + rnd(0, q.side ? 12 : 26);
        if (k > bk) { bk = k; b.gx = px; b.gz = pz; }
      }
      b.goT = 3; if (bk < -1e8) roam();
      return;
    }
    if (sees && (this.active || b.goT < 1.5)) {
      const p = sees.p, d = Math.hypot(p.x - b.x, p.z - b.z);
      if (this.active) { if (b.goT <= 0) { const a = Math.atan2(b.x - p.x, b.z - p.z) + rnd(-1, 1), r = clamp(d, 8, 15); b.gx = p.x + Math.sin(a) * r; b.gz = p.z + Math.cos(a) * r; b.goT = rnd(0.8, 1.8); } else if (Math.hypot(b.gx - b.x, b.gz - b.z) < 1.5) { b.gx = b.x + Math.sin(Math.atan2(p.x - b.x, p.z - b.z)) * 1.15; b.gz = b.z + Math.cos(Math.atan2(p.x - b.x, p.z - b.z)) * 1.15; } }
      else { b.gx = p.x; b.gz = p.z; if (d < 9) { roam(); b.goT = 2.6; } }
      return;
    }
    if (b.goT <= 0 || Math.hypot(b.gx - b.x, b.gz - b.z) < 4) {
      const box = this.kind === 'war' && Math.random() < 0.6 ? this.boxes.filter((o) => o.mesh.visible).map((o) => o.mesh.position).filter((p) => this.clear(b.x, b.z, p.x, p.z, 1.6)).sort((x, y) => Math.hypot(x.x - b.x, x.z - b.z) - Math.hypot(y.x - b.x, y.z - b.z))[0] : null;
      if (box) { b.gx = box.x; b.gz = box.z; b.goT = 4; } else roam();
    }
  }

  // ---- what he sees -------------------------------------------------------------------------------------------------------------------

  private rank(): void {
    this.order = [...this.foes.values()].sort((a, b) => (this.kind === 'sumo' ? Number(!!a.fell) - Number(!!b.fell) : 0) || b.pts - a.pts || (a === this.me ? -1 : b === this.me ? 1 : 0));
    const at = this.order.indexOf(this.me), show = this.order.slice(0, 3);
    if (at > 2) show.push(this.me);
    this.list.replaceChildren(...show.map((q) => h('div', { class: (q === this.me ? 'me' : '') + (this.order[0] === q ? ' first' : '') + (q.fell ? ' wet' : ''), style: q.side >= 0 && q !== this.me ? { borderLeft: '4px solid ' + SIDE_CSS[q.side] } : {} }, h('i', null, String(this.order.indexOf(q) + 1)), h('b', null, q.name), h('em', null, this.kind === 'sumo' ? (q.fell ? '💦' : '') : String(q.pts)))));
    this.top();
  }
  private top(): void {
    const k = this.kind, l = [...this.foes.values()], at = this.order.indexOf(this.me) + 1;
    this.timeEl.textContent = mmss(this.on ? Math.ceil(this.left) : this.overT >= 0 ? 0 : PLAY[k].run / 1000);
    if (k === 'ball' || k === 'paint') { const s = `<u>${this.score[0]}</u>:<u>${this.score[1]}</u>`; if (this.placeEl.innerHTML !== s) this.placeEl.innerHTML = s; this.ptsEl.textContent = t(this.me.side ? 'fd.blue' : 'fd.red'); this.ptsEl.style.color = SIDE_CSS[Math.max(0, this.me.side)]; }
    else if (k === 'cops') { this.placeEl.textContent = this.me.side ? '🚓' : '🏃'; this.ptsEl.textContent = t('fd.thieves', l.filter((q) => !q.side).length); }
    else if (k === 'sumo') { this.placeEl.textContent = '🚗'; this.ptsEl.textContent = t('fd.left', l.filter((q) => !q.fell).length); }
    else { this.placeEl.textContent = `${at}/${l.length}`; this.ptsEl.textContent = `${this.me.pts} ${t('ta.points')}`; }
  }
  private lives(): void { const k = clamp(this.me.hp / WAR.hp, 0, 1); (this.life.firstElementChild as HTMLElement).style.width = k * 100 + '%'; this.life.classList.toggle('low', k < 0.35); }
  private shout(text: string, cls: string, sec = 2.2): void { this.big.className = 'dr-big'; void this.big.offsetWidth; this.big.textContent = text; this.big.className = 'dr-big show ' + cls; this.sayT = sec; }
  private bubbles = new Map<Foe, THREE.Mesh>();
  private paint(now: number): void {
    const g = this.g, cam = g.world.camera, w = this.ui.clientWidth, hgt = this.ui.clientHeight;
    this.fireB.classList.toggle('load', !this.alive(this.me));
    for (const q of this.foes.values()) {
      const p = this.at(q), live = !!p && this.alive(q), mate = q.bot || q === this.me ? null : g.online?.mates.list.get(q.id), y = this.level;
      q.ring.visible = live && q.side >= 0;
      if (p) q.ring.position.set(p.x, y + 0.05, p.z);
      if (mate?.mesh && now < q.out) mate.mesh.group.visible = false;
      if (mate?.tag) { mate.tag.style.background = q.side >= 0 ? SIDE_CSS[q.side] : ''; if (this.kind === 'war' || this.kind === 'paint') { mate.hp = q.hp; mate.hurtT = q.hp < WAR.hp ? now + 500 : 0; } }
      // blue and red light on the roof of the police
      if (this.kind === 'cops') {
        if (!q.lit) { q.lit = new THREE.Group(); for (const s of [-1, 1]) { const m = new THREE.Mesh(G.lamp, this.mat(s < 0 ? 0x1f6bff : 0xff2030, 1.6)); m.position.x = s * 0.27; q.lit.add(m); } this.group.add(q.lit); }
        q.lit.visible = live && q.side === 1;
        if (p) { q.lit.position.set(p.x, y + 1.62, p.z); q.lit.rotation.y = p.heading; q.lit.children.forEach((m, i) => { m.visible = Math.floor(now / 160) % 2 === i; }); }
      }
      let b = this.bubbles.get(q);
      if (now < q.shield && live && p) { if (!b) { const m = new THREE.MeshStandardMaterial({ color: 0x7ee0ff, transparent: true, opacity: 0.28, roughness: 0.1, depthWrite: false }); this.trash.push(m); b = new THREE.Mesh(G.bubble, m); this.bubbles.set(q, b); this.group.add(b); } b.visible = true; b.position.set(p.x, 0.8, p.z); } else if (b) b.visible = false;
      if (!q.bot) continue;
      if (!q.tag) { q.tag = h('div', { class: 'mate' }, h('span', null, q.name)); this.ui.prepend(q.tag); }
      q.tag.style.background = q.side >= 0 ? SIDE_CSS[q.side] : '';
      const hurt = q.hp < WAR.hp && !q.out; q.tag.classList.toggle('hurt', hurt); if (hurt) q.tag.style.setProperty('--hp', q.hp + '%');
      this.v.set(q.bot.x, y + (this.active ? 2.1 : 2.2), q.bot.z).project(cam);
      q.tag.hidden = !live || this.v.z > 1 || Math.abs(this.v.x) > 1.05 || !!this.sheet;
      q.tag.style.transform = `translate(-50%, -100%) translate(${((this.v.x + 1) / 2) * w}px, ${((1 - this.v.y) / 2) * hgt}px)`;
    }
    // where the ball is when he does not see it; for the police, where the nearest thief is
    let aim: { x: number; z: number } | null = this.ball ? { x: CX + this.ball.x, z: CZ + this.ball.z } : null;
    if (this.kind === 'cops' && this.me.side && this.on) { let bd = 1e9; const a = this.at(this.me)!; for (const q of this.foes.values()) { const p = q.side ? null : this.at(q), d = p ? Math.hypot(p.x - a.x, p.z - a.z) : 1e9; if (p && d < bd) { bd = d; aim = p; } } }
    let off = false;
    if (aim && !this.sheet) { this.v.set(aim.x, 1.5, aim.z).project(cam); off = this.v.z > 1 || Math.abs(this.v.x) > 0.95 || Math.abs(this.v.y) > 0.95; if (off) { const c = g.car, a = angle(Math.atan2(aim.x - c.x, aim.z - c.z) - g.camYaw); this.arrow.style.transform = `translate(-50%, -50%) rotate(${-a}rad) translateY(-92px)`; } }
    this.arrow.classList.toggle('hidden', !off);
  }
  private draw(now: number): void {
    const x = this.map.getContext('2d')!, S = 200, { rx, rz } = this.p, k = S / (Math.max(rx, rz) * 2 + 6), px = (q: number): number => S / 2 - (q - CX) * k, pz = (q: number): number => S / 2 - (q - CZ) * k;
    x.clearRect(0, 0, S, S);
    x.fillStyle = 'rgba(10,16,24,.62)';
    if (this.kind === 'sumo') { x.fillStyle = 'rgba(42,167,201,.7)'; x.fillRect(0, 0, S, S); x.beginPath(); x.arc(S / 2, S / 2, (this.on ? sumoR(this.sec) : SUMO.from) * k, 0, 7); x.fillStyle = '#f0e8d4'; x.fill(); } else x.fillRect(px(CX + rx), pz(CZ + rz), rx * 2 * k, rz * 2 * k);
    if (this.ball) for (const s of [0, 1]) { x.fillStyle = SIDE_CSS[s]; x.fillRect(px(CX + (s ? rx : -rx)) - 3, pz(CZ + PITCH.goal), 6, PITCH.goal * 2 * k); }
    x.fillStyle = 'rgba(233,237,242,.5)';
    for (const { b } of this.looks) x.fillRect(px(b.x1), pz(b.z1), (b.x1 - b.x0) * k, (b.z1 - b.z0) * k);
    x.fillStyle = '#f7b500'; for (const b of this.boxes) if (b.mesh.visible) x.fillRect(px(b.mesh.position.x) - 4, pz(b.mesh.position.z) - 4, 8, 8);
    for (const q of this.foes.values()) {
      const p = this.at(q);
      if (!p || !this.alive(q) || now < q.out) continue;
      x.beginPath(); x.arc(px(p.x), pz(p.z), q === this.me ? 8 : 6, 0, 7); x.fillStyle = q.side >= 0 ? SIDE_CSS[q.side] : q === this.me ? '#ed1f2b' : '#35d0ff'; x.fill(); x.lineWidth = q === this.me ? 3 : 1.5; x.strokeStyle = q === this.me ? '#fff' : '#10151c'; x.stroke();
    }
    if (this.ball) { x.beginPath(); x.arc(px(CX + this.ball.x), pz(CZ + this.ball.z), 6, 0, 7); x.fillStyle = '#fff'; x.fill(); }
  }

  // ---- the end -------------------------------------------------------------------------------------------------------------------------

  private leaveAsk(): void { sfx.tap(); if (this.sure) { this.leave(); return; } this.sure = performance.now() + 3500; this.quitB.classList.add('ask'); }
  private podium(): void {
    const g = this.g, e = this.e, k = this.kind, end = this.heat?.s === 'end' ? this.heat : null, team = k === 'ball' || k === 'paint';
    const rows = end ? end.list.map(([id, , pts]) => ({ id, pts, side: end.tm?.[id] ?? -1, name: end.names?.[id] || e.name(id) })) : this.order.map((q) => ({ id: q.id, pts: q.pts, side: q.side, name: q.name }));
    if (k === 'sumo' || k === 'war' || k === 'cops') rows.sort((a, b) => b.pts - a.pts);
    const [r, b] = this.score, mine = this.me.side, won = team ? (r === b ? 0 : (r > b ? 0 : 1) === mine ? 1 : -1) : 0, at = team ? (won > 0 ? 1 : 2) : rows.findIndex((q) => q.id === e.id) + 1, own = rows.find((q) => q.id === e.id)?.pts ?? 0, prize = team ? (r + b ? prizeFor(at, rows.length) : 0) : own ? prizeFor(at, rows.length) : 0;
    let again = false;
    this.ui.classList.add('over');
    if (at === 1) sfx.fanfare(); else sfx.ok();
    const title = team ? t(!won ? 'fd.draw' : won > 0 ? 'fd.team' : 'fd.lost') : at === 1 ? t('fd.won') : t('c.dr.mine', at);
    const s = (this.sheet = g.modal([
      team ? h('p', { class: 'fd-final' }, h('u', null, String(r)), ':', h('u', null, String(b))) : '',
      prize ? h('p', { class: 'dr-prize' }, t('c.dr.prize', som(prize))) : '',
      h('div', { class: 'crew-list' }, ...rows.map((q, i) => h('div', { class: 'crew-row' + (q.id === e.id ? ' me' : '') + (i === 0 ? ' first' : ''), style: team && q.side >= 0 ? { borderLeft: '5px solid ' + SIDE_CSS[q.side] } : {} }, h('i', null, String(i + 1)), h('div', null, h('b', null, q.name)), h('em', null, String(q.pts))))),
      h('p', { class: 'goal-note' }, t('c.dr.back')),
      !e.send ? btn(t('fd.again'), () => { again = true; s.close(); }, 'btn btn-go btn-lg btn-block') : '',
      btn(t('c.dr.town'), () => s.close(), 'btn btn-primary btn-lg btn-block'),
    ], { title, cls: 'crew-sheet', onClose: () => { this.sheet = null; this.leave(at); if (prize) g.later(1.4, () => g.pay(prize, 'bonus')); if (again) g.later(1.2, () => { if (!g.derby && !g.blocking) g.derby = new Field(g, k, alone(k)); }); } }));
    window.setTimeout(() => { if (this.sheet === s) s.close(); }, 25_000);
  }
  leave(at = 0): void {
    if (this.gone) return;
    const g = this.g, b = this.back;
    if (this.heat?.s !== 'end') this.e.quit();
    this.dispose();
    this.sheet?.close();
    g.curtain(1);
    if (g.spec.id !== b.car) g.setCar(b.car);
    g.car.place(b.x, b.z, b.heading); g.car.powerK = g.car.gripK = 1;
    g.refreshCar(); g.carMesh.group.visible = true;
    g.camYaw = b.yaw;
    g.afterRace(b.time, b);
    g.foot.active = b.foot;
    if (g.foot.person) g.foot.person.group.visible = true;
    g.derby = null;
    g.setMode(b.mode);
    if (at) g.later(0.5, () => g.online?.cheer(at === 1));
  }
  dispose(): void {
    if (this.gone) return;
    this.gone = true;
    window.removeEventListener('keyup', this.freed); window.removeEventListener('blur', this.freed);
    if (this.g.hall === this) this.g.hall = null;
    this.ui.remove();
    this.person?.group.removeFromParent();
    for (const q of this.foes.values()) { q.bot?.mesh?.group.removeFromParent(); const m = this.g.online?.mates.list.get(q.id); if (m?.tag) m.tag.style.background = ''; if (m) { m.hp = 100; m.hurtT = 0; } }
    this.g.world.scene.remove(this.group);
    for (const x of this.trash) x.dispose();
  }
}
const SPEED = [46, 40, 0, 0, 0, 0, 34];
