// Number plates. A beautiful number says more about its owner than the car it hangs on: what one costs,
// and how people look at it.
import { save } from '../shared/store';

type Row = readonly [string, string, string];

/** What hangs on the uncle's Spark. */
export const PLAIN = '01 K 482 HB';

/** The ones in the shop window, with what people say about them. */
export const WINDOW: readonly { text: string; say: Row }[] = [
  { text: '01 777 UZZ', say: ['Yo‘l o‘zi ochiladi', 'Дорога сама расступается', 'The road opens by itself'] },
  { text: '01 001 AAA', say: ['Navbatda ham birinchi', 'Первый даже в очереди', 'First, even in a queue'] },
  { text: '01 007 BOS', say: ['Bond emas, boshliq', 'Не Бонд, а босс', 'Not Bond. The boss'] },
  { text: '01 777 BXT', say: ['Baxt, yetti karra', 'Счастье в семь раз', 'Happiness, seven times over'] },
  { text: '01 888 LUX', say: ['Magnitolasi ham lyuks', 'У него и магнитола люкс', 'Even the radio is de luxe'] },
  { text: '01 555 ZOR', say: ['Uchta besh: a’lochi bola', 'Три пятёрки: отличник', 'Three top marks: a model pupil'] },
  { text: '01 999 GAZ', say: ['Metan ham, tezlik ham', 'И метан, и скорость', 'Methane and speed'] },
  { text: '01 001 PUL', say: ['Pul pulni topadi', 'Деньги к деньгам', 'Money finds money'] },
  { text: '01 700 BOY', say: ['Hozircha faqat raqami boy', 'Пока богат только номер', 'So far only the number is rich'] },
  { text: '01 100 TEZ', say: ['Kuryerga xuddi shu kerak', 'То, что нужно курьеру', 'Just what a courier needs'] },
  { text: '01 005 OSH', say: ['Soat beshda to‘y oshi', 'В пять утра — свадебный плов', 'Wedding plov at five in the morning'] },
  { text: '01 300 TOY', say: ['Uch yuz kishi, kam emas', 'Триста гостей, не меньше', 'Three hundred guests, no fewer'] },
  { text: '01 101 ISH', say: ['Dushanbadan boshlayman', 'Начну с понедельника', 'I will start on Monday'] },
  { text: '01 404 YOQ', say: ['Raqam topilmadi', 'Номер не найден', 'Number not found'] },
  { text: '01 010 QRZ', say: ['O‘zi ham qarzga olingan', 'Сам номер тоже в долг', 'Bought on credit as well'] },
  { text: '01 012 OKA', say: ['Hammaga aka', 'Всем старший брат', 'Everybody’s big brother'] },
];

const M = 1_000_000;
const TOP: Record<string, number> = { '777': 118, '001': 98, '007': 88, '999': 60, '888': 56, '555': 50, '111': 48, '666': 21 };
/** Words that sell. */
const WORDS = ['UZZ', 'BOS', 'BXT', 'LUX', 'ZOR', 'PUL', 'BOY', 'TEZ', 'OSH', 'TOY', 'GAZ', 'OKA', 'AKA', 'XAN', 'BEK', 'SHR', 'VIP', 'UZB', 'QRZ', 'YOQ', 'ISH', 'ONA', 'TOM', 'QIZ', 'ZAR'];
const RUDE = ['SIK', 'QOT', 'KOT', 'KUT', 'QUT', 'AMK', 'AMJ', 'XUY', 'HUY', 'HUI', 'XUI', 'BLD', 'BLA', 'PZD', 'EBL', 'YBL', 'FUK', 'FUC', 'FAK', 'SEX', 'SUK', 'CYK', 'KKK', 'SSS', 'GAY', 'GEY', 'JAL', 'DAL', 'ISI', 'NAZ', 'XXX', 'ASS', 'POP'];

/** The first two digits: the region a car is registered in. */
export const CODES: readonly (readonly [string, Row])[] = [
  ['01', ['Toshkent shahri', 'Город Ташкент', 'Tashkent city']], ['10', ['Toshkent viloyati', 'Ташкентская обл.', 'Tashkent region']], ['20', ['Sirdaryo', 'Сырдарья', 'Syrdarya']], ['25', ['Jizzax', 'Джизак', 'Jizzakh']],
  ['30', ['Samarqand', 'Самарканд', 'Samarkand']], ['40', ['Farg‘ona', 'Фергана', 'Fergana']], ['50', ['Namangan', 'Наманган', 'Namangan']], ['60', ['Andijon', 'Андижан', 'Andijan']], ['70', ['Qashqadaryo', 'Кашкадарья', 'Kashkadarya']],
  ['75', ['Surxondaryo', 'Сурхандарья', 'Surkhandarya']], ['80', ['Buxoro', 'Бухара', 'Bukhara']], ['85', ['Navoiy', 'Навои', 'Navoi']], ['90', ['Xorazm', 'Хорезм', 'Khorezm']], ['95', ['Qoraqalpog‘iston', 'Каракалпакстан', 'Karakalpakstan']],
];

export interface Parsed { region: string; digits: string; letters: string }
export function parse(text: string): Parsed | null {
  const m = /^(\d\d) (?:([A-Z]) (\d{3}) ([A-Z]{2})|(\d{3}) ([A-Z]{3}))$/.exec(text);
  return m ? { region: m[1], digits: m[3] ?? m[5], letters: m[2] ? m[2] + m[4] : m[6] } : null;
}
/** Nobody gets a number with this on it. */
export const rude = (text: string): boolean => { const p = parse(text); return !!p && RUDE.includes(p.letters); };

/** What a number costs: round, mirrored and triple ones are dear, words dearer, Tashkent dearest. */
export function priceOf(text: string): number {
  const p = parse(text);
  if (!p) return 0;
  const [a, b, c] = p.digits, [x, y, z] = p.letters;
  const run = +b - +a === +c - +b && Math.abs(+b - +a) === 1;
  let k = TOP[p.digits] ?? (a === b && b === c ? 38 : p.digits.startsWith('00') ? 20 : b === '0' && c === '0' ? 17 : p.digits.startsWith('0') && c === '0' ? 12 : run ? 9 : a === c ? 6.5 : b === c || a === b ? 3 : 1.2);
  k *= WORDS.includes(p.letters) ? 1.9 : x === y && y === z ? 2.3 : x === z || y === z || x === y ? 1.25 : 1;
  k *= p.region === '01' ? 1 : p.region === '10' ? 0.7 : 0.55;
  const n = k * M;
  return n > 20 * M ? Math.round(n / M) * M : Math.round(n / 100_000) * 100_000;
}

/** 0 for any old number, 1 for one the whole city knows. */
export function fameOf(text: string): number {
  const n = priceOf(text);
  return n <= 3 * M ? 0 : Math.min(1, Math.log10(n / (3 * M)) / 1.75);
}
/** The one on the courier's car. */
export const plateNow = (): string => save().courier.plate || PLAIN;
export const plateFame = (): number => fameOf(plateNow());

/** The number on a car and the others in the drawer. */
export interface Numbers { plate: string; plates: string[] }
/** Buys a number and screws it on. */
export function buyPlate(text: string, purse: { money: number }, own: Numbers, credit = 0): boolean {
  if (!parse(text) || rude(text)) return false;
  if (!own.plates.includes(text)) {
    const n = priceOf(text);
    if (purse.money + credit < n) return false;
    purse.money -= n;
    own.plates.push(text);
  }
  own.plate = text;
  return true;
}
