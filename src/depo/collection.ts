// The collection: twenty things that come out of the parcels in the customer story.
import { h } from '../shared/dom';
import { t, tr } from '../shared/i18n';
import { save } from '../shared/store';
import { sheet } from '../shared/ui';
import { ITEMS, type Item } from './data';
import { ITEM_ART } from './art';

export const RARE_KEY = ['dp.col.r0', 'dp.col.r1', 'dp.col.r2'] as const;

export function itemTile(it: Item, owned: boolean): HTMLElement {
  return h(
    'div',
    { class: 'col-tile rare-' + it.rare + (owned ? ' owned' : ' locked') },
    owned ? h('span', { class: 'col-art', html: ITEM_ART[it.id] }) : h('span', { class: 'col-art col-q' }, '?'),
    h('span', { class: 'col-name' }, owned ? tr(it.name) : '· · ·'),
  );
}

export function openCollection(host: HTMLElement): void {
  const have = new Set(save().depo.collection);
  const n = ITEMS.filter((x) => have.has(x.id)).length;
  const bar = h('i');
  bar.style.width = Math.round((n / ITEMS.length) * 100) + '%';
  sheet(
    [
      h('div', { class: 'col-head' }, h('b', null, n + ' / ' + ITEMS.length), h('div', { class: 'dp-bar' }, bar)),
      h('p', { class: 'sheet-text small' }, t('dp.col.text')),
      h('div', { class: 'col-grid' }, ITEMS.map((x) => itemTile(x, have.has(x.id)))),
    ],
    { title: t('dp.col.title'), dismissable: true, host, cls: 'dp-sheet col-sheet' },
  );
}

/** What is in the next box: something new while there is something new to find. */
export function nextItem(): Item {
  const have = new Set(save().depo.collection);
  const fresh = ITEMS.filter((x) => !have.has(x.id));
  const pool = fresh.length ? fresh : ITEMS.slice();
  const weight = (x: Item): number => (x.rare === 0 ? 6 : x.rare === 1 ? 3 : 1);
  let total = 0;
  for (const x of pool) total += weight(x);
  let r = Math.random() * total;
  for (const x of pool) {
    r -= weight(x);
    if (r <= 0) return x;
  }
  return pool[pool.length - 1];
}
