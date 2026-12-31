// The door to the missions (missions.ts): this small part is always there, the rest is fetched when a shift begins. Without
// it, or before it has arrived, the game is the one it always was.
import { reached } from '../shared/count';
import { persist, save } from '../shared/store';
import { LADDER_AT, workRow } from './work';
import type { AiCar, Obstacle } from './traffic';
import type { Bang, Car } from '../engine/dynamics';
import type { Action } from './hud';
import type { Game } from './game';
import type { Missions } from './missions';
import type { Trades } from './trades';

export class Works {
  /** a mission is on: the working day waits, and nobody writes a fine */
  on = false;
  /** the hour it is played at, minutes of the day */
  hour: number | null = null;
  /** what the clock in the navigation shows */
  timer = '';
  /** one is ringing, or a newcomer waits for his first */
  ringing = false;
  m: Missions | null = null;
  t: Trades | null = null;
  private gone = false;

  constructor(private g: Game) {}

  /** his main job, if it is not Fargo */
  get side(): 'taxi' | 'tow' | null { const w = save().courier.work; return w === 'fargo' ? null : w; }
  /** what he drives at work */
  get rig(): string { return this.side === 'tow' ? 'evak' : save().courier.car; }
  /** a passenger is on the phone */
  get asking(): boolean { return !!this.t?.card; }

  /** No orders, no calls and nobody at the roadside just now. */
  get hold(): boolean { return this.on || this.ringing; }

  begin(): void {
    this.gone = false;
    const c = save().courier;
    this.ringing = !this.g.lead && !c.ms.n && !c.ms.met;
    if (this.side && !this.ringing) this.other();
    if (this.m) { this.m.begin(); return; }
    void import('./missions').then((x) => {
      if (this.gone) return;
      this.m ??= new x.Missions(this.g, this);
      if (this.g.mode !== 'menu') this.m.begin();
    }).catch(() => { this.ringing = false; });
  }
  /** The taxi or the tow truck, from now on. */
  other(): void {
    if (this.t) { this.t.begin(); return; }
    void import('./trades').then((x) => {
      if (this.gone || this.t) return;
      this.t = new x.Trades(this.g, this);
      if (this.g.mode !== 'menu' && this.side) this.t.begin();
    }).catch(() => undefined);
  }
  /** One trip with the long lorry: his main job stays what it is. */
  truck(): void { const g = this.g; if (!g.freight) location.hash = '#/fura'; else if (g.mode === 'menu') g.garage.away(); else void g.freight.call(); }
  /** Another main job, in the middle of the day or before it. */
  choose(w: 'fargo' | 'taxi' | 'tow'): void {
    const g = this.g, c = save().courier;
    if (c.work === w) return;
    c.work = w;
    persist();
    if (w !== 'fargo') reached('work', LADDER_AT(c.jobs));
    if (g.mode === 'menu') { g.showCar(c.car); return; }
    this.t?.end();
    g.taken.giveUp();
    g.curtain(0.9); g.setCar(this.rig); g.refreshCar();
    if (this.side) this.other(); else g.jobs.wake(5);
  }
  end(): void { this.t?.end(); this.m?.end(); this.on = this.ringing = false; this.hour = null; this.timer = ''; }
  dispose(): void { this.gone = true; this.end(); }

  update(dt: number): void { this.m?.update(dt); if (this.side) this.t?.update(dt); }
  actions(out: Action[]): void { this.m?.actions(out); }
  blips(out: { x: number; z: number; col: string }[]): void { this.m?.blips(out); }
  obstacles(out: Obstacle[]): void { this.m?.gang.obstacles(out); }
  meet(c: Car): Bang | null { return this.m?.gang.units.length ? this.m.gang.meet(c) : null; }
  /** He has run into something. */
  hit(impact: number): void { this.m?.hit(impact); }
  /** A parcel has been handed over. */
  delivered(): void { this.m?.delivered(); }
  /** The page in the phone. */
  tab(body: HTMLElement, close: () => void): void {
    const g = this.g;
    if (!this.on && !g.derby) body.append(workRow(this, () => (g.jobs.inHand() || g.jobs.busy() || g.mode !== 'drive' ? 'wk.busy' : ''), close));
    this.m?.tab(body, close);
  }
  /** Under the tracks of the tank. */
  flat(c: AiCar): void { this.m?.cannon.crush(c); }
}
