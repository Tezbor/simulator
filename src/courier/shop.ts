// The tuning shop in the garage: shelves along the top, the pieces under them, and the car (or the driver) on show behind.
// A tap tries a piece on, the button pays for it. What he owns goes on and off with a tap.
import { btn, h, svg } from '../shared/dom';
import { addTable, dec, som, t, tr } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { ICON, toast } from '../shared/ui';
import { short } from '../life/ui';
import { CAR_LADDER } from '../life/data';
import { LEVELS, badge, levelName, levelOf } from './levels';
import { PIECES, SHELVES, gain, nitroOf, piece, swap, type Piece, type Shelf } from './parts';
import type { Game } from './game';

addTable({
  'sh.title': ['Tyuning', 'Тюнинг', 'Tuning'],
  'sh.nitro': ['Nitro', 'Нитро', 'Nitro'], 'sh.boost': ['{0} soniya kuchli tezlanish. NITRO tugmasini bosib turing', '{0} с мощного ускорения. Держите кнопку НИТРО', '{0} s of strong push. Hold the NITRO button'],
  'sh.all': ['Do‘kon', 'Магазин', 'Shop'], 'sh.cars': ['Mashinalar', 'Машины', 'Cars'], 'sh.homes': ['Uylar va villalar', 'Дома и виллы', 'Homes and villas'], 'sh.plates': ['Davlat raqami', 'Номера', 'Number plates'],
  'sh.car': ['Mashina va tyuning', 'Машина и тюнинг', 'Car and tuning'], 'sh.me': ['Siz uchun', 'Для вас', 'For you'],
  'sh.turbo': ['Turbo', 'Турбо', 'Turbo'], 'sh.wing': ['Spoyler', 'Спойлер', 'Spoiler'], 'sh.paint': ['Rang', 'Цвет', 'Paint'], 'sh.neon': ['Neon', 'Неон', 'Neon'],
  'sh.rims': ['Disk', 'Диски', 'Rims'], 'sh.art': ['Stiker', 'Наклейки', 'Stickers'], 'sh.wear': ['Kiyim', 'Одежда', 'Clothes'], 'sh.hat': ['Bosh kiyim', 'Головной убор', 'Headwear'],
  'sh.strobe': ['Megalka', 'Мигалка', 'Flashers'], 'sh.roof': ['Tom ustiga', 'На крышу', 'On the roof'],
  'sh.none': ['Zavodniki', 'Заводское', 'As it was'],
  'sh.buy': ['Sotib olish · {0}', 'Купить · {0}', 'Buy · {0}'],
  'sh.poor': ['Yana {0} kerak. Posilka yetkazing yoki do‘st chaqiring!', 'Не хватает {0}. Доставляйте посылки или позовите друга!', '{0} short. Deliver parcels or bring a friend!'],
  'sh.lv': ['«{0}» darajasida ochiladi: {1} ta posilka', 'Откроется на уровне «{0}»: посылок {1}', 'Opens at “{0}”: {1} parcels'],
  'sh.off': ['Yechish', 'Снять', 'Take off'], 'sh.on': ['Kiyish', 'Надеть', 'Put on'], 'sh.fit': ['O‘rnatish', 'Поставить', 'Fit it'],
  'sh.got': ['Zo‘r! Endi sizniki', 'Отлично! Теперь ваше', 'Great! It is yours'],
  'sh.power': ['Tezlanish +{0}%', 'Разгон +{0}%', 'Acceleration +{0}%'], 'sh.grip': ['Yo‘lni ushlash +{0}%', 'Сцепление +{0}%', 'Grip +{0}%'],
  'sh.look': ['Boshqa o‘yinchilar ham ko‘radi', 'Видят и другие игроки', 'Other players see it too'],
});

const I = (d: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`.replace('1.900', '1.9');
const SHELF_ICON: Record<Shelf, string> = {
  nitro: I('<path d="M9 8h6v11a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2zM10 8V5h4v3M12 5V3M9 12h6"/>'),
  turbo: I('<path d="M4 16a8 8 0 1 1 16 0"/><path d="m12 16 4-6"/><circle cx="12" cy="16" r="1.600"/>'.replace('1.600', '1.6')),
  wing: I('<path d="M3 8h18l-2 3H5z"/><path d="M8 11v6M16 11v6M4 19h16"/>'),
  paint: I('<path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>'.replace(/500/g, '5')),
  neon: I('<path d="M4 9h16M7 15h10M9 19h6"/><path d="M6 5h12v4H6z"/>'),
  rims: I('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 3v7M12 14v7M3 12h7M14 12h7"/>'),
  art: I('<path d="M13 2 5 13h6l-1 9 9-12h-6z"/>'),
  strobe: I('<path d="M6 18v-6a6 6 0 0 1 12 0v6M4 21h16M12 2v2M3 7l2 1M21 7l-2 1"/>'),
  roof: I('<path d="M7 11h10l-1 8H8zM17 12c4 0 4 5 0 5M7 13l-3-2M10 11V8h4v3M12 8V6"/>'),
  wear: I('<path d="m8 3-5 4 2 4 2-1v11h10V10l2 1 2-4-5-4a4 4 0 0 1-8 0z"/>'),
  hat: I('<path d="M4 15a8 8 0 0 1 16 0z"/><path d="M4 15h18"/>'),
};
export const TUNE_ICON = SHELF_ICON.rims;

const CAR_ICON = I('<path d="M4 16v-3l2-5a2 2 0 0 1 2-1h8a2 2 0 0 1 2 1l2 5v3zM4 13h16"/><circle cx="7.5" cy="16.5" r="1.6"/><circle cx="16.5" cy="16.5" r="1.6"/>'), HOME_ICON = I('<path d="M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6"/>'), PLATE_ICON = I('<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 10v4M10 10h2v4h-2zM15 10h2v4h-2z"/>');
export const SHOP_ICON = I('<path d="M4 9h16l-1 11H5zM8 9V7a4 4 0 0 1 8 0v2"/>');
/** Everything there is to buy, on one page: each door leads to its own shelf. */
export function shopFront(to: { life: (tab: 'car' | 'home' | 'plate') => void; tune: (x: Shelf | 'logo') => void }): HTMLElement[] {
  const s = save().courier, lv = levelOf(s.delivered), door = (icon: string, name: string, note: string, run: () => void, cls = ''): HTMLElement => h('button', { type: 'button', class: 'sf-door ' + cls, onclick: () => { sfx.tap(); run(); } }, svg(icon), h('b', null, name), h('small', null, note));
  const shelf = (x: Shelf): HTMLElement => { const all = PIECES.filter((p) => p.shelf === x), own = all.filter((p) => s.kit.includes(p.id)).length, open = all.filter((p) => p.lv <= lv).length; return door(SHELF_ICON[x], t('sh.' + x), own ? `✓ ${own} / ${all.length}` : `${open} / ${all.length}`, () => to.tune(x)); };
  return [h('p', { class: 'sf-purse' }, som(s.money)), h('div', { class: 'sf-grid two' }, door(CAR_ICON, t('sh.cars'), `${s.cars.length} / ${CAR_LADDER.length}`, () => to.life('car'), 'big'), door(HOME_ICON, t('sh.homes'), t('life.home.' + s.home.home), () => to.life('home'), 'big')),
    h('h3', null, t('sh.car')), h('div', { class: 'sf-grid' }, ...(['nitro', 'turbo', 'paint', 'rims', 'wing', 'neon', 'art', 'strobe', 'roof'] as const).map(shelf), door(PLATE_ICON, t('sh.plates'), s.plate, () => to.life('plate')), door(CAR_ICON, 'Logo', s.sticker ? s.logo : '', () => to.tune('logo'))),
    h('h3', null, t('sh.me')), h('div', { class: 'sf-grid' }, shelf('wear'), shelf('hat'))];
}

export class TuneShop {
  private shelf: Shelf | 'logo' = 'paint';
  private pick: string | null = null;
  constructor(private g: Game, private redraw: () => void) {}

  /** Opens at this shelf. */
  at(x: Shelf | 'logo'): void { this.shelf = x; this.pick = null; }
  close(): void { this.pick = null; this.g.trying = null; this.g.fitting = false; this.g.showCar(this.g.spec.id); }

  private view(): void {
    const g = this.g, s = save().courier, body = this.shelf === 'wear' || this.shelf === 'hat';
    g.trying = this.pick && !s.on.includes(this.pick) ? swap(s.on, this.pick) : null;
    g.fitting = body;
    if (this.shelf === 'wing' || this.shelf === 'neon' || this.shelf === 'roof') g.fromBehind = this.shelf === 'wing' ? 1e9 : 0; else if (!body) g.fromBehind = 0;
    g.showCar(g.spec.id);
  }

  /** The lower half of the garage while the shop is open. */
  panel(back: () => void, marks: HTMLElement): HTMLElement {
    const s = save().courier, lv = levelOf(s.delivered);
    this.view();
    const tab = (x: Shelf | 'logo'): HTMLElement => h('button', { type: 'button', class: 'sh-tab' + (x === this.shelf ? ' on' : ''), 'aria-pressed': String(x === this.shelf), onclick: (e: Event) => { sfx.tap(); this.shelf = x; this.pick = null; keep((e.currentTarget as HTMLElement).parentElement!); this.redraw(); } }, x === 'logo' ? null : svg(SHELF_ICON[x]), x === 'logo' ? 'Logo' : t('sh.' + x));
    const cell = (p: Piece): HTMLElement => {
      const own = s.kit.includes(p.id), on = s.on.includes(p.id), shut = !own && lv < p.lv;
      return h('button', { type: 'button', class: 'sh-item' + (on ? ' worn' : '') + (p.id === this.pick ? ' sel' : '') + (shut ? ' shut' : ''), onclick: (e: Event) => { sfx.tap(); this.pick = p.id; keep((e.currentTarget as HTMLElement).parentElement!); this.redraw(); } },
        p.hue === undefined ? svg(SHELF_ICON[p.shelf]) : h('i', { class: 'sh-dot', style: { background: '#' + p.hue.toString(16).padStart(6, '0') } }), h('b', null, tr(p.name)),
        shut ? h('span', { class: 'sh-lv', html: badge(p.lv) }) : h('small', null, on ? '✓' : own ? '' : short(p.price)));
    };
    const p = this.pick ? piece(this.pick)! : null, own = !!p && s.kit.includes(p.id), on = !!p && s.on.includes(p.id), cloth = this.shelf === 'wear' || this.shelf === 'hat';
    const wear = (x: Piece): void => { s.on = swap(s.on, x.id); persist(); sfx.ok(); this.redraw(); };
    let act: HTMLElement;
    if (!p) act = h('p', { class: 'sh-say' }, t('sh.look'));
    else if (own) act = btn(t(on ? 'sh.off' : cloth ? 'sh.on' : 'sh.fit'), () => wear(p), 'btn btn-lg btn-block' + (on ? '' : ' btn-go'));
    else if (lv < p.lv) act = h('div', { class: 'sh-need' }, h('span', { class: 'sh-lv', html: badge(p.lv) }), h('span', null, t('sh.lv', levelName(p.lv), LEVELS[p.lv].at)));
    else act = btn(t('sh.buy', som(p.price)), () => {
      if (s.money < p.price) { sfx.bad(); toast(t('sh.poor', short(p.price - s.money)), 'bad', 3800); return; }
      s.money -= p.price;
      s.kit = [...s.kit, p.id];
      s.on = swap(s.on, p.id);
      persist();
      sfx.fanfare();
      toast(t('sh.got'), 'good', 2600);
      this.redraw();
    }, 'btn btn-lg btn-block ' + (s.money < p.price ? 'btn-off' : 'btn-go'));
    const g = p ? gain([p.id]) : null, note = p?.shelf === 'nitro' ? t('sh.boost', dec(nitroOf([p.id]))) : g && g.power > 1 ? t('sh.power', Math.round((g.power - 1) * 100)) : g && g.grip > 1 ? t('sh.grip', Math.round((g.grip - 1) * 100)) : '';
    return h('div', { class: 'g-panel sh-panel' },
      h('div', { class: 'sh-head' }, btn(svg(ICON.back), () => { sfx.tap(); this.close(); back(); }, 'icon-btn', { 'aria-label': t('ui.back') }), h('b', null, t('sh.title')), h('span', null, som(s.money))),
      h('div', { class: 'sh-tabs' }, [...SHELVES, 'logo' as const].map(tab)),
      this.shelf === 'logo' ? marks : h('div', { class: 'sh-row' }, PIECES.filter((x) => x.shelf === this.shelf).map(cell)),
      note ? h('p', { class: 'sh-say good' }, note) : null, act);
  }
}
/** The rows are drawn anew at every tap: they stay where the thumb had pushed them. */
const at: Record<string, number> = {};
const keep = (el: HTMLElement): void => { at[el.className] = el.scrollLeft; };
export function restore(host: HTMLElement): void { for (const c of ['sh-tabs', 'sh-row']) { const el = host.querySelector<HTMLElement>('.' + c); if (!el) continue; el.scrollLeft = at[c] ?? 0; const on = el.querySelector<HTMLElement>('.on, .sel'); if (on && (on.offsetLeft < el.scrollLeft || on.offsetLeft + on.offsetWidth > el.scrollLeft + el.clientWidth)) el.scrollLeft = on.offsetLeft - 40; } }
