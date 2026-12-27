// Which city he works in. Each has its own streets and its own players; money, cars and friends come along.
import { PLACES, type Place } from '../../server/src/wire';
import { townOf } from '../shared/count';
import { h } from '../shared/dom';
import { addTable, t, tr } from '../shared/i18n';
import { sfx } from '../shared/audio';
import type { Sheet } from '../shared/ui';
import type { Game } from './game';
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
  'tw.samarqand': ['Registon, Go‘ri Amir, Bibixonim va Shohi Zinda', 'Регистан, Гур-Эмир, Биби-Ханым и Шахи-Зинда', 'Registan, Gur-e-Amir, Bibi-Khanym and Shah-i-Zinda'],
});

/** What each is known by, in a few strokes. */
const MARK: Record<Place, string> = {
  toshkent: '<path d="M32 6v12M29 18h6l1.5 14h-9zM26 32h12v5H26zM29 37l-7 21M35 37l7 21M32 37v21M12 58h40"/>',
  samarqand: '<path d="M8 58h48M20 58V34h24v24M27 58V46a5 5 0 0 1 10 0v12M20 34c0-11 6-15 12-20 6 5 12 9 12 20zM32 14V8M32 14v20M26 18c-2 5-2 10-2 16M38 18c2 5 2 10 2 16M10 58V26h5v32M49 58V26h5v32M10 26l2.5-5 2.5 5M49 26l2.5-5 2.5 5"/>',
};
export const markOf = (p: Place): string => `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MARK[p]}</svg>`;

export function openTowns(g: Game): void {
  const here = g.city.place.id;
  sfx.tap();
  const s: Sheet = g.modal([h('p', { class: 'goal-note' }, t('tw.note')), h('div', { class: 'tw-list' }, ...PLACES.map((p) => h('button', {
    type: 'button', class: 'tw-card tw-' + p + (p === here ? ' on' : ''), 'aria-pressed': String(p === here), onclick: () => { s.close(); if (p !== here) g.travel?.(p); },
  }, h('i', { html: markOf(p) }), h('b', null, tr(PLACE_NAME[p])), h('span', null, t('tw.' + p)), h('small', null, p === here ? t('tw.here') : townOf(p) ? t('tw.now', townOf(p)) : ''))))],
  { title: t('tw.title'), dismissable: true, cls: 'tw-sheet' });
}

/** A link or a friend leads into another city. */
export function askTown(g: Game, to: Place, room: string, stay: () => void): void {
  const name = tr(PLACE_NAME[to]);
  let done = false;
  const s: Sheet = g.modal([
    h('i', { class: 'tw-big', html: markOf(to) }),
    h('button', { type: 'button', class: 'btn btn-go btn-lg btn-block', onclick: () => { done = true; s.close(); g.travel?.(to, room); } }, t('tw.go', name)),
    h('button', { type: 'button', class: 'btn btn-ghost btn-block', onclick: () => s.close() }, t('tw.stay')),
  ], { title: t('tw.friend', name), dismissable: true, cls: 'tw-sheet', onClose: () => { if (!done) stay(); } });
}
