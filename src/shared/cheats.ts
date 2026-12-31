// Secret words. The game is played alone, so nobody is cheated but oneself: a word typed into the settings changes the
// purse, the garage or the street. Money from a code is not earned, so it counts for no medal and no goal.
import { addTable, som, t } from './i18n';
import { inStory, persist, save } from './store';
import { CAR_LADDER } from '../life/data';
import { EMOTES } from './emotes';

export type Part = 'courier' | 'depo' | 'tezride' | 'story';
/** What a code does to a shift that is being driven; false when it could do nothing, a text when it may not. */
export type Live = (id: CheatId) => boolean | string;
/** Money and cars come with the parcels now, for everybody alike: these words are known but do nothing any more. */
const GONE: readonly string[] = ['money', 'rich', 'cars'];
export type CheatId = 'money' | 'rich' | 'debt' | 'fix' | 'cars' | 'lion' | 'police' | 'turbo' | 'party';

/** the word, and whether it only works behind the wheel or on foot */
export const CHEATS: readonly { id: CheatId; code: string; live?: boolean }[] = [
  { id: 'money', code: 'PULBOR' },
  { id: 'rich', code: 'BOYVACHCHA' },
  { id: 'debt', code: 'QARZYOQ' },
  { id: 'fix', code: 'YANGIDEK' },
  { id: 'cars', code: 'GARAJ' },
  { id: 'lion', code: 'SHERYURAK', live: true },
  { id: 'police', code: 'TANISHIMBOR', live: true },
  { id: 'turbo', code: 'UCHAMIZ', live: true },
  { id: 'party', code: 'BAZM' },
];

addTable({
  'cheat.title': ['Promokod va chit kodlar', 'Промокоды и чит-коды', 'Promo and cheat codes'],
  'cheat.text': ['Sirli so‘zni yozing. Pul va mashinalar endi hamma uchun bir xil: faqat posilka bilan ochiladi.', 'Введите секретное слово. Деньги и машины теперь у всех одинаково: только за посылки.', 'Type a secret word. Money and cars are the same for everybody now: they come with the parcels.'],
  'cheat.gone': ['Bu kod endi ishlamaydi: pul va mashina faqat posilka bilan keladi', 'Этот код больше не работает: деньги и машины только за посылки', 'This code no longer works: money and cars come with parcels only'],
  'cheat.hint': ['Birinchisi bizdan: BAZM', 'Первое дарим: BAZM', 'The first one is on us: BAZM'],
  'cheat.ph': ['Kod', 'Код', 'Code'],
  'cheat.go': ['Ishga tushirish', 'Активировать', 'Activate'],
  'cheat.bad': ['Bunaqa kod yo‘q', 'Такого кода нет', 'There is no such code'],
  'cheat.found': ['Topgan kodlaringiz', 'Найденные коды', 'Codes you have found'],
  'cheat.live': ['Bu kod smena paytida ishlaydi', 'Этот код работает во время смены', 'This code works during a shift'],
  'cheat.on': ['Kod ishladi! {0}', 'Код сработал! {0}', 'Code activated! {0}'],
  'cheat.money': ['Hamyonga +{0}', 'В кошелёк +{0}', '+{0} in the wallet'],
  'cheat.debt': ['Barcha qarzlar yopildi', 'Все долги закрыты', 'All debts are gone'],
  'cheat.fix': ['Mashina yangidek, bak to‘la', 'Машина как новая, бак полный', 'The car is like new and the tank is full'],
  'cheat.cars': ['Hamma mashina hovlingizda', 'Все машины у вас во дворе', 'Every car is in your yard'],
  'cheat.lion': ['Shu smenada charchamaysiz ham, yiqilmaysiz ham', 'В эту смену вы не устаёте и не падаете', 'No tiredness and no pain for this shift'],
  'cheat.police': ['Tanishingiz bor ekan: bu smenada politsiya sizni tanimaydi', 'У вас есть знакомый: полиция вас сегодня не замечает', 'You know somebody: the police will not notice you this shift'],
  'cheat.turbo': ['Motor uchadi! Shu smenaga', 'Мотор летит! До конца смены', 'The engine flies, for this shift'],
  'cheat.party': ['Bazm! Hamma raqslar ochildi', 'Гуляем! Открыты все танцы', 'Party! Every dance is open'],
});

const plain = (s: string): string => s.toUpperCase().replace(/[^A-Z]/g, '');

export const isCheat = (text: string): boolean => !/\d/.test(text) && CHEATS.some((x) => x.code === plain(text));
/** Types a code in. Returns what to tell the player, and whether it worked. */
export function typeCheat(text: string, part: Part | null, live?: Live): { ok: boolean; say: string } {
  const c = CHEATS.find((x) => x.code === plain(text)), d = save();
  if (!c) return { ok: false, say: t('cheat.bad') };
  if (GONE.includes(c.id)) return { ok: false, say: t('cheat.gone') };
  const now = c.live || c.id === 'fix' ? live?.(c.id) : true;
  if (typeof now === 'string') return { ok: false, say: now };
  if (c.live && !now) return { ok: false, say: t('cheat.live') };
  const say = apply(c.id, part, live);
  if (!d.codes.includes(c.id)) d.codes = [...d.codes, c.id];
  persist();
  return { ok: true, say: t('cheat.on', say) };
}

function apply(id: CheatId, part: Part | null, live?: Live): string {
  // Fargo has one courier, in the city and in the story
  const d = save(), c = d.story.courier;
  if (id === 'money' || id === 'rich') {
    const n = id === 'rich' ? 1_000_000_000 : 50_000_000;
    // from the start page every game gets its share
    if (!part || part === 'courier' || part === 'story' || inStory()) c.money += n;
    if (!part || (part === 'depo' && !inStory())) d.depo.market.money += n;
    if (!part || part === 'tezride') d.tezride.coins += id === 'rich' ? 5_000 : 500;
    return t('cheat.money', som(n));
  }
  if (id === 'debt') {
    for (const l of [d.depo.home, d.story.home]) l.homeLoan = { left: 0, pay: 0 };
    for (const p of [d.depo.market, d.story]) p.money = Math.max(0, p.money);
    return t('cheat.debt');
  }
  if (id === 'fix') { c.damage = 0; c.fuel = 1; c.flat = false; return t('cheat.fix'); }
  if (id === 'cars') { c.cars = CAR_LADDER.map((x) => x.id); return t('cheat.cars'); }
  if (id === 'party') { d.emotes = EMOTES.map((e) => e.id); live?.('party'); return t('cheat.party'); }
  return t('cheat.' + id);
}
