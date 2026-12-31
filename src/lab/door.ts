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
export async function knock(kind: 'makeExpress' | 'makeRoute' = 'makeExpress', mood?: string, until?: () => boolean, fit?: (o: any) => boolean): Promise<unknown> {
  const g = await q.go(), J = (g as any).jobs, sim = (window as any).__sim;
  g.calls.plan.length = 0; g.street.plan.length = 0;
  let o = J[kind]();
  for (let i = 0; i < 400 && (o?.locked || (kind === 'makeExpress' && !o.parcels[0].home) || (fit && !fit(o))); i++) o = J[kind]();
  if (mood) for (const p of o.parcels) { p.mood = mood; p.home = true; p.kind = p.kind === 'door' ? p.kind : 'plain'; }
  J.accept(o); await q.run(0.5);
  for (let i = 0; i < 400 && J.job; i++) {
    if (until?.() || (J.job?.phase === 'walkDrop' && J.guest && J.npc.group.visible)) break;
    await q.run(0.2);
    if ((g as any).blocking && buttons().length) { buttons()[0].click(); await nap(120); continue; }
    if (J.flow) continue;
    if (g.mode === 'drive' && (J.job?.phase === 'toPickup' || J.job?.phase === 'toDrop')) { if (!(g as any).atTarget()) sim.toTarget(); g.car.v = 0; await q.run(0.3); if (J.job.phase === 'toDrop' && (g as any).blocking) continue; act(); continue; }
    if (g.mode === 'foot') { await walk(); if (until?.()) break; if (!act() && !J.door && Math.hypot(g.foot.x - g.car.x, g.foot.z - g.car.z) < 3.2) q.press('in'); }
  }
  return { guest: !!J.guest, phase: J.job?.phase, see: q.see() };
}

/** The car gives up the ghost with a parcel on board and the police behind: out, run, hand it over. */
export async function rescue(name: string, hunted = true): Promise<unknown> {
  await knock('makeExpress', undefined, () => { const g = G(); return g.jobs.job?.phase === 'toDrop' && g.mode === 'drive'; });
  const g = G(), f = await import('./film'), log: string[] = [], money = (): number => JSON.parse(localStorage['tezbor.simulator.v1']).courier.money, m0 = money(), job = g.jobs.job, pay = job.offer.price;
  f.wide(230);
  const s = city(g);
  g.traffic.hideNear(s.x, s.z, 60); g.car.place(s.x, s.z, s.h); g.refreshCar(); await q.run(0.5);
  if (hunted) { const C = g.services.chase; C.report('c.v.ram', 'police', true); await q.run(40, () => C.w?.phase === 'window'); C.flee(); if (C.w) C.w.stars = 2; }
  await q.run(1);
  g.damage = 99; g.crash({ impact: 6, lx: 0, lz: 2, dx: 0, dz: -1, px: g.car.x, pz: g.car.z, nx: 0, nz: 1 }, null);
  let last = '', pics = 0, saved = false;
  for (let i = 0; i < 260; i++) {
    await q.run(0.2);
    // nobody lays hands on him in this test
    for (const u of g.services.units) for (const c of u.crew) if (Math.hypot(c.x - g.foot.x, c.z - g.foot.z) < 6) { c.x += 12; c.z += 12; }
    const see = q.see() as any, acts = see.acts.join(' | '), line = `${g.mode} [${acts}] ${see.alert} ${g.hud.hintText ?? ''}`;
    if (line !== last) { last = line; log.push(`${(i / 5).toFixed(1)} ${line}`); if (pics++ < 14) f.snap(`${(i / 5).toFixed(0)} s ${acts.slice(0, 30)}`); }
    if (see.toasts.length) log.push('  t: ' + see.toasts.slice(-1));
    const sheet = document.querySelector('.sheet');
    if (g.blocking && sheet) { const b = buttons(); log.push('  SHEET ' + sheet.textContent!.slice(0, 160)); f.snap('sheet'); b[0]?.click(); await nap(200); continue; }
    if (g.mode === 'drive' && g.wreck.dead) { q.press('wrOut') || q.press('out'); continue; }
    if (g.mode !== 'foot') { if (saved && !g.wreck.away) break; continue; }
    const r = g.wreck.run;
    if (!g.foot.loaded && !r?.safe) { if (!q.press('wrGrab')) for (const a of ['wrTake', 'grab', 'wrBox']) if (q.press(a)) break; }
    if (r?.safe) { saved = true; q.press('wrRide') || q.press('wrVan') || q.press('ride'); }
    if (r && g.foot.loaded) { const dx = r.to.x - g.foot.x, dz = r.to.z - g.foot.z, d = Math.hypot(dx, dz); if (d > 1.5) { const k = Math.min(d - 1, 1.3) / d; g.foot.x += dx * k; g.foot.z += dz * k; } }
  }
  await q.run(4);
  await f.send(name, 6);
  return { log: log.filter((l, i) => l !== log[i - 1]).slice(0, 60), pay, got: money() - m0, job: !!g.jobs.job, see: q.see() };
}
function city(g: any): { x: number; z: number; h: number } {
  const p = { x: 0, z: 0, tx: 0, tz: 0 }, s = g.city.segs.filter((e: any) => e.open && e.road.cls <= 1 && e.len > 160)[3];
  g.city.pose(s, s.len / 2, p);
  return { x: p.x - p.tz * 2.4, z: p.z + p.tx * 2.4, h: Math.atan2(p.tx, p.tz) };
}
