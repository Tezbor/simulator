// Progress is saved on the player's own device. No login, no server.

export interface Settings {
  sound: boolean;
  quality: 'auto' | 'low' | 'medium' | 'high';
  steer: 'buttons' | 'tilt';
  vibrate: boolean;
  voice: boolean;
}

export interface CourierSave {
  money: number;
  cars: string[];
  car: string;
  sticker: boolean;
  delivered: number;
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
  life: { km: number; onTime: number; signals: number; clean: number; calmed: number; goalDays: number; earned: number; sticker: number };
  /** the sights of Tashkent the courier has found */
  sights: string[];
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
  market: { day: number; money: number; best: number };
}

export interface Save {
  v: number;
  lang: string | null;
  nick: string;
  settings: Settings;
  courier: CourierSave;
  depo: DepoSave;
  tezride: TezrideSave;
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

function fresh(): Save {
  return {
    v: 1,
    lang: null,
    nick: '',
    settings: { sound: true, quality: 'auto', steer: 'buttons', vibrate: true, voice: true },
    courier: {
      money: 150_000,
      cars: ['spark'],
      car: 'spark',
      sticker: false,
      delivered: 0,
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
      life: { km: 0, onTime: 0, signals: 0, clean: 0, calmed: 0, goalDays: 0, earned: 0, sticker: 0 },
      sights: [],
    },
    depo: {
      shopXp: 0,
      shopBest: 0,
      shopShifts: 0,
      shopStars: 0,
      pointName: '',
      collection: [],
      customerDone: 0,
      tutorialDone: false,
      market: { day: 1, money: 300_000, best: 0 },
    },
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
  };
}

function merge<T>(base: T, got: unknown): T {
  if (!got || typeof got !== 'object') return base;
  const out = { ...base } as Record<string, unknown>;
  for (const k of Object.keys(out)) {
    const b = out[k];
    const g = (got as Record<string, unknown>)[k];
    if (g === undefined || g === null) continue;
    if (b && typeof b === 'object' && !Array.isArray(b)) out[k] = merge(b, g);
    else if (typeof g === typeof b || b === null) out[k] = g;
  }
  return out as T;
}

let data: Save = fresh();

export function loadSave(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) data = merge(fresh(), JSON.parse(raw));
  } catch {
    data = fresh();
  }
  return data;
}

export function save(): Save {
  return data;
}

export function persist(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* private mode or a full disk: the game still plays, it just forgets */
  }
}

export function resetProgress(): void {
  const keep = { lang: data.lang, settings: data.settings, nick: data.nick };
  data = { ...fresh(), ...keep };
  persist();
}
