// A trip from posting to the stars at the end: the plan, the haggling, and the sums that show
// who gained what. No drawing here.
import { roundTo, COINS, fuelCost, suggestedPrice, tripCost, PRICE, CITIES, type RouteDef, type Tri, type TzCar } from './config';
import { PERSONAS, type Persona } from './people';

export interface TripPlan {
  route: RouteDef;
  car: TzCar;
  seats: 3 | 4;
  /** so‘m per seat, as posted */
  price: number;
  /** one shared pickup and drop-off point */
  onePoint: boolean;
  parcels: boolean;
  /** minutes after midnight */
  depart: number;
}

export interface Passenger {
  persona: Persona;
  seats: number;
  /** agreed, per seat */
  price: number;
  fair: number;
  /** 0–100 after the haggling */
  mood: number;
  point: 0 | 1;
  from: string;
  to: string;
  /** how the conversation on the road went, −2…+3 */
  talk: number;
}

export interface Trip extends TripPlan {
  passengers: Passenger[];
  /** so‘m for a parcel in the boot, 0 if none */
  parcel: number;
}

export type ChatFrom = 'them' | 'me' | 'sys';
export interface ChatLine {
  from: ChatFrom;
  key: string;
  args?: (string | number)[];
  /** text taken from the persona instead of the table */
  tri?: Tri;
}

export interface Request {
  persona: Persona;
  seats: number;
  fair: number;
  offer: number;
  patience: number;
  mood: number;
  from: string;
  to: string;
  state: 'open' | 'accepted' | 'left' | 'declined';
  price: number;
  called: boolean;
  log: ChatLine[];
}

/** The fuel share the app suggests for this plan. */
export function suggestFor(plan: Pick<TripPlan, 'car' | 'route' | 'onePoint'>): number {
  const base = suggestedPrice(plan.car, plan.route);
  return plan.onePoint ? roundTo(base * (1 - PRICE.onePointOff), plan.route.step) : base;
}

export function priceRange(plan: Pick<TripPlan, 'car' | 'route' | 'onePoint'>): { min: number; max: number } {
  const s = suggestFor(plan);
  return { min: roundTo(s * 0.6, plan.route.step), max: plan.route.pitak };
}

function shuffle<T>(a: T[], rnd: () => number): T[] {
  const out = a.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function makeRequests(plan: TripPlan, rnd: () => number): Request[] {
  const step = plan.route.step;
  const share = suggestedPrice(plan.car, plan.route);
  const from = CITIES[plan.route.from];
  const to = CITIES[plan.route.to];
  return shuffle(PERSONAS, rnd).map((persona, i) => {
    // someone who has to walk to a shared point expects to pay less; a door-to-door ride is worth more
    const k = plan.onePoint ? 0.93 : 1.06;
    const fair = Math.min(roundTo(share * persona.budget * k, step), roundTo(plan.route.pitak * 0.92, step));
    let offer: number;
    if (plan.price <= fair * 0.94) offer = plan.price;
    else offer = Math.max(step, roundTo(Math.min(plan.price, fair) * (0.8 + rnd() * 0.1), step));
    if (offer > fair) offer = fair;
    return {
      persona, seats: persona.seats, fair, offer, patience: persona.patience, mood: 62,
      from: plan.onePoint ? from.point : from.spots[i % from.spots.length],
      to: plan.onePoint ? to.point : to.spots[(i + 1) % to.spots.length],
      state: 'open', price: 0, called: false,
      log: [{ from: 'them', key: '', tri: persona.msg }],
    };
  });
}

export type CounterResult = 'accept' | 'counter' | 'leave';

/** The driver names a price. Fair ones are taken gladly, greedy ones cost patience. */
export function counter(req: Request, price: number, step: number): CounterResult {
  if (price <= req.offer) {
    req.mood = Math.min(100, req.mood + 14);
    req.price = price;
    req.state = 'accepted';
    return 'accept';
  }
  if (price <= req.fair) {
    const stretch = (price - req.offer) / Math.max(step, req.fair - req.offer);
    req.mood = Math.max(0, Math.min(100, req.mood + 8 - stretch * 10));
    req.price = price;
    req.state = 'accepted';
    return 'accept';
  }
  const over = price / req.fair;
  if (over > 1.3) { req.patience -= 2; req.mood -= 14; }
  else { req.patience -= 1; req.mood -= 6; }
  if (req.patience <= 0) {
    req.state = 'left';
    return 'leave';
  }
  const target = Math.min(req.fair, price);
  let next = roundTo(req.offer + (target - req.offer) * 0.6, step);
  if (next <= req.offer) next = Math.min(req.fair, req.offer + step);
  req.offer = next;
  return 'counter';
}

export function accept(req: Request): void {
  req.price = req.offer;
  req.mood = Math.min(100, req.mood + 10);
  req.state = 'accepted';
}

export function toPassenger(req: Request, index: number, onePoint: boolean): Passenger {
  return {
    persona: req.persona, seats: req.seats, price: req.price, fair: req.fair, mood: req.mood,
    point: onePoint ? 0 : ((index % 2) as 0 | 1), from: req.from, to: req.to, talk: 0,
  };
}

// ---- What the drive reports back ----------------------------------------------------------------------

export interface DriveResult {
  finished: boolean;
  comfort: number;
  /** so‘m */
  fines: number;
  fineCount: number;
  /** −1 snapped at the taxi drivers, 0 nothing, 1 calm, 2 with a joke */
  pitak: number;
  /** the stop passengers asked for: 1 made, −1 promised and missed, 0 not asked or declined kindly */
  stop: number;
  /** so‘m the driver spent on the road (tea for everyone) */
  spent: number;
  /** minutes behind the plan */
  late: number;
  /** minutes after midnight at arrival */
  arrive: number;
  seconds: number;
  safePasses: number;
  hardBrakes: number;
}

export interface Review {
  passenger: Passenger;
  stars: number;
  /** 0–1 each */
  comfort: number;
  price: number;
  talk: number;
  lineKey: string;
  line?: Tri;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function review(p: Passenger, r: DriveResult, trip: Trip): Review {
  const comfort = clamp01((r.comfort + (p.mood - 62) * 0.3 - 34) / 54);
  const price = clamp01(1 - (p.price - p.fair * 0.8) / (p.fair * 0.5));
  const talk = clamp01(0.55 + p.talk * 0.15 + (r.pitak < 0 ? -0.25 : r.pitak * 0.08) + r.stop * 0.12);
  let score = comfort * 0.56 + price * 0.19 + talk * 0.25;
  if (trip.seats === 3) score += 0.04;
  score -= r.fineCount * 0.035;
  if (r.late > 25) score -= 0.05;
  const stars = Math.max(1, Math.min(5, Math.round(1 + 4 * clamp01(score))));
  if (stars === 5) return { passenger: p, stars, comfort, price, talk, lineKey: '', line: p.persona.praise };
  const lineKey = stars === 4 ? (comfort < 0.8 ? 'tz.rev.4a' : 'tz.rev.4b') : stars === 3 ? (comfort < 0.55 ? 'tz.rev.3a' : 'tz.rev.3b') : 'tz.rev.2';
  return { passenger: p, stars, comfort, price, talk, lineKey };
}

export interface Summary {
  reviews: Review[];
  stars: number;
  paid: number;
  fuel: number;
  cost: number;
  /** what is left after fuel, the road and fines */
  net: number;
  /** share of the fuel that passengers covered, percent */
  covered: number;
  /** what the passengers together kept against the taxi stand */
  saved: number;
  coins: number;
  tags: string[];
}

export function summarise(trip: Trip, r: DriveResult): Summary {
  const reviews = trip.passengers.map((p) => review(p, r, trip));
  const stars = reviews.length ? reviews.reduce((a, x) => a + x.stars, 0) / reviews.length : 0;
  const paid = trip.passengers.reduce((a, p) => a + p.price * p.seats, 0) + trip.parcel;
  const fuel = fuelCost(trip.car, trip.route.km);
  const cost = tripCost(trip.car, trip.route.km);
  // tea and melons bought on the way are the driver's own shopping: shown apart, not counted here
  const net = paid - cost - r.fines;
  const saved = trip.passengers.reduce((a, p) => a + Math.max(0, trip.route.pitak - p.price) * p.seats, 0);
  const k = trip.route.km > 150 ? COINS.longRoute : 1;
  let coins = reviews.reduce((a, x) => a + x.stars * COINS.perStar, 0) * k;
  if (r.comfort >= 90) coins += COINS.comfort90 * k;
  if (r.fineCount === 0) coins += COINS.noFines * k;
  const tags: string[] = [];
  if (r.comfort >= 78) tags.push('careful');
  if (r.pitak >= 0 && trip.passengers.some((p) => p.talk > 0)) tags.push('polite');
  if (r.fineCount === 0 && r.stop >= 0 && r.late <= 20) tags.push('responsible');
  if (r.comfort >= 66) tags.push('clean');
  return { reviews, stars, paid, fuel, cost, net, covered: Math.round((paid / Math.max(1, fuel)) * 100), saved, coins: Math.round(coins), tags };
}
