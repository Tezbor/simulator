// The Depo+ game: run a pickup point for a shift, or be the customer who collects and sends a parcel.
import '../styles/depo.css';
import './strings';
import './marketStrings';
import { btn, clear, h, svg } from '../shared/dom';
import { reached } from '../shared/count';
import { num, t, tr } from '../shared/i18n';
import { save } from '../shared/store';
import { sfx, unlockAudio } from '../shared/audio';
import { ICON } from '../shared/ui';
import { ITEMS, RANKS, rankOf, rating } from './data';
import { ART_CUSTOMER, ART_STAFF, I } from './art';
import { openCollection } from './collection';
import { mountCustomer } from './customer';
import { mountMarket } from './market';
import { mountShop } from './shop';
import { rankBadge, screen, topBar, type Nav } from './ui';

type Screen = 'role' | 'market' | 'shop' | 'customer';

export function mount(root: HTMLElement, exit: () => void): () => void {
  const el = h('div', { class: 'depo game-ui' });
  const stage = h('div', { class: 'dp-stage' });
  el.appendChild(stage);
  root.appendChild(el);
  let off: (() => void) | null = null;

  const show = (s: Screen): void => {
    off?.();
    off = null;
    clear(stage);
    stage.dataset.screen = s;
    if (s !== 'role') reached('depo', 2);
    off = s === 'role' ? roleScreen(stage, nav) : s === 'market' ? mountMarket(stage, nav) : s === 'shop' ? mountShop(stage, nav) : mountCustomer(stage, nav);
  };

  const nav: Nav = {
    role: () => show('role'),
    market: () => show('market'),
    shop: () => show('shop'),
    customer: () => show('customer'),
    exit,
  };

  show('role');
  return () => {
    off?.();
    off = null;
    el.remove();
  };
}

function roleScreen(stage: HTMLElement, nav: Nav): () => void {
  return screen(stage, 'dp-role', (root) => {
    const d = save().depo;
    const r = rankOf(d.shopXp);
    const have = d.collection.filter((id) => ITEMS.some((x) => x.id === id)).length;
    const go = (fn: () => void): void => {
      unlockAudio();
      sfx.ok();
      fn();
    };

    const card = (cls: string, art: string, title: string, pitch: string, chips: (HTMLElement | null)[], onPlay: () => void): HTMLElement =>
      h(
        'article',
        { class: 'role-card ' + cls, onclick: () => go(onPlay) },
        h('div', { class: 'role-art', html: art }),
        h(
          'div',
          { class: 'role-body' },
          h('h2', null, title),
          h('p', null, pitch),
          h(
            'div',
            { class: 'role-foot' },
            h('div', { class: 'role-chips' }, chips),
            btn([svg(ICON.play), t('ui.play')], (e) => {
              e.stopPropagation();
              go(onPlay);
            }, 'btn btn-primary'),
          ),
        ),
      );

    root.append(
      topBar(nav.exit),
      h(
        'div',
        { class: 'dp-body' },
        h('div', { class: 'role-hero' }, h('h1', null, t('dp.role.title')), h('p', { class: 'dp-lead' }, t('dp.role.sub'))),
        h(
          'div',
          { class: 'role-cards' },
          card('role-market', ART_STAFF, t('mk.title'), t('mk.pitch'), [
            h('span', { class: 'dp-chip new' }, t('mk.chip')),
            h('span', { class: 'dp-chip' }, t('mk.day', d.market.day)),
            d.market.best > 0 ? h('span', { class: 'dp-chip' }, h('span', { class: 'ico', html: I.trophy }), num(d.market.best)) : null,
          ], nav.market),
          card(
            'role-staff',
            ART_STAFF,
            t('dp.role.staff'),
            t('dp.role.staff.pitch'),
            [
              h('span', { class: 'dp-chip' }, rankBadge(r, 'sm'), tr(RANKS[r].name)),
              d.shopBest > 0 ? h('span', { class: 'dp-chip' }, h('span', { class: 'ico', html: I.trophy }), t('dp.role.best', num(d.shopBest))) : h('span', { class: 'dp-chip new' }, t('dp.role.min4')),
              d.shopShifts > 0 ? h('span', { class: 'dp-chip' }, h('span', { class: 'ico star', html: I.star }), rating(d.shopStars)) : null,
            ],
            nav.shop,
          ),
          card(
            'role-customer',
            ART_CUSTOMER,
            t('dp.role.customer'),
            t('dp.role.customer.pitch'),
            [
              btn([h('span', { class: 'ico', html: I.grid }), t('dp.role.collection', have, ITEMS.length)], (e) => {
                e.stopPropagation();
                sfx.tap();
                openCollection(stage.parentElement ?? stage);
              }, 'dp-chip dp-chip-btn'),
              d.customerDone > 0 ? null : h('span', { class: 'dp-chip new' }, t('dp.role.min2')),
            ],
            nav.customer,
          ),
        ),
        h('p', { class: 'role-note' }, t('dp.role.note')),
      ),
    );
  });
}
