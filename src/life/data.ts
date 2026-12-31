// The ladder of a life in Tashkent: where a person lives, what it costs, what the bank lends. Rounded
// real prices of December 2026, in so‘m. One day that is played stands for a month of work.

export type HomeId = 'room' | 'studio' | 'one' | 'flat' | 'hovli' | 'house' | 'villa' | 'saroy';
/** The rooms one walks through inside: the big houses share those of the smaller ones. */
export type Inside = Exclude<HomeId, 'hovli' | 'villa' | 'saroy'>;
export const insideOf = (id: HomeId): Inside => (id === 'hovli' ? 'flat' : id === 'villa' || id === 'saroy' ? 'house' : id);
export interface Home { id: HomeId; rent: number; price: number; sign: string }
export const HOMES: readonly Home[] = [
  // one bed in a room for five
  { id: 'room', rent: 600_000, price: 0, sign: '🧦' },
  { id: 'studio', rent: 3_500_000, price: 0, sign: '🛋️' },
  { id: 'one', rent: 5_500_000, price: 0, sign: '🚪' },
  // 55 m² at 13 million a metre
  { id: 'flat', rent: 0, price: 715_000_000, sign: '🔑' },
  { id: 'hovli', rent: 0, price: 1_900_000_000, sign: '🏡' },
  { id: 'house', rent: 0, price: 3_200_000_000, sign: '🏙️' },
  { id: 'villa', rent: 0, price: 7_500_000_000, sign: '🏊' },
  { id: 'saroy', rent: 0, price: 18_000_000_000, sign: '🏰' },
];
export const homeOf = (id: HomeId): Home => HOMES.find((h) => h.id === id) ?? HOMES[0];
export const homeRank = (id: HomeId): number => HOMES.findIndex((h) => h.id === id);

/** A month: the working days in it, and what goes out of the pocket besides the rent. */
export const MONTH = { days: 26, food: 2_400_000, family: 1_500_000 };
/** Yearly rates and the share the buyer brings. */
export const BANK = { homeShare: 0.2, homeRate: 0.19, homeMonths: 180 };
/** The same payment every month until the debt is gone. */
export function payment(debt: number, rate: number, months: number): number {
  const r = rate / 12;
  return Math.round((debt * r) / (1 - Math.pow(1 + r, -months)) / 1000) * 1000;
}

/** Where a Depo+ shop can stand, by longitude and latitude. Every shop brings its month's profit once a manager runs it. */
export interface Region { id: string; name: readonly [string, string, string]; lon: number; lat: number; cost: number; profit: number }
export const REGIONS: readonly Region[] = [
  { id: 'tas', name: ['Toshkent shahri', 'Город Ташкент', 'Tashkent city'], lon: 69.28, lat: 41.31, cost: 420_000_000, profit: 190_000_000 },
  { id: 'tvl', name: ['Toshkent viloyati', 'Ташкентская область', 'Tashkent region'], lon: 70.05, lat: 41.55, cost: 330_000_000, profit: 130_000_000 },
  { id: 'sam', name: ['Samarqand', 'Самарканд', 'Samarkand'], lon: 66.97, lat: 39.65, cost: 340_000_000, profit: 140_000_000 },
  { id: 'and', name: ['Andijon', 'Андижан', 'Andijan'], lon: 72.5, lat: 40.76, cost: 310_000_000, profit: 125_000_000 },
  { id: 'far', name: ['Farg‘ona', 'Фергана', 'Fergana'], lon: 71.6, lat: 40.3, cost: 310_000_000, profit: 125_000_000 },
  { id: 'nam', name: ['Namangan', 'Наманган', 'Namangan'], lon: 71.35, lat: 41.05, cost: 300_000_000, profit: 120_000_000 },
  { id: 'bux', name: ['Buxoro', 'Бухара', 'Bukhara'], lon: 64.3, lat: 39.9, cost: 300_000_000, profit: 115_000_000 },
  { id: 'qas', name: ['Qashqadaryo', 'Кашкадарья', 'Kashkadarya'], lon: 65.8, lat: 38.8, cost: 270_000_000, profit: 105_000_000 },
  { id: 'xor', name: ['Xorazm', 'Хорезм', 'Khorezm'], lon: 60.7, lat: 41.5, cost: 270_000_000, profit: 100_000_000 },
  { id: 'sur', name: ['Surxondaryo', 'Сурхандарья', 'Surkhandarya'], lon: 67.4, lat: 37.9, cost: 260_000_000, profit: 95_000_000 },
  { id: 'nav', name: ['Navoiy', 'Навои', 'Navoi'], lon: 64.6, lat: 41.6, cost: 260_000_000, profit: 95_000_000 },
  { id: 'jiz', name: ['Jizzax', 'Джизак', 'Jizzakh'], lon: 67.6, lat: 40.35, cost: 250_000_000, profit: 90_000_000 },
  { id: 'sir', name: ['Sirdaryo', 'Сырдарья', 'Syrdarya'], lon: 68.7, lat: 40.35, cost: 240_000_000, profit: 85_000_000 },
  { id: 'qqr', name: ['Qoraqalpog‘iston', 'Каракалпакстан', 'Karakalpakstan'], lon: 58.6, lat: 43.7, cost: 250_000_000, profit: 85_000_000 },
];
/** The border of Uzbekistan, roughly, for the small map of the shops. */
export const BORDER: readonly [number, number][] = [[55.97, 45], [55.93, 41.32], [57.1, 41.32], [56.93, 41.83], [57.79, 42.17], [58.63, 42.75], [59.98, 42.22], [60.08, 41.43], [60.47, 41.22], [61.55, 41.27], [61.88, 41.08], [62.37, 40.05], [63.52, 39.36], [64.17, 38.89], [65.22, 38.4], [66.55, 37.97], [66.52, 37.36], [67.08, 37.36], [67.83, 37.14], [68.39, 38.16], [68.18, 38.9], [67.44, 39.14], [67.7, 39.58], [68.54, 39.53], [69.01, 40.09], [69.33, 40.73], [70.67, 40.96], [70.46, 40.5], [70.6, 40.22], [71.01, 40.24], [71.77, 40.15], [73.06, 40.87], [71.87, 41.39], [71.16, 41.14], [70.42, 41.52], [71.26, 42.17], [70.96, 42.27], [70.39, 42.08], [69.07, 41.38], [68.63, 40.67], [68.26, 40.66], [67.99, 41.14], [66.71, 41.17], [66.51, 41.99], [66.02, 41.99], [66.1, 43], [64.9, 43.73], [62.01, 43.5], [61.06, 44.41], [58.69, 45.5]];

/** The cars a person climbs through, with what they cost at a Tashkent dealer. `spark` is the old one from an uncle. */
export interface CarPrice {
  id: string;
  name: string;
  price: number;
  /** how it drives, measured on the game's own road: top speed in km/h, seconds from 0 to 100, and 0–1 how well it drifts */
  feel: readonly [number, number, number];
  /** parcels to hand over until it is a present: his for good, with nothing to pay by the month */
  at: number;
  /** a better car gets the better-paid orders: the share on top of the pay */
  plus: number;
}
export const CAR_LADDER: readonly CarPrice[] = [
  { id: 'spark', name: 'Chevrolet Spark', price: 0, feel: [185, 11.4, 0], at: 0, plus: 0 },
  { id: 'nexia', name: 'Chevrolet Nexia', price: 78_000_000, feel: [195, 10.2, 0], at: 0, plus: 0.05 },
  { id: 'damas', name: 'Chevrolet Damas', price: 95_000_000, feel: [135, 14.2, 0], at: 0, plus: 0.1 },
  { id: 'cobalt', name: 'Chevrolet Cobalt', price: 152_000_000, feel: [195, 9.4, 0.15], at: 5, plus: 0.15 },
  { id: 'onix', name: 'Chevrolet Onix', price: 171_000_000, feel: [205, 8.9, 0.2], at: 15, plus: 0.2 },
  { id: 'lacetti', name: 'Chevrolet Lacetti', price: 190_000_000, feel: [215, 8.2, 0.3], at: 30, plus: 0.25 },
  { id: 'malibu', name: 'Chevrolet Malibu', price: 385_000_000, feel: [240, 6.9, 0.36], at: 45, plus: 0.33 },
  { id: 'song', name: 'BYD Song Plus', price: 420_000_000, feel: [220, 6.3, 0.42], at: 60, plus: 0.4 },
  { id: 'equinox', name: 'Chevrolet Equinox', price: 430_000_000, feel: [225, 6.6, 0.45], at: 78, plus: 0.48 },
  { id: 'han', name: 'BYD Han', price: 560_000_000, feel: [240, 4.0, 0.6], at: 95, plus: 0.55 },
  { id: 'li', name: 'Li L9', price: 850_000_000, feel: [260, 3.6, 0.72], at: 130, plus: 0.75 },
  { id: 'tahoe', name: 'Chevrolet Tahoe', price: 1_150_000_000, feel: [230, 5.2, 0.75], at: 148, plus: 0.95 },
  { id: 'm5', name: 'BMW M5', price: 1_900_000_000, feel: [350, 3.0, 1], at: 165, plus: 1.2 },
  { id: 'g63', name: 'Mercedes G63', price: 3_200_000_000, feel: [325, 3.3, 0.9], at: 200, plus: 1.6 },
];
export const carRank = (id: string): number => CAR_LADDER.findIndex((c) => c.id === id);
export const carPlus = (id: string): number => CAR_LADDER.find((c) => c.id === id)?.plus ?? 0;
export const carPrice = (id: string): number => CAR_LADDER.find((c) => c.id === id)?.price ?? 0;
