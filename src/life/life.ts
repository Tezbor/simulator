// The months of a life: what was earned, what the rent, the family and the bank take, and moving up.
import { BANK, HOMES, MONTH, REGIONS, carPrice, carWorth, homeOf, homeRank, payment, type HomeId } from './data';

export interface Debt { left: number; pay: number }
export interface LifeSave {
  home: HomeId;
  /** months lived so far */
  month: number;
  /** homes that are paid for or on a mortgage */
  own: HomeId[];
  homeLoan: Debt;
  carLoan: Debt;
  /** regions with a Depo+ shop of one's own besides the first */
  shops: string[];
  /** the cars and the one in use, for the owner of the shops (the courier keeps his in the garage) */
  cars: string[];
  car: string;
}
export const freshLife = (home: HomeId = 'room'): LifeSave => ({ home, month: 1, own: [], homeLoan: { left: 0, pay: 0 }, carLoan: { left: 0, pay: 0 }, shops: [], cars: ['spark'], car: 'spark' });

/** The one purse a game pays from. `credit` in the functions below: how far below nothing it may go. */
export interface Purse { money: number }

export type LineId = 'work' | 'shops' | 'rent' | 'food' | 'family' | 'homeLoan' | 'carLoan' | 'uncle';
export interface MonthReport { lines: { id: LineId; n: number }[]; total: number; month: number; /** the rent could not be paid: back to the shared room */ evicted: boolean }

const monthly = (d: Debt): number => Math.min(d.left, d.pay);
/** What a month costs before anything is earned. */
export const outgoings = (l: LifeSave): number => homeOf(l.home).rent + MONTH.food + MONTH.family + monthly(l.homeLoan) + monthly(l.carLoan);
export const shopsProfit = (l: LifeSave): number => REGIONS.filter((r) => l.shops.includes(r.id)).reduce((a, r) => a + r.profit, 0);

/** The day that was just played counts for every working day of the month; then the bills come. */
export function closeMonth(l: LifeSave, p: Purse, dayNet: number, credit = 0): MonthReport {
  const lines: MonthReport['lines'] = [], add = (id: LineId, n: number): void => { if (n) lines.push({ id, n: Math.round(n) }); };
  add('work', Math.max(0, dayNet) * (MONTH.days - 1));
  add('shops', shopsProfit(l));
  add('rent', -homeOf(l.home).rent);
  add('food', -MONTH.food * (homeRank(l.home) > 2 ? 2 : 1));
  add('family', -MONTH.family);
  add('homeLoan', -monthly(l.homeLoan));
  add('carLoan', -monthly(l.carLoan));
  // part of each payment is interest; what is left falls by the rest
  l.homeLoan.left = settle(l.homeLoan, BANK.homeRate);
  l.carLoan.left = settle(l.carLoan, BANK.carRate);
  const sum = (): number => lines.reduce((a, x) => a + x.n, 0), month = l.month++;
  // nobody lends any more: back to the cheap room, and the uncle puts in what is missing
  const short = -credit - (p.money + sum()), evicted = short > 0 && homeOf(l.home).rent > homeOf('room').rent;
  if (evicted) l.home = 'room';
  if (short > 0) add('uncle', short);
  const total = sum();
  p.money += total;
  return { lines, total, month, evicted };
}
function settle(d: Debt, rate: number): number {
  if (!d.left) return 0;
  const left = d.left - (d.pay - (d.left * rate) / 12);
  return left < d.pay * 0.3 ? 0 : Math.round(left);
}

/** Moves into a rented place (the first month is paid at once). */
export function rentHome(l: LifeSave, p: Purse, id: HomeId, credit = 0): boolean {
  const h = homeOf(id);
  if (!h.rent || p.money + credit < h.rent) return false;
  p.money -= h.rent;
  l.home = id;
  return true;
}
export const homeDeposit = (id: HomeId): number => Math.round(homeOf(id).price * BANK.homeShare);
export const homePayment = (id: HomeId): number => payment(homeOf(id).price * (1 - BANK.homeShare), BANK.homeRate, BANK.homeMonths);
export function buyHome(l: LifeSave, p: Purse, id: HomeId, loan: boolean, credit = 0): boolean {
  const h = homeOf(id), now = loan ? homeDeposit(id) : h.price;
  if (!h.price || p.money + credit < now || (loan && l.homeLoan.left > 0)) return false;
  p.money -= now;
  if (loan) l.homeLoan = { left: h.price - now, pay: homePayment(id) };
  if (!l.own.includes(id)) l.own.push(id);
  l.home = id;
  return true;
}
export const carDeposit = (price: number): number => Math.round(price * BANK.carShare);
export const carPayment = (price: number): number => payment(price * (1 - BANK.carShare), BANK.carRate, BANK.carMonths);
/** The cars of the courier's garage or of the shop owner. */
export interface Wheels { cars: string[]; car: string }
/** Buys a car: the one in use goes to the dealer, and with a loan only a quarter is paid now. */
export function buyCar(l: LifeSave, w: Wheels, p: Purse, id: string, loan: boolean, credit = 0): boolean {
  // a cheaper car leaves something over, and that is paid out
  const diff = carPrice(id) - carWorth(w.car), cost = Math.max(0, diff), now = loan ? carDeposit(cost) : cost;
  if (w.cars.includes(id) || p.money + credit < now || (loan && l.carLoan.left > 0)) return false;
  p.money -= now + Math.min(0, diff);
  if (loan) l.carLoan = { left: cost - now, pay: carPayment(cost) };
  w.cars = w.cars.filter((c) => c !== w.car);
  w.cars.push(id);
  w.car = id;
  return true;
}
/** The first car: his uncle's for nothing, or a dealer's for a little now and the rest month by month. */
export function firstCar(l: LifeSave, w: Wheels, p: Purse, id: string, now: number): void {
  const left = Math.max(0, carPrice(id) - now);
  p.money -= now;
  l.carLoan = { left, pay: left ? payment(left, BANK.carRate, BANK.carMonths) : 0 };
  w.cars = [id];
  w.car = id;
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
