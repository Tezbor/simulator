// Everything that leaves the ground: the helicopter, the private jet and the fighter of the airport, the drone that carries a
// parcel, the parachute of whoever flew into a house. For the rest of the game a pilot is somebody on foot who happens to be
// high up: his car stays where it is, `foot` goes along with the machine, and mode 'fly' keeps the doors and the streets quiet.
// +z is forward and +x the LEFT of a machine, so a turn to the right makes the heading smaller.
import * as THREE from 'three';
import { insideSolid, polyOf, pushOut, type Push, type Solid } from '../engine/solid';
import { CRAFT_DIMS, buildCraft, type CraftMesh } from '../engine/craft';
import { blobMesh } from '../engine/cars';
import { animatePerson, buildPerson, type Person } from '../engine/people';
import { audioOut, sfx } from '../shared/audio';
import { btn, h, vibrate } from '../shared/dom';
import { num, som, t } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { toast } from '../shared/ui';
import { SPOT, STAND } from './airfield';
import { CURB_H } from './citymesh';
import type { Building, Walled } from './city';
import type { Game } from './game';
import { AirLife } from './airlife';
import type { Action } from './hud';
import './strings.sky';

export type FlyId = 'heli' | 'jet' | 'mig';
interface Spec {
  id: FlyId;
  /** parcels delivered before anybody lets him near it; the price of one flight, of the machine, and of flying it into something */
  at: number; hire: number; price: number; fix: number;
  /** how near its middle a wall may come */
  r: number;
  /** speeds, m/s: lifting off, slow, cruising, as fast as it goes; how it gathers speed and turns; how high it goes */
  off: number; slow: number; cruise: number; top: number; push: number; turn: number; roof: number;
}
export const FLEET: Record<FlyId, Spec> = {
  heli: { id: 'heli', at: 30, hire: 500_000, price: 400_000_000, fix: 1_000_000, r: 2.6, off: 0, slow: 0, cruise: 42, top: 62, push: 1, turn: 1.25, roof: 240 },
  jet: { id: 'jet', at: 60, hire: 1_500_000, price: 2_000_000_000, fix: 3_000_000, r: 2.6, off: 48, slow: 50, cruise: 82, top: 108, push: 13, turn: 0.72, roof: 420 },
  mig: { id: 'mig', at: 100, hire: 5_000_000, price: 10_000_000_000, fix: 8_000_000, r: 2.4, off: 54, slow: 58, cruise: 105, top: 190, push: 24, turn: 0.95, roof: 520 },
};
export const DRONE = { at: 40, price: 15_000_000, day: 300_000, reach: 900, top: 22, roof: 90, fix: 300_000 };

/** A machine somewhere: on its stand, where somebody left it, or in the air. */
interface Machine { id: FlyId; mesh: CraftMesh; x: number; y: number; z: number; heading: number; own: boolean; solid: Solid | null }
interface Wreck { mesh: CraftMesh; x: number; y: number; z: number; vx: number; vy: number; vz: number; w: number; t: number; hit: boolean }

const G = 9.8, wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const _look = new THREE.Vector3(), _eye = new THREE.Vector3();

/** Rotor blades that beat, or a jet that roars: made of the game's own noise, nothing is fetched. */
class Hum {
  private g: GainNode; private f: BiquadFilterNode; private s: AudioBufferSourceNode; private beat: OscillatorNode; private depth: GainNode; private tone: OscillatorNode; private tg: GainNode; private amp: GainNode;
  constructor(a: NonNullable<ReturnType<typeof audioOut>>, private kind: 'rotor' | 'jet' | 'drone') {
    const c = a.ctx;
    this.g = c.createGain(); this.g.gain.value = 0; this.g.connect(a.out);
    this.amp = c.createGain(); this.amp.gain.value = kind === 'jet' ? 1 : 0.55; this.amp.connect(this.g);
    this.f = c.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = 300; this.f.connect(this.amp);
    this.s = c.createBufferSource(); this.s.buffer = a.noise; this.s.loop = true; this.s.connect(this.f); this.s.start();
    this.beat = c.createOscillator(); this.beat.type = 'triangle'; this.beat.frequency.value = 11; this.depth = c.createGain(); this.depth.gain.value = kind === 'rotor' ? 0.5 : 0; this.beat.connect(this.depth); this.depth.connect(this.amp.gain); this.beat.start();
    this.tone = c.createOscillator(); this.tone.type = kind === 'drone' ? 'sawtooth' : 'sine'; this.tg = c.createGain(); this.tg.gain.value = 0; this.tone.connect(this.tg); this.tg.connect(this.g); this.tone.start();
  }
  /** `k`: how hard it works, 0–1.4; `v`: how loud */
  set(k: number, v: number): void {
    const n = this.g.context.currentTime, to = (p: AudioParam, x: number): void => { p.setTargetAtTime(x, n, 0.12); };
    if (this.kind === 'rotor') { to(this.g.gain, v * 0.5 * Math.min(1, k)); to(this.f.frequency, 240 + 420 * k); to(this.beat.frequency, 3 + 9.5 * k); to(this.tone.frequency, 60 + 90 * k); to(this.tg.gain, 0.09); }
    else if (this.kind === 'jet') { to(this.g.gain, v * (0.12 + 0.4 * k)); to(this.f.frequency, 260 + 1500 * k * k); to(this.tone.frequency, 500 + 1900 * k); to(this.tg.gain, 0.02 + 0.03 * k); }
    else { to(this.g.gain, v * 0.2); to(this.f.frequency, 900); to(this.tone.frequency, 150 + 130 * k); to(this.tg.gain, 0.16); }
  }
  stop(): void { const n = this.g.context.currentTime; this.g.gain.setTargetAtTime(0, n, 0.2); for (const o of [this.s, this.beat, this.tone]) o.stop(n + 1); window.setTimeout(() => this.g.disconnect(), 1300); }
}

/** Red and white, eight gores: it opens over whoever has jumped. */
function canopy(): THREE.Group {
  const o = new THREE.Group(), pos: number[] = [], col: number[] = [], P = Math.PI * 2, n = 16;
  const at = (i: number, j: number): [number, number, number] => { const a = (i / n) * P, b = (j / 4) * 1.28, k = 1 + 0.05 * Math.cos((i % 2) * Math.PI) * (j / 4); return [Math.cos(a) * Math.sin(b) * 3.1 * k, Math.cos(b) * 2.5, Math.sin(a) * Math.sin(b) * 3.1 * k]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
    const A = at(i, j), B = at(i + 1, j), D = at(i + 1, j + 1), E = at(i, j + 1), c = new THREE.Color(Math.floor(i / 2) % 2 ? 0xffffff : 0xd4141f);
    for (const q of [A, B, D, A, D, E]) { pos.push(...q); col.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); m.castShadow = true;
  const rope: number[] = []; for (let i = 0; i < n; i += 2) { const q = at(i, 4); rope.push(q[0], q[1], q[2], 0, -3.6, 0); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(rope, 3));
  o.add(m, new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xeeeeee })));
  return o;
}

export class Sky {
  /** the machine he sits in; the ones that stand about */
  in: Machine | null = null;
  parked: Machine[] = [];
  /** a machine lent for a mission: nobody sends him a bill */
  private guest = false;
  /** he has paid for one flight in this one */
  pass: FlyId | null = null;
  /** through the arch already */
  checked = false;
  private wrecks: Wreck[] = [];
  private hum: Hum | null = null;
  private who: Person | null = null;
  private chute: { mesh: THREE.Group; y: number; vy: number; open: number; x: number; z: number; heading: number; vx: number; vz: number } | null = null;
  private jumpT = 0;
  private box: Solid[] = [];
  private wall: Push = { nx: 0, nz: 0, pen: 0 };
  // the flight
  private v = 0; private vx = 0; private vz = 0; private vy = 0;
  private pitch = 0; private roll = 0; private spin = 0; private burn = 0; private up = false; private eager = 0; private rollT = 0;
  private yaw = 0; private lookH = 0;
  private smoke = false; private smokeT = 0;
  private closeT = 0; private close = 0; private won = 0; private boomed = false;
  private flown = 0; private high = 0;
  private alt = h('div', { class: 'hud-alt hidden' }, h('b', null, '0'), h('small', null, 'm'));
  // the drone
  drone: { mesh: CraftMesh; x: number; y: number; z: number; heading: number; vx: number; vz: number; vy: number; from: 'drive' | 'foot'; to: { x: number; z: number }; state: 'go' | 'drop'; t: number } | null = null;
  /** paid for until the end of the shift; broken until this moment of the shift */
  private rented = false; private droneOff = 0;
  private reachK = 1;

  private life: AirLife;

  constructor(private g: Game) { this.life = new AirLife(g); g.hud.el.append(this.alt); }

  private get book(): { own: string[]; n: number; drops: number; km: number; max: number } { return save().courier.air; }
  /** Flies he, or his drone? */
  get flying(): boolean { return this.g.mode === 'fly'; }
  /** too high for anybody on the ground */
  get aloft(): boolean { return this.g.mode === 'fly' && !this.drone && ((this.in?.y ?? this.chute?.y ?? 0) > 5); }
  /** where the picture is */
  get eye(): { x: number; z: number; heading: number } { const d = this.drone; if (d) return d; return this.in ?? this.chute ?? this.g.foot; }
  get y(): number { return this.drone?.y ?? this.in?.y ?? this.chute?.y ?? 0; }
  get kmh(): number { return this.drone || this.in ? Math.abs(this.v) * 3.6 : this.chute ? Math.hypot(this.chute.vx, this.chute.vz) * 3.6 : 0; }
  /** how it moves, and how far it is above the ground: for the others in the street */
  get going(): { x: number; z: number } { return { x: this.vx, z: this.vz }; }
  get high0(): number { const e = this.eye; return Math.max(0, this.y - this.g.city.heightAt(e.x, e.z, CURB_H)); }
  get model(): string | null { return this.in?.id ?? null; }

  // ---- a day begins and ends ----------------------------------------------------------------------------

  /** The story's last present. */
  present(id: FlyId): boolean { if (this.book.own.includes(id)) return false; this.book.own.push(id); persist(); return true; }
  begin(): void {
    this.pass = null; this.guest = false; this.checked = false; this.rented = false; this.droneOff = 0; this.won = 0;
    this.clear();
  }
  private clear(): void {
    const s = this.g.world.scene;
    this.hum?.stop(); this.hum = null;
    for (const m of this.parked) { s.remove(m.mesh.group); m.mesh.free?.(); }
    for (const w of this.wrecks) { s.remove(w.mesh.group); w.mesh.free?.(); }
    this.parked = []; this.wrecks = [];
    if (this.in) { s.remove(this.in.mesh.group); this.in.mesh.free?.(); this.in = null; }
    if (this.drone) { s.remove(this.drone.mesh.group); this.drone.mesh.free?.(); this.drone = null; }
    if (this.who) { s.remove(this.who.group); this.who = null; }
    if (this.chute) { s.remove(this.chute.mesh); this.chute = null; }
    this.noCop();
    this.life.clear();
    this.alt.classList.add('hidden');
    this.view(1);
  }
  end(): void { this.clear(); if (this.g.mode === 'fly') this.g.foot.leave(true); }
  dispose(): void { this.clear(); this.alt.remove(); }

  /** The machines of the airport are there while he is anywhere near it. */
  private stands(): void {
    const g = this.g, a = g.city.airport, f = g.foot.active ? g.foot : g.car, near = Math.hypot(f.x - a.x, f.z - a.z - 130) < 520;
    if (near) for (const id of ['heli', 'jet', 'mig'] as const) {
      if (this.in?.id === id || this.parked.some((m) => m.id === id)) continue;
      const [x, z, heading] = STAND[id];
      this.parked.push(this.make(id, a.x + x, g.city.heightAt(a.x + x, a.z + z, CURB_H), a.z + z, heading, this.book.own.includes(id)));
      return;
    }
    // what he has left somewhere is fetched home when he is far away
    for (let i = this.parked.length - 1; i >= 0; i--) {
      const m = this.parked[i];
      if (Math.hypot(m.x - f.x, m.z - f.z) > 620) { g.world.scene.remove(m.mesh.group); m.mesh.free?.(); this.wallsOf(m, false); this.parked.splice(i, 1); }
    }
  }
  private make(id: FlyId, x: number, y: number, z: number, heading: number, own: boolean): Machine {
    const mesh = buildCraft(id, blobMesh, 'fargo');
    mesh.group.position.set(x, y, z); mesh.group.rotation.y = heading;
    this.g.world.scene.add(mesh.group);
    const m: Machine = { id, mesh, x, y, z, heading, own, solid: null };
    this.wallsOf(m, true);
    return m;
  }
  /** Nobody walks or drives through one that stands there. */
  private wallsOf(m: Machine, on: boolean): void {
    const all = this.g.mesh.extra;
    if (m.solid) { const i = all.indexOf(m.solid); if (i >= 0) all.splice(i, 1); m.solid = null; }
    if (!on) return;
    const d = CRAFT_DIMS[m.id], w = d.wid / 2 - 0.2, l = d.len / 2 - 0.4, s = Math.sin(m.heading), c = Math.cos(m.heading), pts: number[] = [];
    for (const [u, v] of [[-w, -l], [w, -l], [w, l], [-w, l]]) pts.push(m.x + u * c + v * s, m.z - u * s + v * c);
    m.solid = polyOf(pts);
    all.push(m.solid);
  }

  // ---- what is up there ---------------------------------------------------------------------------------

  private topOf(s: Solid): number { const b = s as Partial<Building> & Walled; return typeof b.h === 'number' ? b.h : b.of ? 0 : 5; }
  /** The sights of the city, by how wide they are at this height. Calls `f` with the push out of the wall. */
  private sight(x: number, z: number, y: number, r: number): { top: number; nx: number; nz: number; pen: number } | null {
    for (const m of this.g.city.models) {
      const dx = x - m.x, dz = z - m.z, R = Math.hypot(m.def.w, m.def.d) / 2 + r;
      if (dx * dx + dz * dz > R * R) continue;
      const cs = Math.cos(m.rot), sn = Math.sin(m.rot), u = dx * cs - dz * sn, w = dx * sn + dz * cs;
      const p = m.prof;
      if (!p || y > p.top) continue;
      let nu = 0, nw = 0, top = 0;
      for (let j = Math.max(0, Math.floor((w - r - p.z0) / p.c)); j <= Math.min(p.d - 1, Math.floor((w + r - p.z0) / p.c)); j++) for (let i = Math.max(0, Math.floor((u - r - p.x0) / p.c)); i <= Math.min(p.w - 1, Math.floor((u + r - p.x0) / p.c)); i++) {
        const h = p.h[j * p.w + i];
        if (h <= y) continue;
        top = Math.max(top, h);
        const a = u - (p.x0 + (i + 0.5) * p.c), b = w - (p.z0 + (j + 0.5) * p.c), l = Math.hypot(a, b) || 1;
        nu += a / l; nw += b / l;
      }
      if (!top) continue;
      let l = Math.hypot(nu, nw);
      if (l < 0.05) { nu = u; nw = w; l = Math.hypot(u, w) || 1; }
      nu /= l; nw /= l;
      return { top, nx: nu * cs + nw * sn, nz: -nu * sn + nw * cs, pen: 0.5 };
    }
    return null;
  }
  /** What it would come down on here. */
  private floor(x: number, z: number, y: number): number {
    const c = this.g.city;
    let f = c.heightAt(x, z, CURB_H);
    for (const s of c.collidersNear(x, z, this.box)) { const h = this.topOf(s); if (h > f && y > h - 1.4 && insideSolid(s, x, z, 0)) f = h; }
    const q = this.sight(x, z, Math.max(0, y - 1.5), 0), u = q && y > q.top - 1.6 ? q.top : 0;
    return Math.max(f, u);
  }
  /** Is there a wall? The push out of it is in `wall`. */
  private blocked(x: number, z: number, y: number, r: number): boolean {
    for (const s of this.g.city.collidersNear(x, z, this.box)) if (y + 0.4 < this.topOf(s) && pushOut(s, x, z, r, this.wall)) return true;
    const q = this.sight(x, z, y + 0.4, r);
    if (q) { this.wall.nx = q.nx; this.wall.nz = q.nz; this.wall.pen = q.pen; return true; }
    return false;
  }
  /** Far outside the town the wind brings everybody back. */
  private home(p: { x: number; z: number; heading: number }, dt: number, pad: number): void {
    const b = this.g.city.bounds, out = Math.max(b.x0 - pad - p.x, p.x - b.x1 - pad, b.z0 - pad - p.z, p.z - b.z1 - pad - 300);
    if (out <= 0) return;
    const want = Math.atan2((b.x0 + b.x1) / 2 - p.x, (b.z0 + b.z1) / 2 - p.z);
    p.heading += wrap(want - p.heading) * Math.min(1, dt * (0.5 + out / 150));
    if (this.g.cool('edge', 12)) toast(t('sky.edge'), 'info', 3200);
  }
  /** How far one sees: from up there much further. */
  private view(k: number): void {
    if (Math.abs(k - this.reachK) < 0.02) return;
    this.reachK = k;
    this.g.reach(k);
  }

  // ---- getting in and out ----------------------------------------------------------------------------------

  /** May he take this one? */
  private may(m: Machine): boolean { return this.book.own.includes(m.id) || this.pass === m.id; }
  board(m: Machine): void {
    const g = this.g, i = this.parked.indexOf(m);
    if (i < 0 || !g.foot.free) return;
    this.parked.splice(i, 1);
    this.wallsOf(m, false);
    this.in = m;
    if (this.pass === m.id && !m.own) this.pass = null;
    g.brawl.empty();
    g.foot.person!.group.visible = false;
    this.v = this.vx = this.vz = this.vy = this.pitch = this.roll = this.spin = this.burn = this.eager = this.rollT = 0;
    this.up = this.smoke = this.boomed = false; this.close = 0; this.flown = 0; this.high = 0;
    this.yaw = m.heading; this.lookH = 0;
    sfx.door();
    this.begun(m.id === 'heli' ? 'rotor' : 'jet');
    g.hud.setHint(t(m.id === 'heli' ? (keys() ? 'sky.h.keys' : 'sky.h.touch') : keys() ? 'sky.j.keys' : 'sky.j.touch'));
    g.later(9, () => { if (this.in === m) g.hud.setHint(null); });
    this.book.n++;
    persist();
  }
  /** Without a ticket: the whole airport is after him. */
  private steal(m: Machine): void {
    const g = this.g;
    if (g.brawl.lost) return;
    this.board(m);
    if (this.in !== m) return;
    toast(t('sky.hotGot'), 'bad', 5200);
    g.later(1.5, () => g.services.chase.stolen('', false, 5));
  }
  /** One that a player had landed in: now it is his. */
  seize(id: string, x: number, z: number, heading: number): void {
    const g = this.g, m = this.make(id as FlyId, x, g.city.heightAt(x, z, CURB_H), z, heading, false);
    this.parked.push(m);
    this.steal(m);
  }
  /** Standing on the ground with him in it. */
  get landed(): Machine | null { return this.in && !this.guest && !this.up && Math.abs(this.v) < 1.2 ? this.in : null; }
  /** Pulled out: the machine is gone, he stands beside it. */
  lose(): void {
    const m = this.landed;
    if (!m) return;
    this.out();
    const i = this.parked.indexOf(m);
    if (i >= 0) this.parked.splice(i, 1);
    this.wallsOf(m, false);
    this.g.world.scene.remove(m.mesh.group); m.mesh.free?.();
  }
  /** For a mission: up in the air at once, over the place where his car stands. */
  lift(id: FlyId, to: { x: number; z: number }): void {
    const g = this.g, c = g.car;
    this.ground();
    if (!g.foot.active) { c.v = 0; g.foot.enter(); }
    const h0 = Math.atan2(to.x - c.x, to.z - c.z), high = id === 'heli' ? 55 : 130, m: Machine = { id, mesh: buildCraft(id, blobMesh, 'fargo'), x: c.x, y: high, z: c.z, heading: h0, own: false, solid: null };
    g.world.scene.add(m.mesh.group);
    this.in = m; this.guest = true;
    g.foot.person!.group.visible = false;
    this.v = id === 'heli' ? 0 : id === 'jet' ? 85 : 110;
    this.vx = Math.sin(h0) * this.v; this.vz = Math.cos(h0) * this.v; this.vy = this.pitch = this.roll = this.burn = this.eager = this.rollT = 0; this.spin = 1;
    this.up = true; this.smoke = this.boomed = false; this.close = 0; this.flown = this.high = this.won = 0;
    this.yaw = h0; this.lookH = 0;
    this.begun(id === 'heli' ? 'rotor' : 'jet');
    g.hud.setHint(t(id === 'heli' ? (keys() ? 'sky.h.keys' : 'sky.h.touch') : keys() ? 'sky.m.keys' : 'sky.m.touch'));
    g.later(8, () => { if (this.in === m) g.hud.setHint(null); });
  }
  /** The mission's machine has gone, and so has he: back in his car. */
  ground(): void {
    const g = this.g, s = g.world.scene;
    if (!this.guest) return;
    this.guest = false;
    if (this.in) { s.remove(this.in.mesh.group); this.in.mesh.free?.(); this.in = null; }
    if (this.chute) { s.remove(this.chute.mesh); this.chute = null; }
    this.won = 0;
    this.done();
    if (g.foot.active) { g.foot.person!.group.visible = true; g.foot.leave(true); }
    g.setMode('drive');
  }
  private begun(kind: 'rotor' | 'jet' | 'drone'): void {
    const a = audioOut();
    this.hum?.stop(); this.hum = a ? new Hum(a, kind) : null;
    this.g.setMode('fly');
    this.g.input.lift(t('sky.up'), t('sky.down'), kind === 'jet');
    this.alt.classList.remove('hidden');
  }
  private done(): void {
    this.hum?.stop(); this.hum = null;
    this.alt.classList.add('hidden');
    this.g.hud.setHint(null);
    this.view(1);
    this.g.world.zoom(1);
  }
  private out(): void {
    const g = this.g, m = this.in!;
    const s = Math.sin(m.heading), c = Math.cos(m.heading), d = CRAFT_DIMS[m.id].wid / 2 + 1.6;
    let x = m.x + c * d, z = m.z - s * d;
    if (this.blocked(x, z, m.y, 0.4)) { x = m.x - c * d; z = m.z + s * d; }
    this.in = null;
    m.y = this.floor(m.x, m.z, m.y);
    this.parked.push(m);
    this.wallsOf(m, true);
    m.mesh.run(0, 0); m.mesh.chassis.rotation.set(0, 0, 0);
    this.done();
    g.foot.person!.group.visible = true;
    g.setMode('foot');
    g.foot.put(x, z, Math.atan2(m.x - x, m.z - z));
    sfx.door();
    this.paid();
  }
  /** What the flight was worth: skimming past houses, and how high. */
  private paid(): void {
    const g = this.g;
    if (this.flown > 12) { g.prog.check(); }
    if (this.won > 0) { const n = this.won; this.won = 0; g.pay(n, 'bonus', true); sfx.fanfare(); g.banner('✈', t('sky.won', som(n))); }
  }

  /** Into a wall, or down too hard. */
  private smash(nx: number, nz: number): void {
    const g = this.g, m = this.in!, sp = FLEET[m.id], y = m.y, high = y - g.city.heightAt(m.x, m.z, CURB_H);
    sfx.crash(1); sfx.boom(1);
    vibrate([200, 60, 300]);
    this.blaze(m.x, y + 1.4, m.z, 6);
    g.fume.shards(m.x, y + 1.2, m.z, nx, nz, this.vx * 0.3, this.vz * 0.3, 1, 0xd4141f);
    g.jar(1);
    this.wrecks.push({ mesh: m.mesh, x: m.x, y, z: m.z, vx: nx * 5 + this.vx * 0.06, vy: 2, vz: nz * 5 + this.vz * 0.06, w: 1.6, t: 0, hit: high < 2.5 });
    this.in = null;
    const own = this.book.own.includes(m.id), cost = this.guest ? 0 : Math.min(own ? Math.round(sp.price * 0.02) : sp.fix, Math.round(Math.max(0, save().courier.money) * 0.2 / 1000) * 1000);
    g.later(1.6, () => { if (cost > 0) g.pay(-cost, 'repair', true); if (cost > 0) toast(t(own ? 'sky.fixOwn' : 'sky.fixHire', som(cost)), 'bad', 5200); });
    this.won = 0;
    if (high > 16) this.jump(m.x + nx * 5, y + 3, m.z + nz * 5, nx * 7, nz * 7, 7);
    else {
      this.done();
      g.foot.person!.group.visible = true;
      g.setMode('foot');
      g.foot.put(m.x + nx * 5, m.z + nz * 5, Math.atan2(nx, nz));
      g.foot.fall(2.8, nx * 7, nz * 7, 5);
      g.hurt(45);
    }
  }
  private blaze(x: number, y: number, z: number, n: number): void {
    const f = this.g.fume, r = (): number => (Math.random() - 0.5) * n;
    for (let i = 0; i < 12; i++) f.fire(x + r(), y + r() * 0.6, z + r(), n * (0.7 + Math.random() * 0.6));
    for (let i = 0; i < 5; i++) f.flash(x + r() * 0.5, y + r() * 0.3, z + r() * 0.5, 2.5 + Math.random() * 3);
    for (let i = 0; i < 16; i++) f.smoke(x + r(), y + r() * 0.6, z + r(), i % 3 ? 0.16 : 0.9, i % 3 ? 0.15 : 0.42, i % 3 ? 0.15 : 0.1, 4 + Math.random() * 4);
    f.sparks(x, y, z, 0, 0, 0, 0, 24);
  }

  private ember(x: number, y: number, z: number, r: number, gr: number, b: number, size: number): void { if (Math.random() < 0.45) this.g.fume.fire(x, y, z, 2.4); this.g.fume.smoke(x, y, z, r, gr, b, size); }

  /** Out of the machine, high up. */
  private jump(x: number, y: number, z: number, vx: number, vz: number, vy: number): void {
    const g = this.g, mesh = canopy(), p = g.foot.person!;
    mesh.visible = false;
    g.world.scene.add(mesh);
    p.group.visible = true;
    this.chute = { mesh, x, y, z, vx, vz, vy, open: 0, heading: this.eyeYaw(vx, vz) };
    this.jumpT = 0;
    this.hum?.stop(); this.hum = null;
    if (g.mode !== 'fly') g.setMode('fly');
    g.input.lift('', '', false);
    g.hud.setHint(t(keys() ? 'sky.c.keys' : 'sky.c.touch'));
    g.mouth.say('x.m4', g.foot.at, 'b-me');
  }
  private eyeYaw(vx: number, vz: number): number { return Math.hypot(vx, vz) > 1 ? Math.atan2(vx, vz) : this.yaw; }
  /** Of his own will, and the machine flies on without him. */
  private leap(): void {
    const g = this.g, m = this.in!;
    this.in = null;
    this.wrecks.push({ mesh: m.mesh, x: m.x, y: m.y, z: m.z, vx: this.vx, vy: this.vy, vz: this.vz, w: 0.5, t: 0, hit: false });
    const sp = FLEET[m.id], own = this.book.own.includes(m.id), cost = this.guest ? 0 : Math.min(own ? Math.round(sp.price * 0.02) : sp.fix, Math.round(Math.max(0, save().courier.money) * 0.2 / 1000) * 1000);
    g.later(3, () => { if (cost > 0) g.pay(-cost, 'repair', true); if (cost > 0) toast(t(own ? 'sky.fixOwn' : 'sky.fixHire', som(cost)), 'bad', 5200); });
    sfx.whoosh();
    this.jump(m.x, m.y + 2.5, m.z, this.vx * 0.4, this.vz * 0.4, 6);
  }

  // ---- every moment ------------------------------------------------------------------------------------------

  update(dt: number): void {
    const g = this.g;
    if (g.mode === 'menu') return;
    this.standT -= dt;
    if (this.standT <= 0) { this.standT = 0.5; this.stands(); }
    { const e = this.g.mode === 'fly' ? this.eye : this.g.foot.active ? this.g.foot : this.g.car; this.life.update(dt, e.x, e.z); }
    for (const m of this.parked) m.mesh.run(dt, 0);
    this.fallen(dt);
    this.gate();
    this.hunt(dt);
    if (g.mode !== 'fly') return;
    if (this.drone) this.remote(dt);
    else if (this.in) { if (this.in.id === 'heli') this.hover(dt); else this.wing(dt); if (this.in) this.after(dt); }
    else if (this.chute) this.glide(dt);
    const e = this.eye, f = g.foot;
    if (!this.drone) { f.x = e.x; f.z = e.z; f.y = this.y; f.heading = e.heading; }
    const u = Math.max(0, this.y - g.city.heightAt(e.x, e.z, CURB_H));
    this.alt.firstElementChild!.textContent = String(Math.round(u));
    this.view(1 + Math.min(1, u / 60) * (g.quality === 'low' ? 0.2 : g.quality === 'medium' ? 0.45 : 0.8));
  }
  private standT = 0;

  /** The helicopter: the stick tilts it, the two buttons lift it and let it down. */
  private hover(dt: number): void {
    const g = this.g, m = this.in!, i = g.input, sp = FLEET.heli, lift = i.lifts;
    this.spin = Math.min(1, this.spin + dt * 0.42);
    const ready = this.spin > 0.72, gr = this.floor(m.x, m.z, m.y);
    if (!this.up) {
      m.y += (gr - m.y) * Math.min(1, dt * 12); this.vx *= 1 - Math.min(1, dt * 6); this.vz *= 1 - Math.min(1, dt * 6); this.vy = 0;
      if (ready && lift > 0) { this.up = true; this.vy = 1.5; }
    } else {
      const full = i.move.y > 0.86;
      this.eager = full ? Math.min(1, this.eager + dt * 0.3) : Math.max(0, this.eager - dt);
      m.heading -= i.move.x * sp.turn * dt * (1 - 0.3 * this.eager);
      const want = i.move.y > 0 ? i.move.y * (sp.cruise + (sp.top - sp.cruise) * this.eager) : i.move.y * 15, fx = Math.sin(m.heading), fz = Math.cos(m.heading), k = 1 - Math.exp(-dt * (Math.abs(want) < 2 ? 1.25 : 0.95));
      this.vx += (fx * want - this.vx) * k; this.vz += (fz * want - this.vz) * k;
      const c = lift > 0 ? 12 : lift < 0 ? (m.y - gr < 9 ? -4.2 : -12) : 0;
      this.vy += (c - this.vy) * (1 - Math.exp(-dt * 2.4));
      if (m.y > sp.roof && this.vy > 0) this.vy *= 0.8;
      this.move(m, dt);
      if (!this.in) return;
      const f = this.floor(m.x, m.z, m.y + 0.5);
      if (m.y <= f + 0.02 && this.vy <= 0) {
        const hard = Math.hypot(this.vx, this.vz);
        if (this.vy < -8.5 || hard > 19) { this.smash(-this.vx / (hard || 1), -this.vz / (hard || 1)); return; }
        if (this.vy < -2.5) sfx.land(0.7);
        m.y = f; this.vy = 0; this.up = false; this.eager = 0;
        g.fume.dust(m.x, m.y, m.z, 0, 0, 0.5);
      }
    }
    const fx = Math.sin(m.heading), fz = Math.cos(m.heading), ahead = this.vx * fx + this.vz * fz;
    this.pitch += ((this.up ? clamp(i.move.y * 0.13 + ahead * 0.0018, -0.16, 0.24) : 0) - this.pitch) * Math.min(1, dt * 2.6);
    this.roll += ((this.up ? i.move.x * 0.34 : 0) - this.roll) * Math.min(1, dt * 2.6);
    this.v = ahead;
    this.lay(m, this.up ? Math.sin(g.time * 1.7) * 0.05 : 0);
    m.mesh.run(dt, this.spin);
    this.hum?.set(this.spin * (0.82 + (lift > 0 ? 0.18 : 0) + Math.min(0.2, Math.abs(ahead) / 300)), this.spin);
    // the wind of the rotor over the ground
    const low = m.y - gr;
    if (low < 7 && this.spin > 0.6 && Math.random() < dt * 14) { const a = Math.random() * 6.28, r = 3 + Math.random() * 3; g.fume.dust(m.x + Math.sin(a) * r, gr, m.z + Math.cos(a) * r, Math.sin(a) * 14, Math.cos(a) * 14, 0.6 * (1 - low / 9)); }
  }

  /** A jet: it needs the runway, or any long straight street, and it does not like to be slow. */
  private wing(dt: number): void {
    const g = this.g, m = this.in!, i = g.input, sp = FLEET[m.id], gas = i.lifts > 0, brake = i.lifts < 0;
    this.spin = Math.min(1, this.spin + dt * 0.5);
    this.burn += ((gas && m.id === 'mig' && this.v > 20 ? 1 : 0) - this.burn) * Math.min(1, dt * 4);
    if (!this.up) {
      this.v += ((gas ? sp.push * (1 - (this.v / sp.top) ** 2) : brake ? -Math.sign(this.v) * 17 : -Math.sign(this.v) * 1.6) * dt) * this.spin;
      if (!gas && Math.abs(this.v) < 0.35) this.v = 0;
      // backwards, slowly, when it stands before a wall
      if (brake && this.v <= 0.35 && i.move.y < -0.3) this.v = -3;
      m.heading -= i.move.x * dt * clamp(this.v / 9, -1, 1) * (this.v > 32 ? 0.24 : 0.75);
      this.pitch += ((this.v > sp.off * 0.8 && i.move.y > 0.1 ? 0.16 : 0) - this.pitch) * Math.min(1, dt * 3);
      this.roll += (0 - this.roll) * Math.min(1, dt * 4);
      this.vy = 0;
      if (this.v > sp.off && (i.move.y > 0.1 || this.v > sp.off * 1.5)) { this.up = true; this.pitch = 0.14; this.vy = 3; sfx.whoosh(); g.hud.setHint(null); }
    } else {
      const goal = gas ? sp.top : brake ? sp.slow : sp.cruise;
      this.v += clamp(goal - this.v, -13 * dt, sp.push * 0.8 * dt);
      this.v -= Math.sin(this.pitch) * G * 0.55 * dt;
      // a barrel roll goes on by itself until he is upright again
      if (this.rollT > 0) this.rollT = Math.max(0, this.rollT - dt / 1.15);
      const turn = this.v / sp.cruise;
      this.roll += (i.move.x * (m.id === 'mig' ? 1.25 : 0.95) - this.roll) * Math.min(1, dt * (m.id === 'mig' ? 4 : 2.6));
      m.heading -= Math.sin(this.roll) * sp.turn * dt * clamp(1.25 - turn * 0.25, 0.7, 1.15);
      const top = m.y > sp.roof ? -0.12 : 1;
      this.pitch += (Math.min(top, i.move.y > 0 ? i.move.y * (m.id === 'mig' ? 0.85 : 0.5) : i.move.y * 0.55) - this.pitch) * Math.min(1, dt * 2.1);
      this.vy = Math.sin(this.pitch) * this.v - (brake && this.v < sp.slow * 1.15 ? 3.4 : 0) - Math.max(0, sp.off * 0.82 - this.v) * 0.9;
    }
    const cp = Math.cos(this.pitch);
    this.vx = Math.sin(m.heading) * this.v * cp; this.vz = Math.cos(m.heading) * this.v * cp;
    this.move(m, dt);
    if (!this.in) return;
    const f = this.floor(m.x, m.z, m.y + 0.5);
    if (this.up && m.y <= f + 0.05 && this.vy <= 0) {
      const flat = Math.abs(this.roll) < 0.55 && this.rollT <= 0;
      if (this.vy < -11 || !flat) { this.smash(-Math.sin(m.heading), -Math.cos(m.heading)); return; }
      m.y = f; this.up = false; this.vy = 0;
      sfx.land(1); vibrate(60);
      for (let q = 0; q < 6; q++) g.fume.tyre(m.x + (q % 2 ? 1.4 : -1.4), m.y, m.z, this.vx * 0.2, this.vz * 0.2, 1);
      if (this.vy > -4) toast(t('sky.soft'), 'good', 2200);
    } else if (!this.up) m.y += (f - m.y) * Math.min(1, dt * 14);
    this.lay(m, 0);
    const u = m.y - g.city.heightAt(m.x, m.z, CURB_H);
    m.mesh.gear(clamp(1.6 - u / 14, 0, 1));
    const k = this.spin * (gas ? 1 : this.up ? 0.62 : 0.25);
    m.mesh.run(dt, k, this.burn);
    this.hum?.set(k + this.burn * 0.4, 0.75 * this.spin + this.burn * 0.3);
    if (this.v > 165 && !this.boomed) { this.boomed = true; sfx.boom(1); g.jar(0.8); for (let q = 0; q < 26; q++) { const a = (q / 26) * 6.28, s = Math.sin(m.heading), c = Math.cos(m.heading); g.fume.smoke(m.x + c * Math.cos(a) * 4, m.y + 1.5 + Math.sin(a) * 4, m.z - s * Math.cos(a) * 4, 0.96, 0.97, 1, 2.6, s * this.v * 0.9, c * this.v * 0.9); } g.banner('✈', t('sky.boom')); }
    if (this.v < 130) this.boomed = false;
  }

  private lay(m: Machine, bob: number): void {
    const q = m.mesh;
    q.group.position.set(m.x, m.y + bob, m.z);
    q.group.rotation.y = m.heading;
    // nose up is a turn about −x; the right wing (−x) goes down in a turn to the right
    q.chassis.rotation.set(m.id === 'heli' ? this.pitch : -this.pitch, 0, this.roll + this.rollT * Math.PI * 2);
    // its shadow stays on the ground
    const f = this.floor(m.x, m.z, m.y);
    q.blob.position.y = f - m.y + 0.04;
    q.blob.visible = m.y - f < 70;
  }

  /** On by one step, and into whatever is there. */
  private move(m: Machine, dt: number): void {
    const n = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vz) * dt) / 2)), r = FLEET[m.id].r;
    for (let i = 0; i < n; i++) {
      m.x += (this.vx * dt) / n; m.z += (this.vz * dt) / n; m.y += (this.vy * dt) / n;
      if (!this.blocked(m.x, m.z, m.y, r)) continue;
      const w = this.wall, into = -(this.vx * w.nx + this.vz * w.nz);
      m.x += w.nx * w.pen; m.z += w.nz * w.pen;
      if (into > (this.up ? 7 : 11)) { this.smash(w.nx, w.nz); return; }
      if (into > 0) { this.vx += w.nx * into * 1.3; this.vz += w.nz * into * 1.3; if (m.id !== 'heli') this.v *= 0.4; if (into > 1.5) { sfx.bump(); this.g.fume.sparks(m.x - w.nx * r, m.y + 1.5, m.z - w.nz * r, w.nx, w.nz, 0, 0, 5); } }
    }
    this.home(m, dt, 900);
    this.g.city.airport && !this.up && this.grounded(m);
  }
  /** On its wheels it stays where a car may be. */
  private grounded(m: Machine): void { if (this.g.city.keep(m)) this.v *= 0.9; }

  /** What makes it a game: past the houses by a hair's breadth, a trail of colour behind him. */
  private after(dt: number): void {
    const g = this.g, m = this.in!;
    const v = Math.hypot(this.vx, this.vz), u = m.y - g.city.heightAt(m.x, m.z, CURB_H);
    if (this.up) { this.flown += dt; this.high = Math.max(this.high, u); this.book.km += (v * dt) / 1000; this.book.max = Math.max(this.book.max, Math.round(u)); }
    this.closeT -= dt;
    if (this.up && v > 24 && u > 7 && this.closeT <= 0) {
      this.closeT = 0.12;
      if (this.blocked(m.x, m.z, m.y, FLEET[m.id].r + 6.5)) {
        this.closeT = 1.6; this.close++;
        const sum = Math.min(150_000, 5_000 * this.close * (m.id === 'mig' ? 3 : m.id === 'jet' ? 2 : 1));
        if (this.won < 1_500_000) this.won += sum;
        sfx.whoosh(); vibrate(25);
        g.hud.shout(t('sky.close', this.close) + ' +' + num(sum), this.close > 4);
      }
    }
    if (this.close && this.closeT < -9) this.close = 0;
    if (this.smoke) {
      this.smokeT -= dt;
      while (this.smokeT <= 0) {
        this.smokeT += 0.035;
        const s = Math.sin(m.heading), c = Math.cos(m.heading), k = CRAFT_DIMS[m.id].len * 0.5;
        // the colours of the house, side by side
        for (const [o, a] of [[1.5, [0.93, 0.1, 0.14]], [0, [1, 1, 1]], [-1.5, [0.1, 0.55, 0.85]]] as const) g.fume.smoke(m.x - s * k + c * o, m.y + 1.4, m.z - c * k - s * o, a[0], a[1], a[2], 2.2);
      }
    }
  }

  /** Under the parachute. */
  private glide(dt: number): void {
    const g = this.g, c = this.chute!, i = g.input.move, p = g.foot.person!;
    this.jumpT += dt;
    const gr = this.floor(c.x, c.z, c.y);
    if (c.open < 1 && (this.jumpT > 0.9 || c.y - gr < 22)) { if (!c.open) sfx.swing(); c.open = Math.min(1, c.open + dt * 2.4); }
    c.vy += (c.open > 0.3 ? (-4.6 - c.vy) * Math.min(1, dt * 3.2) : -G * dt);
    c.heading -= i.x * dt * 1.5;
    const go = c.open > 0.6 ? 6.5 + i.y * 4 : 0, k = 1 - Math.exp(-dt * 1.4);
    c.vx += (Math.sin(c.heading) * go - c.vx) * k; c.vz += (Math.cos(c.heading) * go - c.vz) * k;
    c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt;
    if (this.blocked(c.x, c.z, c.y, 0.7)) { c.x += this.wall.nx * this.wall.pen; c.z += this.wall.nz * this.wall.pen; }
    this.home(c, dt, 0);
    const f = this.floor(c.x, c.z, c.y + 0.3), street = g.city.heightAt(c.x, c.z, CURB_H);
    // off the roof he slides to its edge
    if (c.y <= f && f > street + 1.5) { c.y = f; c.vy = 0; const o = g.city.collidersNear(c.x, c.z, this.box).find((s) => this.topOf(s) > street + 1.5 && pushOut(s, c.x, c.z, 0.9, this.wall)); const s = o ? this.wall : this.sight(c.x, c.z, f - 0.5, 0.9); if (s) { c.x += s.nx * 5 * dt; c.z += s.nz * 5 * dt; } }
    p.group.position.set(c.x, c.y, c.z); p.group.rotation.set(0, c.heading, 0);
    p.pose = 'cheer'; p.air = c.open < 0.5 ? 1 : 0.35;
    animatePerson(p, dt, 0);
    c.mesh.visible = c.open > 0;
    const o = 0.25 + 0.75 * c.open;
    c.mesh.position.set(c.x, c.y + 5.4 * c.open + 1.2, c.z); c.mesh.scale.set(o, 0.4 + 0.6 * c.open, o); c.mesh.rotation.set(Math.sin(g.time * 1.4) * 0.07 + i.y * 0.08, c.heading, i.x * 0.16);
    if (c.y <= street + 0.02) {
      g.world.scene.remove(c.mesh); this.chute = null;
      p.air = 0; p.pose = 'idle';
      this.done();
      g.setMode('foot');
      g.foot.put(c.x, c.z, c.heading);
      sfx.land(0.6);
      if (g.city.keep(g.foot)) g.foot.put(g.foot.x, g.foot.z, c.heading);
      toast(t('sky.landed'), 'good', 3000);
      this.far();
    }
  }
  /** His car is far away now. */
  private far(): void { const g = this.g; if (Math.hypot(g.car.x - g.foot.x, g.car.z - g.foot.z) > 160) g.later(2.4, () => toast(t('sky.callCar'), 'info', 5200)); }

  private fallen(dt: number): void {
    const g = this.g;
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const w = this.wrecks[i], q = w.mesh;
      w.t += dt;
      if (!w.hit) {
        w.vy -= G * dt; w.x += w.vx * dt; w.y += w.vy * dt; w.z += w.vz * dt;
        q.group.position.set(w.x, w.y, w.z); q.group.rotation.y += w.w * dt; q.chassis.rotation.x += w.w * 0.5 * dt; q.chassis.rotation.z += w.w * 0.8 * dt;
        q.blob.visible = false;
        if (Math.random() < dt * 26) g.fume.smoke(w.x, w.y + 1.5, w.z, 0.14, 0.13, 0.13, 3.4);
        if (w.y <= g.city.heightAt(w.x, w.z, CURB_H) + 0.1) { w.hit = true; w.t = 0; this.blaze(w.x, 1, w.z, 7); sfx.boom(0.8); }
      } else if (w.t > 0.15 && w.t < 6 && Math.random() < dt * 12) this.ember(w.x + (Math.random() - 0.5) * 3, q.group.position.y + 0.8, w.z + (Math.random() - 0.5) * 3, 0.13, 0.12, 0.12, 3);
      if (w.hit) q.group.visible = w.t < 0.12 || (w.t > 0 && w.t < 7);
      if (w.hit && w.t > 7) { g.world.scene.remove(q.group); q.free?.(); this.wrecks.splice(i, 1); }
    }
  }

  // ---- the police have one too ------------------------------------------------------------------------------------

  private cop: { mesh: CraftMesh; lamp: THREE.Mesh; spot: THREE.Mesh; hum: Hum | null; x: number; y: number; z: number; vx: number; vz: number; heading: number; t: number; off: boolean; said: number } | null = null;
  private copT = 4;
  /** its lamp is on him */
  get hawkEye(): boolean { const c = this.cop, m = this.g.services.me; return !!c && !c.off && Math.hypot(c.x - m.x, c.z - m.z) < 85; }
  /** Five stars: it comes over the roofs with its lamp, and nobody hides from it round a corner. After a while its tank is empty. */
  private hunt(dt: number): void {
    const g = this.g, c = this.cop, me = g.services.me, want = g.services.stars >= 5 && g.services.hunted;
    if (!c) {
      if (!want) { this.copT = 4; return; }
      this.copT -= dt;
      if (this.copT > 0) return;
      const a = me.heading + Math.PI + (Math.random() - 0.5), mesh = buildCraft('copheli', blobMesh), au = audioOut();
      const beam = new THREE.Mesh(new THREE.ConeGeometry(5.5, 1, 24, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0xfff2c4, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      const spot = new THREE.Mesh(new THREE.CircleGeometry(5.5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff2c4, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
      g.world.scene.add(mesh.group, beam, spot);
      this.cop = { mesh, lamp: beam, spot, hum: au ? new Hum(au, 'rotor') : null, x: me.x + Math.sin(a) * 230, y: 70, z: me.z + Math.cos(a) * 230, vx: 0, vz: 0, heading: a + Math.PI, t: 50, off: false, said: 2 };
      toast(t('sky.cop'), 'bad', 4200);
      return;
    }
    c.t -= dt;
    if (!c.off && (!want || c.t <= 0)) { c.off = true; if (want) toast(t('sky.copGone'), 'good', 3400); }
    // a little behind him, and above every roof on its way
    const high = this.aloft ? this.y + 7 : 0, dx = me.x - c.x, dz = me.z - c.z, far = Math.hypot(dx, dz) || 1, go = c.off ? -58 : clamp((far - 16) * 1.3, -14, 56);
    const k = 1 - Math.exp(-dt * 1.3);
    c.vx += ((dx / far) * go - c.vx) * k; c.vz += ((dz / far) * go - c.vz) * k;
    c.x += c.vx * dt; c.z += c.vz * dt;
    const roof = Math.max(this.floor(c.x, c.z, 400), this.floor(c.x + c.vx, c.z + c.vz, 400));
    c.y += clamp(Math.max(roof + 13, high, c.off ? 90 : 27) - c.y, -9 * dt, 22 * dt);
    c.heading += wrap(Math.atan2(c.off ? c.vx : dx, c.off ? c.vz : dz) - c.heading) * Math.min(1, dt * 2.2);
    const q = c.mesh, al = c.vx * Math.sin(c.heading) + c.vz * Math.cos(c.heading);
    q.group.position.set(c.x, c.y, c.z); q.group.rotation.y = c.heading; q.chassis.rotation.x = clamp(al * 0.006, -0.2, 0.32); q.blob.visible = false;
    q.run(dt, 1);
    const on = !c.off && far < 120, y = this.aloft ? this.y : g.city.heightAt(me.x, me.z, CURB_H), len = Math.hypot(far, c.y - y);
    c.lamp.visible = c.spot.visible = on;
    if (on) {
      c.lamp.position.set(c.x, c.y + 0.4, c.z); c.lamp.scale.set(1, len, 1);
      c.lamp.quaternion.setFromUnitVectors(_eye.set(0, -1, 0), _look.set(me.x - c.x, y - c.y, me.z - c.z).normalize());
      c.spot.position.set(me.x, y + 0.07, me.z); c.spot.visible = !this.aloft;
      const n = 0.35 + 0.65 * g.world.night; (c.lamp.material as THREE.MeshBasicMaterial).opacity = 0.2 * n; (c.spot.material as THREE.MeshBasicMaterial).opacity = 0.45 * n;
      c.said -= dt;
      if (c.said <= 0 && far < 60) { c.said = 9 + Math.random() * 5; g.mouth.text(['sky.cop1', 'sky.cop2', 'sky.cop3'][Math.floor(Math.random() * 3)], c, 'b-angry'); }
    }
    c.hum?.set(0.95, Math.min(1, 26 / (20 + len)));
    if (c.off && far > 420) this.noCop();
  }
  private noCop(): void {
    const c = this.cop, s = this.g.world.scene;
    if (!c) return;
    c.hum?.stop();
    s.remove(c.mesh.group, c.lamp, c.spot);
    c.mesh.free?.();
    for (const m of [c.lamp, c.spot]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.cop = null; this.copT = 28;
  }

  // ---- the eye ---------------------------------------------------------------------------------------------------

  camera(dt: number): void {
    const g = this.g, e = this.eye, cam = g.world.camera, d = this.drone, m = this.in, tall = cam.aspect < 1;
    const v = d ? Math.hypot(d.vx, d.vz) : m ? Math.abs(this.v) : 0, jet = !!m && m.id !== 'heli';
    this.yaw += wrap(e.heading - this.yaw) * Math.min(1, dt * (jet ? 3.4 : 2.6));
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let back = d ? 5 : !m ? 12.5 : m.id === 'heli' ? 14.5 : 21 + Math.min(5, v * 0.03), up = d ? 2.4 : !m ? 3.4 : jet ? 5.2 : 5.4;
    if (tall) { back *= 1.18; up *= 1.1; }
    if (g.camView === 1) { back *= 0.72; up *= 0.72; } else if (g.camView === 2 && m) { back = -CRAFT_DIMS[m.id].len * 0.36; up = 2; }
    if (back > 0) for (let i = 0; i < 4; i++) { const cx = e.x - fx * back, cz = e.z - fz * back; if (!this.blocked(cx, cz, this.y + up - 0.6, 0.6)) break; back *= 0.72; }
    this.lookH += ((jet ? Math.sin(this.pitch) : 0) - this.lookH) * Math.min(1, dt * 3);
    const q = g.jolt(dt), sh = this.burn * 0.05 + (jet && !this.up ? Math.min(0.03, v / 1500) : 0), r = (): number => (Math.random() - 0.5) * sh;
    cam.position.set(e.x - fx * back + q.x + r(), Math.max(this.y + up - this.lookH * back * 0.55 + q.y + r(), g.city.heightAt(e.x - fx * back, e.z - fz * back, CURB_H) + 0.9), e.z - fz * back + r());
    const far = back < 0 ? 40 : 9, chute = !d && !m ? 2.4 : 0;
    _look.set(e.x + fx * far, this.y + (d ? 0.2 : 1.6) + chute + this.lookH * (back < 0 ? 30 : 8) + (back < 0 ? 0.2 : 0), e.z + fz * far);
    cam.up.set(0, 1, 0);
    if (jet) { const a = -this.roll * 0.22; cam.up.set(Math.cos(this.yaw) * Math.sin(a), Math.cos(a), -Math.sin(this.yaw) * Math.sin(a)); }
    cam.lookAt(_look);
    cam.up.set(0, 1, 0);
    if (m) m.mesh.group.visible = back > 0;
    g.camYaw = this.yaw;
    g.world.zoom(1 - Math.min(0.24, (v / 190) * 0.2 + this.burn * 0.06));
    // straight down on the last metres of a drone
    if (d?.state === 'drop') { cam.position.lerp(_eye.set(d.to.x - fx * 4.4, Math.max(3.2, d.y + 2.2), d.to.z - fz * 4.4), Math.min(1, d.t * 1.4)); cam.lookAt(d.x, d.y, d.z); }
  }

  // ---- the drone ---------------------------------------------------------------------------------------------------

  /** Can the parcel he has now go by air? */
  private get can(): { x: number; z: number } | null {
    const j = this.g.jobs.job, p = j?.offer.parcels[j.idx];
    if (!j || !p || p.depo || !p.to || (j.phase !== 'toDrop' && j.phase !== 'carry') || this.g.jobs.busy() || this.g.jobs.detour) return null;
    const b = p.to, f = this.g.foot.active ? this.g.foot : this.g.car;
    return Math.hypot(b.front.cx - f.x, b.front.cz - f.z) < DRONE.reach ? { x: b.front.cx + b.front.ix * 2.2, z: b.front.cz + b.front.iz * 2.2 } : null;
  }
  private get hasDrone(): boolean { return this.rented || this.book.own.includes('drone'); }
  launch(to: { x: number; z: number }): void {
    const g = this.g, foot = g.foot.active, f = foot ? g.foot : g.car;
    const mesh = buildCraft('drone', blobMesh, 'fargo');
    if (mesh.load) mesh.load.visible = true;
    g.world.scene.add(mesh.group);
    const heading = Math.atan2(to.x - f.x, to.z - f.z);
    this.drone = { mesh, x: f.x, y: foot ? 1.6 : 2.2, z: f.z, heading, vx: 0, vz: 0, vy: 5, from: foot ? 'foot' : 'drive', to, state: 'go', t: 0 };
    this.yaw = heading; this.v = this.pitch = this.roll = this.burn = 0;
    if (foot) g.foot.carry(false); else g.car.v = 0;
    sfx.whoosh();
    this.begun('drone');
    g.hud.setHint(t(keys() ? 'sky.d.keys' : 'sky.d.touch'));
    g.later(7, () => { if (this.drone) g.hud.setHint(null); });
  }
  private remote(dt: number): void {
    const g = this.g, d = this.drone!, i = g.input, q = d.mesh;
    d.t += dt;
    const near = Math.hypot(d.x - d.to.x, d.z - d.to.z);
    if (d.state === 'go') {
      d.heading -= i.move.x * dt * 2;
      const fx = Math.sin(d.heading), fz = Math.cos(d.heading), w = i.move.y * (i.move.y > 0 ? DRONE.top : 9), k = 1 - Math.exp(-dt * 2.4);
      d.vx += (fx * w - d.vx) * k; d.vz += (fz * w - d.vz) * k; d.vy += ((i.lifts > 0 ? 9 : i.lifts < 0 ? -7 : 0) - d.vy) * (1 - Math.exp(-dt * 4));
      if (d.y > DRONE.roof && d.vy > 0) d.vy = 0;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      const f = this.floor(d.x, d.z, d.y) + 0.5;
      if (d.y < f) { d.y = f; d.vy = Math.max(0, d.vy); }
      if (this.blocked(d.x, d.z, d.y, 0.9)) {
        const o = this.wall, into = -(d.vx * o.nx + d.vz * o.nz);
        d.x += o.nx * o.pen; d.z += o.nz * o.pen;
        if (into > 13) { this.broken(); return; }
        if (into > 0) { d.vx += o.nx * into * 1.5; d.vz += o.nz * into * 1.5; if (into > 2) { sfx.bump(); g.fume.sparks(d.x, d.y, d.z, o.nx, o.nz, 0, 0, 6); } }
      }
      if (near < 5.5 && d.y < 14) { d.state = 'drop'; d.t = 0; g.input.setMode('none'); g.hud.setHint(null); }
      if (near > DRONE.reach * 1.6 && g.cool('dfar', 6)) toast(t('sky.d.far'), 'bad', 2600);
    } else {
      const k = Math.min(1, dt * 3);
      d.x += (d.to.x - d.x) * k; d.z += (d.to.z - d.z) * k; d.vx = d.vz = 0;
      const f = g.city.heightAt(d.to.x, d.to.z, CURB_H) + 0.75;
      d.y += clamp(f - d.y, -5 * dt, 5 * dt);
      if (Math.abs(d.y - f) < 0.06 && d.t > 1) { this.handed(); return; }
    }
    this.v = Math.hypot(d.vx, d.vz);
    q.group.position.set(d.x, d.y, d.z); q.group.rotation.y = d.heading;
    const al = d.vx * Math.sin(d.heading) + d.vz * Math.cos(d.heading);
    q.chassis.rotation.x += (al * 0.018 - q.chassis.rotation.x) * Math.min(1, dt * 5); q.chassis.rotation.z += (i.move.x * 0.25 - q.chassis.rotation.z) * Math.min(1, dt * 5);
    q.run(dt, 1);
    const f = this.floor(d.x, d.z, d.y); q.blob.position.y = f - d.y + 0.05; q.blob.visible = d.y - f < 40;
    this.hum?.set(0.5 + al / 40 + (i.lifts > 0 ? 0.4 : 0), 1);
  }
  private back(): void {
    const g = this.g, d = this.drone!;
    g.world.scene.remove(d.mesh.group); d.mesh.free?.();
    this.drone = null;
    this.done();
    g.setMode(d.from);
    g.camYaw = g.car.heading;
  }
  private handed(): void {
    const g = this.g, d = this.drone!, j = g.jobs.job, p = j?.offer.parcels[j.idx], from = d.from;
    sfx.ok();
    g.curtain(0.9);
    g.later(0.4, () => {
      if (!this.drone) return;
      this.back();
      if (!j || !p || g.jobs.job !== j) return;
      this.book.drops++;
      j.phase = 'walkDrop';
      g.setTarget(null);
      g.jobs.star(p, 5);
      g.jobs.finishParcel(j, p, 'ok', false, g.time > j.deadline, 8_000 + Math.round(Math.random() * 12) * 1000);
      g.prog.check();
      toast(t('sky.d.done'), 'good', 3000);
      if (from === 'drive') g.jobs.onEnterCar();
    });
    d.t = -99;
  }
  private broken(): void {
    const g = this.g, d = this.drone!;
    sfx.crash(0.5); g.fume.shards(d.x, d.y, d.z, 0, 0, 0, 0, 0.5, 0xd4141f); g.fume.flash(d.x, d.y, d.z, 1.4);
    const from = d.from;
    this.back();
    this.droneOff = g.time + 150;
    g.jobs.shaken();
    if (from === 'foot') g.foot.carry(true);
    g.pay(-DRONE.fix, 'repair', true);
    toast(t('sky.d.broken', som(DRONE.fix)), 'bad', 5200);
  }

  // ---- at the airport ------------------------------------------------------------------------------------------------

  /** The hall seen from the middle of the road before it. */
  private get spot(): { x: number; z: number } { const a = this.g.city.airport, f = this.g.foot; return { x: f.x - a.x, z: f.z - a.z }; }
  private was = 0;
  /** Under the arch: nobody without a ticket, and nobody with keys in his pocket. */
  private gate(): void {
    const g = this.g, f = g.foot;
    if (g.mode !== 'foot' || !f.active) { this.was = 0; return; }
    const s = this.spot, line = SPOT.scan[1];
    if (Math.abs(s.x) > 34 || s.z < 55 || s.z > 105) { this.was = s.z; if (s.z < 50) this.checked = false; return; }
    if (this.was < line && this.was > line - 4 && s.z >= line && !this.checked) {
      if (!this.pass && !this.book.own.length) { f.put(f.x, g.city.airport.z + line - 1.1, Math.PI); this.was = line - 1; sfx.bad(); toast(t('sky.noPass'), 'bad', 3600); return; }
      void this.scan();
    }
    this.was = this.spot.z;
  }
  private async scan(): Promise<void> {
    const g = this.g, f = g.foot;
    this.checked = true;
    f.hold(true);
    f.put(g.city.airport.x, g.city.airport.z + SPOT.scan[1] - 0.2, 0);
    f.pose('cheer');
    sfx.scan();
    await g.wait(0.8);
    const k = Math.random();
    if (k < 0.6) {
      sfx.buzz();
      const what = ['keys', 'belt', 'non'][Math.floor(Math.random() * 3)];
      const r = await g.choose(t('sky.sec.title'), t('sky.sec.' + what), [{ label: t('sky.sec.' + what + '1'), cls: 'btn btn-primary' }, { label: t('sky.sec.' + what + '2'), cls: 'btn' }]);
      if (r === 1 && what === 'non') { g.kind(); toast(t('sky.sec.nonThanks'), 'good', 3600); } else toast(t(r === 1 ? 'sky.sec.hm' : 'sky.sec.ok'), r === 1 ? 'info' : 'good', 3000);
      await g.wait(0.5);
      sfx.scan(); await g.wait(0.6);
    }
    sfx.ok();
    f.pose('idle'); f.hold(false);
    g.hud.setHint(t('sky.toGate'));
    g.later(8, () => { if (g.mode === 'foot') g.hud.setHint(null); });
  }

  /** The desk: a flight, or the machine itself. */
  private desk(): void {
    const g = this.g, c = save().courier, body = h('div', { class: 'sky-desk' });
    let close: () => void = () => undefined;
    const draw = (): void => {
      body.replaceChildren(h('p', { class: 'muted' }, t('sky.desk.text')));
      for (const id of ['heli', 'jet', 'mig'] as const) {
        const s = FLEET[id], own = this.book.own.includes(id), shut = c.delivered < s.at;
        const row = h('div', { class: 'sky-row' + (shut ? ' shut' : '') }, h('b', null, t('sky.n.' + id)), h('small', null, t('sky.s.' + id)));
        if (own) row.append(h('span', { class: 'sky-own' }, t('sky.own')));
        else if (shut) row.append(h('span', { class: 'sky-lock' }, t('sky.lock', s.at, Math.max(0, s.at - c.delivered))));
        else row.append(h('div', { class: 'sky-buy' },
          btn(t(this.pass === id ? 'sky.has' : 'sky.hire', som(s.hire)), () => { if (this.pass === id) { close(); return; } if (c.money < s.hire) { sfx.bad(); toast(t('sky.poor'), 'bad'); return; } g.pay(-s.hire, 'other', true); this.pass = id; sfx.cash(); toast(t('sky.ticket', t('sky.n.' + id)), 'good', 4600); close(); }, 'btn btn-primary'),
          btn(t('sky.buy', big(s.price)), () => this.purchase(id, s.price, draw), 'btn')));
        body.append(row);
      }
      const own = this.book.own.includes('drone'), shut = c.delivered < DRONE.at, row = h('div', { class: 'sky-row' + (shut ? ' shut' : '') }, h('b', null, t('sky.n.drone')), h('small', null, t('sky.s.drone')));
      if (own) row.append(h('span', { class: 'sky-own' }, t('sky.own')));
      else if (shut) row.append(h('span', { class: 'sky-lock' }, t('sky.lock', DRONE.at, Math.max(0, DRONE.at - c.delivered))));
      else row.append(h('div', { class: 'sky-buy' }, btn(t(this.rented ? 'sky.has' : 'sky.day', som(DRONE.day)), () => this.rent(draw), 'btn btn-primary'), btn(t('sky.buy', big(DRONE.price)), () => this.purchase('drone', DRONE.price, draw), 'btn')));
      body.append(row);
    };
    draw();
    close = g.modal([body], { title: t('sky.desk.title'), dismissable: true }).close;
  }
  rent(then: () => void = () => undefined): void {
    const g = this.g, c = save().courier;
    if (this.rented) return;
    if (c.money < DRONE.day) { sfx.bad(); toast(t('sky.poor'), 'bad'); return; }
    g.pay(-DRONE.day, 'other', true); this.rented = true; sfx.cash(); toast(t('sky.d.got'), 'good', 4600); then();
  }
  private purchase(id: string, price: number, then: () => void): void {
    const g = this.g, c = save().courier;
    if (c.money < price) { sfx.bad(); toast(t('sky.poorBy', big(price - c.money)), 'bad', 3600); return; }
    g.pay(-price, 'other', true); this.book.own.push(id);
    for (const m of this.parked) if (m.id === id) m.own = true;
    sfx.fanfare(); g.banner('✈', t('sky.bought', t('sky.n.' + id)));
    persist(); then();
  }

  /** His own helicopter comes to him, for the pilot's fee. */
  private summon(): void {
    const g = this.g, f = g.foot.active ? g.foot : g.car, near = g.city.nearestSeg(f.x, f.z);
    if (save().courier.money < 100_000) { sfx.bad(); toast(t('sky.poor'), 'bad'); return; }
    let best: { x: number; z: number } | null = null;
    for (let r = 9; r < 46 && !best; r += 4) for (let a = 0; a < 6.28 && !best; a += 0.5) { const x = f.x + Math.sin(a) * r, z = f.z + Math.cos(a) * r; if (g.city.inside(x, z, 4) && !this.blocked(x, z, 0.2, 3.6) && Math.hypot(x - g.car.x, z - g.car.z) > 6) best = { x, z }; }
    if (!best) { toast(t('sky.noRoom'), 'bad', 3200); return; }
    g.pay(-100_000, 'other', true);
    const i = this.parked.findIndex((m) => m.id === 'heli');
    if (i >= 0) { const m = this.parked[i]; g.world.scene.remove(m.mesh.group); m.mesh.free?.(); this.wallsOf(m, false); this.parked.splice(i, 1); }
    const to = best;
    g.curtain(1.4, t('sky.coming'));
    g.later(0.6, () => { this.parked.push(this.make('heli', to.x, g.city.heightAt(to.x, to.z, CURB_H), to.z, Math.atan2(f.x - to.x, f.z - to.z) + 0.6 + (near.d > 0 ? 0 : 0), true)); sfx.land(1); });
  }
  /** His car is brought to where he is. */
  private fetch(): void {
    const g = this.g, f = g.foot, n = g.city.nearestSeg(f.x, f.z), fee = g.taken.free ? 0 : 50_000;
    if (save().courier.money < fee) { sfx.bad(); toast(t('sky.poor'), 'bad'); return; }
    const pose = { x: 0, z: 0, tx: 0, tz: 0 };
    g.city.pose(n.seg, clamp(n.s, 8, Math.max(8, n.seg.len - 8)), pose);
    const k = n.seg.open || true ? Math.max(0, n.seg.road.half - 1.4) : 0, side = g.city.lanes(n.seg, 1) ? 1 : -1;
    g.curtain(1.4, t('sky.carComes'));
    if (fee) g.pay(-fee, 'other', true);
    g.taken.free = false;
    g.later(0.6, () => { g.taken.giveUp(); g.traffic.hideNear(pose.x, pose.z, 14); g.car.place(pose.x - pose.tz * k * side, pose.z + pose.tx * k * side, Math.atan2(pose.tx * side, pose.tz * side)); g.car.v = 0; g.refreshCar(); g.traffic.hideNear(0, 0, 0); sfx.horn(); });
  }

  actions(out: Action[]): void {
    const g = this.g, m = this.in;
    if (g.mode === 'fly') {
      if (this.drone || !m) return;
      const street = g.city.heightAt(m.x, m.z, CURB_H) + 1.4;
      if (!this.up && Math.abs(this.v) < 1.2) {
        if (m.y < street) out.push({ id: 'skyOut', label: t('sky.out'), run: () => this.out() });
        return;
      }
      if (!this.up) return;
      if (m.id !== 'heli') out.push({ id: 'skyRoll', label: t('sky.roll'), cls: 'btn-dark', run: () => { if (this.rollT <= 0) { this.rollT = 1; sfx.whoosh(); } } });
      out.push({ id: 'skySmoke', label: t(this.smoke ? 'sky.smokeOff' : 'sky.smoke'), cls: 'btn-dark', run: () => { this.smoke = !this.smoke; this.smokeT = 0; } });
      if (m.y - street > 26) out.push({ id: 'skyJump', label: t('sky.jump'), cls: 'btn-dark', run: () => this.leap() });
      return;
    }
    if (g.works.on) return;
    if (g.mode === 'foot' && g.foot.free) {
      const f = g.foot, s = this.spot;
      if (Math.abs(s.x + 16) < 13 && s.z > 71 && s.z < 77.4) out.push({ id: 'skyDesk', label: t('sky.desk'), run: () => this.desk() });
      for (const q of this.parked) {
        if (Math.hypot(q.x - f.x, q.z - f.z) > CRAFT_DIMS[q.id].len / 2 + 2.4) continue;
        if (this.may(q)) out.push({ id: 'skyIn' + q.id, label: t('sky.in', t('sky.n.' + q.id)), run: () => this.board(q) });
        else {
          out.push({ id: 'skyHot', label: t('sky.hot', t('sky.n.' + q.id)), cls: 'btn-dark', run: () => this.steal(q) });
          if (g.cool('skyno', 9)) toast(t('sky.needPass'), 'info', 3600);
        }
        break;
      }
      const own = g.taken.own ?? g.car, fee = g.taken.free ? 0 : 50_000;
      if (!out.length && !g.taken.lost && Math.hypot(own.x - f.x, own.z - f.z) > 160 && !g.services.busy() && s.z < 60) out.push({ id: 'skyCar', label: fee ? t('sky.fetch', som(fee)) : t('sky.fetchFree'), cls: 'btn-dark', run: () => this.fetch() });
    }
    const to = this.hasDrone && g.time > this.droneOff && (g.mode === 'foot' || g.car.kmh < 3) && !g.atTarget() ? this.can : null;
    if (to && Math.hypot(to.x - this.g.foot.x, to.z - this.g.foot.z) > 25 && (g.mode === 'drive' || g.foot.free)) out.push({ id: 'drone', label: t('sky.d.send'), cls: 'btn-dark', run: () => this.launch(to) });
  }

  /** A line of the telephone: what he may call for. */
  tab(body: HTMLElement, close: () => void): void {
    const c = save().courier, g = this.g, own = this.book.own;
    const go = (f: () => void) => () => { close(); f(); };
    if (g.mode !== 'drive' && g.mode !== 'foot') return;
    const box = h('div', { class: 'card sky-phone' }, h('b', null, t('sky.phone')));
    if (own.includes('heli')) box.append(btn(t('sky.call', som(100_000)), go(() => this.summon()), 'btn'));
    if (!this.hasDrone) box.append(c.delivered >= DRONE.at ? btn(t('sky.d.rent', som(DRONE.day)), go(() => this.rent()), 'btn') : h('small', null, t('sky.d.lock', DRONE.at)));
    else box.append(h('small', null, t('sky.d.ready')));
    box.append(h('small', null, t('sky.where')), btn(t('sky.route'), go(() => { const p = g.city.poisOf('airport')[0]; if (p) g.jobs.setDetour({ x: p.x, z: p.z, front: p.front, label: t('c.map.airport'), r: p.r, pin: true }); }), 'btn'));
    body.append(box);
  }

  /** The machines on the small map. */
  blips(out: { x: number; z: number; col: string }[]): void { for (const m of this.parked) if (this.may(m)) out.push({ x: m.x, z: m.z, col: '#4ec3ff' }); }
}

const keys = (): boolean => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
/** 2 000 000 000 is hard to read on a button */
const big = (n: number): string => (n >= 1e9 ? t('sky.mrd', num(Math.round(n / 1e8) / 10)) : n >= 1e6 ? t('sky.mln', num(Math.round(n / 1e5) / 10)) : som(n));
