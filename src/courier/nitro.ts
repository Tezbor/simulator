// Nitro: a bottle from the shop (parts.ts). While the button is held the car pulls much harder; then the bottle fills again
// by itself, and three times as fast while the car slides.
import { h } from '../shared/dom';
import { addTable, t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { save } from '../shared/store';
import { nitroOf } from './parts';
import type { Game } from './game';

addTable({ 'nt.full': ['Nitro tayyor!', 'Нитро готово!', 'Nitro is ready!'], 'nt.b': ['NITRO', 'НИТРО', 'NITRO'] });
const PULL = 1.95, FILL = 15;

export class Nitro {
  /** seconds left in the bottle */
  private left = 0;
  private held = false;
  private on = false;
  private dry = false;
  private flameT = 0;
  private shown = '';
  private bar = h('i');
  private el: HTMLElement;
  private off: () => void;
  constructor(private g: Game) {
    this.el = h('button', { type: 'button', class: 'hud-nitro hidden', 'aria-label': t('nt.b') }, this.bar, h('b', null, t('nt.b')));
    const down = (e: PointerEvent): void => { e.preventDefault(); this.held = true; this.el.setPointerCapture(e.pointerId); }, up = (): void => { this.held = false; };
    this.el.addEventListener('pointerdown', down);
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) this.el.addEventListener(n, up);
    const key = (e: KeyboardEvent): void => { if (e.key === 'Shift') this.held = e.type === 'keydown' && g.mode === 'drive'; };
    window.addEventListener('keydown', key); window.addEventListener('keyup', key); window.addEventListener('blur', up);
    this.off = () => { window.removeEventListener('keydown', key); window.removeEventListener('keyup', key); window.removeEventListener('blur', up); };
    g.hud.el.append(this.el);
  }
  get active(): boolean { return this.on; }
  fill(): void { this.left = nitroOf(save().courier.on); this.dry = false; }

  /** How much harder the engine pulls in this picture. */
  update(dt: number): number {
    const g = this.g, c = g.car, full = nitroOf(save().courier.on), drive = g.mode === 'drive' && !g.derby;
    this.el.classList.toggle('hidden', !full || !drive);
    if (!full) { this.on = false; return 1; }
    const was = this.on;
    this.on = this.held && drive && !g.blocking && !this.dry && this.left > 0 && !c.flat;
    if (this.on) {
      this.left -= dt;
      if (this.left <= 0) { this.left = 0; this.dry = true; }
      if (!was) { sfx.nitro(); g.online?.did('nitro'); }
      this.flameT -= dt;
      if (this.flameT <= 0) { this.flameT = 0.035; flames(g, c.x, c.z, c.heading, c.y, g.spec.len, g.spec.wid); }
    } else {
      const slide = Math.hypot(c.wx, c.wz) > 6 && Math.abs(-c.wx * c.fz + c.wz * c.fx) / Math.hypot(c.wx, c.wz) > 0.2;
      const old = this.left;
      this.left = Math.min(full, this.left + (dt * full * (slide ? 3 : 1)) / FILL);
      if (this.dry && this.left > full * 0.3) this.dry = false;
      if (old < full && this.left === full) sfx.ok();
    }
    const s = Math.round((this.left / full) * 50) + (this.on ? ' on' : '') + (this.dry ? ' dry' : '');
    if (s !== this.shown) { this.shown = s; this.bar.style.height = (this.left / full) * 100 + '%'; this.el.classList.toggle('on', this.on); this.el.classList.toggle('dry', this.dry); }
    return this.on ? PULL : 1;
  }
  dispose(): void { this.off(); this.el.remove(); }
}
/** Two flames out of the back of a car. */
export function flames(g: Game, x: number, z: number, heading: number, y: number, len: number, wid: number): void {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const b = len / 2 + 0.1 + i * 0.27; g.fume.flash(x - fx * b + fz * s * wid * 0.28, y + 0.32, z - fz * b - fx * s * wid * 0.28, 0.34 - i * 0.08); }
}
