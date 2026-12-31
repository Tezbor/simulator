// Test bench for the doors: any story, with any answers, without the drive there.
import { Talk } from '../talk/talk';
import type { Game } from '../courier/game';
import { save } from '../shared/store';
import * as q from './quick';

/* eslint-disable @typescript-eslint/no-explicit-any */
const G = (): any => (window as unknown as { __g: Game }).__g;
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const said: string[] = [];
const say0 = Talk.prototype.say;
Talk.prototype.say = function (...ids: string[]) { said.push(...ids); return say0.apply(this, ids); };

let started = false;
export async function start(): Promise<Game> {
  if (!started) { started = true; const g = await q.go(); g.calls['plan' as never] && ((g.calls as any).plan.length = 0); (g.street as any).plan.length = 0; (g.jobs as any).rest = true; }
  return G();
}

/** Stands at the door with the parcel in his arms, ready to knock. */
export async function at(role: string, tale: string | null, kind = 'plain', extra: Record<string, unknown> = {}): Promise<any> {
  const g = await start() as any, J = g.jobs, sim = (window as any).__sim;
  // whatever is left over from the last door
  g.waits.length = 0; g.throwing.clear();
  for (const e of document.querySelectorAll('.talk, .sheet-back, .sheet')) e.remove();
  g.blocking = 0;
  if (J.job) { J.flow = false; J.endJob(false); }
  J.after.length = 0;
  if (g.foot.active) g.foot.leave(true);
  if (g.mode !== 'drive') g.setMode('drive');
  save().courier.tutorialDone = true;
  let o = null;
  for (let i = 0; i < 60 && (!o || o.locked || o.parcels[0].depo); i++) o = J.makeExpress();
  const p = o.parcels[0];
  Object.assign(p, { role, tale, kind, female: role === 'dq' || role === 'dx', home: true, name: { dy: 'Jasur', da: 'Rustam aka', dq: 'Malika', dx: 'Karomat xola' }[role] }, extra);
  J.accept(o);
  J.job.phase = 'toDrop'; J.sync();
  sim.toTarget(); g.car.v = 0; g.traffic.hideNear(g.car.x, g.car.z, 40);
  await q.run(0.3, undefined, 1 / 30);
  J.job.deadline = g.time + 600;
  void J.parked();
  for (let i = 0; i < 40 && !J.door; i++) { (document.querySelector('.sheet .btn-go') as HTMLElement | null)?.click(); await nap(60); await q.run(0.1, undefined, 1 / 20); }
  await q.run(0.2, undefined, 1 / 30);
  return p;
}
export function stand(away = 1.2): void {
  const g = G(), d = g.jobs.door, n = g.jobs.npc, a = n ? n.group.rotation.y : 0, k = away - 0;
  g.foot.put(d.x + Math.sin(a) * k, d.z + Math.cos(a) * k, a + Math.PI);
}

/** One after the other: [who, story, kind, answers]. The result is in __out. */
export async function all(list: [string, string | null, string, number[], Record<string, unknown>?][]): Promise<void> {
  const out: unknown[] = ((window as any).__out = []);
  for (const [r, t, k, a, x] of list) {
    try { await at(r, t, k, x); stand(); const v = (await play([...a])) as any; out.push(`${t} ${r}: ${v.said} | ${v.log.map((s: string) => s.replace(/^.*→ /, '→ ')).filter((s: string, i: number, l: string[]) => s !== l[i - 1]).join('; ')} | ${v.sec}s money ${v.money} star ${v.star} rel ${v.rel} ${v.phase} ${v.idx} | ${v.toasts.join(' / ')}`); } catch (e) { out.push(`${t} ${r}: ${(e as Error).stack}`); }
  }
  out.push('END');
}

const opts = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.talk .talk-opt')];
/** Knocks and plays it to the end; `answers`: which button each time (the first when they run out). */
export async function play(answers: number[] = [], max = 90, stopAt?: () => boolean): Promise<unknown> {
  const g = G(), J = g.jobs, log: string[] = [], c = save().courier, was = { money: c.money, stars: c.stars, rated: c.rated, rel: c.reliability };
  said.length = 0;
  const t0 = g.time, toasts = new Set<string>();
  void J.atDoor();
  for (let i = 0; i < max * 5; i++) {
    await q.run(0.2, undefined, 1 / 20);
    for (const e of document.querySelectorAll('.toast')) toasts.add(e.textContent ?? '');
    if (stopAt?.()) break;
    const b = opts();
    if (b.length) { const n = answers.length ? answers.shift()! : 0; log.push('[' + b.map((x) => x.textContent).join(' | ') + '] → ' + (b[n] ?? b[0]).textContent); (b[n] ?? b[0]).click(); await nap(10); continue; }
    const s = [...document.querySelectorAll<HTMLButtonElement>('.sheet .btn')].filter((x) => x.offsetParent && !x.disabled);
    if (s.length) { log.push('sheet: ' + (document.querySelector('.sheet')?.textContent ?? '').slice(0, 90)); s[0].click(); await nap(120); continue; }
    if (!J.flow && !g.throwing.on && !g.throwing.box) break;
  }
  const rest = g.time - t0;
  await q.run(4, undefined, 1 / 20);
  for (const e of document.querySelectorAll('.toast')) toasts.add(e.textContent ?? '');
  return { said: said.join(' '), log, sec: Math.round(rest), money: c.money - was.money, star: c.rated - was.rated ? Math.round(c.stars - was.stars) : null, rel: +(c.reliability - was.rel).toFixed(1), phase: J.job?.phase ?? null, idx: J.job?.idx, toasts: [...toasts].slice(-6) };
}

/** A parcel through the air from `away` metres; let go when it would fly `more` metres too far. */
export async function toss(role: string, away: number, more = 0, look = false): Promise<unknown> {
  const p = await at(role, null), g = G(), T = g.throwing, c = save().courier, w = { money: c.money, rated: c.rated, stars: c.stars, caught: c.caught };
  stand(away);
  await q.run(0.3, undefined, 1 / 30);
  const can = T.can;
  T.begin();
  await q.run(1.4, undefined, 1 / 60);
  const d = (): number => { const n = g.jobs.npc.group.position; return Math.hypot(n.x - g.foot.x, n.z - g.foot.z); };
  if (look) { await q.run(3, () => Math.abs(T.far - d() + 0.35 - more) < 0.12, 1 / 60); return { can, far: T.far, d: d() }; }
  await q.run(6, () => Math.abs(T.far - d() + 0.35 - more) < 0.12, 1 / 60);
  const far = T.far;
  T.release();
  const toasts = new Set<string>();
  for (let i = 0; i < 40; i++) { await q.run(0.2, undefined, 1 / 60); for (const e of document.querySelectorAll('.toast')) toasts.add(e.textContent ?? ''); }
  return { can, d: +d().toFixed(1), far: +far.toFixed(1), money: c.money - w.money, caught: c.caught - w.caught, rated: +(c.rated - w.rated).toFixed(1), hurt: p.hurt, phase: g.jobs.job?.phase, box: !!g.brawl.box, acts: q.see().acts, grab: g.brawl.box ? [+Math.hypot(g.brawl.box.x - g.foot.x, g.brawl.box.z - g.foot.z).toFixed(1), +Math.hypot(g.brawl.box.x - g.jobs.home.x, g.brawl.box.z - g.jobs.home.z).toFixed(1)] : null, toasts: [...toasts] };
}
