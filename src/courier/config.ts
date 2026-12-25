// Every number that shapes the game sits here, so balancing never means hunting through code.
// All money is game money (so‘m): not Fargo's tariffs, not the real fines.

export type SizeClass = 'S' | 'M' | 'L';
export type Fuel = 'petrol' | 'methane' | 'electric';
import type { BodyType } from '../engine/cars';
export type { BodyType };

export interface CarSpec {
  id: string;
  make: string;
  name: string;
  body: BodyType;
  /** which car of engine/carmodels.ts is drawn */
  model?: string;
  len: number;
  wid: number;
  hgt: number;
  wheelR: number;
  color: number;
  size: SizeClass;
  fuel: Fuel;
  /** km on a full tank (the city is compressed, so are tanks) */
  range: number;
  /** so‘m for a full tank at the cheapest fuel this car takes */
  top: number; // km/h
  accel: number; // m/s² off the line
  grip: number; // m/s² sideways before it understeers
  price: number;
  blurb: [string, string, string];
}

export const CARS: CarSpec[] = [
  {
    id: 'spark', make: 'Chevrolet', name: 'Spark', body: 'hatch', model: 'spark', len: 3.64, wid: 1.6, hgt: 1.52, wheelR: 0.285,
    color: 0xf2f2ee, size: 'S', fuel: 'petrol', range: 15, top: 135, accel: 3.3, grip: 8.6, price: 0,
    blurb: ['Kichkina, chaqqon, tejamkor. Birinchi mashina.', 'Маленький, юркий, экономичный. Первая машина.', 'Small, nimble, cheap to run. The first car.'],
  },
  {
    id: 'nexia', make: 'Chevrolet', name: 'Nexia', body: 'sedan', model: 'nexia', len: 4.33, wid: 1.69, hgt: 1.505, wheelR: 0.3,
    color: 0xdedbd2, size: 'M', fuel: 'methane', range: 11, top: 150, accel: 3.5, grip: 8.4, price: 200_000,
    blurb: ['Toshkent klassikasi. Metanda arzon yuradi.', 'Классика Ташкента. На метане ездит дёшево.', 'The Tashkent classic. Cheap to run on methane.'],
  },
  {
    id: 'damas', make: 'Chevrolet', name: 'Damas', body: 'van', model: 'damas', len: 3.485, wid: 1.4, hgt: 1.92, wheelR: 0.265,
    color: 0xf5f5f5, size: 'L', fuel: 'methane', range: 10, top: 105, accel: 2.6, grip: 6.8, price: 350_000,
    blurb: ['Sekin, burilishda og‘adi, lekin eng ko‘p yuk oladi.', 'Медленный, кренится в поворотах, но берёт больше всех.', 'Slow, leans in corners, but carries the most.'],
  },
  {
    id: 'cobalt', make: 'Chevrolet', name: 'Cobalt', body: 'sedan', model: 'cobalt', len: 4.48, wid: 1.735, hgt: 1.51, wheelR: 0.315,
    color: 0xfafafa, size: 'M', fuel: 'methane', range: 13, top: 160, accel: 3.8, grip: 8.8, price: 500_000,
    blurb: ['Ishonchli, yukxonasi katta.', 'Надёжный, с большим багажником.', 'Steady, with a big boot.'],
  },
  {
    id: 'lacetti', make: 'Chevrolet', name: 'Lacetti', body: 'sedan', model: 'lacetti', len: 4.515, wid: 1.725, hgt: 1.445, wheelR: 0.31,
    color: 0x2b2f36, size: 'M', fuel: 'petrol', range: 17, top: 175, accel: 4.3, grip: 9.2, price: 750_000,
    blurb: ['Tezroq va chiroyliroq, lekin benzin qimmat.', 'Быстрее и красивее, но бензин дорогой.', 'Quicker and smarter, but petrol costs.'],
  },
  {
    id: 'song', make: 'BYD', name: 'Song Plus', body: 'suv', model: 'song', len: 4.705, wid: 1.89, hgt: 1.68, wheelR: 0.36,
    color: 0x9aa6ad, size: 'L', fuel: 'electric', range: 24, top: 170, accel: 5.2, grip: 9.0, price: 1_300_000,
    blurb: ['Elektr krossover: jim, tez va keng.', 'Электрокроссовер: тихий, быстрый и вместительный.', 'Electric crossover: quiet, quick and roomy.'],
  },
  {
    id: 'han', make: 'BYD', name: 'Han', body: 'sedan', model: 'han', len: 4.995, wid: 1.91, hgt: 1.495, wheelR: 0.355,
    color: 0x7a1420, size: 'M', fuel: 'electric', range: 28, top: 200, accel: 6.4, grip: 9.8, price: 2_200_000,
    blurb: ['Eng tez mashina. Hashamat va zaryad.', 'Самая быстрая машина. Роскошь и зарядка.', 'The fastest car. Luxury on a charge.'],
  },
];

export const carById = (id: string): CarSpec => CARS.find((c) => c.id === id) ?? CARS[0];
export const SIZE_RANK: Record<SizeClass, number> = { S: 0, M: 1, L: 2 };

// ---- Shift --------------------------------------------------------------------------------------

export const SHIFT = {
  startMin: 9 * 60, // 09:00
  endMin: 21 * 60, // 21:00
  /** game minutes per real second: a 12-hour shift is about 12 minutes of play */
  minPerSec: 1.0,
  energyPerMin: 0.105, // energy lost per game minute (0–100)
};

// ---- Rules of the road --------------------------------------------------------------------------

// The game teaches the rules, it does not live off them: nearly everything is a friendly word. Money goes
// only at a speed camera (two on the whole map, announced well ahead), or to a patrol after a driver has
// ignored the warnings again and again.
export const RULES = {
  limitKmh: 60,
  /** km/h over the limit that a camera lets pass */
  speedTolerance: 15,
  /** metres ahead at which a camera is announced, and at which a fast driver is told to slow down */
  cameraNotice: 280,
  cameraSlow: 130,
  /** red lights within `redWindow` seconds before a patrol takes an interest */
  redAllowed: 4,
  redWindow: 120,
  /** seconds on the wrong side of the road */
  wrongSec: 14,
  /** m/s into another car that needs a report; less is a scratch */
  crashReport: 10,
  strikesToLose: 3,
  /** m/s at which hitting somebody ends the shift; slower, they get up and are angry */
  pedKill: 11,
};

export const FINES = {
  speed: 20_000,
  redLight: 20_000,
  wrongWay: 25_000,
  crash: 30_000,
  fleeing: 40_000,
  assault: 60_000,
  noStop: 40_000,
};

/** Life between two parcels: how often, how long, how much. */
export const STREET = {
  /** seconds of quiet after every scene */
  gapSec: 32,
  /** seconds between two people who cross where they like */
  jay: [24, 46],
  /** the way to a toilet: metres a second, and seconds to spare */
  rushSpeed: 9.5,
  rushSpare: 20,
  wc: 3_000,
  wash: 60_000,
};

/** At noon in the teahouse: a bowl for one, a dish for four. */
export const LUNCH = { lagmon: 38_000, plov: 140_000 };

/** Out of fuel on the road: another courier brings a can. */
export const RESCUE = { price: 15_000, fuel: 0.4 };
/** A shift never starts with less than this in the wallet. */
export const START_MONEY = 50_000;

/** Turn indicators: how fast they blink, and how often a driver who forgets them is reminded. */
export const SIGNALS = { hz: 1.4, cancelDeg: 50, forgetSec: 22, remindSec: 75 };

// ---- Daily goals and medals ---------------------------------------------------------------------

/** so‘m for finishing all three goals of the day, for finding a sight, and for a medal of each tier */
export const REWARDS = { allGoals: 20_000, sight: 5_000, medal: [0, 5_000, 15_000, 40_000] };

// ---- Fuel (so‘m per unit, and how many units a full tank holds in this compressed city) --------

// Pump prices in Tashkent, December 2026.
export const FUEL = {
  methane: { unit: 'm³', price: 5_700, tank: 6 },
  ai92: { unit: 'l', price: 12_900, tank: 4.5 },
  ai95: { unit: 'l', price: 17_500, tank: 4.5 },
  electric: { unit: 'kVt·soat', price: 2_500, tank: 9 },
};
export type Grade = keyof typeof FUEL;

/** below this share of a tank a button leads to the nearest station */
export const LOW_FUEL = 0.4;
/** most cars ahead of the player in the line, and seconds for each */
export const QUEUE = { ahead: { methane: 3, petrol: 2 }, secPerCar: 3 };

// ---- Work ---------------------------------------------------------------------------------------

export const PAY = {
  expressBase: 21_000,
  expressPerKm: 18_000,
  expressStep: [2_000, 4_000],
  expressSteps: 5,
  expressStepSec: 4,
  /** chance at each price step that another driver takes the offer */
  expressTakenChance: [0.04, 0.1, 0.18, 0.3, 0.45, 1],
  routePerParcel: 30_000,
  routeOnTimeBonus: 0.15,
  stickerBonus: 0.06,
  tip: [4_000, 15_000],
  depoFallbackShare: 0.6,
  failedAttempt: 8_000,
};

export const RELIABILITY = {
  start: 90,
  onTime: 1,
  late: -2,
  failed: -5,
  violation: -2,
  crash: -4,
  rude: -4,
  kind: 1,
  hit: -25,
  release: -6,
  threshold: 80,
};

export const RANKS: { at: number; name: [string, string, string] }[] = [
  { at: 0, name: ['Yangi kuryer', 'Новый курьер', 'New courier'] },
  { at: 8, name: ['Tajribali kuryer', 'Опытный курьер', 'Seasoned courier'] },
  { at: 30, name: ['Usta kuryer', 'Курьер-мастер', 'Master courier'] },
  { at: 80, name: ['Fargo yulduzi', 'Звезда Fargo', 'Fargo star'] },
];

export function rankFor(delivered: number): number {
  let r = 0;
  for (let i = 0; i < RANKS.length; i++) if (delivered >= RANKS[i].at) r = i;
  return r;
}

export const PRICES = {
  repairPerPoint: 1_200,
  osh: 35_000,
  somsa: 9_000,
  tea: 5_000,
  hospital: 150_000,
};

export const FAMILY_GOAL = 300_000; // so‘m sent home per shift fills the family meter once

// ---- City ---------------------------------------------------------------------------------------

// Streets, crossings and buildings come from the map file (tools/map/build.py).
export const SIDEWALK = 3.2;

/** Seconds of green by class of street: avenue, street, side street, lane. */
export const CLASS_GREEN = [14, 11, 8, 8];

/** Roughly which district a point is in: straight lines, not the official boundaries. */
export function districtAt(x: number, z: number): string {
  if (x < -600) return z < 330 ? 'Shayxontohur' : 'Yakkasaroy';
  if (z < -90) return x < 420 ? 'Yunusobod' : 'Mirzo Ulug‘bek';
  if (x > 520 && z < 330) return 'Mirzo Ulug‘bek';
  return x > 760 && z > 640 ? 'Yashnobod' : 'Mirobod';
}

export const SIGNAL = { yellow: 2.6, allRed: 1.2 };

export const TRAFFIC = { cars: { low: 18, medium: 32, high: 52 }, peds: { low: 14, medium: 26, high: 40 }, radius: 260 };
