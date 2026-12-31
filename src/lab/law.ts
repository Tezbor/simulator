// Test bench for the inspectors: one of them stands by the road, and the driver says whatever he is told to.
import { save } from '../shared/store';
import type { Cop } from '../courier/law';
import { Talk } from '../talk/talk';
import type { Game } from '../courier/game';
import * as q from './quick';

/* eslint-disable @typescript-eslint/no-explicit-any */
const G = (): any => (window as unknown as { __g: Game }).__g;
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
let begun = false;
const heard: string[] = [], say0 = Talk.prototype.say;
Talk.prototype.say = function (...ids: string[]) { heard.push(...ids); return say0.apply(this, ids); };

/** The car stands where he wants it, and he walks up. */
export async function stop(who: Cop, fast = false): Promise<any> {
  if (!begun) { begun = true; await q.go(); }
  const g = G(), S = g.street;
  S.plan.length = 0; g.calls.plan.length = 0; g.jobs.rest = true;
  g.waits.length = 0; S.clear(); if (g.mode !== 'drive') g.setMode('drive');
  g.lucky.friend = false; S.used.p = [who];
  for (let i = 0; i < 40 && !S.post; i++) { if (S.setPost()) break; const p = g.city.poisOf('shop')[i % 14], a = p.front; g.car.place(a.cx, a.cz, Math.atan2(a.dx, a.dz)); await q.run(0.1); }
  const p = S.post, at = p.at;
  g.car.place(at.x - at.tx * 10, at.z - at.tz * 10, Math.atan2(at.tx, at.tz)); g.refreshCar(); g.traffic.hideNear(at.x, at.z, 40);
  await q.run(0.4);
  p.fast = fast;
  await q.run(4, () => p.phase === 'talk', 1 / 30);
  return p;
}
/** What he says each time: the end of a line's name (`cam` for lm.cam), the last button when it is not offered. */
export async function talk(answers: string[], max = 120, halt?: () => boolean): Promise<unknown> {
  const g = G(), log: string[] = [], c = save().courier, m = c.money, t0 = g.time, { lineOf } = await import('../talk/talk'), toasts = new Set<string>();
  heard.length = 0;
  for (let i = 0; i < max * 5; i++) {
    await q.run(0.2, undefined, 1 / 20);
    for (const e of document.querySelectorAll('.toast')) toasts.add(e.textContent ?? '');
    if (halt?.()) break;
    const b = [...document.querySelectorAll<HTMLElement>('.talk .talk-opt')];
    if (b.length) { const want = answers.shift(), k = want ? b.findIndex((x) => x.textContent === lineOf('lm.' + want)) : -1, n = k < 0 ? b.length - 1 : k; log.push(b.map((x, j) => (j === n ? '*' : '') + x.textContent).join(' | ')); b[n].click(); await nap(10); continue; }
    if (!g.street.scene && i > 5) break;
  }
  await q.run(0.5, undefined, 1 / 20);
  for (const e of document.querySelectorAll('.toast')) toasts.add(e.textContent ?? '');
  return { heard: heard.join(' '), log, sec: Math.round(g.time - t0), money: c.money - m, toasts: [...toasts].slice(-2), mode: g.mode };
}
