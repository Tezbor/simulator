// The best three of the week, seen from afar: a crown over the car of the first, gold, silver and bronze light under the
// wheels, and two police motorcycles that never leave the first one's side. Whoever leads today has fire behind him.
import * as THREE from 'three';
import { blobMesh } from '../engine/cars';
import { buildMoto, type Moto } from '../engine/f1';
import { roofThing } from '../engine/tuning';
import { CURB_H } from './citymesh';
import type { Game } from './game';

const HUE = [0xffb81c, 0xcfe3ff, 0xe07a34], NEAR = 150;
interface Rider { m: Moto; x: number; z: number; v: number; heading: number; roll: number; lean: number }
interface King { crown: THREE.Group | null; glow: THREE.Mesh; riders: Rider[]; seen: number; w: number }
interface Who { key: number; w: number; x: number; y: number; z: number; heading: number; v: number; high: number; len: number; car: boolean; fire: boolean }

let disc: THREE.CircleGeometry | null = null, tex: THREE.Texture | null = null;
function halo(): THREE.Texture {
  if (tex) return tex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 18, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(0.55, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return (tex = new THREE.CanvasTexture(c));
}

export class Kings {
  private all = new Map<number, King>();
  private t = 0;
  private list: Who[] = [];
  constructor(private g: Game) {}

  update(dt: number): void {
    const g = this.g, o = g.online, l = this.list, cam = g.world.camera.position;
    this.t += dt;
    l.length = 0;
    if (o?.state.on && !g.works.on) {
      const c = g.car, on = g.mode === 'drive' || g.mode === 'scene';
      if (o.star && (on || g.foot.active)) l.push({ key: -1, w: o.star, x: on ? c.x : g.foot.x, y: 0, z: on ? c.z : g.foot.z, heading: on ? c.heading : g.foot.heading, v: on ? c.v : 0, high: on ? g.spec.hgt : 1.85, len: on ? g.spec.len : 1, car: on, fire: on && c.kmh > 25 });
      for (const m of o.mates.near) if (m.w && (m.car.on || m.man.on) && m.y < 3 && m.far < NEAR) l.push({ key: m.id, w: m.w, x: m.x, y: m.y, z: m.z, heading: m.car.on ? m.car.heading : 0, v: m.body.v, high: m.car.on ? m.spec.hgt : 1.85, len: m.car.on ? m.spec.len : 1, car: m.car.on, fire: m.car.on && Math.abs(m.body.v) > 7 });
    }
    for (const w of l) this.show(dt, w, cam);
    for (const [k, q] of this.all) if (q.seen !== this.t) { this.drop(q); this.all.delete(k); }
  }

  private show(dt: number, w: Who, cam: THREE.Vector3): void {
    const g = this.g, place = w.w % 10, s = g.world.scene;
    let k = this.all.get(w.key);
    if (k && k.w !== w.w) { this.drop(k); k = undefined; }
    if (!k) {
      disc ??= new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
      const hue = place ? HUE[place - 1] : 0xff5a1c;
      k = { crown: place === 1 ? roofThing('crown', 0) : null, riders: [], seen: 0, w: w.w, glow: new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ color: hue, map: halo(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })) };
      s.add(k.glow); if (k.crown) s.add(k.crown);
      if (place === 1) for (const side of [-1, 1]) { const m = buildMoto(blobMesh, 0xf4f4f0); s.add(m.group); const f = Math.sin(w.heading), c = Math.cos(w.heading); k.riders.push({ m, x: w.x - f * 7 + c * side * 2.4, z: w.z - c * 7 - f * side * 2.4, v: w.v, heading: w.heading, roll: 0, lean: 0 }); }
      this.all.set(w.key, k);
    }
    k.seen = this.t;
    const pulse = 0.8 + 0.2 * Math.sin(this.t * 3.2), size = w.car ? w.len * 0.72 : 1.3;
    k.glow.position.set(w.x, w.y + 0.06, w.z); k.glow.rotation.y = w.heading; k.glow.scale.set(size * 0.72 * pulse, 1, size * pulse);
    (k.glow.material as THREE.MeshBasicMaterial).opacity = (0.8 + 0.15 * g.world.night) * pulse;
    // seen from inside the car it would hang in the way
    if (k.crown) { const up = w.high + 0.55 + Math.sin(this.t * 2) * 0.08; k.crown.position.set(w.x, w.y + up, w.z); k.crown.scale.setScalar(w.car ? 0.95 : 0.62); k.crown.visible = Math.hypot(cam.x - w.x, cam.z - w.z) > 2.6; }
    if (w.w >= 10 && w.fire && Math.random() < dt * 26) { const f = Math.sin(w.heading), c = Math.cos(w.heading); g.fume.fire(w.x - f * w.len * 0.52, w.y + 0.35, w.z - c * w.len * 0.52, 0.5); }
    k.riders.forEach((r, i) => this.ride(dt, r, w, i ? 1 : -1));
  }

  /** Before him to the left and to the right, as they ride before a president; when he walks, beside him. */
  private ride(dt: number, r: Rider, w: Who, side: number): void {
    const g = this.g, f = Math.sin(w.heading), c = Math.cos(w.heading), back = w.car ? -(w.len * 0.5 + 2.6 + Math.min(3, Math.abs(w.v) * 0.12)) : -1.2, wide = w.car ? 1.75 : 2.1;
    const tx = w.x - f * back + c * side * wide, tz = w.z - c * back - f * side * wide, dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz);
    if (d > 60) { r.x = tx; r.z = tz; r.heading = w.heading; r.v = w.v; }
    const go = Math.max(0, w.v) + Math.min(14, d * 1.6) * Math.sign(dx * Math.sin(r.heading) + dz * Math.cos(r.heading) || 1), k = 1 - Math.exp(-dt * 7);
    const vx = f * Math.max(0, w.v) + dx * 2.6, vz = c * Math.max(0, w.v) + dz * 2.6, was = r.heading;
    if (d > 0.25 || Math.abs(w.v) > 0.6) { r.x += vx * dt; r.z += vz * dt; }
    r.v += (go - r.v) * k;
    const sp = Math.hypot(vx, vz), to = sp > 1.4 ? Math.atan2(vx, vz) : w.heading;
    r.heading += Math.atan2(Math.sin(to - r.heading), Math.cos(to - r.heading)) * Math.min(1, dt * 6);
    const turn = Math.atan2(Math.sin(r.heading - was), Math.cos(r.heading - was)) / Math.max(dt, 0.001);
    r.lean += (Math.max(-0.6, Math.min(0.6, -turn * sp * 0.07)) + (sp < 1 ? 0.1 * side : 0) - r.lean) * Math.min(1, dt * 5);
    r.roll += (sp * dt) / 0.33;
    r.m.group.position.set(r.x, w.y + g.city.heightAt(r.x, r.z, CURB_H), r.z);
    r.m.group.rotation.y = r.heading;
    r.m.run(r.roll, r.lean, this.t);
  }

  private drop(k: King): void { const s = this.g.world.scene; s.remove(k.glow); (k.glow.material as THREE.Material).dispose(); if (k.crown) s.remove(k.crown); for (const r of k.riders) s.remove(r.m.group); }
  dispose(): void { for (const k of this.all.values()) this.drop(k); this.all.clear(); }
}
