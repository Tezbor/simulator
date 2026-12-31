// What a long-distance driver may carry, and where to. Places are real, everything else is not.
import { BOXES } from '../engine/lorry';
import type { Place } from '../../server/src/wire';
import type { SectionDef, Piece } from '../tezride/config';

type Tr = [string, string, string];
const S = (s: number): Piece => ({ s });
const A = (a: number, r: number): Piece => ({ a, r });

/** Tashkent – Samarkand: the plain, the Gates of Tamerlane, the valley. */
export const PLAN_SAMARKAND: SectionDef[] = [
  { region: 'city', name: 'Toshkent', pieces: [S(280), A(9, 420), S(90)] },
  { region: 'steppe', look: 'cotton', pieces: [S(120), A(-20, 330), S(210), A(18, 340), S(150)], rise: -3 },
  { region: 'village', name: 'Chinoz', pieces: [S(100), A(-11, 270), S(110)] },
  { region: 'steppe', look: 'steppe', pieces: [S(190), A(22, 330), S(260), A(-26, 320), S(210)], rise: 3 },
  { region: 'village', name: 'Guliston', pieces: [S(110), A(12, 270), S(100)] },
  { region: 'steppe', look: 'wheat', pieces: [S(210), A(-18, 340), S(260), A(24, 320), S(190)], rise: 6 },
  { region: 'village', name: 'Jizzax', pieces: [S(110), A(-12, 270), S(100)] },
  { region: 'pass', name: 'Temir darvoza', terr: [24, 22], pieces: [S(110), A(34, 95), S(60), A(-62, 80), S(70), A(38, 90), S(90)], rise: 14 },
  { region: 'valley', look: 'orchard', pieces: [S(170), A(20, 330), S(230), A(-22, 320), S(150)], rise: -8 },
  { region: 'village', name: 'Bulung‘ur', pieces: [S(100), A(12, 270), S(110)] },
  { region: 'valley', look: 'wheat', pieces: [S(180), A(-20, 330), S(210), A(16, 340), S(120)] },
  { region: 'city', name: 'Samarqand', pieces: [S(140), A(-9, 420), S(280)] },
];

export interface Load {
  id: string; name: Tr; about: Tr; /** from Tashkent; everything else goes there */ to: Place; pay: number;
  /** trips needed before somebody trusts him with it */
  need: number;
  /** how much harder a knock is on it */
  frail: number;
  /** how many cars of bandits come for it, and which */
  gang: string[];
  /** which trailer (engine/lorry.ts) */
  box: string; color: number; white: boolean; open?: boolean; icon: string;
  /** o'clock at the start */
  at: number;
}
export const LOADS: Load[] = [
  { id: 'melon', icon: '🍉', name: ['Mirzacho‘l qovunlari', 'Дыни из Мирзачуля', 'Mirzachul melons'], about: ['Birinchi reys. Qovunni hech kim o‘g‘irlamaydi. Deyarli.', 'Первый рейс. Дыни никто не ворует. Почти.', 'A first trip. Nobody steals melons. Nearly nobody.'], to: 'samarqand', pay: 1_800_000, need: 0, frail: 1, gang: ['nexia'], box: 'melon', ...BOXES.melon, at: 9 * 60 },
  { id: 'fargo', icon: '📦', name: ['Fargo posilkalari', 'Посылки Fargo', 'Fargo parcels'], about: ['Samarqandda 2 000 kishi kutyapti. +15 posilka hisobingizga.', 'В Самарканде ждут 2 000 человек. +15 посылок вам на счёт.', '2,000 people in Samarkand are waiting. +15 parcels to your name.'], to: 'samarqand', pay: 2_400_000, need: 1, frail: 1, gang: ['nexia', 'cobalt'], box: 'fargo', ...BOXES.fargo, at: 15 * 60 },
  { id: 'glass', icon: '🫖', name: ['Rishton kulollari sopoli', 'Риштанская керамика', 'Rishtan pottery'], about: ['4 000 ta choynak. Chuqurlardan ehtiyot bo‘ling!', '4 000 чайников. Берегитесь ям!', '4,000 teapots. Mind the bumps!'], to: 'namangan', pay: 3_200_000, need: 2, frail: 1.8, gang: ['cobalt'], box: 'glass', ...BOXES.glass, at: 8 * 60 },
  { id: 'phones', icon: '📱', name: ['Bir fura telefon', 'Фура телефонов', 'A lorry full of phones'], about: ['Zokirning eski do‘stlari buni allaqachon biladi.', 'Старые друзья Закира уже в курсе.', 'Zokir’s old friends have already heard.'], to: 'samarqand', pay: 4_200_000, need: 3, frail: 1.2, gang: ['cobalt', 'lacetti', 'malibu'], box: 'phones', ...BOXES.phones, at: 18 * 60 + 30 },
  { id: 'osh', icon: '🍚', name: ['Katta to‘y oshi', 'Плов на большую свадьбу', 'Plov for a huge wedding'], about: ['Uch ming mehmon och. Osh esa soviyapti!', 'Три тысячи голодных гостей. А плов стынет!', 'Three thousand hungry guests. And the plov is cooling!'], to: 'namangan', pay: 4_800_000, need: 5, frail: 1.4, gang: ['nexia', 'lacetti'], box: 'osh', ...BOXES.osh, at: 5 * 60 + 30 },
  { id: 'secret', icon: '❓', name: ['Maxfiy yuk', 'Секретный груз', 'The secret load'], about: ['Ichida nima borligini hech kim aytmayapti. Juda og‘ir va qizil.', 'Что внутри, никто не говорит. Очень тяжёлое и красное.', 'Nobody will say what is inside. Very heavy, and red.'], to: 'samarqand', pay: 7_000_000, need: 7, frail: 1, gang: ['malibu', 'malibu', 'song', 'g63'], box: 'secret', ...BOXES.secret, at: 20 * 60 },
];
const back = (id: string, icon: string, name: Tr, about: Tr, pay: number, frail: number, gang: string[], box: string, at: number): Load => ({ id, icon, name, about, to: 'toshkent', pay, need: 0, frail, gang, box, ...BOXES[box], at });
/** What the other cities send to the capital. */
const BACK: Partial<Record<Place, Load>> = {
  samarqand: back('non', '🫓', ['Samarqand noni', 'Самаркандские лепёшки', 'Samarkand bread'], ['10 000 ta issiq non. Hidiga chidang, yemang!', '10 000 горячих лепёшек. Терпите запах, не ешьте!', '10,000 warm loaves. Mind the smell, do not eat them!'], 2_600_000, 1, ['nexia', 'cobalt'], 'glass', 7 * 60),
  buxoro: back('gilam', '🧶', ['Buxoro gilamlari', 'Бухарские ковры', 'Bukhara carpets'], ['300 ta gilam. Aytishlaricha, bittasi uchadi.', '300 ковров. Говорят, один из них летает.', '300 carpets. They say one of them flies.'], 3_900_000, 1, ['cobalt', 'lacetti'], 'phones', 10 * 60),
  namangan: back('olma', '🍎', ['Namangan olmasi', 'Наманганские яблоки', 'Namangan apples'], ['O‘n tonna olma. Dovonda ehtiyot bo‘ling!', 'Десять тонн яблок. Осторожно на перевале!', 'Ten tonnes of apples. Careful on the pass!'], 2_700_000, 1.4, ['nexia'], 'melon', 9 * 60),
  andijon: back('pomidor', '🍅', ['Andijon pomidori', 'Андижанские помидоры', 'Andijan tomatoes'], ['Yo sog‘ yetadi, yo tomat bo‘lib yetadi.', 'Доедут целыми или доедут томатной пастой.', 'They arrive whole, or they arrive as ketchup.'], 3_400_000, 1.8, ['cobalt'], 'fargo', 6 * 60),
  fargona: back('atlas', '🧣', ['Marg‘ilon atlasi', 'Маргиланский атлас', 'Margilan silk'], ['Ming kelinning ko‘ylagi shu furada.', 'В этой фуре платья для тысячи невест.', 'A thousand brides are waiting for this silk.'], 3_600_000, 1.1, ['lacetti', 'cobalt'], 'osh', 14 * 60),
};
export const loadsFrom = (p: Place): Load[] => (p === 'toshkent' ? LOADS : BACK[p] ? [BACK[p]!] : []);

/** One trip on the highway: what is left of the load, and what happened on the way. */
export interface Trip { load: Load; from: Place; to: Place; cargo: number; first: boolean; shoved: number; spent: number; extra: number }
export const SHOVED = 150_000;
export function settle(r: Trip): { pay: number; bonus: number; sum: number } {
  const round = (n: number): number => Math.round(n / 1000) * 1000, pay = round(r.load.pay * Math.max(0.25, r.cargo / 100)), bonus = r.first ? round(r.load.pay * 0.3) : 0;
  return { pay, bonus, sum: Math.max(100_000, pay + bonus + r.shoved * SHOVED + r.extra - r.spent) };
}
/** Between two towns: the trip that comes out of the highway, or the wish to begin at the depot. */
export const carry: { trip: Trip | null; start: boolean } = { trip: null, start: false };
