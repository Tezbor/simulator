// Test bench for the police station: a chase that ends badly, the talk with the captain and the phones that ring afterwards.
import type { Game } from '../courier/game';
import { save } from '../shared/store';
import * as q from './quick';
import * as f from './film';

/* eslint-disable @typescript-eslint/no-explicit-any */
interface W { __out: unknown; __done: boolean; __g: Game }
const w = window as unknown as W;

/** `picks` are the answers in turn; `been` how often he has been there before; `exam` the other way in: the third report of a day. */
export async function arrest(name: string, picks = [0, 0], o: { stars?: number; been?: number; exam?: boolean; wide?: number; sec?: number; every?: number } = {}): Promise<void> {
  w.__done = false; w.__out = null;
  const g = w.__g, a = g as any, log: string[] = [], s = save().courier, money = s.money;
  if (o.been !== undefined) s.station = o.been;
  if (o.exam) a.station.due = 0.1;
  else {
    const C = a.services.chase;
    C.report('c.v.ram', 'police', true);
    await q.run(40, () => C.w?.phase === 'window');
    C.flee(); if (C.w) C.w.stars = o.stars ?? 5;
    log.push('stars ' + C.stars);
  }
  f.wide(o.wide ?? 300);
  let t = 0, pics = 0, last = '', n = 0, calls = 0;
  while (t < (o.sec ?? 110)) {
    await q.run(0.2); t += 0.2;
    const el = [...document.querySelectorAll<HTMLElement>('.talk')].find((e) => !e.hidden && e.querySelector('.talk-text')?.textContent), say = el?.querySelector('.talk-text')?.textContent ?? '';
    if (say && say !== last) { last = say; log.push(`${t.toFixed(1)} ${say}`); if (pics < 28) { await q.run(0.4); t += 0.4; f.snap(`${t.toFixed(0)} s ${say.slice(0, 30)}`); pics++; } }
    const opt = [...(el?.querySelectorAll<HTMLElement>('.talk-opt') ?? [])];
    if (opt.length > 1) { const b = opt[Math.min(opt.length - 1, picks[n++] ?? 0)]; log.push('> ' + b.textContent); b.click(); await new Promise((r) => setTimeout(r, 60)); }
    const yes = document.querySelector<HTMLElement>('.call-yes');
    if (yes) { calls++; log.push(`${t.toFixed(1)} CALL ${document.querySelector('.call-name')?.textContent}`); yes.click(); await new Promise((r) => setTimeout(r, 60)); }
    if (a.blocking && document.querySelector('.sheet .btn')) { const b = document.querySelector<HTMLElement>('.sheet .btn')!; log.push('SHEET ' + document.querySelector('.sheet')!.textContent!.slice(0, 120) + ' > ' + b.textContent); b.click(); await new Promise((r) => setTimeout(r, 200)); }
    if (n >= 2 && g.mode === 'drive' && !a.calls.on && !a.wreck.away && t > 40 && calls > 1) break;
  }
  await f.send(name, 5);
  w.__out = { t: Math.round(t), log, calls, paid: save().courier.money - money, see: q.see() }; w.__done = true;
}
