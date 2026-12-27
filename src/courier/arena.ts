// The tank arena: a walled field outside the town. Everybody gets a tank for two minutes and shoots at everybody else, against
// other players (the server counts, server/src/rooms.ts) or against four robots. In the town players never shoot at each other.
import * as THREE from 'three';
import { TANK, type Heat } from '../../server/src/wire';
import { btn, h, svg, vibrate } from '../shared/dom';
import { som, t } from '../shared/i18n';
import { playerName } from '../shared/name';
import { sfx, setSirenVolume } from '../shared/audio';
import { ICON, type Sheet } from '../shared/ui';
import { mmss } from './jobs';
import { Builder, canvasTexture } from '../engine/geo';
import { paintMark } from '../engine/brand';
import { KIND, groundMaterial, kinds } from '../engine/surface';
import { insideSolid, pushOut, type Box, type Solid } from '../engine/solid';
import { buildCar, type CarMesh } from '../engine/cars';
import { rival } from '../engine/tank';
import type { DriveInput } from '../engine/vehicle';
import { Cannon, REACH } from './cannon';
import { carById } from './config';
import { prizeFor, type Outing } from './derby';
import { Gang } from './pack';
import type { Game, Mode } from './game';

/** where it lies: beside the race track, within what the line between the games can say (±2048 m) */
const CX = 420, CZ = 1660, R = 60, NOON = 11 * 60, SOLO = 120;
const C = { sand: 0xb9a77f, grass: 0x7da55a, wall: 0xc9c6bf, red: 0xc4161f, blue: 0x2f6fd0, rust: 0x9a5a34, dark: 0x3a3f46, white: 0xf2f2ee };
/** x, z, width, depth, height, colour: every one also stands on the other side, so that no corner is better than another */
const THINGS: [number, number, number, number, number, number][] = [
  [0, 0, 11, 11, 3.4, C.wall], [20, 6, 3, 12, 2.6, C.red], [8, 25, 12, 3, 2.6, C.blue], [32, 26, 6, 6, 2.2, C.rust], [30, -14, 12, 3, 2.6, C.rust], [14, -34, 3, 12, 2.6, C.blue], [46, 4, 3, 10, 2.2, C.wall], [40, -40, 7, 3, 2.2, C.red], [-6, 44, 10, 3, 2.2, C.wall],
];
const ALL: Box[] = [], LOOK: { b: Box; hgt: number; col: number }[] = [];
for (const [x, z, w, d, hgt, col] of THINGS) for (const s of x || z ? [1, -1] : [1]) {
  const b = { x0: CX + x * s - w / 2, x1: CX + x * s + w / 2, z0: CZ + z * s - d / 2, z1: CZ + z * s + d / 2 };
  ALL.push(b); LOOK.push({ b, hgt, col });
}
for (const [x0, x1, z0, z1] of [[-R - 6, R + 6, -R - 6, -R], [-R - 6, R + 6, R, R + 6], [-R - 6, -R, -R, R], [R, R + 6, -R, R]]) ALL.push({ x0: CX + x0, x1: CX + x1, z0: CZ + z0, z1: CZ + z1 });
const near: Solid[] = [];
const walls = (x: number, z: number, r = 8): Solid[] => { near.length = 0; for (const b of ALL) if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) near.push(b); return near; };
/** Is there nothing in between? */
const clear = (ax: number, az: number, bx: number, bz: number): boolean => { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 1.5); for (let i = 1; i < n; i++) { const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n; if (ALL.some((b) => insideSolid(b, x, z, 0.4))) return false; } return true; };
const angle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
/** Ten places along the wall, looking inwards. */
const place = (n: number): { x: number; z: number; heading: number } => { const a = (((n * 3) % 10) / 10) * Math.PI * 2 + 0.3, x = Math.sin(a) * 52, z = Math.cos(a) * 52; return { x: CX + x, z: CZ + z, heading: a + Math.PI }; };

/** Somebody with a tank: the player (`id` his own), another player, or a robot. */
interface Foe { id: number; name: string; pts: number; hp: number; out: number; safe: number; bot: Bot | null }
interface Bot { x: number; z: number; heading: number; v: number; yaw: number; wait: number; gx: number; gz: number; goT: number; stuck: number; skill: number; mesh: CarMesh; spin: number }

export interface Entry { ids: number[]; id: number; go: number; send: ((x: { a?: number; id?: number }) => void) | null; quit: () => void; name: (id: number) => string }
const ROBOTS = ['Temirbek', 'Robotali', 'Zanjirbek', 'Porox opa'];
/** Against the robots. */
export const alone = (): Entry => ({ ids: [0, 1, 2, 3, 4], id: 0, go: performance.now() + 5200, send: null, quit: () => undefined, name: (id) => (id ? ROBOTS[id - 1] : playerName() || t('ta.you')) });

export class Arena implements Outing {
  private back: { mode: Mode; foot: boolean; x: number; z: number; heading: number; yaw: number; time: number; car: string; ring: boolean; beacon: boolean };
  private group = new THREE.Group();
  private trash: { dispose: () => void }[] = [];
  private gun: Cannon;
  private drv: DriveInput = { steer: 0, throttle: 0, brake: 0, handbrake: false };
  private foes = new Map<number, Foe>();
  private me: Foe;
  private order: Foe[] = [];
  private on = false;
  private count = 9;
  private listT = 0; private sayT = 0; private lostT = 0; private overT = -1; private warned = false;
  private heat: Heat | null = null;
  private sheet: Sheet | null = null;
  private gone = false;
  private v = new THREE.Vector3();
  private painted = new WeakSet<CarMesh>();
  private ui: HTMLElement;
  private placeEl = h('b'); private ptsEl = h('b'); private timeEl = h('span');
  private big = h('div', { class: 'dr-big' });
  private list = h('div', { class: 'dr-list' });
  private life = h('div', { class: 'ta-life' });
  private map = h('canvas', { class: 'dr-map', width: 170, height: 170 });
  private aimEl = h('div', { class: 'ta-aim hidden' });
  private fireB: HTMLButtonElement;
  private quitB: HTMLElement;
  private sure = 0;

  constructor(private g: Game, private e: Entry) {
    const c = g.car, f = g.foot;
    this.back = { mode: g.mode, foot: f.active, x: c.x, z: c.z, heading: c.heading, yaw: g.camYaw, time: g.time, car: g.spec.id, ...g.signs() };
    g.curtain(1.1, t('ta.title'), t('ta.sub'));
    setSirenVolume(0);
    f.active = false;
    this.build();
    for (const id of e.ids) this.foes.set(id, { id, name: e.name(id), pts: 0, hp: TANK.hp, out: 0, safe: 0, bot: null });
    this.me = this.foes.get(e.id)!;
    if (!e.send) for (const q of this.foes.values()) if (q !== this.me) q.bot = this.robot(q.id);
    g.setCar('tank');
    const p = place(Math.max(0, e.ids.indexOf(e.id)));
    g.car.place(p.x, p.z, p.heading); g.refreshCar();
    this.gun = new Cannon(g, new Gang(g));
    this.gun.arena = { marks: (by) => this.marks(by), walls, boom: (x, z, by) => this.boom(x, z, by) };
    g.world.setTime(NOON); g.mesh.setNight(g.world.night);
    this.quitB = h('button', { type: 'button', class: 'icon-btn dr-quit', 'aria-label': t('c.dr.quit'), onclick: () => this.leaveAsk() }, svg(ICON.close), h('span', null, t('c.dr.quit')));
    this.fireB = btn(t('tk.fire'), () => this.fire(), 'btn btn-fire ta-fire');
    // the shot goes with the touch, not with the end of it
    this.fireB.addEventListener('pointerdown', (x) => { x.preventDefault(); this.fire(); });
    this.ui = h('div', { class: 'derby arena' }, h('div', { class: 'dr-top' }, h('div', { class: 'dr-place' }, this.placeEl, h('small', null, t('c.dr.place'))), h('div', { class: 'dr-lap' }, this.ptsEl, this.timeEl), this.life), this.list, this.map, this.aimEl, this.big, this.fireB, this.quitB);
    g.el.appendChild(this.ui);
    g.setMode('race');
    g.input.setMode('none');
    this.rank(); this.lives();
  }

  // ---- what stands there ----------------------------------------------------------------------------

  private build(): void {
    const put = (geo: THREE.BufferGeometry, m: THREE.Material, cast = false): void => { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; o.castShadow = cast; this.group.add(o); this.trash.push(geo, m); };
    const land = new Builder(), solid = new Builder();
    for (const [x0, z0, x1, z1] of [[-R - 150, -R - 150, R + 150, -R], [-R - 150, R, R + 150, R + 150], [-R - 150, -R, -R, R], [R, -R, R + 150, R]]) land.floor(CX + x0, CZ + z0, CX + x1, CZ + z1, 0.004, C.grass);
    land.floor(CX - R, CZ - R, CX + R, CZ + R, 0.004, C.sand);
    put(kinds(land.build(), new Map([[C.sand, KIND.soil], [C.grass, KIND.grass]])), groundMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const box = new THREE.BoxGeometry(1, 1, 1), m4 = new THREE.Matrix4();
    const block = (x: number, y: number, z: number, w: number, hh: number, d: number, col: number): void => solid.add(box, m4.makeScale(w, hh, d).setPosition(x, y, z), col);
    for (const { b, hgt, col } of LOOK) {
      const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0;
      block(x, hgt / 2, z, w, hgt, d, col); block(x, hgt + 0.05, z, w + 0.2, 0.12, d + 0.2, C.dark);
      // the ribs of a container
      if (col !== C.wall) for (let i = 1; i < 8; i++) if (w > d) block(b.x0 + (w * i) / 8, hgt / 2, z, 0.16, hgt - 0.3, d + 0.12, col); else block(x, hgt / 2, b.z0 + (d * i) / 8, w + 0.12, hgt - 0.3, 0.16, col);
    }
    for (let i = 0; i < 24; i++) for (const s of [-1, 1]) { const q = -R + 2.5 + i * 5, col = i % 2 ? C.white : C.red; block(CX + q, 1.1, CZ + s * (R + 0.4), 4.9, 2.2, 0.8, col); block(CX + s * (R + 0.4), 1.1, CZ + q, 0.8, 2.2, 4.9, col); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) { block(CX + a * (R + 2), 5, CZ + b * (R + 2), 0.5, 10, 0.5, C.dark); block(CX + a * (R + 1.4), 10, CZ + b * (R + 1.4), 2.4, 1.2, 2.4, C.white); }
    box.dispose();
    put(solid.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), true);
    const tex = canvasTexture(1024, 160, (x, w, hh) => { x.fillStyle = '#c4161f'; x.fillRect(0, 0, w, hh); paintMark(x, 'fargo', true, w / 2 - 330, hh / 2 - 48, 660, () => undefined); }, false);
    this.trash.push(tex);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2, m = new THREE.Mesh(new THREE.PlaneGeometry(24, 3.75), new THREE.MeshBasicMaterial({ map: tex }));
      m.position.set(CX + Math.sin(a) * (R + 0.2), 4.2, CZ + Math.cos(a) * (R + 0.2)); m.rotation.y = a + Math.PI;
      this.group.add(m); this.trash.push(m.geometry, m.material as THREE.Material);
    }
    this.g.world.scene.add(this.group);
  }
  private robot(n: number): Bot {
    const s = carById('tank'), p = place(n * 2), mesh = buildCar({ body: s.body, model: s.model, len: s.len, wid: s.wid, hgt: s.hgt, wheelR: s.wheelR }, { color: s.color });
    rival(mesh);
    this.g.world.scene.add(mesh.group);
    return { x: p.x, z: p.z, heading: p.heading, v: 0, yaw: 0, wait: 2 + n * 0.7, gx: CX, gz: CZ, goT: 0, stuck: 0, skill: 0.75 + n * 0.07, mesh, spin: 0 };
  }

  // ---- who is where -----------------------------------------------------------------------------------

  private alive(q: Foe): boolean { return performance.now() >= q.out; }
  private at(q: Foe): { x: number; z: number } | null {
    if (q === this.me) return this.g.car;
    if (q.bot) return q.bot;
    const m = this.g.online?.mates.list.get(q.id);
    return m?.car.on && Math.abs(m.car.x - CX) < R + 8 && Math.abs(m.car.z - CZ) < R + 8 ? m.car : null;
  }
  /** Whom a shell of `by` may strike; 0 is the player himself, whatever his number. */
  private marks(by: number): { x: number; z: number; id: number }[] {
    const out: { x: number; z: number; id: number }[] = [];
    if (!this.on) return out;
    for (const q of this.foes.values()) { if (this.no(q) === by || !this.alive(q)) continue; const p = this.at(q); if (p) out.push({ x: p.x, z: p.z, id: q.id }); }
    return out;
  }
  private no(q: Foe): number { return q === this.me ? 0 : q.id || 256; }
  has(id: number): boolean { return this.foes.has(id) && !!this.e.send; }
  placeOf(id: number): number { return this.order.findIndex((q) => q.id === id) + 1; }
  air(id: number): boolean { const q = this.foes.get(id); return !q || !this.alive(q); }

  // ---- shooting ----------------------------------------------------------------------------------------

  key(k: string): void { if (k === 'f' || k === 'e' || k === 'enter') this.fire(); }
  private fire(): void {
    if (!this.on || this.sheet || !this.alive(this.me)) return;
    const s = this.gun.fire();
    if (s) this.e.send?.({ a: Math.round(s.a * 1000) / 1000 });
  }
  private boom(x: number, z: number, by: number): void {
    let best: { id: number } | null = null, bd = 4.4;
    for (const m of this.marks(by)) { const d = Math.hypot(m.x - x, m.z - z); if (d < bd) { bd = d; best = m; } }
    if (!best) return;
    // each page speaks for its own shells only
    if (this.e.send) { if (!by) this.e.send({ id: best.id }); return; }
    const q = this.foes.get(best.id)!;
    if (performance.now() < q.safe) return;
    this.struck([...this.foes.values()].find((f) => this.no(f) === by)!, q, q.hp - 1);
  }
  /** From the server: somebody has fired, or has been struck. */
  shots(m: { by: number; a?: number; id?: number; hp?: number }): void {
    const by = this.foes.get(m.by), q = m.id === undefined ? null : this.foes.get(m.id);
    if (!by) return;
    if (q) { this.struck(by, q, m.hp ?? 0); return; }
    const p = this.at(by), mesh = this.g.online?.mates.list.get(by.id)?.mesh;
    if (!p || m.a === undefined) return;
    if (mesh?.gun) { mesh.gun.turret.rotation.y = angle(m.a - (p as { heading?: number }).heading!); mesh.gun.barrel.position.z = 0.5; }
    this.gun.shoot(p.x, p.z, m.a, this.no(by));
  }
  private struck(by: Foe, q: Foe, hp: number): void {
    const g = this.g, p = this.at(q), now = performance.now(), mine = by === this.me;
    by.pts += hp > 0 ? TANK.hit : TANK.last;
    q.hp = hp;
    if (p) g.fume.sparks(p.x, 1.2, p.z, 0, 0, 0, 0, 16);
    if (hp <= 0) {
      q.out = now + TANK.rest; q.safe = q.out + 1500; q.hp = TANK.hp;
      if (p) { g.fume.flash(p.x, 1.4, p.z, 8); for (let i = 0; i < 16; i++) g.fume.engine(p.x + (Math.random() - 0.5) * 4, 0.6 + Math.random() * 2, p.z + (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 1); g.fume.shards(p.x, 1, p.z, 0, 0, 0, 0, 1, q === this.me ? 0xc4161f : 0x4a5a2a); }
      sfx.boom(q === this.me ? 1 : 0.8);
    }
    if (mine) { if (hp <= 0) sfx.coin(); else sfx.ok(); this.shout(t(hp <= 0 ? 'ta.kill' : 'ta.hit'), 'good', 1.2); }
    if (q === this.me) {
      g.jar(0.9); vibrate(hp <= 0 ? [200, 60, 200] : 120);
      this.ui.classList.remove('hurt'); void this.ui.offsetWidth; this.ui.classList.add('hurt');
      if (hp <= 0) { this.shout(t('ta.dead'), 'info', 3); g.input.setMode('none'); }
      this.lives();
    }
    this.rank();
  }
  /** A new tank, as far from everybody as there is a place. */
  private fresh(q: Foe): void {
    const others = [...this.foes.values()].filter((f) => f !== q && this.alive(f)).map((f) => this.at(f)).filter((p) => !!p);
    let best = place(0), bd = -1;
    for (let i = 0; i < 10; i++) { const p = place(i), d = Math.min(200, ...others.map((o) => Math.hypot(o!.x - p.x, o!.z - p.z))); if (d > bd) { bd = d; best = p; } }
    q.out = 0;
    if (q.bot) { q.bot.x = best.x; q.bot.z = best.z; q.bot.heading = best.heading; q.bot.v = 0; q.bot.goT = 0; q.bot.mesh.group.visible = true; return; }
    if (q !== this.me) return;
    this.g.car.place(best.x, best.z, best.heading); this.g.refreshCar(); this.g.carMesh.group.visible = true;
    if (this.on && !this.sheet && this.overT < 0) this.g.input.setMode('drive');
    this.lives();
  }

  // ---- every picture ------------------------------------------------------------------------------------

  news(heat: Heat): void {
    this.heat = heat;
    for (const q of [...this.foes.values()]) if (q !== this.me && !heat.in.includes(q.id)) this.foes.delete(q.id);
    if (heat.s === 'end' && this.overT < 0) this.end();
  }
  private get left(): number { return Math.max(0, (this.e.go + (this.e.send ? TANK.run : SOLO * 1000) - performance.now()) / 1000); }

  update(dt: number, up: boolean): void {
    const g = this.g, now = performance.now(), c = g.car;
    g.time += dt;
    this.lights(now);
    for (const q of this.foes.values()) if (q.out && now >= q.out) this.fresh(q);
    if (q0(this.me, now)) this.drive(dt); else { c.v = 0; g.carMesh.group.visible = false; if (Math.random() < dt * 14) g.fume.engine(c.x, 1, c.z, 0, 0, 0.9); }
    for (const q of this.foes.values()) if (q.bot) this.think(q, q.bot, dt);
    this.gun.update(dt, g.carMesh, true);
    // the others' tanks are green
    for (const q of this.foes.values()) {
      const m = q.bot || q === this.me ? null : g.online?.mates.list.get(q.id);
      if (!m?.mesh?.gun) continue;
      if (!this.painted.has(m.mesh)) { this.painted.add(m.mesh); rival(m.mesh); }
      if (now < q.out) m.mesh.group.visible = false;
    }
    g.camDrive(dt);
    this.paint(now);
    this.listT -= dt;
    if (this.listT <= 0) { this.listT = 0.15; this.draw(now); }
    this.sayT -= dt;
    if (this.sayT <= 0 && this.on && this.big.classList.contains('show')) this.big.className = 'dr-big';
    if (this.sure && now > this.sure) { this.sure = 0; this.quitB.classList.remove('ask'); }
    if (this.e.send) { this.lostT = up ? 0 : this.lostT + dt; if (this.lostT > 12) { this.leave(); return; } }
    if (this.on && !this.warned && this.left < 30) { this.warned = true; this.shout(t('ta.last'), 'good', 2); sfx.nav(); }
    if (this.on && !this.e.send && this.left <= 0 && this.overT < 0) this.end();
    if (this.overT >= 0 && !this.sheet) { this.overT -= dt; if (this.overT < 0) { this.overT = 0; this.podium(); } }
  }
  private end(): void { this.overT = 1.2; this.on = false; this.g.input.setMode('none'); this.shout(t('ta.over'), 'go', 9); sfx.whistle(); }

  private lights(now: number): void {
    if (this.on || this.overT >= 0 || this.sheet) return;
    const n = Math.ceil((this.e.go - now) / 1000);
    if (n <= 0) { this.on = true; this.g.input.setMode('drive'); this.shout(t('c.dr.go'), 'go', 1.3); sfx.whistle(); return; }
    if (n === this.count) return;
    this.count = n;
    if (n <= 3) { this.shout(String(n), 'num', 2); sfx.scan(); } else if (n < 8) this.shout(t('ta.how'), 'info', 3);
  }
  private drive(dt: number): void {
    const g = this.g, c = g.car, d = this.drv, inp = g.input.drive, free = this.on && !g.blocking && !this.sheet;
    d.steer = free ? inp.steer : 0; d.throttle = free ? inp.throttle : 0; d.brake = free ? inp.brake : c.v > 0.3 ? 1 : 0; d.handbrake = free && inp.handbrake;
    // no faster than one can aim
    if (c.kmh > 62) d.throttle = 0;
    c.powerK = 1.25; c.gripK = 1.2; c.surf = 1;
    c.step(dt, d);
    const hit = c.hitBoxes(walls(c.x, c.z));
    if (hit && hit.impact > 0.9) { g.smash(hit, null, true); g.input.active = true; }
    const hm = g.online?.mates.meet(dt);
    if (hm && hm.hit.impact > 0.8) g.smash(hm.hit, null, true);
    for (const q of this.foes.values()) {
      const b = q.bot;
      if (!b || !this.alive(q)) continue;
      const dx = c.x - b.x, dz = c.z - b.z, far = Math.hypot(dx, dz) || 1;
      if (far < 4.4) { const p = (4.4 - far) / 2; c.x += (dx / far) * p; c.z += (dz / far) * p; b.x -= (dx / far) * p; b.z -= (dz / far) * p; c.v *= 0.9; b.v *= 0.8; }
    }
    c.x = clamp(c.x, CX - R + 1.6, CX + R - 1.6); c.z = clamp(c.z, CZ - R + 1.6, CZ + R - 1.6);
    c.yf = c.yr = 0;
    g.rubber(dt);
    c.apply(g.carMesh, dt);
  }

  // ---- the robots -----------------------------------------------------------------------------------------

  private think(q: Foe, b: Bot, dt: number): void {
    const g = this.g;
    if (!this.alive(q)) { b.mesh.group.visible = false; if (Math.random() < dt * 14) g.fume.engine(b.x, 1, b.z, 0, 0, 0.9); return; }
    // the nearest one he can see, and he has seen the player last
    let aim: { x: number; z: number } | null = null, bk = 1e9;
    if (this.on) for (const m of this.marks(this.no(q))) { const d = Math.hypot(m.x - b.x, m.z - b.z) + (m.id === this.me.id ? 14 : 0); if (d < bk && d < 75 && clear(b.x, b.z, m.x, m.z)) { bk = d; aim = m; } }
    b.goT -= dt;
    const far = Math.hypot(b.gx - b.x, b.gz - b.z);
    if (b.goT <= 0 || far < 5) for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.283, r = 12 + Math.random() * 40;
      b.gx = CX + Math.sin(a) * r; b.gz = CZ + Math.cos(a) * r; b.goT = 7;
      if (!ALL.some((s) => insideSolid(s, b.gx, b.gz, 3)) && clear(b.x, b.z, b.gx, b.gz)) break;
    }
    const w = angle(Math.atan2(b.gx - b.x, b.gz - b.z) - b.heading), go = this.on ? (Math.abs(w) > 0.9 ? 2.5 : 9.5 * b.skill) : 0;
    b.heading = angle(b.heading + clamp(w, -1, 1) * dt * 1.7);
    b.v += clamp(go - b.v, -14 * dt, 7 * dt);
    const x0 = b.x, z0 = b.z, push = { nx: 0, nz: 0, pen: 0 };
    b.x += Math.sin(b.heading) * b.v * dt; b.z += Math.cos(b.heading) * b.v * dt;
    for (const s of walls(b.x, b.z)) if (pushOut(s, b.x, b.z, 2.1, push)) { b.x += push.nx * push.pen; b.z += push.nz * push.pen; }
    for (const o of this.foes.values()) if (o.bot && o !== q && this.alive(o)) { const dx = b.x - o.bot.x, dz = b.z - o.bot.z, d = Math.hypot(dx, dz) || 1; if (d < 4.2) { b.x += (dx / d) * (4.2 - d) * 0.5; b.z += (dz / d) * (4.2 - d) * 0.5; } }
    if (this.on && Math.hypot(b.x - x0, b.z - z0) < 0.8 * dt) { b.stuck += dt; if (b.stuck > 0.8) { b.stuck = 0; b.goT = 0; } } else b.stuck = 0;
    // the turret, and the shot: he is not a very good one, and worse at somebody who moves
    const want = aim ? angle(Math.atan2(aim.x - b.x, aim.z - b.z) - b.heading) : 0, off = angle(want - b.yaw);
    b.yaw = angle(b.yaw + clamp(off, -1, 1) * Math.min(1, dt * 4));
    b.wait -= dt;
    if (aim && b.wait <= 0 && Math.abs(off) < 0.12) {
      b.wait = 2.3 + Math.random() * 1.8;
      if (b.mesh.gun) b.mesh.gun.barrel.position.z = 0.5;
      this.gun.shoot(b.x, b.z, b.heading + b.yaw + (Math.random() - 0.5) * 0.16, this.no(q), Math.min(REACH, bk + 6));
    }
    const m = b.mesh;
    m.group.visible = true;
    m.group.position.set(b.x, 0, b.z); m.group.rotation.y = b.heading;
    b.spin += (b.v * dt) / 0.36;
    if (m.gun) m.gun.turret.rotation.y = b.yaw;
    m.pose?.(0, b.spin, b.spin);
  }

  // ---- what he sees -----------------------------------------------------------------------------------------

  private rank(): void {
    this.order = [...this.foes.values()].sort((a, b) => b.pts - a.pts || (a === this.me ? -1 : b === this.me ? 1 : 0));
    const at = this.order.indexOf(this.me), show = this.order.slice(0, 3);
    if (at > 2) show.push(this.me);
    this.placeEl.textContent = `${at + 1}/${this.order.length}`;
    this.ptsEl.textContent = `${this.me.pts} ${t('ta.points')}`;
    this.list.replaceChildren(...show.map((q) => { const n = this.order.indexOf(q); return h('div', { class: (q === this.me ? 'me' : '') + (n === 0 ? ' first' : '') }, h('i', null, String(n + 1)), h('b', null, q.name), h('em', null, String(q.pts))); }));
  }
  private lives(): void { this.life.replaceChildren(...Array.from({ length: TANK.hp }, (_, i) => h('i', { class: i < this.me.hp ? 'on' : '' }))); }
  private shout(text: string, cls: string, sec = 2.2): void {
    this.big.className = 'dr-big'; void this.big.offsetWidth;
    this.big.textContent = text; this.big.className = 'dr-big show ' + cls; this.sayT = sec;
  }
  private tags = new Map<number, HTMLElement>();
  private paint(now: number): void {
    const cam = this.g.world.camera, w = this.ui.clientWidth, hgt = this.ui.clientHeight, s = Math.ceil(this.left);
    this.timeEl.textContent = mmss(this.on ? s : this.e.send ? TANK.run / 1000 : SOLO);
    this.fireB.classList.toggle('load', this.gun.wait > 0.05 || !this.alive(this.me));
    const m = this.on && this.alive(this.me) ? this.gun.aim() : null;
    if (m) { this.v.set(m.x, 1.3, m.z).project(cam); this.aimEl.style.transform = `translate(-50%, -50%) translate(${((this.v.x + 1) / 2) * w}px, ${((1 - this.v.y) / 2) * hgt}px)`; }
    this.aimEl.classList.toggle('hidden', !m || this.v.z > 1);
    // the robots' names; the players' own are drawn with their tanks
    for (const q of this.foes.values()) {
      if (!q.bot) continue;
      let el = this.tags.get(q.id);
      if (!el) { el = h('div', { class: 'mate' }, h('span', null, q.name)); this.tags.set(q.id, el); this.ui.prepend(el); }
      this.v.set(q.bot.x, 3.1, q.bot.z).project(cam);
      el.hidden = now < q.out || this.v.z > 1 || Math.abs(this.v.x) > 1.05 || !!this.sheet;
      el.style.transform = `translate(-50%, -100%) translate(${((this.v.x + 1) / 2) * w}px, ${((1 - this.v.y) / 2) * hgt}px)`;
    }
  }
  private draw(now: number): void {
    const x = this.map.getContext('2d')!, S = 170, k = S / (R * 2 + 4), px = (q: number): number => S / 2 - (q - CX) * k, pz = (q: number): number => S / 2 - (q - CZ) * k;
    x.clearRect(0, 0, S, S);
    x.fillStyle = 'rgba(10,16,24,.62)'; x.fillRect(0, 0, S, S);
    x.fillStyle = 'rgba(233,237,242,.55)';
    for (const { b } of LOOK) x.fillRect(px(b.x1), pz(b.z1), (b.x1 - b.x0) * k, (b.z1 - b.z0) * k);
    for (const q of this.foes.values()) {
      const p = this.at(q);
      if (!p || now < q.out) continue;
      x.beginPath(); x.arc(px(p.x), pz(p.z), q === this.me ? 7 : 6, 0, 7); x.fillStyle = q === this.me ? '#ed1f2b' : '#9bd14b'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#10151c'; x.stroke();
      if (q === this.me) { const a = this.g.car.heading; x.beginPath(); x.moveTo(px(p.x), pz(p.z)); x.lineTo(px(p.x + Math.sin(a) * 9), pz(p.z + Math.cos(a) * 9)); x.strokeStyle = '#fff'; x.stroke(); }
    }
  }

  // ---- the end ------------------------------------------------------------------------------------------------

  private leaveAsk(): void {
    sfx.tap();
    if (this.sure) { this.leave(); return; }
    this.sure = performance.now() + 3500; this.quitB.classList.add('ask');
  }
  private podium(): void {
    const g = this.g, e = this.e, rows = this.heat?.s === 'end' ? this.heat.list.map(([id, , pts]) => ({ id, pts, name: this.heat!.names?.[id] || e.name(id) })) : this.order.map((q) => ({ id: q.id, pts: q.pts, name: q.name }));
    const at = rows.findIndex((r) => r.id === e.id) + 1, prize = rows[at - 1]?.pts ? prizeFor(at, rows.length) : 0;
    let again = false;
    this.ui.classList.add('over');
    if (at === 1) sfx.fanfare(); else sfx.ok();
    const s = (this.sheet = g.modal([
      prize ? h('p', { class: 'dr-prize' }, t('c.dr.prize', som(prize))) : '',
      h('div', { class: 'crew-list' }, ...rows.map((r, i) => h('div', { class: 'crew-row' + (r.id === e.id ? ' me' : '') + (i === 0 ? ' first' : '') }, h('i', null, String(i + 1)), h('div', null, h('b', null, r.name)), h('em', null, String(r.pts))))),
      h('p', { class: 'goal-note' }, t('c.dr.back')),
      !e.send ? btn(t('ta.again'), () => { again = true; s.close(); }, 'btn btn-go btn-lg btn-block') : '',
      btn(t('c.dr.town'), () => s.close(), 'btn btn-primary btn-lg btn-block'),
    ], { title: at === 1 ? t('ta.won') : t('c.dr.mine', at), cls: 'crew-sheet', onClose: () => { this.sheet = null; this.leave(at); if (prize) g.later(1.4, () => g.pay(prize, 'bonus')); if (again) g.later(1.2, () => { if (!g.derby && !g.blocking) g.derby = new Arena(g, alone()); }); } }));
    window.setTimeout(() => { if (this.sheet === s) s.close(); }, 25_000);
  }
  leave(at = 0): void {
    if (this.gone) return;
    const g = this.g, b = this.back;
    if (this.heat?.s !== 'end') this.e.quit();
    this.dispose();
    this.sheet?.close();
    g.curtain(1);
    for (const m of g.online?.mates.list.values() ?? []) if (m.mesh && this.painted.has(m.mesh)) m.show(g, false);
    g.setCar(b.car);
    g.car.place(b.x, b.z, b.heading); g.car.powerK = g.car.gripK = 1;
    g.refreshCar();
    g.camYaw = b.yaw;
    g.afterRace(b.time, b);
    g.foot.active = b.foot;
    g.derby = null;
    g.setMode(b.mode);
    if (at) g.later(0.5, () => g.online?.cheer(at === 1));
  }
  dispose(): void {
    if (this.gone) return;
    this.gone = true;
    this.gun.clear();
    this.ui.remove();
    this.g.world.scene.remove(this.group);
    for (const q of this.foes.values()) if (q.bot) this.g.world.scene.remove(q.bot.mesh.group);
    for (const x of this.trash) x.dispose();
  }
}
const q0 = (q: Foe, now: number): boolean => now >= q.out;
