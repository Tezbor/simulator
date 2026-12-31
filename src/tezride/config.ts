// Tezride: every number, name and link that shapes the game sits here.
// Money is game money in so‘m, close to real life but not a tariff.
import type { BodyType } from '../engine/cars';

export type Tri = readonly [string, string, string];

// ---- Brand (from Tezbor/tezride-portal-ui public/logo.svg and the app's horizontal_logo.svg) ----

export const BRAND = {
  blue: 0x0c73fe,
  amber: 0xfbab0e,
  ink: 0x101828,
};

/** Where the buttons lead. Change them here, nowhere else. */
export const LINKS = {
  /** The call to action: the real product. */
  product: 'https://tezride.uz',
  appStore: 'https://apps.apple.com/uz/app/tezride/id6747582941',
  googlePlay: 'https://play.google.com/store/apps/details?id=uz.tezride.tezbor',
};

// ---- Fuel -----------------------------------------------------------------------------------------

export type FuelKind = 'methane' | 'petrol' | 'electric';

export const FUEL: Record<FuelKind, { price: number; unit: Tri; name: Tri }> = {
  methane: { price: 4_500, unit: ['m³', 'м³', 'm³'], name: ['Metan', 'Метан', 'Methane'] },
  petrol: { price: 12_500, unit: ['l', 'л', 'l'], name: ['Benzin', 'Бензин', 'Petrol'] },
  electric: { price: 2_500, unit: ['kVt·soat', 'кВт·ч', 'kWh'], name: ['Elektr', 'Электро', 'Electric'] },
};

/** Tyres, oil, tea on the road: so‘m per km on top of fuel. */
export const WEAR_PER_KM = 90;

// ---- Cars -----------------------------------------------------------------------------------------

export interface TzCar {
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
  fuel: FuelKind;
  /** fuel units per 100 km */
  cons: number;
  /** km on a full tank */
  range: number;
  /** km/h */
  top: number;
  accel: number;
  grip: number;
  /** how forgiving the cabin is: softens bumps in the comfort meter, 0–1 */
  soft: number;
  /** TezCoins */
  price: number;
  blurb: Tri;
}

export const CARS: TzCar[] = [
  {
    id: 'nexia', make: 'Chevrolet', name: 'Nexia', body: 'sedan', model: 'nexia', len: 4.33, wid: 1.69, hgt: 1.505, wheelR: 0.3,
    color: 0xe9e7e0, fuel: 'methane', cons: 9, range: 210, top: 150, accel: 3.3, grip: 8.4, soft: 0, price: 0,
    blurb: ['Yo‘lning eski qadrdoni. Metanda arzon yuradi.', 'Старый друг дороги. На метане ездит дёшево.', 'The old friend of the road. Cheap to run on methane.'],
  },
  {
    id: 'cobalt', make: 'Chevrolet', name: 'Cobalt', body: 'sedan', model: 'cobalt', len: 4.48, wid: 1.735, hgt: 1.51, wheelR: 0.315,
    color: 0xfafafa, fuel: 'methane', cons: 9.5, range: 230, top: 165, accel: 3.8, grip: 8.8, soft: 0.12, price: 220,
    blurb: ['Vodiy yo‘llarining qiroli. Yukxonasi katta.', 'Король дорог долины. Большой багажник.', 'King of the valley roads. A big boot.'],
  },
  {
    id: 'gentra', make: 'Chevrolet', name: 'Gentra', body: 'sedan', model: 'gentra', len: 4.515, wid: 1.725, hgt: 1.445, wheelR: 0.31,
    color: 0x2b2f36, fuel: 'petrol', cons: 8, range: 620, top: 180, accel: 4.3, grip: 9.2, soft: 0.2, price: 520,
    blurb: ['Yumshoq yuradi, dovonda ham bo‘sh kelmaydi.', 'Идёт мягко и на перевале не сдаётся.', 'Rides softly and does not give up on the pass.'],
  },
  {
    id: 'chazor', make: 'BYD', name: 'Chazor', body: 'sedan', model: 'chazor', len: 4.78, wid: 1.837, hgt: 1.495, wheelR: 0.335,
    color: 0x9aa6ad, fuel: 'petrol', cons: 4.5, range: 1000, top: 185, accel: 4.9, grip: 9.2, soft: 0.28, price: 900,
    blurb: ['Gibrid: jim yuradi, benzinni tomchilab ichadi.', 'Гибрид: идёт тихо, бензин пьёт по капле.', 'A hybrid: quiet, and it sips petrol.'],
  },
  {
    id: 'malibu', make: 'Chevrolet', name: 'Malibu', body: 'sedan', model: 'malibu', len: 4.92, wid: 1.855, hgt: 1.465, wheelR: 0.34,
    color: 0x1f2226, fuel: 'petrol', cons: 8.5, range: 700, top: 210, accel: 5.4, grip: 9.6, soft: 0.38, price: 1400,
    blurb: ['Orqa o‘rindiq — divandek. Yo‘lovchilar uxlab qoladi.', 'Заднее сиденье как диван. Пассажиры засыпают.', 'The back seat is a sofa. Passengers doze off.'],
  },
  {
    id: 'song', make: 'BYD', name: 'Song Plus', body: 'suv', model: 'song', len: 4.705, wid: 1.89, hgt: 1.68, wheelR: 0.36,
    color: 0x2d4a7a, fuel: 'electric', cons: 17, range: 520, top: 175, accel: 5.6, grip: 9.0, soft: 0.34, price: 1900,
    blurb: ['Elektr krossover: jim, keng va salqin.', 'Электрокроссовер: тихий, просторный и прохладный.', 'Electric crossover: quiet, roomy and cool.'],
  },
];

export const carById = (id: string): TzCar => CARS.find((c) => c.id === id) ?? CARS[0];

// ---- Cities ---------------------------------------------------------------------------------------

export type CityId = 'toshkent' | 'namangan' | 'andijon' | 'fargona' | 'samarqand' | 'buxoro';

export interface CityDef {
  name: Tri;
  /** written on road signs (Latin, as on real signs) */
  sign: string;
  /** well-known places where people meet a car */
  spots: string[];
  /** the shared Tezride point */
  point: string;
}

export const CITIES: Record<CityId, CityDef> = {
  toshkent: {
    name: ['Toshkent', 'Ташкент', 'Tashkent'], sign: 'TOSHKENT',
    spots: ['Chilonzor metro', 'Sergeli', 'Yunusobod', 'Olmazor metro'], point: 'Qo‘yliq',
  },
  namangan: {
    name: ['Namangan', 'Наманган', 'Namangan'], sign: 'NAMANGAN',
    spots: ['Chorsu', 'Davlatobod', 'Sardoba', 'Namangan vokzali'], point: 'Chorsu',
  },
  andijon: {
    name: ['Andijon', 'Андижан', 'Andijan'], sign: 'ANDIJON',
    spots: ['Eski shahar', 'Bobur shoh ko‘chasi', 'Yangi bozor', 'Andijon vokzali'], point: 'Yangi bozor',
  },
  fargona: {
    name: ['Farg‘ona', 'Фергана', 'Fergana'], sign: 'FARG‘ONA',
    spots: ['Markaziy bog‘', 'Yormozor', 'Kirgili', 'Farg‘ona vokzali'], point: 'Markaziy bog‘',
  },
  // only the lorries of ../truck go there so far
  samarqand: { name: ['Samarqand', 'Самарканд', 'Samarkand'], sign: 'SAMARQAND', spots: ['Registon'], point: 'Registon' },
  buxoro: { name: ['Buxoro', 'Бухара', 'Bukhara'], sign: 'BUXORO', spots: ['Labi Hovuz'], point: 'Labi Hovuz' },
};

// ---- Roads ----------------------------------------------------------------------------------------

export type Region = 'city' | 'steppe' | 'village' | 'pass' | 'tunnel' | 'valley';
export type FieldLook = 'wheat' | 'steppe' | 'orchard' | 'cotton';

/** km/h. 70 in settlements, 100 on the highway, 60 on the pass. */
export const LIMIT: Record<Region, number> = { city: 70, village: 70, steppe: 100, valley: 100, pass: 60, tunnel: 60 };

/** A straight of `s` metres, or an arc of `a` degrees (positive turns left) with radius `r`. */
export interface Piece {
  s?: number;
  a?: number;
  r?: number;
}

export interface SectionDef {
  region: Region;
  pieces: Piece[];
  /** metres climbed over the section */
  rise?: number;
  /** settlement or pass name for the signs */
  name?: string;
  /** how the land stands 45 m to the left and to the right of the road, metres */
  terr?: [number, number];
  look?: FieldLook;
}

const S = (s: number): Piece => ({ s });
const A = (a: number, r: number): Piece => ({ a, r });

// The road is compressed about 45 times: Toshkent–Namangan is some 6 km of driving.
export const PLAN_PASS: SectionDef[] = [
  { region: 'city', name: 'Toshkent', pieces: [S(300), A(-9, 420), S(90)] },
  { region: 'steppe', look: 'wheat', pieces: [S(90), A(20, 330), S(110), A(-28, 310), S(80)], rise: 4 },
  { region: 'village', name: 'Ohangaron', pieces: [S(110), A(13, 270), S(100)] },
  { region: 'steppe', look: 'steppe', pieces: [S(110), A(-22, 330), S(150), A(26, 310), S(90)], rise: 12 },
  { region: 'pass', name: 'Qamchiq', terr: [26, -20], pieces: [S(150), A(62, 62), S(60), A(-112, 58), S(50)], rise: 34 },
  { region: 'pass', terr: [-20, 26], pieces: [S(30), A(112, 58), S(60), A(-62, 62), S(80)], rise: 34 },
  { region: 'tunnel', pieces: [S(280)], rise: 2 },
  { region: 'pass', terr: [26, -20], pieces: [S(80), A(-58, 64), S(55), A(108, 58), S(50)], rise: -32 },
  { region: 'pass', terr: [-20, 26], pieces: [S(30), A(-108, 58), S(55), A(58, 64), S(120)], rise: -32 },
  { region: 'valley', look: 'orchard', pieces: [S(150), A(18, 330), S(190), A(-24, 320), S(110)], rise: -6 },
  { region: 'village', name: 'Chust', pieces: [S(100), A(-12, 270), S(110)] },
  { region: 'valley', look: 'cotton', pieces: [S(170), A(24, 310), S(200), A(-18, 330), S(110)] },
  { region: 'city', name: 'Namangan', pieces: [S(120), A(10, 420), S(290)] },
];

export const PLAN_ANDIJON: SectionDef[] = [
  { region: 'city', name: 'Namangan', pieces: [S(300), A(10, 420), S(90)] },
  { region: 'valley', look: 'orchard', pieces: [S(110), A(-22, 320), S(150), A(26, 310), S(90)] },
  { region: 'village', name: 'Uychi', pieces: [S(100), A(12, 270), S(110)] },
  { region: 'valley', look: 'cotton', pieces: [S(140), A(24, 310), S(200), A(-30, 300), S(130)], rise: 3 },
  { region: 'valley', look: 'wheat', pieces: [S(120), A(18, 330), S(170)], rise: -3 },
  { region: 'city', name: 'Andijon', pieces: [S(130), A(-10, 420), S(290)] },
];

export const PLAN_FARGONA: SectionDef[] = [
  { region: 'city', name: 'Namangan', pieces: [S(300), A(-10, 420), S(90)] },
  { region: 'valley', look: 'cotton', pieces: [S(120), A(24, 310), S(170), A(-20, 330), S(100)] },
  { region: 'village', name: 'Mingbuloq', pieces: [S(100), A(-12, 270), S(110)] },
  { region: 'valley', look: 'orchard', pieces: [S(130), A(-24, 320), S(180), A(28, 300), S(110)], rise: 4 },
  { region: 'village', name: 'Marg‘ilon', pieces: [S(110), A(14, 270), S(100)] },
  { region: 'valley', look: 'wheat', pieces: [S(130), A(-18, 330), S(180)], rise: 2 },
  { region: 'city', name: 'Farg‘ona', pieces: [S(130), A(12, 420), S(290)] },
];

export interface RouteDef {
  id: string;
  from: CityId;
  to: CityId;
  /** real-world distance and driving time */
  km: number;
  hours: number;
  /** so‘m per seat at the taxi stand */
  pitak: number;
  /** the usual wait at the stand for the car to fill, minutes */
  pitakWait: number;
  plan: SectionDef[];
  reverse?: boolean;
  /** price buttons move by this much */
  step: number;
  /** finished trips needed before this route opens */
  needTrips: number;
  via?: Tri;
}

const VIA_PASS: Tri = ['Qamchiq dovoni va tunnel orqali', 'через перевал Камчик и тоннель', 'over the Qamchiq pass and tunnel'];
const VIA_VALLEY: Tri = ['Vodiy bo‘ylab', 'по долине', 'through the valley'];

export const ROUTES: RouteDef[] = [
  { id: 'nam-and', from: 'namangan', to: 'andijon', km: 68, hours: 1.25, pitak: 40_000, pitakWait: 35, plan: PLAN_ANDIJON, step: 1_000, needTrips: 0, via: VIA_VALLEY },
  { id: 'nam-far', from: 'namangan', to: 'fargona', km: 86, hours: 1.6, pitak: 50_000, pitakWait: 40, plan: PLAN_FARGONA, step: 1_000, needTrips: 0, via: VIA_VALLEY },
  { id: 'tosh-nam', from: 'toshkent', to: 'namangan', km: 290, hours: 4.6, pitak: 150_000, pitakWait: 55, plan: PLAN_PASS, step: 5_000, needTrips: 1, via: VIA_PASS },
  { id: 'and-nam', from: 'andijon', to: 'namangan', km: 68, hours: 1.25, pitak: 40_000, pitakWait: 35, plan: PLAN_ANDIJON, reverse: true, step: 1_000, needTrips: 1, via: VIA_VALLEY },
  { id: 'far-nam', from: 'fargona', to: 'namangan', km: 86, hours: 1.6, pitak: 50_000, pitakWait: 40, plan: PLAN_FARGONA, reverse: true, step: 1_000, needTrips: 1, via: VIA_VALLEY },
  { id: 'nam-tosh', from: 'namangan', to: 'toshkent', km: 290, hours: 4.6, pitak: 150_000, pitakWait: 55, plan: PLAN_PASS, reverse: true, step: 5_000, needTrips: 2, via: VIA_PASS },
];

export const routeById = (id: string): RouteDef => ROUTES.find((r) => r.id === id) ?? ROUTES[0];

// ---- Road geometry --------------------------------------------------------------------------------

export const ROAD = {
  /** metres between samples of the centre line */
  step: 3,
  lane: 3.7,
  /** paved shoulder outside the edge line */
  shoulder: 1.3,
  /** soft verge a car can still roll on */
  verge: 2.2,
  /** how far a lay-by widens the paved road */
  layby: 5.2,
  tunnelWall: 5.3,
  tunnelH: 6.2,
  /** far edge of the land built beside the road */
  far: 46,
};

// ---- Money ----------------------------------------------------------------------------------------

export function fuelCost(car: TzCar, km: number): number {
  return Math.round((km * car.cons * FUEL[car.fuel].price) / 100);
}

export function tripCost(car: TzCar, km: number): number {
  return fuelCost(car, km) + km * WEAR_PER_KM;
}

export function roundTo(n: number, step: number): number {
  return Math.max(step, Math.round(n / step) * step);
}

/** The fuel share the app suggests: the cost of the road split between three seats. */
export function suggestedPrice(car: TzCar, route: RouteDef): number {
  return Math.min(roundTo(tripCost(car, route.km) / 3, route.step), roundTo(route.pitak * 0.8, route.step));
}

export const PRICE = {
  /** one shared pickup and drop-off point makes a seat this much cheaper */
  onePointOff: 0.1,
  parcel: 0.22, // of the taxi-stand seat price
  tea: 12_000,
  melon: 15_000,
  fineSpeed: 60_000,
  fineYpx: 90_000,
};

// ---- Comfort: the main score ----------------------------------------------------------------------

export const COMFORT = {
  start: 72,
  threeSeats: 8, // three passengers sit wider
  /** m/s² of braking that passengers start to feel */
  brake: 6.0,
  /** m/s² sideways */
  lateral: 4.3,
  /** km/h over the limit before anyone minds */
  speedTol: 7,
  /** points per second regained by smooth, legal driving */
  regain: 0.12,
  tailgateSec: 0.75,
  nearMiss: 9,
  bump: 12,
  rail: 7,
  /** an impact harder than this (m/s) ends the trip */
  crash: 9,
};

// ---- Progress -------------------------------------------------------------------------------------

export const COINS = {
  perStar: 14,
  comfort90: 30,
  noFines: 15,
  longRoute: 2.1, // multiplier for the pass
};
