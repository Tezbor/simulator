// The months of a life: what was earned, what the rent, the family and the bank take, and moving up.
import { BANK, HOMES, MONTH, REGIONS, carPrice, homeOf, homeRank, payment, type HomeId } from './data';

export interface Debt { left: number; pay: number }
export interface LifeSave {
  home: HomeId;
  /** months lived so far */
  month: number;
  /** homes that are paid for or on a mortgage */
  own: HomeId[];
  homeLoan: Debt;
  /** regions with a Depo+ shop of one's own besides the first */
  shops: string[];
  /** the cars and the one in use, for the owner of the shops (the courier keeps his in the garage) */
  cars: string[];
  car: string;
}
export const freshLife = (home: HomeId = 'room'): LifeSave => ({ home, month: 1, own: [], homeLoan: { left: 0, pay: 0 }, shops: [], cars: ['spark'], car: 'spark' });

/** The one purse a game pays from. It never goes below nothing. */
export interface Purse { money: number }

export type LineId = 'work' | 'least' | 'shops' | 'rent' | 'food' | 'family' | 'homeLoan';
export interface MonthReport { lines: { id: LineId; n: number }[]; total: number; month: number }

const monthly = (d: Debt): number => Math.min(d.left, d.pay);
/** Whoever has a place of his own sets the table for guests as well. */
const foodOf = (l: LifeSave): number => MONTH.food * (homeRank(l.home) > 2 ? 2 : 1);
/** What a month costs before anything is earned. */
export const outgoings = (l: LifeSave): number => homeOf(l.home).rent + foodOf(l) + MONTH.family + monthly(l.homeLoan);
export const shopsProfit = (l: LifeSave): number => REGIONS.filter((r) => l.shops.includes(r.id)).reduce((a, r) => a + r.profit, 0);

/** The day that was just played counts for every working day of the month; then the bills come. No month leaves anybody
 *  poorer than he was: work brings at least what the bills take, and `least` on top of it for a day with real work in it. */
export function closeMonth(l: LifeSave, p: Purse, dayNet: number, least = 0): MonthReport {
  const lines: MonthReport['lines'] = [], add = (id: LineId, n: number): void => { if (n) lines.push({ id, n: Math.round(n) }); };
  const work = Math.max(0, dayNet) * (MONTH.days - 1), sure = Math.max(0, outgoings(l) + least - shopsProfit(l));
  if (work >= sure) add('work', work); else add('least', sure);
  add('shops', shopsProfit(l));
  add('rent', -homeOf(l.home).rent);
  add('food', -foodOf(l));
  add('family', -MONTH.family);
  add('homeLoan', -monthly(l.homeLoan));
  // part of each payment is interest; what is left falls by the rest
  l.homeLoan.left = settle(l.homeLoan, BANK.homeRate);
  const total = lines.reduce((a, x) => a + x.n, 0);
  p.money += total;
  return { lines, total, month: l.month++ };
}
function settle(d: Debt, rate: number): number {
  if (!d.left) return 0;
  const left = d.left - (d.pay - (d.left * rate) / 12);
  return left < d.pay * 0.3 ? 0 : Math.round(left);
}

/** Moves into a rented place (the first month is paid at once). */
export function rentHome(l: LifeSave, p: Purse, id: HomeId): boolean {
  const h = homeOf(id);
  if (!h.rent || p.money < h.rent) return false;
  p.money -= h.rent;
  l.home = id;
  return true;
}
export const homeDeposit = (id: HomeId): number => Math.round(homeOf(id).price * BANK.homeShare);
export const homePayment = (id: HomeId): number => payment(homeOf(id).price * (1 - BANK.homeShare), BANK.homeRate, BANK.homeMonths);
export function buyHome(l: LifeSave, p: Purse, id: HomeId, loan: boolean): boolean {
  const h = homeOf(id), now = loan ? homeDeposit(id) : h.price;
  if (!h.price || p.money < now || (loan && l.homeLoan.left > 0)) return false;
  p.money -= now;
  if (loan) l.homeLoan = { left: h.price - now, pay: homePayment(id) };
  if (!l.own.includes(id)) l.own.push(id);
  l.home = id;
  return true;
}
/** The cars of the courier's garage or of the shop owner. */
export interface Wheels { cars: string[]; car: string }
/** A car that has opened is a present; the old one stays in the yard. */
export function takeCar(w: Wheels, id: string): void {
  if (!w.cars.includes(id)) w.cars = [...w.cars, id];
  w.car = id;
}
/** Whoever cannot wait for a present pays the price of the dealer. */
export function buyCar(w: Wheels, p: Purse, id: string): boolean {
  const n = carPrice(id);
  if (w.cars.includes(id) || p.money < n) return false;
  p.money -= n;
  takeCar(w, id);
  return true;
}
export function openShop(l: LifeSave, p: Purse, id: string): boolean {
  const r = REGIONS.find((x) => x.id === id);
  if (!r || l.shops.includes(id) || p.money < r.cost) return false;
  p.money -= r.cost;
  l.shops.push(id);
  return true;
}
/** The next home up the ladder, or null at the top. */
export const nextHome = (l: LifeSave): HomeId | null => HOMES[homeRank(l.home) + 1]?.id ?? null;
