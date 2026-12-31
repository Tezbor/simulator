// A race against other players on the closed track (circuit.ts). While it lasts the town stands still: the clock, the
// parcels and everybody in the streets wait, and afterwards the player goes on from the very spot he left.
import * as THREE from 'three';
import { HEAT, type Act, type Heat } from '../../server/src/wire';
import { btn, h, svg } from '../shared/dom';
import { som, t } from '../shared/i18n';
import { save } from '../shared/store';
import { RACE } from './config';
import { sfx, setSirenVolume } from '../shared/audio';
import { ICON, type Sheet } from '../shared/ui';
import type { DriveInput } from '../engine/vehicle';
import type { Solid } from '../engine/solid';
import { HALF, LAPS, RINGLEN, buildCircuit, layTrack, grid, placeAt, spots, wallsNear, whereOn, type CircuitMesh } from './circuit';
import type { Game, Mode } from './game';
import type { Mate } from './mates';
import type { Robots } from './robots';
import './strings.derby';

/** the middle of the day, whatever the clock says in town */
const NOON = 11 * 60;
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const angle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export const lapTime = (ms: number): string => { const s = ms / 1000; return Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0'); };

/** What the rest of the game knows of a place outside the town where the players meet: the race track, or the arena (arena.ts). */
export interface Outing {
  placeOf(id: number): number;
  /** Is he in it? Others may be at the same place in a game of their own. */
  has(id: number): boolean;
  air(id: number): boolean;
  news(heat: Heat): void;
  update(dt: number, up: boolean): void;
  leave(at?: number): void;
  dispose(): void;
  key?(k: string): void;
  shots?(m: { by: number; a?: number; id?: number; hp?: number }): void;
  act?(m: Act & { by: number; hp?: number }): void;
  /** how high the ground lies there; whom the light follows if he is not in his car */
  readonly level?: number;
  readonly eye?: { x: number; z: number; yaw: number } | null;
}
/** Money for whoever came home, if there was somebody to play against. The first few times a day it is worth the most. */
export function prizeFor(at: number, of: number): number {
  if (!at || of < 2) return 0;
  const s = save().courier, day = new Date().toLocaleDateString('en-CA'), [was, n] = s.raced.split(' '), k = was === day ? Number(n) || 0 : 0;
  s.raced = day + ' ' + (k + 1);
  return RACE.prize[Math.min(at, 3) - 1] / (k < RACE.full ? 1 : 10);
}

/** How far somebody has come: metres since the line, less than 0 before it. */
interface Run { i: number; s: number; d: number }

/** the track of the last race against robots */
let turn = 1;

export class Derby implements Outing {
  private back: { mode: Mode; foot: boolean; x: number; z: number; heading: number; yaw: number; time: number; ring: boolean; beacon: boolean };
  private mesh: CircuitMesh;
  private boxes: Solid[] = [];
  private drv: DriveInput = { steer: 0, throttle: 0, brake: 0, handbrake: false };
  private me: Run;
  private runs = new Map<number, Run>();
  /** number → place, for the names over the cars */
  private places = new Map<number, number>();
  private order: number[] = [];
  private ids: number[];
  private go: number;
  private on = false;
  private count = 9;
  private lap = 1;
  /** ms he took; 0 while he drives */
  private mine = 0;
  private wrong = 0;
  private stuck = 0;
  private tellT = 0;
  private listT = 0;
  private sayT = 0;
  private leader = 0;
  private lostT = 0;
  private overT = -1;
  private sheet: Sheet | null = null;
  private v = new THREE.Vector3();
  private ui: HTMLElement;
  private big = h('div', { class: 'dr-big' });
  private lapEl = h('b');
  private placeEl = h('b');
  private timeEl = h('span');
  private speedEl = h('div', { class: 'dr-speed' }, h('b', null, '0'), h('small', null, t('c.kmh')));
  private listEl = h('div', { class: 'dr-list' });
  private wrongEl = h('div', { class: 'dr-wrong hidden' }, h('i', null, '↻'), t('c.dr.wrong'));
  private tag = h('div', { class: 'mate dr-me' });
  private map = h('canvas', { class: 'dr-map', width: 220, height: 160 });
  private fix = btn(t('c.dr.fix'), () => this.right(), 'btn btn-dark dr-fix hidden');
  private quitB: HTMLElement;
  private sure = 0;

  /** `go`: when the lights go out (performance.now). `done` is called when he is back in town. */
  constructor(private g: Game, heat: Heat, private id: number, go: number, private hooks: { send: (d: number) => void; home: (ms: number) => void; quit: () => void; name: (id: number) => string; done: () => void }, private bots: Robots | null = null) {
    g.taken.giveUp();
    const c = g.car, f = g.foot;
    this.go = go;
    this.ids = [...heat.in];
    this.back = { mode: g.mode, foot: f.active, x: c.x, z: c.z, heading: c.heading, yaw: g.camYaw, time: g.time, ...g.signs() };
    g.curtain(1.1, t('c.dr.title'), t('c.dr.laps', LAPS));
    setSirenVolume(0);
    f.active = false;
    // everybody works out the same track from the same list; alone the two take turns, and the racing car gets the big one
    layTrack(this.bots ? (save().courier.car === 'f1' ? 1 : (turn = 1 - turn)) : heat.in.reduce((a, b) => a + b, 0) % 2);
    this.mesh = buildCircuit(g.quality);
    g.world.scene.add(this.mesh.group);
    for (const id of this.ids) this.runs.set(id, this.start(id));
    this.me = this.runs.get(id)!;
    const p = grid(Math.max(0, this.ids.indexOf(id))), q = placeAt(p.s, p.off);
    c.place(q.x, q.z, q.heading);
    g.refreshCar();
    c.flat = false;
    g.world.setTime(NOON);
    g.mesh.setNight(g.world.night);
    this.quitB = h('button', { type: 'button', class: 'icon-btn dr-quit', 'aria-label': t('c.dr.quit'), onclick: () => this.leaveAsk() }, svg(ICON.close), h('span', null, t('c.dr.quit')));
    this.ui = h('div', { class: 'derby' }, h('div', { class: 'dr-top' }, h('div', { class: 'dr-place' }, this.placeEl, h('small', null, t('c.dr.place'))), h('div', { class: 'dr-lap' }, this.lapEl, this.timeEl)), this.listEl, this.map, this.quitB, this.speedEl, this.big, this.wrongEl, this.tag, this.fix);
    this.bots?.tags(this.ui);
    g.el.appendChild(this.ui);
    g.setMode('race');
    g.input.setMode('none');
    this.rank(true);
  }
  private start(id: number): Run { const s = grid(Math.max(0, this.ids.indexOf(id))).s; return { i: -1, s: (s + RINGLEN) % RINGLEN, d: s }; }

  /** The number to show in front of a name, or 0. */
  has(id: number): boolean { return !this.bots && this.runs.has(id); }
  placeOf(id: number): number { return this.places.get(id) ?? 0; }
  /** Those who are home are air: they roll on and stand in nobody's way. */
  air(id: number): boolean { return this.mine > 0 || !!this.heat?.list.some((l) => l[0] === id && l[1] > 0) || !this.ids.includes(id); }
  private heat: Heat | null = null;

  /** News of the race from the server. */
  news(heat: Heat): void {
    const was = this.heat;
    this.heat = heat;
    if (heat.s === 'end' && this.overT < 0) this.overT = 1.4;
    for (const [id, ms] of heat.list) if (ms && id !== this.id && !was?.list.some((l) => l[0] === id && l[1])) this.shout(t('c.dr.home', this.hooks.name(id)), 'info');
  }

  update(dt: number, up: boolean): void {
    const g = this.g, c = g.car, now = performance.now();
    g.time += dt;
    this.lights(now);
    this.mesh.cheer(g.time, !this.on || this.mine ? 1 : this.me.s < 160 || this.me.s > RINGLEN - 160 ? 0.8 : 0.35);
    this.drive(dt, now);
    if (this.bots) this.robots(this.bots, dt); else for (const m of g.online!.mates.list.values()) this.follow(m);
    this.listT -= dt;
    if (this.listT <= 0) { this.listT = 0.2; this.rank(false); this.draw(); }
    g.camDrive(dt);
    this.paint(now);
    this.sayT -= dt;
    if (this.sayT <= 0 && this.on && this.big.classList.contains('show')) this.big.className = 'dr-big';
    if (this.sure && now > this.sure) { this.sure = 0; this.quitB.classList.remove('ask'); }
    // once a second: how far he is
    this.tellT -= dt;
    if (this.on && !this.mine && this.tellT <= 0) { this.tellT = 1; this.hooks.send(Math.max(0, Math.round(this.me.d))); }
    // without a line there is nobody to race with
    this.lostT = up || this.bots ? 0 : this.lostT + dt;
    if (this.lostT > 12) { this.leave(); return; }
    if (this.overT >= 0 && !this.sheet) { this.overT -= dt; if (this.overT < 0) { if (this.heat?.s === 'end') this.podium(this.heat); else this.leave(); } }
  }

  // ---- before the start ---------------------------------------------------------------------------

  private lights(now: number): void {
    if (this.on) return;
    const left = (this.go - now) / 1000, n = Math.ceil(left);
    if (left <= 0) {
      this.on = true;
      this.mesh.lights(-1);
      if (!this.sheet) this.g.input.setMode('drive');
      this.shout(t('c.dr.go'), 'go', 1.3);
      sfx.whistle();
      return;
    }
    if (n === this.count) return;
    this.count = n;
    this.mesh.lights(n <= 3 ? 4 - n : 0);
    if (n <= 3) { this.shout(String(n), 'num', 2); sfx.scan(); } else this.shout(t('c.dr.ready'), 'info', 2);
  }

  // ---- driving --------------------------------------------------------------------------------------

  private drive(dt: number, now: number): void {
    const g = this.g, c = g.car, d = this.drv, inp = g.input.drive;
    if (this.mine || !this.on || g.blocking) {
      d.handbrake = false;
      if (this.mine) this.cruise(d); else { d.steer = 0; d.throttle = 0; d.brake = c.v > 0.3 ? 1 : 0; }
    } else { d.steer = inp.steer; d.throttle = inp.throttle; d.brake = inp.brake; d.handbrake = inp.handbrake; }
    // the small cars get some help, and so does whoever is far behind: a better car still wins, but not by a whole lap
    const first = this.runs.get(this.order[0]), gap = first ? first.d - this.me.d : 0;
    c.powerK = clamp(Math.sqrt(0.13 / (c.d.hp / c.d.mass)), 0.95, 1.7) * (1 + clamp((gap - 40) / 600, 0, 0.18));
    c.gripK = 1.12;
    c.surf = 1;
    const x0 = c.x, z0 = c.z;
    c.step(dt, d);
    const hit = c.hitBoxes(wallsNear(this.me.i < 0 ? whereOn(c.x, c.z).i : this.me.i, this.boxes));
    if (hit && hit.impact > 0.7) { g.smash(hit, null, true); g.input.active = true; }
    if (hit && Math.abs(c.v) > 3 && Math.random() < dt * 24) g.fume.sparks(hit.px, c.y + 0.45, hit.pz, hit.nx, hit.nz, c.wx, c.wz, 2);
    const hm = this.bots ? this.bots.meet() : g.online!.mates.meet(dt)?.hit;
    if (hm && hm.impact > 0.6) g.smash(hm, null, true);
    this.advance(this.me, c.x, c.z);
    // whatever happens, he stays on the road
    const w = whereOn(c.x, c.z, this.me.i);
    if (Math.abs(w.off) > HALF + 0.4) { const p = placeAt(w.s, clamp(w.off, 1.4 - HALF, HALF - 1.4)); c.x = p.x; c.z = p.z; c.v *= 0.5; }
    c.yf = c.yr = 0;
    g.rubber(dt);
    c.apply(g.carMesh, dt);
    if (this.mine || !this.on) return;

    const p = spots[this.me.i], ahead = c.wx * p.tx + c.wz * p.tz, faces = c.fx * p.tx + c.fz * p.tz;
    this.wrong = ahead < -1.2 || (faces < -0.35 && c.kmh > 6) ? this.wrong + dt : 0;
    const bad = this.wrong > 0.6;
    if (bad === this.wrongEl.classList.contains('hidden')) { this.wrongEl.classList.toggle('hidden', !bad); if (bad) sfx.bad(); }
    this.stuck = Math.hypot(c.x - x0, c.z - z0) / dt < 1.2 && now - this.go > 3000 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2);
    this.fix.classList.toggle('hidden', !(this.stuck > 2.4 || this.wrong > 2.5));
    const lap = clamp(Math.floor(this.me.d / RINGLEN) + 1, 1, LAPS);
    if (lap > this.lap) { this.lap = lap; sfx.nav(); this.shout(lap === LAPS ? t('c.dr.last') : t('c.dr.lapN', lap), 'info', 1.6); }
    if (this.me.d >= LAPS * RINGLEN) this.home(now);
  }
  /** Set back on the road, facing the right way. */
  private right(): void {
    const c = this.g.car, p = placeAt(this.me.s);
    sfx.whoosh();
    c.place(p.x, p.z, p.heading);
    this.g.refreshCar();
    this.stuck = this.wrong = 0;
  }
  /** Home already: the car rolls round by itself, on the left, at an easy pace. */
  private cruise(d: DriveInput): void { this.steer(d, 12, 0); }
  /** Follows the road at so many metres a second. */
  steer(d: DriveInput, speed: number, off: number): void {
    const c = this.g.car, v = Math.max(0, c.v), p = placeAt(this.me.s + 5 + v * 0.55, off), want = angle(Math.atan2(p.x - c.x, p.z - c.z) - c.heading);
    d.steer = clamp(-want * 2.2, -1, 1);
    d.throttle = v < speed ? 0.8 : 0;
    d.brake = v > speed + 3 ? 0.6 : 0;
  }
  private advance(r: Run, x: number, z: number): void {
    const w = whereOn(x, z, r.i);
    let step = w.s - r.s;
    if (step > RINGLEN / 2) step -= RINGLEN; else if (step < -RINGLEN / 2) step += RINGLEN;
    r.i = w.i; r.s = w.s; r.d += step;
  }
  private robots(b: Robots, dt: number): void {
    b.mine = whereOn(this.g.car.x, this.g.car.z, this.me.i).off;
    b.update(dt, this.on, this.me.d, this.mine, (x) => this.news(x));
    for (const [id, r] of this.runs) { const d = b.far(id); if (d !== null) { r.d = d; r.s = ((d % RINGLEN) + RINGLEN) % RINGLEN; } }
  }
  private follow(m: Mate): void {
    const r = this.runs.get(m.id);
    if (!r || !m.car.on) return;
    // he may still be in town
    const p = placeAt(r.s);
    if (r.i < 0 && Math.hypot(m.car.x - p.x, m.car.z - p.z) > 60) return;
    this.advance(r, m.car.x, m.car.z);
  }
  private home(now: number): void {
    this.mine = Math.max(1, Math.round(now - this.go));
    this.hooks.home(this.mine);
    this.wrongEl.classList.add('hidden');
    this.fix.classList.add('hidden');
    this.g.input.setMode('none');
    this.rank(true);
    const at = this.placeOf(this.id);
    if (at === 1) sfx.fanfare(); else sfx.ok();
    this.shout(at === 1 ? t('c.dr.won') : t('c.dr.mine', at), 'go', 99);
  }

  // ---- who leads -------------------------------------------------------------------------------------

  private rank(quiet: boolean): void {
    const here = this.heat && this.heat.s !== 'call' && this.heat.s !== 'grid' ? new Set([...this.heat.in, ...this.heat.list.map((l) => l[0])]) : null;
    const time = (id: number): number => (id === this.id ? this.mine : this.heat?.list.find((l) => l[0] === id)?.[1] ?? 0);
    this.order = this.ids.filter((id) => id === this.id || !here || here.has(id)).sort((a, b) => (time(a) || 1e9) - (time(b) || 1e9) || this.runs.get(b)!.d - this.runs.get(a)!.d);
    this.places.clear();
    this.order.forEach((id, i) => this.places.set(id, i + 1));
    const top = this.order[0], at = this.placeOf(this.id);
    if (!quiet && this.on && !this.mine && top !== this.leader && this.me.d > 60) {
      if (top === this.id) { sfx.coin(); this.shout(t('c.dr.lead'), 'good', 1.8); } else if (this.leader === this.id) this.shout(t('c.dr.lost', this.hooks.name(top)), 'info', 1.8);
      this.leader = top;
    } else if (this.me.d <= 60) this.leader = top;
    this.placeEl.textContent = `${at}/${this.order.length}`;
    // the first three, and himself
    const show = this.order.slice(0, 3);
    if (at > 3) show.push(this.id);
    const lead = this.runs.get(top)!.d;
    this.listEl.replaceChildren(...show.map((id) => { const n = this.placeOf(id), far = Math.round(lead - this.runs.get(id)!.d), ms = time(id); return h('div', { class: (id === this.id ? 'me' : '') + (n === 1 ? ' first' : '') }, h('i', null, String(n)), h('b', null, this.hooks.name(id)), h('em', null, ms ? lapTime(ms) : n === 1 ? '' : `+${far} m`)); }));
  }

  // ---- what he sees ------------------------------------------------------------------------------------

  private shout(text: string, cls: string, sec = 2.2): void {
    // the countdown and his own place are more important than who else has come home
    if (this.mine && cls === 'info') return;
    this.big.className = 'dr-big';
    void this.big.offsetWidth;
    this.big.textContent = text;
    this.big.className = 'dr-big show ' + cls;
    this.sayT = sec;
  }
  private paint(now: number): void {
    const g = this.g, c = g.car, ms = this.mine || Math.max(0, now - this.go), cam = g.world.camera, w = this.ui.clientWidth, hgt = this.ui.clientHeight;
    this.lapEl.textContent = t('c.dr.lap', Math.min(this.lap, LAPS), LAPS);
    this.timeEl.textContent = lapTime(ms);
    this.speedEl.firstElementChild!.textContent = String(Math.round(c.kmh));
    // his own place over his own car
    this.v.set(c.x, c.y + g.spec.hgt + 0.5, c.z).project(cam);
    const at = this.placeOf(this.id), text = String(at);
    if (this.tag.textContent !== text) { this.tag.textContent = text; this.tag.classList.toggle('first', at === 1); }
    this.tag.style.transform = `translate(-50%, -100%) translate(${((this.v.x + 1) / 2) * w}px, ${((1 - this.v.y) / 2) * hgt}px)`;
    this.tag.hidden = this.v.z > 1 || g.camView === 2;
    this.bots?.paint((id) => this.placeOf(id), w, hgt);
  }
  private draw(): void {
    const x = this.map.getContext('2d')!, W = 220, H = 160;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const p of spots) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const k = Math.min((W - 24) / (x1 - x0), (H - 24) / (z1 - z0)), px = (q: number): number => W / 2 + (q - (x0 + x1) / 2) * k, pz = (q: number): number => H / 2 + (q - (z0 + z1) / 2) * k;
    x.clearRect(0, 0, W, H);
    for (const [col, wid] of [['rgba(10,16,24,.7)', 14], ['#e9edf2', 8]] as const) { x.beginPath(); spots.forEach((p, i) => (i ? x.lineTo(px(p.x), pz(p.z)) : x.moveTo(px(p.x), pz(p.z)))); x.closePath(); x.strokeStyle = col; x.lineWidth = wid; x.lineJoin = 'round'; x.stroke(); }
    const dot = (s: number, col: string, r: number): void => { const p = placeAt(s); x.beginPath(); x.arc(px(p.x), pz(p.z), r, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 2; x.strokeStyle = '#10151c'; x.stroke(); };
    for (const id of [...this.order].reverse()) if (id !== this.id) dot(this.runs.get(id)!.s, id === this.order[0] ? '#ffd23f' : '#35d0ff', 6.5);
    dot(this.me.s, '#ed1f2b', 8);
  }

  // ---- the end -------------------------------------------------------------------------------------------

  private leaveAsk(): void {
    sfx.tap();
    if (this.mine || this.sure) { this.leave(); return; }
    this.sure = performance.now() + 3500;
    this.quitB.classList.add('ask');
  }
  private podium(r: Heat): void {
    const g = this.g, at = r.list.findIndex((l) => l[0] === this.id) + 1;
    this.ui.classList.add('over');
    if (at === 1 && !this.mine) sfx.fanfare();
    const prize = prizeFor(at, r.list.length);
    const s = (this.sheet = g.modal([
      prize ? h('p', { class: 'dr-prize' }, t('c.dr.prize', som(prize))) : '',
      h('div', { class: 'crew-list' }, ...r.list.map(([id, ms], i) => h('div', { class: 'crew-row' + (id === this.id ? ' me' : '') + (i === 0 ? ' first' : '') }, h('i', null, String(i + 1)), h('div', null, h('b', null, r.names?.[id] || this.hooks.name(id), id === this.id ? h('small', null, t('c.tg.you')) : null)), h('em', null, ms ? lapTime(ms) : i === 0 ? t('c.dr.alone') : t('c.dr.out'))))),
      h('p', { class: 'goal-note' }, t('c.dr.back')), btn(t('c.dr.town'), () => s.close(), 'btn btn-primary btn-lg btn-block'),
    ], { title: at === 1 ? t('c.dr.won') : at ? t('c.dr.mine', at) : t('c.dr.over'), cls: 'crew-sheet', onClose: () => { this.sheet = null; this.leave(at); if (prize) g.later(1.4, () => g.pay(prize, 'bonus')); } }));
    // whoever puts the telephone down does not stand here for ever
    window.setTimeout(() => { if (this.sheet === s) s.close(); }, 20_000);
  }

  private gone = false;
  /** Back to where he was, as if nothing had happened. */
  leave(at = 0): void {
    if (this.gone) return;
    this.gone = true;
    const g = this.g, c = g.car, b = this.back;
    if (!this.mine && this.heat?.s !== 'end') this.hooks.quit();
    this.sheet?.close();
    g.curtain(1);
    this.ui.remove();
    this.bots?.dispose();
    g.world.scene.remove(this.mesh.group);
    this.mesh.dispose();
    c.place(b.x, b.z, b.heading);
    c.powerK = c.gripK = 1;
    g.refreshCar();
    g.camYaw = b.yaw;
    g.afterRace(b.time, b);
    g.foot.active = b.foot;
    this.hooks.done();
    g.setMode(b.mode);
    if (at) g.later(0.5, () => g.online?.cheer(at === 1));
  }
  dispose(): void { if (this.gone) return; this.gone = true; this.ui.remove(); this.bots?.dispose(); this.mesh.dispose(); }
}
