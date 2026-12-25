// Test bench for the wedding: builds one down the road, takes pictures of it and plays the scene through.
import type { Game } from '../courier/game';
import * as q from './quick';
import * as f from './film';

interface W { __out: unknown; __done: boolean; __g: Game }
const w = window as unknown as W;
type Peek = { spot(u: number, v: number): { x: number; z: number }; at: { tx: number; tz: number }; jobs: unknown[]; away: number };

export const toy = (): Peek => w.__g.street.toy as unknown as Peek;
export function put(u: number, v: number): void { const T = toy(), p = T.spot(u, v), g = w.__g; g.traffic.hideNear(p.x, p.z, 60); g.car.place(p.x, p.z, Math.atan2(T.at.tx, T.at.tz)); g.refreshCar(); }
export function cam(eu: number, ev: number, ey: number, tu: number, tv: number, ty: number, fov = 46): void {
  const T = toy(), e = T.spot(eu, ev), p = T.spot(tu, tv), c = w.__g.world.camera;
  c.position.set(e.x, ey, e.z); c.lookAt(p.x, ty, p.z); c.fov = fov; c.updateProjectionMatrix(); w.__g.world.render();
}
/** A shift with a wedding down the road, the car standing `u` metres from the arch. */
export async function set(u = -15): Promise<void> {
  const g = await q.go();
  g.jobs.rest = true; g.calls.plan.length = 0; g.street.plan.length = 0;
  await q.run(1);
  if (!g.street.start('toy')) throw new Error('no room for a wedding here');
  await q.run(3);
  put(u, -1.9);
  await q.run(0.5);
}
/** Plays it: `picks` are the answers in turn; a picture every `every` seconds of play. */
export async function play(name: string, picks: number[], every = 1.6, max = 100, wide = 380): Promise<void> {
  w.__done = false; w.__out = null;
  const g = w.__g, log: string[] = [];
  f.wide(wide);
  if (!q.press('toy')) { w.__out = { no: q.see() }; w.__done = true; return; }
  let t = 0, n = 0, last = '';
  const t0 = g.time;
  while (t < max) {
    await q.run(0.2); t += 0.2;
    const el = [...document.querySelectorAll<HTMLElement>('.talk')].find((e) => !e.hidden && e.querySelector('.talk-text')?.textContent), say = el?.querySelector('.talk-text')?.textContent ?? '';
    if (say && say !== last) { last = say; log.push(`${(g.time - t0).toFixed(1)} ${say}`); }
    const opt = [...(el?.querySelectorAll<HTMLElement>('.talk-opt') ?? [])];
    if (opt.length > 1) { f.snap(`${t.toFixed(0)} s`); n++; const b = opt[picks.shift() ?? 0]; log.push('> ' + b.textContent); b.click(); await new Promise((r) => setTimeout(r, 60)); }
    if (n < 40 && t / every >= n) { f.snap(`${t.toFixed(0)} s ${last.slice(0, 34)}`); n++; }
    if (g.mode === 'drive' && t > 6) break;
  }
  await f.send(name, 5);
  w.__out = { t, log, see: q.see(), energy: g.energy }; w.__done = true;
}
