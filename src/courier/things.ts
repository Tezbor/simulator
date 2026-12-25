// What lies about in a street of Tashkent: a football, a watermelon, an empty bottle, somebody's slipper.
// The courier can pick it up, throw it and kick it. Never bread: that is not thrown.
import * as THREE from 'three';
import { Builder, mat } from '../engine/geo';
import { insideSolid, pushOut, type Push, type Solid } from '../engine/solid';
import { bodiesNear, topAt, type Body } from './bodies';
import { CURB_H } from './citymesh';
import { SIDEWALK } from './config';
import type { Game } from './game';
import type { Ped } from './peds';
import { Nearby, besideLine, type LanePoint } from './traffic';

export type ThingKind = 'ball' | 'melon' | 'bottle' | 'slipper' | 'broom' | 'stone' | 'tomato' | 'parcel';

interface Make {
  /** its size; how high it jumps again; how soon it stops rolling */
  r: number;
  bounce: number;
  drag: number;
  /** how fast it leaves the hand */
  speed: number;
  /** 0 a tickle … 1 lays a grown man flat */
  hard: number;
  bursts?: number;
}
const MAKE: Record<ThingKind, Make> = {
  ball: { r: 0.115, bounce: 0.66, drag: 0.8, speed: 16, hard: 0.35 },
  melon: { r: 0.15, bounce: 0.1, drag: 1.6, speed: 11, hard: 0.85, bursts: 3.4 },
  bottle: { r: 0.05, bounce: 0.42, drag: 2.2, speed: 15, hard: 0.25 },
  slipper: { r: 0.035, bounce: 0.18, drag: 6, speed: 15, hard: 0.45 },
  broom: { r: 0.05, bounce: 0.12, drag: 6, speed: 12, hard: 0.7 },
  stone: { r: 0.055, bounce: 0.3, drag: 4, speed: 17, hard: 1 },
  tomato: { r: 0.045, bounce: 0.05, drag: 2, speed: 16, hard: 0.1, bursts: 3 },
  parcel: { r: 0.17, bounce: 0.12, drag: 6, speed: 9.5, hard: 0.6 },
};
const LYING: ThingKind[] = ['ball', 'melon', 'tomato', 'stone', 'bottle', 'slipper', 'broom', 'melon', 'tomato', 'ball', 'stone', 'bottle'];
const G = 15;

export interface Thing {
  kind: ThingKind;
  m: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  state: 'lie' | 'fly' | 'hand';
  /** can still do harm: on its way from somebody's hand, not yet having hit anything */
  live: boolean;
  /** seconds since it left the hand */
  t: number;
}

let paint: THREE.MeshStandardMaterial | null = null;
const shapes = new Map<ThingKind, THREE.BufferGeometry>();

/** A ball with a colour for every little face, by its direction. */
function patched(r: number, fine: number, color: (x: number, y: number, z: number) => number, sx = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, fine), p = g.getAttribute('position') as THREE.BufferAttribute, col = new Float32Array(p.count * 3), c = new THREE.Color(), v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    v.set(0, 0, 0);
    for (let k = 0; k < 3; k++) v.add(q.fromBufferAttribute(p, i + k));
    v.normalize();
    c.setHex(color(v.x, v.y, v.z));
    for (let k = 0; k < 3; k++) { col[(i + k) * 3] = c.r; col[(i + k) * 3 + 1] = c.g; col[(i + k) * 3 + 2] = c.b; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (sx !== 1) g.scale(sx, 1, 1);
  // smooth over the edges of the faces
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.x /= sx * sx; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

function shape(kind: ThingKind): THREE.BufferGeometry {
  const known = shapes.get(kind);
  if (known) return known;
  let g: THREE.BufferGeometry;
  if (kind === 'ball') {
    const ico = new THREE.IcosahedronGeometry(1, 0).getAttribute('position'), dots: THREE.Vector3[] = [];
    for (let i = 0; i < ico.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(ico as THREE.BufferAttribute, i).normalize(); if (!dots.some((d) => d.dot(v) > 0.99)) dots.push(v); }
    g = patched(0.115, 9, (x, y, z) => (dots.some((d) => d.x * x + d.y * y + d.z * z > 0.935) ? 0x17181b : 0xf1f0ea));
  } else if (kind === 'melon') {
    g = patched(0.15, 11, (x, y, z) => { const a = Math.atan2(z, y) * 5 + Math.sin(x * 9) * 0.5 + Math.sin(x * 23 + y * 6) * 0.35; return Math.sin(a) > 0.25 ? 0x1c3d1e : Math.sin(a) > -0.05 ? 0x3c6a30 : 0x7fa04c; }, 1.2);
  } else {
    const b = new Builder();
    const add = (q: THREE.BufferGeometry, m: THREE.Matrix4, c: number): void => { b.add(q, m, c); q.dispose(); };
    if (kind === 'tomato') { add(new THREE.SphereGeometry(0.045, 14, 10), mat(0, 0, 0, 0, 0, 0, 1, 0.84, 1), 0xc4261c); add(new THREE.ConeGeometry(0.02, 0.012, 5), mat(0, 0.038, 0), 0x3f6d2a); }
    else if (kind === 'stone') {
      const q = new THREE.IcosahedronGeometry(0.06, 1), p = q.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.28 * Math.abs(Math.sin(p.getX(i) * 91 + p.getY(i) * 57 + p.getZ(i) * 113)); p.setXYZ(i, p.getX(i) * k * 1.2, p.getY(i) * k * 0.8, p.getZ(i) * k); }
      q.computeVertexNormals();
      add(q, mat(0, 0, 0), 0x8d877c);
    } else if (kind === 'bottle') {
      // a litre and a half of something fizzy, long ago
      add(new THREE.LatheGeometry([[0, -0.15], [0.042, -0.148], [0.044, -0.06], [0.04, -0.04], [0.044, -0.02], [0.044, 0.06], [0.014, 0.13], [0.014, 0.15], [0, 0.15]].map(([x, y]) => new THREE.Vector2(x, y)), 14), mat(0, 0, 0, Math.PI / 2), 0xb9d3c4);
      add(new THREE.CylinderGeometry(0.0455, 0.0455, 0.07, 14, 1, true), mat(0, 0, -0.09, Math.PI / 2), 0xd8512a);
      add(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 10), mat(0, 0, 0.155, Math.PI / 2), 0x2f6bb5);
    } else if (kind === 'slipper') {
      // the national weapon of mothers
      b.box(-0.048, -0.02, -0.13, 0.048, 0.004, 0.13, 0x2a57a0, { bottom: true });
      b.box(-0.044, 0.004, -0.125, 0.044, 0.008, 0.125, 0xdfe5ea);
      add(new THREE.TorusGeometry(0.05, 0.012, 6, 14, Math.PI), mat(0, 0.0, 0.05, 0, 0, 0, 1, 0.9, 3.2), 0x2a57a0);
    } else if (kind === 'broom') {
      // what the pavements are swept with
      add(new THREE.CylinderGeometry(0.012, 0.013, 0.86, 8), mat(0, 0, 0.26, Math.PI / 2), 0xa9834f);
      add(new THREE.CylinderGeometry(0.02, 0.085, 0.44, 12), mat(0, 0, -0.36, Math.PI / 2, 0, 0, 1, 1, 0.45), 0xc9a552);
      for (const z of [-0.2, -0.27]) add(new THREE.CylinderGeometry(0.04 - (z + 0.2) * 0.2, 0.04 - (z + 0.2) * 0.2, 0.016, 12), mat(0, 0, z, Math.PI / 2, 0, 0, 1, 1, 0.5), 0x9c2f24);
    } else {
      b.box(-0.2, -0.16, -0.15, 0.2, 0.16, 0.15, 0xc49a63, { bottom: true });
      b.box(-0.035, -0.162, -0.152, 0.035, 0.162, 0.152, 0xe5d5b0, { bottom: true });
      b.box(-0.17, 0.02, 0.1505, -0.06, 0.12, 0.1525, 0xf7f7f2);
    }
    g = b.build();
  }
  shapes.set(kind, g);
  return g;
}

export function thingMesh(kind: ThingKind): THREE.Mesh {
  paint ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
  const m = new THREE.Mesh(shape(kind), paint);
  m.castShadow = true;
  return m;
}

interface Stain { m: THREE.Mesh; t: number }

export class Things {
  list: Thing[] = [];
  private near: Nearby;
  private p: LanePoint = { x: 0, z: 0, heading: 0 };
  private solids: Solid[] = [];
  private wall: Push = { nx: 0, nz: 0, pen: 0 };
  private around: Body[] = [];
  private stains: Stain[] = [];
  private ring: THREE.Mesh;
  private n = 0;
  private stockT = 0;
  /** something flying met somebody, or a car */
  onPed: (o: Thing, p: Ped, v: number) => void = () => undefined;
  onCar: (o: Thing, b: Body, v: number, x: number, z: number) => void = () => undefined;
  onLand: (o: Thing) => void = () => undefined;

  constructor(private g: Game) {
    this.near = new Nearby(g.city, 110, (q) => q.len > 24 && (q.walkL || q.walkR));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.38, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
    this.ring.visible = false;
    g.world.scene.add(this.ring);
  }

  add(kind: ThingKind, x: number, y: number, z: number): Thing {
    const m = thingMesh(kind);
    m.position.set(x, y, z);
    m.rotation.set(0, Math.random() * 6.28, 0);
    this.g.world.scene.add(m);
    const o: Thing = { kind, m, x, y, z, vx: 0, vy: 0, vz: 0, state: 'lie', live: false, t: 0 };
    this.list.push(o);
    return o;
  }
  remove(o: Thing): void {
    this.g.world.scene.remove(o.m);
    const i = this.list.indexOf(o);
    if (i >= 0) this.list.splice(i, 1);
  }

  /** A spot on a pavement near the walls, where nobody trips over it. */
  private spot(px: number, pz: number, rmin: number, rmax: number): boolean {
    const city = this.g.city;
    for (let tries = 0; tries < 14; tries++) {
      const seg = this.near.pick(px, pz, Math.random);
      if (!seg) return false;
      const side = !seg.walkL ? 1 : !seg.walkR ? -1 : Math.random() < 0.5 ? 1 : -1, s = 6 + Math.random() * (seg.len - 12);
      const q = besideLine(city, seg, s, side * (seg.road.half + SIDEWALK * (Math.random() < 0.3 ? 0.16 : 0.86)), this.p), d = Math.hypot(q.x - px, q.z - pz);
      if (d < rmin || d > rmax || this.list.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 7)) continue;
      if (this.g.mesh.posts(q.x, q.z, city.collidersNear(q.x, q.z, this.solids)).some((b) => insideSolid(b, q.x, q.z, 0.3))) continue;
      return true;
    }
    return false;
  }

  /** Always a few things within reach, never enough to look like a rubbish tip. */
  private stock(px: number, pz: number, first: boolean): void {
    const want = this.g.quality === 'low' ? 7 : 11;
    let have = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i];
      if (o.state === 'hand') continue;
      if (o.kind !== 'parcel' && Math.hypot(o.x - px, o.z - pz) > 120) this.remove(o); else if (o.kind !== 'parcel') have++;
    }
    for (; have < want; have++) {
      if (!this.spot(px, pz, first ? 7 : 28, 90)) return;
      const kind = LYING[this.n++ % LYING.length], y = this.g.city.heightAt(this.p.x, this.p.z, CURB_H) + MAKE[kind].r;
      const { x, z } = this.p, o = this.add(kind, x, y, z);
      // rarely one melon alone, or one tomato
      if (kind === 'melon' || kind === 'tomato') for (let k = 0; k < 2; k++) { const a = k * 2.1 + Math.random(), r = MAKE[kind].r * 2.3; this.add(kind, o.x + Math.cos(a) * r, y, o.z + Math.sin(a) * r); }
    }
  }

  /** The nearest thing within reach. */
  within(x: number, z: number, reach: number, y = 0): Thing | null {
    let best: Thing | null = null, bd = reach;
    for (const o of this.list) {
      if (o.state === 'hand' || (o.state === 'fly' && Math.hypot(o.vx, o.vz) > 2.5) || Math.abs(o.y - y) > 1.3) continue;
      const d = Math.hypot(o.x - x, o.z - z);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  /** Out of the street and into the hand: the caller hangs `m` where it belongs. */
  take(o: Thing): THREE.Object3D {
    o.state = 'hand'; o.live = false;
    this.g.world.scene.remove(o.m);
    o.m.position.set(0, 0, 0); o.m.rotation.set(0, 0, 0);
    // held by the middle, the long ones by their end
    const h = new THREE.Group();
    const [x, y, z, rx] = o.kind === 'broom' ? [0, 0, -0.4, 0] : o.kind === 'melon' ? [-0.06, -0.12, 0.06, 0] : o.kind === 'ball' ? [-0.05, -0.11, 0.03, 0] : o.kind === 'bottle' ? [0, 0, -0.04, 0] : o.kind === 'slipper' ? [0, 0, 0.06, 0] : [0, -0.03, 0.02, 0];
    o.m.position.set(x, y, z); o.m.rotation.x = rx;
    h.add(o.m);
    return h;
  }

  /** Off it goes, from a point in the air. */
  launch(o: Thing, x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
    o.m.removeFromParent();
    o.m.rotation.set(0, Math.atan2(vx, vz), 0);
    this.g.world.scene.add(o.m);
    o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz; o.state = 'fly'; o.live = true; o.t = 0;
  }
  speedOf(kind: ThingKind): number { return MAKE[kind].speed; }
  hardOf(kind: ThingKind): number { return MAKE[kind].hard; }
  /** The upward speed that brings it to `up` metres higher after `d` metres at `v`. */
  liftFor(d: number, v: number, up: number): number { const t = Math.max(0.12, d / v); return up / t + 0.5 * G * t; }

  burst(o: Thing): void {
    const g = this.g, red = o.kind === 'melon' ? [0xd8303a, 0xe04450, 0xc42430, 0x2f5a26, 0xe9efd8, 0x17120f] : [0xc4261c, 0xd8402c, 0xe8a83a];
    g.fume.splash(o.x, o.y, o.z, o.vx, o.vz, o.kind === 'melon' ? 34 : 12, o.kind === 'melon' ? 0.05 : 0.018, red);
    this.stain(o.x, o.z, o.kind === 'melon' ? 0.75 : 0.26, o.kind === 'melon' ? 0xb5303a : 0xa32216);
    this.remove(o);
  }

  private stain(x: number, z: number, r: number, color: number): void {
    const n = 18, v: number[] = [0, 0, 0], idx: number[] = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, k = r * (0.55 + Math.random() * 0.6); v.push(Math.cos(a) * k, 0, Math.sin(a) * k); idx.push(0, ((i + 1) % n) + 1, i + 1); }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    q.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    q.setIndex(idx);
    const m = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ color, roughness: 0.35, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(x, this.g.city.heightAt(x, z, CURB_H) + 0.012, z);
    this.g.world.scene.add(m);
    this.stains.push({ m, t: 26 });
    if (this.stains.length > 9) this.wipe(0);
  }
  private wipe(i: number): void {
    const s = this.stains.splice(i, 1)[0];
    this.g.world.scene.remove(s.m); s.m.geometry.dispose(); (s.m.material as THREE.Material).dispose();
  }

  private fly(o: Thing, dt: number): void {
    const g = this.g, M = MAKE[o.kind], v = Math.hypot(o.vx, o.vz);
    o.t += dt;
    o.vy -= G * dt;
    o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
    const spin = o.kind === 'ball' || o.kind === 'melon' || o.kind === 'tomato' ? v / Math.max(0.1, M.r) : Math.min(16, v * 1.4);
    o.m.rotation.y = Math.atan2(o.vx, o.vz);
    o.m.rotation.x += spin * dt;
    if (o.live && o.t > 0.04 && v > 2.4) {
      for (const p of g.peds.list) {
        if (p.state === 'down' || Math.abs(p.x - o.x) > 0.6 || Math.abs(p.z - o.z) > 0.6 || o.y < p.y + 0.1 || o.y > p.y + 1.9) continue;
        if (Math.hypot(p.x - o.x, p.z - o.z) < 0.42 + M.r) {
          o.live = false;
          this.onPed(o, p, v);
          if (!this.list.includes(o)) return;
          o.vx *= -0.22; o.vz *= -0.22; o.vy = 1.2;
          break;
        }
      }
    }
    for (const b of bodiesNear(g, o.x, o.z, 1, this.around)) {
      const fx = Math.sin(b.heading), fz = Math.cos(b.heading), dx = o.x - b.x, dz = o.z - b.z, al = dx * fx + dz * fz, si = dx * fz - dz * fx, hl = b.len / 2 + M.r, hw = b.wid / 2 + M.r;
      if (Math.abs(al) > hl || Math.abs(si) > hw) continue;
      const top = topAt(b, al);
      if (o.y > top + M.r) continue;
      if (o.live && v > 3) { o.live = false; this.onCar(o, b, v, o.x, o.z); if (!this.list.includes(o)) return; }
      if (o.vy < 0 && o.y > top - 0.25) { o.y = top + M.r; o.vy = -o.vy * M.bounce; o.vx *= 0.7; o.vz *= 0.7; }
      else {
        // back off the nearest side
        const pl = hl - Math.abs(al), ps = hw - Math.abs(si), nl = pl < ps ? Math.sign(al) : 0, ns = pl < ps ? 0 : Math.sign(si), nx = fx * nl + fz * ns, nz = fz * nl - fx * ns, k = Math.min(pl, ps), vn = o.vx * nx + o.vz * nz;
        o.x += nx * k; o.z += nz * k;
        if (vn < 0) { o.vx -= nx * vn * (1 + M.bounce); o.vz -= nz * vn * (1 + M.bounce); }
      }
    }
    if (o.y < 4) for (const s of g.mesh.posts(o.x, o.z, g.city.collidersNear(o.x, o.z, this.solids))) {
      const w = this.wall;
      if (!pushOut(s, o.x, o.z, M.r, w)) continue;
      const vn = o.vx * w.nx + o.vz * w.nz;
      o.x += w.nx * w.pen; o.z += w.nz * w.pen;
      if (vn < 0) {
        if (M.bursts && -vn > M.bursts) { g.brawl.thud(o); this.burst(o); return; }
        if (-vn > 2) g.brawl.thud(o);
        o.vx -= w.nx * vn * (1 + M.bounce * 0.8); o.vz -= w.nz * vn * (1 + M.bounce * 0.8);
      }
    }
    const floor = g.city.heightAt(o.x, o.z, CURB_H) + M.r;
    if (o.y <= floor && o.vy <= 0) {
      const hit = -o.vy;
      o.y = floor;
      if (M.bursts && o.t > 0.05 && hit > M.bursts) { g.brawl.thud(o); this.burst(o); return; }
      if (hit > 1.6) g.brawl.thud(o);
      if (o.live) { o.live = false; this.onLand(o); if (!this.list.includes(o)) return; }
      o.vy = hit > 0.9 ? hit * M.bounce : 0;
      const k = Math.max(0, 1 - dt * M.drag * (o.vy ? 4 : 1));
      o.vx *= k; o.vz *= k;
      if (!o.vy && Math.hypot(o.vx, o.vz) < 0.25) {
        o.state = 'lie'; o.vx = o.vz = 0;
        if (o.kind !== 'ball' && o.kind !== 'melon') { o.m.rotation.x = 0; o.m.rotation.z = 0; }
      }
    }
    o.m.position.set(o.x, o.y, o.z);
  }

  update(dt: number, foot: { x: number; y: number; z: number; free: boolean } | null): void {
    const g = this.g, px = foot?.x ?? g.car.x, pz = foot?.z ?? g.car.z;
    this.stockT -= dt;
    if (this.stockT <= 0) { this.stockT = 1.2; if (foot || Math.abs(g.car.v) < 9) this.stock(px, pz, !this.list.length); }
    for (let i = this.list.length - 1; i >= 0; i--) { const o = this.list[i]; if (o && o.state === 'fly') this.fly(o, dt); }
    for (let i = this.stains.length - 1; i >= 0; i--) { const s = this.stains[i]; s.t -= dt; (s.m.material as THREE.MeshStandardMaterial).opacity = Math.min(0.8, s.t * 0.12); if (s.t <= 0) this.wipe(i); }
    // a ring under what the hand can reach
    const o = foot?.free ? this.within(px, pz, 2.1, foot.y) : null;
    this.ring.visible = !!o;
    if (o) { const k = (o.kind === 'broom' || o.kind === 'parcel' ? 1.5 : 1) * (1 + Math.sin(g.time * 6) * 0.08); this.ring.scale.set(k, 1, k); this.ring.position.set(o.x, g.city.heightAt(o.x, o.z, CURB_H) + 0.03, o.z); }
  }

  /** The car rolls over what lies in the road. */
  run(x: number, z: number, vx: number, vz: number, wid: number): void {
    for (const o of this.list) {
      if (o.state !== 'lie' || Math.abs(o.x - x) > 3 || Math.abs(o.z - z) > 3) continue;
      if (Math.hypot(o.x - x, o.z - z) < wid) { if (MAKE[o.kind].bursts) { this.burst(o); return; } this.launch(o, o.x, o.y + 0.05, o.z, vx * 1.1, 2.4, vz * 1.1); o.live = false; }
    }
  }

  clear(): void {
    for (const o of [...this.list]) this.remove(o);
    while (this.stains.length) this.wipe(0);
    this.ring.visible = false;
    this.stockT = 0;
  }
  dispose(): void { this.clear(); this.g.world.scene.remove(this.ring); this.ring.geometry.dispose(); (this.ring.material as THREE.Material).dispose(); }
}
