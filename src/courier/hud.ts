// Everything drawn over the 3D view while driving or walking: money, clock, gauges, the turn
// prompt, the speedometer, the little map and the buttons for whatever can be done right here.
import * as THREE from 'three';
import { btn, clear, h, svg } from '../shared/dom';
import { clock, dist, num, t } from '../shared/i18n';
import { onTidy, tidy } from '../shared/tidy';
import { ICON } from '../shared/ui';
import { hasKeys } from '../engine/input';
import type { City } from './city';
import { CREDIT } from './city';
import type { Route, Turn } from './nav';
import { RELIABILITY, RULES } from './config';
import { short } from '../life/ui';

export interface Action {
  id: string;
  label: string;
  cls?: string;
  icon?: string;
  run: () => void;
}

const IC = {
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.3" r="3.3"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></svg>',
  car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.2 5.2L3 18l3 3 6.5-6.5a4 4 0 0 0 5.2-5.2l-2.6 2.6-2.4-.6-.6-2.4z"/></svg>',
  cup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h13v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.500 15.400 12 20 12 20z"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>',
  left: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M22 28V15a4 4 0 0 0-4-4H7M13 4l-7 7 7 7"/></svg>',
  straight: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 28V5M8 12l8-8 8 8"/></svg>',
  uturn: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M23 28V12a7 7 0 0 0-14 0v10M3 16l6 7 6-7"/></svg>',
  horn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10v4h4l9 4.500V5.500L7 10zM19.500 9.500v5"/><circle cx="6.500" cy="17.200" r="1.600"/></svg>',
  hazard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><path d="M12 3.200 21.800 20H2.200z"/><path d="M12 9.400 16.400 17H7.600z"/></svg>',
  blink: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.2 4.3a1 1 0 0 1 1.7.7v3.5H20a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-7.1V19a1 1 0 0 1-1.7.7l-7.5-7a1 1 0 0 1 0-1.4z"/></svg>',
  arrive: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 29s9-8.6 9-16a9 9 0 0 0-18 0c0 7.4 9 16 9 16z"/><circle cx="16" cy="13" r="3.2"/></svg>',
};

function turnIcon(turn: Turn): HTMLElement {
  const m = turn === 'keepLeft' || turn === 'keepRight' ? IC.straight : turn === 'left' || turn === 'right' ? IC.left : turn === 'uturn' ? IC.uturn : turn === 'arrive' ? IC.arrive : IC.straight;
  return svg(m, 'nav-ico' + (turn === 'right' ? ' flip' : turn === 'keepLeft' ? ' keep-l' : turn === 'keepRight' ? ' keep-r' : ''));
}

interface Bubble {
  el: HTMLElement;
  pos: THREE.Vector3;
  until: number;
  /** whoever says it: the words go where he goes */
  on: { x: number; z: number; y?: number } | null;
  h: number;
  /** half its width in pixels, measured once */
  half?: number;
}

/** half the side of the prepared map, metres */
const HALF = 640;

export class Hud {
  el: HTMLElement;
  private money = h('b', null, '0');
  private clk = h('b', null, '09:00');
  private bars: Record<string, HTMLElement> = {};
  private rel = h('b', null, '90%');
  private strikes = h('span', { class: 'strikes' });
  private speed = h('b', null, '0');
  private speedBox: HTMLElement;
  private sig = h('div', { class: 'sig' });
  private indL: HTMLElement;
  private indR: HTMLElement;
  private indKey = '';
  /** the horn and the four blinkers */
  private hornEl: HTMLElement;
  private hazEl: HTMLElement;
  private toots: HTMLElement;
  private sigT = h('span', null, '');
  private navBox: HTMLElement;
  private navIco = h('span', { class: 'nav-icoBox' });
  private navDist = h('b', null, '');
  private navStreet = h('span', null, '');
  private navLabel = h('small', null, '');
  private navTime = h('em', null, '');
  private delta = h('span', { class: 'hud-delta' });
  private deltaT = 0;
  private row: HTMLElement;
  private foot: HTMLElement;
  /** a phone: fewer things, in other places */
  private small = false;
  private off: () => void;
  private hintTill = 0;
  private hintText: string | null = null;
  private relWas = -1;
  private relTill = 0;
  private place = h('div', { class: 'hud-place' });
  private actionsEl = h('div', { class: 'hud-actions' });
  private alertEl = h('div', { class: 'hud-alert hidden' });
  private badge = h('i', { class: 'badge hidden' }, '');
  private mini: HTMLCanvasElement;
  private mapImg: HTMLCanvasElement | null = null;
  private midX = 1e9;
  private midZ = 1e9;
  private bubbles: Bubble[] = [];
  private bubbleHost = h('div', { class: 'bubbles' });
  private actionKey = '';
  private lastTurn = '';
  private v = new THREE.Vector3();
  private scale = 0.62; // px per metre in the prepared map
  private ox = 0;
  private oz = 0;
  private miniT = 0;
  private hint = h('div', { class: 'hud-hint hidden' });
  private tip = h('div', { class: 'hud-tip hidden' });
  private slideEl = h('div', { class: 'hud-slide hidden' });
  private stars = h('div', { class: 'hud-stars hidden' });
  private starKey = '';
  private actions: Action[] = [];
  /** time left on the job, shown at the end of the turn prompt */
  timer = '';

  constructor(host: HTMLElement, private city: City, on: { menu: () => void; phone: () => void; map: () => void; view: () => void; signal: (side: -1 | 1) => void; horn: () => void; hazard: () => void }) {
    const ind = (side: -1 | 1) => {
      const b = h('button', { type: 'button', class: 'ind ' + (side < 0 ? 'ind-l' : 'ind-r'), 'aria-label': t(side < 0 ? 'c.ind.left' : 'c.ind.right') }, svg(IC.blink, side > 0 ? 'ico flip' : 'ico'));
      // on the press itself, not on release: the thumb is busy steering
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); on.signal(side); });
      return b;
    };
    this.indL = ind(-1);
    this.indR = ind(1);
    const quick = (cls: string, icon: string, name: string, run: () => void): HTMLElement => {
      const b = h('button', { type: 'button', class: 'toot ' + cls, title: name, 'aria-label': name }, svg(icon));
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); run(); });
      for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => b.classList.remove('on'));
      return b;
    };
    this.hornEl = quick('toot-horn', IC.horn, t('c.horn'), on.horn);
    this.hazEl = quick('toot-haz', IC.hazard, t('c.hazard'), on.hazard);
    this.toots = h('div', { class: 'hud-toots' });
    const gauge = (key: string, icon: string, label: string) => {
      const fill = h('i');
      this.bars[key] = fill;
      return h('div', { class: 'gauge g-' + key, title: label, 'aria-label': label }, svg(icon), h('span', { class: 'gauge-bar' }, fill));
    };
    this.speedBox = h('div', { class: 'speedo' }, this.speed, h('small', null, t('c.kmh')), h('span', { class: 'limit' }, String(RULES.limitKmh)));
    this.navBox = h('div', { class: 'hud-nav hidden' }, this.navIco, h('div', { class: 'nav-txt' }, h('div', null, this.navDist, this.navStreet), this.navLabel), this.navTime);
    this.navBox.addEventListener('click', on.phone);
    this.mini = h('canvas', { class: 'minimap', width: 232, height: 232 });
    this.mini.addEventListener('click', on.map);
    this.el = h(
      'div',
      { class: 'hud' },
      h(
        'div',
        { class: 'hud-top' },
        btn(svg(ICON.back), on.menu, 'icon-btn hud-btn', { 'aria-label': t('ui.menu') }),
        h('div', { class: 'pill hud-money' }, this.money, h('small', null, t('c.som'))),
        h('div', { class: 'pill hud-clock' }, this.clk),
        this.delta,
        h('span', { class: 'grow' }),
        h('button', { type: 'button', class: 'icon-btn hud-btn hud-phone', 'aria-label': t('c.phone'), onclick: on.phone }, svg(IC.phone), this.badge, svg(ICON.calm, 'hud-calm')),
      ),
      h('div', { class: 'hud-gauges' }, gauge('car', IC.car, t('c.g.car')), gauge('energy', IC.cup, t('c.g.energy')), gauge('health', IC.heart, t('c.g.health')),
        h('div', { class: 'gauge g-rel', title: t('c.g.rel') }, svg(IC.star), this.rel), this.strikes),
      this.navBox,
      this.alertEl,
      this.mini,
      this.stars,
      this.slideEl,
      h('small', { class: 'map-credit' }, CREDIT.replace(/ contributors$/, ''), h('span', null, ' contributors')),
      this.place,
      h('button', { type: 'button', class: 'icon-btn hud-btn hud-view', title: t('c.view'), 'aria-label': t('c.view'), onclick: on.view }, svg(IC.cam)),
      this.toots,
      this.bubbleHost,
      (this.foot = h('div', { class: 'hud-bottom' }, this.hint, this.tip, this.actionsEl, (this.row = h('div', { class: 'hud-speed' }, this.indL, h('div', { class: 'hud-mid' }, this.sig, this.speedBox), this.indR)))),
    );
    this.arrange();
    this.off = onTidy(() => this.arrange());
    this.sig.appendChild(this.sigT);
    host.appendChild(this.el);
  }

  /** On a phone the speed lies over the steering and a hint under the turn arrow: the middle of the picture is for the road. */
  private arrange(): void {
    this.small = tidy();
    if (this.small) this.el.append(this.hint, this.tip, this.row); else { this.foot.prepend(this.hint, this.tip); this.foot.append(this.row); }
    // the horn and the blinkers lie above the speed on a phone, and beside it on a wide screen
    if (this.small) this.toots.append(this.hornEl, this.hazEl); else { this.row.prepend(this.hornEl); this.row.append(this.hazEl); }
  }

  /** Money that came or went, next to the purse. False on a wide screen, where a message says it. */
  flash(n: number): boolean {
    if (!this.small) return false;
    const d = this.delta;
    // two in a row are added up
    this.sum = performance.now() < this.deltaT ? this.sum + n : n;
    d.textContent = (this.sum > 0 ? '+' : '−') + num(Math.abs(this.sum));
    d.className = 'hud-delta ' + (this.sum > 0 ? 'up' : 'down');
    void d.offsetWidth;
    d.classList.add('in');
    this.deltaT = performance.now() + 1900;
    return true;
  }
  private sum = 0;

  // ---- the map behind the minimap --------------------------------------------------------------

  private drawMap(): HTMLCanvasElement {
    const c = this.city;
    // the streets around him, drawn anew when he has gone some way: a picture of the whole city would be too much for a phone
    const s = this.scale, x0 = (this.ox = this.midX - HALF), z0 = (this.oz = this.midZ - HALF), x1 = x0 + HALF * 2, z1 = z0 + HALF * 2;
    const inside = (x: number, z: number, r = 0): boolean => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r;
    const cv = this.mapImg ?? document.createElement('canvas');
    cv.width = cv.height = Math.ceil(HALF * 2 * s);
    const g = cv.getContext('2d')!;
    g.fillStyle = '#20231f';
    g.fillRect(0, 0, cv.width, cv.height);
    const X = (x: number) => (x - this.ox) * s;
    const Z = (z: number) => (z - this.oz) * s;
    const path = (p: number[], close: boolean) => {
      g.beginPath();
      for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(X(p[i]), Z(p[i + 1])); else g.moveTo(X(p[i]), Z(p[i + 1]));
      if (close) g.closePath();
    };
    for (const a of c.areas) { if (a.poly.x1 < x0 || a.poly.x0 > x1 || a.poly.z1 < z0 || a.poly.z0 > z1) continue; g.fillStyle = a.kind === 'g' ? '#2f4a34' : a.kind === 'w' ? '#28506e' : '#33363a'; path(a.poly.pts, true); g.fill(); }
    g.fillStyle = '#41454d';
    for (const bl of c.buildings) { if (bl.hidden || !inside(bl.x, bl.z, 60)) continue; path(bl.pts, true); g.fill(); }
    g.lineCap = g.lineJoin = 'round';
    // side streets first, avenues on top and a touch lighter
    for (const sg of c.segs.filter((q) => inside(q.pts[0], q.pts[1], q.len)).sort((p, q) => q.road.cls - p.road.cls)) {
      g.strokeStyle = sg.road.cls === 0 ? '#767b86' : sg.road.cls === 1 ? '#666b75' : '#565a63';
      g.lineWidth = Math.max(5, sg.road.half * 2) * s;
      path(sg.pts, false); g.stroke();
    }
    // the airport: its road, the hall, the apron and the runway
    const A = c.airport, bar = (x0: number, z0: number, x1: number, z1: number, col: string): void => { if (inside(A.x + (x0 + x1) / 2, A.z + (z0 + z1) / 2, 900)) { g.fillStyle = col; g.fillRect(X(A.x + x0), Z(A.z + z0), (x1 - x0) * s, (z1 - z0) * s); } };
    bar(Math.min(0, A.ex - A.x) - 6, 0, Math.max(190, A.ex - A.x + 6), 12, '#666b75'); bar(68, 13, 190, 94, '#4b5058'); bar(A.ex - A.x - 6, A.ez - A.z, A.ex - A.x + 6, 4, '#666b75'); bar(-62, 13, 62, 60, '#4b5058'); bar(-150, 98, 160, 206, '#4b5058'); bar(-34, 62, 34, 98, '#8d929c'); bar(-500, 240, 760, 285, '#767b86');
    g.fillStyle = '#6c717b';
    for (const n of c.nodes) if (n.hull.length >= 6 && inside(n.x, n.z, 40)) { path(n.hull, true); g.fill(); }
    const dot = (x: number, z: number, col: string, txt: string) => {
      if (!inside(x, z, 20)) return;
      g.fillStyle = col;
      g.beginPath();
      g.arc(X(x), Z(z), 9, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.font = '800 11px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(txt, X(x), Z(z) + 0.5);
    };
    for (const p of c.cameras) dot(p.x, p.z, '#f5a300', '60');
    for (const p of c.pois) {
      if (p.type === 'methane') dot(p.x, p.z, '#2f6bff', 'M');
      else if (p.type === 'petrol') dot(p.x, p.z, '#8a5cf6', 'B');
      else if (p.type === 'charger') dot(p.x, p.z, '#12a594', 'E');
      else if (p.type === 'usta') dot(p.x, p.z, '#6b7280', 'U');
      else if (p.type === 'choyxona') dot(p.x, p.z, '#c2410c', 'C');
      else if (p.type === 'market') dot(p.x, p.z, '#1b8a4b', 'S');
      else if (p.type === 'cafe') dot(p.x, p.z, '#b5374a', 'N');
      else if (p.type === 'home') dot(p.x, p.z, '#1fae4b', '⌂');
      else if (p.type === 'hub') dot(p.x, p.z, '#ed1f2b', 'F');
      else if (p.type === 'depo') dot(p.x, p.z, '#ff6501', '+');
      else if (p.type === 'wc') dot(p.x, p.z, '#1f6fb0', 'WC');
      else if (p.type === 'wash') dot(p.x, p.z, '#0b86a8', 'A');
      else if (p.type === 'hall') dot(p.x, p.z, '#c2275a', '♥');
      else if (p.type === 'airport') dot(p.x, p.z, '#1f6fb0', '✈');
      else if (p.type === 'freight') dot(p.x, p.z, '#1a7a45', 'T');
    }
    return cv;
  }

  /** Something has moved on it: his home. */
  redrawMap(): void { this.mapImg = this.drawMap(); }

  drawMini(px: number, pz: number, heading: number, route: Route | null, blips: { x: number; z: number; col: string }[]): void {
    if (!this.mapImg || Math.max(Math.abs(px - this.midX), Math.abs(pz - this.midZ)) > HALF - 260) { this.midX = px; this.midZ = pz; this.redrawMap(); }
    const g = this.mini.getContext('2d')!;
    const W = this.mini.width;
    const zoom = 1.45; // map px → minimap px
    g.save();
    g.clearRect(0, 0, W, W);
    g.beginPath();
    g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = '#20231f';
    g.fillRect(0, 0, W, W);
    g.translate(W / 2, W * 0.62);
    g.rotate(heading - Math.PI);
    g.scale(zoom, zoom);
    const s = this.scale;
    const cx = (px - this.ox) * s, cz = (pz - this.oz) * s;
    g.drawImage(this.mapImg!, -cx, -cz);
    if (route && route.pts.length > 1) {
      g.strokeStyle = '#ed1f2b';
      g.lineWidth = 5;
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.beginPath();
      route.pts.forEach((p, i) => {
        const x = (p.x - this.ox) * s - cx, y = (p.z - this.oz) * s - cz;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      });
      g.stroke();
      const e = route.pts[route.pts.length - 1];
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc((e.x - this.ox) * s - cx, (e.z - this.oz) * s - cz, 7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ed1f2b';
      g.beginPath();
      g.arc((e.x - this.ox) * s - cx, (e.z - this.oz) * s - cz, 4.4, 0, Math.PI * 2);
      g.fill();
    }
    for (const bl of blips) {
      g.fillStyle = bl.col;
      g.beginPath();
      g.arc((bl.x - this.ox) * s - cx, (bl.z - this.oz) * s - cz, 6, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    // the player
    g.save();
    g.translate(W / 2, W * 0.62);
    g.fillStyle = '#fff';
    g.strokeStyle = '#17130f';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,.75)';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2);
    g.stroke();
  }

  // ---- values ------------------------------------------------------------------------------------

  setMoney(n: number): void { this.money.textContent = Math.abs(n) < 1e10 ? num(n) : short(n); this.money.parentElement!.classList.toggle('neg', n < 0); }
  setClock(min: number, late: boolean): void { this.clk.textContent = clock(min); this.clk.parentElement!.classList.toggle('late', late); }

  setHealth(v: number): void { const el = this.bars.health; el.style.width = Math.round(Math.max(0, v)) + '%'; const g = el.parentElement!.parentElement!.classList; g.toggle('low', v < 35); g.toggle('soon', v < 70); }

  setGauges(damage: number, energy: number, reliability: number, strikes: number): void {
    const set = (k: string, v: number) => {
      const el = this.bars[k];
      el.style.width = Math.round(Math.max(0, Math.min(1, v)) * 100) + '%';
      el.parentElement!.parentElement!.classList.toggle('low', v < 0.2);
      el.parentElement!.parentElement!.classList.toggle('soon', v < 0.3);
    };
    set('car', 1 - damage / 100);
    set('energy', energy / 100);
    this.rel.textContent = Math.round(reliability) + '%';
    this.rel.parentElement!.classList.toggle('low', reliability < RELIABILITY.threshold);
    // on a phone it is only seen when it has changed
    if (Math.round(reliability) !== this.relWas) { if (this.relWas >= 0) this.relTill = performance.now() + 4500; this.relWas = Math.round(reliability); }
    this.rel.parentElement!.classList.toggle('new', performance.now() < this.relTill);
    this.strikes.classList.toggle('none', strikes < 1);
    if (this.strikes.childElementCount !== RULES.strikesToLose) {
      clear(this.strikes);
      for (let i = 0; i < RULES.strikesToLose; i++) this.strikes.appendChild(h('i'));
    }
    Array.from(this.strikes.children).forEach((c, i) => c.classList.toggle('on', i < strikes));
  }

  setSpeed(kmh: number): void {
    this.speed.textContent = String(Math.round(kmh));
    this.el.classList.toggle('still', kmh < 4);
    this.speedBox.classList.toggle('over', kmh > RULES.limitKmh + RULES.speedTolerance);
    this.speedBox.classList.toggle('near', kmh > RULES.limitKmh && kmh <= RULES.limitKmh + RULES.speedTolerance);
  }

  setSignal(state: 'g' | 'y' | 'r' | null, seconds: number): void {
    this.sig.className = 'sig' + (state ? ' sig-' + state : ' hidden');
    this.sigT.textContent = state && seconds > 0 ? String(Math.ceil(seconds)) : '';
  }

  /** The arrows beside the speedometer: which one is on, whether it is lit now, and which one the next turn asks for. */
  setBlink(side: number, lit: boolean, hint: number, all = false): void {
    const key = side + (lit ? 'L' : '-') + hint + (all ? 'A' : '');
    if (key === this.indKey) return;
    this.indKey = key;
    const four = all ? ' all' + (lit ? ' lit' : '') : '';
    this.indL.className = 'ind ind-l' + (four || (side < 0 ? ' on' : '') + (side < 0 && lit ? ' lit' : '')) + (hint < 0 ? ' want' : '');
    this.indR.className = 'ind ind-r' + (four || (side > 0 ? ' on' : '') + (side > 0 && lit ? ' lit' : '')) + (hint > 0 ? ' want' : '');
    this.hazEl.classList.toggle('blinks', all);
    this.hazEl.classList.toggle('lit', all && lit);
    this.hazEl.setAttribute('aria-pressed', String(all));
  }

  /** A turn made with the indicator on: the arrow nods. */
  blinkOk(side: number): void {
    const el = side < 0 ? this.indL : this.indR;
    el.classList.remove('ok');
    void el.offsetWidth;
    el.classList.add('ok');
    this.indKey = '';
  }

  setNav(route: Route | null, label: string): string {
    this.navBox.classList.toggle('hidden', !route);
    if (!route) { this.lastTurn = ''; return ''; }
    if (route.turn !== this.lastTurn) {
      clear(this.navIco);
      this.navIco.appendChild(turnIcon(route.turn));
    }
    const changed = route.turn !== this.lastTurn ? route.turn : '';
    this.lastTurn = route.turn;
    this.navDist.textContent = dist(route.turn === 'arrive' ? route.total : route.turnDist) + ' ';
    this.navStreet.textContent =
      route.turn === 'arrive' ? t(route.side === 'left' ? 'c.nav.onLeft' : 'c.nav.onRight')
        : route.turn === 'left' ? t('c.nav.left') : route.turn === 'right' ? t('c.nav.right') : route.turn === 'keepLeft' ? t('c.nav.keepLeft') : route.turn === 'keepRight' ? t('c.nav.keepRight') : route.turn === 'uturn' ? t('c.nav.uturn') : t('c.nav.straight');
    this.navTime.textContent = this.small ? this.timer : '';
    this.navLabel.textContent = this.small ? (route.turn === 'arrive' ? label : route.street || label) : (route.turn === 'arrive' ? '' : route.street + ' · ') + label + ' · ' + dist(route.total) + (this.timer ? ' · ' + this.timer : '');
    return changed;
  }

  /** A big word that flies off: past a house by a hair. */
  shout(text: string, best = false): void {
    const el = this.slideEl;
    el.textContent = text; el.className = 'hud-slide'; void el.offsetWidth; el.className = 'hud-slide done' + (best ? ' best' : '');
  }

  setPlace(text: string): void { if (this.place.textContent !== text) this.place.textContent = text; }

  /** The bell is off: one sees it on the phone. */
  setCalm(on: boolean): void { this.el.classList.toggle('calm', on); }
  setBadge(n: number): void {
    this.badge.classList.toggle('hidden', n <= 0);
    this.badge.textContent = String(n);
  }

  setAlert(text: string | null, kind: 'police' | 'warn' | 'info' = 'warn'): void {
    this.alertEl.classList.toggle('hidden', !text);
    if (text) {
      this.alertEl.textContent = text; this.alertEl.className = 'hud-alert a-' + kind;
      // said once is enough where there is room for one message
      if (this.small) for (const m of document.querySelectorAll('.toast')) if (m.textContent === text) m.remove();
    }
  }

  /** How much the police want him: 0 to 5 stars; they blink while nobody has him in sight. */
  setStars(n: number, unseen: boolean): void {
    const key = n + (unseen ? '?' : '');
    if (key === this.starKey) return;
    this.starKey = key;
    this.stars.className = 'hud-stars' + (n ? '' : ' hidden') + (unseen ? ' unseen' : '');
    clear(this.stars);
    for (let i = 0; i < 5; i++) this.stars.appendChild(h('span', { class: i < n ? 'on' : '' }, svg(IC.star)));
  }

  /** Metres sideways; `done` 1: that was it, 2: the longest ever. */
  setSlide(m: number, done: 0 | 1 | 2 = 0): void {
    const el = this.slideEl;
    el.className = 'hud-slide' + (m <= 0 ? ' hidden' : done ? ' done' : '') + (done === 2 ? ' best' : '');
    if (m > 0) el.textContent = t(done === 2 ? 'c.drift.best' : 'c.drift', Math.round(m));
  }

  /** A line about keys and buttons. */
  setTip(text: string | null): void {
    this.tip.classList.toggle('hidden', !text);
    if (text && this.tip.textContent !== text) this.tip.textContent = text;
  }

  setHint(text: string | null): void {
    if (text !== this.hintText) { this.hintText = text; this.hintTill = performance.now() + 7000; }
    // on a phone a hint is read once and then makes room
    this.hint.classList.toggle('hidden', !text || (this.small && performance.now() > this.hintTill));
    if (text && this.hint.textContent !== text) this.hint.textContent = text;
  }

  setActions(list: Action[]): void {
    this.actions = list;
    const key = list.map((a) => a.id + '|' + a.label).join(',');
    if (key === this.actionKey) return;
    this.actionKey = key;
    clear(this.actionsEl);
    const keys = hasKeys();
    list.forEach((a, i) => { const b = btn(a.icon ? [svg(a.icon), a.label] : a.label, () => a.run(), 'btn btn-lg ' + (a.cls ?? 'btn-go')); if (keys && !i) b.append(h('kbd', { class: 'act-key' }, 'E')); this.actionsEl.appendChild(b); });
  }

  /** The first action, for the E key. */
  runFirst(): void { this.actions[0]?.run(); }

  /** What somebody says, floating over their head. */
  bubble(x: number, y: number, z: number, text: string, ms = 2600, cls = '', on: Bubble['on'] = null): void {
    // what he said last goes away, whether we know him or only the place where he stands
    for (const b of this.bubbles) if ((on && b.on === on) || Math.hypot(b.pos.x - x, b.pos.z - z) < 0.5) b.until = 0;
    const el = h('div', { class: 'bubble ' + cls }, text);
    el.style.display = 'none';
    this.bubbleHost.appendChild(el);
    this.bubbles.push({ el, pos: new THREE.Vector3(x, y, z), until: performance.now() + ms, on, h: y });
    if (this.bubbles.length > 5) this.bubbles.shift()!.el.remove();
  }

  /** Width and height of the picture. Asking the page makes it lay itself out anew, so it is asked only when they change. */
  room(): [number, number] { if (!this.size) { this.size = [this.el.clientWidth, this.el.clientHeight]; this.sizer.observe(this.el); } return this.size; }
  private size: [number, number] | null = null;
  private sizer = new ResizeObserver(() => { this.size = [this.el.clientWidth, this.el.clientHeight]; });
  update(dt: number, cam: THREE.Camera): boolean {
    const now = performance.now();
    if (this.small && this.hintText && now > this.hintTill) this.hint.classList.add('hidden');
    if (this.deltaT && now > this.deltaT) { this.deltaT = 0; this.delta.className = 'hud-delta'; }
    const [w, hgt] = this.room();
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      if (now > b.until) { b.el.remove(); this.bubbles.splice(i, 1); continue; }
      if (b.on) b.pos.set(b.on.x, b.h + (b.on.y ?? 0), b.on.z);
      this.v.copy(b.pos).project(cam);
      const vis = this.v.z < 1 && Math.abs(this.v.x) < 1.1 && Math.abs(this.v.y) < 1.1;
      b.el.style.display = vis ? '' : 'none';
      if (!vis) continue;
      const half = (b.half ??= b.el.offsetWidth / 2) + 8;
      const x = Math.max(half, Math.min(w - half, ((this.v.x + 1) / 2) * w));
      b.el.style.transform = `translate(-50%, -100%) translate(${x}px, ${((1 - this.v.y) / 2) * hgt}px)`;
    }
    this.miniT -= dt;
    if (this.miniT <= 0) { this.miniT = 0.1; return true; }
    return false;
  }

  /** The app hangs: the map knows nothing but one wrong thing. */
  freeze(text: string | null): void {
    this.el.classList.toggle('frozen', !!text);
    this.ice?.remove();
    this.ice = text ? h('div', { class: 'map-frozen' }, h('i'), h('span', null, text)) : null;
    if (this.ice) this.el.appendChild(this.ice);
  }
  private ice: HTMLElement | null = null;

  get shown(): 'play' | 'menu' | 'scene' { return (this.el.dataset.mode as 'play') ?? 'play'; }
  show(mode: 'play' | 'menu' | 'scene'): void {
    this.el.dataset.mode = mode;
  }

  dispose(): void {
    this.off();
    this.sizer.disconnect();
    this.el.remove();
  }
}
