// Two players on foot who hit each other. Whoever is hit decides on his own phone what it does to him: every blow costs a
// little health, at the end of it he lies down for a moment, gets up again by himself, and nobody can touch him at first.
import { sfx } from '../shared/audio';
import { vibrate } from '../shared/dom';
import { t } from '../shared/i18n';
import { save } from '../shared/store';
import { toast } from '../shared/ui';
import { FOOT } from '../../server/src/wire';
import type { Up } from '../../server/src/wire';
import type { Fighter } from './together';
import type { Game } from './game';
import type { Mate } from './mates';

/** What a blow costs, how long he lies there, what he gets up with, and how long he is left alone after that. */
const BLOW = 15, LIES = 3.6, AGAIN = 50, SAFE = 6;
/** a blow costs breath, and it comes back */
const PUFF = 15, BREATH = 13;

export class Duel {
  /** 0–100: out of breath he hits slowly and weakly */
  wind = 100;
  /** seconds he is still left alone */
  safe = 0;
  /** seconds since the last blow he took */
  private since = 1e3;
  private told = 100;
  private lying = false;
  private n = 0;
  private puffT = 0;
  /** whom he has hit last, and when */
  private rival: { id: number; at: number } | null = null;

  constructor(private g: Game, private send: (m: Up) => void, private mates: () => Mate[]) {}

  /** himself: in the street, or in the wedding hall */
  private get f(): Fighter { return this.g.hall ?? this.g.foot; }

  /** The player he means: in front of him, near, and on his feet. */
  mark(reach: number, half: number): Mate | null {
    const f = this.f, fx = Math.sin(f.heading), fz = Math.cos(f.heading);
    let best: Mate | null = null, bd = Infinity;
    for (const m of this.mates()) {
      if (m.far > reach + 1) break;
      if (m.where !== FOOT || !m.person || m.hp <= 0) continue;
      const dx = m.x - f.x, dz = m.z - f.z, d = Math.hypot(dx, dz);
      if (d > reach || Math.abs(f.y - m.y) > 1.2) continue;
      const a = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / (d || 1))));
      if ((a < half || d < 0.8) && d < bd) { bd = d; best = m; }
    }
    return best;
  }

  /** His own blow lands. */
  blow(m: Mate, hard: number): void {
    const g = this.g, f = this.f;
    f.turnTo(m.x, m.z);
    // whoever has just got up, or carries a parcel, is left in peace
    if (m.safe > performance.now() || m.last?.full) { sfx.swing(); if (g.cool('peace', 5)) toast(t(m.last?.full ? 'c.du.parcel' : 'c.du.safe', m.name), 'info', 2600); return; }
    const k = hard * (this.wind < 25 ? 0.4 : 1), d = Math.hypot(m.x - f.x, m.z - f.z) || 1;
    sfx.punch();
    g.jar(0.4);
    g.brawl.smack(m.x, m.y + 1.5, m.z, 0.5);
    g.fume.dust(m.x, m.y + 0.5, m.z, ((m.x - f.x) / d) * 2, ((m.z - f.z) / d) * 2, 0.25);
    this.rival = { id: m.id, at: performance.now() };
    this.send({ t: 'hit', id: m.id, k: Math.round(k * 100) / 100 });
  }
  /** He has struck at somebody: seconds until he can do it again. */
  puff(): number {
    this.wind = Math.max(0, this.wind - PUFF);
    if (this.wind >= 25) return 0;
    if (this.puffT <= 0) { this.puffT = 12; toast(t('c.du.puff'), 'info', 2600); }
    return 0.65;
  }

  /** Somebody else's blow lands on him. */
  taken(m: Mate, k: number): void {
    const g = this.g, f = this.f;
    if (!f.active || (g.mode !== 'foot' && !g.hall) || this.safe > 0 || this.lying || f.down > 0 || f.held || f.loaded || g.blocking || g.lucky.lion) return;
    const d = Math.hypot(f.x - m.x, f.z - m.z) || 1, nx = (f.x - m.x) / d, nz = (f.z - m.z) / d;
    sfx.punch();
    g.jar(0.6);
    g.flash('hit');
    if (save().settings.vibrate) vibrate(60);
    this.since = 0;
    g.health = Math.max(0, g.health - BLOW * k);
    if (g.health <= 0) {
      this.lying = true;
      sfx.faint();
      f.fall(LIES, nx * 4, nz * 4, 1.8);
      toast(t('c.du.down', m.name), 'bad', 3800);
    } else if (++this.n % 4 === 0) f.fall(0.9, nx * 4, nz * 4, 1.3);
    else { f.reel = 0.4; f.vx += nx * 3.4; f.vz += nz * 3.4; }
    g.brawl.smack(f.x, f.y + 1.5, f.z, 0.5);
    this.tell();
  }
  private tell(): void { this.told = Math.round(this.g.health); this.send({ t: 'hp', hp: this.told, safe: this.safe > 0 }); }

  /** What the others see of somebody's health. */
  news(m: Mate, hp: number, safe: boolean): void {
    const now = performance.now(), was = m.hp;
    m.hp = hp; m.hurtT = now + 7000;
    if (safe) m.safe = now + SAFE * 1000;
    if (hp <= 0 && was > 0 && this.rival?.id === m.id && now - this.rival.at < 2500) { sfx.coin(); toast(t('c.du.won', m.name), 'good', 3400); }
  }

  update(dt: number): void {
    const g = this.g, f = this.f;
    this.since += dt;
    this.puffT -= dt;
    this.wind = Math.min(100, this.wind + BREATH * dt);
    if (this.safe > 0) { this.safe -= dt; if (f.person) f.person.group.visible = this.safe <= 0 || !f.active || Math.floor(this.safe * 7) % 2 === 0; }
    if (this.lying && f.down <= 0) { this.lying = false; g.health = Math.max(g.health, AGAIN); this.safe = SAFE; this.n = 0; this.tell(); }
    // his breath and his health come back when nobody has hit him for a while
    if (!this.lying && this.since > 4 && this.since < 90 && g.health < 100) g.health = Math.min(100, g.health + dt * 5);
    if (this.since < 95 && !this.lying && (Math.abs(g.health - this.told) >= 12 || (g.health >= 100 && this.told < 100))) this.tell();
  }
  /** A new shift, or he is alone again. */
  clear(): void { this.wind = 100; this.safe = 0; this.since = 1e3; this.told = 100; this.lying = false; this.rival = null; if (this.g.foot.person) this.g.foot.person.group.visible = true; }
}
