// A room or a courtyard with people in it. It is drawn with the renderer of the game it belongs to, in place of
// the city: there is never more than one picture to draw.
import '../styles/stage.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { h } from '../shared/dom';
import { sfx } from '../shared/audio';
import type { Input } from '../engine/input';
import type { PersonLook, Pose } from '../engine/people';
import type { RealSky } from '../engine/sky';
import { pushOut, type Push, type Solid } from '../engine/solid';
import { Talk } from '../talk/talk';
import { Actor, Shots, type Place } from './actors';
import { Kit } from './kit';

export interface Host { renderer: THREE.WebGLRenderer; few: boolean; el: HTMLElement; sky?: RealSky; input?: Input }

/** How a set wants to be seen. */
export interface Layout {
  /** the wide view: the eye, and what it looks at */
  cam: [number, number, number, number, number, number];
  /** light from everywhere, and the sun: direction, strength, colour */
  env?: number;
  sun: [number, number, number, number, number];
  /** outdoors: under the city's own sky */
  sky?: boolean;
  back?: number;
  /** the last of the light, from above and below: less for a room in the dark */
  hemi?: number;
  /** walkable floor */
  floor: [number, number, number, number];
  /** a hall too big for one picture: the camera goes with the player, so far behind, above and ahead of him, and never past `end` */
  follow?: { back: number; up: number; ahead: number; end: number };
  /** the way from one point to another, round what stands there */
  way?: (a: { x: number; z: number }, b: { x: number; z: number }) => { x: number; z: number }[];
  /** how high the floor is; `y`: how high the one is who asks, where floors lie above each other */
  ground?: (x: number, z: number, y?: number) => number;
  /** a place too high or too long for one picture: where the camera is for somebody who stands there, and what it looks at */
  view?: (m: Actor, tall: boolean) => [number, number, number, number, number, number];
  /** where the stick leads there, and where one cannot go */
  steer?: (x: number, z: number, vx: number, vz: number) => [number, number];
  hold?: (m: Actor) => void;
  /** metres a second at a full stick */
  pace?: number;
  /** set by the stage: the player */
  who?: () => Actor | null;
}
export type SetOf = (k: Kit) => Layout;

/** Something to do in the room; `y` is where its label hangs. */
export interface Hot { x: number; z: number; y?: number; label: string; /** where the player stands to do it */ at?: { x: number; z: number }; run: () => unknown; main?: boolean }

const envs = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
function roomLight(r: THREE.WebGLRenderer): THREE.Texture {
  let t = envs.get(r);
  if (!t) { const p = new THREE.PMREMGenerator(r), s = new RoomEnvironment(); t = p.fromScene(s, 0.04).texture; envs.set(r, t); p.dispose(); s.dispose(); }
  return t;
}

export class Stage implements Place {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(46, 1, 0.05, 2400);
  actors: Actor[] = [];
  /** who is who in the conversation */
  cast: Record<string, Actor> = {};
  shots = new Shots(this);
  talk: Talk;
  layout: Layout;
  kit: Kit;
  me: Actor | null = null;
  /** the player may walk about and touch things */
  free = false;
  time = 0;
  side = 1;
  gone = false;
  private sun = new THREE.DirectionalLight(0xffffff, 2);
  private noon = 0;
  private waits: { t: number; r: () => void }[] = [];
  private wide = true;
  private look = new THREE.Vector3();
  private eye = new THREE.Vector3();
  private set = false;
  private last = '';
  private hots: { o: Hot; el: HTMLButtonElement; wide?: number }[] = [];
  private ui = h('div', { class: 'stage-ui' });
  private wall: Push = { nx: 0, nz: 0, pen: 0 };
  private fov = 46;
  private zoomK = 1;
  private stepT = 0;

  constructor(private o: Host, build: SetOf) {
    this.kit = new Kit(o.few);
    const l = (this.layout = build(this.kit));
    this.kit.done();
    l.who = () => this.me;
    this.scene.add(this.kit.root, this.sun, this.sun.target);
    if (l.sky && o.sky) { this.scene.add(o.sky.mesh); this.scene.environment = o.sky.scene?.environment ?? null; this.scene.environmentIntensity = l.env ?? 0.9; } else {
      this.scene.environment = roomLight(o.renderer);
      this.scene.environmentIntensity = l.env ?? 0.4;
      this.scene.background = new THREE.Color(l.back ?? 0x15130f);
    }
    const [sx, sy, sz, power, color] = l.sun, s = this.sun.shadow, size = o.few ? 1024 : 2048, r = Math.max(l.floor[2] - l.floor[0], l.floor[3] - l.floor[1]) * 0.62 + 1;
    this.sun.position.set(sx, sy, sz).normalize().multiplyScalar(18);
    this.noon = this.sun.position.y;
    this.sun.intensity = power; this.sun.color.setHex(color);
    this.sun.castShadow = true;
    s.mapSize.set(size, size); s.bias = -0.0004; s.normalBias = 0.02; s.radius = 4;
    Object.assign(s.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 40 });
    this.scene.add(new THREE.HemisphereLight(0xfff6ea, 0x8a7a66, l.hemi ?? 0.32));
    o.el.appendChild(this.ui);
    this.talk = new Talk(o.el, { wait: (t) => this.wait(t), with: (who) => this.film(who), phone: (who) => who === this.wire });
    this.resize();
  }

  ground(x: number, z: number, y = 0): number { return this.layout.ground?.(x, z, y) ?? 0; }
  zoom(k: number): void { if (Math.abs(k - this.zoomK) < 0.002) return; this.zoomK = k; this.camera.fov = this.fov / k; this.camera.updateProjectionMatrix(); }

  /** The player has seen enough: everybody arrives, nobody says a word, and nothing takes time any more. */
  rush(): void {
    this.hasty = true;
    this.talk.close();
    for (const w of this.waits) w.r();
    this.waits.length = 0;
    for (const a of this.actors) a.arrive();
  }
  hasty = false;
  /** The game's own way to skip: as `rush`, but the conversation can go on afterwards. */
  hurry(on: boolean): void {
    this.hasty = on;
    if (on) for (const w of this.waits) w.t = 0;
  }
  /** while he walks about: what "skip" means here */
  out: (() => void) | null = null;
  /** this one is heard through a telephone */
  wire = '';
  /** somebody else holds the camera */
  eyes: ((dt: number) => void) | null = null;
  /** Seconds on the stage's own clock. */
  wait(sec: number): Promise<void> { return this.gone ? Promise.resolve() : new Promise((r) => this.waits.push({ t: this.hasty ? 0 : sec, r })); }

  add(who: string, look: PersonLook, x: number, z: number, heading: number, pose: Pose = 'idle', lift = 0): Actor {
    const a = new Actor(this, look, x, z, heading);
    a.pose = pose; a.lift = lift;
    this.actors.push(a);
    if (who) this.cast[who] = a;
    if (who === 'me') this.me = a;
    a.update(0);
    return a;
  }
  drop(a: Actor | undefined): void {
    if (!a) return;
    a.remove();
    this.actors = this.actors.filter((q) => q !== a);
    for (const k in this.cast) if (this.cast[k] === a) delete this.cast[k];
    if (this.me === a) this.me = null;
  }

  /** Points the camera at whoever speaks: his own place for it, or over the shoulder of the one he speaks to. */
  private film(who: string) {
    const a = this.cast[who];
    if (!a) return null;
    this.wide = false;
    if (a.shot) { const s = a.shot; this.shots.from(s[0], s[1], s[2], s[3], s[4], s[5], s[6] ?? 1.1); } else {
      const other = this.cast[this.last !== who && this.last ? this.last : who === 'me' ? '' : 'me'] ?? Object.values(this.cast).find((q) => q !== a);
      if (other) { a.eye = { x: other.x, z: other.z }; other.eye = { x: a.x, z: a.z }; this.shots.over(a, other, who === 'me' ? -this.side : this.side); }
    }
    this.last = who;
    return a.p;
  }

  /** Back to the view of the whole room. */
  whole(): void { this.wide = true; this.set = false; this.last = ''; this.zoom(1); }
  /** One picture from a point of one's choice. */
  cut(x: number, y: number, z: number, tx: number, ty: number, tz: number, zoom = 1): void { this.wide = false; this.shots.from(x, y, z, tx, ty, tz, zoom); }
  two(a: string, b: string, side = 1, far = 0): void { const p = this.cast[a], q = this.cast[b]; if (p && q) { this.wide = false; this.shots.two(p, q, side, far); } }
  /** For lines that belong to a picture already chosen. */
  hold(...ids: string[]): Promise<void> { const c = this.cast; this.cast = {}; return this.talk.say(...ids).then(() => { this.cast = { ...c, ...this.cast }; }); }

  say(...ids: string[]): Promise<void> { return this.gone ? Promise.resolve() : this.hasty ? this.wait(0) : this.talk.say(...ids); }
  pick(...ids: string[]): Promise<number> { return this.gone ? Promise.resolve(0) : this.hasty ? this.wait(0).then(() => 0) : this.talk.pick(...ids); }

  /** What can be done here. Labels hang in the room; a tap walks there and does it. */
  offer(list: Hot[]): void {
    for (const q of this.hots) q.el.remove();
    this.hots = list.map((o) => ({ o, el: h('button', { type: 'button', class: 'hot' + (o.main ? ' main' : ''), onclick: (e: Event) => { e.stopPropagation(); void this.go(o); } }, o.label) as HTMLButtonElement }));
    this.ui.append(...this.hots.map((q) => q.el));
  }
  private busy = false;
  private async go(o: Hot): Promise<void> {
    if (this.busy || !this.free) return;
    this.busy = true;
    sfx.tap();
    try {
      const m = this.me;
      if (m) { const p = o.at ?? o; if (Math.hypot(p.x - m.x, p.z - m.z) > 0.25) await m.walk(this.layout.way?.(m, p) ?? p, this.layout.way ? 2.8 : 2.1); m.face(o.x, o.z); }
      if (!this.gone) await o.run();
    } finally { this.busy = false; }
  }
  /** Resolves when one of the things on offer has been chosen that ends the walk. */
  roam(list: Hot[], view = true, out: (() => void) | null = null): void { this.out = out; if (this.hasty && out) { out(); return; } this.free = this.steers = true; this.o.input?.setMode('foot'); if (view) this.whole(); this.offer(list); }

  private stroll(dt: number): void {
    const m = this.me, i = this.o.input?.move;
    if (!m) return;
    m.vx = m.vz = 0;
    if (!i || !this.free || m.walking || this.talk.on || this.busy) return;
    const l = Math.hypot(i.x, i.y);
    if (l < 0.12) return;
    const [x, , z, tx, , tz] = this.layout.cam, d = Math.hypot(tx - x, tz - z) || 1, fx = (tx - x) / d, fz = (tz - z) / d, v = (this.layout.pace ?? 2.2) * Math.min(1, l);
    m.vx = (fx * i.y - fz * i.x) * v; m.vz = (fz * i.y + fx * i.x) * v;
    if (this.layout.steer) [m.vx, m.vz] = this.layout.steer(m.x, m.z, m.vx, m.vz);
    this.stepT -= dt;
    if (this.stepT <= 0) { this.stepT = 0.42; sfx.step(); }
    const f = this.layout.floor;
    for (const s of [...this.kit.solids, ...this.people()]) if (pushOut(s, m.x, m.z, 0.24, this.wall)) { m.x += this.wall.nx * this.wall.pen; m.z += this.wall.nz * this.wall.pen; }
    m.x = Math.max(f[0] + 0.25, Math.min(f[2] - 0.25, m.x)); m.z = Math.max(f[1] + 0.25, Math.min(f[3] - 0.25, m.z));
    this.layout.hold?.(m);
  }
  private people(): Solid[] { const y = this.me?.p.group.position.y ?? 0; return this.actors.filter((a) => a !== this.me && !a.lift && Math.abs(a.p.group.position.y - y) < 1.2).map((a) => ({ x0: a.x - 0.16, x1: a.x + 0.16, z0: a.z - 0.16, z1: a.z + 0.16 })); }

  /** Everybody where they belong before the first picture. */
  settle(): void { for (const a of this.actors) a.update(0); }
  update(dt: number): void {
    this.time += dt;
    for (let i = this.waits.length - 1; i >= 0; i--) { const w = this.waits[i]; w.t -= dt; if (w.t <= 0) { this.waits.splice(i, 1); w.r(); } }
    this.stroll(dt);
    if (this.hasty) for (const a of this.actors) a.arrive();
    for (const a of this.actors) a.update(dt);
    for (const f of this.kit.moving) f(this.time, dt);
    // the light goes up with him, or there would be no shadows from the third floor on
    if (this.layout.view && this.me) { const y = this.me.p.group.position.y; this.sun.position.y = this.noon + y; this.sun.target.position.y = y; }
    if (this.eyes) this.eyes(dt); else if (this.wide) { this.shots.show(); this.overview(dt); } else this.shots.update(dt);
    this.labels();
  }

  /** The whole room; on a tall screen it is wider than the picture, which then goes with the player. */
  private overview(dt: number): void {
    const [x, y, z, tx, ty, tz] = this.layout.cam, tall = this.camera.aspect < 0.95, m = this.me;
    const dx = tall && m ? Math.max(-3, Math.min(3, m.x - tx)) * 0.8 : 0, back = tall ? 1.06 : 1, f = this.layout.follow, q = m && this.layout.view?.(m, tall);
    if (q) { _a.set(q[0], q[1], q[2]); _b.set(q[3], q[4], q[5]); } else if (f && m) { _a.set(m.x * 0.86, f.up * (tall ? 1.16 : 1), Math.min(f.end, m.z + f.back * (tall ? 1.14 : 1))); _b.set(m.x * 0.92, 1.15, m.z - f.ahead); } else { _a.set(tx + (x - tx) * back + dx, y * (tall ? 1.12 : 1), tz + (z - tz) * back); _b.set(tx + dx, ty - (tall ? 0.22 : 0), tz); }
    if (!this.set) { this.eye.copy(_a); this.look.copy(_b); this.set = true; }
    const k = 1 - Math.exp(-dt * (q ? 5 : 3));
    this.eye.lerp(_a, k); this.look.lerp(_b, k);
    this.camera.position.copy(this.eye);
    this.camera.position.x += Math.sin(this.time * 0.4) * 0.03;
    this.camera.lookAt(this.look);
  }

  /** the walking buttons are on the screen */
  steers = false;
  private labels(): void {
    const on = this.free && !this.talk.on && !this.busy && this.wide, el = this.o.el, w = el.clientWidth, hh = el.clientHeight;
    this.ui.hidden = !on;
    // nothing to steer with while somebody talks or something is being done
    if (on !== this.steers) { this.steers = on; this.o.input?.setMode(on ? 'foot' : 'none'); }
    if (!on) return;
    this.camera.updateMatrixWorld();
    // from the top down, and none on top of another
    const put: { x: number; y: number; w: number }[] = [];
    const m = this.layout.follow ? this.me : null;
    const at = this.hots.map((q) => {
      // in a big hall only what is near has a name, the rest is a dot
      const far = !!m && !q.o.main && Math.hypot(q.o.x - m.x, q.o.z - m.z) > 5.6;
      q.el.classList.toggle('far', far);
      _a.set(q.o.x, q.o.y ?? 1.5, q.o.z).project(this.camera);
      if (_a.z > 1) _a.set(0, -0.9, far ? 2 : 0);
      q.el.hidden = far && (_a.z > 1 || Math.abs(_a.x) > 0.98 || Math.abs(_a.y) > 0.8);
      return { q, x: (_a.x * 0.5 + 0.5) * w, y: (-_a.y * 0.5 + 0.5) * hh, w: far ? 17 : (q.wide ||= q.el.offsetWidth) / 2 + 6 };
    }).sort((a, b) => a.y - b.y);
    for (const a of at) {
      if (a.q.el.hidden) continue;
      a.x = Math.max(a.w, Math.min(w - a.w, a.x)); a.y = Math.max(118, Math.min(hh - 60, a.y));
      for (let again = true; again;) { again = false; for (const p of put) if (Math.abs(p.x - a.x) < p.w + a.w && Math.abs(p.y - a.y) < 52) { a.y = p.y + 52.5; again = true; } }
      put.push(a);
      a.q.el.style.transform = `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  resize(): void {
    const c = this.o.renderer.domElement, a = c.width / Math.max(1, c.height);
    if (Math.abs(a - this.camera.aspect) < 1e-3 && this.set) return;
    this.camera.aspect = a;
    this.fov = a < 0.95 ? Math.min(66, 46 + (0.95 - a) * 32) : 46;
    this.camera.fov = this.fov / this.zoomK;
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.resize();
    if (this.layout.sky && this.o.sky) this.o.sky.mesh.position.copy(this.camera.position);
    this.o.renderer.render(this.scene, this.camera);
  }

  /** `sky` goes back to the scene it came from. */
  close(home?: THREE.Scene): void {
    if (this.gone) return;
    this.gone = true;
    this.talk.close();
    this.ui.remove();
    for (const w of this.waits) w.r();
    this.waits.length = 0;
    for (const a of this.actors) a.remove();
    if (this.layout.sky && this.o.sky && home) home.add(this.o.sky.mesh);
    this.sun.shadow.map?.dispose();
    this.sun.dispose();
    this.kit.dispose();
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
