// Every number that shapes the game sits here, so balancing never means hunting through code.
// Prices, wages and cars follow Tashkent in December 2026; Fargo's own tariffs and the real fines are not here.

export type SizeClass = 'S' | 'M' | 'L';
export type Fuel = 'petrol' | 'methane' | 'electric';
import { CRAFT_DIMS, isCraft } from '../engine/craft';
import { MODEL_DIMS, SERVICE, type BodyType } from '../engine/cars';
import { BOXES, RIG_DIMS } from '../engine/lorry';
export type { BodyType };
import { carPrice } from '../life/data';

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
    color: 0xf2f2ee, size: 'S', fuel: 'petrol', range: 15, top: 185, accel: 3.3, grip: 8.6, price: carPrice('spark'),
    blurb: ['Kichkina, chaqqon, tejamkor. Birinchi mashina.', 'Маленький, юркий, экономичный. Первая машина.', 'Small, nimble, cheap to run. The first car.'],
  },
  {
    id: 'nexia', make: 'Chevrolet', name: 'Nexia', body: 'sedan', model: 'nexia', len: 4.33, wid: 1.69, hgt: 1.505, wheelR: 0.3,
    color: 0xdedbd2, size: 'M', fuel: 'methane', range: 11, top: 195, accel: 3.5, grip: 8.4, price: carPrice('nexia'),
    blurb: ['Toshkent klassikasi. Metanda arzon yuradi.', 'Классика Ташкента. На метане ездит дёшево.', 'The Tashkent classic. Cheap to run on methane.'],
  },
  {
    id: 'damas', make: 'Chevrolet', name: 'Damas', body: 'van', model: 'damas', len: 3.485, wid: 1.4, hgt: 1.92, wheelR: 0.265,
    color: 0xf5f5f5, size: 'L', fuel: 'methane', range: 10, top: 135, accel: 2.6, grip: 6.8, price: carPrice('damas'),
    blurb: ['Sekin, burilishda og‘adi, lekin eng ko‘p yuk oladi.', 'Медленный, кренится в поворотах, но берёт больше всех.', 'Slow, leans in corners, but carries the most.'],
  },
  {
    id: 'cobalt', make: 'Chevrolet', name: 'Cobalt', body: 'sedan', model: 'cobalt', len: 4.48, wid: 1.735, hgt: 1.51, wheelR: 0.315,
    color: 0xfafafa, size: 'M', fuel: 'methane', range: 13, top: 195, accel: 3.8, grip: 8.8, price: carPrice('cobalt'),
    blurb: ['Ishonchli, yukxonasi katta.', 'Надёжный, с большим багажником.', 'Steady, with a big boot.'],
  },
  {
    id: 'onix', make: 'Chevrolet', name: 'Onix', body: 'sedan', model: 'onix', len: 4.474, wid: 1.73, hgt: 1.471, wheelR: 0.31,
    color: 0x9c1b22, size: 'M', fuel: 'petrol', range: 17, top: 205, accel: 4.1, grip: 9.0, price: carPrice('onix'),
    blurb: ['Yangi, tejamkor va turboli. Hamma shuni so‘raydi.', 'Новый, экономичный, с турбиной. Все спрашивают именно его.', 'New, thrifty and turbocharged. The one everybody asks for.'],
  },
  {
    id: 'lacetti', make: 'Chevrolet', name: 'Lacetti', body: 'sedan', model: 'lacetti', len: 4.515, wid: 1.725, hgt: 1.445, wheelR: 0.31,
    color: 0x2b2f36, size: 'M', fuel: 'petrol', range: 17, top: 215, accel: 4.3, grip: 9.2, price: carPrice('lacetti'),
    blurb: ['Tezroq va chiroyliroq, lekin benzin qimmat.', 'Быстрее и красивее, но бензин дорогой.', 'Quicker and smarter, but petrol costs.'],
  },
  {
    id: 'malibu', make: 'Chevrolet', name: 'Malibu', body: 'sedan', model: 'malibu', len: 4.92, wid: 1.855, hgt: 1.465, wheelR: 0.34,
    color: 0x14161a, size: 'M', fuel: 'petrol', range: 16, top: 240, accel: 5.0, grip: 9.4, price: carPrice('malibu'),
    blurb: ['Katta, yumshoq va obro‘li. Orqada boshliq o‘tirgandek.', 'Большой, мягкий и солидный. Будто сзади сидит начальник.', 'Big, soft and dignified. As if the boss sat in the back.'],
  },
  {
    id: 'song', make: 'BYD', name: 'Song Plus', body: 'suv', model: 'song', len: 4.705, wid: 1.89, hgt: 1.68, wheelR: 0.36,
    color: 0x9aa6ad, size: 'L', fuel: 'electric', range: 24, top: 220, accel: 5.2, grip: 9.0, price: carPrice('song'),
    blurb: ['Elektr krossover: jim, tez va keng.', 'Электрокроссовер: тихий, быстрый и вместительный.', 'Electric crossover: quiet, quick and roomy.'],
  },
  {
    id: 'equinox', make: 'Chevrolet', name: 'Equinox', body: 'suv', model: 'equinox', len: 4.652, wid: 1.843, hgt: 1.661, wheelR: 0.36,
    color: 0x2a4a72, size: 'L', fuel: 'petrol', range: 16, top: 225, accel: 5.4, grip: 9.2, price: carPrice('equinox'),
    blurb: ['To‘rt g‘ildirak tortadi, posilka ham ko‘p sig‘adi.', 'Полный привод, и посылок влезает много.', 'Four driven wheels and plenty of room for parcels.'],
  },
  {
    id: 'han', make: 'BYD', name: 'Han', body: 'sedan', model: 'han', len: 4.995, wid: 1.91, hgt: 1.495, wheelR: 0.355,
    color: 0x7a1420, size: 'M', fuel: 'electric', range: 28, top: 240, accel: 6.4, grip: 9.8, price: carPrice('han'),
    blurb: ['Hashamat, tezlik va zaryad.', 'Роскошь, скорость и зарядка.', 'Luxury and speed on a charge.'],
  },
  {
    id: 'li', make: 'Li', name: 'L9', body: 'suv', model: 'li', len: 5.218, wid: 1.998, hgt: 1.8, wheelR: 0.39,
    color: 0x2a2f36, size: 'L', fuel: 'electric', range: 34, top: 260, accel: 6.6, grip: 9.1, price: carPrice('li'),
    blurb: ['Hamma qaraydi: «Bu kuryermi yoki direktor?»', 'Все оборачиваются: «Это курьер или директор?»', 'Heads turn: “Is that a courier or the boss?”'],
  },
  {
    id: 'tahoe', make: 'Chevrolet', name: 'Tahoe', body: 'suv', model: 'tahoe', len: 5.351, wid: 2.058, hgt: 1.927, wheelR: 0.42,
    color: 0x0e0f11, size: 'L', fuel: 'petrol', range: 13, top: 230, accel: 6.8, grip: 9.0, price: carPrice('tahoe'),
    blurb: ['Kelayotganini uzoqdan ko‘rishadi va yo‘l berishadi.', 'Его видно издалека, и ему уступают.', 'People see it from afar and make way.'],
  },
  {
    id: 'm5', make: 'BMW', name: 'M5', body: 'sedan', model: 'm5', len: 4.983, wid: 1.903, hgt: 1.469, wheelR: 0.35,
    color: 0x1d2f57, size: 'M', fuel: 'petrol', range: 14, top: 350, accel: 8.4, grip: 10.6, price: carPrice('m5'),
    blurb: ['Posilkadan oldin o‘zi yetib boradi.', 'Приезжает раньше самой посылки.', 'It gets there before the parcel does.'],
  },
  {
    id: 'g63', make: 'Mercedes', name: 'G63', body: 'suv', model: 'g63', len: 4.873, wid: 1.984, hgt: 1.969, wheelR: 0.4,
    color: 0x111214, size: 'L', fuel: 'petrol', range: 11, top: 325, accel: 7.2, grip: 8.8, price: carPrice('g63'),
    blurb: ['Toshkent City’ga yarashadi. Benzinni esa ichadi.', 'К лицу Tashkent City. И пьёт бензин как воду.', 'Made for Tashkent City. Drinks petrol like water.'],
  },
  {
    // for money only, and a lot of it
    id: 'f1', make: 'Formula', name: '1', body: 'sedan', model: 'f1', len: 5.35, wid: 1.96, hgt: 0.98, wheelR: 0.345,
    color: 0xc4141f, size: 'S', fuel: 'petrol', range: 9, top: 360, accel: 14, grip: 18, price: 1_200_000_000,
    blurb: ['Posilkani raketada yetkazgandek. Yo‘l qoidalari buni bilmaydi.', 'Как доставка ракетой. Правила такого не предусмотрели.', 'Delivery by rocket. The traffic rules never thought of it.'],
  },
  {
    // not for sale: whoever finishes the missions has put it together himself (missions.ts)
    id: 'tank', make: 'Fargo', name: 'Tank', body: 'suv', model: 'tank', len: 5.7, wid: 2.9, hgt: 2.35, wheelR: 0.36,
    color: 0xc4161f, size: 'L', fuel: 'petrol', range: 30, top: 74, accel: 4, grip: 8, price: 0,
    blurb: ['Tirbandlik degan narsa endi yo‘q. Posilka ham kechikmaydi.', 'Пробок больше не существует. Посылка не опоздает.', 'Traffic jams no longer exist. Nor do late parcels.'],
  },
  {
    // the tow truck of whoever works with it (trades.ts): never in the garage
    id: 'evak', make: 'Isuzu', name: 'Evakuator', body: 'suv', model: 'evak', len: 7.3, wid: 2.3, hgt: 2.5, wheelR: 0.42,
    color: 0xf2b61c, size: 'L', fuel: 'petrol', range: 30, top: 118, accel: 3.6, grip: 8, price: 0,
    blurb: ['Boshqalarning mashinasi shu yerda dam oladi.', 'Здесь отдыхают чужие машины.', 'Where other people’s cars take a rest.'],
  },
];

/** Cars that only the others drive: nobody sells them here, but one can end up behind the wheel of one (taken.ts). */
const onlyStreet = (id: keyof typeof MODEL_DIMS, make: string, name: string, size: SizeClass, fuel: Fuel, top: number, accel: number, grip: number, price: number): CarSpec =>
  ({ ...MODEL_DIMS[id], id, make, name, size, fuel, range: 14, top, accel, grip, price, color: 0xe8e8e6, blurb: [name, name, name] }) as CarSpec;
export const STREET_CARS: CarSpec[] = [
  onlyStreet('gentra', 'Chevrolet', 'Gentra', 'M', 'methane', 205, 4.1, 9, 140_000_000), onlyStreet('matiz', 'Daewoo', 'Matiz', 'S', 'petrol', 145, 2.9, 8, 45_000_000),
  onlyStreet('tico', 'Daewoo', 'Tico', 'S', 'petrol', 140, 2.6, 7.6, 30_000_000), onlyStreet('tracker', 'Chevrolet', 'Tracker', 'M', 'petrol', 195, 4, 8.8, 250_000_000),
  onlyStreet('chazor', 'BYD', 'Chazor', 'M', 'electric', 185, 5, 9, 290_000_000), onlyStreet('monjaro', 'Geely', 'Monjaro', 'L', 'petrol', 215, 5.4, 9, 480_000_000),
  onlyStreet('jolion', 'Haval', 'Jolion', 'L', 'petrol', 190, 4.4, 8.8, 300_000_000), onlyStreet('tiggo7', 'Chery', 'Tiggo 7', 'L', 'petrol', 190, 4.4, 8.8, 320_000_000),
  onlyStreet('yuanup', 'BYD', 'Yuan Up', 'M', 'electric', 175, 5, 8.8, 280_000_000), onlyStreet('camry', 'Toyota', 'Camry', 'M', 'petrol', 220, 4.8, 9.2, 500_000_000),
  onlyStreet('zeekr001', 'Zeekr', '001', 'L', 'electric', 240, 7.4, 9.8, 750_000_000), onlyStreet('gv80', 'Genesis', 'GV80', 'L', 'petrol', 237, 6, 9.2, 1_100_000_000),
  onlyStreet('p911', 'Porsche', '911', 'S', 'petrol', 308, 8.6, 11, 2_200_000_000), onlyStreet('univ', 'Changan', 'Uni-V', 'M', 'petrol', 205, 5, 9.2, 300_000_000), onlyStreet('seagull', 'BYD', 'Seagull', 'S', 'electric', 130, 3.7, 8.4, 160_000_000),
].filter((c) => !CARS.some((q) => q.id === c.id));
/** The patrol car somebody gets who is after his own (taken.ts). */
export const PATROL: CarSpec = { ...onlyStreet('cobalt', 'Chevrolet', 'YPX', 'M', 'petrol', 236, 6.6, 10.4, 0), id: 'ypx', color: 0xf7f7f5 };

/** What is for nobody to buy, but can be driven off in: the bus of the line and the ambulance. */
export const SERVICE_CARS: CarSpec[] = [
  { ...PATROL, ...SERVICE.bus.dims, id: 'bus', make: 'Isuzu', name: 'Avtobus', color: SERVICE.bus.look.color, size: 'L', top: 100, accel: 2.2, grip: 7.4 } as CarSpec,
  { ...PATROL, ...SERVICE.ambulance.dims, id: 'medic', make: 'Chevrolet', name: '103', color: SERVICE.ambulance.look.color, size: 'L', top: 128, accel: 3.4, grip: 8 } as CarSpec,
];
/** The lights and stripes that go with such a car. */
export const LIVERY: Record<string, { lightbar?: 'police' | 'ambulance'; stripe?: number }> = { ypx: { lightbar: 'police', stripe: 0x1d53c9 }, medic: { lightbar: 'ambulance', stripe: 0xd42027 } };

/** The long lorry: `fura` without a trailer, `fura_<box>` with one (engine/lorry.ts). The name says it all, so the others see it too. */
const lorryOf = (id: string): CarSpec => { const box = id.slice(5); return { ...PATROL, ...RIG_DIMS, body: 'suv', id, model: box in BOXES ? 'rig:' + box : 'rig', make: 'Fargo', name: 'Fura', color: 0xc4161f, size: 'L', top: 92, accel: 2.4, grip: 6.6 } as CarSpec; };
/** What the garage would call a lorry of the street. */
export const lorryId = (model: string | undefined): string => (model?.startsWith('rig:') ? 'fura_' + model.slice(4) : 'fura');

/** Somebody else's helicopter is looked up like a car. */
export const carById = (id: string): CarSpec => CARS.find((c) => c.id === id) ?? STREET_CARS.find((c) => c.id === id) ?? (id === PATROL.id ? PATROL : id.startsWith('fura') ? lorryOf(id) : SERVICE_CARS.find((c) => c.id === id)) ?? (isCraft(id) ? { ...CARS[0], ...CRAFT_DIMS[id], id } as CarSpec : CARS[0]);
export const SIZE_RANK: Record<SizeClass, number> = { S: 0, M: 1, L: 2 };

// ---- Shift --------------------------------------------------------------------------------------

export const SHIFT = {
  startMin: 9 * 60, // 09:00
  endMin: 21 * 60, // 21:00
  /** game minutes per real second: a 12-hour shift is about 14 minutes of play */
  minPerSec: 0.85,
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
  crashReport: 14,
  /** how many stops a shift end with a joke and a wave instead of a fine, and how many camera pictures are only a warning */
  mercies: 3,
  freeShots: 1,
  strikesToLose: 3,
  /** m/s at which hitting somebody ends the shift; slower, they get up and are angry */
  pedKill: 11,
};

/** On foot: metres a second, and what a body can take. */
export const WALK = {
  walk: 3.5,
  run: 6.3,
  /** with a parcel in both arms, as a share of that */
  loadedRun: 0.86,
  jump: 6.1,
  gravity: 18,
  /** how high he steps without jumping */
  stepUp: 0.36,
  /** a landing this fast is felt in the knee */
  knee: 8.4,
  /** a car this fast throws him off his feet; on the roof of one faster than `slip` nobody stays */
  struck: 3.2,
  slip: 7,
};

/** How the street takes it when a courier loses his temper. */
export const BRAWL = {
  /** lost rating for one blow, and at most in a day */
  rating: 1.5,
  ratingCap: 9,
  /** how many drivers get out of the car */
  getsOut: 0.55,
};

// Small change next to a day's pay: a fine is a wink, not a ruin.
export const FINES = {
  speed: 20_000,
  redLight: 15_000,
  wrongWay: 20_000,
  crash: 20_000,
  fleeing: 30_000,
  assault: 40_000,
  noStop: 20_000,
  belt: 10_000,
  theft: 60_000,
  /** running into a patrol car; a fist or a tomato for an officer */
  police: 40_000,
  cop: 60_000,
  /** somebody was knocked down */
  ped: 120_000,
  /** driving off in somebody else's car */
  steal: 250_000,
};

/** What a knock takes from the hundred percent of the car, by metres a second into the thing it hits: in town one or
 *  two, whatever it is; only somebody who races (from about 80 km/h) can really bend it. */
export const knockCost = (v: number): number => (v <= 14 ? 1 : v <= 22 ? 1 + (v - 14) / 8 : 2 + (v - 22) * 0.8);
/** seconds in which several knocks count as one */
export const KNOCK_REST = 2.4;

/** Depo+ points of his own (biz.ts). Sums an hour; three lists go by level. */
export const BIZ = {
  /** what a point costs: this much, and more for every parcel an hour that people there want */
  base: 1_400_000,
  perHead: 140_000,
  /** what a parcel brings, and a coffee with it */
  fee: 6_000,
  coffee: 900,
  coffeeCost: 1_200_000,
  wage: 14_000,
  /** parcels an hour from one pair of hands, and from the cells */
  hands: 22,
  cells: [22, 38, 64],
  cellsCost: [0, 900_000, 2_200_000],
  ads: [0, 7_000, 16_000],
  adsPull: [1, 1.3, 1.6],
  repair: 40_000,
  sell: 0.8,
};

/** The traffic police and somebody who does not stop. Lists go by the number of stars, 0 to 5. */
export const CHASE = {
  /** seconds from a call to 102 until the patrol comes, and how far away he then has to be */
  callSec: [12, 24],
  gone: 170,
  /** metres from which they see somebody on foot, and a car */
  seesFoot: 55,
  seesCar: 105,
  /** seconds out of sight until they give up */
  lose: [0, 9, 12, 15, 18, 22],
  /** seconds in sight until there is one star more */
  angrier: 22,
  /** patrol cars after him, and seconds until the next one joins */
  cars: [0, 1, 2, 3, 4, 5],
  more: 6,
  /** seconds between two road blocks; the gap they leave, metres */
  blockSec: 24,
  gap: [0, 0, 0, 4, 3.8, 3.5],
  /** how fast an officer runs: slower than a frightened courier, faster than one with a parcel */
  copRun: 5.6,
  /** how likely the fine comes by post after all */
  letter: 0.25,
  /** metres after which the ambulance takes it as a no */
  noThanks: 45,
  /** top speed of a patrol car, m/s */
  top: [18, 22, 27, 32, 37, 42],
  /** an officer on foot after lunch: seconds he runs, and seconds he stands there and pants */
  wind: [6.5, 9.5],
  puff: [2.8, 4],
  /** from this many stars on the talk goes on at the station */
  station: 4,
};

/** Somebody else's car (taken.ts). `calm`: seconds after a chase until a patrol knows the car again; `ask`: seconds an owner has to do something about it. */
/*  `pull`: seconds somebody has to drive off before he is pulled out, `least`: parcels before that can happen to him, `spare`: seconds of peace afterwards;
    `heavy`: the same for a tank, and `dry`: seconds until a stolen one has burnt all its fuel;
    `wait`: seconds until the police find his car without him, `hunt`: when he drives after it himself, `head`: seconds the thief has before he can be caught; `near` metres behind it for `hold` seconds is a catch, worth `thanks`. */
export const TAKE = { reach: 1.7, slow: 4.2, calm: [30, 50], ask: 7, far: 150, most: 5, pull: 5, heavy: 8, dry: 150, least: 3, spare: 180, wait: 60, hunt: 180, head: 6, near: 9, hold: 2.2, thanks: 150_000 };

/** The car has had it, and he runs on with what he can carry. */
export const WRECK = {
  /** parcels in two arms */
  stack: 3,
  /** seconds the patrols need to take it in */
  gape: 2.8,
  /** a Depo+ point this near by road is where he runs; otherwise a colleague waits with his Damas, this far away */
  near: 270,
  van: [80, 170],
  /** what Fargo pays for parcels that were saved */
  reward: 40_000,
  /** minutes of the day for the ride, the hospital and a nap at the wheel */
  ride: 40,
  hospital: 150,
  nap: 60,
};

/** Mending: on the spot is dearer, the workshop takes longer, and a neighbour with sticky tape wants nothing at all. */
export const REPAIR = { spot: 1.5, call: 10_000, tow: 20_000, tyres: 30_000, min: { spot: 25, tow: 60, tape: 90 }, /** damage from which it is offered after a hard knock */ knock: 45, /** what tape leaves of it */ taped: 65 };

/** Life between two parcels: how often, how long, how much. */
export const STREET = {
  /** seconds of quiet after every scene */
  gapSec: 32,
  /** seconds between two people who cross where they like */
  jay: [45, 80],
  /** the way to a toilet: metres a second, and seconds to spare */
  rushSpeed: 9.5,
  rushSpare: 20,
  wc: 3_000,
  wash: 60_000,
  /** how fast the working day goes on during a trip to the toilet or the car wash, and back */
  aside: 0.25,
};

/** A wedding in the morning: strength from the osh (and from the osh taken home), minutes at the table, what one may give the host. */
export const TOY = { rest: 45, home: 40, min: 20, gift: [50_000, 100_000], from: 552, till: 700 };

/** Dancing in the street and at a wedding: what each of the crowd leaves, seconds until they give again, what is tucked
 *  into the do‘ppi once a day, and the minutes an evening takes. */
export const PARTY = { tip: 3_000, rest: 240, tuck: 30_000, min: 20 };

/** At noon in the teahouse: a bowl for one, a dish for four. */
export const LUNCH = { lagmon: 38_000, plov: 140_000 };

/** Out of fuel on the road: another courier brings a can. */
export const RESCUE = { price: 20_000, fuel: 0.4 };
/** The three cars a new courier can begin with. */
export const STARTERS = ['spark', 'nexia', 'damas'] as const;

/** Turn indicators: how fast they blink, and how often a driver who forgets them is reminded. */
export const SIGNALS = { hz: 1.4, cancelDeg: 50, forgetSec: 22, remindSec: 75 };

// ---- Daily goals and medals ---------------------------------------------------------------------

/** so‘m for finishing all three goals of the day, for finding a sight, and for a medal of each tier */
export const REWARDS = { allGoals: 100_000, sight: 20_000, medal: [0, 20_000, 50_000, 150_000] };

/** Punctual several times running: the share on top of the pay, by how many stops in a row were in time. */
export const RUN = [0, 0, 0.1, 0.2, 0.3, 0.4, 0.5];
export const runShare = (n: number): number => RUN[Math.min(n, RUN.length - 1)];
/** A month after a day with real work in it leaves at least this much, over all the bills: so much a parcel, up to so much. */
export const LEAST = { each: 1_000_000, most: 10_000_000 };
export const leastOf = (parcels: number): number => Math.min(LEAST.most, parcels * LEAST.each);
/** The director himself phones: so many parcels, so much money. After the last one there is the same again for every further hundred. */
export const MILES: readonly (readonly [number, number])[] = [[25, 1_000_000], [50, 3_000_000], [100, 10_000_000], [200, 20_000_000]];
const MORE = { every: 100, sum: 10_000_000 };
/** The next one after so many parcels, and where the way to it began. */
export function nextMile(have: number): { from: number; at: number; sum: number } {
  const i = MILES.findIndex(([at]) => at > have);
  if (i >= 0) return { from: i ? MILES[i - 1][0] : 0, at: MILES[i][0], sum: MILES[i][1] };
  const from = Math.floor(have / MORE.every) * MORE.every;
  return { from, at: from + MORE.every, sum: MORE.sum };
}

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

// A stop in the game stands for a building where several people wait for their parcels: that is how a courier
// in Tashkent brings fifty parcels a day, and how a good day comes to about a million so‘m.
export const PAY = {
  /** one express parcel: the base, and more for every kilometre */
  expressBase: 24_000,
  expressPerKm: 7_000,
  /** metres to drive from the shop to the door: near enough for five or six orders in a shift */
  expressWay: [150, 560],
  /** and as the crow flies */
  expressNear: [110, 400],
  /** parcels for one address, by the size of the order */
  bundle: { S: [5, 8], M: [6, 9], L: [8, 12] } as Record<SizeClass, [number, number]>,
  /** so‘m more for each parcel when nobody takes the offer */
  expressStep: [500, 1_500],
  expressSteps: 5,
  expressStepSec: 4,
  /** chance at each price step that another driver takes the offer */
  expressTakenChance: [0.04, 0.1, 0.18, 0.3, 0.45, 1],
  /** the same-day route: stops by size of the car, parcels at each stop, so‘m for each parcel */
  routeStops: { S: 4, M: 6, L: 8 } as Record<SizeClass, number>,
  routeBundle: [5, 8],
  routePerParcel: 23_000,
  /** what is left of the pay when a colleague brings the parcels after a wreck */
  rescued: 0.6,
  /** metres from the sorting centre within which the round lies */
  routeWithin: 1_000,
  routeOnTimeBonus: 0.15,
  stickerBonus: 0.06,
  tip: [5_000, 20_000],
  depoFallbackShare: 0.6,
  failedAttempt: 20_000,
};

/** So‘m from somebody whose parcel is brought up to the door: for the trouble, and for every storey; so many times more when the leg hurts. */
export const FLAT = { tip: 9_000, perFloor: 5_000, asked: 1.4 };

export const RELIABILITY = {
  start: 90,
  onTime: 1,
  late: -1,
  failed: -3,
  violation: -1,
  crash: -1,
  rude: -3,
  kind: 1,
  /** somebody was knocked down */
  ped: -6,
  hit: -15,
  release: -3,
  threshold: 70,
};

/** What a race with others pays: first, second, everybody else who comes home. After so many in a day only a tenth. */
export const RACE = { prize: [1_000_000, 300_000, 50_000], full: 10 };

export const PRICES = {
  repairPerPoint: 1_000,
  osh: 38_000,
  somsa: 10_000,
  tea: 5_000,
  hospital: 60_000,
};

export const FAMILY_GOAL = 300_000; // so‘m sent home per shift fills the family meter once

// ---- City ---------------------------------------------------------------------------------------

// Streets, crossings and buildings come from the map file (tools/map/build.py).
export const SIDEWALK = 3.2;

/** Seconds of green by class of street: avenue, street, side street, lane. */
export const CLASS_GREEN = [14, 11, 8, 8];

export const SIGNAL = { yellow: 2.6, allRed: 1.2 };

export const TRAFFIC = { cars: { low: 18, medium: 32, high: 52 }, peds: { low: 14, medium: 26, high: 40 }, radius: 260 };
