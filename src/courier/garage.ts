// Before and after the driving: choosing a car, the end-of-shift summary, and the screen
// that follows when the day ends badly.
import { markOf, openTowns } from './towns';
import { btn, clear, h, svg } from '../shared/dom';
import { dec, km, num, onLang, som, t, tr } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { invite } from '../shared/friends';
import { ICON, countUp, fargoLogo, langButton, sheet, soundButton, toast } from '../shared/ui';
import { WORK_ICON, openWork } from './work';
import { carry } from '../truck/loads';
import { links, openLink } from '../shared/links';
import { askName } from '../shared/name';
import { showNews } from '../shared/news';
import { BRANDS, type Brand } from '../engine/brand';
import { plateCanvas } from '../shared/plate';
import { CARS, FAMILY_GOAL, PAY, REWARDS, SHIFT, STARTERS, leastOf, nextMile, type CarSpec } from './config';
import { chatButton, openChat } from '../shared/chat';
import { clubButton, openClub } from '../shared/club';
import { LEVELS, badge, levelName, levelOf } from './levels';
import { TuneShop, restore, SHOP_ICON, shopFront } from './shop';
import { doorway } from '../shared/doorway';
import { CAR_LADDER, carPlus, carRank } from '../life/data';
import { closeMonth, takeCar } from '../life/life';
import { carPicture } from '../life/thumbs';
import { hasKeys } from '../engine/input';
import { betterCar, byParcels, carFeel, openLife, short, showMonth, type LifeCtx, type Tab } from '../life/ui';
import type { Game } from './game';
import { PEOPLE } from './online';
import { FLAME, GOAL_ICON, MEDALS, TARGET, medalIcon, type Goal } from './progress';
import { starAlbum } from './stars';
import { borrow, dayOver, dueOf, lacks, payOff, rentCar, rentOf, terms } from './loan';
import './strings.missions';
import '../styles/missions.css';

const CUP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 5.5H4a3.5 3.5 0 0 0 3.5 4M17 5.5h3a3.5 3.5 0 0 1-3.5 4M12 14v4M8 20h8"/></svg>';
const MEDAL_STAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5.5"/><path d="m8.6 13.4-1.600 7.100L12 18l5 2.500-1.600-7.100"/></svg>'.replace(/(\d)\.(\d)00/g, '$1.$2');

/** The next bonus for so many parcels, and how far it still is. */
export function mileRow(): HTMLElement {
  const n = save().courier.delivered, m = nextMile(n);
  return h('div', { class: 'goal mile' }, svg(CUP, 'ico goal-ico'),
    h('div', { class: 'goal-main' }, h('span', { class: 'goal-text' }, t('c.mile.next', m.at - n)), h('div', { class: 'bar' }, h('i', { style: { width: Math.max(4, ((n - m.from) / (m.at - m.from)) * 100) + '%' } })), h('small', null, `${num(n)} / ${num(m.at)}`)),
    h('b', { class: 'goal-pay' }, '+' + short(m.sum)));
}

/** One goal as a row: what to do, how far along, what it pays. */
export function goalRow(goal: Goal): HTMLElement {
  return h('div', { class: 'goal' + (goal.done ? ' done' : '') },
    svg(GOAL_ICON[goal.id], 'ico goal-ico'),
    h('div', { class: 'goal-main' },
      h('span', { class: 'goal-text' }, goal.text),
      h('div', { class: 'bar' }, h('i', { style: { width: Math.min(100, (goal.have / goal.target) * 100) + '%' } })),
      h('small', null, goal.done ? '✓' : goal.count)),
    h('b', { class: 'goal-pay' }, '+' + num(goal.reward)));
}

export class Garage {
  private el: HTMLElement | null = null;
  private idx = 0;
  private off: (() => void) | null = null;
  private shopping = false;
  private shop: TuneShop;

  constructor(private g: Game) { this.shop = new TuneShop(g, () => this.draw()); }

  private close(): void {
    if (this.shopping) { this.shopping = false; this.shop.close(); }
    this.el?.remove();
    this.el = null;
    this.off?.();
    this.off = null;
  }

  /** The hired car goes back when its day is over. */
  private due(): void { const id = dayOver(); if (!id) return; persist(); toast(t('rt.over', CARS.find((c) => c.id === id)?.name ?? ''), 'info', 5200); }

  /** The day begins at the depot of the lorries. */
  away(): void { carry.start = true; sfx.ok(); this.go(); }
  go(): void { this.close(); this.g.startShift(); }

  open(): void {
    const g = this.g;
    this.close();
    this.due();
    g.services.clear();
    g.setMode('menu');
    g.hud.show('menu');
    const s = save().courier;
    this.idx = Math.max(0, this.list.findIndex((c) => c.id === s.car));
    g.settle();
    g.parkAt(g.city.home);
    this.el = h('div', { class: 'garage' });
    g.el.appendChild(this.el);
    this.off = onLang(() => this.draw());
    this.draw();
    // the very first time: what is he called, and which car
    void (async () => {
      await showNews((c, o) => g.modal(c, o));
      if (!save().named) await askName((c, o) => g.modal(c, o));
      if (!s.chosen && g.mode === 'menu') await this.first();
      if (doorway.shop) { doorway.shop = false; if (g.mode === 'menu') this.front(); }
      if (g.online?.state.guest && g.mode === 'menu') toast(t('c.tg.friend'), 'good', 5200);
    })();
  }
  /** Perhaps he lives somewhere else now: the car stands before the new house. */
  private moveIn(): void { const g = this.g, was = g.city.home; g.settle(); if (g.city.home !== was) g.parkAt(g.city.home); }
  /** Something about the player has changed. */
  refresh(): void { this.idx = Math.max(0, Math.min(this.idx, this.list.length - 1)); this.draw(); }

  /** The cars in the yard and at the dealer's. The uncle's old one is not for sale. */
  private get list(): CarSpec[] { const own = save().courier.cars; return CARS.filter((c) => c.price > 0 || c.id === 'tank' || own.includes(c.id)); }

  /** The very first time: one of three cars. */
  private first(): Promise<void> {
    const g = this.g, s = save().courier;
    return new Promise((done) => {
      const el = h('div', { class: 'life-page life-full', role: 'dialog', 'aria-modal': 'true' });
      const take = (id: string): void => {
        takeCar(s, id);
        s.chosen = true;
        persist();
        sfx.fanfare();
        el.classList.add('out');
        window.setTimeout(() => el.remove(), 200);
        off();
        this.idx = Math.max(0, this.list.findIndex((c) => c.id === id));
        this.draw();
        toast(t('c.pick.taken', this.list[this.idx].name), 'good', 3600);
        done();
      };
      const draw = (): void => {
        clear(el);
        el.append(
          h('div', { class: 'pick-top' }, h('h2', null, t('c.pick.title')), h('p', { class: 'life-note' }, t('c.pick.text'))),
          h('div', { class: 'life-body' }, STARTERS.map((id) => {
            const car = CARS.find((c) => c.id === id)!, pic = h('img', { alt: car.name, class: 'life-car' });
            void carPicture(id).then((u) => { pic.src = u; });
            return h('article', { class: 'life-item' }, h('div', { class: 'life-pic car' }, pic),
              h('div', { class: 'life-info' }, h('h3', null, car.make + ' ' + car.name), h('p', null, t('c.pick.' + id)),
                h('p', { class: 'life-note' }, t('c.car.parcels', Math.round(PAY.routeStops[car.size] * 6.5))), carFeel(id),
                h('div', { class: 'life-price' }, t('c.pick.free')),
                btn(t('c.pick.take'), () => take(id), 'btn btn-go')));
          })));
      };
      const off = onLang(draw);
      draw();
      g.el.appendChild(el);
    });
  }

  private draw(): void {
    const g = this.g;
    const el = this.el;
    if (!el) return;
    const s = save().courier;
    const list = this.list, car = list[Math.min(this.idx, list.length - 1)];
    g.showCar(car.id);
    const owned = s.cars.includes(car.id);
    clear(el);
    const move = (d: number) => { sfx.tap(); this.idx = (this.idx + d + list.length) % list.length; this.draw(); };
    const rank = levelOf(s.delivered);
    const nextRank = LEVELS[rank + 1];
    g.prog.roll();
    const doneToday = g.prog.doneToday();

    const wait = byParcels(s.delivered), shut = owned ? null : wait(car.id), up = betterCar(s.car, wait), plus = carPlus(car.id);
    const show = (id: string): void => { sfx.tap(); this.idx = Math.max(0, list.findIndex((c) => c.id === id)); this.draw(); };
    let main: HTMLElement;
    if (owned) {
      main = btn([svg(ICON.play), t('c.g.start')], () => {
        s.car = car.id;
        persist();
        sfx.ok();
        this.close();
        g.startShift();
      }, 'btn btn-primary btn-lg btn-block');
    } else if (car.id === 'tank') {
      const n = Math.min(5, Math.floor(s.ms.n / 5));
      main = h('div', { class: 'g-tank' }, h('b', null, t('tk.parts', n)), h('div', { class: 'crates' }, Array.from({ length: 5 }, (_, i) => h('i', { class: i < n ? 'on' : '' }, i < n ? '✓' : '?'))), h('small', null, t('tk.how')));
    } else if (car.id === 'f1') {
      const r = this.onRent(car.id, car.name);
      main = h('div', { class: 'g-spend' }, btn(t('life.car.own', short(car.price)), () => { if (s.money < car.price) { sfx.bad(); toast(t('sh.poor', short(car.price - s.money)), 'bad', 3800); return; } s.money -= car.price; s.rent = s.rent?.id === car.id ? null : s.rent; this.take(car.id); }, 'btn btn-lg btn-block ' + (s.money < car.price ? 'btn-off' : 'btn-go')), r ?? '');
    } else if (!shut) {
      // one tap, nothing to pay, and the old one stays in the yard
      main = btn(t('life.car.take'), () => this.take(car.id), 'btn btn-go btn-lg btn-block');
    } else {
      main = h('button', { type: 'button', class: 'g-shut', onclick: () => { sfx.tap(); void this.life('car'); } }, h('span', null, shut.text), h('div', { class: 'bar' }, h('i', { style: { width: Math.round(shut.k * 100) + '%' } })), h('small', null, t('c.g.dealer', short(car.price))));
      const c = this.onCredit(car.id, car.name), r = this.onRent(car.id, car.name);
      if (c || r) main = h('div', { class: 'g-spend' }, main, h('div', { class: 'g-two' }, r ?? '', c ?? ''));
    }

    const now = s.sticker ? s.logo : null;
    const mark = (b: Brand | null): HTMLElement => h('button', { type: 'button', class: b === now ? 'on' : '', 'aria-pressed': String(b === now), 'aria-label': b ?? t('c.g.noLogo'), onclick: () => { s.sticker = !!b; if (b) s.logo = b; persist(); sfx.tap(); g.fromBehind = 5; this.draw(); } },
      b === 'fargo' ? fargoLogo() : b ? h('img', { src: b === 'tezbor' ? './brand/tezbor-logo.svg' : './brand/tezride-logo-on-dark.svg', alt: '', draggable: 'false' }) : t('c.g.noLogo'));
    const marks = h('div', { class: 'g-marks' }, h('small', null, t('c.g.logo'), h('b', null, t('c.g.logoNote', Math.round(PAY.stickerBonus * 100)))), h('div', null, ...BRANDS.map(mark), mark(null)));

    el.append(
      h('div', { class: 'g-top' },
        btn(svg(ICON.back), () => g.exit(), 'icon-btn', { 'aria-label': t('ui.menu') }),
        fargoLogo('g-logo'), h('span', { class: 'g-title' }, 'Kuryer'),
        h('span', { class: 'grow' }), langButton(), soundButton(), btn(svg(ICON.gear), () => g.setup(), 'icon-btn', { 'aria-label': t('ui.settings') })),
      h('div', { class: 'g-row' },
        h('div', { class: 'g-who' }, h('button', { type: 'button', class: 'g-lv', 'aria-label': t('lv.title') + ': ' + levelName(rank), html: badge(rank), onclick: () => this.levels() }),
          h('div', { class: 'g-wallet' }, h('span', null, levelName(rank)), h('b', null, som(s.money)), h('small', null, `${num(s.delivered)} · ${Math.round(s.reliability)}%`)),
          h('button', { type: 'button', class: 'g-town', 'aria-label': t('tw.title'), onclick: () => openTowns(g) }, h('i', { html: markOf(g.city.place.id) }), h('span', null, tr(g.city.place.name)))),
        h('div', { class: 'g-side' },
          h('button', { type: 'button', class: 'g-pill' + (doneToday === 3 ? ' full' : ''), onclick: () => this.goals() }, svg(TARGET), h('small', null, t('c.goal.short')), h('b', null, doneToday + ' / 3')),
          h('button', { type: 'button', class: 'g-pill gold', onclick: () => this.medals() }, svg(MEDAL_STAR), h('small', null, t('c.md.title')), h('b', null, s.achievements.length + ' / ' + MEDALS.length)),
          this.company(), clubButton('g-pill gold club-pill', () => openClub((c, o) => g.modal(c, o))), chatButton('g-pill chat-pill', () => openChat((c, o) => g.modal(c, o))))),
      h('div', { class: 'g-spacer' }),
      this.shopping && owned ? this.shop.panel(() => { this.shopping = false; this.draw(); }, marks) : h('div', { class: 'g-panel' },
        h('div', { class: 'g-car' },
          btn(svg(ICON.back), () => move(-1), 'icon-btn', { 'aria-label': 'prev' }),
          h('div', { class: 'g-name' }, h('small', null, car.make), h('b', null, car.name), owned ? h('button', { type: 'button', class: 'g-plate', 'aria-label': t('life.pl.shop'), onclick: () => { sfx.tap(); void this.life('plate'); } }, plateCanvas(s.plate), h('i', null, t('life.tab.plate'))) : h('span', { class: 'g-own' }, car.id === 'tank' ? t('ms.n', s.ms.n) : som(car.price))),
          btn(svg(ICON.back, 'ico flip'), () => move(1), 'icon-btn', { 'aria-label': 'next' })),
        h('div', { class: 'g-chips' },
          h('span', { class: 'chip' }, t('c.offer.size', car.size)),
          h('span', { class: 'chip' }, t('c.car.parcels', Math.round(PAY.routeStops[car.size] * 6.5))),
          plus ? h('span', { class: 'chip g-plus' }, t('c.car.plus', Math.round(plus * 100))) : null),
        carFeel(car.id),
        h('p', { class: 'g-blurb' }, tr(car.blurb)),
        marks,
        // a better one is waiting, and he is still looking at the old one
        up && carRank(car.id) < carRank(up) ? h('button', { type: 'button', class: 'g-up', onclick: () => show(up) }, h('span', null, t('c.g.up', CAR_LADDER[carRank(up)].name)), h('b', null, t('c.g.upGo'))) : null,
        main,
        s.ms.loan?.id === car.id ? this.owes() : null,
        s.rent?.id === car.id ? h('div', { class: 'g-owes' }, h('span', null, this.left(s.rent.till))) : null,
        h('div', { class: 'g-stats' },
          h('div', null, h('b', null, num(s.delivered)), h('small', null, t('c.m.delivered'))),
          h('div', null, h('b', null, levelName(rank)), h('small', null, nextRank ? t('c.g.nextRank', nextRank.at - s.delivered) : t('c.g.topRank'))),
          h('div', null, h('b', null, Math.round(s.reliability) + '%'), h('small', null, t('c.g.rel')))),
        h('div', { class: 'g-links' }, btn([svg(SHOP_ICON), t('sh.all')], () => this.front(), 'btn g-tune g-shop'), btn(`${WORK_ICON[s.work]} ${t('wk.short')}`, () => { sfx.tap(); openWork(g.works, () => '', (c, o) => sheet(c, { ...o, host: g.el }), () => this.draw()); }, 'btn g-work'), btn(t('life.title'), () => { sfx.tap(); void this.life('home'); }, 'btn btn-ghost'), btn(t('c.g.how'), () => this.how(), 'btn btn-ghost g-wide'), btn(t('c.cta.courier'), () => openLink(links.courier()), 'btn btn-ghost g-wide')),
      ),
    );
    restore(el);
    // the car stands where the buttons leave room for it
    const edge = (q: string): DOMRect => el.querySelector(q)!.getBoundingClientRect();
    g.middle = (edge('.g-row').bottom + edge('.g-panel').top) / 2 / Math.max(1, el.clientHeight);
  }

  /** He cannot wait for the parcels: a little now, the rest while he works. */
  private onCredit(id: string, name: string): HTMLElement | null {
    const x = terms(id), s = save().courier;
    if (!x) return null;
    return btn(t('cr.buy', short(x.down)), () => {
      sfx.tap();
      const has = s.ms.loan ?? s.ms.lost;
      if (has) { toast(t('cr.one', CARS.find((c) => c.id === has.id)?.name ?? ''), 'info', 3400); return; }
      const miss = lacks(id);
      if (miss) { sfx.bad(); toast(t('cr.need', miss), 'info', 4600); return; }
      if (s.money < x.down) { sfx.bad(); toast(t('cr.poor', som(x.down - s.money)), 'info', 4200); return; }
      void this.g.choose(t('cr.title'), h('div', null, h('p', null, t('cr.text', name, som(x.down), '8', som(x.part), Math.ceil(x.left / x.part))), h('p', null, t('cr.warn'))), [{ label: t('cr.yes'), cls: 'btn btn-go btn-lg' }, { label: t('ui.back'), cls: 'btn btn-ghost' }]).then((r) => {
        if (r !== 0 || !borrow(id)) return;
        persist(); sfx.fanfare();
        toast(t('cr.mine'), 'good', 4200);
        this.refresh();
      });
    }, 'btn g-credit btn-block');
  }
  private left(till: number): string { const m = Math.max(1, Math.ceil((till - Date.now()) / 60_000)); return t('rt.left', Math.floor(m / 60), m % 60); }
  /** Only for a day, and only one car at a time. */
  private onRent(id: string, name: string): HTMLElement | null {
    const n = rentOf(id), s = save().courier;
    if (!n) return null;
    return btn(t('rt.go', short(n)), () => {
      sfx.tap();
      if (s.rent) { toast(t('rt.one', CARS.find((c) => c.id === s.rent!.id)?.name ?? '', this.left(s.rent.till)), 'info', 4200); return; }
      if (s.money < n) { sfx.bad(); toast(t('sh.poor', short(n - s.money)), 'bad', 3800); return; }
      void this.g.choose(t('rt.title'), h('p', null, t('rt.text', name, som(n))), [{ label: t('rt.yes'), cls: 'btn btn-go btn-lg' }, { label: t('ui.back'), cls: 'btn btn-ghost' }]).then((r) => {
        if (r !== 0 || !rentCar(id)) return;
        persist(); sfx.fanfare(); toast(t('rt.mine', name), 'good', 4200);
        this.refresh();
      });
    }, 'btn g-credit btn-block');
  }
  private owes(): HTMLElement | null {
    const s = save().courier, l = s.ms.loan;
    if (!l) return null;
    return h('div', { class: 'g-owes' }, h('span', null, t('cr.left', som(l.left)) + ' · ' + som(dueOf(l))), s.money >= l.left ? btn(t('cr.payall', som(l.left)), () => { if (payOff()) { persist(); sfx.cash(); this.draw(); } }, '') : null);
  }

  /** The shop: cars, homes, nitro, colours, clothes, all behind one button. */
  front(): void {
    const g = this.g, s = save().courier;
    sfx.tap();
    const p = g.modal(shopFront({
      life: (tab) => { p.close(); void this.life(tab); },
      tune: (x) => { p.close(); this.idx = Math.max(0, this.list.findIndex((c) => c.id === s.car)); this.shop.at(x); this.shopping = true; this.draw(); },
    }), { title: t('sh.all'), dismissable: true, cls: 'shop-sheet' });
  }

  /** With the others or alone, and how many are in the streets just now. */
  private company(): HTMLElement | null {
    const o = this.g.online;
    if (!o) return null;
    const n = h('b', null, ''), b = h('button', { type: 'button', class: 'g-pill crew', onclick: () => o.choose() }, svg(PEOPLE), h('small', null, t(o.state.on ? 'c.tg.together' : 'c.tg.alone')), n);
    o.pill = () => { const s = o.state; n.textContent = s.on && s.n ? String(s.n) : ''; b.classList.toggle('full', s.on); };
    o.pill();
    return b;
  }

  /** Drives the better car from now on. */
  private take(id: string): void {
    const s = save().courier;
    takeCar(s, id);
    persist();
    sfx.fanfare();
    toast(t('life.carNew'), 'good', 3200);
    this.g.prog.check();
    this.idx = Math.max(0, this.list.findIndex((c) => c.id === id));
    if (!this.el?.classList.contains('sum')) this.draw();
  }

  /** The pages of his life, with his purse, his cars and his numbers. */
  private ctx(): LifeCtx {
    const s = save().courier;
    return { life: s.home, purse: s, cars: s, shops: false, plates: s, look: (id) => this.g.visit(id), wait: byParcels(s.delivered), plus: true, part: 'courier' };
  }

  /** Homes and cars: what the money is for. */
  private async life(tab: Tab): Promise<void> {
    const s = save().courier;
    const was = s.plate;
    await openLife({ ...this.ctx(), go: t('ui.back') }, this.g.el, tab);
    if (s.plate !== was) this.g.fromBehind = 6;
    this.moveIn();
    this.g.prog.check();
    this.idx = Math.max(0, this.list.findIndex((c) => c.id === s.car));
    this.draw();
  }

  /** The shift that is over counts for the whole month: rent, family and bank are paid, and there is time to spend. */
  private async month(): Promise<void> {
    const g = this.g, s = save().courier, r = closeMonth(s.home, s, g.daily, leastOf(g.st.delivered));
    persist();
    await showMonth(r, s.money, g.el);
    await openLife(this.ctx(), g.el, betterCar(s.car, byParcels(s.delivered)) ? 'car' : 'home');
    g.prog.check();
    this.open();
  }

  /** Today's three goals and the run of days. */
  goals(): void {
    const g = this.g;
    sfx.tap();
    const c = save().courier;
    const list = g.prog.goals();
    const all = list.every((x) => x.done);
    g.modal([
      h('div', { class: 'goals' }, ...list.map(goalRow), mileRow()),
      h('p', { class: 'goal-note' + (all ? ' done' : '') }, all ? t('c.goal.allDone') : t('c.goal.allNote', som(REWARDS.allGoals))),
      h('div', { class: 'goal-streak' }, svg(FLAME, 'ico'), h('span', null, h('b', null, t('c.goal.streak', Math.max(c.streak, 0))), h('small', null, t('c.goal.streakNote')))),
    ], { title: t('c.goal.title'), dismissable: true, cls: 'prog-sheet' });
  }

  /** The ten levels: his, those behind him and those to come. */
  levels(): void {
    const n = save().courier.delivered, lv = levelOf(n), up = LEVELS[lv + 1];
    sfx.tap();
    this.g.modal([
      h('p', { class: 'goal-note' }, t('lv.text')),
      up ? h('div', { class: 'goal' }, h('div', { class: 'goal-main' }, h('span', { class: 'goal-text' }, t('lv.next', up.at - n, levelName(lv + 1))), h('div', { class: 'bar' }, h('i', { style: { width: Math.max(4, ((n - LEVELS[lv].at) / (up.at - LEVELS[lv].at)) * 100) + '%' } })))) : null,
      h('div', { class: 'lv-list' }, LEVELS.map((x, i) => h('div', { class: 'lv-row' + (i === lv ? ' now' : i > lv ? ' shut' : '') }, h('span', { html: badge(i) }), h('b', null, levelName(i)), h('small', null, t('lv.at', num(x.at)))))),
      h('div', { class: 'row', style: { gap: '8px', marginTop: '12px' } }, btn(t('c.g.how'), () => this.how(), 'btn btn-ghost btn-block'), btn(t('c.cta.courier'), () => openLink(links.courier()), 'btn btn-ghost btn-block')),
    ].filter((x): x is HTMLDivElement => !!x), { title: t('lv.title'), dismissable: true, cls: 'prog-sheet' });
  }

  /** Every medal: the ones won, and how far the others are. */
  medals(): void {
    const g = this.g;
    sfx.tap();
    const c = save().courier;
    const tiles = MEDALS.map((m) => {
      const v = g.prog.medal(m);
      return h('div', { class: 'medal t' + m.tier + (v.have ? ' have' : '') },
        h('i', { class: 'medal-disc' }, svg(medalIcon(m), 'ico')),
        h('b', null, v.name),
        h('small', null, v.have ? '+' + som(v.reward) : v.text),
        !v.have && v.progress ? h('em', null, v.progress) : null);
    });
    const found = new Set(c.sights);
    const body: Node[] = [h('p', { class: 'goal-note' }, t('c.md.note')), h('div', { class: 'medals' }, ...tiles)];
    if (g.sights.length) {
      body.push(
        h('h3', { class: 'prog-h' }, t('c.sight.title') + ' · ' + g.sights.filter((x) => found.has(x.id)).length + ' / ' + g.sights.length),
        h('div', { class: 'sights' }, ...g.sights.map((x) => h('span', { class: 'sight' + (found.has(x.id) ? ' have' : '') }, found.has(x.id) ? x.name : t('c.sight.hidden')))));
    }
    body.push(...starAlbum(g));
    g.modal(body, { title: t('c.md.title') + ' · ' + c.achievements.length + ' / ' + MEDALS.length, dismissable: true, cls: 'prog-sheet' });
  }

  how(lines = ['c.how.1', 'c.how.2', 'c.how.3', 'c.how.4', 'c.how.7', 'c.how.5', 'c.how.6']): void {
    const g = this.g;
    if (hasKeys()) lines = [...lines, 'c.how.8'];
    const li = (k: string) => h('li', null, t(k));
    const s = g.modal([h('ul', { class: 'how' }, ...lines.map(li)), btn(t('c.how.go'), () => s.close(), 'btn btn-primary btn-lg btn-block')], { title: t('c.g.how') });
  }

  // ---- after the shift ---------------------------------------------------------------------------

  summary(): void {
    const g = this.g;
    this.close();
    const st = g.st;
    const s = save().courier;
    const net = g.net();
    const big = h('b', { class: 'sum-net' + (net < 0 ? ' neg' : '') }, som(0));
    const row = (label: string, v: string, cls = '') => h('div', { class: 'ph-row ' + cls }, h('span', null, label), h('b', null, v));
    const minus = (v: number) => (v > 0 ? '−' + som(v) : som(0));
    const fam = Math.min(100, (st.family / FAMILY_GOAL) * 100);
    const won = MEDALS.filter((m) => g.prog.won.includes(m.id));
    // the best car this shift has opened: his with one tap
    const up = betterCar(s.car, byParcels(s.delivered)), isNew = !!up && CAR_LADDER[carRank(up)].at > s.delivered - st.delivered;
    this.el = h('div', { class: 'garage sum' },
      h('div', { class: 'sum-card' },
        h('small', { class: 'sum-kicker' }, t('c.sum.kicker', Math.round((g.clock - SHIFT.startMin) / 60))),
        h('h2', null, t(net >= 900_000 ? 'c.sum.great' : net >= 400_000 ? 'c.sum.good' : net >= 0 ? 'c.sum.ok' : 'c.sum.bad')),
        big,
        h('div', { class: 'sum-rows' },
          row(t('c.m.jobs'), som(st.jobs)), row(t('c.m.tips'), som(st.tips)), st.miles ? row(t('c.m.miles'), som(st.miles)) : null, st.bonus > 0 ? row(t('c.m.bonus'), som(st.bonus)) : null, st.biz ? row(t('c.m.biz'), som(st.biz), st.biz < 0 ? 'neg' : '') : null, row(t('c.m.food'), minus(st.food), 'neg'),
          row(t('c.m.repair'), minus(st.repair + st.other), 'neg'), row(t('c.m.fines'), minus(st.fines), 'neg')),
        h('div', { class: 'sum-facts' },
          h('div', null, h('b', null, String(st.delivered)), h('small', null, t('c.m.delivered'))),
          h('div', null, h('b', null, st.onTime + ' / ' + st.delivered), h('small', null, t('c.sum.onTime'))),
          h('div', null, h('b', null, Math.round(s.reliability) + '%'), h('small', null, t('c.g.rel'))),
          h('div', null, h('b', null, String(st.kind)), h('small', null, t('c.sum.kind'))),
          h('div', null, h('b', null, km(st.km * 1000).replace(/\s*(km|км)$/, '')), h('small', null, t('c.km'))),
          h('div', null, h('b', null, st.signals + ' / ' + (st.signals + st.noSignal)), h('small', null, t('c.sum.signals')))),
        h('div', { class: 'sum-fam' }, h('span', null, t('c.m.family')), h('b', null, som(st.family))),
        h('div', { class: 'bar' }, h('i', { style: { width: fam + '%' } })),
        h('p', { class: 'sum-line' }, t(st.violations === 0 ? 'c.sum.clean' : 'c.sum.viol', st.violations)),
        s.rated ? h('p', { class: 'sum-line' }, '★ ' + t('c.d.avg', dec(g.jobs.rating)) + '. ' + t('c.d.avgHow') + '.') : null,
        up ? this.offerCar(up, isNew) : null,
        won.length ? h('div', { class: 'sum-medals' }, h('small', { class: 'sum-kicker' }, t('c.md.new')), h('div', { class: 'sum-medal-row' }, ...won.map((m) => h('span', { class: 'medal-chip t' + m.tier }, svg(medalIcon(m), 'ico'), t('c.md.' + m.id))))) : null,
        h('div', { class: 'sum-goals' }, h('small', { class: 'sum-kicker' }, t('c.goal.title') + ' · ' + g.prog.doneToday() + ' / 3'), ...g.prog.goals().map(goalRow), mileRow()),
        h('div', { class: 'sum-cta' }, h('p', null, t('c.cta.text')), btn(t('c.cta.courier'), () => openLink(links.courier()), 'btn btn-primary btn-block')),
        // the page is longer than any screen: the next step stays in sight at its lower edge
        h('div', { class: 'sum-next' }, btn(t('c.sum.month'), () => { sfx.tap(); void this.month(); }, 'btn btn-go btn-block')),
        h('div', { class: 'sheet-actions' },
          btn([svg(ICON.share), t('ui.share')], () => void invite(t('c.sum.share', som(net), st.delivered)), 'btn'),
          btn(t('ui.menu'), () => g.exit(), 'btn btn-ghost')),
      ));
    g.el.appendChild(this.el);
    countUp(big, 0, net, (n) => som(n), 1100);
    if (net > 0) sfx.fanfare();
  }

  /** The new car on the page of the day: a picture, what it brings, and one button. */
  private offerCar(id: string, isNew: boolean): HTMLElement {
    const x = CAR_LADDER[carRank(id)], pic = h('img', { alt: x.name, class: 'life-car' });
    void carPicture(id).then((u) => { pic.src = u; });
    const b = btn(t('life.car.take'), () => { this.take(id); b.replaceWith(h('b', { class: 'sum-got' }, '✓ ' + t('life.driving'))); }, 'btn btn-go btn-block');
    return h('div', { class: 'sum-car' }, h('small', { class: 'sum-kicker' }, t(isNew ? 'c.sum.newCar' : 'c.sum.better')), h('div', { class: 'sum-car-row' }, pic, h('div', null, h('b', null, x.name), h('span', null, t('life.car.plus', Math.round(x.plus * 100))))), b);
  }

  dispose(): void {
    this.close();
  }
}
