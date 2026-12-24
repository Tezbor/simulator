// Numbers and lists for the Depo+ game. Money, fees and prices are invented game numbers.
import { getLang, t } from '../shared/i18n';

export type Tri = readonly [string, string, string];
export type Size = 'S' | 'M' | 'L' | 'XL';

// ---- Ranks, as in the shop app: Bronza → Kumush → Oltin → Olmos --------------------------------

export interface Rank {
  id: string;
  name: Tri;
  xp: number;
  color: string;
  perk: Tri;
}

export const RANKS: readonly Rank[] = [
  {
    id: 'bronza',
    name: ['Bronza', 'Бронза', 'Bronze'],
    xp: 0,
    color: '#b4713a',
    perk: ['Kichik javon, navbatda 3 kishi', 'Небольшой стеллаж, в очереди 3 человека', 'A small shelf, 3 people in the queue'],
  },
  {
    id: 'kumush',
    name: ['Kumush', 'Серебро', 'Silver'],
    xp: 60,
    color: '#7f8b97',
    perk: ['Kattaroq javon va yorliq printeri', 'Стеллаж побольше и принтер этикеток', 'A bigger shelf and a label printer'],
  },
  {
    id: 'oltin',
    name: ['Oltin', 'Золото', 'Gold'],
    xp: 260,
    color: '#c99700',
    perk: ['Yordamchi: unga bitta ish topshirasiz', 'Помощник: ему можно поручить одно дело', 'A helper who takes one task off you'],
  },
  {
    id: 'olmos',
    name: ['Olmos', 'Алмаз', 'Diamond'],
    xp: 620,
    color: '#2a9bbd',
    perk: ['Eng katta javon, eng gavjum punkt', 'Самый большой стеллаж, самый людный пункт', 'The biggest shelf and the busiest point'],
  },
];

export function rankOf(xp: number): number {
  let r = 0;
  for (let i = 0; i < RANKS.length; i++) if (xp >= RANKS[i].xp) r = i;
  return r;
}

/** 0..1 towards the next rank (1 at the top rank). */
export function rankProgress(xp: number): number {
  const r = rankOf(xp);
  if (r >= RANKS.length - 1) return 1;
  return Math.max(0, Math.min(1, (xp - RANKS[r].xp) / (RANKS[r + 1].xp - RANKS[r].xp)));
}

// ---- What a shift looks like at each rank ------------------------------------------------------

export interface ShiftCfg {
  /** Seconds the door is open. */
  duration: number;
  /** Seconds a customer is willing to wait. */
  patience: number;
  spawnSlow: number;
  spawnFast: number;
  queueCap: number;
  s: number;
  m: number;
  l: number;
  printer: boolean;
  helper: boolean;
  /** Bronza shows how much change is due; later the player works it out. */
  showChange: boolean;
  /** Seconds before the app starts blinking the right shelf (0 = never). */
  findHint: number;
}

export const SHIFT_CFG: readonly ShiftCfg[] = [
  { duration: 150, patience: 42, spawnSlow: 9.5, spawnFast: 6.2, queueCap: 3, s: 4, m: 3, l: 2, printer: false, helper: false, showChange: true, findHint: 3 },
  { duration: 155, patience: 37, spawnSlow: 8.4, spawnFast: 5.2, queueCap: 4, s: 5, m: 4, l: 2, printer: true, helper: false, showChange: false, findHint: 6 },
  { duration: 160, patience: 33, spawnSlow: 7.4, spawnFast: 4.4, queueCap: 4, s: 6, m: 4, l: 3, printer: true, helper: true, showChange: false, findHint: 0 },
  { duration: 165, patience: 29, spawnSlow: 6.6, spawnFast: 3.8, queueCap: 4, s: 6, m: 5, l: 3, printer: true, helper: true, showChange: false, findHint: 0 },
];

/** What the point earns (so‘m). */
export const FEES = {
  receive: 1000,
  handout: 3000,
  cod: 2000,
  send: 4000,
  akt: 1500,
};

/** Game points per finished job, before the streak multiplier. */
export const POINTS = {
  pickup: 100,
  cod: 50,
  walkin: 170,
  booked: 150,
  return: 120,
  shelve: 25,
  tidy: 15,
  akt: 90,
  till: 250,
  speed: 60,
};

export function comboMult(combo: number): number {
  if (combo >= 8) return 2.5;
  if (combo >= 5) return 2;
  if (combo >= 3) return 1.5;
  if (combo >= 2) return 1.2;
  return 1;
}

/** Weight limits a size allows (kg). */
export const SIZE_KG: Record<'S' | 'M' | 'L', number> = { S: 2, M: 10, L: 25 };
export const SEND_PRICE: Record<'S' | 'M' | 'L', number> = { S: 12000, M: 18000, L: 26000 };
export const EXTRA_PER_KG = 2000;
export const NOTES: readonly number[] = [1000, 2000, 5000, 10000, 20000, 50000];

// ---- A day at the point -------------------------------------------------------------------------

export interface Day {
  id: string;
  name: Tri;
  note: Tri;
  /** Part of the shift (0..1) when the rush starts and ends. */
  rush: readonly [number, number];
  pickup: number;
  cod: number;
}

export const DAYS: readonly Day[] = [
  {
    id: 'normal',
    name: ['Oddiy ish kuni', 'Обычный рабочий день', 'An ordinary working day'],
    note: ['Tushlik payti navbat ko‘payadi', 'В обед очередь растёт', 'The queue grows at lunchtime'],
    rush: [0.45, 0.62],
    pickup: 0.6,
    cod: 0.45,
  },
  {
    id: 'mart8',
    name: ['8-mart arafasi', 'Накануне 8 Марта', 'The day before 8 March'],
    note: ['Sovg‘alar ko‘p: olib ketuvchilar oqimi', 'Много подарков: поток получателей', 'Gifts everywhere: a stream of pickups'],
    rush: [0.3, 0.6],
    pickup: 0.75,
    cod: 0.4,
  },
  {
    id: 'iftor',
    name: ['Ramazon: iftor oldidan', 'Рамазан: перед ифтаром', 'Ramadan: before iftar'],
    note: ['Oxirgi soatda hamma shoshadi', 'В последний час все спешат', 'Everyone hurries in the last hour'],
    rush: [0.72, 1],
    pickup: 0.6,
    cod: 0.5,
  },
  {
    id: 'navruz',
    name: ['Navro‘z oldidan', 'Перед Наврузом', 'Before Navruz'],
    note: ['Yaqinlarga sovg‘a jo‘natuvchilar ko‘p', 'Многие отправляют подарки близким', 'Lots of people sending gifts to family'],
    rush: [0.4, 0.65],
    pickup: 0.42,
    cod: 0.4,
  },
  {
    id: 'sale',
    name: ['11.11 — chegirmalar kuni', '11.11 — день скидок', '11.11 sale day'],
    note: ['Mahsulot puli bilan posilkalar ko‘p', 'Много посылок с оплатой при получении', 'Plenty of cash-on-delivery parcels'],
    rush: [0.5, 0.75],
    pickup: 0.7,
    cod: 0.7,
  },
];

// ---- Places and people --------------------------------------------------------------------------

export interface District {
  code: string;
  name: Tri;
}

export const DISTRICTS: readonly District[] = [
  { code: 'YUN', name: ['Yunusobod', 'Юнусабад', 'Yunusobod'] },
  { code: 'CHI', name: ['Chilonzor', 'Чиланзар', 'Chilonzor'] },
  { code: 'MUL', name: ['Mirzo Ulug‘bek', 'Мирзо-Улугбек', 'Mirzo Ulugbek'] },
  { code: 'SHA', name: ['Shayxontohur', 'Шайхантахур', 'Shaykhontohur'] },
  { code: 'YAK', name: ['Yakkasaroy', 'Яккасарай', 'Yakkasaroy'] },
  { code: 'MIR', name: ['Mirobod', 'Мирабад', 'Mirobod'] },
  { code: 'OLM', name: ['Olmazor', 'Алмазар', 'Olmazor'] },
  { code: 'SER', name: ['Sergeli', 'Сергели', 'Sergeli'] },
  { code: 'YAS', name: ['Yashnobod', 'Яшнабад', 'Yashnobod'] },
];

export function districtOf(pointId: string): District {
  return DISTRICTS.find((d) => pointId.startsWith(d.code)) ?? DISTRICTS[0];
}

export function pointId(code: string, n: number): string {
  return code + '-' + String(n).padStart(4, '0');
}

export interface Name {
  name: Tri;
  f: boolean;
}

export const NAMES: readonly Name[] = [
  { name: ['Dilnoza', 'Дильноза', 'Dilnoza'], f: true },
  { name: ['Jasur', 'Жасур', 'Jasur'], f: false },
  { name: ['Madina', 'Мадина', 'Madina'], f: true },
  { name: ['Sardor', 'Сардор', 'Sardor'], f: false },
  { name: ['Nigora', 'Нигора', 'Nigora'], f: true },
  { name: ['Bekzod', 'Бекзод', 'Bekzod'], f: false },
  { name: ['Shahlo', 'Шахло', 'Shahlo'], f: true },
  { name: ['Otabek', 'Отабек', 'Otabek'], f: false },
  { name: ['Gulnora', 'Гульнора', 'Gulnora'], f: true },
  { name: ['Aziz', 'Азиз', 'Aziz'], f: false },
  { name: ['Kamola', 'Камола', 'Kamola'], f: true },
  { name: ['Rustam', 'Рустам', 'Rustam'], f: false },
  { name: ['Zarina', 'Зарина', 'Zarina'], f: true },
  { name: ['Temur', 'Темур', 'Temur'], f: false },
  { name: ['Malika', 'Малика', 'Malika'], f: true },
  { name: ['Farrux', 'Фаррух', 'Farrukh'], f: false },
  { name: ['Sevara', 'Севара', 'Sevara'], f: true },
  { name: ['Ulug‘bek', 'Улугбек', 'Ulugbek'], f: false },
  { name: ['Nodira', 'Нодира', 'Nodira'], f: true },
  { name: ['Anvar', 'Анвар', 'Anvar'], f: false },
];

export const COURIER_NAMES: readonly Tri[] = [
  ['Bobur', 'Бобур', 'Bobur'],
  ['Sherzod', 'Шерзод', 'Sherzod'],
  ['Javohir', 'Жавохир', 'Javohir'],
];

// ---- Small formatters ---------------------------------------------------------------------------

export function kg(v: number): string {
  const s = v.toFixed(1);
  const l = getLang();
  return (l === 'en' ? s : s.replace('.', ',')) + '\u00a0' + t('dp.kg');
}

export function rating(v: number): string {
  const s = v.toFixed(1);
  return getLang() === 'en' ? s : s.replace('.', ',');
}

/** "10 ming" on a banknote button. */
export function noteLabel(v: number): string {
  return String(v / 1000);
}

// ---- The customer story: the neighbourhood ------------------------------------------------------

export interface MapPoint {
  id: string;
  name: Tri;
  addr: Tri;
  hours: string;
  metres: number;
  kind: 'shop' | 'locker';
  open: boolean;
  /** Position on the drawn map (viewBox 320 × 170). */
  x: number;
  y: number;
}

export const MAP_HOME = { x: 150, y: 96 };

export const MAP_POINTS: readonly MapPoint[] = [
  {
    id: 'YUN-0007',
    name: ['“Baraka” do‘koni', 'Магазин «Барака»', 'Baraka shop'],
    addr: ['Amir Temur shoh ko‘chasi, 108', 'пр. Амира Темура, 108', '108 Amir Temur Avenue'],
    hours: '08:00–22:00',
    metres: 300,
    kind: 'shop',
    open: true,
    x: 186,
    y: 72,
  },
  {
    id: 'YUN-P014',
    name: ['Postamat · “Mega” savdo markazi', 'Постамат · ТЦ «Мега»', 'Locker · Mega mall'],
    addr: ['Ahmad Donish ko‘chasi, 2B', 'ул. Ахмада Дониша, 2Б', '2B Ahmad Donish Street'],
    hours: '24/7',
    metres: 500,
    kind: 'locker',
    open: true,
    x: 108,
    y: 60,
  },
  {
    id: 'YUN-0012',
    name: ['“Kitoblar olami”', '«Мир книг»', 'World of Books'],
    addr: ['Bog‘ishamol ko‘chasi, 21', 'ул. Богишамол, 21', '21 Bogishamol Street'],
    hours: '09:00–18:00',
    metres: 800,
    kind: 'shop',
    open: false,
    x: 96,
    y: 132,
  },
  {
    id: 'YUN-0021',
    name: ['“Oila” minimarketi', 'Минимаркет «Оила»', 'Oila minimarket'],
    addr: ['Shahriston ko‘chasi, 5', 'ул. Шахристанская, 5', '5 Shahriston Street'],
    hours: '09:00–21:00',
    metres: 1400,
    kind: 'shop',
    open: true,
    x: 250,
    y: 128,
  },
  {
    id: 'MUL-0034',
    name: ['“Dilshod” kanstovarlari', 'Канцтовары «Дильшод»', 'Dilshod stationery'],
    addr: ['Buyuk Ipak Yo‘li ko‘chasi, 44', 'ул. Буюк Ипак Йули, 44', '44 Buyuk Ipak Yoli Street'],
    hours: '09:00–20:00',
    metres: 5600,
    kind: 'shop',
    open: true,
    x: 300,
    y: 26,
  },
];

/** Three ways to send, walk-in price. Booking online takes 15% off, rounded to 1 000. */
export interface SendRoute {
  id: 'd2d' | 'd2p' | 'p2p';
  walkIn: number;
  online: number;
}

export const SEND_ROUTES: readonly SendRoute[] = [
  { id: 'd2d', walkIn: 39000, online: 33000 },
  { id: 'd2p', walkIn: 28000, online: 24000 },
  { id: 'p2p', walkIn: 18000, online: 15000 },
];

// ---- The collection: what comes out of the box --------------------------------------------------

export interface Item {
  id: string;
  name: Tri;
  /** 0 ordinary, 1 rare, 2 very rare */
  rare: 0 | 1 | 2;
  /** Cash on delivery for the parcel that carries it. */
  price: number;
}

export const ITEMS: readonly Item[] = [
  { id: 'teaset', name: ['Choynak va piyolalar', 'Чайник и пиалы', 'Teapot and piyola cups'], rare: 1, price: 189000 },
  { id: 'doppi', name: ['Chust do‘ppisi', 'Чустская тюбетейка', 'Chust doppi cap'], rare: 1, price: 85000 },
  { id: 'boots', name: ['Futbol butsasi', 'Футбольные бутсы', 'Football boots'], rare: 0, price: 320000 },
  { id: 'phone', name: ['Smartfon', 'Смартфон', 'Smartphone'], rare: 0, price: 2490000 },
  { id: 'damas', name: ['O‘yinchoq Damas', 'Игрушечный Damas', 'Toy Damas van'], rare: 1, price: 96000 },
  { id: 'atlas', name: ['Atlas ro‘mol', 'Платок из атласа', 'Atlas silk scarf'], rare: 1, price: 140000 },
  { id: 'lagan', name: ['Rishton lagani', 'Риштанский ляган', 'Rishton plate'], rare: 1, price: 175000 },
  { id: 'dutor', name: ['Dutor', 'Дутар', 'Dutar'], rare: 2, price: 890000 },
  { id: 'doll', name: ['Milliy libosdagi qo‘g‘irchoq', 'Кукла в национальном наряде', 'Doll in national dress'], rare: 1, price: 120000 },
  { id: 'book', name: ['“O‘tkan kunlar” kitobi', 'Книга «Минувшие дни»', 'The novel “Bygone Days”'], rare: 0, price: 65000 },
  { id: 'headphones', name: ['Quloqchin', 'Наушники', 'Headphones'], rare: 0, price: 210000 },
  { id: 'sneakers', name: ['Krossovka', 'Кроссовки', 'Sneakers'], rare: 0, price: 380000 },
  { id: 'chopon', name: ['Zarbof chopon', 'Парчовый чапан', 'Brocade chopon robe'], rare: 2, price: 1250000 },
  { id: 'qozon', name: ['Osh qozoni', 'Казан для плова', 'Plov kazan'], rare: 1, price: 260000 },
  { id: 'samovar', name: ['Samovar', 'Самовар', 'Samovar'], rare: 2, price: 740000 },
  { id: 'doira', name: ['Doira', 'Дойра', 'Doira drum'], rare: 1, price: 230000 },
  { id: 'suzani', name: ['So‘zana', 'Сюзане', 'Suzani embroidery'], rare: 2, price: 960000 },
  { id: 'watch', name: ['Aqlli soat', 'Умные часы', 'Smart watch'], rare: 0, price: 450000 },
  { id: 'backpack', name: ['Ryukzak', 'Рюкзак', 'Backpack'], rare: 0, price: 155000 },
  { id: 'fruits', name: ['Quruq mevalar to‘plami', 'Набор сухофруктов', 'Dried fruit gift box'], rare: 0, price: 110000 },
];
