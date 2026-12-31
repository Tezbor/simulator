// Test bench for the blocks of flats: `gate()` brings a parcel to the entrance, `up()` carries it to the door by itself.
import type { Game } from '../courier/game';
import type { Flat } from '../courier/flats';
import { numberOf } from '../life/podyezd';
import { knock } from './door';
import * as q from './quick';

/* eslint-disable @typescript-eslint/no-explicit-any */
const G = (): any => (window as unknown as { __g: Game }).__g;
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const acts = (): any[] => { const a: any[] = []; G().jobs.actions(a); return a; };
const hot = (re: RegExp): HTMLButtonElement | undefined => [...document.querySelectorAll<HTMLButtonElement>('.hot')].find((b) => re.test(b.textContent ?? ''));

export async function gate(want: Partial<Flat> & { role?: string; kind?: string } = {}): Promise<unknown> {
  await knock('makeExpress', undefined, () => !!window.__g && acts().some((a) => a.id === 'doorup'), (o) => !!o?.parcels[0].flat);
  const p = G().jobs.job.offer.parcels[0], f = Object.assign(p.flat, want) as Flat;
  f.floors = Math.max(f.floors, f.floor);
  if (f.lift && f.door === 2) f.door = 1;
  f.no = numberOf({ first: f.first, lift: f.lift > 0 }, f.floor - 1, f.door);
  if (want.role) p.role = want.role;
  if (want.kind) p.kind = want.kind;
  return { flat: p.flat, role: p.role, kind: p.kind, name: p.name, acts: acts().map((a) => a.label) };
}
declare global { interface Window { __g?: unknown } }

/** All the way up and to the right bell; `end`: which way down, 'slide' or 'walk'; null stops at the thanks. */
export async function up(end: 'slide' | 'walk' | null = 'walk', shot?: (name: string) => Promise<void>): Promise<unknown> {
  const g = G(), t0 = g.time, m0 = g.st.earned ?? 0, money = () => (JSON.parse(localStorage.getItem('tezbor.simulator.v1') ?? '{}').courier?.money ?? 0), was = money(), out: string[] = [];
  acts().find((a) => a.id === 'doorup')?.run();
  let last = '';
  for (let i = 0; i < 1500; i++) {
    await q.run(0.1);
    const s = g.stage;
    if (!s && i > 30) break;
    const lab = [...document.querySelectorAll('.hot')].map((b) => b.textContent).join(' | ');
    if (lab !== last) { last = lab; out.push(`${(g.time - t0).toFixed(1)} s: ${lab}`); if (shot) await shot(lab); }
    const sheet = [...document.querySelectorAll<HTMLButtonElement>('.sheet .btn')].filter((b) => !b.disabled && b.offsetParent);
    if (g.blocking && sheet.length) { sheet[0].click(); await nap(80); continue; }
    if (!s?.free || s.busy) continue;
    if (hot(/▼/)) { if (end === null) break; (end === 'slide' ? hot(/sirpan|перил|rail/i) : hot(/▼/))?.click(); await q.run(0.3); continue; }
    const f = g.jobs.job?.offer.parcels[g.jobs.job.idx].flat, right = hot(new RegExp('(^|\\D)' + f?.no + '(\\D|$)'));
    (f?.lift === 1 && hot(/Lift|Лифт/) ? hot(/Lift|Лифт/) : hot(/▲/) ?? right)?.click();
    await q.run(0.2);
  }
  await q.run(5);
  return { sec: +(g.time - t0).toFixed(1), steps: out, phase: g.jobs.job?.phase, mode: g.mode, money: money() - was, m0, see: q.see() };
}
