// Test bench for the passengers: somebody waits, gets in, talks on the way and gets out again, with pictures of it.
import type { Game } from '../courier/game';
import { save } from '../shared/store';
import * as q from './quick';
import * as f from './film';

interface W { __out: unknown; __done: boolean; __g: Game }
const w = window as unknown as W;
interface Peek { fare: { n: number; at: { x: number; z: number; nx: number; nz: number; tx: number; tz: number }; drop: { x: number; z: number } | null; phase: string } | null; next(k: string, all: string[]): string; scene: boolean }
const street = (): Peek => w.__g.street as unknown as Peek;

/** Puts the car on the lane beside a place at the kerb, `back` metres before it. */
function beside(at: { x: number; z: number; nx: number; nz: number; tx: number; tz: number }, back: number): void {
  const g = w.__g, x = at.x - at.nx * 0.5 - at.tx * back, z = at.z - at.nz * 0.5 - at.tz * back;
  g.traffic.hideNear(x, z, 60); g.car.place(x, z, Math.atan2(at.tx, at.tz)); g.refreshCar();
}
/** The nth passenger from the kerb to the kerb; `pick` 0 takes the money, 1 does not. */
export async function ride(name: string, n: number, pick = 0, every = 2.4, wide = 300, from = 0): Promise<void> {
  w.__done = false; w.__out = null;
  const g = w.__g, st = street(), log: string[] = [], old = st.next;
  st.next = (k, all) => (k === 't' ? String(n) : old.call(st, k, all));
  f.wide(wide);
  let ok = false;
  // a passenger stands on the way to somewhere: without a job, the farthest shop will do
  for (let i = 0; i < 12 && !ok; i++) {
    if (!g.route || g.route.total < 500 || i > 4) {
      const far = g.city.poisOf('shop').map((p) => ({ p, d: Math.hypot(p.x - g.car.x, p.z - g.car.z) })).sort((a, b) => b.d - a.d)[i % 5].p;
      g.jobs.setDetour({ x: far.x, z: far.z, front: far.front, label: 'test', r: 13 }); await q.run(1);
    }
    ok = g.street.start('ride'); if (!ok) await q.run(0.5);
  }
  st.next = old;
  if (!ok) { w.__out = 'no place'; w.__done = true; return; }
  const at = st.fare!.at, money = save().courier.money;
  beside(at, 24); await q.run(1.2); f.snap('waits');
  beside(at, 5); await q.run(1.6); f.snap('beside');
  let t = 0, pics = 2, last = '';
  if (!q.press('ride' + n)) { w.__out = { no: q.see() }; w.__done = true; return; }
  while (t < 75 && st.fare) {
    await q.run(0.2); t += 0.2;
    const el = [...document.querySelectorAll<HTMLElement>('.talk')].find((e) => !e.hidden && e.querySelector('.talk-text')?.textContent), say = el?.querySelector('.talk-text')?.textContent ?? '';
    if (say && say !== last) { last = say; log.push(`${t.toFixed(1)} ${say}`); if (pics < 26 && log.length > from) { await q.run(0.5); t += 0.5; f.snap(`${t.toFixed(0)} s ${say.slice(0, 30)}`); pics++; } }
    const opt = [...(el?.querySelectorAll<HTMLElement>('.talk-opt') ?? [])];
    if (opt.length > 1) { const b = opt[pick]; log.push('> ' + b.textContent); b.click(); await new Promise((r) => setTimeout(r, 60)); }
    if (pics < 26 && t / every >= pics) { f.snap(`${t.toFixed(0)} s`); pics++; }
    // the ride is over when the talk is: on to the place where he gets out
    if (st.fare?.phase === 'riding' && st.fare.drop && log.length >= (n === 2 ? 7 : 6) && t > 12 && !st.scene && !document.querySelector('.talk.low:not([hidden])')) { const d = st.fare.drop; g.traffic.hideNear(d.x, d.z, 60); g.car.place(d.x, d.z, g.car.heading); g.refreshCar(); await q.run(0.6); }
  }
  await q.run(1.5);
  await f.send(name, 5);
  w.__out = { t, log, paid: save().courier.money - money, see: q.see() }; w.__done = true;
}
