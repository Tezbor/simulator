// The horn, and what people on foot think of it. Whoever runs across anywhere hurries up; whoever is on the zebra is
// in the right and says so, and the second time he takes all the time in the world.
import { hornSound } from '../shared/carsound';
import { t } from '../shared/i18n';
import { toast } from '../shared/ui';
import { streetVoice } from '../talk/who';
import { RELIABILITY } from './config';
import type { Game } from './game';
import { tune } from './gather';
import type { Action } from './hud';
import type { Ped } from './peds';

/** metres: how far ahead and how far aside somebody still feels meant; seconds the chance for a kind word lasts */
const AHEAD = 27, ASIDE = 9, SORRY = 5;

export class Horn {
  private last = -9;
  private sang = -9;
  private told = new Map<Ped, { n: number; at: number }>();
  /** on the zebra and hooted at: a word would make it good */
  private hurt: Ped | null = null;
  private left = 0;

  constructor(private g: Game) {}

  /** when he hooted last, on the game's clock */
  get at(): number { return this.last; }
  clear(): void { this.last = this.sang = -9; this.told.clear(); this.hurt = null; this.left = 0; }

  toot(): void {
    const g = this.g, c = g.car;
    if (g.mode !== 'drive' || g.blocking || g.time - this.last < 0.32) return;
    this.last = g.time;
    const song = !!g.online?.gather.musical;
    if (song) { if (g.time - this.sang < 1.6) return; this.sang = g.time; tune(0.27); } else hornSound(1, 0.34, 0.27);
    g.online?.did(song ? 'hornm' : 'horn');
    g.traffic.hoot(c.x, c.z, c.heading);
    const p = this.meant();
    if (p) this.heard(p);
  }

  /** The one he means: first of all somebody on the road. */
  private meant(): Ped | null {
    const c = this.g.car;
    let best: Ped | null = null, low = 1e9;
    for (const p of this.g.peds.list) {
      if (p.state === 'down' || p.state === 'busy' || p.state === 'chase' || p.state === 'flee') continue;
      const dx = p.x - c.x, dz = p.z - c.z, ahead = dx * c.fx + dz * c.fz, aside = Math.abs(-dx * c.fz + dz * c.fx);
      if (ahead < -3 || ahead > AHEAD || aside > ASIDE + (p.state === 'cross' ? 4 : 0)) continue;
      const n = ahead + aside * 1.4 + (p.state === 'cross' || p.state === 'dart' ? 0 : 30);
      if (n < low) { low = n; best = p; }
    }
    return best;
  }

  private heard(p: Ped): void {
    const g = this.g, was = this.told.get(p), n = was && g.time - was.at < 40 ? was.n + 1 : 1;
    if (was && g.time - was.at < 1.6) return;
    this.told.set(p, { n, at: g.time });
    const v = streetVoice(p.p.look), say = (what: string, cls: string): void => { if (v) g.mouth.say(`hn.${what}.${v}`, p, cls); };
    if (p.state === 'dart') {
      p.dash = Math.max(p.dash, 3.7);
      say('d', '');
    } else if (p.state === 'cross') {
      if (n > 1) {
        // now he does it on purpose
        p.halt = 2.8;
        g.reliability(RELIABILITY.kind * -0.5);
        if (v) g.mouth.say('hn.s.' + v, p, 'b-angry');
      } else { p.halt = 1.1; say('z', 'b-angry'); this.hurt = p; this.left = SORRY; }
    } else if (p.state === 'walk' && p.role === 'none' && !p.link) {
      // on the pavement: a start, a look, a word
      g.peds.watch(p, v === 'pm2' ? 'wave' : v === 'pf3' || v === 'pm3' ? 'hips' : 'ask', 1.8);
      p.heading = Math.atan2(g.car.x - p.x, g.car.z - p.z);
      say('w', '');
    }
  }

  /** The window goes down, for once with something nice. */
  private sorry(): void {
    const g = this.g, p = this.hurt;
    if (!p || !g.mouth.say('hn.me', g.car, 'b-me', true)) return;
    this.hurt = null; this.left = 0;
    g.kind();
    void g.wait(2.1).then(() => { const v = streetVoice(p.p.look); if (v && g.peds.list.includes(p)) g.mouth.say('hn.ok.' + v, p); });
    toast(t('c.horn.kind'), 'good', 2600);
  }

  update(dt: number): void {
    if (this.left > 0) { this.left -= dt; if (this.left <= 0) this.hurt = null; }
  }
  actions(a: Action[]): void {
    if (this.hurt && this.g.mode === 'drive') a.push({ id: 'sorry', label: t('c.horn.sorry'), run: () => this.sorry() });
  }
}
