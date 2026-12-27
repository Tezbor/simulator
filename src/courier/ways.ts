// The roads between the cities: which one leads where, how long it is, what the petrol costs and what a parcel pays. The
// land beside them is Tezride's (tezride/config.ts); a way over several towns is put together from their roads.
import type { Place } from '../../server/src/wire';
import { PLAN_ANDIJON, PLAN_FARGONA, PLAN_PASS, type Piece, type RouteDef, type SectionDef } from '../tezride/config';
import { PLAN_SAMARKAND } from '../truck/loads';
import type { CarSpec } from './config';

const S = (s: number): Piece => ({ s }), A = (a: number, r: number): Piece => ({ a, r });

/** Samarkand – Bukhara: orchards along the Zarafshan, then the edge of the desert. */
const PLAN_BUXORO: SectionDef[] = [
  { region: 'city', name: 'Samarqand', pieces: [S(280), A(9, 420), S(90)] },
  { region: 'valley', look: 'orchard', pieces: [S(140), A(-20, 330), S(200), A(18, 340), S(130)] },
  { region: 'village', name: 'Kattaqo‘rg‘on', pieces: [S(100), A(12, 270), S(110)] },
  { region: 'valley', look: 'cotton', pieces: [S(160), A(-24, 320), S(210), A(20, 330), S(150)], rise: -4 },
  { region: 'village', name: 'Navoiy', pieces: [S(120), A(-11, 270), S(110)] },
  { region: 'steppe', look: 'steppe', pieces: [S(220), A(24, 330), S(280), A(-28, 320), S(230)], rise: 5 },
  { region: 'village', name: 'G‘ijduvon', pieces: [S(110), A(12, 270), S(100)] },
  { region: 'steppe', look: 'steppe', pieces: [S(190), A(-18, 340), S(200)], rise: -5 },
  { region: 'city', name: 'Buxoro', pieces: [S(130), A(9, 420), S(290)] },
];
const PLAN_QUVA: SectionDef[] = [
  { region: 'city', name: 'Andijon', pieces: [S(280), A(-10, 420), S(90)] },
  { region: 'valley', look: 'cotton', pieces: [S(130), A(22, 320), S(180), A(-24, 310), S(110)] },
  { region: 'village', name: 'Quva', pieces: [S(110), A(12, 270), S(100)] },
  { region: 'valley', look: 'orchard', pieces: [S(150), A(-20, 330), S(190), A(16, 340), S(120)], rise: 4 },
  { region: 'city', name: 'Farg‘ona', pieces: [S(130), A(10, 420), S(290)] },
];

interface Leg { a: Place; b: Place; km: number; hours: number; plan: SectionDef[] }
const LEGS: Leg[] = [
  { a: 'toshkent', b: 'samarqand', km: 310, hours: 4.5, plan: PLAN_SAMARKAND },
  { a: 'samarqand', b: 'buxoro', km: 270, hours: 4, plan: PLAN_BUXORO },
  { a: 'toshkent', b: 'namangan', km: 290, hours: 4.6, plan: PLAN_PASS },
  { a: 'namangan', b: 'andijon', km: 68, hours: 1.25, plan: PLAN_ANDIJON },
  { a: 'namangan', b: 'fargona', km: 86, hours: 1.6, plan: PLAN_FARGONA },
  { a: 'andijon', b: 'fargona', km: 75, hours: 1.4, plan: PLAN_QUVA },
];

/** The same road, driven the other way. */
const turned = (p: SectionDef[]): SectionDef[] => [...p].reverse().map((s) => ({
  ...s, rise: s.rise === undefined ? undefined : -s.rise, terr: s.terr && [s.terr[1], s.terr[0]],
  pieces: [...s.pieces].reverse().map((q) => (q.a === undefined ? q : { a: -q.a, r: q.r })),
}));

export interface Way { route: RouteDef; km: number; /** cities on the way */ via: Place[] }

/** The shortest way from one city to another. */
export function wayTo(from: Place, to: Place): Way {
  // six cities: look at every way there is, without coming through a town twice
  let best: { legs: { l: Leg; back: boolean }[]; km: number } | null = null;
  const look = (at: Place, seen: Place[], legs: { l: Leg; back: boolean }[], km: number): void => {
    if (at === to) { if (!best || km < best.km) best = { legs, km }; return; }
    for (const l of LEGS) for (const back of [false, true]) {
      const [a, b] = back ? [l.b, l.a] : [l.a, l.b];
      if (a === at && !seen.includes(b)) look(b, [...seen, b], [...legs, { l, back }], km + l.km);
    }
  };
  look(from, [from], [], 0);
  const { legs, km } = best!, many = legs.length > 1, plan: SectionDef[] = [], via: Place[] = [];
  let hours = 0;
  legs.forEach(({ l, back }, i) => {
    let p = back ? turned(l.plan) : l.plan;
    hours += l.hours;
    if (many) {
      // a long way: every second stretch of open land is left out, and a town in between is only passed through
      let n = 0;
      p = p.filter((s) => !s.look || n++ % 2 === 0);
      if (i) p = p.slice(1);
      if (i < legs.length - 1) { p = [...p.slice(0, -1), { ...p[p.length - 1], pieces: [S(260), A(8, 420), S(120)] }]; via.push(back ? l.a : l.b); }
    }
    plan.push(...p);
  });
  return { route: { id: `${from}-${to}`, from, to, km, hours, pitak: 0, pitakWait: 0, plan, step: 1, needTrips: 0 }, km, via };
}

const round = (n: number, to: number): number => Math.round(n / to) * to;
/** so‘m a kilometre */
const BURNS: Record<CarSpec['fuel'], number> = { petrol: 900, methane: 420, electric: 260 };
export const petrol = (spec: CarSpec, km: number): number => round(BURNS[spec.fuel] * km, 5000);
/** for the parcel he takes along, if nothing in it breaks */
export const payFor = (km: number): number => round(300_000 + km * 5200, 50_000);
export const PARCELS = 5;
