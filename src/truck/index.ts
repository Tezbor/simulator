// The long-distance driver (#/fura): choose a load, bring it to another city, and the money goes into the purse of Fargo.
import '../styles/controls.css';
import '../styles/tezride.css';
import '../styles/truck.css';
import '../tezride/strings';
import './strings';
import { LADDER_AT } from '../courier/work';
import { sfx } from '../shared/audio';
import { btn, h } from '../shared/dom';
import { som, t, tr } from '../shared/i18n';
import { reached } from '../shared/count';
import { persist, save, useSlot } from '../shared/store';
import { countUp } from '../shared/ui';
import { CITIES } from '../tezride/config';
import { LOADS, ROADS, type Load } from './loads';
import { Haul, type Result } from './road';

export function mount(root: HTMLElement, exit: () => void): () => void {
  useSlot('story');
  const host = h('div', { class: 'fu' });
  root.append(host);
  let haul: Haul | null = null;
  const jobs = (): { truck: number } => save().courier.jobs;
  const city = (): void => { location.hash = '#/kuryer'; };
  const clear = (): void => { haul?.dispose(); haul = null; host.replaceChildren(); };

  const pick = (): void => {
    clear();
    const n = jobs().truck;
    host.append(h('div', { class: 'fu-pick' },
      h('header', null, btn('←', city, 'icon-btn', { 'aria-label': t('fu.city') }), h('div', null, h('h1', null, t('fu.title')), h('small', null, t('fu.trips', n) + ' · ' + som(save().courier.money)))),
      h('p', null, t('fu.keys')),
      ...LOADS.map((l) => {
        const open = n >= l.need, to = tr(CITIES[ROADS[l.road].to].name);
        return btn(h('span', { class: 'fu-load' }, h('i', null, open ? l.icon : '🔒'), h('span', null, h('b', null, tr(l.name)), h('small', null, open ? tr(l.about) : t('fu.need', l.need - n)),
          h('em', null, `Toshkent → ${to} · ${t('fu.gang', l.gang.length)}${l.frail > 1.3 ? ' · ' + t('fu.frail') : ''}`)), h('strong', null, som(l.pay))), () => { if (open) { sfx.tap(); drive(l); } }, 'fu-row' + (open ? '' : ' shut'), open ? null : { disabled: true });
      })));
  };
  const drive = (l: Load): void => {
    clear();
    haul = new Haul(host, l, (r) => over(r), city);
    if (import.meta.env.DEV || location.hostname.includes('staging')) (window as unknown as { __haul?: Haul }).__haul = haul;
  };
  const over = (r: Result): void => {
    const s = save().courier, was = s.jobs.truck, extra = r.load.id === 'fargo' ? 15 : 0;
    s.money += r.sum; s.jobs.truck++; s.delivered += extra;
    s.life.earned += r.sum;
    if (extra) reached('courier', s.delivered >= 100 ? 8 : 5);
    reached('work', LADDER_AT(s.jobs));
    persist();
    if (r.first) sfx.fanfare(); else sfx.cash();
    const open = LOADS.find((l) => l.need === was + 1), row = (a: string, b: string, cls = ''): HTMLElement => h('li', { class: cls }, h('span', null, a), h('b', null, b)), sum = h('strong', { class: 'fu-sum' }, '0');
    host.append(h('div', { class: 'fu-over' }, h('div', { class: 'fu-done' },
      h('h2', null, t('fu.done')), h('p', null, r.load.id === 'secret' ? t('fu.secret') : t(r.first ? 'fu.win' : 'fu.lose')), sum,
      h('ul', null, row(t('fu.pay', r.cargo), som(r.pay)), r.bonus ? row(t('fu.bonus'), '+' + som(r.bonus), 'good') : null, r.shoved ? row(t('fu.shoved'), '+' + som(r.shoved * 150_000), 'good') : null, r.extra ? row('🐑', '+' + som(r.extra), 'good') : null, r.spent ? row(t('fu.spent'), '−' + som(r.spent), 'bad') : null),
      extra ? h('p', { class: 'fu-new' }, '📦 ' + t('fu.parcels', extra)) : null, open ? h('p', { class: 'fu-new' }, `${open.icon} ` + t('fu.open', tr(open.name))) : null,
      btn(t('fu.next'), pick, 'btn btn-primary'), btn(t('fu.city'), city, 'btn btn-ghost'))));
    countUp(sum, 0, r.sum, som, 900);
  };
  pick();
  void exit;
  return () => { clear(); persist(); useSlot('main'); };
}
