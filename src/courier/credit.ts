// Cars on credit: a little now, the rest while he drives. Whoever does not pay is warned once, and then Nosir sends his boys.
// What they take can be won back, and the parcels that would have brought the car anyway wipe the debt.
import { btn, h } from '../shared/dom';
import { som, t } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { toast } from '../shared/ui';
import { CAR_LADDER, carRank } from '../life/data';
import { carById } from './config';
import type { Game } from './game';
import type { Missions } from './missions';
import { CREDIT, dueOf } from './loan';

const mins = (s: number): string => String(Math.max(1, Math.ceil(s / 60)));

export class Credit {
  private busy = false;
  constructor(private g: Game, private m: Missions) {}

  private get ms() { return save().courier.ms; }
  begin(): void { this.busy = false; this.look(); }
  end(): void { this.busy = false; }

  /** Parcels have opened the car in the meantime. */
  look(): void {
    const s = save().courier, ms = this.ms, l = ms.loan ?? ms.lost;
    if (!l || s.delivered < (CAR_LADDER[carRank(l.id)]?.at ?? 1e9)) return;
    if (ms.lost && !s.cars.includes(l.id)) s.cars = [...s.cars, l.id];
    ms.loan = ms.lost = null;
    persist();
    sfx.fanfare();
    toast(t('cr.free', carById(l.id).name), 'good', 5200);
  }

  update(dt: number): void {
    const g = this.g, l = this.ms.loan;
    if (!l || this.busy || g.works.on || g.derby || (g.mode !== 'drive' && g.mode !== 'foot') || g.blocking) return;
    l.t -= dt;
    if (l.t > 0) return;
    const s = save().courier, due = Math.min(l.left, l.part);
    if (s.money >= due) {
      g.pay(-due, 'other', true);
      l.left -= due; l.miss = 0; l.t = CREDIT.every;
      if (l.left <= 0) { this.ms.loan = null; sfx.fanfare(); toast(t('cr.over', carById(l.id).name), 'good', 5200); } else { sfx.cash(); toast(t('cr.paid', som(due), som(l.left)), 'info', 3600); }
      persist();
      return;
    }
    l.miss++;
    l.t = CREDIT.again;
    persist();
    if (l.miss === 1) { void this.m.say('ns.1').catch(() => undefined); return; }
    // not in the middle of something
    if (!this.m.idle()) { l.t = 12; l.miss = 1; return; }
    this.busy = true;
    void this.hunt().finally(() => { this.busy = false; });
  }

  private async hunt(): Promise<void> {
    const g = this.g, l = this.ms.loan!, name = carById(l.id).name;
    let caught = false;
    const done = await this.m.play({ key: 'ns', who: 'nosir', title: [t('cr.title'), t('cr.title'), t('cr.title')], pay: 0, run: async (m) => {
      m.say('ns.2').catch(() => undefined);
      caught = !!(await m.lose(2, 60, [t('cr.run'), t('cr.run'), t('cr.run')], { model: 'g63', color: 0x6a2f7a, top: 23 }, true));
      if (caught) await m.meet(['prof', 'paxta'], 'ns.3', 'ns.4');
    } }, -1);
    if (!done && !caught) { l.t = CREDIT.again; return; }
    if (!caught) { l.t = CREDIT.again; sfx.ok(); toast(t('cr.away'), 'good', 5200); return; }
    const s = save().courier;
    s.cars = s.cars.filter((c) => c !== l.id);
    if (!s.cars.some((c) => c !== 'tank')) s.cars = [...s.cars, 'spark'];
    if (s.car === l.id) s.car = [...s.cars].filter((c) => c !== 'tank').sort((a, b) => carRank(b) - carRank(a))[0];
    this.ms.lost = { id: l.id, left: l.left, part: l.part };
    this.ms.loan = null;
    persist();
    if (g.mode === 'menu') return;
    g.curtain(1); g.setCar(s.car); g.refreshCar();
    sfx.lost();
    void this.m.say('ns.5').catch(() => undefined);
    await g.choose(t('cr.taken', name), t('cr.taken.text'), [{ label: t('ui.ok'), cls: 'btn btn-primary btn-lg' }]);
  }

  /** Nosir's own errand. */
  private back(): void {
    const l = this.ms.lost;
    if (!l) return;
    void this.m.start({ key: 'ns', who: 'nosir', title: [t('cr.title'), t('cr.title'), t('cr.title')], pay: 0, run: async (m) => {
      m.say('ns.6').catch(() => undefined);
      await m.ram({ model: 'cobalt', color: 0xb9bec4, top: 20, near: 55, look: 'ogri' }, [t('cr.goal'), t('cr.goal'), t('cr.goal')]);
      await m.meet('nosir', 'ns.7');
      const s = save().courier;
      if (!s.cars.includes(l.id)) s.cars = [...s.cars, l.id];
      s.car = l.id;
      const left = Math.round(l.left / 2);
      s.ms.lost = null;
      s.ms.loan = left > 0 ? { id: l.id, left, part: Math.min(l.part, left), t: CREDIT.every, miss: 0 } : null;
      persist();
      sfx.fanfare();
      toast(t('cr.mine'), 'good', 4200);
      this.g.setCar(l.id); this.g.refreshCar();
    } });
  }

  tab(body: HTMLElement, close: () => void): void {
    const { loan: l, lost: x } = this.ms;
    if (l) body.append(h('div', { class: 'ms-loan' }, h('b', null, carById(l.id).name), h('small', null, t('cr.soon', som(dueOf(l)), mins(l.t))), h('small', null, t('cr.left', som(l.left)))));
    if (x) body.append(btn(t('cr.back', carById(x.id).name), () => { close(); this.back(); }, 'btn btn-primary btn-block'));
  }
}
