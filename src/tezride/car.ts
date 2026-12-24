// The engine's Vehicle is tuned for city streets. The highway needs a calmer car: pedals that
// come in progressively, steering that cannot throw passengers about at 100 km/h, slopes, and a
// light hand that keeps the car pointing along the road when the driver lets go.
import { Vehicle, type DriveInput, type VehicleSpec } from '../engine/vehicle';
import type { TzCar } from './config';

const BRAKE = 11;
/** share of full braking an ordinary press gives */
const GENTLE = 0.4;
/** the most sideways push full lock may give at speed, m/s² */
const LOCK_LAT = 5.4;

export function specOf(car: TzCar): VehicleSpec {
  return { len: car.len, wid: car.wid, wheelbase: car.len * 0.58, top: car.top / 3.6, accel: car.accel, grip: car.grip };
}

export class RoadCar extends Vehicle {
  /** slope under the wheels: metres up per metre forward */
  grade = 0;
  /** yaw the road-following assist adds, rad/s */
  assist = 0;
  /** what the pedals are doing after smoothing, 0–1 */
  thr = 0;
  brk = 0;
  /** set by the game when the car must stop short: the brake pedal then gives everything */
  panic = false;
  /** what passengers feel, m/s² (smoothed) */
  feelLong = 0;
  feelLat = 0;
  private brakeHeld = 0;
  private reverseArmed = false;

  constructor(spec: VehicleSpec) {
    super(spec);
  }

  override step(dt: number, inp: DriveInput): void {
    const s = this.spec;
    const gas = inp.throttle > 0.02;
    const brake = inp.brake > 0.02;
    const v = this.v;

    this.thr += ((gas ? 1 : 0) - this.thr) * Math.min(1, dt * (gas ? 3.2 : 9));
    if (brake) {
      if (this.brakeHeld === 0) this.reverseArmed = Math.abs(v) < 0.3 && !gas;
      this.brakeHeld += dt;
    } else {
      this.brakeHeld = 0;
      this.reverseArmed = false;
    }
    // The pedal brakes gently however long it is held. It bites hard only when something is
    // close ahead (`panic`), which is what passengers feel as late braking.
    let press = 0;
    if (brake) press = Math.min(1, this.brakeHeld / 0.3) * (this.panic ? 1 : GENTLE);
    if (inp.handbrake) press = 1;
    this.brk += (press - this.brk) * Math.min(1, dt * (press > this.brk ? 7 : 12));
    const bt = this.brk;

    const top = s.top * (0.55 + 0.45 * this.powerK);
    let a = 0;
    if (this.thr > 0.02) {
      if (v < -0.3) a += BRAKE * 0.5 * this.thr;
      else a += s.accel * this.powerK * this.thr * Math.max(0, 1 - Math.pow(Math.max(0, v) / top, 2));
    }
    if (bt > 0) {
      if (v > 0.3) a -= BRAKE * bt;
      else if (!gas && this.reverseArmed) a -= 1.8 * Math.max(0, 1 - Math.abs(Math.min(0, v)) / 4.5);
    }
    if (Math.abs(v) > 0.05) a -= Math.sign(v) * (0.22 + 0.0006 * v * v + (!gas && !brake ? 0.5 : 0));
    if (Math.abs(v) > 0.3 || gas) a -= 9.81 * this.grade * 0.55;

    let nv = v + a * dt;
    if (v > 0 && nv < 0 && !this.reverseArmed) nv = 0;
    if (v < 0 && nv > 0 && !gas) nv = 0;
    if (Math.abs(nv) < 0.12 && !gas && !(brake && this.reverseArmed)) nv = 0;
    this.accelNow = (nv - v) / Math.max(dt, 1e-4);
    this.v = nv;

    const speed = Math.abs(nv);
    const geo = 0.55 / (1 + Math.pow(speed / 9, 1.3));
    const lat = Math.atan((LOCK_LAT * s.wheelbase) / Math.max(1, speed * speed));
    const want = -inp.steer * Math.min(geo, lat);
    this.steerAngle += (want - this.steerAngle) * Math.min(1, dt * 9);
    let yaw = (nv / s.wheelbase) * Math.tan(this.steerAngle) + this.assist;
    const grip = s.grip * this.gripK;
    const side = Math.abs(yaw * nv);
    let slide = 0;
    if (side > grip && speed > 1) {
      slide = Math.min(1, (side - grip) / grip);
      yaw *= grip / side;
    }
    if (inp.handbrake && speed > 6) slide = Math.max(slide, 0.5);
    this.slide += (slide - this.slide) * Math.min(1, dt * 8);
    this.yawRate = yaw;
    this.latNow = yaw * nv;
    this.heading += yaw * dt;
    this.x += this.fx * nv * dt;
    this.z += this.fz * nv * dt;
    this.wheelSpin += (nv * dt) / 0.3;

    const k = Math.min(1, dt * 7);
    this.feelLong += (this.accelNow - this.feelLong) * k;
    this.feelLat += (this.latNow - this.feelLat) * k;
  }

  stop(): void {
    this.v = 0;
    this.thr = 0;
    this.brk = 0;
    this.feelLong = 0;
    this.feelLat = 0;
    this.assist = 0;
  }
}
