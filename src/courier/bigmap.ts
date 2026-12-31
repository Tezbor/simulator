// The map over the whole screen: drag it, zoom it with two fingers or the wheel, and tap a place to be led there.
// Everything is drawn from the city itself, so it is sharp at any size. The game stands still behind it.
import '../styles/bigmap.css';
import { btn, clear, h, svg } from '../shared/dom';
import { dist, t, tr } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { ICON } from '../shared/ui';
import { CREDIT, type City, type Poi, type PoiType, type Segment } from './city';
import type { Game, Target } from './game';
import { planRoute, walkRoute, type Route } from './nav';

const line = (d: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
/** the sign of each kind of place, its colour, and from what size on it is seen */
interface Kind { d: string; col: string; from: number; key: string }
const KIND: Partial<Record<PoiType, Kind>> = {
  methane: { d: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6.500 7h5v4h-5zM14 9h2.500a1.500 1.500 0 0 1 1.500 1.500V17a1.500 1.500 0 0 0 3 0V8l-2.500-2.500', col: '#2f6bff', from: 0.14, key: 'c.map.methane' },
  petrol: { d: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6.500 7h5v4h-5zM14 9h2.500a1.500 1.500 0 0 1 1.500 1.500V17a1.500 1.500 0 0 0 3 0V8l-2.500-2.500', col: '#8a5cf6', from: 0.14, key: 'c.map.petrol' },
  charger: { d: 'M13 2 5 13h6l-1 9 8-11h-6z', col: '#12a594', from: 0.14, key: 'c.map.charger' },
  usta: { d: 'M14.700 6.300a4 4 0 0 0-5.200 5.200L3 18l3 3 6.500-6.500a4 4 0 0 0 5.200-5.200l-2.600 2.600-2.400-.6-.6-2.400z', col: '#6b7280', from: 0.14, key: 'c.map.usta' },
  choyxona: { d: 'M4 9h13v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 10h1.500a2.500 2.500 0 0 1 0 5H17M8 3v3M12 3v3', col: '#c2410c', from: 0.14, key: 'c.map.choyxona' },
  wash: { d: 'M12 3s6.500 7 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 10 12 3 12 3z', col: '#0b86a8', from: 0.3, key: 'c.map.wash' },
  wc: { d: 'M7 4v16M7 4a1 1 0 1 0 0 .01M4 9h6M15 4v0M17 8l-3 7h6zM17 15v5', col: '#1f6fb0', from: 0.3, key: 'c.map.wc' },
  shop: { d: 'M4 9l1.500-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6', col: '#a16207', from: 0.5, key: 'c.map.shop' },
  home: { d: 'M4 11l8-7 8 7M6 9.500V20h12V9.500M10 20v-5h4v5', col: '#1fae4b', from: 0, key: 'c.map.home' },
  hub: { d: 'M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9', col: '#ed1f2b', from: 0, key: 'c.map.hub' },
  depo: { d: 'M12 5v14M5 12h14', col: '#ff6501', from: 0, key: 'c.map.depo' },
  airport: { d: 'M2.5 13.5 10 12V5.500a2 2 0 0 1 4 0V12l7.500 1.500v2.500L14 14.800V19l2.500 1.500V22L12 21l-4.500 1v-1.500L10 19v-4.200L2.500 16z', col: '#1f6fb0', from: 0, key: 'c.map.airport' },
  freight: { d: 'M2 6h12v11H2zM14 10h4.500l3.500 3.500V17h-8M6.500 19.500a1.800 1.800 0 1 0 0-.01M17.500 19.500a1.800 1.800 0 1 0 0-.01', col: '#1a7a45', from: 0, key: 'fr.name' },
  market: { d: 'M3 5h2.500l2 10h10l2-7H6.500M9 19.500v0M16 19.500v0', col: '#1b8a4b', from: 0.14, key: 'c.map.market' },
  cafe: { d: 'M5 20h14v-6a7 5 0 0 0-14 0zM5 16.500h14M12 9V5M12 5c1.500-1.500 0-3 0-3s-1.500 1.500 0 3z', col: '#b5374a', from: 0.14, key: 'c.map.cafe' },
  hall: { d: 'M12 20s-7.500-4.600-7.500-10A4.200 4.200 0 0 1 12 7.400 4.200 4.200 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z', col: '#c2275a', from: 0, key: 'c.map.hall' },
};
/** the row of quick finds */
const FINDS: { types: PoiType[]; key: string; of: PoiType }[] = [
  { types: ['depo'], key: 'c.map.depo', of: 'depo' }, { types: ['hall'], key: 'c.map.hall', of: 'hall' }, { types: ['choyxona'], key: 'c.map.choyxona', of: 'choyxona' }, { types: ['usta'], key: 'c.map.usta', of: 'usta' },
  { types: ['market'], key: 'c.map.market', of: 'market' }, { types: ['cafe'], key: 'c.map.cafe', of: 'cafe' },
  { types: ['airport'], key: 'c.map.airport', of: 'airport' }, { types: ['freight'], key: 'fr.name', of: 'freight' }, { types: ['wash'], key: 'c.map.wash', of: 'wash' }, { types: ['wc'], key: 'c.map.wc', of: 'wc' }, { types: ['home'], key: 'c.map.home', of: 'home' }, { types: ['hub'], key: 'c.map.hub', of: 'hub' },
];
const DAY = { land: '#eeebe3', green: '#cbe5bd', water: '#a5d0ee', paved: '#e2ddd2', house: '#d8d1c3', edge: '#c9c1b1', case: '#c8c0b0', road: '#ffffff', main: '#ffe39a', text: '#4a443a', halo: 'rgba(255,255,255,.88)' };
const NIGHT = { land: '#1c1f22', green: '#243b2a', water: '#1d3c55', paved: '#26292c', house: '#30343a', edge: '#3b4047', case: '#14161a', road: '#565c66', main: '#7c7250', text: '#e8e4da', halo: 'rgba(15,17,20,.85)' };

interface Spot { x: number; z: number; name: string; sub: string; poi: Poi | null; col: string; mark?: boolean }
/** the drawing of the city, made once */
interface Sheet { green: Path2D; water: Path2D; paved: Path2D; houses: { x0: number; x1: number; z0: number; z1: number; p: Path2D }[]; roads: { half: number; cls: number; p: Path2D }[]; names: { seg: Segment; x: number; z: number; a: number; len: number }[] }
const sheets = new WeakMap<City, Sheet>();

function sheetOf(city: City): Sheet {
  const known = sheets.get(city);
  if (known) return known;
  const add = (p: Path2D, pts: number[], close: boolean): void => { for (let i = 0; i < pts.length; i += 2) if (i) p.lineTo(pts[i], pts[i + 1]); else p.moveTo(pts[i], pts[i + 1]); if (close) p.closePath(); };
  const s: Sheet = { green: new Path2D(), water: new Path2D(), paved: new Path2D(), houses: [], roads: [], names: [] };
  for (const a of city.areas) add(a.kind === 'g' ? s.green : a.kind === 'w' ? s.water : s.paved, a.poly.pts, true);
  const cells = new Map<string, Sheet['houses'][number]>();
  for (const b of city.buildings) {
    if (b.hidden) continue;
    const i = Math.floor(b.x / 240), k = Math.floor(b.z / 240), key = i + ':' + k;
    let c = cells.get(key);
    if (!c) { cells.set(key, (c = { x0: i * 240 - 90, x1: i * 240 + 330, z0: k * 240 - 90, z1: k * 240 + 330, p: new Path2D() })); s.houses.push(c); }
    add(c.p, b.pts, true);
  }
  const roads = new Map<string, Sheet['roads'][number]>();
  for (const g of city.segs) {
    const key = g.road.cls + ':' + Math.round(g.road.half);
    let r = roads.get(key);
    if (!r) roads.set(key, (r = { half: g.road.half, cls: g.road.cls, p: new Path2D() }));
    add(r.p, g.pts, false);
    // the name lies along the middle of the street and is never upside down
    const q = city.pose(g, g.len / 2, { x: 0, z: 0, tx: 0, tz: 0 });
    let a = Math.atan2(q.tz, q.tx);
    if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
    if (g.road.name) s.names.push({ seg: g, x: q.x, z: q.z, a, len: g.len });
  }
  s.roads = [...roads.values()].sort((a, b) => b.cls - a.cls);
  s.names.sort((a, b) => a.seg.road.cls - b.seg.road.cls || b.len - a.len);
  sheets.set(city, s);
  return s;
}

export class BigMap {
  private el: HTMLElement | null = null;
  private cv!: HTMLCanvasElement;
  private card = h('div', { class: 'bm-card', hidden: true });
  private at = { x: 0, z: 0, k: 0.5 };
  private w = 0;
  private hgt = 0;
  private spots: Spot[] = [];
  /** the place that was tapped, and the way there */
  private pick: Spot | null = null;
  private way: Route | null = null;
  private route: Route | null = null;
  private raf = 0;
  private off: (() => void)[] = [];
  private fly: { x: number; z: number; k: number } | null = null;

  constructor(private g: Game) {}

  get on(): boolean { return !!this.el; }
  private get me(): { x: number; z: number; heading: number; foot: boolean } { const f = this.g.foot, c = this.g.car; return f.active ? { x: f.x, z: f.z, heading: f.heading, foot: true } : { x: c.x, z: c.z, heading: c.heading, foot: false }; }

  private plan(to: { x: number; z: number; front?: Target['front'] }): Route {
    const m = this.me, c = this.g.city;
    return m.foot ? walkRoute(c, m.x, m.z, m.heading, to) : planRoute(c, m.x, m.z, m.heading, to);
  }

  open(): void {
    const g = this.g;
    if (this.el || g.blocking || (g.mode !== 'drive' && g.mode !== 'foot')) return;
    sfx.tap();
    g.hold(true);
    this.spots = [
      ...g.city.pois.filter((p) => KIND[p.type]).map((p): Spot => ({ x: p.x, z: p.z, name: tr(p.name), sub: t(KIND[p.type]!.key), poi: p, col: KIND[p.type]!.col })),
      ...g.sights.map((s): Spot => ({ x: s.x, z: s.z, name: s.name, sub: t('c.map.sight'), poi: null, col: '#d97706', mark: true })),
    ];
    this.cv = h('canvas', { class: 'bm-view' });
    const quick = h('div', { class: 'bm-finds' }, ...FINDS.map((f) =>
      h('button', { type: 'button', class: 'bm-find', onclick: () => this.find(f.types) }, h('i', { style: { background: KIND[f.of]!.col } }, svg(line(`<path d="${KIND[f.of]!.d}"/>`))), h('span', null, t(f.key)))));
    const round = (icon: string, name: string, run: () => void): HTMLElement => btn(svg(line(icon)), () => { sfx.tap(); run(); }, 'icon-btn bm-btn', { 'aria-label': name, title: name });
    this.el = h('div', { class: 'bigmap', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('c.map.title') }, this.cv,
      h('div', { class: 'bm-top' }, h('b', null, t('c.map.title')), h('span', { class: 'grow' }), btn(svg(ICON.close), () => this.close(), 'icon-btn', { 'aria-label': t('ui.close') })),
      quick,
      h('div', { class: 'bm-side' },
        round('<path d="M12 5v14M5 12h14"/>', t('c.map.in'), () => this.zoomBy(1.7)), round('<path d="M5 12h14"/>', t('c.map.out'), () => this.zoomBy(1 / 1.7)),
        round('<circle cx="12" cy="12" r="3.200"/><path d="M12 2.500v4M12 17.500v4M2.500 12h4M17.500 12h4"/>', t('c.map.me'), () => { const m = this.me; this.fly = { x: m.x, z: m.z, k: Math.max(1.1, this.at.k) }; })),
      this.card, h('small', { class: 'bm-credit' }, CREDIT));
    g.el.appendChild(this.el);
    this.pick = null; this.way = null;
    this.route = g.target ? this.plan(g.target) : null;
    this.size();
    this.fit();
    this.listen();
    this.showCard();
    const loop = (): void => { this.raf = requestAnimationFrame(loop); this.draw(); };
    loop();
  }

  close(): void {
    if (!this.el) return;
    cancelAnimationFrame(this.raf);
    for (const f of this.off) f();
    this.off.length = 0;
    this.el.remove();
    this.el = null;
    sfx.tap();
    this.g.hold(false);
  }

  private size(): void {
    const r = Math.min(2, window.devicePixelRatio || 1);
    this.w = this.el!.clientWidth; this.hgt = this.el!.clientHeight;
    this.cv.width = Math.round(this.w * r); this.cv.height = Math.round(this.hgt * r);
  }

  /** He, and the whole way he still has to go. */
  private fit(): void {
    const m = this.me, pts = [{ x: m.x, z: m.z }, ...(this.route?.pts ?? [])];
    if (pts.length < 2) { this.at = { x: m.x, z: m.z, k: 0.9 }; return; }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    this.at = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, k: Math.max(0.16, Math.min(1.6, (this.w - 90) / Math.max(60, x1 - x0), (this.hgt - 330) / Math.max(60, z1 - z0))) };
  }

  private get least(): number { const b = this.g.city.bounds; return Math.min(this.w / (b.x1 - b.x0), this.hgt / (b.z1 - b.z0)) * 0.9; }
  private zoom(k: number, sx = this.w / 2, sy = this.hgt / 2): void {
    const a = this.at, x = a.x + (sx - this.w / 2) / a.k, z = a.z + (sy - this.hgt / 2) / a.k;
    a.k = Math.max(this.least, Math.min(6, k));
    a.x = x - (sx - this.w / 2) / a.k; a.z = z - (sy - this.hgt / 2) / a.k;
    this.keep();
  }
  private zoomBy(f: number): void { const g = this.fly ?? this.at; this.fly = { x: g.x, z: g.z, k: Math.max(this.least, Math.min(6, g.k * f)) }; }
  private keep(): void { const b = this.g.city.bounds, a = this.at; a.x = Math.max(b.x0, Math.min(b.x1, a.x)); a.z = Math.max(b.z0, Math.min(b.z1 + 330, a.z)); }

  // ---- fingers, mouse, keys ------------------------------------------------------------------------------

  private listen(): void {
    const el = this.cv, down = new Map<number, { x: number; y: number }>();
    let moved = 0, since = 0, far = 0, tapAt = 0;
    const on = (n: string, f: (e: PointerEvent) => void): void => el.addEventListener(n as 'pointerdown', f);
    const spot = (e: { clientX: number; clientY: number }): { x: number; y: number } => { const r = el.getBoundingClientRect(), s = r.width / this.w || 1; return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s }; };
    const span = (): number => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    on('pointerdown', (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch { /* an old browser */ }
      down.set(e.pointerId, spot(e));
      this.fly = null;
      if (down.size === 1) { moved = 0; since = performance.now(); } else { moved = 99; far = span(); }
    });
    on('pointermove', (e) => {
      const was = down.get(e.pointerId);
      if (!was) return;
      const p = spot(e), a = this.at;
      if (down.size === 1) {
        moved += Math.hypot(p.x - was.x, p.y - was.y);
        if (moved > 7) { a.x -= (p.x - was.x) / a.k; a.z -= (p.y - was.y) / a.k; this.keep(); }
        down.set(e.pointerId, p);
      } else {
        a.x -= (p.x - was.x) / 2 / a.k; a.z -= (p.y - was.y) / 2 / a.k;
        down.set(e.pointerId, p);
        const [q, r] = [...down.values()], d = span();
        if (far > 4) this.zoom((a.k * d) / far, (q.x + r.x) / 2, (q.y + r.y) / 2);
        far = d;
      }
    });
    const up = (e: PointerEvent): void => {
      const p = down.get(e.pointerId);
      down.delete(e.pointerId);
      if (!p || e.type === 'pointercancel' || moved > 7 || performance.now() - since > 600 || down.size) return;
      // twice at the same place: nearer
      if (performance.now() - tapAt < 300) { tapAt = 0; this.zoom(this.at.k * 1.9, p.x, p.y); return; }
      tapAt = performance.now();
      this.tap(p.x, p.y);
    };
    on('pointerup', up); on('pointercancel', up);
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.fly = null; const p = spot(e); this.zoom(this.at.k * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016)), p.x, p.y); }, { passive: false });
    const key = (e: KeyboardEvent): void => {
      const k = e.code === 'KeyM' ? 'm' : e.key;
      const step = 90 / this.at.k, a = this.at;
      if (k === 'Escape' || k === 'm') { e.stopPropagation(); e.preventDefault(); this.close(); return; }
      if (k === '+' || k === '=') this.zoomBy(1.5); else if (k === '-') this.zoomBy(1 / 1.5);
      else if (k === 'ArrowLeft') a.x -= step; else if (k === 'ArrowRight') a.x += step; else if (k === 'ArrowUp') a.z -= step; else if (k === 'ArrowDown') a.z += step;
      else if (k === 'Enter' && this.pick) this.go(this.pick); else return;
      e.preventDefault();
      this.keep();
    };
    window.addEventListener('keydown', key, true);
    const fit = (): void => { if (this.el) this.size(); };
    window.addEventListener('resize', fit);
    this.off.push(() => window.removeEventListener('keydown', key, true), () => window.removeEventListener('resize', fit));
  }

  /** On a sign: that place. Anywhere else: a pin of his own. */
  private tap(sx: number, sy: number): void {
    const a = this.at, x = a.x + (sx - this.w / 2) / a.k, z = a.z + (sy - this.hgt / 2) / a.k;
    let best: Spot | null = null, d = 24 / a.k;
    for (const s of this.spots) { if (!this.seen(s)) continue; const e = Math.hypot(s.x - x, s.z - z); if (e < d) { d = e; best = s; } }
    this.choose(best ?? this.pin(x, z));
  }
  private pin(x: number, z: number): Spot {
    const c = this.g.city, b = c.bounds, px = Math.max(b.x0 + 12, Math.min(b.x1 - 12, x)), pz = Math.max(b.z0 + 12, Math.min(b.z1 - 12, z));
    const house = c.buildings.find((q) => !q.hidden && q.front && Math.hypot(q.x - px, q.z - pz) < 16);
    return { x: px, z: pz, name: house ? c.address(house) : c.streetAt(px, pz).name || t('c.map.pin'), sub: t('c.map.pin') + ' · ' + c.districtAt(px, pz), poi: null, col: '#2f6bff' };
  }
  private choose(s: Spot): void {
    sfx.tap();
    this.pick = s;
    this.way = this.plan({ x: s.x, z: s.z, front: s.poi?.front });
    this.showCard();
  }
  /** The nearest of a kind, by the way he would really take. */
  private find(types: PoiType[]): void {
    const list = this.spots.filter((s) => s.poi && types.includes(s.poi.type)), m = this.me;
    const near = list.sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z)).slice(0, 4).map((s) => ({ s, d: this.plan({ x: s.x, z: s.z, front: s.poi!.front }).total })).sort((a, b) => a.d - b.d)[0]?.s;
    if (!near) return;
    this.choose(near);
    const r = (this.w - 110) / Math.max(80, Math.abs(near.x - m.x)), q = (this.hgt - 360) / Math.max(80, Math.abs(near.z - m.z));
    this.fly = { x: (near.x + m.x) / 2, z: (near.z + m.z) / 2, k: Math.max(0.3, Math.min(2, r, q)) };
  }

  /** Leads him there. */
  private go(s: Spot): void {
    const g = this.g, p = s.poi;
    sfx.ok();
    g.jobs.setDetour(p ? { x: p.x, z: p.z, front: p.front, label: s.name, r: p.r + 2, pin: true, aside: ['choyxona', 'usta', 'wash', 'wc', 'market', 'cafe'].includes(p.type) }
      : { x: s.x, z: s.z, front: null, label: s.name, r: Math.max(14, g.city.nearestSeg(s.x, s.z).d + 9), pin: true });
    this.close();
  }

  private showCard(): void {
    const c = this.card, s = this.pick, g = this.g, own = g.jobs.detour;
    clear(c);
    if (s) {
      c.append(h('i', { class: 'bm-dot', style: { background: s.col } }), h('div', { class: 'bm-what' }, h('b', null, s.name), h('small', null, s.sub + (this.way ? ' · ' + dist(this.way.total) : ''))),
        h('div', { class: 'bm-acts' }, btn(t('c.map.go'), () => this.go(s), 'btn btn-go'), btn(t('ui.cancel'), () => { sfx.tap(); this.pick = null; this.way = null; this.showCard(); }, 'btn')));
    } else if (own) {
      c.append(h('i', { class: 'bm-dot', style: { background: '#2f6bff' } }), h('div', { class: 'bm-what' }, h('b', null, own.label), h('small', null, t('c.map.leading') + (this.route ? ' · ' + dist(this.route.total) : ''))),
        h('div', { class: 'bm-acts' }, btn(t('c.map.stop'), () => { sfx.tap(); g.jobs.setDetour(null); this.route = g.target ? this.plan(g.target) : null; this.showCard(); }, 'btn')));
    } else if (g.target) c.append(h('i', { class: 'bm-dot', style: { background: '#ed1f2b' } }), h('div', { class: 'bm-what' }, h('b', null, g.target.label), h('small', null, t('c.map.job') + (this.route ? ' · ' + dist(this.route.total) : ''))));
    else c.append(h('p', { class: 'bm-hint' }, t('c.map.hint')));
    c.hidden = false;
  }

  // ---- the picture ------------------------------------------------------------------------------------

  private seen(s: Spot): boolean { return s === this.pick || this.at.k >= (s.poi ? KIND[s.poi.type]!.from : 0.16); }

  private draw(): void {
    const f = this.fly, a = this.at;
    if (f) { const e = 0.2; a.x += (f.x - a.x) * e; a.z += (f.z - a.z) * e; a.k *= Math.pow(f.k / a.k, e); if (Math.abs(f.k / a.k - 1) < 0.004 && Math.hypot(f.x - a.x, f.z - a.z) * a.k < 0.6) this.fly = null; }
    const g = this.cv.getContext('2d')!, r = this.cv.width / this.w, C = this.g.world.night > 0.5 ? NIGHT : DAY, s = sheetOf(this.g.city), k = a.k;
    const X = (x: number): number => (x - a.x) * k + this.w / 2, Y = (z: number): number => (z - a.z) * k + this.hgt / 2;
    g.setTransform(r, 0, 0, r, 0, 0);
    g.fillStyle = C.land;
    g.fillRect(0, 0, this.w, this.hgt);
    g.setTransform(r * k, 0, 0, r * k, r * (this.w / 2 - a.x * k), r * (this.hgt / 2 - a.z * k));
    g.lineCap = g.lineJoin = 'round';
    g.fillStyle = C.paved; g.fill(s.paved);
    g.fillStyle = C.green; g.fill(s.green);
    g.fillStyle = C.water; g.fill(s.water);
    const x0 = a.x - this.w / 2 / k, x1 = a.x + this.w / 2 / k, z0 = a.z - this.hgt / 2 / k, z1 = a.z + this.hgt / 2 / k;
    g.fillStyle = C.house; g.strokeStyle = C.edge; g.lineWidth = 1 / k;
    for (const c of s.houses) if (c.x1 > x0 && c.x0 < x1 && c.z1 > z0 && c.z0 < z1) { g.fill(c.p); if (k > 0.45) g.stroke(c.p); }
    // the edge first, then the road: crossings stay open
    for (const q of s.roads) { g.strokeStyle = C.case; g.lineWidth = Math.max(q.half * 2, (q.cls < 2 ? 4 : 2.4) / k) + 2.2 / k; g.stroke(q.p); }
    for (const q of s.roads) { g.strokeStyle = q.cls === 0 ? C.main : C.road; g.lineWidth = Math.max(q.half * 2, (q.cls < 2 ? 4 : 2.4) / k); g.stroke(q.p); }
    this.trace(g, this.route, this.pick ? 'rgba(237,31,43,.42)' : '#ed1f2b', k);
    if (this.pick) this.trace(g, this.way, '#2f6bff', k);
    g.setTransform(r, 0, 0, r, 0, 0);
    this.streets(g, s, C, k, X, Y);
    for (const p of this.spots) if (this.seen(p)) this.sign(g, p, C, k, X(p.x), Y(p.z));
    for (const b of this.g.marks()) { g.fillStyle = b.col; g.strokeStyle = '#17130f'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(b.x), Y(b.z), 5.5, 0, 7); g.fill(); g.stroke(); }
    // the names of the other players, none on top of another
    const put: [number, number][] = [];
    for (const q of this.g.online?.mates.near ?? []) {
      const x = X(q.x), y = Y(q.z) - 8;
      if (put.some(([a, b]) => Math.abs(a - x) < 52 && Math.abs(b - y) < 13)) continue;
      put.push([x, y]);
      g.font = "750 12px 'Inter Variable', Inter, system-ui, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.strokeStyle = C.halo; g.lineWidth = 3.6;
      g.strokeText(q.name, x, y); g.fillStyle = C.text; g.fillText(q.name, x, y);
    }
    const tg = this.g.target;
    if (tg) this.flag(g, X(tg.x), Y(tg.z), this.g.jobs.detour ? '#2f6bff' : '#ed1f2b');
    if (this.pick) this.flag(g, X(this.pick.x), Y(this.pick.z), this.pick.col);
    const m = this.me;
    if (m.foot) { const c = this.g.car; g.fillStyle = '#fff'; g.strokeStyle = '#17130f'; g.lineWidth = 2; g.beginPath(); g.roundRect(X(c.x) - 6, Y(c.z) - 6, 12, 12, 3); g.fill(); g.stroke(); }
    // he himself, and the way he looks
    g.save();
    g.translate(X(m.x), Y(m.z));
    const beat = 17 + Math.sin(performance.now() / 330) * 3;
    g.fillStyle = 'rgba(47,107,255,.2)'; g.beginPath(); g.arc(0, 0, beat, 0, 7); g.fill();
    g.rotate(Math.PI - m.heading);
    g.fillStyle = '#2f6bff'; g.strokeStyle = '#fff'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 9); g.lineTo(0, 4.5); g.lineTo(-9, 9); g.closePath(); g.stroke(); g.fill();
    g.restore();
  }

  private trace(g: CanvasRenderingContext2D, way: Route | null, col: string, k: number): void {
    if (!way || way.pts.length < 2) return;
    g.beginPath();
    way.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)));
    g.strokeStyle = '#fff'; g.lineWidth = 9 / k; g.stroke();
    g.strokeStyle = col; g.lineWidth = 5.5 / k; g.stroke();
  }

  /** Street names along the streets, none on top of another. */
  private streets(g: CanvasRenderingContext2D, s: Sheet, C: typeof DAY, k: number, X: (x: number) => number, Y: (z: number) => number): void {
    const put: { x: number; y: number; n: string }[] = [];
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const q of s.names) {
      const cls = q.seg.road.cls;
      if (k < (cls === 0 ? 0.16 : cls === 1 ? 0.3 : 0.65)) continue;
      const x = X(q.x), y = Y(q.z);
      if (x < -40 || x > this.w + 40 || y < 60 || y > this.hgt + 20) continue;
      const size = cls === 0 ? 13 : 11.5, n = q.seg.road.name;
      if (put.some((p) => Math.hypot(p.x - x, p.y - y) < (p.n === n ? 260 : 74))) continue;
      g.font = `650 ${size}px 'Inter Variable', Inter, system-ui, sans-serif`;
      if (g.measureText(n).width > q.len * k * 1.25 && cls > 0) continue;
      put.push({ x, y, n });
      g.save();
      g.translate(x, y); g.rotate(q.a);
      g.strokeStyle = C.halo; g.lineWidth = 3.4; g.strokeText(n, 0, 0);
      g.fillStyle = C.text; g.fillText(n, 0, 0);
      g.restore();
    }
  }

  private sign(g: CanvasRenderingContext2D, p: Spot, C: typeof DAY, k: number, x: number, y: number): void {
    if (x < -30 || x > this.w + 30 || y < -30 || y > this.hgt + 30) return;
    const big = k > 0.5 || p === this.pick, r = big ? 12 : 8;
    g.fillStyle = p.col; g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
    const d = p.poi ? KIND[p.poi.type]!.d : 'm12 3.500 2.600 5.400 5.900.8-4.300 4.100 1.100 5.800L12 16.800l-5.300 2.800 1.100-5.800-4.300-4.100 5.900-.8z', z = (r * 1.32) / 24;
    g.save();
    g.translate(x - 12 * z, y - 12 * z); g.scale(z, z);
    g.lineWidth = 2.3; g.lineCap = 'round';
    if (p.poi) g.stroke(new Path2D(d)); else { g.fillStyle = '#fff'; g.fill(new Path2D(d)); }
    g.restore();
    if (k > (p.mark ? 0.42 : 0.95)) {
      g.font = "650 12px 'Inter Variable', Inter, system-ui, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'top';
      g.strokeStyle = C.halo; g.lineWidth = 3.4; g.strokeText(p.name, x, y + r + 3); g.fillStyle = C.text; g.fillText(p.name, x, y + r + 3);
    }
  }

  private flag(g: CanvasRenderingContext2D, x: number, y: number, col: string): void {
    g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 4, y - 10, x - 13, y - 15, x - 13, y - 25); g.arc(x, y - 25, 13, Math.PI, 0); g.bezierCurveTo(x + 13, y - 15, x + 4, y - 10, x, y); g.closePath(); g.stroke(); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y - 25, 4.8, 0, 7); g.fill();
  }
}
