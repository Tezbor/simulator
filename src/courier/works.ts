// The door to the missions (missions.ts): this small part is always there, the rest is fetched when a shift begins. Without
// it, or before it has arrived, the game is the one it always was.
import { save } from '../shared/store';
import type { AiCar, Obstacle } from './traffic';
import type { Bang, Car } from '../engine/dynamics';
import type { Action } from './hud';
import type { Game } from './game';
import type { Missions } from './missions';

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
  private gone = false;

  constructor(private g: Game) {}

  /** No orders, no calls and nobody at the roadside just now. */
  get hold(): boolean { return this.on || this.ringing; }

  begin(): void {
    this.gone = false;
    const c = save().courier;
    this.ringing = !this.g.lead && !c.ms.n && !c.ms.met;
    if (this.m) { this.m.begin(); return; }
    void import('./missions').then((x) => {
      if (this.gone) return;
      this.m ??= new x.Missions(this.g, this);
      if (this.g.mode !== 'menu') this.m.begin();
    }).catch(() => { this.ringing = false; });
  }
  end(): void { this.m?.end(); this.on = this.ringing = false; this.hour = null; this.timer = ''; }
  dispose(): void { this.gone = true; this.end(); }

  update(dt: number): void { this.m?.update(dt); }
  actions(out: Action[]): void { this.m?.actions(out); }
  blips(out: { x: number; z: number; col: string }[]): void { this.m?.blips(out); }
  obstacles(out: Obstacle[]): void { this.m?.gang.obstacles(out); }
  meet(c: Car): Bang | null { return this.m?.gang.units.length ? this.m.gang.meet(c) : null; }
  /** He has run into something. */
  hit(impact: number): void { this.m?.hit(impact); }
  /** A parcel has been handed over. */
  delivered(): void { this.m?.delivered(); }
  /** The page in the phone. */
  tab(body: HTMLElement, close: () => void): void { this.m?.tab(body, close); }
  /** Under the tracks of the tank. */
  flat(c: AiCar): void { this.m?.cannon.crush(c); }
}
