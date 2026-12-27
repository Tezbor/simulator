// What a long-distance driver may carry, and where to. Places are real, everything else is not.
import { PLAN_PASS, type RouteDef, type SectionDef, type Piece } from '../tezride/config';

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

export const ROADS: Record<'sam' | 'nam', RouteDef> = {
  sam: { id: 'fura-sam', from: 'toshkent', to: 'samarqand', km: 310, hours: 5.2, pitak: 0, pitakWait: 0, plan: PLAN_SAMARKAND, step: 1, needTrips: 0 },
  nam: { id: 'fura-nam', from: 'toshkent', to: 'namangan', km: 290, hours: 5.4, pitak: 0, pitakWait: 0, plan: PLAN_PASS, step: 1, needTrips: 0 },
};

export interface Load {
  id: string; name: Tr; about: Tr; road: 'sam' | 'nam'; pay: number;
  /** trips needed before somebody trusts him with it */
  need: number;
  /** how much harder a knock is on it */
  frail: number;
  /** how many cars of bandits come for it, and which */
  gang: string[];
  color: number; white: boolean; open?: boolean; icon: string;
  /** o'clock at the start */
  at: number;
}
const RED = 0xc4161f;
export const LOADS: Load[] = [
  { id: 'melon', icon: '🍉', name: ['Mirzacho‘l qovunlari', 'Дыни из Мирзачуля', 'Mirzachul melons'], about: ['Birinchi reys. Qovunni hech kim o‘g‘irlamaydi. Deyarli.', 'Первый рейс. Дыни никто не ворует. Почти.', 'A first trip. Nobody steals melons. Nearly nobody.'], road: 'sam', pay: 1_800_000, need: 0, frail: 1, gang: ['nexia'], color: 0x2d5fa8, white: true, open: true, at: 9 * 60 },
  { id: 'fargo', icon: '📦', name: ['Fargo posilkalari', 'Посылки Fargo', 'Fargo parcels'], about: ['Samarqandda 2 000 kishi kutyapti. +15 posilka hisobingizga.', 'В Самарканде ждут 2 000 человек. +15 посылок вам на счёт.', '2,000 people in Samarkand are waiting. +15 parcels to your name.'], road: 'sam', pay: 2_400_000, need: 1, frail: 1, gang: ['nexia', 'cobalt'], color: RED, white: true, at: 15 * 60 },
  { id: 'glass', icon: '🫖', name: ['Rishton kulollari sopoli', 'Риштанская керамика', 'Rishtan pottery'], about: ['4 000 ta choynak. Chuqurlardan ehtiyot bo‘ling!', '4 000 чайников. Берегитесь ям!', '4,000 teapots. Mind the bumps!'], road: 'nam', pay: 3_200_000, need: 2, frail: 1.8, gang: ['cobalt'], color: 0xf1ede2, white: false, at: 8 * 60 },
  { id: 'phones', icon: '📱', name: ['Bir fura telefon', 'Фура телефонов', 'A lorry full of phones'], about: ['Zokirning eski do‘stlari buni allaqachon biladi.', 'Старые друзья Закира уже в курсе.', 'Zokir’s old friends have already heard.'], road: 'sam', pay: 4_200_000, need: 3, frail: 1.2, gang: ['cobalt', 'lacetti', 'malibu'], color: 0x20242b, white: true, at: 18 * 60 + 30 },
  { id: 'osh', icon: '🍚', name: ['Katta to‘y oshi', 'Плов на большую свадьбу', 'Plov for a huge wedding'], about: ['Uch ming mehmon och. Osh esa soviyapti!', 'Три тысячи голодных гостей. А плов стынет!', 'Three thousand hungry guests. And the plov is cooling!'], road: 'nam', pay: 4_800_000, need: 5, frail: 1.4, gang: ['nexia', 'lacetti'], color: 0x1f7a4a, white: true, at: 5 * 60 + 30 },
  { id: 'secret', icon: '❓', name: ['Maxfiy yuk', 'Секретный груз', 'The secret load'], about: ['Ichida nima borligini hech kim aytmayapti. Juda og‘ir va qizil.', 'Что внутри, никто не говорит. Очень тяжёлое и красное.', 'Nobody will say what is inside. Very heavy, and red.'], road: 'sam', pay: 7_000_000, need: 7, frail: 1, gang: ['malibu', 'malibu', 'song', 'g63'], color: 0x3c4038, white: true, at: 20 * 60 },
];
