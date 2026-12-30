// Progress is saved on the player's own device. No login, no server.
import type { Place } from '../../server/src/wire';
import { carRank, homeRank } from '../life/data';
import type { Loan } from '../courier/loan';
import { freshLife, type LifeSave } from '../life/life';

export interface Settings {
  sound: boolean;
  quality: 'auto' | 'low' | 'medium' | 'high';
  /** how many levels lower 'auto' starts because this device could not keep up */
  slow: number;
  steer: 'buttons' | 'tilt';
  vibrate: boolean;
  voice: boolean;
  /** on a phone: write down what is said as well */
  subs: boolean;
  /** knows who hears him when he talks with other players */
  talk: boolean;
  /** how often he has been told that he can talk with whoever is near */
  near: number;
  /** no orders and no calls before this moment (ms since 1970); far away: until the player wants them again */
  calm: number;
}

/** One Depo+ point: which of the map's, its cells, staff and advertising, 2 to 5 stars, all it has earned, what was put into it, and the last days. */
export interface BizPoint { id: number; cells: number; staff: number; ads: number; coffee: boolean; rate: number; broken: boolean; made: number; spent: number; days: number[] }

export interface CourierSave {
  money: number;
  cars: string[];
  car: string;
  /** the company's mark on the car, and which company's */
  sticker: boolean;
  logo: 'fargo' | 'tezbor' | 'tezride';
  delivered: number;
  /** the last bonus for so many parcels that has been paid (MILES in courier/config.ts) */
  miles: number;
  reliability: number;
  family: number;
  bestShift: number;
  shifts: number;
  tutorialDone: boolean;
  achievements: string[];
  lastPlayed: string;
  streak: number;
  /** what is left in the tank (0–1) and how battered the car is (0–100), carried from shift to shift */
  fuel: number;
  damage: number;
  /** people the courier was kind to, over all shifts */
  kind: number;
  /** today's counters for the daily goals, and which goals have been paid out */
  daily: DayCount & { date: string; paid: string[]; bonus: boolean };
  /** counters over all shifts, behind the medals */
  life: { km: number; onTime: number; signals: number; clean: number; calmed: number; goalDays: number; earned: number; sticker: number; rescued: number; /** storeys climbed with a parcel */ floors: number };
  /** how often the player has been on foot: the first times come with a word about the keys */
  walks: number;
  /** how many mornings he ate osh at somebody's wedding */
  weddings: number;
  /** those who are famous in this game only and have been met */
  met: string[];
  /** thrown parcels that were caught */
  caught: number;
  /** stars from customers: all together, how many gave some, and how he is known at the doors (below 0: rude) */
  stars: number;
  rated: number;
  manner: number;
  /** Depo+ points he owns (courier/biz.ts) */
  biz: BizPoint[];
  /** the number on the car, and all he owns */
  plate: string;
  plates: string[];
  /** the longest slide, metres */
  bestDrift: number;
  /** would rather have the city to himself than share it with other players (courier/online.ts) */
  alone: boolean;
  /** the city he works in */
  city: Place;
  /** has picked his first car */
  chosen: boolean;
  /** the tyres went over a spike strip and nobody has mended them */
  flat: boolean;
  /** shuffled scenes that have not come up yet, by kind */
  decks?: Record<string, string[]>;
  /** parts and clothes he owns, and those that are on (courier/parts.ts) */
  kit: string[];
  on: string[];
  /** the long tale he is in, its next chapter, and at how many parcels that comes (courier/tales.ts) */
  tale: string;
  chapter: number;
  taleAt: number;
  /** paid races today, "2026-12-27 3" */
  raced: string;
  /** visits to the police station */
  station: number;
  /** the sights of Tashkent the courier has found */
  sights: string[];
  /** home, months and debts */
  home: LifeSave;
  /** missions finished, contracts after them, whether he has ever been phoned; the car on credit, or the one that was taken */
  ms: { n: number; x: number; met: boolean; loan: Loan | null; lost: { id: string; left: number; part: number } | null };
  /** a car for one day (courier/loan.ts), and until when */
  rent: { id: string; till: number } | null;
  /** what he lives on (courier/work.ts), and how often he has done each of the other jobs */
  work: 'fargo' | 'taxi' | 'tow';
  jobs: { taxi: number; tow: number; truck: number };
  /** what flies (courier/sky.ts): the machines that are his, flights, parcels brought by drone, kilometres, the highest he has been */
  air: { own: string[]; n: number; drops: number; km: number; max: number };
}

/** What a courier did today. One field per kind of daily goal. */
export interface DayCount {
  delivered: number;
  onTime: number;
  earned: number;
  signals: number;
  kind: number;
  family: number;
  km: number;
  clean: number;
  sight: number;
}

export interface DepoSave {
  shopXp: number;
  shopBest: number;
  shopShifts: number;
  shopStars: number;
  pointName: string;
  collection: string[];
  customerDone: number;
  tutorialDone: boolean;
  /** the walk-in shop: the next day, the money in the till, the best day's profit */
  market: { day: number; money: number; best: number; /** how well customers are served, about 0.5 to 1.25: it brings more or fewer of them */ service: number };
  /** the owner's home, car and further shops */
  home: LifeSave;
}

export interface Save {
  v: number;
  lang: string | null;
  /** what the player is called, '' for nothing; and whether he has been asked */
  nick: string;
  named: boolean;
  /** the secret words he has found, and the moves a code gave him */
  codes: string[];
  emotes: string[];
  /** which news of the game he has read */
  told: number;
  settings: Settings;
  /** what the courier of the city had before he and the hero of the story became one person (`join`); nothing uses it any more */
  courier: CourierSave;
  depo: DepoSave;
  tezride: TezrideSave;
  story: StorySave;
}

/** The one person who plays Fargo, alone in the story or with others in the city: one purse, one home, the same cars. */
export interface StorySave {
  /** the step the story has reached; '' before it was started */
  at: string;
  /** the working day the story tells next. The months of his life pass in the city as well, the story waits for him. */
  day: number;
  money: number;
  home: LifeSave;
  courier: CourierSave;
  depo: DepoSave;
  /** things already seen or decided */
  seen: string[];
  /** what the last working day brought, as a courier and in the shop, and whether the last month was skipped */
  net: number;
  shopNet: number;
  fast: boolean;
  /** the film before the story has been shown */
  film: boolean;
}

export interface TezrideSave {
  /** TezCoins: earned per trip, spent on cars */
  coins: number;
  cars: string[];
  car: string;
  /** route ids the player may post */
  routes: string[];
  trips: number;
  /** sum and count of passenger stars, for the driver rating */
  starSum: number;
  starCount: number;
  bestComfort: number;
  /** so‘m passengers saved against the taxi stand, over all trips */
  savedTotal: number;
  /** so‘m of fuel that passengers covered, over all trips */
  fuelCovered: number;
  crashes: number;
  storyDone: boolean;
  tutorialDone: boolean;
}

const KEY = 'tezbor.simulator.v1';
/** among the things seen: the courier of the city and the hero of the story are one person now */
const ONE = 'one';

/** What has changed since a player was here last is told once (shared/news.ts). */
export const NEWS = 9;

/** what anybody starts with */
const START = 300_000;
function freshCourier(money = START): CourierSave {
  return {
    money,
    alone: false, city: 'toshkent',
    cars: ['spark'],
    car: 'spark',
    sticker: true,
    logo: 'fargo',
    delivered: 0,
    miles: 0,
    reliability: 90,
    family: 0,
    bestShift: 0,
    shifts: 0,
    tutorialDone: false,
    achievements: [],
    lastPlayed: '',
    streak: 0,
    fuel: 0.42,
    damage: 0,
    kind: 0,
    daily: { date: '', paid: [], bonus: false, delivered: 0, onTime: 0, earned: 0, signals: 0, kind: 0, family: 0, km: 0, clean: 0, sight: 0 },
    life: { km: 0, onTime: 0, signals: 0, clean: 0, calmed: 0, goalDays: 0, earned: 0, sticker: 0, rescued: 0, floors: 0 },
    walks: 0, weddings: 0, met: [], caught: 0, stars: 0, rated: 0, manner: 0, biz: [],
    plate: '01 K 482 HB',
    plates: ['01 K 482 HB'],
    bestDrift: 0,
    chosen: false,
    flat: false,
    kit: [], on: [], tale: '', chapter: 0, taleAt: 0, raced: '',
    station: 0,
    sights: [],
    home: freshLife(),
    ms: { n: 0, x: 0, met: false, loan: null, lost: null }, rent: null,
    decks: {},
    work: 'fargo', jobs: { taxi: 0, tow: 0, truck: 0 },
    air: { own: [], n: 0, drops: 0, km: 0, max: 0 },
  };
}

function freshDepo(money = 300_000): DepoSave {
  return {
    shopXp: 0,
    shopBest: 0,
    shopShifts: 0,
    shopStars: 0,
    pointName: '',
    collection: [],
    customerDone: 0,
    tutorialDone: false,
    market: { day: 1, money, best: 0, service: 0.7 },
    home: freshLife('studio'),
  };
}

function fresh(): Save {
  return {
    v: 4,
    lang: null,
    nick: '', named: false, codes: [], emotes: [], told: NEWS,
    settings: { sound: true, quality: 'auto', slow: 0, steer: 'buttons', vibrate: true, voice: true, subs: false, talk: false, near: 0, calm: 0 },
    courier: freshCourier(),
    depo: freshDepo(),
    tezride: {
      coins: 0,
      cars: ['nexia'],
      car: 'nexia',
      routes: ['nam-and', 'nam-far'],
      trips: 0,
      starSum: 0,
      starCount: 0,
      bestComfort: 0,
      savedTotal: 0,
      fuelCovered: 0,
      crashes: 0,
      storyDone: false,
      tutorialDone: false,
    },
    story: { at: '', day: 1, money: START, home: freshLife(), courier: { ...freshCourier(0), sticker: false }, depo: freshDepo(0), seen: [ONE], net: 0, shopNet: 0, fast: false, film: false },
  };
}

/** In the story the courier and the shop owner are one person: one purse, one home. */
function link(d: Save): Save {
  const st = d.story;
  const share = (o: object, k: 'money' | 'home'): void => { Object.defineProperty(o, k, { get: () => st[k], set: (v) => { (st as unknown as Record<string, unknown>)[k] = v; }, enumerable: true, configurable: true }); };
  share(st.courier, 'money'); share(st.courier, 'home'); share(st.depo.market, 'money'); share(st.depo, 'home');
  return d;
}

function merge<T>(base: T, got: unknown): T {
  if (!got || typeof got !== 'object') return base;
  const out = { ...base } as Record<string, unknown>;
  for (const k of Object.keys(out)) {
    const b = out[k];
    const g = (got as Record<string, unknown>)[k];
    if (g === undefined || g === null) continue;
    // an empty one is a list by name (decks): it is taken as it is
    if (b && typeof b === 'object' && !Array.isArray(b)) out[k] = Object.keys(b).length ? merge(b, g) : typeof g === 'object' && !Array.isArray(g) ? g : b;
    else if (typeof g === typeof b || b === null) out[k] = g;
  }
  return out as T;
}

/** Saves from before every stop stood for several parcels. */
function lift(d: Save, from: number): void {
  if (from < 2) {
    const c = d.courier;
    c.delivered *= 5; c.life.onTime *= 5; c.life.sticker *= 5;
    c.daily.date = '';
  }
  if (from < 3) {
    // a game that waited in a background tab used to be taken for a slow phone
    d.settings.slow = 0;
    // who has driven before has his car
    for (const c of [d.courier, d.story.courier]) c.chosen = c.shifts > 0 || c.cars.length > 1;
    // the mark sits on the rear window now, where the driver sees it himself: on for everybody, and a tap takes it off
    d.courier.sticker = true;
  }
  if (from < 4) {
    // everybody's debts are forgiven once: bills used to grow faster than the pay. The cars that were paid for by the month stay.
    const st = d.story;
    for (const p of [d.courier, d.depo.market, st] as { money: number }[]) if (p.money < 0) p.money = 1_000_000;
    for (const c of [d.courier, st.courier]) { c.damage = 0; c.flat = false; c.reliability = Math.max(c.reliability, 85); }
    d.told = d.courier.shifts > 0 || !!st.at ? 0 : NEWS;
  }
  // a garage is never empty
  if (!d.courier.cars.length) d.courier.cars = ['spark'];
  for (const l of [d.courier.home, d.depo.home, d.story.home]) if (!l.cars.length) { l.cars = ['spark']; l.car = 'spark'; }
  d.v = 4;
}

/** Fargo used to be two games, the city and the story, each with a purse of its own. Now one person plays both ways, and
 *  nobody loses anything: once, all that was earned in the city goes to him. The old purse stays as it was. */
function join(d: Save): void {
  const st = d.story, b = st.courier, a = JSON.parse(JSON.stringify(d.courier)) as CourierSave;
  const city = a.shifts > 0 || a.chosen, tale = !!st.at || b.shifts > 0;
  st.seen = [...st.seen.filter((x) => x !== ONE), ONE];
  st.day = tale ? st.home.month : 1;
  if (!city) {
    if (!tale) { st.money = Math.max(st.money, START); if (d.told > 1) d.told = NEWS; }
    return;
  }
  // purse and home go with it: the story's courier has no others (`link`)
  if (!tale) { Object.assign(b, a); return; }
  const both = <T>(x: T[], y: T[]): T[] => [...new Set([...x, ...y])], l = st.home, m = a.home, late = a.lastPlayed > b.lastPlayed ? a : b;
  const up = homeRank(m.home) - homeRank(l.home), best = up > 0 || (up === 0 && m.homeLoan.left < l.homeLoan.left) ? m : l;
  st.home = { ...best, month: Math.max(l.month, m.month), own: both(l.own, m.own), shops: both(l.shops, m.shops), cars: both(l.cars, m.cars) };
  st.money += Math.max(0, a.money);
  const life = { ...b.life };
  for (const k of Object.keys(life) as (keyof CourierSave['life'])[]) life[k] += a.life[k];
  const sum = {} as Record<string, number>, most = {} as Record<string, number>;
  for (const k of ['delivered', 'family', 'shifts', 'kind', 'walks', 'weddings', 'caught', 'stars', 'rated', 'station'] as const) sum[k] = a[k] + b[k];
  for (const k of ['miles', 'reliability', 'bestShift', 'fuel', 'manner', 'bestDrift'] as const) most[k] = Math.max(a[k], b[k]);
  Object.assign(b, sum, most, {
    life, cars: both(b.cars, a.cars), car: carRank(a.car) > carRank(b.car) ? a.car : b.car, damage: Math.min(a.damage, b.damage), flat: a.flat && b.flat,
    sticker: a.sticker || b.sticker, logo: late.logo, lastPlayed: late.lastPlayed, streak: a.lastPlayed === b.lastPlayed ? Math.max(a.streak, b.streak) : late.streak, daily: late.daily,
    achievements: both(b.achievements, a.achievements), met: both(b.met, a.met), sights: both(b.sights, a.sights), plates: both(b.plates, a.plates), plate: a.plates.length > b.plates.length ? a.plate : b.plate,
    biz: [...b.biz, ...a.biz.filter((p) => !b.biz.some((q) => q.id === p.id))], tutorialDone: a.tutorialDone || b.tutorialDone, chosen: true, alone: a.alone, city: b.city,
  });
}

let data: Save = link(fresh());
let slot: 'main' | 'story' = 'main';
/** The courier's game and the shop of the story read their person through this, and know nothing about it. */
const story = new Proxy({} as Save, {
  get: (_, k) => (k === 'courier' ? data.story.courier : k === 'depo' ? data.story.depo : data[k as keyof Save]),
  set: (_, k, v) => { (data as unknown as Record<PropertyKey, unknown>)[k] = v; return true; },
});

export function loadSave(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const got = JSON.parse(raw) as Partial<Save>; data = link(merge(fresh(), got)); lift(data, got.v ?? 1); if (!got.story?.seen?.includes(ONE)) join(data); }
  } catch {
    data = link(fresh());
  }
  return data;
}

export function save(): Save {
  return slot === 'story' ? story : data;
}

/** Whose progress the games use: Fargo's one person ('story'), or that of the games which keep to themselves. */
export function useSlot(s: 'main' | 'story'): void {
  slot = s;
}
export const inStory = (): boolean => slot === 'story';

/** Fargo from the beginning, whichever way it is played. */
export function restartStory(): void {
  data.story = { ...fresh().story, film: data.story.film };
  data.courier = freshCourier();
  link(data);
  persist();
}

/** The game as it goes to another phone: without what belongs to this one (language, settings) and the purse nobody uses any more. */
export function packed(): string {
  const { settings: _s, lang: _l, courier: _c, ...rest } = data;
  return JSON.stringify(rest);
}
/** Goes on with a game that was played elsewhere. The page has to be loaded anew afterwards: the games hold on to the old one. */
export function adopt(raw: string): boolean {
  try {
    const got = JSON.parse(raw) as Partial<Save>;
    if (!got?.story?.courier) return false;
    data = link({ ...merge(fresh(), got), settings: data.settings, lang: data.lang });
    lift(data, got.v ?? 4);
    persist();
    return true;
  } catch { return false; }
}
/** The purse of Fargo, whichever way it is played. */
export function earn(n: number): void { data.story.money += n; persist(); }
/** Parcels handed over so far: what levels, cars and the chat go by. */
export const parcels = (): number => data.story.courier.delivered;
/** Is there anything worth keeping. */
export const begun = (): boolean => data.story.courier.delivered > 0 || data.story.home.month > 1 || data.depo.market.day > 1 || data.depo.shopShifts > 0 || data.tezride.trips > 0;

export function persist(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* private mode or a full disk: the game still plays, it just forgets */
  }
}

/** Everything from the beginning: only who he is and how he likes his screen are kept. */
export function resetProgress(): void {
  const keep = { lang: data.lang, settings: data.settings, nick: data.nick, named: data.named, codes: data.codes };
  data = link({ ...fresh(), ...keep });
  persist();
}
/** One game from the beginning; the others go on as they are. */
export function resetGame(part: 'courier' | 'depo' | 'tezride' | 'story'): void {
  if (part === 'story' || part === 'courier') { restartStory(); return; }
  Object.assign(data, { [part]: fresh()[part] });
  persist();
}
