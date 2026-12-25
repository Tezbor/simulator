// Test bench for one delivery: the job is taken, the car jumps from stop to stop, he walks up to the door and knocks.
import type { Game } from '../courier/game';
import * as q from './quick';

/* eslint-disable @typescript-eslint/no-explicit-any */
const G = (): any => (window as unknown as { __g: Game }).__g;
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const buttons = (): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>('.sheet .btn, .sheet button')].filter((x) => !x.disabled && x.offsetParent);

async function walk(max = 200): Promise<void> {
  const g = G(), J = g.jobs;
  for (let i = 0; i < max; i++) {
    const to = J.door ?? g.car, f = g.foot, dx = to.x - f.x, dz = to.z - f.z, d = Math.hypot(dx, dz);
    if (d > 1.7) { const s = Math.min(d - 1.6, 0.5); f.x += (dx / d) * s; f.z += (dz / d) * s; f.yaw = f.heading = Math.atan2(dx, dz); }
    await q.run(0.2);
    const a: any[] = []; J.actions(a);
    if (a.length || g.blocking || J.flow) return;
  }
}
const act = (): boolean => { const a: any[] = []; G().jobs.actions(a); a[0]?.run(); return a.length > 0; };

/** Up to the moment somebody has opened the door. `mood` 'rude', 'plain'… for the one who does. */
export async function knock(kind: 'makeExpress' | 'makeRoute' = 'makeExpress', mood?: string): Promise<unknown> {
  const g = await q.go(), J = (g as any).jobs, sim = (window as any).__sim;
  g.calls.plan.length = 0; g.street.plan.length = 0;
  let o = J[kind]();
  for (let i = 0; i < 40 && (o?.locked || (kind === 'makeExpress' && !o.parcels[0].home)); i++) o = J[kind]();
  if (mood) for (const p of o.parcels) { p.mood = mood; p.home = true; p.kind = p.kind === 'door' ? p.kind : 'plain'; }
  J.accept(o); await q.run(0.5);
  for (let i = 0; i < 400 && J.job; i++) {
    if (J.job?.phase === 'walkDrop' && J.guest && J.npc.group.visible) break;
    await q.run(0.2);
    if ((g as any).blocking && buttons().length) { buttons()[0].click(); await nap(120); continue; }
    if (J.flow) continue;
    if (g.mode === 'drive' && (J.job?.phase === 'toPickup' || J.job?.phase === 'toDrop')) { if (!(g as any).atTarget()) sim.toTarget(); g.car.v = 0; await q.run(0.3); if (J.job.phase === 'toDrop' && (g as any).blocking) continue; act(); continue; }
    if (g.mode === 'foot') { await walk(); if (!act() && !J.door && Math.hypot(g.foot.x - g.car.x, g.foot.z - g.car.z) < 3.2) q.press('in'); }
  }
  return { guest: !!J.guest, phase: J.job?.phase, see: q.see() };
}
