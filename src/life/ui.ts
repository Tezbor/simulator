// The two screens between working days: the bills of the month, and the ladder of homes, cars and shops.
import '../styles/life.css';
import './strings';
import { btn, clear, h, svg } from '../shared/dom';
import { num, som, t, tr } from '../shared/i18n';
import { persist } from '../shared/store';
import { sfx } from '../shared/audio';
import { ICON, ask, countUp, toast } from '../shared/ui';
import { BORDER, CAR_LADDER, HOMES, REGIONS, carPrice, carWorth, homeOf, homeRank, type HomeId } from './data';
import { buyCar, buyHome, carDeposit, carPayment, homeDeposit, homePayment, nextHome, openShop, outgoings, rentHome, shopsProfit, type LifeSave, type MonthReport, type Purse, type Wheels } from './life';
import { carPicture } from './thumbs';

/** Pictures of the homes, taken in our own rooms. */
const PICS = Object.fromEntries(Object.entries(import.meta.glob<string>('./homes/*.webp', { eager: true, import: 'default', query: '?url' })).map(([k, v]) => [k.slice(8, -5), v]));

export interface LifeCtx {
  life: LifeSave;
  purse: Purse;
  cars: Wheels;
  /** the owner of Depo+ shops can open more of them */
  shops: boolean;
  /** shows the home as a place to walk in, when the game can */
  look?: (id: HomeId) => Promise<void>;
  /** what the button at the bottom says; "Off to work" if left out */
  go?: string;
}

/** What a car can do, as three bars: how fast, how quick, how sideways. */
export function carFeel(id: string): HTMLElement {
  const [top, quick, drift] = CAR_LADDER.find((x) => x.id === id)?.feel ?? [150, 12, 0], bar = (label: string, text: string, k: number): HTMLElement => h('div', null, h('small', null, label), h('span', { class: 'cf-bar' }, h('i', { style: { width: Math.round(Math.max(0.04, Math.min(1, k)) * 100) + '%' } })), h('b', null, text));
  return h('div', { class: 'car-feel' }, bar(t('life.f.top'), t('life.f.kmh', num(top)), (top - 90) / 260), bar(t('life.f.quick'), t('life.f.sec', quick.toFixed(1).replace('.', ',')), 2.7 / quick), bar(t('life.f.drift'), t(drift > 0.85 ? 'life.f.d4' : drift > 0.5 ? 'life.f.d3' : drift > 0.2 ? 'life.f.d2' : drift > 0 ? 'life.f.d1' : 'life.f.d0'), 0.1 + drift * 0.9));
}

/** 143 mln, 1,9 mlrd: the way people say large sums. */
export function short(n: number): string {
  const a = Math.abs(n), f = (x: number): string => (x >= 100 || Math.abs(x - Math.round(x)) < 0.05 ? String(Math.round(x)) : x.toFixed(1).replace('.', ','));
  return (n < 0 ? '−' : '') + (a >= 1e9 ? t('life.mlrd', f(a / 1e9)) : a >= 1e6 ? t('life.mln', f(a / 1e6)) : num(a));
}

/** A dialog over the whole game that ends with its own button. */
function page(host: HTMLElement, cls: string, build: (el: HTMLElement, close: () => void) => void): Promise<void> {
  return new Promise((done) => {
    const el = h('div', { class: 'life-page ' + cls, role: 'dialog', 'aria-modal': 'true' });
    build(el, () => { el.classList.add('out'); window.setTimeout(() => el.remove(), 200); done(); });
    host.appendChild(el);
  });
}

/** What came in and what went out in the month. */
export function showMonth(r: MonthReport, purse: number, host: HTMLElement): Promise<void> {
  return page(host, 'life-month', (el, close) => {
    const total = h('b', { class: r.total < 0 ? 'neg' : '' }), left = h('b');
    el.append(h('div', { class: 'life-card' },
      h('h2', null, t('life.month', r.month)), h('p', { class: 'life-note' }, t('life.monthNote')),
      h('div', { class: 'life-lines' }, r.lines.map((x, i) => h('div', { class: 'life-line ' + (x.n < 0 ? 'neg' : 'pos'), style: { animationDelay: 0.15 + i * 0.14 + 's' } }, h('span', null, t('life.l.' + x.id)), h('b', null, (x.n < 0 ? '−' : '+') + som(Math.abs(x.n)))))),
      h('div', { class: 'life-total' }, h('span', null, t('life.saved')), total), h('div', { class: 'life-total big' }, h('span', null, t('life.purse')), left),
      r.evicted ? h('p', { class: 'life-warn' }, t('life.evicted')) : '',
      btn(t('life.spend'), () => { sfx.tap(); close(); }, 'btn btn-primary btn-lg btn-block')));
    countUp(total, 0, r.total, (n) => (n < 0 ? '−' : '+') + som(Math.abs(n)), 1200);
    countUp(left, purse - r.total, purse, (n) => som(Math.max(0, n)), 1500);
    if (r.total > 0) sfx.cash();
  });
}

type Tab = 'home' | 'car' | 'shops';

const MW = 100, MH = 63, mx = (lon: number): number => 2 + ((lon - 55.9) / 17.3) * 96, my = (lat: number): number => 2 + ((45.6 - lat) / 8.6) * 59;
/** Uzbekistan with the shops on it; `spot` is the one that is chosen. */
export function shopMap(own: readonly string[], spot = ''): string {
  const dots = REGIONS.map((r) => `<g class="dot ${own.includes(r.id) ? 'own' : ''} ${r.id === spot ? 'sel' : ''}" data-id="${r.id}"><circle cx="${mx(r.lon)}" cy="${my(r.lat)}" r="4.4" class="hit"/><circle cx="${mx(r.lon)}" cy="${my(r.lat)}" r="1.9"/></g>`).join('');
  const lines = own.map((id) => { const r = REGIONS.find((x) => x.id === id)!; return `<path class="link" d="M${mx(69.28)} ${my(41.31)}Q${(mx(69.28) + mx(r.lon)) / 2} ${(my(41.31) + my(r.lat)) / 2 - 5} ${mx(r.lon)} ${my(r.lat)}"/>`; }).join('');
  return `<svg viewBox="0 0 ${MW} ${MH}" aria-hidden="true"><path class="land" d="M${BORDER.map(([a, b]) => mx(a).toFixed(1) + ' ' + my(b).toFixed(1)).join('L')}Z"/>${lines}${dots}</svg>`;
}

/** Homes, cars and shops, with what they cost and how the bank helps. Resolves when the player goes back to work. */
export function openLife(c: LifeCtx, host: HTMLElement, tab: Tab = c.shops ? 'shops' : 'home'): Promise<void> {
  return page(host, 'life-full', (el, close) => {
    const body = h('div', { class: 'life-body' }), tabs = h('div', { class: 'life-tabs' }), money = h('b'), costs = h('small');
    let cur = tab, spot = REGIONS.find((r) => !c.life.shops.includes(r.id))?.id ?? 'tas';
    const pay = (ok: boolean, say: string): void => {
      if (!ok) return;
      persist();
      sfx.fanfare();
      toast(say, 'good', 3200);
      draw();
    };
    const can = (n: number): boolean => c.purse.money >= n;
    // big money asks once more
    const sure = async (label: string, now: number): Promise<boolean> => now < 20_000_000
      || (await ask(label, t('life.sure', som(c.purse.money - now)), [{ label: t('life.sure.yes'), cls: 'btn btn-go' }, { label: t('ui.cancel'), cls: 'btn' }], host)) === 0;
    const buyBtn = (label: string, now: number, run: () => void, cls = 'btn-go'): HTMLElement => {
      const b = btn(label, () => { if (!can(now)) { sfx.bad(); toast(t('life.poor', short(now - c.purse.money)), 'bad'); return; } void sure(label, now).then((yes) => { if (yes) run(); }); }, 'btn ' + (can(now) ? cls : 'btn-off'));
      return h('div', { class: 'life-buy' }, b, can(now) ? '' : h('div', { class: 'life-prog' }, h('i', { style: { width: Math.min(100, (c.purse.money / now) * 100) + '%' } })));
    };
    const homes = (): HTMLElement[] => HOMES.map((x) => {
      const here = c.life.home === x.id, own = c.life.own.includes(x.id), debt = c.life.homeLoan.left > 0;
      const see = c.look ? h('button', { type: 'button', class: 'life-see', onclick: async () => { sfx.tap(); el.hidden = true; await c.look!(x.id); el.hidden = false; } }, t('life.lookHome')) : '';
      const acts: (HTMLElement | string)[] = here ? [h('span', { class: 'life-here' }, t('life.here'))]
        : own ? [btn(t('life.moveIn'), () => { c.life.home = x.id; pay(true, t('life.moved')); }, 'btn btn-go')]
          : x.rent ? [buyBtn(t('life.rent', short(x.rent)), x.rent, () => pay(rentHome(c.life, c.purse, x.id), t('life.moved')))]
            : [debt ? h('p', { class: 'life-note' }, t('life.oneLoan', short(c.life.homeLoan.left))) : buyBtn(t('life.mortgage', short(homeDeposit(x.id)), short(homePayment(x.id))), homeDeposit(x.id), () => pay(buyHome(c.life, c.purse, x.id, true), t('life.moved'))),
              can(x.price) ? buyBtn(t('life.cash', short(x.price)), x.price, () => pay(buyHome(c.life, c.purse, x.id, false), t('life.moved')), '') : ''];
      return h('article', { class: 'life-item' + (here ? ' on' : '') }, h('div', { class: 'life-pic home-' + x.id }, PICS[x.id] ? h('img', { src: PICS[x.id], alt: '', class: 'life-home', loading: 'lazy' }) : h('span', null, x.sign), see),
        h('div', { class: 'life-info' }, h('h3', null, t('life.home.' + x.id)), h('p', null, t('life.home.' + x.id + '.d')), h('div', { class: 'life-price' }, x.rent ? t('life.perMonth', som(x.rent)) : som(x.price)), ...acts));
    });
    const cars = (): HTMLElement[] => {
      const worth = carWorth(c.cars.car), debt = c.life.carLoan.left > 0;
      return CAR_LADDER.map((x) => {
        const have = c.cars.cars.includes(x.id), on = c.cars.car === x.id, diff = carPrice(x.id) - worth, cost = Math.max(0, diff), pic = h('img', { alt: x.name, class: 'life-car', loading: 'lazy' });
        void carPicture(x.id).then((u) => { pic.src = u; });
        const down = carDeposit(cost);
        return h('article', { class: 'life-item' + (on ? ' on' : '') }, h('div', { class: 'life-pic car' }, pic),
          h('div', { class: 'life-info' }, h('h3', null, x.name), h('div', { class: 'life-price' }, x.price ? som(x.price) : t('life.uncle')), carFeel(x.id),
            ...(on ? [h('span', { class: 'life-here' }, t('life.driving'))] : have ? [btn(t('life.drive'), () => { c.cars.car = x.id; pay(true, x.name); }, 'btn btn-go')]
              : x.price ? [
                worth ? h('p', { class: 'life-note' }, t('life.tradeIn', short(worth))) : '',
                buyBtn(diff < 0 ? t('life.swap', short(-diff)) : t('life.cash', short(cost)), cost, () => pay(buyCar(c.life, c.cars, c.purse, x.id, false), t('life.carNew'))),
                debt ? '' : cost > 0 && !can(cost) ? buyBtn(t('life.carLoan', short(down), short(carPayment(cost))), down, () => pay(buyCar(c.life, c.cars, c.purse, x.id, true), t('life.carNew'))) : '',
              ] : [])));
      });
    };
    const shops = (): HTMLElement[] => {
      const map = h('div', { class: 'life-map', html: shopMap(c.life.shops, spot) });
      map.addEventListener('click', (e) => { const g = (e.target as Element).closest('.dot') as SVGElement | null; if (g) { spot = g.dataset.id!; sfx.tap(); draw(); } });
      const r = REGIONS.find((x) => x.id === spot)!, own = c.life.shops.includes(r.id);
      return [h('p', { class: 'life-count' }, c.life.shops.length ? t('life.shop.count', c.life.shops.length + 1, short(shopsProfit(c.life))) : t('life.shop.first')), map,
        h('article', { class: 'life-item flat' + (own ? ' on' : '') }, h('div', { class: 'life-info' }, h('h3', null, 'Depo+ · ' + tr(r.name)), h('p', null, own ? t('life.shop.own') : t('life.shop.note', short(r.profit))),
          own ? h('div', { class: 'life-price' }, '+' + t('life.perMonth', som(r.profit))) : buyBtn(t('life.shop.open', short(r.cost)), r.cost, () => { const name = tr(r.name); pay(openShop(c.life, c.purse, r.id), t('life.shopNew', name)); }))),
        h('div', { class: 'life-chips' }, REGIONS.map((x) => btn((c.life.shops.includes(x.id) ? '✓ ' : '') + tr(x.name), () => { spot = x.id; sfx.tap(); draw(); }, 'life-chip' + (x.id === spot ? ' sel' : '') + (c.life.shops.includes(x.id) ? ' own' : ''))))];
    };
    const goal = (): HTMLElement | string => {
      const up = nextHome(c.life);
      if (!up || c.life.homeLoan.left > 0) return '';
      const x = homeOf(up), need = x.rent || homeDeposit(up);
      return h('button', { type: 'button', class: 'life-goal', onclick: () => { cur = 'home'; sfx.tap(); draw(); body.scrollTop = homeRank(up) * 150; } }, h('span', null, t('life.next') + ': ' + t('life.home.' + up)), h('b', null, short(Math.min(c.purse.money, need)) + ' / ' + short(need)), h('div', { class: 'life-prog' }, h('i', { style: { width: Math.min(100, (c.purse.money / need) * 100) + '%' } })));
    };
    const goalBox = h('div');
    const draw = (): void => {
      money.textContent = som(c.purse.money);
      costs.textContent = t('life.out', short(outgoings(c.life)));
      clear(tabs); clear(goalBox);
      const names: [Tab, string][] = [['home', t('life.tab.home')], ['car', t('life.tab.car')]];
      if (c.shops) names.unshift(['shops', t('life.tab.shops')]);
      for (const [id, label] of names) tabs.append(btn(label, () => { cur = id; sfx.tap(); draw(); body.scrollTop = 0; }, cur === id ? 'on' : ''));
      goalBox.append(goal());
      const y = body.scrollTop;
      clear(body);
      const debts = [c.life.homeLoan, c.life.carLoan].filter((d) => d.left > 0).map((d) => h('p', { class: 'life-note' }, t('life.debt', short(d.left), short(Math.min(d.left, d.pay)))));
      body.append(...debts.slice(cur === 'car' ? -1 : 0), ...(cur === 'home' ? homes() : cur === 'car' ? cars() : shops()));
      body.scrollTop = y;
    };
    draw();
    el.append(h('div', { class: 'life-top' }, h('div', null, h('h2', null, t('life.title')), costs), h('div', { class: 'life-purse' }, h('small', null, t('life.purse')), money)), goalBox, tabs, body,
      h('div', { class: 'life-foot' }, btn([svg(ICON.play), c.go ?? t('life.go')], () => { sfx.ok(); close(); }, 'btn btn-primary btn-lg btn-block')));
  });
}
