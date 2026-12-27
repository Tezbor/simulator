// The gun of the tank: the turret looks for a car in front of it by itself, one button fires, and what is hit goes up in smoke.
// Whoever sat in it always gets out in time.
import * as THREE from 'three';
import { crashSound } from '../shared/carsound';
import { t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { vibrate } from '../shared/dom';
import type { CarMesh } from '../engine/cars';
import { insideSolid, type Solid } from '../engine/solid';
import { hurtCar } from './patrol';
import type { AiCar } from './traffic';
import type { Game } from './game';
import type { Gang } from './pack';

export interface Mark { x: number; z: number }
/** `by` 0 is the player himself. */
export interface Field { marks(by: number): Mark[]; walls(x: number, z: number): Solid[]; boom(x: number, z: number, by: number): void }
interface Shell { x: number; z: number; y: number; vx: number; vz: number; left: number; mesh: THREE.Mesh; by: number }

const angle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const boxes: Solid[] = [];
const geo = new THREE.SphereGeometry(0.17, 8, 6), fire = new THREE.MeshBasicMaterial({ color: 0xffc040, toneMapped: false });
export const RELOAD = 1.15, REACH = 85, SPEED = 95, BLAST = 5.2;

export class Cannon {
  wait = 0;
  private yaw = 0;
  private shells: Shell[] = [];
  private crushT = 0;
  /** what went to pieces since the last look */
  count = 0;
  /** other things to aim at than the traffic, other walls, and somebody who wants to know where a shell goes off: the arena */
  arena: Field | null = null;

  constructor(private g: Game, private gang: Gang) {}

  private aims(by = 0): Mark[] {
    if (this.arena) return this.arena.marks(by);
    if (by) return [];
    const g = this.g;
    return [...this.gang.up().filter((u) => u.col !== '#35c26a'), ...g.services.units.filter((u) => u.kind === 'police' && !u.run.out), ...g.traffic.cars.filter((c) => !c.flat)];
  }
  /** The best thing to shoot at: ahead of him and near. */
  aim(): Mark | null {
    const c = this.g.car;
    let best: Mark | null = null, bk = 0.62;
    for (const m of this.aims()) {
      const dx = m.x - c.x, dz = m.z - c.z, d = Math.hypot(dx, dz);
      if (d > REACH || d < 4) continue;
      const off = Math.abs(angle(Math.atan2(dx, dz) - c.heading)), k = off + d / 160;
      if (off < 0.6 && k < bk) { bk = k; best = m; }
    }
    return best;
  }

  update(dt: number, mesh: CarMesh, armoured: boolean): void {
    this.wait = Math.max(0, this.wait - dt); this.crushT -= dt;
    if (armoured && mesh.gun) {
      const m = this.aim(), c = this.g.car, want = m ? angle(Math.atan2(m.x - c.x, m.z - c.z) - c.heading) : 0;
      this.yaw += angle(want - this.yaw) * Math.min(1, dt * 7);
      mesh.gun.turret.rotation.y = this.yaw;
    }
    for (const s of [...this.shells]) {
      const aims = this.aims(s.by);
      const n = Math.max(1, Math.ceil((SPEED * dt) / 1.6));
      let gone = false;
      for (let i = 0; i < n && !gone; i++) {
        s.x += (s.vx * dt) / n; s.z += (s.vz * dt) / n; s.left -= (SPEED * dt) / n;
        gone = s.left <= 0 || (this.arena ? this.arena.walls(s.x, s.z) : this.g.city.collidersNear(s.x, s.z, boxes)).some((b) => insideSolid(b, s.x, s.z)) || aims.some((m) => Math.abs(m.x - s.x) + Math.abs(m.z - s.z) < 2.6);
      }
      s.mesh.position.set(s.x, s.y, s.z);
      this.g.fume.engine(s.x, s.y, s.z, 0, 0, 0.3);
      if (!gone) continue;
      this.g.world.scene.remove(s.mesh);
      this.shells.splice(this.shells.indexOf(s), 1);
      this.boom(s.x, s.z, s.by);
    }
  }

  /** Fires; returns where to, for those who only watch. */
  fire(): { x: number; z: number; a: number } | null {
    const g = this.g, c = g.car;
    if (this.wait > 0) return null;
    this.wait = RELOAD;
    const m = this.aim(), a = c.heading + this.yaw, a1 = m ? Math.atan2(m.x - c.x, m.z - c.z) : a;
    if (g.carMesh.gun) g.carMesh.gun.barrel.position.z = 0.5;
    c.jolt(0.8);
    c.v -= Math.cos(this.yaw) * 1.1;
    this.shoot(c.x, c.z, a1, 0, m ? Math.hypot(m.x - c.x, m.z - c.z) + 2 : REACH);
    vibrate([50, 30, 90]);
    g.jar(0.55);
    return { x: c.x, z: c.z, a: a1 };
  }
  /** A shot of anybody's. */
  shoot(x: number, z: number, a: number, by: number, far = REACH): void {
    const g = this.g, sx = x + Math.sin(a) * 4.4, sz = z + Math.cos(a) * 4.4, d = Math.hypot(sx - g.car.x, sz - g.car.z), near = 26 / (26 + d);
    g.fume.flash(sx, 1.75, sz, 1.5);
    for (let i = 0; i < 5; i++) g.fume.steam(sx, 1.7, sz, 2);
    sfx.boom(0.85 * near);
    const mesh = new THREE.Mesh(geo, fire);
    mesh.position.set(sx, 1.65, sz);
    g.world.scene.add(mesh);
    this.shells.push({ x: sx, z: sz, y: 1.55, vx: Math.sin(a) * SPEED, vz: Math.cos(a) * SPEED, left: Math.max(4, far - 4), mesh, by });
  }

  boom(x: number, z: number, by: number): void {
    const g = this.g, f = g.fume, d = Math.hypot(x - g.car.x, z - g.car.z);
    f.flash(x, 1, z, 5);
    for (let i = 0; i < 9; i++) f.engine(x + (Math.random() - 0.5) * 3, 0.6 + Math.random() * 1.4, z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7, 0.55 + Math.random() * 0.45);
    f.sparks(x, 0.7, z, 0, 0, 0, 0, 22);
    f.shards(x, 0.7, z, 0, 0, 0, 0, 1, 0x333333);
    sfx.boom(20 / (20 + d));
    g.jar(Math.min(0.8, 12 / (12 + d)));
    if (this.arena) { this.arena.boom(x, z, by); return; }
    for (const c of g.traffic.cars) {
      const dx = c.x - x, dz = c.z - z, q = Math.hypot(dx, dz) || 1;
      if (q < BLAST && !c.flat) this.wreck(c, (dx / q) * 8, (dz / q) * 8);
    }
    this.count += this.gang.struck(x, z, BLAST);
    for (const u of g.services.units) if (u.kind === 'police' && !u.run.out && Math.hypot(u.x - x, u.z - z) < BLAST) { hurtCar(g, g.services, u, 200); this.count++; }
    for (const p of g.peds.list) if (Math.hypot(p.x - x, p.z - z) < 26 && p.state === 'walk') g.peds.watch(p, 'fright', 2.5);
  }

  /** The tracks go over it. */
  crush(c: AiCar): void {
    if (c.flat) return;
    const g = this.g;
    this.wreck(c, 0, 0);
    g.jar(0.5);
    sfx.tin(1); crashSound(0.9, 0);
    g.fume.shards(c.x, 0.6, c.z, 0, 0, 0, 0, 0.8, 0xc0c4c8);
    if (this.crushT <= 0) { this.crushT = 0.9; vibrate(80); }
  }
  private wreck(c: AiCar, vx: number, vz: number): void {
    const g = this.g;
    this.gang.jumpOut(c);
    g.traffic.squash(c, vx, vz);
    this.count++;
    if (g.cool('tankword', 1.6)) g.hud.bubble(c.x, 2.4, c.z, t('tk.say.' + (1 + Math.floor(Math.random() * 8))), 3000, 'b-angry');
  }
  clear(): void { for (const s of this.shells) this.g.world.scene.remove(s.mesh); this.shells.length = 0; }
}
