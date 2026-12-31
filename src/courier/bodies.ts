// Every car near a point as one kind of thing: something to walk round, to jump on or to throw at.
import type { Game } from './game';
import type { AiCar } from './traffic';

export interface Body {
  /** the car itself, to know it again a moment later */
  ref: object;
  x: number;
  z: number;
  heading: number;
  len: number;
  wid: number;
  hgt: number;
  v: number;
  mine: boolean;
  /** a car of the town's traffic, with a driver who has an opinion */
  car: AiCar | null;
  /** a patrol, an ambulance or a fire engine */
  unit: boolean;
}

const pool: Body[] = [];
const yard: AiCar[] = [];

export function bodiesNear(g: Game, x: number, z: number, r: number, out: Body[]): Body[] {
  out.length = 0;
  const put = (ref: object, bx: number, bz: number, heading: number, len: number, wid: number, hgt: number, v: number, mine: boolean, car: AiCar | null, unit: boolean): void => {
    if (Math.abs(bx - x) > r + len / 2 || Math.abs(bz - z) > r + len / 2) return;
    const b = (pool[out.length] ??= {} as Body);
    b.ref = ref; b.x = bx; b.z = bz; b.heading = heading; b.len = len; b.wid = wid; b.hgt = hgt; b.v = v; b.mine = mine; b.car = car; b.unit = unit;
    out.push(b);
  };
  const c = g.car, s = g.spec;
  put(c, c.x, c.z, c.heading, s.len, s.wid, s.hgt, c.v, true, null, false);
  for (const a of g.traffic.cars) put(a, a.x, a.z, a.heading, a.len, a.wid, a.mesh.dims.hgt, a.loose ? 0 : a.v, false, a, false);
  g.standing(yard, true);
  for (const a of yard) put(a, a.x, a.z, a.heading, a.len, a.wid, a.mesh.dims.hgt, 0, false, null, false);
  g.online?.mates.bodies((m) => put(m, m.car.x, m.car.z, m.car.heading, m.spec.len, m.spec.wid, m.spec.hgt, m.speed, false, null, false));
  const van = g.wreck?.van;
  if (van) put(van, van.x, van.z, van.heading, van.mesh.dims.len, van.mesh.dims.wid, van.mesh.dims.hgt, 0, false, null, false);
  for (const u of g.services.units) put(u, u.x, u.z, u.heading, u.mesh.dims.len, u.mesh.dims.wid, u.mesh.dims.hgt, u.v, false, null, true);
  return out;
}

/** From the front bumper to the rear one: how high the car is there, as a share of its height. */
const SHAPE: [number, number][] = [[0, 0.52], [0.04, 0.6], [0.26, 0.67], [0.4, 0.99], [0.78, 0.99], [0.93, 0.7], [1, 0.64]];

/** The top of the car `along` metres in front of its middle. Vans and buses are boxes. */
export function topAt(b: Body, along: number): number {
  const u = Math.max(0, Math.min(1, 0.5 - along / b.len));
  if (b.hgt > 1.72) return b.hgt;
  for (let i = 1; i < SHAPE.length; i++) if (u <= SHAPE[i][0]) {
    const [u0, h0] = SHAPE[i - 1], [u1, h1] = SHAPE[i];
    return b.hgt * (h0 + ((h1 - h0) * (u - u0)) / (u1 - u0));
  }
  return b.hgt * 0.64;
}
