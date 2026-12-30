// What a car costs on credit. The garage needs only this much; the rest is in credit.ts.
import { save } from '../shared/store';
import { CAR_LADDER, carRank } from '../life/data';

const mln = 1_000_000;
export const CREDIT = {
  price: { onix: 3 * mln, lacetti: 4 * mln, malibu: 8 * mln, song: 12 * mln, equinox: 16 * mln, han: 25 * mln, li: 45 * mln, tahoe: 55 * mln, m5: 70 * mln, g63: 100 * mln } as Record<string, number>,
  down: 0.25, parts: 12, /** he lends to those who have at least this share of the parcels the car takes */ need: 0.4,
  /** seconds of driving between two payments, and what he is given after a missed one */
  every: 480, again: 240,
};
export interface Loan { id: string; left: number; part: number; /** seconds of driving till the next payment */ t: number; miss: number }
export const dueOf = (l: Loan): number => Math.min(l.left, l.part);
const round = (n: number): number => Math.ceil(n / 10_000) * 10_000;
export const terms = (id: string): { down: number; part: number; left: number } | null => { const p = CREDIT.price[id]; return p ? { down: round(p * CREDIT.down), part: round((p * (1 - CREDIT.down)) / CREDIT.parts), left: Math.round(p * (1 - CREDIT.down)) } : null; };

/** Parcels still missing before Nosir lends him this car. */
export const lacks = (id: string): number => Math.max(0, Math.ceil((CAR_LADDER[carRank(id)]?.at ?? 0) * CREDIT.need) - save().courier.delivered);

// ---- for one day ----
export const DAY = 86400_000;
/** What a day costs, and what must be left as a deposit: it comes back if the car does so in one piece. */
export const rentOf = (id: string): number | null => { const p = id === 'f1' ? 180 * mln : CREDIT.price[id]; return p ? round(p * 0.1) : null; };
/** One car at a time and one a day: it is not a way round the parcels. */
export function rentCar(id: string, now = Date.now()): boolean {
  const s = save().courier, n = rentOf(id);
  if (!n || s.rent || s.cars.includes(id) || s.money < n) return false;
  s.money -= n;
  s.cars = [...s.cars, id]; s.car = id;
  s.rent = { id, till: now + DAY };
  return true;
}
/** The day is over: the car goes back. Tells which one it was. */
export function dayOver(now = Date.now()): string | null {
  const s = save().courier, r = s.rent;
  if (!r) return null;
  // the clock of the phone was put back
  if (r.till - now > DAY + 60_000) r.till = now + DAY;
  if (now < r.till) return null;
  s.rent = null;
  s.cars = s.cars.filter((c) => c !== r.id);
  if (!s.cars.some((c) => c !== 'tank')) s.cars = [...s.cars, 'spark'];
  if (s.car === r.id) s.car = [...CAR_LADDER].reverse().find((c) => s.cars.includes(c.id))?.id ?? s.cars[0];
  return r.id;
}

/** Signs for it: the first part is paid at once and the car is his to drive. */
export function borrow(id: string): boolean {
  const s = save().courier, x = terms(id);
  if (!x || lacks(id) || s.ms.loan || s.ms.lost || s.money < x.down || carRank(id) < 0 || !CAR_LADDER[carRank(id)]) return false;
  s.money -= x.down;
  s.cars = [...s.cars, id]; s.car = id;
  s.ms.loan = { id, left: x.left, part: x.part, t: CREDIT.every, miss: 0 };
  return true;
}
/** Pays the rest at once. */
export function payOff(): boolean {
  const s = save().courier, l = s.ms.loan;
  if (!l || s.money < l.left) return false;
  s.money -= l.left; s.ms.loan = null;
  return true;
}
