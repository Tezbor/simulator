// People with a part to play in a scene, in the street or in a room, and the camera that films them talking.
import * as THREE from 'three';
import { animatePerson, buildPerson, lookTo, type Person, type PersonLook, type Pose } from '../engine/people';

/** Where a scene plays: the city, or a room of its own. */
export interface Place {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** `y`: how high the one who asks is, where floors lie above each other */
  ground(x: number, z: number, y?: number): number;
  /** more than 1 is closer */
  zoom(k: number): void;
  /** everybody who might stand in the way of the camera */
  readonly actors?: Actor[];
}

const turnTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Whoever sits with his feet on the floor is lifted by this much: the seats of all chairs and sofas are half a metre high. */
export const SEAT = 0.02;

export class Actor {
  p: Person;
  /** standing or sitting on something else than the ground: `SEAT` on a chair or a sofa */
  lift = 0;
  pose: Pose = 'idle';
  private way: { x: number; z: number }[] = [];
  private speed = 0;
  private gait: Pose = 'idle';
  private there: (() => void) | null = null;
  private want: number;
  /** keeps looking at this one */
  eye: { x: number; z: number; h?: number } | null = null;

  /** films him from here when he speaks, instead of over somebody's shoulder: the eye, what it looks at, zoom */
  shot: [number, number, number, number, number, number, number?] | null = null;
  /** steered by the player, metres a second */
  vx = 0;
  vz = 0;

  constructor(private g: Place, look: PersonLook, public x: number, public z: number, public heading = 0) {
    this.p = buildPerson(look);
    this.want = heading;
    g.scene.add(this.p.group);
    this.update(0);
  }

  /** On foot from point to point; resolves on arrival. */
  walk(to: { x: number; z: number } | { x: number; z: number }[], speed = 1.7, gait: Pose = 'idle'): Promise<void> {
    this.there?.();
    this.way = Array.isArray(to) ? to.slice() : [to];
    this.speed = speed; this.gait = gait;
    return new Promise((r) => { this.there = () => { this.there = null; r(); }; });
  }
  /** On another storey: from there he finds the floor under his feet. */
  level(y: number): this { this.p.group.position.y = y + this.lift; this.update(0); return this; }
  get walking(): boolean { return this.way.length > 0; }
  /** There at once. */
  arrive(): void { const q = this.way.pop(); if (!q) return; this.x = q.x; this.z = q.z; this.way.length = 0; this.there?.(); }

  face(x: number, z: number, now = false): void {
    this.want = Math.atan2(x - this.x, z - this.z);
    if (now) this.heading = this.want;
  }

  /** Another set of clothes, or another light on the camera: the same person otherwise. */
  dress(look: PersonLook): void {
    this.g.scene.remove(this.p.group);
    this.p = buildPerson(look);
    this.g.scene.add(this.p.group);
    this.update(0);
  }

  update(dt: number): void {
    let v = 0;
    const q = this.way[0];
    if (q) {
      const dx = q.x - this.x, dz = q.z - this.z, d = Math.hypot(dx, dz), step = this.speed * dt;
      if (d <= step + 0.04) { this.x = q.x; this.z = q.z; this.way.shift(); if (!this.way.length) this.there?.(); }
      else { this.x += (dx / d) * step; this.z += (dz / d) * step; v = this.speed; this.want = Math.atan2(dx, dz); }
    } else if (this.vx || this.vz) {
      this.x += this.vx * dt; this.z += this.vz * dt;
      v = Math.hypot(this.vx, this.vz);
      this.want = Math.atan2(this.vx, this.vz);
    }
    this.heading += turnTo(this.heading, this.want) * Math.min(1, dt * 9);
    const g = this.p.group;
    g.position.set(this.x, this.g.ground(this.x, this.z, g.position.y - this.lift) + this.lift, this.z);
    g.rotation.y = this.heading;
    // whoever carries something goes on carrying it
    this.p.pose = v > 0 && this.pose !== 'carry' ? this.gait : this.pose;
    if (this.eye) lookTo(this.p, this.eye.x, (this.eye.h ?? 1.62) + g.position.y, this.eye.z, 0.3);
    if (dt > 0) animatePerson(this.p, dt, v);
  }

  remove(): void { this.way.length = 0; this.g.scene.remove(this.p.group); }
}

interface Spot { x: number; z: number }

/** Cuts between the people of a conversation, a little closer with every second. */
export class Shots {
  private at = new THREE.Vector3();
  private to = new THREE.Vector3();
  private push = 0;
  private t = 0;
  private near = 1;
  private base = 0;
  private after: Spot | null = null;
  /** these two belong in the picture, whatever happens */
  private keep: Spot[] = [];
  private hid: Actor[] = [];

  constructor(private g: Place) {}

  /** Whoever stands between the camera and the one it looks at steps out of the picture. */
  private clear(): void {
    const cam = this.g.camera.position, dx = this.to.x - cam.x, dz = this.to.z - cam.z, len = Math.hypot(dx, dz) || 1;
    this.show();
    for (const a of this.g.actors ?? []) {
      if (this.keep.includes(a)) continue;
      const ax = a.x - cam.x, az = a.z - cam.z, along = (ax * dx + az * dz) / len, aside = Math.abs(ax * dz - az * dx) / len;
      if (along > -0.1 && along < Math.min(1.5, len - 0.45) && aside < 0.2 + along * 0.14) { a.p.group.visible = false; this.hid.push(a); }
    }
  }
  /** Everybody is back. */
  show(): void { for (const a of this.hid) a.p.group.visible = true; this.hid.length = 0; }

  private ground(p: Spot): number { return this.g.ground(p.x, p.z, p instanceof Actor ? p.p.group.position.y - p.lift : 0); }

  /** Over the listener's shoulder into the speaker's face. `side` 1 films past the listener's right ear. */
  over(who: Spot, by: Spot, side = 1, tall = 1.62): void {
    const dx = who.x - by.x, dz = who.z - by.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d, tallView = this.g.camera.aspect < 0.8;
    const back = tallView ? 0.95 : 0.62, off = (tallView ? 0.4 : 0.5) * side;
    this.at.set(by.x - fx * back - fz * off, this.ground(by) + 1.74, by.z - fz * back + fx * off);
    this.to.set(who.x + fz * 0.12 * side, this.ground(who) + tall - (tallView ? 0.3 : 0.12), who.z - fx * 0.12 * side);
    this.start(tallView ? 1.15 : 1.35, 0.05);
    this.keep = [who, by];
  }

  /** Both of them from the side. */
  two(a: Spot, b: Spot, side = 1, far = 0): void {
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
    const r = (this.g.camera.aspect < 0.8 ? 3.7 : 2.7) + d * 0.5 + far;
    this.at.set(mx - (dz / d) * r * side + (dx / d) * 0.6, this.ground(a) + 1.75 + far * 0.12, mz + (dx / d) * r * side + (dz / d) * 0.6);
    this.to.set(mx, this.ground(a) + 1.18, mz);
    this.start(1.1, 0.1);
    this.keep = [a, b];
  }

  /** From one free point to another. */
  from(x: number, y: number, z: number, tx: number, ty: number, tz: number, zoom = 1): void {
    this.at.set(x, y, z); this.to.set(tx, ty, tz); this.start(zoom, 0.08);
  }
  /** Keep the camera where it is and turn it after somebody. */
  follow(p: Spot | null): void { this.after = p; }

  private start(zoom: number, push: number): void { this.after = null; this.keep = []; this.near = zoom; this.push = push; this.base = this.t; }

  update(dt: number): void {
    this.t += dt;
    if (this.after) this.to.set(this.after.x, this.ground(this.after) + 1.1, this.after.z);
    const cam = this.g.camera, k = Math.min(1.2, (this.t - this.base) * 0.12) * this.push, sway = 0.012;
    cam.position.copy(this.at).lerp(this.to, k);
    cam.position.x += Math.sin(this.t * 0.9) * sway; cam.position.y += Math.sin(this.t * 1.3 + 1) * sway;
    cam.lookAt(this.to);
    this.g.zoom(this.near);
    if (this.g.actors) { if (this.after) this.show(); else this.clear(); }
  }
}
