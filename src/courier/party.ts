// The courier sings, dances and greets.
import type { Game } from './game';
import type { Action } from './hud';

export class Party {
  on = false;
  private left = 0;
  private done: (() => void) | null = null;

  constructor(private g: Game) {}

  /** Dances for so many seconds. */
  show(id: string, sec: number): Promise<void> {
    const p = this.g.foot.person;
    if (!p) return Promise.resolve();
    p.move = id; p.beat = 0; p.bpm = 104;
    this.g.foot.pose('dance');
    this.on = true;
    this.left = sec;
    return new Promise((r) => { this.done = r; });
  }

  actions(_: Action[]): void { /* nothing yet */ }

  update(dt: number): void {
    if (!this.on) return;
    this.left -= dt;
    if (this.left <= 0) this.stop();
  }
  private stop(): void {
    this.on = false;
    this.g.foot.pose('idle');
    const f = this.done; this.done = null; f?.();
  }
  clear(): void { if (this.on) this.stop(); }
  dispose(): void { this.clear(); }
}
