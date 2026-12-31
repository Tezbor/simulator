// Which city he works in. Each has its own streets and its own players; money, cars and friends come along.
import { PLACES, type Place } from '../../server/src/wire';
import { townOf } from '../shared/count';
import { h } from '../shared/dom';
import { addTable, som, t, tr } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { save } from '../shared/store';
import type { Sheet } from '../shared/ui';
import type { Game } from './game';
import { PARCELS, payFor, petrol, wayTo } from './ways';
import { PLACE_NAME } from './place';
import '../styles/towns.css';

addTable({
  'tw.title': ['Qaysi shaharda ishlaysiz?', 'В каком городе работаем?', 'Which city today?'],
  'tw.note': ['Pul, mashina va do‘stlar siz bilan boradi.', 'Деньги, машины и друзья едут с вами.', 'Your money, cars and friends come along.'],
  'tw.now': ['{0} kishi o‘ynayapti', 'играют: {0}', '{0} playing'], 'tw.here': ['Siz shu yerdasiz', 'Вы здесь', 'You are here'],
  'tw.to': ['{0}ga ketyapmiz…', 'Едем: {0}…', 'Off to {0}…'],
  'tw.friend': ['Do‘stingiz boshqa shaharda: {0}', 'Друг в другом городе: {0}', 'Your friend is in another city: {0}'],
  'tw.go': ['{0}ga borish', 'Поехать: {0}', 'Go to {0}'], 'tw.stay': ['Shu yerda qolaman', 'Останусь здесь', 'I stay here'],
  'tw.toshkent': ['Poytaxt: Chorsu, Navoiy teatri, Tashkent City', 'Столица: Чорсу, театр Навои, Tashkent City', 'The capital: Chorsu, Navoi Theatre, Tashkent City'],
  'tw.buxoro': ['Ark, Minorai Kalon, Labi Hovuz va Chor Minor', 'Арк, минарет Калян, Ляби-Хауз и Чор-Минор', 'The Ark, the Kalyan Minaret, Lyabi Hauz and Chor Minor'],
  'tw.namangan': ['Gullar shahri: Bobur bog‘i va Chorsu', 'Город цветов: парк Бабура и Чорсу', 'The town of flowers: Babur Park and Chorsu'],
  'tw.andijon': ['Bobur yurti: Jome majmuasi va eski shahar', 'Родина Бабура: комплекс Джами и старый город', 'Babur’s home: the Jome complex and the old town'],
  'tw.fargona': ['Chinorlar shahri: Al-Farg‘oniy bog‘i', 'Город чинар: парк аль-Фергани', 'The town of plane trees: Al-Farghani Park'],
  'tw.how': ['{0}ga qanday borasiz?', 'Как поедем: {0}?', 'How do you get to {0}?'], 'tw.km': ['{0} km', '{0} км', '{0} km'], 'tw.via': ['{0} orqali', 'через {0}', 'through {0}'],
  'tw.drive': ['O‘zim haydayman', 'Поеду сам', 'I drive it myself'],
  'tw.drive.s': ['{0} posilka olib borasiz: {1} gacha. Istalgan payt o‘tkazib yuborsa bo‘ladi.', 'Везёте {0} посылок: до {1}. Пропустить можно в любой момент.', 'Take {0} parcels along: up to {1}. You can skip at any time.'],
  'tw.skip': ['Darrov yetib boraman', 'Сразу на месте', 'Be there at once'], 'tw.skip.s': ['Faqat benzin puli: {0}', 'Только бензин: {0}', 'Only the petrol: {0}'], 'tw.skip.f': ['Bu safar bepul', 'В этот раз бесплатно', 'Free this time'],
  'tw.samarqand': ['Registon, Go‘ri Amir, Bibixonim va Shohi Zinda', 'Регистан, Гур-Эмир, Биби-Ханым и Шахи-Зинда', 'Registan, Gur-e-Amir, Bibi-Khanym and Shah-i-Zinda'],
});

/** What each is known by, in a few strokes. */
const MARK: Record<Place, string> = {
  toshkent: '<path d="M32 6v12M29 18h6l1.5 14h-9zM26 32h12v5H26zM29 37l-7 21M35 37l7 21M32 37v21M12 58h40"/>',
  samarqand: '<path d="M8 58h48M20 58V34h24v24M27 58V46a5 5 0 0 1 10 0v12M20 34c0-11 6-15 12-20 6 5 12 9 12 20zM32 14V8M32 14v20M26 18c-2 5-2 10-2 16M38 18c2 5 2 10 2 16M10 58V26h5v32M49 58V26h5v32M10 26l2.5-5 2.5 5M49 26l2.5-5 2.5 5"/>',
  buxoro: '<path d="M10 58h44M26 58l2.5-40h7L38 58M26.5 18h11l-1.5-4h-8zM29 14c0-4 1.5-5 3-7 1.500 2 3 3 3 7M27.500 28h9M27 38h10M26.500 48h11M10 58V44h12v14M42 58V44h12v14M13 44c0-4 2-5 3-7 1 2 3 3 3 7M45 44c0-4 2-5 3-7 1 2 3 3 3 7"/>',
  namangan: '<path d="M32 58V34M32 48c-8 0-12-4-13-10 7 0 12 3 13 10zM32 52c8 0 12-4 13-10-7 0-12 3-13 10z"/><circle cx="32" cy="22" r="5"/><path d="M32 17c-4-4-3-9 0-11 3 2 4 7 0 11zM37 22c4-4 9-3 11 0-2 3-7 4-11 0zM27 22c-4-4-9-3-11 0 2 3 7 4 11 0zM35.500 25.500c5 0 7 4 6 8-4 0-7-3-6-8zM28.500 25.500c-5 0-7 4-6 8 4 0 7-3 6-8z"/>',
  andijon: '<path d="M8 58h48M14 58V36h36v22M26 58V46a6 6 0 0 1 12 0v12M22 36c0-10 5-13 10-19 5 6 10 9 10 19M32 17v-6M14 36v-8M50 36v-8M12 28h4M48 28h4"/>',
  fargona: '<path d="M32 58V36M32 46l-8-7M32 42l8-7M20 38c-7 0-11-5-10-10 1-4 4-6 7-6 0-8 6-13 14-13s15 4 15 12c5 0 8 3 8 8s-4 9-10 9zM14 58h36"/>',
};
export const markOf = (p: Place): string => `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MARK[p]}</svg>`;

export function openTowns(g: Game): void {
  const here = g.city.place.id;
  sfx.tap();
  const s: Sheet = g.modal([h('p', { class: 'goal-note' }, t('tw.note')), h('div', { class: 'tw-list' }, ...PLACES.map((p) => h('button', {
    type: 'button', class: 'tw-card tw-' + p + (p === here ? ' on' : ''), 'aria-pressed': String(p === here), onclick: () => { s.close(); if (p !== here) askWay(g, p); },
  }, h('i', { html: markOf(p) }), h('b', null, tr(PLACE_NAME[p])), h('span', null, t('tw.' + p)), h('small', null, p === here ? t('tw.here') : townOf(p) ? t('tw.now', townOf(p)) : ''))))],
  { title: t('tw.title'), dismissable: true, cls: 'tw-sheet' });
}

/** Down the long road himself, or there at once for the price of the petrol. Nobody is left stranded for want of money. */
export function askWay(g: Game, to: Place, room = '', stay?: () => void): void {
  const here = g.city.place.id, way = wayTo(here, to), c = save().courier, cost = petrol(g.spec, way.km), free = c.money < cost, name = tr(PLACE_NAME[to]);
  let done = false;
  const go = (drive: boolean) => (): void => { done = true; s.close(); if (!drive && !free) g.pay(-cost, 'fuel', true); g.travel?.(to, room, drive); };
  const s: Sheet = g.modal([
    h('p', { class: 'tw-from' }, `${tr(PLACE_NAME[here])} → ${name} · ${t('tw.km', way.km)}${way.via.length ? ' · ' + t('tw.via', way.via.map((p) => tr(PLACE_NAME[p])).join(', ')) : ''}`),
    h('div', { class: 'tw-way' },
      h('button', { type: 'button', class: 'go', onclick: go(true) }, h('i', null, '🛣️'), h('b', null, t('tw.drive')), h('span', null, t('tw.drive.s', PARCELS, som(payFor(way.km))))),
      h('button', { type: 'button', onclick: go(false) }, h('i', null, '⏭️'), h('b', null, t('tw.skip')), h('span', null, free ? t('tw.skip.f') : t('tw.skip.s', som(cost))))),
  ], { title: t('tw.how', name), dismissable: true, cls: 'tw-sheet', onClose: () => { if (!done) stay?.(); } });
}

/** A link or a friend leads into another city. */
export function askTown(g: Game, to: Place, room: string, stay: () => void): void {
  const name = tr(PLACE_NAME[to]);
  let done = false;
  const s: Sheet = g.modal([
    h('i', { class: 'tw-big', html: markOf(to) }),
    h('button', { type: 'button', class: 'btn btn-go btn-lg btn-block', onclick: () => { done = true; s.close(); askWay(g, to, room, stay); } }, t('tw.go', name)),
    h('button', { type: 'button', class: 'btn btn-ghost btn-block', onclick: () => s.close() }, t('tw.stay')),
  ], { title: t('tw.friend', name), dismissable: true, cls: 'tw-sheet', onClose: () => { if (!done) stay(); } });
}
