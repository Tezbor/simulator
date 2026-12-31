// How the player's car really moves: weight on two axles, tyres that grip and let go, an engine
// with gears, brakes with or without ABS, and crashes that push and spin.
// Axes: heading 0 faces +z, a larger heading turns left. In the car: vx forwards, vy to the left.
import type * as THREE from 'three';
import type { CarMesh } from './cars';
import { pushOut, type Push, type Solid } from './solid';
import { Vehicle, type DriveInput, type Hit, type VehicleSpec } from './vehicle';

export interface Drive {
  /** kg with the driver */
  mass: number;
  hp: number;
  nm: number;
  /** revs of the most power and of the most torque */
  pr: number;
  tr: number;
  idle: number;
  redline: number;
  cyl: 0 | 3 | 4 | 6 | 8;
  /** km/h at the red line in each gear; electric cars have one */
  reach: number[];
  wheels: 'F' | 'R' | 'A';
  box: 'manual' | 'auto' | 'dct' | 'single';
  /** air drag: coefficient × front area */
  cda: number;
  /** share of the weight on the front wheels, height of the centre of gravity */
  front: number;
  high: number;
  mu: number;
  turbo?: boolean;
  /** ABS, traction and stability control */
  modern: boolean;
  /** electric: m/s² off the line */
  shove?: number;
  /** 0–1: how far, and for how long, it can be thrown sideways and held there with the throttle; small cars simply slide */
  drift?: number;
  /** four driven wheels: the front ones' share of the push */
  split?: number;
}

const R5 = [44, 77, 118, 163, 208], R6 = [40, 62, 95, 125, 180, 243];
const R8 = [41, 66, 97, 129, 167, 203, 247, 318], S8 = [59, 92, 137, 171, 224, 278, 330, 395], G9 = [53, 83, 118, 164, 219, 253, 293, 343, 411];
const D = (mass: number, hp: number, nm: number, pr: number, tr: number, redline: number, cyl: Drive['cyl'], reach: number[], wheels: Drive['wheels'], box: Drive['box'], cda: number, more: Partial<Drive> = {}): Drive =>
  ({ mass, hp, nm, pr, tr, idle: cyl === 3 ? 880 : cyl === 8 ? 670 : 780, redline, cyl, reach, wheels, box, cda, front: 0.6, high: 0.52, mu: 1.02, modern: true, ...more });

/** Weight, power and gearing of the cars, close to the real ones. The weakest get a little help: a game should not crawl. */
export const DRIVES: Record<string, Drive> = {
  // the long lorry: slow off the line, and nothing stops it quickly
  rig: D(9200, 460, 2300, 1800, 1100, 2300, 6, [16, 26, 38, 54, 74, 98], 'R', 'auto', 5.2, { turbo: true, front: 0.52, high: 0.62, mu: 0.92, idle: 600 }),
  spark: D(1090, 96, 128, 6400, 4200, 6500, 4, [48, 90, 138, 190], 'F', 'auto', 0.62, { high: 0.54 }),
  matiz: D(860, 74, 92, 5900, 3400, 6250, 3, [38, 66, 101, 140, 179], 'F', 'manual', 0.65, { modern: false, mu: 0.94, high: 0.55 }),
  tico: D(740, 62, 82, 5500, 2500, 5650, 3, [38, 66, 101, 140, 179], 'F', 'manual', 0.54, { modern: false, mu: 0.92 }),
  damas: D(960, 70, 104, 5000, 3000, 5650, 3, [31, 53, 79, 116, 136], 'R', 'manual', 1.08, { modern: false, mu: 0.88, front: 0.5, high: 0.74 }),
  nexia: D(1090, 109, 150, 5800, 4000, 6250, 4, R5, 'F', 'manual', 0.65, { modern: false, mu: 0.96 }),
  // from here up the ladder every car is clearly more of a car than the one before: that is what the money is for
  cobalt: D(1290, 134, 174, 5900, 3600, 6500, 4, [47, 72, 110, 146, 212, 285], 'F', 'auto', 0.64, { mu: 1.04, drift: 0.15 }),
  gentra: D(1300, 162, 214, 5900, 3600, 6600, 4, [46, 74, 110, 150, 218, 290], 'F', 'auto', 0.64, { mu: 1.07, drift: 0.3 }),
  onix: D(1170, 132, 190, 5500, 2000, 6000, 3, [50, 77, 118, 155, 224, 301], 'F', 'auto', 0.65, { turbo: true }),
  tracker: D(1320, 132, 190, 5500, 2000, 6000, 3, [54, 83, 127, 166, 241, 324], 'F', 'auto', 0.78, { turbo: true, high: 0.6 }),
  malibu: D(1550, 253, 353, 5300, 2000, 6000, 4, [52, 91, 139, 192, 245, 307], 'F', 'auto', 0.64, { turbo: true, mu: 1.05 }),
  camry: D(1620, 200, 243, 6600, 5000, 6800, 4, [58, 94, 147, 191, 233, 274, 336, 395], 'F', 'auto', 0.64, { mu: 1.04 }),
  tiggo7: D(1610, 147, 210, 5500, 2200, 6250, 4, R6, 'F', 'dct', 0.83, { turbo: true, high: 0.62 }),
  jolion: D(1510, 143, 210, 5600, 2400, 6250, 4, [42, 70, 108, 148, 182, 221, 270], 'F', 'dct', 0.79, { turbo: true, high: 0.6 }),
  univ: D(1470, 188, 300, 5500, 2000, 6250, 4, [42, 70, 108, 148, 182, 221, 270], 'F', 'dct', 0.61, { turbo: true }),
  monjaro: D(1910, 238, 350, 5500, 1800, 6250, 4, R8, 'A', 'auto', 0.82, { turbo: true, high: 0.62, front: 0.57 }),
  gv80: D(2270, 380, 530, 5800, 2000, 6250, 6, [57, 93, 131, 167, 209, 250, 309, 378], 'A', 'auto', 0.94, { turbo: true, high: 0.66, front: 0.53, mu: 1.06 }),
  m5: D(1930, 640, 780, 5700, 1900, 7200, 8, S8, 'A', 'auto', 0.76, { turbo: true, front: 0.5, high: 0.46, mu: 1.24, drift: 1, split: 0.24 }),
  equinox: D(1640, 252, 353, 5500, 2500, 6250, 4, R8, 'A', 'auto', 0.78, { turbo: true, high: 0.6, mu: 1.08, drift: 0.3 }),
  tahoe: D(2500, 430, 625, 5600, 4100, 6250, 8, [57, 93, 131, 167, 209, 250, 309, 378], 'A', 'auto', 0.98, { high: 0.66, front: 0.5, mu: 1.12, drift: 0.62, split: 0.34 }),
  f1: D(810, 960, 760, 11000, 8500, 12500, 8, [92, 136, 178, 220, 262, 304, 344, 384], 'R', 'dct', 1.02, { turbo: true, front: 0.46, high: 0.26, mu: 2.05, drift: 0.45 }),
  g63: D(2560, 760, 1080, 6000, 2400, 6500, 8, G9, 'A', 'auto', 1.05, { turbo: true, front: 0.5, high: 0.6, mu: 1.2, drift: 0.9, split: 0.34 }),
  p911: D(1590, 450, 530, 6500, 2400, 7500, 6, [72, 115, 160, 204, 253, 319, 408, 496], 'R', 'dct', 0.62, { turbo: true, front: 0.39, high: 0.46, mu: 1.24 }),
  seagull: D(1310, 75, 135, 1, 1, 12000, 0, [150], 'F', 'single', 0.67, { shove: 3.7 }),
  yuanup: D(1610, 177, 290, 1, 1, 12000, 0, [175], 'F', 'single', 0.76, { shove: 4.6, high: 0.56 }),
  chazor: D(1690, 197, 325, 1, 1, 12000, 0, [195], 'F', 'single', 0.62, { shove: 4.7, high: 0.48 }),
  song: D(1900, 262, 400, 1, 1, 13000, 0, [225], 'A', 'single', 0.74, { shove: 5.4, high: 0.55, mu: 1.09, drift: 0.42, split: 0.45 }),
  zeekr001: D(2410, 544, 686, 1, 1, 14000, 0, [245], 'A', 'single', 0.63, { shove: 7.9, high: 0.46, mu: 1.14, front: 0.49, drift: 0.6, split: 0.38 }),
  li: D(2600, 640, 860, 1, 1, 15000, 0, [262], 'A', 'single', 0.72, { shove: 8.8, high: 0.52, mu: 1.17, front: 0.5, drift: 0.72, split: 0.34 }),
  tank: D(16000, 1150, 6400, 2500, 1300, 3000, 8, [20, 36, 54, 76], 'A', 'auto', 2.6, { mu: 1.3, front: 0.5, high: 0.6, split: 0.5 }),
  coach: D(9000, 280, 1100, 2300, 1300, 2600, 6, [16, 30, 48, 72, 100], 'R', 'auto', 4.6, { mu: 0.78, front: 0.38, high: 1.1 }),
};
const ALIAS: Record<string, string> = { lacetti: 'gentra', han: 'zeekr001', labo: 'damas', bus: 'coach', ambulance: 'damas' };
export function driveOf(model: string | undefined): Drive {
  if (model?.startsWith('rig')) return DRIVES.rig;
  return DRIVES[model ?? ''] ?? DRIVES[ALIAS[model ?? ''] ?? 'cobalt'];
}

const G = 9.81;
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
const soft = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Grip against slip: rises to 1 at about 0.17, then falls away to three quarters. */
const grip = (s: number): number => Math.sin(1.45 * Math.atan(11 * s));
const PEAK = 0.17;

/** Anything another car can be pushed as. */
export interface Loose { x: number; z: number; heading: number; len: number; wid: number; mass: number; vx: number; vz: number; w: number }
export interface Bang extends Hit {
  /** where it touched, in the car's own axes (left, forward), and the way it pushes in */
  lx: number; lz: number; dx: number; dz: number;
  /** the same place in the world */
  px: number; pz: number;
  /** how much speed the other body took on */
  gave: number;
}

const wall: Push = { nx: 0, nz: 0, pen: 0 };

export class Car extends Vehicle {
  d: Drive;
  /** sideways speed, m/s to the left */
  vy = 0;
  /** speed of the tread of the front and the rear wheels, m/s */
  wf = 0;
  wr = 0;
  rpm = 800;
  gear = 1;
  /** how hard the engine pulls, 0–1 */
  load = 0;
  shiftT = 0;
  /** how far past their grip the front and the rear tyres are, 0–1 */
  slipF = 0;
  slipR = 0;
  /** grip of what lies under the wheels */
  surf = 1;
  /** kg in the boot */
  cargo = 0;
  /** no air in the tyres */
  flat = false;
  /** ground height under the front and the rear axle */
  yf = 0;
  yr = 0;
  /** set while the brake pedal slows the car */
  braking = false;
  reversing = false;
  boost = 0;
  private last = 0;
  private hold = false;
  private ax = 0;
  private ay = 0;
  private roll = 0;
  private rollV = 0;
  private pitch = 0;
  private pitchV = 0;
  private heave = 0;
  private heaveV = 0;
  private spinF = 0;
  private spinR = 0;
  private dwell = 0;
  private handT = 9;
  /** 0–1: being held in a slide on purpose */
  flow = 0;
  private fx1 = 0;
  private fy1 = 0;

  constructor(spec: VehicleSpec, model?: string) {
    super(spec);
    this.d = driveOf(model);
    this.rpm = this.d.idle;
  }

  override place(x: number, z: number, heading: number): void {
    super.place(x, z, heading);
    this.vy = 0; this.wf = 0; this.wr = 0; this.last = 0; this.ax = 0; this.ay = 0; this.gear = 1; this.shiftT = 0;
    this.slipF = this.slipR = this.slide = 0;
    this.roll = this.rollV = this.pitch = this.pitchV = this.heave = this.heaveV = 0;
  }

  /** km/h over the ground, sideways counted too */
  override get kmh(): number { return Math.hypot(this.v, this.vy) * 3.6; }

  /** World velocity. */
  get wx(): number { return this.v * this.fx + this.vy * this.fz; }
  get wz(): number { return this.v * this.fz - this.vy * this.fx; }
  private setWorld(vx: number, vz: number): void {
    const f = this.fx, c = this.fz;
    this.v = vx * f + vz * c;
    this.vy = vx * c - vz * f;
  }

  private torque(rpm: number): number {
    const d = this.d, tp = (7023.5 * d.hp) / d.pr;
    if (rpm < d.tr) return d.nm * (0.6 + 0.4 * Math.sin((Math.PI / 2) * clamp((rpm - d.idle * 0.5) / (d.tr - d.idle * 0.5), 0, 1)));
    if (rpm < d.pr) return d.nm + (tp - d.nm) * soft(0, 1, (rpm - d.tr) / (d.pr - d.tr));
    return rpm < d.redline ? tp * (1 - (0.1 * (rpm - d.pr)) / (d.redline - d.pr)) : 0;
  }

  /** One axle: works out its push and side force and how fast its wheels turn afterwards. */
  private axle(h: number, u: number, side: number, w: number, load: number, drive: number, brake: number, J: number): number {
    const D0 = Math.max(Math.abs(u), 3);
    const sx = (w - u) / D0, sy = -side / D0, s = Math.max(1e-4, Math.hypot(sx, sy));
    const k = (load * grip(s)) / (s * D0);
    const q = h / J, den = 1 + q * k;
    let n = (w + q * (drive + k * u)) / den;
    if (brake > 0) { const b = (q * brake) / den; n = Math.abs(n) <= b ? 0 : n - Math.sign(n) * b; }
    this.fx1 = k * (n - u);
    this.fy1 = -k * side;
    return n;
  }

  override step(dt: number, inp: DriveInput): void {
    // the game may have set the speed itself (a stop, a scene): the rest of the motion follows
    if (this.v !== this.last) {
      const k = Math.abs(this.last) > 0.05 ? clamp(this.v / this.last, 0, 1) : 0;
      this.vy *= k; this.yawRate *= k; this.wf = this.wr = this.v;
    }
    const d = this.d, single = d.box === 'single';
    let thr = clamp(inp.throttle, 0, 1), brk = clamp(inp.brake, 0, 1);
    // The brake pedal doubles as reverse, but only when pressed again after the car has stopped.
    this.reversing = false;
    if (brk > 0.02) {
      if (this.v > 0.35) this.hold = true;
      else if (!this.hold && thr < 0.02) { this.reversing = true; thr = brk; brk = 0; }
    } else this.hold = false;
    if (thr > 0.02 && !this.reversing && this.v < -0.4) { brk = Math.max(brk, thr); thr = 0; }
    this.braking = brk > 0.05;
    this.handT = inp.handbrake ? 0 : this.handT + dt;

    // ---- steering: less lock at speed, and the wheel follows a slide by itself ----
    const v = Math.hypot(this.v, this.vy), L = this.spec.wheelbase;
    const mu = d.mu * this.gripK * this.surf * (this.flat ? 0.7 : 1);
    const lock = Math.min(0.6, Math.atan((L * mu * G * 0.92) / Math.max(4, v * v)) + 0.085);
    let want = -clamp(inp.steer, -1, 1) * lock;
    const beta = this.v > 3 ? Math.atan2(this.vy, this.v) : 0;
    want += beta * 0.92 * soft(0.07, 0.26, Math.abs(beta));
    want = clamp(want, -0.66, 0.66);
    const back = Math.abs(want) < Math.abs(this.steerAngle) || want * this.steerAngle < 0;
    this.steerAngle += (want - this.steerAngle) * Math.min(1, dt * (back ? 11 : 8.5 - Math.min(3.5, v * 0.13)));

    // ---- gearbox ----
    this.dwell += dt;
    if (this.shiftT > 0) this.shiftT -= dt;
    const front = d.wheels === 'F', tread = front ? this.wf : d.wheels === 'R' ? this.wr : (this.wf + this.wr) / 2;
    const N = d.reach.length;
    if (this.reversing || this.v < -0.3) this.gear = -1;
    else if (this.gear < 1) { this.gear = 1; this.dwell = 0; }
    else if (!single && this.dwell > 0.42 && this.slipR < 0.5) {
      const kmh = Math.max(0, this.v * 3.6), at = (g: number) => (kmh / d.reach[g - 1]) * d.redline;
      const up = d.redline * (0.36 + 0.6 * Math.pow(thr, 1.4));
      const gap = d.box === 'manual' ? 0.26 : d.box === 'auto' ? 0.22 : 0.09;
      if (this.gear < N && at(this.gear) > up) { this.gear++; this.dwell = 0; this.shiftT = gap; }
      else if (this.gear > 1 && at(this.gear - 1) < up * 0.8) { this.gear--; this.dwell = 0; this.shiftT = gap * 0.6; }
    }
    const reach = this.gear > 0 ? d.reach[Math.min(N, this.gear) - 1] : single ? d.reach[0] : d.reach[0] * 0.85;
    const ratio = ((d.redline * Math.PI) / 30) / (reach / 3.6); // engine radians for each metre of road
    const dir = this.gear < 0 ? -1 : 1;
    const wheelRpm = ((Math.max(0, tread * dir) * 3.6) / reach) * d.redline;

    // ---- engine ----
    let push = 0;
    if (single) {
      this.rpm = wheelRpm;
      const top = reach / 3.6, sp = Math.max(0, tread * dir);
      if (thr > 0.02) push = Math.min(d.mass * (d.shove ?? 4), (d.hp * 735.5 * 0.92) / Math.max(1, sp)) * thr * clamp((top - sp) / 2, 0, 1) * (dir < 0 ? 0.4 * clamp((6 - sp) / 2, 0, 1) : 1);
      else push = -Math.min(d.mass * 0.9, d.mass * 0.45 * sp);
      this.load += (thr - this.load) * Math.min(1, dt * 14);
    } else {
      const stall = d.idle + (d.box === 'manual' ? 2100 : 1700) * thr;
      const target = this.gear < 0 || this.gear === 1 ? Math.max(wheelRpm, stall) : Math.max(d.idle, wheelRpm);
      this.rpm += (target - this.rpm) * Math.min(1, dt * (this.shiftT > 0 ? 9 : 16));
      this.boost += ((d.turbo ? clamp((this.rpm - 1200) / 1400, 0, 1) * thr : 1) - this.boost) * Math.min(1, dt * (d.turbo ? 3.2 : 20));
      const cut = this.shiftT > 0 ? (d.box === 'manual' ? 0.05 : 0.45) : 1;
      const full = this.torque(this.rpm) * (0.72 + 0.28 * this.boost);
      const slipGain = d.box === 'auto' && this.gear === 1 ? 1 + 0.35 * clamp(1 - wheelRpm / Math.max(1, this.rpm), 0, 1) : 1;
      const drag = d.nm * (0.05 + (0.13 * this.rpm) / d.redline) * (1 - thr) * (wheelRpm > d.idle * 0.7 ? 1 : 0);
      push = (full * thr * cut * slipGain * 0.9 - drag) * ratio;
      if (wheelRpm > d.redline) push = Math.min(push, 0);
      if (dir < 0) push *= 0.6 * clamp((7.5 - Math.abs(this.v)) / 2, 0, 1);
      this.load += (thr * cut - this.load) * Math.min(1, dt * 18);
    }
    push *= dir * this.powerK;
    // soft tyres eat up the power: about 50 km/h is all that is left
    if (this.flat) push = dir > 0 ? Math.min(push, d.mass * clamp((14.5 - this.v) * 1.2, 0, 3.6)) : push;

    // ---- the road, in small steps ----
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n, m = d.mass + this.cargo;
    const a = L * (1 - d.front), b = L * d.front, I = m * a * b * 1.08;
    // the stronger the car, the more of its push goes to the back when the wheel is turned
    const dr = d.drift ?? 0, into = clamp(-inp.steer, -1, 1);
    const sharef = front ? 1 : d.wheels === 'R' ? 0 : (d.split ?? 0.42) * (1 - 0.7 * dr * Math.abs(into) * thr);
    const inertia = 17 + (single ? 30 : 0.09 * ratio * ratio * (this.shiftT > 0 ? 0.2 : 0.6));
    const Jf = 17 + inertia * sharef, Jr = 17 + inertia * (1 - sharef);
    const cs = Math.cos(this.steerAngle), sn = Math.sin(this.steerAngle);
    const v0 = this.v;
    let sideAcc = 0, sF = 0, sR = 0;
    for (let i = 0; i < n; i++) {
      const move = clamp((m * this.ax * d.high) / L, -m * G * 0.33, m * G * 0.33);
      const Nf = (m * G * b) / L - move, Nr = (m * G * a) / L + move;
      const gf = mu * Nf;
      const gr = mu * 1.05 * Nr;
      const vf = this.vy + a * this.yawRate, vr = this.vy - b * this.yawRate;
      const uf = this.v * cs + vf * sn, lf = -this.v * sn + vf * cs;
      let pf = push * sharef, pr = push * (1 - sharef);
      if (d.modern) {
        // traction control lets a strong car step out a little, a weak one not at all
        const tame = d.hp / d.mass > 0.25 ? 1.12 : 0.93, wild = tame + 0.42 * dr * Math.max(Math.abs(into), this.flow);
        pf = clamp(pf, -gf * tame, gf * tame); pr = clamp(pr, -gr * wild, gr * wild);
      }
      // brakes: two thirds in front; ABS keeps the wheels just this side of locking
      let bf = brk * m * G * 0.78, br = brk * m * G * 0.36;
      if (d.modern) { bf = Math.min(bf, gf * 0.93); br = Math.min(br, gr * 0.88); }
      else { bf = Math.min(bf, gf * 1.12); br = Math.min(br, gr * 0.98); }
      if (inp.handbrake) br = Math.max(br, gr * 1.5);
      this.wf = this.axle(h, uf, lf, this.wf, gf, pf, bf, Jf);
      const Xf = this.fx1, Yf = this.fy1;
      this.wr = this.axle(h, this.v, vr, this.wr, gr, pr, br, Jr);
      const Xr = this.fx1, Yr = this.fy1;
      const sp = Math.hypot(this.v, this.vy);
      // soft tyres hold the car back, and hard above 50 km/h
      const rub = 0.013 * (this.surf < 0.9 ? 3.2 : 1) + (this.flat ? 0.05 + 0.2 * clamp((sp - 13) / 6, 0, 1) : 0);
      const air = 0.6 * d.cda * sp + (sp > 0.05 ? (m * G * rub) / sp : 0);
      const FX = Xf * cs - Yf * sn + Xr - air * this.v;
      const FY = Xf * sn + Yf * cs + Yr - air * this.vy;
      const ax = FX / m, ay = FY / m;
      const r = this.yawRate;
      this.v += (ax + this.vy * r) * h;
      this.vy += (ay - this.v * r) * h;
      this.yawRate += ((a * (Yf * cs + Xf * sn) - b * Yr) / I) * h;
      // held sideways: foot down and the wheel turned into the slide keep the car at an angle; let go of the wheel and it straightens
      const b0 = this.v > 2.5 ? Math.atan2(this.vy, this.v) : 0, off = Math.abs(b0), turn = b0 > 0 ? -1 : 1, pull = into * turn;
      const asks = dr > 0 && thr > 0.25 && sp > 5.5 && off > 0.12 && (pull > 0.3 || this.handT < 0.7);
      this.flow += ((asks ? 1 : 0) - this.flow) * Math.min(1, h * (asks ? 7 : 2.6));
      if (this.flow > 0.05 && off > 0.05) {
        const ang = 0.04 + (0.46 + 0.4 * dr) * Math.max(0, pull) * clamp(1.3 - sp / 42, 0.3, 1), bend = (ay * Math.cos(b0) - ax * Math.sin(b0)) / Math.max(4, sp);
        this.yawRate += (bend + turn * 3.4 * (ang - off) - this.yawRate) * Math.min(1, h * 9 * this.flow * Math.min(1, 0.4 + dr));
      }
      // stability control: takes the edge off a spin the driver did not ask for
      else if (this.handT > 0.9) {
        const lim = Math.min(Math.abs((this.v / L) * Math.tan(this.steerAngle)) * 1.15, (mu * G) / Math.max(1.5, sp)) + 0.22;
        const over = Math.abs(this.yawRate) - lim;
        if (over > 0) this.yawRate -= Math.sign(this.yawRate) * over * Math.min(1, h * (d.modern ? 7 : 2.4));
      }
      this.ax += (ax - this.ax) * Math.min(1, h * 9);
      sideAcc += ay / n;
      const D1 = Math.max(3, Math.abs(uf)), D2 = Math.max(3, Math.abs(this.v));
      sF += Math.hypot(this.wf - uf, lf) / D1 / n; sR += Math.hypot(this.wr - this.v, vr) / D2 / n;
      this.heading += this.yawRate * h;
      this.x += this.wx * h; this.z += this.wz * h;
    }
    // stand still when nothing asks the car to move
    if (thr < 0.02 && Math.abs(this.v) < 0.35 && Math.abs(this.vy) < 0.5) {
      const k = Math.exp(-dt * 12);
      this.v *= k; this.vy *= k; this.yawRate *= k;
      if (Math.abs(this.v) < 0.03) { this.v = 0; this.vy = 0; this.yawRate = 0; this.wf = this.wr = 0; this.ax *= 0.8; }
    }
    const loud = soft(1.2, 4, v);
    this.slipF += (clamp((sF - PEAK * 0.85) / 0.4, 0, 1) * loud - this.slipF) * Math.min(1, dt * 14);
    this.slipR += (clamp((sR - PEAK * 0.85) / 0.4, 0, 1) * loud - this.slipR) * Math.min(1, dt * 14);
    this.slide = Math.max(this.slipF, this.slipR);
    this.accelNow = (this.v - v0) / Math.max(1e-4, dt);
    this.latNow = sideAcc;
    this.ay += (sideAcc - this.ay) * Math.min(1, dt * 16);
    this.wheelSpin += (this.v * dt) / 0.3;
    this.spinF += this.wf * dt; this.spinR += this.wr * dt;
    this.last = this.v;
  }

  /** The hit itself: an impulse at a point, with friction along the wall. Returns the closing speed. */
  private bang(px: number, pz: number, nx: number, nz: number, pen: number, bounce: number, other: Loose | null, out: Bang): number {
    const m = this.d.mass + this.cargo, L = this.spec.wheelbase, I = m * L * L * 0.26;
    const share = other ? clamp(other.mass / (other.mass + m), 0.25, 0.85) : 1;
    this.x += nx * pen * share; this.z += nz * pen * share;
    if (other) { other.x -= nx * pen * (1 - share); other.z -= nz * pen * (1 - share); }
    const rx = px - this.x, rz = pz - this.z;
    let vx = this.wx, vz = this.wz;
    let ux = vx + this.yawRate * rz, uz = vz - this.yawRate * rx;
    let im = 1 / m, ii = 1 / I, ox = 0, oz = 0;
    const om = other ? 1 / other.mass : 0, oi = other ? 1 / (other.mass * other.len * other.len * 0.09) : 0;
    if (other) { ox = px - other.x; oz = pz - other.z; ux -= other.vx + other.w * oz; uz -= other.vz - other.w * ox; }
    const vn = ux * nx + uz * nz;
    out.gave = 0;
    if (vn >= 0) return 0;
    const arm = (qx: number, qz: number, ax: number, az: number): number => ax * qz - az * qx;
    const rn = arm(rx, rz, nx, nz), on = arm(ox, oz, nx, nz);
    const j = (-(1 + bounce) * vn) / (im + rn * rn * ii + om + on * on * oi);
    const tx = -nz, tz = nx, vt = ux * tx + uz * tz, rt = arm(rx, rz, tx, tz), ot = arm(ox, oz, tx, tz);
    const jt = clamp(-vt / (im + rt * rt * ii + om + ot * ot * oi), -0.32 * j, 0.32 * j);
    const JX = nx * j + tx * jt, JZ = nz * j + tz * jt;
    vx += JX * im; vz += JZ * im;
    this.yawRate = clamp(this.yawRate + arm(rx, rz, JX, JZ) * ii, -5, 5);
    this.setWorld(vx, vz);
    this.wf = this.wr = this.v; this.last = this.v;
    if (other) {
      other.vx -= JX * om; other.vz -= JZ * om;
      other.w = clamp(other.w - arm(ox, oz, JX, JZ) * oi, -4, 4);
      out.gave = Math.hypot(JX, JZ) * om;
    }
    // the body jolts on its springs
    const f = this.fx * JX + this.fz * JZ, l = this.fz * JX - this.fx * JZ;
    this.pitchV += clamp((-f / m) * 0.09, -1.4, 1.4); this.rollV += clamp((l / m) * 0.11, -1.6, 1.6); this.heaveV += Math.min(0.9, (j / m) * 0.06);
    return -vn;
  }

  private note(out: Bang, px: number, pz: number, nx: number, nz: number, impact: number, index: number): Bang {
    const rx = px - this.x, rz = pz - this.z, f = this.fx, c = this.fz;
    out.impact = impact; out.nx = nx; out.nz = nz; out.index = index; out.px = px; out.pz = pz;
    out.lx = rx * c - rz * f; out.lz = rx * f + rz * c;
    out.dx = nx * c - nz * f; out.dz = nx * f + nz * c;
    return out;
  }

  private bangA: Bang = { impact: 0, nx: 0, nz: 0, index: 0, lx: 0, lz: 0, dx: 0, dz: 0, px: 0, pz: 0, gave: 0 };
  private bangB: Bang = { ...this.bangA };

  override hitBoxes(solids: Solid[]): Bang | null {
    let best = -1;
    const r = this.radius, o3 = [0.31, 0, -0.31];
    for (let i = 0; i < 3; i++) for (let b = 0; b < solids.length; b++) {
      const o = o3[i] * this.spec.len;
      const cx = this.x + this.fx * o, cz = this.z + this.fz * o;
      if (!pushOut(solids[b], cx, cz, r, wall)) continue;
      const { nx, nz, pen } = wall, px = cx - nx * r, pz = cz - nz * r;
      const hit = this.bang(px, pz, nx, nz, pen, 0.18, null, this.bangB);
      if (hit > best) { best = hit; this.note(this.bangA, px, pz, nx, nz, hit, b); }
    }
    return best < 0 ? null : this.bangA;
  }

  /** Meet another car: both are pushed and turned. */
  hitCar(o: Loose): Bang | null {
    const reach = (o.len + this.spec.len) / 2 + 0.5;
    if ((o.x - this.x) ** 2 + (o.z - this.z) ** 2 > reach * reach) return null;
    const sf = Math.sin(o.heading), cf = Math.cos(o.heading), or = o.wid / 2, r = this.radius - 0.03;
    let pen = 0, nx = 0, nz = 0, px = 0, pz = 0;
    for (let i = -1; i <= 1; i++) for (let k = -2; k <= 2; k++) {
      const p = i * 0.31 * this.spec.len, q = (k / 2) * (o.len / 2 - or);
      const cx = this.x + this.fx * p, cz = this.z + this.fz * p, ox = o.x + sf * q, oz = o.z + cf * q;
      let dx = cx - ox, dz = cz - oz;
      const l = Math.hypot(dx, dz) || 1e-4, deep = r + or - l;
      if (deep <= pen) continue;
      dx /= l; dz /= l;
      pen = deep; nx = dx; nz = dz; px = ox + dx * or; pz = oz + dz * or;
    }
    if (pen <= 0) return null;
    const impact = this.bang(px, pz, nx, nz, Math.min(pen, 0.5), 0.12, o, this.bangB);
    const g = this.bangB.gave;
    this.note(this.bangA, px, pz, nx, nz, impact, 0);
    this.bangA.gave = g;
    return this.bangA;
  }

  /** Moves the car along a path that a film has chosen; body, wheels and engine follow as if it were driven. `lock` 1: the wheels stand still. */
  glide(dt: number, x: number, z: number, heading: number, steer = 0, lock = 0): void {
    if (dt <= 0) return;
    if (Math.hypot(x - this.x, z - this.z) > 4) { this.place(x, z, heading); return; }
    const f = Math.sin(heading), c = Math.cos(heading), wx = (x - this.x) / dt, wz = (z - this.z) / dt, v = wx * f + wz * c, vy = wx * c - wz * f, r = Math.atan2(Math.sin(heading - this.heading), Math.cos(heading - this.heading)) / dt;
    const ax = clamp((v - this.v) / dt - vy * r, -11, 11), ay = clamp((vy - this.vy) / dt + v * r, -11, 11), d = this.d;
    this.ax += (ax - this.ax) * Math.min(1, dt * 9); this.ay += (ay - this.ay) * Math.min(1, dt * 16);
    this.x = x; this.z = z; this.heading = heading; this.v = v; this.vy = vy; this.yawRate = r; this.steerAngle = steer;
    this.wf = this.wr = v * (1 - lock); this.spinF += this.wf * dt; this.spinR += this.wr * dt;
    this.slipF = this.slipR = this.slide = clamp(Math.abs(vy) / 5 + lock * Math.min(1, Math.abs(v) / 4), 0, 1);
    const kmh = Math.abs(v) * 3.6;
    let g = 1;
    while (g < d.reach.length && (kmh / d.reach[g - 1]) * d.redline > d.redline * 0.7) g++;
    this.gear = g; this.rpm = Math.max(d.idle, (kmh / d.reach[g - 1]) * d.redline * (1 - lock)); this.last = v;
  }

  /** Knocked off its line: for a moment nothing keeps it straight. */
  loosen(): void { this.handT = 0; this.flow = 0; }

  /** A kerb or a pothole. */
  jolt(k: number): void { this.heaveV += k; this.pitchV += k * 0.35; }

  override apply(mesh: CarMesh, dt: number): void {
    const L = this.spec.wheelbase;
    // springs: the body leans out of a bend, dips under braking and settles
    const soft1 = this.d.high / 0.52, h = Math.min(dt, 0.033), n = 2, q = h / n;
    for (let i = 0; i < n; i++) {
      this.rollV += ((this.ay * 0.0072 * soft1 - this.roll) * 95 - this.rollV * 9.5) * q; this.roll += this.rollV * q;
      this.pitchV += ((-this.ax * 0.0050 * soft1 - this.pitch) * 85 - this.pitchV * 8.5) * q; this.pitch += this.pitchV * q;
      this.heaveV += (-this.heave * 150 - this.heaveV * 11) * q; this.heave += this.heaveV * q;
    }
    this.roll = clamp(this.roll, -0.13, 0.13); this.pitch = clamp(this.pitch, -0.09, 0.09); this.heave = clamp(this.heave, -0.09, 0.12);
    const slope = Math.atan2(this.yr - this.yf, L);
    this.y = (this.yf + this.yr) / 2;
    mesh.group.position.set(this.x, this.y, this.z);
    mesh.group.rotation.set(slope, this.heading, 0, 'YXZ');
    const c = mesh.chassis.rotation as THREE.Euler;
    c.x = this.pitch; c.z = this.roll;
    mesh.chassis.position.y = this.heave;
    const wr = mesh.dims.wheelR || 0.3;
    if (mesh.pose) mesh.pose(this.steerAngle, this.spinF / wr, this.spinR / wr);
    else if (mesh.wheels.length === 4) for (let i = 0; i < 4; i++) {
      const w = mesh.wheels[i];
      w.rotation.y = i < 2 ? this.steerAngle : 0;
      w.children[0].rotation.x = (i < 2 ? this.spinF : this.spinR) / wr;
    }
  }
}
