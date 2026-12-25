// Arcade car physics: a bicycle model with a grip limit, so corners must be slowed for.
// Heading 0 faces +z (south); a larger heading turns the car to its left.
import type * as THREE from 'three';
import type { CarMesh } from './cars';
import { pushOut, type Push, type Solid } from './solid';

export interface DriveInput {
  /** −1 full left … +1 full right */
  steer: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
}

export interface VehicleSpec {
  len: number;
  wid: number;
  wheelbase: number;
  /** m/s */
  top: number;
  accel: number;
  grip: number;
}

export interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface Disc {
  x: number;
  z: number;
  r: number;
}

export interface Hit {
  /** closing speed along the contact normal, m/s */
  impact: number;
  nx: number;
  nz: number;
  index: number;
}

const BRAKE = 11.5;

const wall: Push = { nx: 0, nz: 0, pen: 0 };

export class Vehicle {
  x = 0;
  z = 0;
  y = 0;
  heading = 0;
  v = 0;
  steerAngle = 0;
  yawRate = 0;
  /** how hard the tyres are sliding, 0–1: drives the squeal and the smoke */
  slide = 0;
  accelNow = 0;
  latNow = 0;
  wheelSpin = 0;
  /** multiplies grip and power: tiredness, damage, a wet road */
  gripK = 1;
  powerK = 1;
  private stopping = false;
  radius: number;
  private offs: number[];

  constructor(public spec: VehicleSpec) {
    this.radius = spec.wid / 2 + 0.06;
    this.offs = [spec.len * 0.31, 0, -spec.len * 0.31];
  }

  get fx(): number {
    return Math.sin(this.heading);
  }

  get fz(): number {
    return Math.cos(this.heading);
  }

  get kmh(): number {
    return Math.abs(this.v) * 3.6;
  }

  place(x: number, z: number, heading: number): void {
    this.x = x;
    this.z = z;
    this.heading = heading;
    this.v = 0;
    this.yawRate = 0;
  }

  step(dt: number, inp: DriveInput): void {
    const s = this.spec;
    const top = s.top * (0.55 + 0.45 * this.powerK);
    let a = 0;
    const v = this.v;
    if (inp.throttle > 0.02) {
      if (v < -0.4) a += BRAKE * inp.throttle; // rolling backwards: the pedal brakes first
      else a += s.accel * this.powerK * inp.throttle * Math.max(0, 1 - Math.pow(Math.max(0, v) / top, 1.7));
    }
    // The brake pedal doubles as reverse, but only when pressed again after the car has stopped:
    // holding it at a red light must not send the car backwards.
    if (inp.brake > 0.02) {
      if (v > 0.35) { a -= BRAKE * inp.brake; this.stopping = true; }
      else if (this.stopping) { if (v > 0) a -= BRAKE * inp.brake; }
      else if (inp.throttle < 0.02) a -= s.accel * 0.7 * inp.brake * Math.max(0, 1 - Math.abs(Math.min(0, v)) / 7.5); // reverse
    } else this.stopping = false;
    // rolling resistance and air
    if (Math.abs(v) > 0.05) a -= Math.sign(v) * (0.35 + 0.012 * v * v * 0.35 + (inp.throttle < 0.02 && inp.brake < 0.02 ? 0.5 : 0));
    if (inp.handbrake && Math.abs(v) > 0.1) a -= Math.sign(v) * 8.5;

    let nv = v + a * dt;
    // do not let friction or the brake push the car through zero
    if (v > 0 && nv < 0 && inp.brake > 0.02 && (v > 0.35 || this.stopping)) nv = 0;
    if (Math.abs(nv) < 0.06 && inp.throttle < 0.02 && inp.brake < 0.02) nv = 0;
    if (inp.handbrake && Math.sign(nv) !== Math.sign(v) && v !== 0) nv = 0;
    this.accelNow = (nv - v) / Math.max(dt, 1e-4);
    this.v = nv;

    // steering: less lock at speed, and never more sideways force than the tyres can give
    const speed = Math.abs(this.v);
    const maxLock = 0.62 / (1 + Math.pow(speed / 9, 1.4));
    const want = -inp.steer * maxLock;
    this.steerAngle += (want - this.steerAngle) * Math.min(1, dt * 12);
    let yaw = (this.v / s.wheelbase) * Math.tan(this.steerAngle);
    const grip = s.grip * this.gripK * (inp.handbrake ? 0.62 : 1);
    const lat = Math.abs(yaw * this.v);
    let slide = 0;
    if (lat > grip && speed > 1) {
      slide = Math.min(1, (lat - grip) / grip);
      yaw *= grip / lat;
    }
    if (inp.handbrake && speed > 6) slide = Math.max(slide, 0.6);
    if (inp.brake > 0.8 && speed > 14) slide = Math.max(slide, 0.25);
    this.slide += (slide - this.slide) * Math.min(1, dt * 8);
    this.yawRate = yaw;
    this.latNow = yaw * this.v;
    this.heading += yaw * dt;
    this.x += this.fx * this.v * dt;
    this.z += this.fz * this.v * dt;
    this.wheelSpin += (this.v * dt) / 0.3;
  }

  discs(out: Disc[]): Disc[] {
    for (let i = 0; i < 3; i++) {
      const o = this.offs[i];
      const d = out[i] ?? (out[i] = { x: 0, z: 0, r: 0 });
      d.x = this.x + this.fx * o;
      d.z = this.z + this.fz * o;
      d.r = this.radius;
    }
    out.length = 3;
    return out;
  }

  private push(i: number, nx: number, nz: number, pen: number): number {
    // closing speed along the normal before the push
    const vn = (this.fx * nx + this.fz * nz) * this.v;
    this.x += nx * pen;
    this.z += nz * pen;
    // a hit near the nose or the tail also turns the car
    const o = this.offs[i];
    if (o !== 0) {
      const k = (pen / Math.abs(o)) * 0.55 * Math.sign(o);
      const tx = this.fx + nx * k;
      const tz = this.fz + nz * k;
      this.heading = Math.atan2(tx, tz);
    }
    if (vn < 0) {
      // keep what slides along the wall, lose what went into it
      const tx = this.fx * this.v - nx * vn * 1.15;
      const tz = this.fz * this.v - nz * vn * 1.15;
      this.v = (tx * this.fx + tz * this.fz) * 0.92;
      return -vn;
    }
    return 0;
  }

  /** Push the car out of buildings. Returns the hardest impact, if any. */
  hitBoxes(solids: Solid[]): Hit | null {
    let best: Hit | null = null;
    for (let i = 0; i < 3; i++) {
      for (let b = 0; b < solids.length; b++) {
        const o = this.offs[i];
        if (!pushOut(solids[b], this.x + this.fx * o, this.z + this.fz * o, this.radius, wall)) continue;
        const { nx, nz } = wall;
        const impact = this.push(i, nx, nz, wall.pen);
        if (!best || impact > best.impact) best = { impact, nx, nz, index: b };
      }
    }
    return best;
  }

  /** Push the car out of other round things (other cars are three discs each). `ovx/ovz` is their velocity. */
  hitDiscs(discs: Disc[], ovx = 0, ovz = 0): Hit | null {
    let best: Hit | null = null;
    for (let i = 0; i < 3; i++) {
      const o = this.offs[i];
      for (let k = 0; k < discs.length; k++) {
        const c = discs[k];
        const cx = this.x + this.fx * o;
        const cz = this.z + this.fz * o;
        let dx = cx - c.x;
        let dz = cz - c.z;
        const d = Math.hypot(dx, dz);
        const rr = this.radius + c.r;
        if (d >= rr) continue;
        if (d < 1e-4) { dx = -this.fx; dz = -this.fz; } else { dx /= d; dz /= d; }
        // closing speed counts the other car's movement too
        const rel = (this.fx * this.v - ovx) * dx + (this.fz * this.v - ovz) * dz;
        const before = this.v;
        this.push(i, dx, dz, rr - d);
        if (rel >= 0) this.v = before; // it ran into us from behind or the side: our own speed is unchanged
        const impact = Math.max(0, -rel);
        if (!best || impact > best.impact) best = { impact, nx: dx, nz: dz, index: k };
      }
    }
    return best;
  }

  /** Copy the physical state to the 3D model, with body roll and spinning wheels. */
  apply(mesh: CarMesh, dt: number): void {
    mesh.group.position.set(this.x, this.y, this.z);
    mesh.group.rotation.y = this.heading;
    const roll = Math.max(-0.07, Math.min(0.07, this.latNow * 0.0055));
    const pitch = Math.max(-0.045, Math.min(0.045, -this.accelNow * 0.0035));
    const c = mesh.chassis.rotation as THREE.Euler;
    c.z += (roll - c.z) * Math.min(1, dt * 7);
    c.x += (pitch - c.x) * Math.min(1, dt * 7);
    if (mesh.pose) mesh.pose(this.steerAngle, this.wheelSpin, this.wheelSpin);
    else if (mesh.wheels.length === 4) {
      for (let i = 0; i < 4; i++) {
        const w = mesh.wheels[i];
        w.rotation.y = i < 2 ? this.steerAngle : 0;
        w.children[0].rotation.x = this.wheelSpin;
      }
    }
  }
}
