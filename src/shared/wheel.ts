// The wheel of moves, eight at a time round a circle, as everybody knows it from the big games. A tap does it. What is
// still shut says how to get it.
import '../styles/wheel.css';
import { h } from './dom';
import { sfx } from './audio';
import { addTable, t, tr } from './i18n';
import { needText, open, type Emote } from './emotes';

addTable({
  'whl.title': ['Raqs va imo-ishoralar', 'Танцы и жесты', 'Dances and gestures'],
  'whl.page': ['Yana', 'Ещё', 'More'],
  'whl.shut': ['Yopish', 'Закрыть', 'Close'],
});

const R0 = 58, R1 = 154, PI = Math.PI, N = 8;
const at = (r: number, a: number): string => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
/** One of the eight pieces, a little apart from its neighbours. */
function piece(i: number): string {
  const mid = (i / N) * PI * 2, half = PI / N, g0 = 3 / R0, g1 = 3 / R1;
  return `M${at(R0, mid - half + g0)}A${R0} ${R0} 0 0 1 ${at(R0, mid + half - g0)}L${at(R1, mid + half - g1)}A${R1} ${R1} 0 0 0 ${at(R1, mid - half + g1)}Z`;
}
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export class Wheel {
  private el: HTMLElement;
  private svg: HTMLElement;
  private note: HTMLElement;
  private page = 0;
  private shut = false;

  constructor(host: HTMLElement, private list: readonly Emote[], private pick: (e: Emote) => void, private gone: () => void = () => undefined) {
    this.svg = h('div', { class: 'whl-ring', onclick: (e: Event) => this.tap(e) });
    this.note = h('p', { class: 'whl-note', 'aria-live': 'polite' }, t('whl.title'));
    this.el = h('div', { class: 'whl', role: 'dialog', 'aria-label': t('whl.title'), onclick: (e: Event) => { if (e.target === this.el) this.close(); } },
      this.note, this.svg, h('button', { type: 'button', class: 'whl-x', onclick: () => this.close() }, t('whl.shut')));
    // a finger that chooses here does not turn the wheel of the car
    for (const n of ['pointerdown', 'touchstart']) this.el.addEventListener(n, (e) => e.stopPropagation());
    this.svg.addEventListener('pointerover', (e) => { const q = this.of(e); if (q) this.say(q); });
    this.draw();
    host.appendChild(this.el);
    sfx.tap();
  }

  private get pages(): number { return Math.ceil(this.list.length / N); }
  private draw(): void {
    const on = this.list.slice(this.page * N, this.page * N + N);
    this.svg.innerHTML = `<svg viewBox="-160 -160 320 320">${on.map((e, i) => {
      const a = (i / N) * PI * 2, r = 107, x = Math.sin(a) * r, y = -Math.cos(a) * r, ok = open(e), w = tr(e.name).split(' '), two = w.length > 1 && tr(e.name).length > 9, lines = two ? [w.slice(0, Math.ceil(w.length / 2)).join(' '), w.slice(Math.ceil(w.length / 2)).join(' ')] : [tr(e.name)];
      return `<g class="whl-p ${e.kind}${ok ? '' : ' shut'}" data-i="${i}" role="button" tabindex="0" aria-label="${esc(tr(e.name))}"><path d="${piece(i)}"/><text class="s" x="${x.toFixed(1)}" y="${(y - (two ? 9 : 4)).toFixed(1)}">${ok ? e.sign : '🔒'}</text>${lines.map((s, j) => `<text class="n" x="${x.toFixed(1)}" y="${(y + (two ? 13 : 19) + j * 13).toFixed(1)}">${esc(s)}</text>`).join('')}</g>`;
    }).join('')}${this.pages > 1 ? `<g class="whl-c" data-i="-1" role="button" tabindex="0" aria-label="${esc(t('whl.page'))}"><circle r="50"/><text class="m" y="-2">${esc(t('whl.page'))}</text><text class="d" y="19">${Array.from({ length: this.pages }, (_, i) => (i === this.page ? '●' : '○')).join(' ')}</text></g>` : ''}</svg>`;
  }
  private of(e: Event): Emote | null { const q = (e.target as Element).closest<SVGElement>('[data-i]'), i = q ? Number(q.dataset.i) : -1; return i >= 0 ? this.list[this.page * N + i] ?? null : null; }
  private say(e: Emote): void { this.note.textContent = open(e) ? tr(e.name) : needText(e); this.note.classList.toggle('shut', !open(e)); }
  private tap(ev: Event): void {
    const q = (ev.target as Element).closest('[data-i]');
    if (!q) return;
    const e = this.of(ev);
    if (!e) { this.turn(); return; }
    this.take(e);
  }
  private take(e: Emote): void {
    this.say(e);
    if (!open(e)) { sfx.bad(); return; }
    this.close();
    this.pick(e);
  }
  turn(): void { sfx.tap(); this.page = (this.page + 1) % this.pages; this.note.textContent = t('whl.title'); this.note.classList.remove('shut'); this.draw(); }
  /** A key while the wheel is open: 1–8 choose, the same key again turns the page. True when it was for the wheel. */
  key(k: string): boolean {
    if (this.shut) return false;
    if (k === 'escape') { this.close(); return true; }
    if (k === 'b') { if (this.pages > 1 && this.page < this.pages - 1) this.turn(); else this.close(); return true; }
    const e = /^[1-8]$/.test(k) ? this.list[this.page * N + Number(k) - 1] : undefined;
    if (e) this.take(e);
    return !!e;
  }
  close(): void { if (this.shut) return; this.shut = true; this.el.remove(); this.gone(); }
}
