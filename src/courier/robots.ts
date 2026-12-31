// A race is always a race: when nobody comes along, or nobody is there, robots drive round the track with the player. They
// keep near him, so that it stays open until the last bend. What the server does for players is done here.
import { h } from '../shared/dom';
import { playerName } from '../shared/name';
import { t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import type { Bang, Loose } from '../engine/dynamics';
import type { Heat, Placed } from '../../server/src/wire';
import * as THREE from 'three';
import { HALF, LAPS, RINGLEN, grid, placeAt } from './circuit';
import { buildCar, type CarMesh } from '../engine/cars';
import { carById } from './config';
import { Derby } from './derby';
import { save } from '../shared/store';
import type { Game } from './game';

const NAMES = ['Matiz aka', 'Damasbek', 'Nexiya opa', 'Gonshik', 'Jentra xola'], CARS = ['spark', 'damas', 'nexia', 'cobalt', 'gentra'], COLOURS = [0x2f7bff, 0xf59e0b, 0x17a34a, 0xa855f7, 0xec4899];
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

interface Robot { id: number; mesh: CarMesh; body: Loose; /** metres since the line, to the right of the middle */ d: number; off: number; want: number; v: number; skill: number; spin: number; ms: number; tag: HTMLElement }

export class Robots {
  readonly ids = [0, ...NAMES.map((_, i) => -1 - i)];
  private list: Robot[] = [];
  private v3 = new THREE.Vector3();
  private told = 0;
  private overT = 3;
  private began = false;
  /** he has come in the racing car: then everybody has one */
  private formula = save().courier.car === 'f1';

  constructor(private g: Game, private go: number) {
    NAMES.forEach((_, i) => {
      const s = carById(this.formula ? 'f1' : CARS[i]) ?? carById('cobalt')!, p = grid(i + 1), mesh = buildCar({ body: s.body, model: s.model, len: s.len, wid: s.wid, hgt: s.hgt, wheelR: s.wheelR }, { color: COLOURS[i] });
      g.world.scene.add(mesh.group);
      const body = { x: 0, z: 0, heading: 0, len: s.len, wid: s.wid, mass: 1500, vx: 0, vz: 0, w: 0, v: 0, loose: false } as unknown as Loose;
      this.list.push({ id: -1 - i, mesh, body, d: p.s, off: p.off, want: p.off, v: 0, skill: 0.93 + 0.035 * i, spin: 0, ms: 0, tag: h('div', { class: 'mate' }) });
    });
    for (const r of this.list) this.place(r, 0);
  }
  name(id: number): string { return id ? NAMES[-1 - id] : playerName() || t('ta.you'); }
  far(id: number): number | null { return this.list.find((r) => r.id === id)?.d ?? null; }
  tags(host: HTMLElement): void { host.append(...this.list.map((r) => r.tag)); }

  /** `d`: how far the player is, `ms`: his time once he is home. News for the list whenever there are some. */
  update(dt: number, on: boolean, d: number, ms: number, news: (x: Heat) => void): void {
    const now = performance.now(), all = LAPS * RINGLEN;
    for (const r of this.list) {
      if (on) {
        // the bend he comes to is what he slows down for
        let bend = 0; for (let k = 0; k <= (this.formula ? 72 : 32); k += 8) bend = Math.max(bend, Math.abs(placeAt(r.d + k).bend));
        const gap = d - r.d, near = 1 + clamp(gap / 420, -0.2, 0.24), top = Math.min(this.formula ? 62 : 39, Math.sqrt((this.formula ? 21 : 9.5) / Math.max(bend, 0.004))) * r.skill * (ms ? 1 : near);
        r.v += clamp(top - r.v, (this.formula ? -21 : -11) * dt, (this.formula ? 11 : 5.6) * dt);
        // whoever is slower and right in front is passed on the freer side
        r.want = Math.sin(r.d * 0.011 + r.id * 2.1) * 2.6;
        const others = [...this.list.filter((q) => q !== r).map((q) => ({ d: q.d, off: q.off })), { d, off: this.mine }];
        for (const q of others) { const f = q.d - r.d; if (f > -4 && f < 13 && Math.abs(q.off - r.off) < 2.5) r.want = q.off > 0 ? q.off - 3.3 : q.off + 3.3; }
        r.off += clamp(clamp(r.want, 1.6 - HALF, HALF - 1.6) - r.off, -2.6 * dt, 2.6 * dt);
        r.d += r.v * dt;
        if (!r.ms && r.d >= all) { r.ms = Math.max(1, Math.round(now - this.go)); this.told = 0; }
      }
      this.place(r, dt);
    }
    if (!on) return;
    if (ms) this.overT -= dt;
    if (this.overT < 0 && this.overT > -9) { this.overT = -10; news(this.heat('end', d, ms)); return; }
    if (this.overT > 0 && now - this.told > 1000) { this.told = now; this.began = true; news(this.heat('run', d, ms)); }
  }
  /** how far to the right of the middle the player drives */
  mine = 0;
  private heat(s: 'run' | 'end', d: number, ms: number): Heat {
    const all = LAPS * RINGLEN, rows: Placed[] = [[0, ms, Math.round(d)], ...this.list.map((r): Placed => [r.id, r.ms || (s === 'end' ? Math.round(performance.now() - this.go + ((all - r.d) / 27) * 1000) : 0), Math.round(r.d)])];
    return { s, by: 0, left: 0, in: [...this.ids], list: rows.sort((a, b) => (a[1] || 1e9) - (b[1] || 1e9) || b[2] - a[2]) };
  }
  private place(r: Robot, dt: number): void {
    const p = placeAt(r.d, r.off), b = r.body, a = p.heading;
    b.x = p.x; b.z = p.z; b.heading = a; b.vx = Math.sin(a) * r.v; b.vz = Math.cos(a) * r.v;
    r.mesh.group.position.set(p.x, 0, p.z); r.mesh.group.rotation.y = a;
    r.spin += (r.v * dt) / 0.3;
    const w = clamp(p.bend * 3, -0.4, 0.4);
    if (r.mesh.pose) r.mesh.pose(w, r.spin, r.spin);
    else if (r.mesh.wheels.length === 4) for (let i = 0; i < 4; i++) { r.mesh.wheels[i].rotation.y = i < 2 ? w : 0; r.mesh.wheels[i].children[0].rotation.x = r.spin; }
  }
  /** The player against their cars. */
  meet(): Bang | null {
    const c = this.g.car;
    let best: Bang | null = null;
    for (const r of this.list) {
      if (Math.hypot(r.body.x - c.x, r.body.z - c.z) > 7) continue;
      const was = r.body.x, wz = r.body.z; r.body.mass = 2600;
      const hit = c.hitCar(r.body);
      if (!hit) continue;
      // he is pushed aside, and whoever is run into from behind gets a little faster
      const p = placeAt(r.d), side = (c.x - was) * -Math.cos(p.heading) + (c.z - wz) * Math.sin(p.heading) > 0 ? -1 : 1;
      r.off = clamp(r.off + side * Math.min(0.5, hit.impact * 0.12), 1.4 - HALF, HALF - 1.4);
      r.v = Math.max(0, r.v + (Math.abs(c.v) > r.v ? 1 : -1) * Math.min(3, hit.impact * 0.5));
      if (!best || hit.impact > best.impact) best = { ...hit };
    }
    return best;
  }
  /** The names over their cars. */
  paint(place: (id: number) => number, w: number, hgt: number): void {
    const cam = this.g.world.camera, c = this.g.car;
    for (const r of this.list) {
      const far = Math.hypot(r.body.x - c.x, r.body.z - c.z);
      this.v3.set(r.body.x, 2.1, r.body.z).project(cam);
      r.tag.hidden = this.v3.z > 1 || far > 130 || far < 3;
      if (r.tag.hidden) continue;
      const s = place(r.id) + ' · ' + this.name(r.id);
      if (r.tag.textContent !== s) r.tag.textContent = s;
      r.tag.style.transform = `translate(-50%, -100%) translate(${((this.v3.x + 1) / 2) * w}px, ${((1 - this.v3.y) / 2) * hgt}px)`;
    }
  }
  dispose(): void { for (const r of this.list) { this.g.world.scene.remove(r.mesh.group); r.tag.remove(); } this.list.length = 0; }
}

/** A race against the robots, at once. */
export function robotRace(g: Game): void {
  if (g.derby || g.blocking) return;
  const go = performance.now() + 6200, bots = new Robots(g, go);
  sfx.ok();
  g.derby = new Derby(g, { s: 'grid', by: 0, left: 6200, in: bots.ids, list: [] }, 0, go, { send: () => undefined, home: () => undefined, quit: () => undefined, name: (id) => bots.name(id), done: () => { g.derby = null; } }, bots);
}
