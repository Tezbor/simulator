// The driver's mouth behind the wheel. After a knock, a near miss, a horn in the neck or somebody turning across his
// bows he may give the other one a piece of his mind: the key Q or a button that stays for a few seconds. Now and then
// it slips out by itself. And they do not take it lying down.
import { t } from '../shared/i18n';
import type { Game } from './game';
import type { Action } from './hud';
import type { AiCar } from './traffic';

type Why = 'honk' | 'cut' | 'near' | 'hit';
/** what suits the occasion, and how often it comes out without being asked */
const WORDS: Record<Why, { say: string[]; slip: number }> = {
  hit: { say: ['x.d1', 'x.d2', 'x.d5', 'x.d6'], slip: 0.4 },
  near: { say: ['x.d9', 'x.d1', 'x.d6'], slip: 0.45 },
  honk: { say: ['x.d4'], slip: 0.5 },
  cut: { say: ['x.d3', 'x.d2', 'x.d1'], slip: 0.45 },
};
const RANK: Why[] = ['honk', 'cut', 'near', 'hit'];
/** seconds: how long the chance lasts, between two slips of the tongue, and between two looks at the traffic */
const CHANCE = 5.5, QUIET = 26, LOOK = 0.1;

export class Temper {
  private who: AiCar | null = null;
  private why: Why = 'honk';
  private left = 0;
  private calm = 0;
  private look = 0;
  private seen = new Map<Why, number>();
  private wept = false;
  private tally = 0;
  private queue: { t: number; f: () => void }[] = [];

  constructor(private g: Game) {}

  clear(): void { this.left = this.calm = this.tally = 0; this.wept = false; this.who = null; this.queue.length = 0; this.seen.clear(); }

  /** Somebody has given him a reason. */
  private reason(why: Why, who: AiCar | null, every: number): void {
    const g = this.g, last = this.seen.get(why) ?? -99;
    if (g.mode !== 'drive' || g.time - last < every || (this.left > 0 && RANK.indexOf(why) < RANK.indexOf(this.why))) return;
    this.seen.set(why, g.time);
    this.who = who; this.why = why; this.left = CHANCE;
    this.tally++;
    if (this.calm <= 0 && Math.random() < WORDS[why].slip) this.later(why === 'hit' ? 1.6 : 0.25, () => this.shout());
  }
  private later(t: number, f: () => void): void { this.queue.push({ t, f }); }

  /** A knock, from Game.crash. */
  hit(other: AiCar | null, impact: number): void {
    const g = this.g;
    if (!this.wept && impact > 7 && !g.wreck.dead) { this.wept = true; this.calm = QUIET; this.later(1.3, () => g.mouth.say('x.d8', this.me, 'b-me')); return; }
    if (other) this.reason('hit', other, 6);
  }
  /** A horn sounded at (x, z); `mine`: he had hooted himself just before. */
  hooted(x: number, z: number, mine: boolean): void {
    const c = this.g.car, dx = x - c.x, dz = z - c.z;
    if (mine || Math.hypot(dx, dz) > 26 || dx * c.fx + dz * c.fz > 3) return;
    this.reason('honk', this.nearest(x, z), 50);
  }
  private get me(): { x: number; z: number } { return this.g.car; }
  private nearest(x: number, z: number): AiCar | null {
    let best: AiCar | null = null, d = 5;
    for (const o of this.g.traffic.cars) { const e = Math.hypot(o.x - x, o.z - z); if (e < d) { d = e; best = o; } }
    return best;
  }

  /** Q, or the button. */
  shout(): boolean {
    const g = this.g, who = this.who;
    if (this.left <= 0 || g.mode !== 'drive' || g.mouth.busy) return false;
    if (!g.mouth.say(g.mouth.next(...WORDS[this.why].say), this.me, 'b-me')) return false;
    this.left = 0;
    this.calm = QUIET;
    const hit = this.why === 'hit';
    if (who) this.later(2.1 + Math.random() * 0.5, () => {
      if (Math.hypot(who.x - g.car.x, who.z - g.car.z) > 38 || !g.traffic.cars.includes(who)) return;
      const r = Math.random();
      if (r < 0.4) { g.traffic.answer(who); return; }
      if (r < 0.52) { g.mouth.text('c.hit.8', who); return; }
      g.mouth.say(g.mouth.next(...(hit ? ['x.v5', 'jr.pm2.2'] : ['jr.pm1.1', 'jr.pm2.2'])), who, 'b-angry');
    });
    // three reasons in a row, and the whole city is to blame
    if (this.tally >= 4) { this.tally = 0; this.later(9, () => { if (g.mode === 'drive' && !g.mouth.busy) g.mouth.say('x.d7', this.me, 'b-me'); }); }
    return true;
  }

  actions(a: Action[]): void {
    if (this.left > 0 && !this.g.mouth.busy && this.g.mode === 'drive') a.push({ id: 'scold', label: t('c.tm.btn'), run: () => { this.shout(); } });
  }

  update(dt: number): void {
    const g = this.g;
    this.left = Math.max(0, this.left - dt);
    this.calm = Math.max(0, this.calm - dt);
    this.tally = Math.max(0, this.tally - dt / 45);
    for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; if ((q.t -= dt) <= 0) { this.queue.splice(i, 1); q.f(); } }
    this.look -= dt;
    if (this.look > 0 || g.mode !== 'drive') return;
    this.look = LOOK;
    const c = g.car, sp = Math.hypot(c.wx, c.wz);
    for (const o of g.traffic.cars) {
      const dx = o.x - c.x, dz = o.z - c.z;
      if (dx * dx + dz * dz > 150 || o.loose) continue;
      const lz = dx * c.fx + dz * c.fz, lx = dx * c.fz - dz * c.fx, turn = o.heading - c.heading, co = Math.abs(Math.cos(turn)), si = Math.abs(Math.sin(turn));
      const gap = Math.max(Math.abs(lx) - (g.spec.wid + o.wid * co + o.len * si) / 2, Math.abs(lz) - (g.spec.len + o.len * co + o.wid * si) / 2);
      const rel = Math.hypot(c.wx - Math.sin(o.heading) * o.v, c.wz - Math.cos(o.heading) * o.v);
      if (gap > 0 && gap < 0.45 && rel > 9 && sp > 5) this.reason('near', o, 34);
      // it turns across in front of him and he has to stand on the brake
      else if (o.turn && si > 0.35 && lz > 2 && lz < 12 && Math.abs(lx) < 3.2 && sp > 5 && c.braking && o.v > 1) this.reason('cut', o, 40);
    }
  }
}
