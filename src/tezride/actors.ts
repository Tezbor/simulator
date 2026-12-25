// People and animals in the 3D world, and the speech bubbles that float over them.
import * as THREE from 'three';
import { Builder } from '../engine/geo';
import { animatePerson, buildPerson, type Person, type PersonLook, type Pose as PersonPose } from '../engine/people';
import { h } from '../shared/dom';
import { poseAt, type Path, type Pose } from './path';

// ---- Speech bubbles: DOM elements pinned to points in the world -----------------------------------

interface Bubble {
  el: HTMLElement;
  anchor: THREE.Object3D | null;
  ttl: number;
  lift: number;
}

const _v = new THREE.Vector3();

export class Bubbles {
  private host: HTMLElement;
  private pool: Bubble[] = [];

  constructor(parent: HTMLElement, count = 7) {
    this.host = h('div', { class: 'tz-bubbles' });
    parent.appendChild(this.host);
    for (let i = 0; i < count; i++) {
      const el = h('div', { class: 'tz-bubble hidden' });
      this.host.appendChild(el);
      this.pool.push({ el, anchor: null, ttl: 0, lift: 2.2 });
    }
  }

  /** Put words over someone's head for a few seconds. One bubble per speaker. */
  say(anchor: THREE.Object3D, text: string, seconds = 2.6, cls = '', lift = 2.25): void {
    let b = this.pool.find((x) => x.anchor === anchor) ?? this.pool.find((x) => x.ttl <= 0);
    if (!b) b = this.pool.reduce((a, x) => (x.ttl < a.ttl ? x : a));
    b.anchor = anchor;
    b.ttl = seconds;
    b.lift = lift;
    b.el.textContent = text;
    b.el.className = 'tz-bubble ' + cls;
    b.el.style.opacity = '0';
  }

  clear(): void {
    for (const b of this.pool) {
      b.ttl = 0;
      b.anchor = null;
      b.el.classList.add('hidden');
    }
  }

  update(dt: number, camera: THREE.Camera, w: number, hgt: number): void {
    for (const b of this.pool) {
      if (b.ttl <= 0) continue;
      b.ttl -= dt;
      if (b.ttl <= 0 || !b.anchor || !b.anchor.visible) {
        b.ttl = 0;
        b.anchor = null;
        b.el.classList.add('hidden');
        continue;
      }
      b.anchor.getWorldPosition(_v);
      _v.y += b.lift;
      const dist = _v.distanceTo(camera.position);
      _v.project(camera);
      if (_v.z > 1 || _v.z < -1 || dist > 85 || Math.abs(_v.x) > 1.15) {
        b.el.style.opacity = '0';
        continue;
      }
      const x = (_v.x * 0.5 + 0.5) * w;
      const y = (-_v.y * 0.5 + 0.5) * hgt;
      const k = Math.max(0.7, Math.min(1.1, 18 / dist));
      b.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${k.toFixed(2)})`;
      b.el.style.opacity = b.ttl < 0.3 ? String(b.ttl / 0.3) : '1';
    }
  }

  dispose(): void {
    this.host.remove();
  }
}

// ---- A person who can walk to a point ---------------------------------------------------------------

export class Actor {
  person: Person;
  x = 0;
  y = 0;
  z = 0;
  tx = 0;
  tz = 0;
  speed = 0;
  walking = false;
  private onArrive: (() => void) | null = null;
  scale = 1;
  private scaleTo = 1;
  restPose: PersonPose = 'idle';

  constructor(look: PersonLook, scene: THREE.Object3D, public size = 1) {
    // a small figure is a child: a child's proportions, not a shrunken adult
    this.person = buildPerson(size < 0.8 && look.age === undefined ? { ...look, age: 'child', height: 1.7 } : look);
    if (size !== 1) this.person.group.scale.setScalar(size);
    scene.add(this.person.group);
  }

  /** In the car (hidden) or out of it, at once. */
  setInside(inside: boolean): void {
    this.scale = this.scaleTo = inside ? 0 : 1;
    this.person.group.visible = !inside;
    this.person.group.scale.setScalar(inside ? 0.001 : this.size);
  }

  get obj(): THREE.Object3D {
    return this.person.group;
  }

  place(x: number, y: number, z: number, facing?: number): void {
    this.x = x;
    this.y = y;
    this.z = z;
    this.walking = false;
    this.person.group.position.set(x, y, z);
    if (facing !== undefined) this.person.group.rotation.y = facing;
  }

  /** Stand on the road at `s`, `d` metres left of the centre line. */
  placeOn(path: Path, s: number, d: number, lift = 0, facing?: number): void {
    const o = poseAt(path, s, d, TMP);
    this.place(o.x, o.y + lift, o.z, facing);
  }

  face(x: number, z: number): void {
    this.person.group.rotation.y = Math.atan2(x - this.x, z - this.z);
  }

  walkTo(x: number, z: number, speed = 1.5, onArrive?: () => void, y?: number): void {
    this.tx = x;
    this.tz = z;
    this.speed = speed;
    this.walking = true;
    this.onArrive = onArrive ?? null;
    if (y !== undefined) this.y = y;
  }

  pose(p: PersonPose): void {
    this.restPose = p;
    this.person.pose = p;
  }

  /** Shrink away (into the car) or grow back (out of it). */
  vanish(out: boolean): void {
    this.scaleTo = out ? 0 : 1;
    if (!out) this.person.group.visible = true;
  }

  update(dt: number): void {
    const g = this.person.group;
    if (!g.visible) return;
    let sp = 0;
    if (this.walking) {
      const dx = this.tx - this.x;
      const dz = this.tz - this.z;
      const dist = Math.hypot(dx, dz);
      const stepLen = this.speed * dt;
      if (dist <= stepLen + 0.02) {
        this.x = this.tx;
        this.z = this.tz;
        this.walking = false;
        const cb = this.onArrive;
        this.onArrive = null;
        cb?.();
      } else {
        this.x += (dx / dist) * stepLen;
        this.z += (dz / dist) * stepLen;
        g.rotation.y = Math.atan2(dx, dz);
        sp = this.speed;
      }
      g.position.set(this.x, this.y, this.z);
    }
    if (this.scale !== this.scaleTo) {
      const d = this.scaleTo - this.scale;
      this.scale += Math.sign(d) * Math.min(Math.abs(d), dt * 5);
      g.scale.setScalar(Math.max(0.001, this.scale * this.size));
      if (this.scale <= 0.001) g.visible = false;
    }
    this.person.pose = this.walking ? (this.restPose === 'carry' ? 'carry' : 'walk') : this.restPose;
    animatePerson(this.person, dt, sp);
  }

  dispose(): void {
    this.person.group.removeFromParent();
  }
}

const TMP: Pose = { x: 0, y: 0, z: 0, h: 0, g: 0 };

// ---- A flock of sheep crossing the road -------------------------------------------------------------

export class Flock {
  mesh: THREE.InstancedMesh;
  /** seconds since the flock set off, −1 while it waits in the field */
  time = -1;
  readonly duration = 9.5;
  private geo: THREE.BufferGeometry;
  private mat: THREE.MeshStandardMaterial;
  private off: { a: number; l: number; ph: number }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private pos = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private pose: Pose = { x: 0, y: 0, z: 0, h: 0, g: 0 };

  constructor(scene: THREE.Object3D, private path: Path, public s: number, rnd: () => number, count = 13) {
    const b = new Builder();
    b.box(-0.28, 0.32, -0.48, 0.28, 0.82, 0.42, 0xf1ede2, { bottom: true });
    b.box(-0.15, 0.55, 0.42, 0.15, 0.9, 0.72, 0x2b2622, { bottom: true });
    for (const [x, z] of [[-0.2, -0.36], [0.2, -0.36], [-0.2, 0.3], [0.2, 0.3]]) b.box(x - 0.06, 0, z - 0.06, x + 0.06, 0.34, z + 0.06, 0x2b2622);
    this.geo = b.build();
    this.mat = new THREE.MeshStandardMaterial({ roughness: 0.88, vertexColors: true });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, count);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < count; i++) this.off.push({ a: (rnd() - 0.5) * 9, l: (rnd() - 0.5) * 10, ph: rnd() * 6 });
    scene.add(this.mesh);
    this.layout(0);
  }

  /** The middle of the flock, metres left of the centre line (it crosses from the right). */
  get centre(): number {
    const k = this.time < 0 ? 0 : Math.min(1, this.time / this.duration);
    return -17 + k * 34;
  }

  /** True while animals are on the asphalt. */
  get onRoad(): boolean {
    return this.time >= 0 && this.time < this.duration && this.centre > -12 && this.centre < 12;
  }

  start(): void {
    if (this.time < 0) this.time = 0;
  }

  update(dt: number): void {
    if (this.time >= 0 && this.time < this.duration + 1) {
      this.time += dt;
      this.layout(this.time);
    }
  }

  private layout(time: number): void {
    const c = this.centre;
    for (let i = 0; i < this.off.length; i++) {
      const o = this.off[i];
      const moving = this.time >= 0 && this.time < this.duration;
      const o2 = poseAt(this.path, this.s + o.a, c + o.l, this.pose);
      const hop = moving ? Math.abs(Math.sin(time * 7 + o.ph)) * 0.09 : 0;
      this.pos.set(o2.x, o2.y + hop - (Math.abs(c + o.l) > 6.5 ? 0.3 : 0), o2.z);
      // they walk towards the left of the road
      this.e.set(0, o2.h + Math.PI / 2 + Math.sin(o.ph + time) * 0.3, 0);
      this.q.setFromEuler(this.e);
      this.m.compose(this.pos, this.q, this.one);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.geo.dispose();
    this.mat.dispose();
  }
}
