// Where the courier stops for something other than a parcel: the mechanic, the teahouse and home.
import { btn, h, pick, randInt } from '../shared/dom';
import { dec, dist, num, som, t, tr } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { toast } from '../shared/ui';
import { TRAFFIC_COLORS, buildCar, type CarMesh } from '../engine/cars';
import { buildPerson, type Person } from '../engine/people';
import type { Poi } from './city';
import { FAMILY_GOAL, FUEL, LOW_FUEL, PRICES, QUEUE, RESCUE, SHIFT, type Grade } from './config';
import type { Game } from './game';
import type { Action } from './hud';
import { lunch } from './lunch';

const round1k = (n: number) => Math.round(n / 1000) * 1000;

export class Places {
  private busy = false;
  /** the shift that has already had its lunch */
  private fed: object | null = null;

  constructor(private g: Game) {}

  // ---- what can be done right here ---------------------------------------------------------------

  actions(out: Action[]): void {
    const g = this.g;
    if (g.mode === 'foot' && g.foot.free && !this.busy && !g.jobs.busy()) for (const p of g.city.pois) {
      if ((p.type !== 'market' && p.type !== 'cafe') || Math.abs(p.doorX - g.foot.x) > 5 || Math.abs(p.doorZ - g.foot.z) > 5) continue;
      out.push({ id: 'in' + p.id, label: t('c.act.shop', tr(p.name)), run: () => void this.inside(p) });
    }
    if (g.mode !== 'drive' || this.busy) return;
    if (g.car.kmh > 6) return;
    for (const p of g.city.pois) {
      if (Math.abs(p.x - g.car.x) > 30 || Math.abs(p.z - g.car.z) > 30) continue;
      if (!g.nearPoi(p, p.station ? 2 : 0)) continue;
      switch (p.type) {
        case 'usta': out.push({ id: 'u' + p.id, label: t('c.act.repair'), run: () => void this.usta() }); break;
        case 'choyxona': out.push({ id: 'c' + p.id, label: t('c.act.eat'), run: () => void this.choyxona(p) }); break;
        case 'market': case 'cafe': if (!g.jobs.busy()) out.push({ id: 'in' + p.id, label: t('c.act.shop', tr(p.name)), run: () => void this.inside(p) }); break;
        // not at the very start of the shift, when the car is still parked at home
        case 'home': if (!g.lead && (g.st.km > 0.12 || g.clock > SHIFT.startMin + 30)) out.push({ id: 'h' + p.id, label: t('c.act.home'), run: () => void this.home() }); break;
        default: break;
      }
    }
  }

  // ---- mechanic, teahouse, home ------------------------------------------------------------------

  /** Into the shop: its rooms are fetched when somebody opens the door for the first time. */
  private async inside(p: Poi): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try { const m = await import('./indoor'); await (p.type === 'market' ? m.supermarket : m.cafe)(this.g, p); } finally { this.busy = false; }
  }
  private async usta(): Promise<void> {
    const g = this.g;
    this.busy = true;
    if (g.damage < 3 && !save().courier.flat) { await g.choose(t('c.usta.title'), t('c.usta.fine'), [{ label: t('ui.ok') }]); this.busy = false; return; }
    const cost = g.repair.base;
    if (!g.repair.can(cost)) { this.busy = false; void g.repair.offer(); return; }
    const r = await g.choose(t('c.usta.title'), t('c.usta.text', Math.round(g.damage), som(cost)), [{ label: t('c.usta.fix'), cls: 'btn btn-go' }, { label: t('c.later'), cls: 'btn' }]);
    if (r === 0) {
      g.pay(-cost, 'repair');
      g.addTime(15 + g.damage * 0.5);
      g.repair.mend();
      sfx.ok();
      toast(t('c.usta.done'), 'good');
    }
    this.busy = false;
  }

  private async choyxona(p: Poi): Promise<void> {
    const g = this.g;
    this.busy = true;
    // at noon there is more to it than a snack
    if (g.clock > 11.4 * 60 && g.clock < 15.2 * 60 && this.fed !== g.st) {
      const w = await g.choose(tr(p.name), t('c.lu.text'), [{ label: t('c.lu.in'), cls: 'btn btn-go' }, { label: t('c.lu.quick'), cls: 'btn' }, { label: t('c.later'), cls: 'btn btn-ghost' }]);
      if (w === 0) { this.fed = g.st; try { await lunch(g); } finally { this.busy = false; } return; }
      if (w === 2) { this.busy = false; return; }
    }
    const r = await g.choose(tr(p.name), t('c.eat.text'), [
      { label: t('c.eat.osh', som(PRICES.osh)), cls: 'btn btn-go' },
      { label: t('c.eat.somsa', som(PRICES.somsa)), cls: 'btn' },
      { label: t('c.eat.tea', som(PRICES.tea)), cls: 'btn' },
      { label: t('c.later'), cls: 'btn btn-ghost' },
    ]);
    if (r < 3) {
      const [cost, energy, min] = r === 0 ? [PRICES.osh, 65, 30] : r === 1 ? [PRICES.somsa, 25, 10] : [PRICES.tea, 10, 5];
      g.pay(-cost, 'food');
      g.rest(energy);
      g.addTime(min);
      g.energy = Math.min(100, g.energy + min * 0.06);
      toast(t('c.eat.done'), 'good');
      g.refreshHud();
    }
    this.busy = false;
  }

  private async home(): Promise<void> {
    const g = this.g;
    const s = save().courier;
    this.busy = true;
    const done = () => { this.busy = false; };
    const send = (n: number) => btn(som(n), () => {
      if (s.money < n) { sfx.bad(); toast(t('c.home.poor'), 'bad'); return; }
      g.pay(-n, 'family', true);
      s.family += n;
      sfx.cash();
      toast(t('c.home.sent', som(n)), 'good', 3000);
      g.kind();
      meter.style.width = Math.min(100, (g.st.family / FAMILY_GOAL) * 100) + '%';
      total.textContent = som(s.family);
      persist();
    }, 'btn');
    const meter = h('i', { style: { width: Math.min(100, (g.st.family / FAMILY_GOAL) * 100) + '%' } });
    const total = h('b', null, som(s.family));
    const sh = g.modal([
      h('p', { class: 'sheet-text' }, t('c.home.text')),
      h('div', { class: 'home-fam' }, h('span', null, t('c.home.total')), total),
      h('div', { class: 'bar' }, meter),
      h('small', { class: 'muted' }, t('c.home.goal', som(FAMILY_GOAL))),
      h('div', { class: 'pick-row' }, send(50_000), send(100_000), send(200_000)),
      h('div', { class: 'sheet-actions' },
        btn(t('c.home.in'), () => { sh.close(); void g.visit(s.home.home).then(() => { g.addTime(20); g.rest(24); }); }, 'btn'),
        btn(t('c.home.rest'), () => { g.addTime(30); g.rest(28); toast(t('c.home.rested'), 'good'); sh.close(); }, 'btn'),
        btn(t('c.home.end'), () => { sh.close(); window.setTimeout(() => g.endShift(), 200); }, 'btn btn-primary')),
    ], { title: t('c.home.title'), dismissable: true, onClose: done });
  }

  // ---- when it goes wrong ------------------------------------------------------------------------

  async dozeOff(): Promise<void> {
    const g = this.g;
    if (g.mode !== 'drive') return;
    if (g.car.kmh > 30) { void g.wreck.asleep(); return; }
    this.busy = true;
    g.car.v = 0;
    await g.choose(t('c.doze.title'), t('c.doze.text'), [{ label: t('ui.ok'), cls: 'btn btn-primary' }]);
    g.addTime(60);
    g.energy = 32;
    this.busy = false;
  }

  dispose(): void { this.busy = false; }
}
