// Test bench for odds and ends that have no bench of their own: an own pin, the horn's answers, the codes that last a shift, the
// pause, the end of a day, a business of one's own. Each returns what happened, in words.
import { save } from '../shared/store';
import { Talk } from '../talk/talk';
import { typeCheat } from '../shared/cheats';
import * as q from './quick';

/* eslint-disable @typescript-eslint/no-explicit-any */
const G = (): any => (window as any).__g;
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const seen = (s: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(s)].filter((e) => e.getClientRects().length > 0);
export const press = (text: string, sel = 'button'): boolean => { const b = seen(sel).find((e) => e.textContent!.includes(text)); b?.click(); return !!b; };
const words = (sel: string): string[] => seen(sel).map((e) => e.textContent!.trim());
const said = (): string[] => (window as any).__said.splice(0);
const heard: string[] = [], say0 = Talk.prototype.say;
Talk.prototype.say = function (...ids: string[]) { heard.push(...ids); return say0.apply(this, ids); };

export async function quiet(): Promise<any> {
  const g = G(); g.street.plan.length = 0; g.calls.plan.length = 0; g.jobs.rest = true; g.waits.length = 0; g.street.clear();
  return g;
}
/** Own pin: on foot and by car. */
export async function pin(mode: 'foot' | 'drive'): Promise<unknown> {
  const g = await quiet();
  if (mode === 'foot' && g.mode === 'drive') { q.press('out'); await q.run(3); }
  const x = (g.foot.active ? g.foot.x : g.car.x) + 60, z = (g.foot.active ? g.foot.z : g.car.z) + 30;
  g.jobs.setDetour({ x, z, front: null, label: 'pin', r: 20, pin: true });
  await q.run(1);
  const way = g.route && Math.round(g.route.total);
  if (mode === 'foot') { g.foot.x = x + 3; g.foot.z = z; } else { g.car.place(x + 3, z, 0); g.car.v = 5; }
  await q.run(0.6);
  return { mode: g.mode, way, toasts: words('.toast'), over: !g.target?.pin };
}
/** The horn at somebody on the pavement, twice, and at a runner. */
export async function horn(state: 'walk' | 'cross' | 'dart', times = 2): Promise<unknown> {
  const g = await quiet(), out: unknown[] = [];
  if (g.mode !== 'drive') { g.setMode('drive'); await q.run(0.5); }
  said();
  for (let i = 0; i < times; i++) {
    let p = g.peds.list.find((o: any) => o.state === state && o.p.look && !o.busy);
    for (let k = 0; k < 160 && !p; k++) { await q.run(0.5, undefined, 1 / 20); p = g.peds.list.find((o: any) => o.state === state); if (!p && k % 20 === 19) { const s = g.city.poisOf('shop')[(k / 20) | 0]?.front; if (s) g.car.place(s.cx, s.cz, Math.atan2(s.dx, s.dz)); } }
    if (!p) { out.push('nobody ' + state); break; }
    const a = Math.random() * 6.28; g.car.place(p.x - Math.sin(a) * 9, p.z - Math.cos(a) * 9, a); g.car.v = 0;
    await q.run(0.2); g.horn.toot(); await q.run(2.6, undefined, 1 / 30);
    out.push({ state: p.state, look: [p.p.look.female ? 'woman' : 'man', p.p.look.age ?? ''], said: said(), acts: g.acts.map((x: any) => x.id).join(',') });
    await q.run(1.2, undefined, 1 / 30);
  }
  return out;
}
export async function codes(list: string[]): Promise<unknown> {
  const g = await quiet(), out: any = {};
  const speed = async (): Promise<number> => { const p = g.city.poisOf('hub')[0].front; g.car.place(p.cx, p.cz, Math.atan2(p.dx, p.dz)); g.car.v = 0; g.traffic.hideNear(g.car.x, g.car.z, 200); const keep = g.input.update; g.input.update = () => { g.input.drive.throttle = 1; g.input.drive.steer = 0; g.input.drive.brake = 0; }; await q.run(4, undefined, 1 / 30); g.input.update = keep; const v = Math.round(g.car.kmh); g.car.v = 0; return v; };
  if (g.mode !== 'drive') { g.setMode('drive'); await q.run(0.5); }
  out.before = await speed();
  for (const c of list) { const r = typeCheat(c, 'courier', (id) => g.cheat(id)); out[c] = [r.ok, r.say]; }
  out.lucky = { ...g.lucky }; out.after = await speed(); out.damage = g.damage;
  return out;
}
export async function pause(): Promise<unknown> {
  const g = await quiet(), out: any = {};
  void g.askLeave(); await nap(500);
  out.buttons = words('.sheet .btn'); out.stops = g.blocking;
  press('Sozlamalar', '.sheet .btn'); await nap(700); out.setup = words('.setup button, .setup .set-row').slice(0, 12);
  return out;
}
export async function dayEnd(): Promise<unknown> { const g = G(); g.st.delivered = g.st.delivered || 14; g.st.onTime = 12; g.st.jobs = 860_000; g.st.tips = 45_000; g.endShift(); await nap(1200); return { mode: g.mode, text: seen('.sum').map((e) => e.innerText)[0] }; }
/** Buys a point, waits, takes the till, goes in, repairs, sells. */
export async function business(): Promise<unknown> {
  const g = await quiet(), out: any = {}, c = save().courier, tab = (): string => words('.biz-till, .biz-card')[0] ?? 'nothing';
  c.money = 90_000_000; g.hud.setMoney(c.money);
  g.jobs.openPhone('biz'); await nap(500);
  if (!g.biz.own.length) { out.bought = press('Sotib olish'); await nap(500); }
  out.page = tab(); press('Yopish'); for (const b of seen('.sheet .icon-btn')) b.click(); await nap(500);
  const m0 = c.money; g.biz.newsT = 1; await q.run(12, undefined, 1 / 20); out.news = words('.toast'); out.till = Math.round(g.biz.till);
  await q.run(40, undefined, 1 / 20); out.later = Math.round(g.biz.till);
  g.jobs.openPhone('biz'); await nap(400); out.take = press('Kassani olish') || words('.biz-till button'); await nap(300); out.got = c.money - m0;
  for (const b of seen('.sheet .icon-btn')) b.click(); await nap(400);
  const p = g.biz.own[0], s = g.biz.site(p.id).p; p.broken = true;
  g.car.place(s.front.cx, s.front.cz, Math.atan2(s.front.dx, s.front.dz)); g.car.v = 0; g.foot.active && (g.foot.x = s.doorX); await q.run(1);
  out.acts = g.acts.map((a: any) => a.id + ': ' + a.label); if (!q.press('biz') && g.mode === 'drive') { q.press('out'); await q.run(3); g.foot.x = s.doorX; g.foot.z = s.doorZ; await q.run(0.5); out.acts2 = g.acts.map((a: any) => a.id); q.press('biz'); }
  await nap(600); out.inside = [words('.toast'), !!seen('.biz-card.open').length]; const m1 = c.money; out.repair = press('Printer') || press('Tuzat'); await nap(400); out.repaired = [!p.broken, m1 - c.money];
  out.rows = words('.biz-card.open .biz-step, .biz-card.open .btn');
  return out;
}
export async function sell(): Promise<unknown> { const c = save().courier, m = c.money, n = c.biz.length; const ok = press('Sotish'); await nap(700); const ask = words('.sheet').at(-1); press('Sotish', '.sheet .btn-danger'); await nap(500); return { ok, ask, gone: n - c.biz.length, back: c.money - m }; }
/** Stopped by the patrol: he asks for the card and the camera first. */
export async function ask(answers: string[]): Promise<unknown> {
  const g = await quiet(), C = g.services.chase, log: string[] = [], m = save().courier.money;
  if (g.mode !== 'drive') { g.setMode('drive'); await q.run(0.5); }
  heard.length = 0;
  C.report('c.v.belt', 'belt', true); await q.run(60, () => seen('.sheet .btn').length > 1, 1 / 30);
  await nap(500); log.push(words('.sheet .btn').join(' | ')); log.push('asked: ' + press('Guvohnoma', '.sheet .btn'));
  for (let i = 0; i < 260; i++) {
    await q.run(0.25, undefined, 1 / 20);
    const b = seen('.talk .talk-opt'); if (b.length) { const k = Math.min(b.length - 1, +(answers.shift() ?? 0)); log.push(b.map((x, j) => (j === k ? '*' : '') + x.textContent).join(' | ')); b[k].click(); await nap(30); }
    if (!seen('.talk').length && seen('.sheet .btn').length && i > 4) break;
  }
  await nap(300); log.push(words('.sheet .btn').join(' | '), ...words('.toast')); press('Kechirasiz', '.sheet .btn') || seen('.sheet .btn')[0]?.click();
  await q.run(8, () => !C.w, 1 / 30);
  return { log, heard: heard.join(' '), paid: save().courier.money - m, mode: g.mode, over: !C.w };
}
