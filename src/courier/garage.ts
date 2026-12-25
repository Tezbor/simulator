// Before and after the driving: choosing a car, the end-of-shift summary, and the screen
// that follows when the day ends badly.
import { btn, clear, h, svg } from '../shared/dom';
import { km, num, onLang, som, t, tr } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { ICON, countUp, fargoLogo, langButton, share, soundButton, toast } from '../shared/ui';
import { links, openLink } from '../shared/links';
import { CARS, FAMILY_GOAL, PAY, RANKS, REWARDS, SHIFT, rankFor } from './config';
import { closeMonth } from '../life/life';
import { openLife, short, showMonth } from '../life/ui';
import type { Cause, Game } from './game';
import { FLAME, GOAL_ICON, MEDALS, TARGET, medalIcon, type Goal } from './progress';

const FUEL_KEY = { petrol: 'c.car.petrol', methane: 'c.car.methane', electric: 'c.car.electric' } as const;

const MEDAL_STAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5.5"/><path d="m8.6 13.4-1.600 7.100L12 18l5 2.500-1.600-7.100"/></svg>'.replace(/(\d)\.(\d)00/g, '$1.$2');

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

  constructor(private g: Game) {}

  private close(): void {
    this.el?.remove();
    this.el = null;
    this.off?.();
    this.off = null;
  }

  open(): void {
    const g = this.g;
    this.close();
    g.services.clear();
    g.setMode('menu');
    g.hud.show('menu');
    const s = save().courier;
    this.idx = Math.max(0, CARS.findIndex((c) => c.id === s.car));
    g.parkAt(g.city.home);
    this.el = h('div', { class: 'garage' });
    g.el.appendChild(this.el);
    this.off = onLang(() => this.draw());
    this.draw();
  }

  private draw(): void {
    const g = this.g;
    const el = this.el;
    if (!el) return;
    const s = save().courier;
    const car = CARS[this.idx];
    if (g.spec.id !== car.id) g.setCar(car.id);
    const owned = s.cars.includes(car.id);
    clear(el);
    const move = (d: number) => { sfx.tap(); this.idx = (this.idx + d + CARS.length) % CARS.length; this.draw(); };
    const rank = rankFor(s.delivered);
    const nextRank = RANKS[rank + 1];
    g.prog.roll();
    const doneToday = g.prog.doneToday();

    let main: HTMLElement;
    if (owned) {
      main = btn([svg(ICON.play), t('c.g.start')], () => {
        s.car = car.id;
        persist();
        sfx.ok();
        this.close();
        g.startShift();
        if (!s.tutorialDone) this.how();
      }, 'btn btn-primary btn-lg btn-block');
    } else {
      // the dealer takes the old car, and the bank helps
      main = btn(t('c.g.dealer', short(car.price)), () => { sfx.tap(); void this.life('car'); }, 'btn btn-lg btn-block btn-dark');
    }

    const sticker = h('button', { type: 'button', class: 'g-sticker' + (s.sticker ? ' on' : ''), onclick: () => { s.sticker = !s.sticker; persist(); sfx.tap(); g.setCar(car.id); this.draw(); } },
      h('i', { class: 'switch' }), h('span', null, h('b', null, t('c.g.sticker')), h('small', null, t('c.g.stickerNote', Math.round(PAY.stickerBonus * 100)))));

    el.append(
      h('div', { class: 'g-top' },
        btn(svg(ICON.back), () => g.exit(), 'icon-btn', { 'aria-label': t('ui.menu') }),
        fargoLogo('g-logo'), h('span', { class: 'g-title' }, 'Kuryer'),
        h('span', { class: 'grow' }), langButton(), soundButton()),
      h('div', { class: 'g-row' },
        h('div', { class: 'g-wallet' }, h('span', null, t('c.g.wallet')), h('b', null, som(s.money))),
        h('div', { class: 'g-side' },
          h('button', { type: 'button', class: 'g-pill' + (doneToday === 3 ? ' full' : ''), onclick: () => this.goals() }, svg(TARGET), h('small', null, t('c.goal.short')), h('b', null, doneToday + ' / 3')),
          h('button', { type: 'button', class: 'g-pill gold', onclick: () => this.medals() }, svg(MEDAL_STAR), h('small', null, t('c.md.title')), h('b', null, s.achievements.length + ' / ' + MEDALS.length)))),
      h('div', { class: 'g-spacer' }),
      h('div', { class: 'g-panel' },
        h('div', { class: 'g-car' },
          btn(svg(ICON.back), () => move(-1), 'icon-btn', { 'aria-label': 'prev' }),
          h('div', { class: 'g-name' }, h('small', null, car.make), h('b', null, car.name), h('span', { class: 'g-own ' + (owned ? 'yes' : '') }, owned ? t('c.g.owned') : som(car.price))),
          btn(svg(ICON.back, 'ico flip'), () => move(1), 'icon-btn', { 'aria-label': 'next' })),
        h('div', { class: 'g-chips' },
          h('span', { class: 'chip' }, t('c.offer.size', car.size)),
          h('span', { class: 'chip' }, t(FUEL_KEY[car.fuel])),
          h('span', { class: 'chip' }, t('c.car.parcels', Math.round(PAY.routeStops[car.size] * 6.5))),
          h('span', { class: 'chip' }, car.top + ' ' + t('c.kmh'))),
        h('p', { class: 'g-blurb' }, tr(car.blurb)),
        sticker,
        main,
        h('div', { class: 'g-stats' },
          h('div', null, h('b', null, num(s.delivered)), h('small', null, t('c.m.delivered'))),
          h('div', null, h('b', null, tr(RANKS[rank].name)), h('small', null, nextRank ? t('c.g.nextRank', nextRank.at - s.delivered) : t('c.g.topRank'))),
          h('div', null, h('b', null, Math.round(s.reliability) + '%'), h('small', null, t('c.g.rel')))),
        h('div', { class: 'g-links' }, btn(t('life.title'), () => { sfx.tap(); void this.life('home'); }, 'btn btn-ghost'), btn(t('c.g.how'), () => this.how(), 'btn btn-ghost'), btn(t('c.cta.courier'), () => openLink(links.courier()), 'btn btn-ghost')),
      ),
    );
  }

  /** Homes and cars: what the money is for. */
  private async life(tab: 'home' | 'car'): Promise<void> {
    const s = save().courier;
    await openLife({ life: s.home, purse: s, cars: s, shops: false, look: (id) => this.g.visit(id), go: t('ui.back') }, this.g.el, tab);
    this.g.prog.check();
    this.idx = Math.max(0, CARS.findIndex((c) => c.id === s.car));
    this.draw();
  }

  /** The shift that is over counts for the whole month: rent, family and bank are paid, and there is time to spend. */
  private async month(net: number): Promise<void> {
    const g = this.g, s = save().courier, r = closeMonth(s.home, s, net);
    persist();
    await showMonth(r, s.money, g.el);
    await openLife({ life: s.home, purse: s, cars: s, shops: false, look: (id) => g.visit(id) }, g.el);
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
      h('div', { class: 'goals' }, ...list.map(goalRow)),
      h('p', { class: 'goal-note' + (all ? ' done' : '') }, all ? t('c.goal.allDone') : t('c.goal.allNote', som(REWARDS.allGoals))),
      h('div', { class: 'goal-streak' }, svg(FLAME, 'ico'), h('span', null, h('b', null, t('c.goal.streak', Math.max(c.streak, 0))), h('small', null, t('c.goal.streakNote')))),
    ], { title: t('c.goal.title'), dismissable: true, cls: 'prog-sheet' });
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
    g.modal(body, { title: t('c.md.title') + ' · ' + c.achievements.length + ' / ' + MEDALS.length, dismissable: true, cls: 'prog-sheet' });
  }

  how(): void {
    const g = this.g;
    const li = (k: string) => h('li', null, t(k));
    const s = g.modal([h('ul', { class: 'how' }, li('c.how.1'), li('c.how.2'), li('c.how.3'), li('c.how.4'), li('c.how.7'), li('c.how.5'), li('c.how.6')), btn(t('c.how.go'), () => s.close(), 'btn btn-primary btn-lg btn-block')], { title: t('c.g.how') });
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
    this.el = h('div', { class: 'garage sum' },
      h('div', { class: 'sum-card' },
        h('small', { class: 'sum-kicker' }, t('c.sum.kicker', Math.round((g.clock - SHIFT.startMin) / 60))),
        h('h2', null, t(net >= 900_000 ? 'c.sum.great' : net >= 400_000 ? 'c.sum.good' : net >= 0 ? 'c.sum.ok' : 'c.sum.bad')),
        big,
        h('div', { class: 'sum-rows' },
          row(t('c.m.jobs'), som(st.jobs)), row(t('c.m.tips'), som(st.tips)), st.bonus > 0 ? row(t('c.m.bonus'), som(st.bonus)) : null, row(t('c.m.fuel'), minus(st.fuel), 'neg'), row(t('c.m.food'), minus(st.food), 'neg'),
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
        won.length ? h('div', { class: 'sum-medals' }, h('small', { class: 'sum-kicker' }, t('c.md.new')), h('div', { class: 'sum-medal-row' }, ...won.map((m) => h('span', { class: 'medal-chip t' + m.tier }, svg(medalIcon(m), 'ico'), t('c.md.' + m.id))))) : null,
        h('div', { class: 'sum-goals' }, h('small', { class: 'sum-kicker' }, t('c.goal.title') + ' · ' + g.prog.doneToday() + ' / 3'), ...g.prog.goals().map(goalRow)),
        h('div', { class: 'sum-cta' }, h('p', null, t('c.cta.text')), btn(t('c.cta.courier'), () => openLink(links.courier()), 'btn btn-primary btn-block')),
        h('div', { class: 'sheet-actions' },
          btn(t('c.sum.month'), () => { sfx.tap(); void this.month(net); }, 'btn btn-go'),
          btn([svg(ICON.share), t('ui.share')], () => void share(t('c.sum.share', som(net), st.delivered)), 'btn'),
          btn(t('ui.menu'), () => g.exit(), 'btn btn-ghost')),
      ));
    g.el.appendChild(this.el);
    countUp(big, 0, net, (n) => som(n), 1100);
    if (net > 0) sfx.fanfare();
  }

  gameOver(cause: Cause, lost: number): void {
    const g = this.g;
    if (g.mode !== 'over') return;
    this.close();
    this.el = h('div', { class: 'garage over' },
      h('div', { class: 'sum-card over-card' },
        h('small', { class: 'sum-kicker' }, t('c.over.kicker')),
        h('h2', null, t('c.over.' + cause)),
        h('p', { class: 'over-text' }, t('c.over.' + cause + '.text')),
        lost > 0 ? h('p', { class: 'over-lost' }, t('c.over.lost', som(lost))) : null,
        h('p', { class: 'over-real' }, t('c.over.real')),
        h('div', { class: 'sheet-actions' },
          btn(t('c.over.again'), () => { g.services.clear(); this.open(); }, 'btn btn-primary btn-lg'),
          btn(t('ui.menu'), () => g.exit(), 'btn btn-ghost')),
      ));
    g.el.appendChild(this.el);
  }

  dispose(): void {
    this.close();
  }
}
