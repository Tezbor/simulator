// Other vehicles on the road: slow ones ahead that the driver may pass when it is safe, and a
// stream coming the other way. A small pool is recycled; nothing is created while driving.
import type * as THREE from 'three';
import { MODEL_DIMS, SERVICE, TRAFFIC_COLORS, buildCar, type CarDims, type CarLook, type CarMesh } from '../engine/cars';
import type { Disc, Hit } from '../engine/vehicle';
import type { Quality } from '../engine/world';
import { ROAD } from './config';
import type { RoadCar } from './car';
import { poseAt, sectionAt, type Path, type Pose } from './path';

export type TKind = 'sedan' | 'damas' | 'truck' | 'bus' | 'tractor' | 'taxi';

const DIMS: Record<TKind, CarDims> = {
  sedan: MODEL_DIMS.cobalt,
  damas: MODEL_DIMS.damas,
  truck: { body: 'truck', len: 7.4, wid: 2.4, hgt: 2.9, wheelR: 0.5, model: 'truck' },
  bus: SERVICE.bus.dims,
  tractor: { body: 'truck', len: 3.9, wid: 1.9, hgt: 2.5, wheelR: 0.62, model: 'tractor' },
  taxi: MODEL_DIMS.cobalt,
};
/** what the valley road is full of, in the order the pool is filled */
const SEDANS: CarDims[] = [MODEL_DIMS.cobalt, MODEL_DIMS.nexia, MODEL_DIMS.lacetti, MODEL_DIMS.spark, MODEL_DIMS.malibu, MODEL_DIMS.matiz, MODEL_DIMS.tracker];
const VANS: CarDims[] = [MODEL_DIMS.damas, MODEL_DIMS.damas, MODEL_DIMS.labo];
/** the cars waiting at a taxi stand */
const TAXIS: CarDims[] = [MODEL_DIMS.cobalt, MODEL_DIMS.nexia, MODEL_DIMS.lacetti];

/** share of the speed limit each kind keeps to */
const PACE: Record<TKind, [number, number]> = {
  sedan: [0.9, 1.0],
  damas: [0.62, 0.72],
  truck: [0.52, 0.64],
  bus: [0.62, 0.72],
  tractor: [0.22, 0.22],
  taxi: [0, 0],
};

export interface TCar {
  kind: TKind;
  mesh: CarMesh;
  dir: 1 | -1;
  s: number;
  d: number;
  v: number;
  pace: number;
  len: number;
  wid: number;
  active: boolean;
  fixed: boolean;
  wasAhead: boolean;
  warned: boolean;
  /** where a tractor turns off into the field; 0 for everything else */
  endS: number;
  x: number;
  z: number;
  h: number;
  discs: Disc[];
}

export interface Blocker {
  s: number;
  active: boolean;
}

export interface TrafficEvents {
  onPass(car: TCar): void;
  /** an oncoming car had to brake for the player; `gap` metres */
  onNearMiss(gap: number): void;
  onHonk(): void;
}

const LANE_D = ROAD.lane / 2;

export class Traffic {
  cars: TCar[] = [];
  blockers: Blocker[] = [];
  private pose: Pose = { x: 0, y: 0, z: 0, h: 0, g: 0 };
  private nextSame = 0;
  private nextOn = 0;
  private ahead = { gap: Infinity, v: 0, found: false };
  private tractor: TCar;
  /** no moving traffic is spawned beyond this point (the last metres into the city of arrival) */
  spawnEnd: number;
  /** metres of trailer behind the player */
  tail = 0;

  constructor(private scene: THREE.Object3D, private path: Path, quality: Quality, private rnd: () => number, private ev: TrafficEvents, startS: number) {
    const n = quality === 'low' ? [3, 2, 2, 1] : quality === 'medium' ? [4, 3, 3, 1] : [5, 3, 4, 2];
    const truckCol = [0xe9e7e0, 0x2d4a7a, 0xd9a441, 0xa83a2a, 0x3a6b4a];
    const kinds: TKind[] = ['sedan', 'damas', 'truck', 'bus'];
    kinds.forEach((kind, k) => {
      for (let i = 0; i < n[k]; i++) {
        const color = kind === 'sedan' ? TRAFFIC_COLORS[Math.floor(rnd() * TRAFFIC_COLORS.length)] : kind === 'damas' ? 0xf5f5f2 : kind === 'truck' ? truckCol[i % truckCol.length] : i % 2 ? 0xf5f5f2 : 0x2f9e58;
        const dims = kind === 'sedan' ? SEDANS[i % SEDANS.length] : kind === 'damas' ? VANS[i % VANS.length] : undefined;
        this.cars.push(this.make(kind, { color, stripe: kind === 'bus' && i % 2 ? 0x1d53c9 : undefined }, dims));
      }
    });
    this.tractor = this.make('tractor', { color: 0x2f6fb0 });
    this.cars.push(this.tractor);
    this.nextSame = startS + 260;
    this.nextOn = startS + 200;
    this.spawnEnd = path.length - 40;
  }

  private make(kind: TKind, look: CarLook, dims?: CarDims): TCar {
    const d = dims ?? DIMS[kind];
    const mesh = buildCar(d, look);
    mesh.group.visible = false;
    mesh.group.rotation.order = 'YXZ';
    this.scene.add(mesh.group);
    return {
      kind, mesh, dir: 1, s: 0, d: 0, v: 0, pace: 0.8, len: d.len, wid: d.wid, active: false, fixed: false,
      wasAhead: false, warned: false, endS: 0, x: 0, z: 0, h: 0, discs: [{ x: 0, z: 0, r: 0 }, { x: 0, z: 0, r: 0 }, { x: 0, z: 0, r: 0 }],
    };
  }

  /** A car that stands where it is put: the taxis at the stand. */
  addParked(s: number, d: number, look: CarLook, yaw = 0): TCar {
    const c = this.make('taxi', look, TAXIS[this.cars.length % TAXIS.length]);
    c.fixed = true;
    c.active = true;
    c.s = s;
    c.d = d;
    this.cars.push(c);
    this.placeMesh(c, yaw);
    c.mesh.group.visible = true;
    return c;
  }

  startTractor(s: number): void {
    const c = this.tractor;
    if (c.active) return;
    c.active = true;
    c.dir = 1;
    c.s = s;
    c.d = -LANE_D - 0.2;
    c.pace = 0.22;
    c.v = 6;
    c.wasAhead = true;
    c.warned = false;
    c.endS = s + 430;
    c.mesh.group.visible = true;
  }

  private placeMesh(c: TCar, yaw = 0): void {
    const o = poseAt(this.path, c.s, c.d, this.pose);
    c.x = o.x;
    c.z = o.z;
    c.h = o.h + (c.dir < 0 ? Math.PI : 0) + yaw;
    const g = c.mesh.group;
    g.position.set(o.x, o.y, o.z);
    g.rotation.y = c.h;
    g.rotation.x = -Math.atan(o.g) * c.dir;
    // the wheels turn as far as the car has come
    if (c.v > 0.2) c.mesh.pose?.(0, (c.s * c.dir) / (c.mesh.dims.wheelR || 0.3), (c.s * c.dir) / (c.mesh.dims.wheelR || 0.3));
    const fx = Math.sin(c.h), fz = Math.cos(c.h);
    const off = c.len * 0.31;
    for (let i = 0; i < 3; i++) {
      const k = (1 - i) * off;
      c.discs[i].x = o.x + fx * k;
      c.discs[i].z = o.z + fz * k;
      c.discs[i].r = c.wid / 2;
    }
  }

  private spawn(dir: 1 | -1, s: number, allowBus: boolean): void {
    const r = this.rnd();
    const want: TKind = dir > 0 ? (r < 0.42 ? 'truck' : r < 0.72 ? 'damas' : r < 0.86 && allowBus ? 'bus' : 'sedan') : r < 0.5 ? 'sedan' : r < 0.72 ? 'truck' : r < 0.9 || !allowBus ? 'damas' : 'bus';
    let pick: TCar | null = null;
    for (const c of this.cars) {
      if (c.active || c.fixed || c.kind === 'tractor') continue;
      if (c.kind === 'bus' && !allowBus) continue;
      if (c.kind === want) { pick = c; break; }
      if (!pick) pick = c;
    }
    if (!pick) return;
    // never on top of another car
    for (const o of this.cars) if (o.active && o.dir === dir && Math.abs(o.s - s) < 26) return;
    const pace = PACE[pick.kind];
    pick.active = true;
    pick.dir = dir;
    pick.s = s;
    pick.d = dir > 0 ? -LANE_D : LANE_D;
    pick.pace = pace[0] + this.rnd() * (pace[1] - pace[0]);
    pick.v = (sectionAt(this.path, s).limit / 3.6) * pick.pace;
    pick.wasAhead = dir > 0;
    pick.warned = false;
    pick.mesh.group.visible = true;
  }

  private mountain(s: number): boolean {
    const r = sectionAt(this.path, Math.max(0, Math.min(this.path.length, s))).region;
    return r === 'pass' || r === 'tunnel';
  }

  update(dt: number, ps: number, pd: number, pv: number, quiet: boolean): void {
    const p = this.path;
    // feed the two streams just beyond the haze
    const horizon = ps + 640;
    if (!quiet) {
      if (this.nextSame < ps + 470) this.nextSame = ps + 470 + this.rnd() * 120;
      if (this.nextOn < ps + 480) this.nextOn = ps + 480 + this.rnd() * 120;
      if (this.nextSame < horizon && this.nextSame < this.spawnEnd) {
        this.spawn(1, this.nextSame, !this.mountain(this.nextSame) && !this.mountain(this.nextSame + 500));
        this.nextSame += (this.mountain(this.nextSame) ? 240 : 300) + this.rnd() * 420;
      }
      if (this.nextOn < horizon && this.nextOn < this.spawnEnd) {
        this.spawn(-1, this.nextOn, !this.mountain(this.nextOn) && !this.mountain(this.nextOn - 700));
        this.nextOn += 230 + this.rnd() * 460;
      }
    }

    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (!c.active || c.fixed) continue;
      const sec = sectionAt(p, c.s);
      let target = (sec.limit / 3.6) * c.pace;
      let hard = false;
      if (c.dir > 0) {
        for (let k = 0; k < this.cars.length; k++) {
          const o = this.cars[k];
          if (o === c || !o.active || o.dir !== 1 || o.fixed || Math.abs(o.d - c.d) > 2.2) continue;
          const gap = o.s - c.s;
          if (gap > 0 && gap < 12 + c.v * 1.3 + (o.len + c.len) / 2) target = Math.min(target, o.v * 0.96);
        }
        const gp = ps - this.tail - c.s;
        if (gp > -this.tail * 0.6 && gp < 9 + c.v * 1.1 + c.len / 2 && Math.abs(pd - c.d) < 2.2) target = Math.min(target, Math.max(0, pv - 1.2));
        for (const b of this.blockers) if (b.active && b.s > c.s && b.s - c.s < 16 + c.v * 1.6) { target = 0; hard = true; }
      } else {
        const gp = c.s - ps;
        if (gp > 0 && gp < 85 && pd > -0.35) {
          target = Math.min(target, 3);
          hard = true;
          if (!c.warned) {
            c.warned = true;
            this.ev.onHonk();
            if (gp < 60) this.ev.onNearMiss(gp);
          }
        }
        for (const b of this.blockers) if (b.active && b.s < c.s && c.s - b.s < 16 + c.v * 1.6) { target = 0; hard = true; }
      }
      if (c.endS > 0 && c.s > c.endS) {
        // the tractor is home: off the asphalt and into the field
        c.d = Math.max(-(this.path.er[Math.min(this.path.n - 1, Math.round(c.s / this.path.step))] + 3.4), c.d - 1.6 * dt);
        if (c.d < -7.5) target = 0;
      }
      const dv = target - c.v;
      c.v += dv > 0 ? Math.min(dv, 1.7 * dt) : Math.max(dv, -(hard ? 9 : 4) * dt);
      c.s += c.dir * c.v * dt;

      // gone behind the driver, or off the end of the road
      const behind = ps - c.s;
      if (behind > (c.dir > 0 ? 230 : 130) || c.s < 6 || c.s > p.length - 8 || c.s - ps > 760) {
        c.active = false;
        c.mesh.group.visible = false;
        continue;
      }
      if (c.dir > 0) {
        if (c.s > ps) c.wasAhead = true;
        else if (c.wasAhead && behind > c.len / 2 + 5) {
          c.wasAhead = false;
          this.ev.onPass(c);
        }
      }
      this.placeMesh(c);
    }
  }

  /** Push the player's car out of anything it touches. Returns the hardest hit. */
  collide(car: RoadCar, ps: number): Hit | null {
    let best: Hit | null = null;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (!c.active || Math.abs(c.s - ps) > 16) continue;
      const sp = c.fixed ? 0 : c.v;
      const hit = car.hitDiscs(c.discs, Math.sin(c.h) * sp, Math.cos(c.h) * sp);
      if (hit && (!best || hit.impact > best.impact)) {
        best = hit;
        if (!c.fixed) c.v *= 0.5;
      }
    }
    return best;
  }

  /** The car ahead in the player's lane: how far its tail is and how fast it goes. */
  aheadOf(ps: number, pd: number, half: number): { gap: number; v: number; found: boolean } {
    const a = this.ahead;
    a.found = false;
    a.gap = Infinity;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (!c.active || c.dir !== 1 || Math.abs(c.d - pd) > 1.7) continue;
      const gap = c.s - ps - c.len / 2 - half;
      if (gap > -1 && gap < a.gap) {
        a.gap = gap;
        a.v = c.fixed ? 0 : c.v;
        a.found = true;
      }
    }
    return a;
  }

  /** Is the other lane clear enough to pass? Metres to the nearest oncoming car ahead. */
  oncomingGap(ps: number): number {
    let gap = Infinity;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (!c.active || c.dir !== -1) continue;
      const g = c.s - ps;
      if (g > -6 && g < gap) gap = g;
    }
    return gap;
  }

  /** Is a vehicle in the right-hand lane between `ps - back` and `ps + fwd`? */
  laneBusy(ps: number, back: number, fwd: number): boolean {
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (!c.active || c.dir !== 1 || c.d < -3.4) continue;
      const g = c.s - ps;
      if (g > -back - c.len / 2 && g < fwd + c.len / 2) return true;
    }
    return false;
  }

  clearNear(s: number, range: number): void {
    for (const c of this.cars) {
      if (c.active && !c.fixed && Math.abs(c.s - s) < range) {
        c.active = false;
        c.mesh.group.visible = false;
      }
    }
    this.nextSame = Math.max(this.nextSame, s + 200);
    this.nextOn = Math.max(this.nextOn, s + 240);
  }

  dispose(): void {
    for (const c of this.cars) c.mesh.group.removeFromParent();
    this.cars.length = 0;
  }
}
