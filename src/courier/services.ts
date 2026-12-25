// 102 (YPX, the traffic police), 103 (Tez yordam, the ambulance) and 101 (the fire service).
// A patrol car follows the trail the player's car leaves, so it never drives through a house.
import * as THREE from 'three';
import { h } from '../shared/dom';
import { som, t } from '../shared/i18n';
import { setSirenVolume, sfx, startSiren, stopSiren } from '../shared/audio';
import { toast } from '../shared/ui';
import { hush, police, type PoliceLine } from './voice';
import { SERVICE, buildCar, type CarMesh } from '../engine/cars';
import { FIREMAN_LOOK, MEDIC_LOOK, POLICE_LOOK, animatePerson, buildPerson, type Person } from '../engine/people';
import { blobTexture } from '../engine/textures';
import { CURB_H } from './citymesh';
import { FINES, PRICES, RELIABILITY } from './config';
import type { Cause, Game } from './game';
import type { Action } from './hud';
import { LANE_W, type Pose } from './city';
import { planRoute } from './nav';
import type { Obstacle } from './traffic';

type Kind = 'police' | 'ambulance' | 'fire';

interface Walker {
  p: Person;
  x: number;
  z: number;
  tx: number;
  tz: number;
  done: boolean;
}

interface Pt { x: number; z: number }

interface Unit {
  kind: Kind;
  mesh: CarMesh;
  x: number;
  z: number;
  heading: number;
  v: number;
  roll: number;
  /** a fixed path, or null to follow the player's trail */
  path: { x: number; z: number }[] | null;
  pi: number;
  stopAt: number;
  arrived: boolean;
  crew: Walker[];
  leaving: number;
  /** seconds left for the crew to get back in */
  boarding: number;
  replan: number;
}

interface Stop {
  items: { key: string; fine: number }[];
  strike: boolean;
  phase: 'chase' | 'approach' | 'talk' | 'done';
  t: number;
  still: number;
  fled: number;
  sx: number;
  sz: number;
  unit: Unit;
  /** the last order shouted over the loudspeaker */
  said: 'stop1' | 'stop2' | 'stop3' | null;
}

const LOOKS = { police: POLICE_LOOK, ambulance: MEDIC_LOOK, fire: FIREMAN_LOOK };

export class Services {
  units: Unit[] = [];
  stop: Stop | null = null;
  private treating = false;
  private smoke: THREE.Sprite[] = [];
  private smokeMat: THREE.SpriteMaterial | null = null;
  private fireMat: THREE.SpriteMaterial | null = null;
  private burning = false;
  private siren: Kind | null = null;
  private sirenD = 150;
  private sirenV = 0;
  private assaults = 0;

  constructor(private g: Game) {}

  // ---- cars with lights on the roof ----------------------------------------------------------

  private spawn(kind: Kind, x: number, z: number, heading: number, path: { x: number; z: number }[] | null, stopAt = 9): Unit {
    const s = SERVICE[kind];
    const mesh = buildCar(s.dims, s.look);
    this.g.world.scene.add(mesh.group);
    const u: Unit = { kind, mesh, x, z, heading, v: 0, roll: 0, path, pi: 0, stopAt, arrived: false, crew: [], leaving: 0, boarding: 0, replan: 0 };
    mesh.group.position.set(x, 0, z);
    mesh.group.rotation.y = heading;
    this.units.push(u);
    if (!this.siren) { this.siren = kind; startSiren(kind); }
    return u;
  }

  /** A unit that comes by road from a few streets away. */
  private dispatch(kind: Kind, side: number, stopAt = 9): Unit {
    const g = this.g;
    const c = g.car;
    // start at a crossing roughly 150 m off, in a different direction for each unit
    const ang = c.heading + side;
    const wx = c.x + Math.sin(ang) * 150, wz = c.z + Math.cos(ang) * 150;
    let best = { x: wx, z: wz };
    let pts: Pt[] = [];
    let bd = Infinity;
    for (const n of g.city.nodes) {
      const dc = Math.hypot(n.x - c.x, n.z - c.z);
      if (!n.core || dc < 60 || dc > 300 || this.units.some((u) => Math.hypot(u.x - n.x, u.z - n.z) < 25)) continue;
      // what counts is the way by road: with one-way streets a near crossing can be far
      const r = planRoute(g.city, n.x, n.z, 0, { x: c.x, z: c.z });
      if (r.pts.length < 3) continue;
      const d = Math.abs(r.total - 150) * (r.total < 90 ? 3 : 1) + Math.hypot(n.x - wx, n.z - wz) * 0.15;
      if (d < bd) { bd = d; best = n; pts = r.pts; }
    }
    // a long way: join it 170 m before the end
    let left = 170, i = pts.length - 1;
    while (i > 0 && left > 0) { left -= Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); i--; }
    if (left < 0) {
      const a = pts[i], b = pts[i + 1], k = -left / Math.hypot(b.x - a.x, b.z - a.z);
      pts = [{ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }, ...pts.slice(i + 1)];
      best = pts[0];
    }
    pts = this.keepRight(pts);
    if (!pts.length) pts = [best];
    const p0 = pts[0], p1 = pts[1] ?? p0;
    return this.spawn(kind, p0.x, p0.z, Math.atan2(p1.x - p0.x, p1.z - p0.z), pts, stopAt);
  }

  /** Moves a line along the middle of the street into the lane on the right. */
  private keepRight(pts: Pt[]): Pt[] {
    const out: Pt[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l < 0.5) continue;
      const tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
      for (let s = 0; s < l; s += 6) {
        const x = a.x + tx * s, z = a.z + tz * s;
        const seg = this.g.city.locate(x, z).seg;
        const off = seg && seg.r > 0 ? LANE_W / 2 : 0;
        out.push({ x: x - tz * off, z: z + tx * off });
      }
    }
    if (pts.length) out.push(pts[pts.length - 1]);
    return out;
  }

  /** The way off after the job: past the courier's car, then on along the streets. */
  private wayOut(u: Unit): Pt[] {
    const g = this.g, city = g.city, c = g.car;
    const pose: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
    const out: Pt[] = [];
    const loc = city.locate(u.x, u.z);
    const n = loc.seg ? { seg: loc.seg, s: loc.s ?? 0 } : city.nearestSeg(u.x, u.z);
    let seg = n.seg, s = n.s;
    city.pose(seg, s, pose);
    let dir: 1 | -1 = seg.r === 0 || pose.tx * Math.sin(u.heading) + pose.tz * Math.cos(u.heading) >= 0 ? 1 : -1;
    for (let gone = 6; gone < 170; gone += 4) {
      s += dir * (out.length ? 4 : 6);
      if (dir > 0 ? s > seg.len : s < 0) {
        const e = city.exits(seg, dir).filter((q) => q.seg.open && q.kind !== 'uturn').sort((a, b) => Math.abs(a.angle) - Math.abs(b.angle))[0];
        if (!e) break;
        seg = e.seg; dir = e.dir;
        s = dir > 0 ? 0 : seg.len;
      }
      city.pose(seg, s, pose);
      const tx = pose.tx * dir, tz = pose.tz * dir;
      let off = seg.r > 0 ? LANE_W / 2 : 0;
      // room for the car that stands at the kerb
      const al = (c.x - pose.x) * tx + (c.z - pose.z) * tz, lat = -(c.x - pose.x) * tz + (c.z - pose.z) * tx;
      if (Math.abs(al) < 9 && Math.abs(lat - off) < 3) off = lat - 3;
      out.push({ x: pose.x - tz * off, z: pose.z + tx * off });
    }
    return out;
  }

  /** The crew walks back and gets in, then the car drives off. */
  private sendOff(u: Unit): void {
    u.path = this.wayOut(u);
    u.pi = 0;
    u.boarding = 7;
    for (const w of u.crew) { w.tx = u.x + Math.cos(u.heading) * 1.3; w.tz = u.z - Math.sin(u.heading) * 1.3; w.done = false; }
  }

  /** Puts a car that could not get through on the street behind the courier. */
  private bring(u: Unit, back: number): void {
    const g = this.g, c = g.car;
    let p: Pt = { x: c.x - c.fx * back, z: c.z - c.fz * back };
    let near: Pt = c;
    for (let i = g.trail.length - 1; i >= 0; i--) {
      const q = g.trail[i], d = Math.hypot(q.x - c.x, q.z - c.z);
      if (d >= back) {
        const dn = Math.hypot(near.x - c.x, near.z - c.z), k = d - dn > 0.01 ? (back - dn) / (d - dn) : 1;
        p = { x: near.x + (q.x - near.x) * k, z: near.z + (q.z - near.z) * k };
        break;
      }
      near = q;
    }
    u.x = p.x; u.z = p.z; u.v = 0;
    u.heading = Math.atan2(c.x - p.x, c.z - p.z);
    u.pi = (u.path ?? g.trail).length;
    u.arrived = true;
  }

  private remove(u: Unit): void {
    this.g.world.scene.remove(u.mesh.group);
    for (const w of u.crew) this.g.world.scene.remove(w.p.group);
    const i = this.units.indexOf(u);
    if (i >= 0) this.units.splice(i, 1);
    if (!this.units.length && this.siren) { stopSiren(); this.siren = null; }
  }

  private crew(u: Unit, n: number, tx: number, tz: number): void {
    for (let k = 0; k < n; k++) {
      const p = buildPerson(LOOKS[u.kind]);
      const lx = Math.cos(u.heading), lz = -Math.sin(u.heading); // the car's left
      const w: Walker = { p, x: u.x + lx * (1.5 + k * 0.7), z: u.z + lz * (1.5 + k * 0.7), tx: tx + k * 0.8, tz: tz + k * 0.5, done: false };
      p.group.position.set(w.x, 0, w.z);
      this.g.world.scene.add(p.group);
      u.crew.push(w);
    }
    sfx.door();
  }

  private moveUnit(u: Unit, dt: number): void {
    const g = this.g;
    const c = g.car;
    const path = u.path ?? g.trail;
    const dCar = Math.hypot(c.x - u.x, c.z - u.z);
    if (u.boarding > 0) {
      u.boarding -= dt;
      if (u.boarding <= 0 || u.crew.every((w) => w.done)) {
        u.boarding = 0;
        for (const w of u.crew) w.p.group.visible = false;
        if (u.crew.length) sfx.door();
        u.leaving = 11;
      }
    }
    // the courier drove on: follow
    if (u.path && !u.arrived && !u.leaving && dCar > u.stopAt) {
      const e = u.path[u.path.length - 1];
      u.replan -= dt;
      if (u.replan <= 0 && (!e || Math.hypot(e.x - c.x, e.z - c.z) > 12)) {
        u.replan = 1.5;
        const r = planRoute(g.city, u.x, u.z, u.heading, { x: c.x, z: c.z });
        if (r.pts.length > 2) { u.path = this.keepRight(r.pts); u.pi = Math.min(1, u.path.length - 1); }
      }
    }
    let want = 0;
    if (u.boarding > 0) want = 0;
    else if (u.leaving > 0) want = u.pi < path.length ? 14 : 0;
    else if (dCar > u.stopAt + 0.5) want = Math.min(u.kind === 'police' ? 31 : 20, u.path ? 20 : Math.max(Math.abs(c.v) + 7, 15), Math.sqrt(2 * 6 * Math.max(0, dCar - u.stopAt)));
    if (!u.path && u.pi >= path.length) want = Math.min(want, Math.abs(c.v));
    u.v += Math.max(-12 * dt, Math.min(5 * dt, want - u.v));
    if (u.v < 0.05) { u.v = 0; if (dCar <= u.stopAt + 2) u.arrived = true; }
    let step = u.v * dt, turn = 0;
    u.roll += step / (u.mesh.dims.wheelR || 0.3);
    while (step > 0 && u.pi < path.length) {
      const p = path[u.pi];
      const dx = p.x - u.x, dz = p.z - u.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.01) { u.pi++; continue; }
      let hd = Math.atan2(dx, dz) - u.heading;
      while (hd > Math.PI) hd -= Math.PI * 2;
      while (hd < -Math.PI) hd += Math.PI * 2;
      turn = hd;
      u.heading += hd * Math.min(1, dt * 7);
      if (d <= step) { u.x = p.x; u.z = p.z; step -= d; u.pi++; } else { u.x += (dx / d) * step; u.z += (dz / d) * step; step = 0; }
    }
    u.mesh.group.position.set(u.x, 0, u.z);
    u.mesh.group.rotation.y = u.heading;
    u.mesh.pose?.(Math.max(-0.5, Math.min(0.5, turn * 1.4)), u.roll, u.roll);
    const on = Math.floor(g.time * 5) % 2 === 0;
    if (u.mesh.barA) u.mesh.barA.visible = on;
    if (u.mesh.barB) u.mesh.barB.visible = !on;
    for (const w of u.crew) {
      const dx = w.tx - w.x, dz = w.tz - w.z;
      const d = Math.hypot(dx, dz);
      let sp = 0;
      if (d > 0.15) { sp = 2.1; w.x += (dx / d) * sp * dt; w.z += (dz / d) * sp * dt; w.p.group.rotation.y = Math.atan2(dx, dz); } else if (!w.done) { w.done = true; w.p.group.rotation.y = Math.atan2(c.x - w.x, c.z - w.z); }
      w.p.group.position.set(w.x, g.city.heightAt(w.x, w.z, CURB_H), w.z);
      animatePerson(w.p, dt, sp);
    }
  }

  // ---- the traffic stop ----------------------------------------------------------------------

  /** A patrol saw it: pull over, papers, protocol. */
  pullOver(key: string, fine: number, strike: boolean, crash = false): void {
    const g = this.g;
    if (g.mode === 'over' || g.mode === 'menu') return;
    if (this.stop && this.stop.phase !== 'done') {
      this.stop.items.push({ key, fine });
      this.stop.strike = this.stop.strike || strike;
      return;
    }
    const c = g.car;
    const tr = g.trail;
    const i0 = Math.max(0, tr.length - 26);
    const from = tr.length > 6 ? tr[i0] : { x: c.x - c.fx * 40, z: c.z - c.fz * 40 };
    const u = this.spawn('police', from.x, from.z, c.heading, null, 8.5);
    u.pi = i0 + 1;
    this.stop = { items: [{ key, fine }], strike, phase: 'chase', t: crash ? 30 : 24, still: 0, fled: 0, sx: c.x, sz: c.z, unit: u, said: null };
    toast(t('c.police.seen'), 'bad', 3000);
  }

  /** The courier hit somebody. Once is a protocol; twice is the end of the shift. */
  assault(): void {
    this.assaults++;
    this.g.reliability(RELIABILITY.hit);
    if (this.assaults >= 2) { this.g.gameOver('arrest'); return; }
    this.g.pay(-FINES.assault, 'fines', true);
    toast(t('c.police.assault', som(FINES.assault)), 'bad', 4200);
    this.g.strike();
  }

  private updateStop(dt: number): void {
    const s = this.stop!;
    const g = this.g;
    const c = g.car;
    const u = s.unit;
    if (s.phase === 'chase') {
      const d = Math.hypot(c.x - u.x, c.z - u.z);
      if (g.mode === 'drive' && c.kmh < 3) s.still += dt; else s.still = 0;
      if (g.mode === 'foot') s.still += dt;
      // a driver who has stopped is obeying: the clock runs only while the car moves
      if (s.still <= 0) s.t -= dt;
      const order = s.t < 8 ? 'stop3' : s.t < 16 ? 'stop2' : 'stop1';
      if (order !== s.said && (s.still <= 0 || !s.said)) { s.said = order; police(order); }
      g.hud.setAlert(t('c.police.pull', Math.max(0, Math.ceil(s.t)), t('c.vp.' + s.said)), 'police');
      // the patrol is normally right behind; if it is held up, it still finds a stopped car
      if (s.still > 0.9 && (d < 45 || s.still > 2.5)) {
        s.phase = 'approach';
        s.t = 7;
        if (g.mode === 'drive') { g.setMode('scene'); c.v = 0; }
        g.hud.setAlert(t('c.police.wait'), 'police');
        return;
      }
      if (s.t <= 0 || Math.hypot(c.x - s.sx, c.z - s.sz) > 340) {
        s.fled++;
        s.items.push({ key: 'c.v.flee', fine: FINES.fleeing });
        if (s.fled >= 2) { g.hud.setAlert(null); g.gameOver('arrest'); return; }
        g.strike();
        toast(t('c.police.flee'), 'bad', 3800);
        s.t = 18;
        s.sx = c.x; s.sz = c.z;
      }
    } else if (s.phase === 'approach') {
      s.t -= dt;
      if ((u.arrived || s.t <= 0) && !u.crew.length) {
        if (!u.arrived) this.bring(u, 9);
        this.crew(u, 1, c.x + c.fz * 1.5, c.z - c.fx * 1.5);
        s.t = 5;
      }
      if (u.crew.length && (u.crew[0].done || s.t <= 0)) { s.phase = 'talk'; void this.protocol(); }
    }
  }

  private async protocol(): Promise<void> {
    const s = this.stop!;
    const g = this.g;
    const total = s.items.reduce((a, b) => a + b.fine, 0);
    const w = s.unit.crew[0];
    const words: PoliceLine[] = ['hello', 'papers'];
    if (s.items.some((it) => it.key === 'c.v.red')) words.push('red');
    if (s.items.some((it) => it.key.startsWith('c.v.speed'))) words.push('speed');
    police(...words);
    if (w) w.p.pose = 'wave';
    const list = h('div', { class: 'proto' },
      h('p', { class: 'proto-say' }, words.map((l) => t('c.vp.' + l)).join(' ')),
      h('p', { class: 'sheet-text' }, t('c.police.intro')),
      h('ul', { class: 'proto-list' }, s.items.map((it) => h('li', null, h('span', null, t(it.key)), h('b', null, som(it.fine))))),
      h('div', { class: 'proto-total' }, h('span', null, t('c.police.total')), h('b', null, som(total))),
      s.strike ? h('p', { class: 'proto-strike' }, t('c.police.strike')) : null,
    );
    const r = await g.choose(t('c.police.title'), list, [
      { label: t('c.police.sorry'), cls: 'btn btn-primary' },
      { label: t('c.police.argue'), cls: 'btn' },
    ]);
    hush();
    if (w) w.p.pose = 'idle';
    g.pay(-total, 'fines', true);
    toast(t('c.fine', som(total)), 'bad', 3200);
    g.reliability(RELIABILITY.violation);
    if (r === 1) {
      g.addTime(25);
      toast(t('c.police.argued'), 'info', 4200);
    } else if (w) { g.hud.bubble(w.x, 2.3, w.z, t('c.vp.bye'), 2600); police('bye'); }
    if (s.strike) g.strike();
    s.phase = 'done';
    g.hud.setAlert(null);
    if (g.mode === 'scene') g.setMode('drive');
    this.sendOff(s.unit);
    if (this.siren) { stopSiren(); this.siren = null; }
  }

  // ---- ambulance and fire --------------------------------------------------------------------

  /** A hard knock: the ambulance comes, checks the driver, and the clinic sends a bill. */
  treat(): void {
    if (this.treating || this.g.mode === 'over') return;
    this.treating = true;
    const g = this.g;
    g.brakeFor(4);
    toast(t('c.amb.called'), 'bad', 3600);
    const u = this.dispatch('ambulance', 2.4, 10);
    // game time, not wall-clock time: nothing happens while another dialog is open
    void (async () => {
      let waited = 0;
      while (!u.arrived && waited < 16) { await g.wait(0.25); waited += 0.25; }
      // the traffic police finish with the driver first
      while (this.busy() && waited < 60) { await g.wait(0.5); waited += 0.5; }
      if (g.mode === 'over' || g.mode === 'menu') { this.treating = false; return; }
      if (!u.arrived || Math.hypot(u.x - g.car.x, u.z - g.car.z) > 20) this.bring(u, 11);
      this.crew(u, 2, g.car.x + g.car.fz * 1.5, g.car.z - g.car.fx * 1.5);
      const driving = g.mode === 'drive';
      if (driving) { g.setMode('scene'); g.car.v = 0; }
      await g.wait(1.8);
      await g.choose(t('c.amb.title'), t('c.amb.text', som(PRICES.hospital)), [{ label: t('ui.ok'), cls: 'btn btn-primary' }]);
      g.pay(-PRICES.hospital, 'other');
      g.health = 85;
      g.addTime(40);
      if (g.mode === 'scene') g.setMode('drive');
      this.sendOff(u);
      this.treating = false;
    })();
  }

  /** The end of the shift, with whoever has to come. */
  sceneFor(cause: Cause): void {
    const g = this.g;
    g.hud.setAlert(null);
    if (this.stop) { this.stop.phase = 'done'; this.stop.unit.stopAt = 8; }
    const c = g.car;
    const send = (kind: Kind, side: number, crew: number, stopAt: number) => {
      const u = this.dispatch(kind, side, stopAt);
      const wait = () => {
        if (g.mode !== 'over') return;
        if (!u.arrived && Math.hypot(u.x - c.x, u.z - c.z) > stopAt + 6) { window.setTimeout(wait, 300); return; }
        this.crew(u, crew, c.x + (Math.random() - 0.5) * 3, c.z + (Math.random() - 0.5) * 3);
      };
      window.setTimeout(wait, 300);
    };
    if (cause === 'pedestrian') { send('ambulance', 0.8, 2, 11); send('police', -2.2, 1, 9); }
    else if (cause === 'injured' || cause === 'asleep') { send('ambulance', 0.8, 2, 10); send('police', -2.2, 1, 12); }
    else if (cause === 'wreck') { this.burn(); send('fire', 2.6, 2, 12); send('police', -1.2, 1, 14); }
    else if (!this.units.some((u) => u.kind === 'police')) send('police', 3.0, 1, 9);
  }

  private burn(): void {
    if (this.burning) return;
    this.burning = true;
    const tex = blobTexture();
    this.smokeMat = new THREE.SpriteMaterial({ map: tex, color: 0x2a2a2a, transparent: true, opacity: 0.7, depthWrite: false });
    this.fireMat = new THREE.SpriteMaterial({ map: tex, color: 0xff7a1a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Sprite(i < 7 ? this.smokeMat : this.fireMat);
      s.userData.k = i / 7;
      this.g.world.scene.add(s);
      this.smoke.push(s);
    }
  }

  // ---- every frame ---------------------------------------------------------------------------

  update(dt: number): void {
    const g = this.g;
    if (this.stop && this.stop.phase !== 'done' && this.stop.phase !== 'talk') this.updateStop(dt);
    let near = 999, loud: Unit | null = null;
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      this.moveUnit(u, dt);
      const du = Math.hypot(u.x - g.car.x, u.z - g.car.z);
      if (du < near) { near = du; loud = u; }
      if (u.leaving > 0) {
        u.leaving -= dt;
        if (u.leaving <= 0) { if (this.stop && this.stop.unit === u) this.stop = null; this.remove(u); }
      }
    }
    if (this.siren) {
      const closing = (this.sirenD - near) / Math.max(dt, 0.001);
      this.sirenV += (Math.max(-40, Math.min(40, closing)) - this.sirenV) * Math.min(1, dt * 3);
      this.sirenD = near;
      setSirenVolume(0.135 / (1 + near / 34) + 0.012, loud ? g.pan(loud.x, loud.z) : 0, this.sirenV, near);
    }
    if (this.burning) {
      const c = g.car;
      const hx = c.x + c.fx * c.spec.len * 0.3, hz = c.z + c.fz * c.spec.len * 0.3;
      for (const s of this.smoke) {
        const fire = s.material === this.fireMat;
        let k = (s.userData.k as number) + dt * (fire ? 1.6 : 0.42);
        if (k > 1) k -= 1;
        s.userData.k = k;
        if (fire) { const f = 1.1 + Math.sin(g.time * 23 + k * 9) * 0.25; s.position.set(hx, 1.1 + k * 0.3, hz); s.scale.set(f * 1.5, f * 1.7, 1); }
        else { s.position.set(hx + Math.sin(k * 5 + s.id) * 0.5 * k, 1.1 + k * 6, hz + Math.cos(k * 4 + s.id) * 0.5 * k); const sc = 1 + k * 4; s.scale.set(sc, sc, 1); (s.material as THREE.SpriteMaterial).opacity = 0.62; }
      }
    }
  }

  actions(_out: Action[]): void {
    // while the patrol wants the car to stop there is nothing else to do
    void _out;
  }

  blips(out: { x: number; z: number; col: string }[]): void {
    for (const u of this.units) out.push({ x: u.x, z: u.z, col: u.kind === 'police' ? '#3b82f6' : u.kind === 'ambulance' ? '#ffffff' : '#f97316' });
  }

  obstacles(out: Obstacle[]): void {
    for (const u of this.units) if (u.v < 3) out.push({ x: u.x, z: u.z, r: 2.2, still: u.v < 0.3 });
  }

  /** Being chased or talked to right now. */
  busy(): boolean {
    return !!this.stop && this.stop.phase !== 'done';
  }

  clear(): void {
    for (const u of [...this.units]) this.remove(u);
    this.stop = null;
    this.treating = false;
    this.assaults = 0;
    for (const s of this.smoke) this.g.world.scene.remove(s);
    this.smoke.length = 0;
    this.smokeMat?.dispose();
    this.fireMat?.dispose();
    this.smokeMat = this.fireMat = null;
    this.burning = false;
    if (this.siren) { stopSiren(); this.siren = null; }
    this.g.hud.setAlert(null);
  }

  dispose(): void {
    this.clear();
  }
}
