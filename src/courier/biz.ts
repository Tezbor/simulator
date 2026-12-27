// Depo+ points of his own. They are bought, staffed and advertised from the phone, and bring money while he drives:
// so many people want their parcels every hour, the cells and the staff can hand over so many of them, and what is
// left after rent, wages and advertising goes into the till. Whoever has to queue gives fewer stars, and fewer come.
import { PLACES } from '../../server/src/wire';
import { PLACE_NAME } from './place';
import '../styles/biz.css';
import { btn, clear, h, pick } from '../shared/dom';
import { addTable, dec, num, som, t, tr } from '../shared/i18n';
import { links, openLink } from '../shared/links';
import { persist, save, type BizPoint } from '../shared/store';
import { sfx } from '../shared/audio';
import { depoLogo, toast } from '../shared/ui';
import { lineOf, voice } from '../talk/talk';
import type { Poi } from './city';
import { BIZ, SHIFT } from './config';
import type { Game } from './game';
import type { Action } from './hud';

addTable({
  'c.ph.biz': ['Biznes', 'Бизнес', 'Business'],
  'c.m.biz': ['Biznes', 'Бизнес', 'Business'],
  'c.biz.till': ['Kassada', 'В кассе', 'In the till'],
  'c.biz.take': ['Olish', 'Забрать', 'Collect'],
  'c.biz.all': ['Jami foyda: {0}', 'Вся прибыль: {0}', 'Profit so far: {0}'],
  'c.biz.none': ['Depo+ punkti siz haydab yurganda ham pul ishlaydi. Birinchisini tanlang!', 'Пункт Depo+ зарабатывает, пока вы за рулём. Выберите первый!', 'A Depo+ point earns money while you drive. Choose your first!'],
  'c.biz.mine': ['Mening punktlarim', 'Мои пункты', 'My points'],
  'c.biz.sale': ['Sotuvda', 'Продаются', 'For sale'],
  'c.biz.crowd': ['Soatiga ~{0} posilka', '~{0} посылок в час', '~{0} parcels an hour'],
  'c.biz.rent': ['Ijara {0} / soat', 'Аренда {0} / час', 'Rent {0} an hour'],
  'c.biz.back': ['{0} smenada pulini qaytaradi', 'Окупится за {0} смены', 'Pays for itself in {0} shifts'],
  'c.biz.buy': ['Sotib olish · {0}', 'Купить · {0}', 'Buy · {0}'],
  'c.biz.short': ['Yana {0} kerak', 'Не хватает {0}', '{0} short'],
  'c.biz.bought': ['Tabriklaymiz! {0} endi sizniki', 'Поздравляем! {0} теперь ваш', 'Congratulations! {0} is yours'],
  'c.biz.hour': ['{0} / soat', '{0} / час', '{0} an hour'],
  'c.biz.today': ['Bugun {0} ta posilka · {1}', 'Сегодня {0} посылок · {1}', 'Today {0} parcels · {1}'],
  'c.biz.costs': ['Xarajat {0} / soat', 'Расходы {0} / час', 'Costs {0} an hour'],
  'c.biz.staff': ['Xodimlar', 'Сотрудники', 'Staff'],
  'c.biz.ads': ['Reklama', 'Реклама', 'Advertising'],
  'c.biz.cells': ['Yacheyka: {0}-daraja', 'Ячейки: уровень {0}', 'Cells: level {0}'],
  'c.biz.max': ['Eng yuqori daraja', 'Максимум', 'Top level'],
  'c.biz.coffee': ['Kofe apparati', 'Кофейный автомат', 'Coffee machine'],
  'c.biz.has': ['Bor', 'Есть', 'Installed'],
  'c.biz.n.staff': ['Navbat uzun: xodim qo‘shing', 'Очередь: нужен ещё сотрудник', 'There’s a queue: add staff'],
  'c.biz.n.cells': ['Yacheykalar to‘la: kengaytiring', 'Ячейки заполнены: расширяйтесь', 'The cells are full: add more'],
  'c.biz.n.ok': ['Hammasi joyida', 'Всё идёт хорошо', 'All is well'],
  'c.biz.n.idle': ['Mijoz kam: reklama yordam beradi', 'Клиентов мало: поможет реклама', 'Few customers: advertising helps'],
  'c.biz.fix': ['Printerni tuzatish · {0}', 'Починить принтер · {0}', 'Repair the printer · {0}'],
  'c.biz.sell': ['Sotish', 'Продать', 'Sell'],
  'c.biz.sellAsk': ['{0} uchun {1} berishadi. Sotasizmi?', 'За {0} дают {1}. Продать?', 'You’d get {1} for {0}. Sell it?'],
  'c.biz.map': ['Yo‘l ko‘rsat', 'Проложить путь', 'Take me there'],
  'c.biz.visit': ['Punktimga kirish', 'Зайти в свой пункт', 'Look in on my point'],
  'c.biz.boss': ['Boshliq keldi! Ikki soat hamma tez ishlaydi', 'Начальник пришёл! Два часа все работают быстрее', 'The boss is here! Everyone works faster for two hours'],
  'c.biz.real': ['Haqiqiy Depo+ punktini ochish', 'Открыть настоящий пункт Depo+', 'Open a real Depo+ point'],
});

/** People who want their parcels in an hour, point by point as they stand on the map. */
const CROWD = [24, 31, 19, 28, 44, 26, 18, 35, 21];
export interface Site { p: Poi; crowd: number; rent: number; price: number }

const terms = (crowd: number): Omit<Site, 'p'> => ({ crowd, rent: 5_000 + crowd * 250, price: Math.round((BIZ.base + crowd * BIZ.perHead) / 100_000) * 100_000 });

interface Flow { want: number; done: number; neck: '' | 'staff' | 'cells' | 'broke'; take: number; cost: number; net: number }

export class Biz {
  /** what the points have earned today and he has not yet taken */
  till = 0;
  private last = SHIFT.startMin;
  private day = new Map<number, { net: number; done: number; seen: number }>();
  private newsT = 40;
  private open = -1;

  constructor(private g: Game) {}

  get own(): BizPoint[] { return save().courier.biz; }
  /** The places on the map. */
  private sites: Site[] | null = null;
  private get first(): number { return PLACES.indexOf(this.g.city.place.id) * 100; }
  private here(i: number): boolean { return Math.floor(i / 100) * 100 === this.first; }
  site(i: number): Site {
    this.sites ??= this.g.city.poisOf('depo').map((p, n) => {
      const crowd = CROWD[n % CROWD.length];
      return { p, ...terms(crowd) };
    });
    // a point in another city goes on earning; only its place is not on this map
    return this.here(i) ? this.sites[i % 100] : { p: this.sites[0].p, ...terms(CROWD[(i % 100) % CROWD.length]) };
  }
  private get count(): number { this.site(0); return this.sites!.length; }
  private name(i: number): string { return this.here(i) ? tr(this.site(i).p.name) : 'Depo+ · ' + tr(PLACE_NAME[PLACES[Math.floor(i / 100)] ?? 'toshkent']); }
  private today(i: number): { net: number; done: number; seen: number } { let d = this.day.get(i); if (!d) this.day.set(i, (d = { net: 0, done: 0, seen: -1 })); return d; }

  /** An hour in the life of a point, as things stand. */
  flow(p: BizPoint, clock = this.g.clock): Flow {
    const s = this.site(p.id), rush = clock >= 17 * 60 ? 1.3 : clock >= 12 * 60 && clock < 14 * 60 ? 1.15 : clock < 11 * 60 ? 0.75 : 0.95;
    const want = s.crowd * BIZ.adsPull[p.ads] * (0.55 + 0.09 * p.rate) * rush, cells = BIZ.cells[p.cells - 1] * (p.broken ? 0.5 : 1), hands = p.staff * BIZ.hands * (this.today(p.id).seen + 120 > clock && this.today(p.id).seen >= 0 ? 1.35 : 1);
    const done = Math.min(want, cells, hands), take = done * (BIZ.fee + (p.coffee ? BIZ.coffee : 0)), cost = s.rent + p.staff * BIZ.wage + BIZ.ads[p.ads];
    return { want, done, neck: done > want * 0.93 ? '' : p.broken && cells <= hands ? 'broke' : cells < hands ? 'cells' : 'staff', take, cost, net: take - cost };
  }

  onShiftStart(): void { this.till = 0; this.last = SHIFT.startMin; this.day.clear(); this.newsT = 45; }

  /** The evening: the till is emptied, and the day goes into the books. */
  onShiftEnd(): void {
    this.tick();
    for (const p of this.own) { p.days.push(Math.round(this.today(p.id).net)); if (p.days.length > 7) p.days.shift(); }
    this.take(true);
  }

  private tick(): void {
    const g = this.g, hrs = (g.clock - this.last) / 60;
    this.last = g.clock;
    if (hrs <= 0 || hrs > 6) return;
    for (const p of this.own) {
      const f = this.flow(p), d = this.today(p.id), n = f.net * hrs;
      d.net += n; d.done += f.done * hrs; p.made += n; this.till += n;
      p.rate = Math.max(2, Math.min(5, p.rate + (f.done >= f.want * 0.93 ? 0.1 : -0.35 * (1 - f.done / f.want)) * hrs));
    }
  }

  update(dt: number): void {
    if (!this.own.length || this.g.lead) return;
    this.tick();
    this.newsT -= dt;
    if (this.newsT > 0) return;
    const g = this.g;
    if (g.blocking || (g.mode !== 'drive' && g.mode !== 'foot') || g.jobs.flow || g.street.talks || g.calls.on || g.services.hunted || g.throwing.busy) { this.newsT = 6; return; }
    this.newsT = 75 + Math.random() * 60;
    const p = pick(this.own), f = this.flow(p);
    if (!p.broken && Math.random() < 0.2) { p.broken = true; this.tell(p, 'broke'); } else if (f.neck === 'staff' && p.staff < 3) this.tell(p, 'queue'); else if (f.neck === 'cells' && p.cells < 3) this.tell(p, 'full'); else if (f.neck === 'broke') this.tell(p, 'broke'); else if (!f.neck && f.net > 150_000 && Math.random() < 0.6) this.tell(p, 'good');
  }

  /** The one who runs the place sends a voice message. */
  private tell(p: BizPoint, what: 'hi' | 'queue' | 'full' | 'good' | 'broke'): void {
    sfx.nav();
    void voice('bz.' + what, { phone: true, volume: 0.9 });
    toast(this.name(p.id) + ': ' + lineOf('bz.' + what), what === 'good' || what === 'hi' ? 'good' : 'info', 4600);
  }

  private take(quiet = false): void {
    const n = Math.round(this.till / 1000) * 1000;
    if (!n) return;
    this.till -= n;
    this.g.pay(n, 'biz', quiet);
    persist();
  }
  private spend(sum: number): boolean {
    const c = save().courier;
    if (c.money < sum) { sfx.bad(); toast(t('c.biz.short', som(sum - c.money)), 'bad', 2600); return false; }
    c.money -= sum; this.g.hud.setMoney(c.money); sfx.cash(); persist();
    return true;
  }

  /** In front of a point of his own. */
  actions(out: Action[]): void {
    const g = this.g;
    if (!this.own.length || g.lead || g.jobs.flow || (g.mode === 'drive' && g.car.kmh > 8)) return;
    const x = g.foot.active ? g.foot.x : g.car.x, z = g.foot.active ? g.foot.z : g.car.z;
    const p = this.own.find((q) => { if (!this.here(q.id)) return false; const s = this.site(q.id).p; return Math.min(Math.hypot(s.x - x, s.z - z), Math.hypot(s.doorX - x, s.doorZ - z)) < 11; });
    if (!p || this.today(p.id).seen >= 0 && this.today(p.id).seen + 120 > g.clock) return;
    out.push({
      id: 'biz', label: t('c.biz.visit'), cls: 'btn-dark', run: () => {
        this.today(p.id).seen = g.clock; p.rate = Math.min(5, p.rate + 0.4);
        toast(t('c.biz.boss'), 'good', 3600);
        const f = this.flow(p);
        void voice('bz.' + (p.broken ? 'broke' : f.neck === 'staff' ? 'queue' : f.neck === 'cells' ? 'full' : 'good'));
        this.open = p.id;
        g.jobs.openPhone('biz');
      },
    });
  }

  // ---- the page in the phone ---------------------------------------------------------------------------------

  tab(body: HTMLElement, close: () => void): void {
    const g = this.g, own = this.own, redraw = (): void => { clear(body); this.tab(body, close); };
    this.tick();
    if (own.length) {
      const made = own.reduce((a, p) => a + p.made, 0), take = btn(t('c.biz.take'), () => { this.take(); redraw(); }, 'btn btn-go');
      take.disabled = this.till < 1000;
      body.append(h('div', { class: 'biz-till' }, h('div', null, h('small', null, t('c.biz.till')), h('b', { class: this.till < 0 ? 'neg' : '' }, som(Math.round(this.till / 1000) * 1000)), h('small', null, t('c.biz.all', som(Math.round(made / 1000) * 1000)))), take));
      body.append(h('b', { class: 'biz-h' }, t('c.biz.mine')));
      for (const p of own) body.append(this.card(p, redraw, close));
    } else body.append(h('p', { class: 'biz-lead' }, depoLogo(false, 'biz-logo'), t('c.biz.none')));

    const rest = Array.from({ length: this.count }, (_, i) => this.first + i).filter((i) => !own.some((p) => p.id === i)).sort((a, b) => this.site(a).price - this.site(b).price);
    if (rest.length) body.append(h('b', { class: 'biz-h' }, t('c.biz.sale')));
    for (const i of rest) {
      const s = this.site(i), fresh: BizPoint = { id: i, cells: 1, staff: 1, ads: 0, coffee: false, rate: 5, broken: false, made: 0, spent: s.price, days: [] }, f = this.flow(fresh, 15 * 60), money = save().courier.money, can = money >= s.price;
      const buy = btn(can ? t('c.biz.buy', som(s.price)) : som(s.price) + ' · ' + t('c.biz.short', som(s.price - money)), () => {
        if (!this.spend(s.price)) return;
        own.push(fresh); this.open = i; persist();
        sfx.fanfare(); toast(t('c.biz.bought', this.name(i)), 'good', 4200); this.tell(fresh, 'hi');
        g.prog.check();
        redraw();
      }, 'btn btn-go');
      buy.disabled = !can;
      body.append(h('div', { class: 'biz-card' },
        h('div', { class: 'biz-top' }, h('b', null, this.name(i)), h('small', null, g.city.districtAt(s.p.x, s.p.z))),
        h('p', { class: 'biz-facts' }, h('span', null, t('c.biz.crowd', s.crowd)), h('span', null, t('c.biz.rent', som(s.rent))), h('span', { class: 'good' }, t('c.biz.back', Math.max(2, Math.ceil(s.price / (f.net * 12)))))),
        h('div', { class: 'biz-row' }, buy, this.way(i, close))));
    }
    body.append(btn(t('c.biz.real'), () => openLink(links.openPoint()), 'btn btn-ghost btn-block'));
  }

  private way(i: number, close: () => void): HTMLElement {
    const p = this.site(i).p;
    return btn(t('c.biz.map'), () => { sfx.ok(); this.g.jobs.setDetour({ x: p.x, z: p.z, front: p.front, label: tr(p.name), r: p.r + 2 }); close(); }, 'btn biz-way');
  }

  private card(p: BizPoint, redraw: () => void, close: () => void): HTMLElement {
    const f = this.flow(p), d = this.today(p.id), shut = this.open !== p.id, money = save().courier.money;
    const head = h('button', { type: 'button', class: 'biz-top', onclick: () => { sfx.tap(); this.open = shut ? p.id : -1; redraw(); } }, h('b', null, this.name(p.id)), h('span', { class: 'biz-star' }, '★ ' + dec(p.rate)), h('span', { class: 'biz-open' }, shut ? '▾' : '▴'));
    const max = Math.max(1, ...p.days, d.net), bars = h('div', { class: 'biz-bars' }, ...[...p.days, d.net].map((v, i, a) => h('i', { class: (v < 0 ? 'neg' : '') + (i === a.length - 1 ? ' now' : ''), style: { height: Math.max(8, Math.abs(v / max) * 100) + '%' }, title: som(Math.round(v)) })));
    const idle = f.want < Math.min(BIZ.cells[p.cells - 1], p.staff * BIZ.hands) * 0.7 && p.ads < 2, note = p.broken ? null : h('p', { class: 'biz-note' + (f.neck ? ' warn' : '') }, t(f.neck ? 'c.biz.n.' + f.neck : idle ? 'c.biz.n.idle' : 'c.biz.n.ok'));
    const card = h('div', { class: 'biz-card mine' + (shut ? '' : ' open') }, head,
      h('div', { class: 'biz-mid' }, h('div', null, h('strong', { class: f.net < 0 ? 'neg' : '' }, (f.net > 0 ? '+' : '') + t('c.biz.hour', som(Math.round(f.net / 1000) * 1000))), h('span', null, t('c.biz.today', num(Math.round(d.done)), som(Math.round(d.net / 1000) * 1000))), h('span', null, t('c.biz.costs', som(f.cost)))), bars), note);
    if (p.broken) card.append(btn(t('c.biz.fix', som(BIZ.repair)), () => { if (this.spend(BIZ.repair)) { p.broken = false; persist(); redraw(); } }, 'btn btn-danger btn-block'));
    if (shut) return card;

    const step = (label: string, v: number, min: number, top: number, set: (n: number) => void, foot: string): HTMLElement => {
      const less = btn('−', () => { sfx.tap(); set(v - 1); persist(); redraw(); }, 'biz-pm'), more = btn('+', () => { sfx.tap(); set(v + 1); persist(); redraw(); }, 'biz-pm');
      less.disabled = v <= min; more.disabled = v >= top;
      return h('div', { class: 'biz-step' }, h('span', null, label, h('small', null, foot)), less, h('b', null, String(v)), more);
    };
    const up = p.cells < 3 ? BIZ.cellsCost[p.cells] : 0;
    const buy = (label: string, sum: number, f2: () => void, off: string): HTMLElement => { const b = btn(sum ? label + ' · ' + som(sum) : label + ' · ' + off, () => { if (this.spend(sum)) { p.spent += sum; f2(); persist(); redraw(); } }, 'btn'); b.disabled = !sum || money < sum; return b; };
    card.append(
      step(t('c.biz.staff'), p.staff, 1, 3, (n) => { p.staff = n; }, t('c.biz.hour', '−' + som(BIZ.wage))),
      step(t('c.biz.ads'), p.ads, 0, 2, (n) => { p.ads = n; }, t('c.biz.hour', '−' + som(BIZ.ads[Math.min(2, p.ads + (p.ads ? 0 : 1))]))),
      buy(t('c.biz.cells', Math.min(3, p.cells + 1)), up, () => { p.cells++; }, t('c.biz.max')),
      buy(t('c.biz.coffee'), p.coffee ? 0 : BIZ.coffeeCost, () => { p.coffee = true; }, t('c.biz.has')),
      h('div', { class: 'biz-row' }, this.way(p.id, close), btn(t('c.biz.sell'), async () => {
        const back = Math.round((p.spent * BIZ.sell) / 100_000) * 100_000;
        close();
        if ((await this.g.choose(t('c.biz.sell'), t('c.biz.sellAsk', this.name(p.id), som(back)), [{ label: t('ui.cancel'), cls: 'btn btn-primary' }, { label: t('c.biz.sell'), cls: 'btn btn-danger' }])) !== 1) return;
        const c = save().courier, i = c.biz.indexOf(p);
        if (i < 0) return;
        c.biz.splice(i, 1); c.money += back; this.g.hud.setMoney(c.money); sfx.cash(); persist();
      }, 'btn btn-ghost')));
    return card;
  }
}
