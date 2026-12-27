// What a car costs on credit. The garage needs only this much; the rest is in credit.ts.
import { save } from '../shared/store';
import { CAR_LADDER, carRank } from '../life/data';

const mln = 1_000_000;
export const CREDIT = {
  price: { lacetti: 4 * mln, song: 12 * mln, han: 25 * mln, li: 45 * mln, m5: 70 * mln, g63: 100 * mln } as Record<string, number>,
  down: 0.1, parts: 18,
  /** seconds of driving between two payments, and what he is given after a missed one */
  every: 480, again: 240,
};
export interface Loan { id: string; left: number; part: number; /** seconds of driving till the next payment */ t: number; miss: number }
export const dueOf = (l: Loan): number => Math.min(l.left, l.part);
const round = (n: number): number => Math.ceil(n / 10_000) * 10_000;
export const terms = (id: string): { down: number; part: number; left: number } | null => { const p = CREDIT.price[id]; return p ? { down: round(p * CREDIT.down), part: round((p * (1 - CREDIT.down)) / CREDIT.parts), left: Math.round(p * (1 - CREDIT.down)) } : null; };

/** Signs for it: the first part is paid at once and the car is his to drive. */
export function borrow(id: string): boolean {
  const s = save().courier, x = terms(id);
  if (!x || s.ms.loan || s.ms.lost || s.money < x.down || carRank(id) < 0 || !CAR_LADDER[carRank(id)]) return false;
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
