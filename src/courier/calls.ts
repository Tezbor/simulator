// The people at Fargo who phone the courier in the middle of the work: the coordinator, customer care,
// and the developer, whom the courier phones when the app hangs.
import { animatePerson } from '../engine/people';
import { sfx } from '../shared/audio';
import { h, vibrate } from '../shared/dom';
import { addTable, som, t } from '../shared/i18n';
import { save } from '../shared/store';
import { toast } from '../shared/ui';
import { CALLS, Line, type Near } from '../talk/call';
import { lineOf, voice, whoOf } from '../talk/talk';
import type { Game } from './game';
import type { Action } from './hud';
import { draw } from './skits';
import { MORE_CALLS } from '../talk/lines.scenes';
import { DRIVE_CALLS } from '../talk/lines.tales';

addTable({
  'c.call.frozen': ['Ilova qotib qoldi! Shukurilloga telefon qiling', 'Приложение зависло! Позвоните Шукурилло', 'The app is frozen! Phone Shukurillo'],
  'c.call.shu': ['Shukurilloga qo‘ng‘iroq', 'Позвонить Шукурилло', 'Phone Shukurillo'],
  'c.call.fixed': ['Ilova yana ishlayapti', 'Приложение снова работает', 'The app works again'],
  'c.call.map': ['Siz Anhorning o‘rtasidasiz', 'Вы посреди Анхора', 'You are in the middle of the river'],
  'c.call.map2': ['Manzil: Registon', 'Адрес: Регистан', 'Address: Registan'],
  'c.call.again': ['Sodiq aka baribir yana telefon qiladi…', 'Содик ака всё равно перезвонит…', 'Sodiq will call again anyway…'],
  'c.call.late': ['Va’da berdingiz: mijoz kutyapti!', 'Вы пообещали: клиент ждёт!', 'You promised: the customer is waiting!'],
  'c.call.onWay': ['Yo‘ldaman!', 'Уже еду!', 'On my way!'],
  'c.call.star': ['Besh yulduz! +{0}', 'Пять звёзд! +{0}', 'Five stars! +{0}'],
});

/** Whoever phones today: one call a day, so that everybody gets round. */
const WAITING = ['fl.1', 'fl.2', 'fl.3', 'fl.4', 'fl.5', ...MORE_CALLS];
const DAILY = ['s1', 'r4', 'h1', 's2', 'r1', 'h2', 's4', 'r3', 's6', 'h3', 'r2', 's3'];

export class Calls {
  line: Line;
  /** what is due today: the minute of the day and the call */
  plan: { at: number; id: string }[] = [];
  /** the app hangs until the developer has been phoned */
  frozen: string | null = null;
  /** today Sodiq phones in the middle of lunch */
  table = false;
  private gap = 0;
  private missed = 0;
  /** it rang while driving or walking, not at a table */
  private roam = false;
  private back: Game['mode'] = 'drive';

  constructor(private g: Game) {
    this.line = new Line({
      renderer: g.world.renderer, few: g.quality === 'low', el: g.el,
      look: () => g.me, near: () => this.near(), wait: (s) => g.wait(s), stop: () => this.roam && this.taken(), hold: (on) => this.hold(on),
    });
  }

  get live(): boolean { return this.line.live; }
  get on(): boolean { return this.line.on; }

  /** The world waits while the two of them talk. */
  private hold(on: boolean): void {
    const g = this.g;
    if (on) { this.back = g.mode; g.setMode('call'); g.hud.show('scene'); } else { g.setMode(this.back); if (this.back !== 'stage' && this.back !== 'menu') g.hud.show('play'); }
  }

  /** On foot, and in a room, the player is filmed where he is. */
  private near(): Near | null {
    const g = this.g, room = g.stage?.me, foot = g.foot.active ? g.foot.person : null, p = room?.p ?? foot;
    if (!p) return null;
    const o = p.group.position, a = p.group.rotation.y, was = room?.pose, sx = Math.sin(a), sz = Math.cos(a);
    if (room) { room.pose = 'phone'; room.eye = null; }
    return {
      scene: g.stage?.scene ?? g.world.scene, p, sky: g.stage && !g.stage.layout.sky ? undefined : g.world.real.mesh,
      cam: [o.x + sx * 1.62 + sz * 0.42, o.y + 1.66, o.z + sz * 1.62 - sx * 0.42, o.x, o.y + 1.47, o.z],
      step: (dt) => { if (room) room.update(dt); else { p.pose = 'phone'; animatePerson(p, dt, 0); } },
      done: () => { if (room && was) { room.pose = was; room.eye = null; } else p.pose = 'idle'; },
    };
  }

  onShiftStart(): void {
    this.frozen = null; this.missed = 0; this.gap = 14;
    this.table = this.g.street.plan.some((x) => x.what === 'lunch');
    this.g.hud.freeze(null);
    this.plan = this.table ? [] : [{ at: 830, id: DAILY[save().courier.shifts % DAILY.length] }];
  }

  /** So many parcels, and so much money for them: it is his at once, and the director wants to say so himself. */
  cheer(at: number, sum: number): void {
    sfx.fanfare(); sfx.coin();
    toast(t('c.mile', at, som(sum)), 'money', 5600);
    this.plan.unshift({ at: 0, id: CALLS['b' + at] ? 'b' + at : 'b300' });
    this.gap = Math.max(this.gap, 5);
  }

  /** A scene, a door or a question came in between. */
  private taken(): boolean { const g = this.g; return !!g.stage || g.blocking > 0 || g.street.scene || !!g.jobs.flow || !!g.camScene; }

  private free(): boolean {
    const g = this.g;
    return (g.mode === 'drive' || (g.mode === 'foot' && !g.jobs.flow)) && g.blocking === 0 && !g.stage && !g.freight?.on && !g.works.hold && !this.line.on && !g.jobs.offer && !g.jobs.flow && !g.street.busy && !g.services.busy() && !g.camScene;
  }

  /** till the next customer rings, while he is on the way to one */
  private ringT = 70;
  private ring(dt: number): void {
    const g = this.g, j = g.jobs.job;
    if (!j || j.phase !== 'toDrop' || g.mode !== 'drive' || !save().courier.tutorialDone || g.jobs.calm || g.services.hunted || g.works.hold) return;
    this.ringT -= dt;
    if (this.ringT > 0 || this.gap > 0 || g.blocking > 0 || this.line.on || g.street.talks || g.street.busy) return;
    this.ringT = 150 + Math.random() * 90;
    this.gap = Math.max(this.gap, 14);
    void this.buzz(draw('fd', DRIVE_CALLS));
  }

  update(dt: number): void {
    const p = this.plan[0], g = this.g;
    this.gap -= dt;
    this.ring(dt);
    // whoever wants peace has it from the office as well; what it is about is done all the same
    if (g.jobs.calm) return;
    if (!p || this.gap > 0 || g.clock < p.at || !this.free()) return;
    this.plan.shift();
    this.gap = 45;
    if (CALLS[p.id].who === 'shukurillo' && p.id !== 'h3') this.freeze(p.id); else void this.take(p.id, true);
  }

  private freeze(id: string): void {
    this.frozen = id;
    sfx.bad();
    this.g.hud.freeze(t(id === 'h1' ? 'c.call.map' : 'c.call.map2'));
    toast(t('c.call.frozen'), 'bad', 4200);
  }

  actions(out: Action[]): void {
    if (this.frozen && !this.line.on && !this.g.street.busy) out.push({ id: 'shu', label: t('c.call.shu'), run: () => void this.help() });
  }

  private async help(): Promise<void> {
    const id = this.frozen;
    if (!id) return;
    const r = await this.line.call(id, true);
    if (!r.ok) return;
    this.frozen = null;
    this.g.hud.freeze(null);
    sfx.ok();
    toast(t('c.call.fixed'), 'good', 2600);
  }

  /** Somebody phones the courier. Whoever is not answered tries again a little later. */
  async take(id: string, roam = false): Promise<boolean> {
    this.roam = roam;
    const g = this.g, who = CALLS[id].who, r = await this.line.call(id);
    if (!r.ok && roam && this.taken()) { this.plan.unshift({ at: g.clock, id }); this.gap = 16; return false; }
    if (!r.ok) {
      toast(who === 'sodiq' ? t('c.call.again') : t('call.missed', t('who.' + who).split(' · ')[0]), 'info', 3000);
      if (this.missed++ < 2) this.plan.unshift({ at: g.clock + 25, id });
      this.gap = 20;
      return false;
    }
    if (id === 'r4') { g.pay(30_000, 'tips', true); g.reliability(2); toast(t('c.call.star', som(30_000)), 'money', 3200); } else if (id === 'r1' && r.picks[0] === 0) toast(t('c.call.late'), 'info', 3200); else g.reliability(2);
    return true;
  }

  // ---- everybody has been trying to reach him ----------------------------------------------------------

  /** Nobody rings for so many seconds. */
  quiet(sec: number): void { this.gap = Math.max(this.gap, sec); }
  private epoch = 0;
  /** he has waved the callers away */
  private enough = false;
  /** Back from the station or the hospital: first Fargo (`id`), then one customer after another. */
  async flood(id: string): Promise<void> {
    const g = this.g, mine = ++this.epoch, gone = (): boolean => mine !== this.epoch || g.mode === 'menu';
    this.gap = 60;
    await g.wait(1.4);
    for (let i = 0; i < 20 && !gone() && (g.blocking > 0 || this.line.on || (g.mode !== 'drive' && g.mode !== 'foot')); i++) await g.wait(0.5);
    if (gone() || g.jobs.calm) return;
    await this.take(id);
    this.enough = false;
    const list = [draw('fl', WAITING), draw('fl', WAITING)];
    for (const k of list) {
      await g.wait(0.5);
      for (let i = 0; i < 12 && !gone() && (this.line.on || g.street.talks || g.blocking > 0); i++) await g.wait(0.6);
      if (gone() || g.services.hunted || this.enough) return;
      await this.buzz(k);
    }
    if (!gone()) toast(t('c.st.go'), 'info', 4200);
  }

  /** A small card that rings, says one thing and is gone. A tap: I am on my way. */
  private async buzz(id: string): Promise<void> {
    const g = this.g, who = t('who.' + whoOf(id)).split(' · ')[0];
    let off = (): void => undefined;
    const tapped = new Promise<void>((r) => { off = r; });
    const card = h('button', { type: 'button', class: 'call-card buzz', onclick: () => { sfx.tap(); g.hud.bubble(g.wreck.me.x, 2.3, g.wreck.me.z, t('c.call.onWay'), 1800, 'b-me', g.wreck.me); off(); } },
      h('div', { class: 'call-face' }, h('span', null, who[0])), h('div', { class: 'call-name' }, h('b', null, who), h('small', null, lineOf(id))));
    const el = h('div', { class: 'buzz-row' }, card, h('button', { type: 'button', class: 'buzz-x', 'aria-label': t('ui.close'), onclick: () => { sfx.tap(); this.enough = true; off(); } }, '×'));
    g.el.appendChild(el);
    sfx.buzz();
    vibrate([90, 60, 90]);
    await Promise.race([g.wait(0.55), tapped]);
    g.mouth.mute(3);
    const sec = await voice(id, { phone: true, volume: 0.9 });
    await Promise.race([g.wait(Math.max(2, sec + 0.5)), tapped]);
    el.classList.add('out-now');
    window.setTimeout(() => el.remove(), 200);
  }

  clear(): void { this.epoch++; this.plan.length = 0; this.frozen = null; this.g.hud.freeze(null); this.g.el.querySelectorAll('.buzz').forEach((e) => e.remove()); }
  dispose(): void { this.line.close(); }
}
