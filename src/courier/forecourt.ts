// Life at the filling stations: cars turn off the street, wait in line, fill up and drive away again.
// Only stations near the player are alive. A car is a point that moves along one path per station:
// kerb lane, forecourt, pump, kerb lane.
import type * as THREE from 'three';
import { pick } from '../shared/dom';
import { TRAFFIC_COLORS, buildCar, type CarDims, type CarLook, type CarMesh } from '../engine/cars';
import type { City, Pose, Station } from './city';
import type { AiCar, Obstacle } from './traffic';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const GAP = 6, NEAR = 190, FAR = 240;

interface Guest { mesh: CarMesh; len: number; wid: number; d: number; v: number; x: number; z: number; heading: number; state: 'in' | 'fill' | 'out'; t: number; hold: number; make: { d: CarDims; look: CarLook } }
interface Lane { st: Station; pts: { x: number; z: number; d: number }[]; pump: number; inAt: number; outAt: number; cars: Guest[]; next: number }

export class Forecourts {
  private lanes = new Map<Station, Lane>();
  private pose: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
  /** the station where the player stands in line: its cars are run by places.ts */
  taken: Station | null = null;

  constructor(private city: City, private scene: THREE.Scene) {}

  private build(st: Station): Lane {
    const seg = st.front.seg, s = st.front.s, half = st.w / 2;
    const pts: Lane['pts'] = [];
    const add = (x: number, z: number) => { const p = pts[pts.length - 1]; const l = p ? Math.hypot(x - p.x, z - p.z) : 0; if (!p || l > 0.5) pts.push({ x, z, d: p ? p.d + l : 0 }); };
    const road = (at: number) => { this.city.pose(seg, at, this.pose); const off = seg.road.half - 1.5; add(this.pose.x - this.pose.tz * off, this.pose.z + this.pose.tx * off); };
    for (let a = Math.max(2, s - half - 60); a < s - half - 9; a += 4) road(a);
    road(s - half - 9);
    const inAt = pts[pts.length - 1].d;
    const q = st.queue[0], u0 = (q.x - st.x) * st.ux + (q.z - st.z) * st.uz, v0 = (q.x - st.x) * st.vx + (q.z - st.z) * st.vz;
    const yard = (u: number, v: number) => add(st.x + st.ux * u + st.vx * v, st.z + st.uz * u + st.vz * v);
    for (let u = -half + 3; u < u0; u += 3) yard(u, v0);
    yard(u0, v0);
    const pump = pts[pts.length - 1].d;
    yard(u0 + 4, v0);
    const outAt = pts[pts.length - 1].d;
    for (let a = s + half + 7; a < Math.min(seg.len - 2, s + half + 70); a += 4) road(a);
    return { st, pts, pump, inAt, outAt, cars: [], next: rand(1, 4) };
  }

  private spot(l: Lane, d: number): { x: number; z: number } {
    let i = 1;
    while (i < l.pts.length - 1 && l.pts[i].d < d) i++;
    const a = l.pts[i - 1], b = l.pts[i], k = Math.max(0, Math.min(1, (d - a.d) / (b.d - a.d || 1)));
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
  }

  private put(l: Lane, c: Guest): void {
    const a = this.spot(l, c.d - 1.4), b = this.spot(l, c.d + 1.4);
    c.x = (a.x + b.x) / 2; c.z = (a.z + b.z) / 2;
    if (Math.hypot(b.x - a.x, b.z - a.z) > 0.2) c.heading = Math.atan2(b.x - a.x, b.z - a.z);
    c.mesh.group.position.set(c.x, 0, c.z);
    c.mesh.group.rotation.y = c.heading;
  }

  private guest(l: Lane, d: number): void {
    const van = Math.random() < 0.3;
    const size = van ? { body: 'van' as const, len: 3.5, wid: 1.4, hgt: 1.9, wheelR: 0.27 } : { body: 'sedan' as const, len: 4.4, wid: 1.72, hgt: 1.5, wheelR: 0.31 };
    const make = { d: size, look: { color: pick(TRAFFIC_COLORS), taxi: !van && Math.random() < 0.2 } }, mesh = buildCar(make.d, make.look);
    const c: Guest = { mesh, len: size.len, wid: size.wid, d, v: 0, x: 0, z: 0, heading: l.st.heading, state: 'in', t: 0, hold: 0, make };
    this.scene.add(mesh.group);
    l.cars.push(c);
    this.put(l, c);
  }

  /** Somebody has driven off in one of them. */
  drop(c: object): void { for (const l of this.lanes.values()) { const i = l.cars.indexOf(c as Guest); if (i >= 0) { this.scene.remove(l.cars[i].mesh.group); l.cars.splice(i, 1); } } }

  private clear(l: Lane): void {
    for (const c of l.cars) this.scene.remove(c.mesh.group);
    l.cars.length = 0;
  }

  private room(l: Lane): number { return Math.max(2, Math.min(l.st.type === 'methane' ? 6 : 4, Math.floor((l.pump - l.inAt - 6) / GAP) + 1)); }

  /** The player joins the line: how many cars are ahead. The waiting cars are handed over. */
  take(st: Station): number {
    const l = this.lanes.get(st);
    const n = l ? l.cars.filter((c) => c.state !== 'out' && c.d > l.inAt).length : 0;
    if (l) this.clear(l);
    this.taken = st;
    return n;
  }

  release(): void { this.taken = null; }

  update(dt: number, px: number, pz: number, traffic: AiCar[]): void {
    for (const st of this.city.stations) {
      if (st.type === 'charger') continue;
      const far = Math.hypot(st.x - px, st.z - pz);
      let l = this.lanes.get(st);
      if (!l) {
        if (far > NEAR) continue;
        l = this.build(st);
        this.lanes.set(st, l);
        const n = Math.floor(rand(2, this.room(l) + 1));
        for (let k = 0; k < n; k++) this.guest(l, l.pump - k * GAP);
      } else if (far > FAR) { this.clear(l); this.lanes.delete(st); continue; }
      if (st === this.taken) continue;

      const free = (d: number, r: number) => { const p = this.spot(l, d); return Math.hypot(p.x - px, p.z - pz) > r && !traffic.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < r); };
      l.next -= dt;
      if (l.next <= 0) {
        const last = l.cars[l.cars.length - 1];
        if (l.cars.filter((c) => c.state !== 'out').length < this.room(l) && (!last || last.d > 10) && free(0, 11)) { this.guest(l, 0); l.cars[l.cars.length - 1].v = 7; }
        l.next = rand(3, 8);
      }
      for (let i = 0; i < l.cars.length; i++) {
        const c = l.cars[i], ahead = l.cars[i - 1], away = Math.hypot(c.x - px, c.z - pz);
        if (away > 38) c.mesh.far?.(true); else if (away < 34) c.mesh.far?.(false);
        if (c.hold > 0) { c.hold -= dt; c.v = 0; continue; }
        let stop = c.state === 'out' ? Infinity : l.pump;
        if (ahead) stop = Math.min(stop, ahead.d - GAP);
        // before a car leaves the forecourt it lets the street go first
        if (c.state === 'out' && c.d <= l.outAt && c.d > l.outAt - 3 && !free(l.outAt + 9, 9)) stop = Math.min(stop, l.outAt);
        const yard = c.d > l.inAt - 6 && c.d < l.outAt + 4;
        // never through the player's car
        const eye = this.spot(l, c.d + 4.5);
        const blocked = Math.hypot(eye.x - px, eye.z - pz) < 2.6;
        const want = blocked ? 0 : Math.min(yard ? 3.6 : 9, Math.sqrt(Math.max(0, stop - c.d) * 3));
        c.v += Math.max(-7 * dt, Math.min(2.4 * dt, want - c.v));
        if (stop - c.d < 0.05) c.v = 0;
        c.d = Math.min(Math.max(c.d, stop), c.d + Math.max(0, c.v) * dt);
        if (c.state === 'in' && l.pump - c.d < 0.4) { c.state = 'fill'; c.t = l.st.type === 'methane' ? rand(7, 12) : rand(5, 9); }
        if (c.state === 'fill' && (c.t -= dt) <= 0) c.state = 'out';
        this.put(l, c);
      }
      const first = l.cars[0];
      if (first && first.d >= l.pts[l.pts.length - 1].d - 1.5) { this.scene.remove(first.mesh.group); l.cars.shift(); }
    }
  }

  /** On the street these cars are something the traffic has to see. */
  obstacles(out: Obstacle[]): void {
    for (const l of this.lanes.values()) for (const c of l.cars) if (c.d < l.inAt + 4 || c.d > l.outAt) out.push({ x: c.x, z: c.z, r: c.len * 0.42 });
  }

  /** Everything the player's car can bump into. */
  bodies(out: AiCar[]): void {
    out.length = 0;
    for (const l of this.lanes.values()) if (l.st !== this.taken) for (const c of l.cars) out.push(c as unknown as AiCar);
  }

  dispose(): void { for (const l of this.lanes.values()) this.clear(l); this.lanes.clear(); }
}
