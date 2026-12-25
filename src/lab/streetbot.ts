/* eslint-disable @typescript-eslint/no-explicit-any */
// Development only: plays the scenes in the street without anybody at the wheel.
// const s = await import('/src/lab/streetbot.ts'); await s.ready(); await s.scene('check'); await s.go(5);
import { pilot } from './bot';

const sim = (): any => (window as any).__sim;
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Starts a shift with nothing planned and nobody offering work. */
export async function ready(): Promise<void> {
  for (let i = 0; i < 120 && !sim(); i++) await rest(250);
  const g = sim().g;
  if (g.mode === 'menu') [...document.querySelectorAll('button')].find((b) => /Smenani boshlash|Начать смену|Start/.test(b.textContent ?? ''))?.click();
  await rest(300);
  quiet();
}
export function quiet(): void {
  const g = sim().g;
  g.jobs.closeCard?.(); g.jobs.offer = null; g.jobs.nextT = 1e9; g.street.plan.length = 0; g.street.jayT = 1e9;
}

/** What has been said since the last call, and by whom. */
export const heard: string[] = [];
let lastLine = '';
function listen(): void {
  for (const el of document.querySelectorAll('.talk')) {
    if ((el as HTMLElement).hidden) continue;
    const s = el.querySelector('.talk-who')?.textContent + ': ' + el.querySelector('.talk-text')?.textContent;
    if (s !== lastLine) { lastLine = s; heard.push(s); }
  }
}

/** Runs the game for `sec` seconds of its own time, or until `stop` says so. Presses answer `pick` when asked. */
export async function go(sec: number, stop?: (g: any) => unknown, pick = 0): Promise<number> {
  const g = sim().g;
  let t = 0;
  while (t < sec) {
    for (let i = 0; i < 3; i++) { g.step(1 / 30); t += 1 / 30; }
    await rest(3);
    listen();
    if (stop?.(g)) break;
    const opts = [...document.querySelectorAll('.talk-opt')] as HTMLElement[];
    if (opts.length && pick >= 0) { opts[Math.min(pick, opts.length - 1)].click(); await rest(20); }
  }
  g.draw();
  return +t.toFixed(1);
}

/** Drives on until the car stands at the target. */
export async function arrive(sec = 90): Promise<number> {
  const g = sim().g;
  pedals(false);
  const t = await go(sec, () => g.route && g.route.total < 16);
  pedals(true);
  return t + await go(6, () => g.street.scene || g.car.kmh < 0.5);
}

/** Drives towards the furthest Depo+ point so that there is a way ahead. */
export async function drive(sec = 5): Promise<void> {
  const g = sim().g, c = g.car;
  const far = g.city.pois.filter((p: any) => p.type === 'depo').sort((a: any, b: any) => Math.hypot(b.x - c.x, b.z - c.z) - Math.hypot(a.x - c.x, a.z - c.z))[0];
  g.jobs.setDetour({ x: far.x, z: far.z, front: far.front, label: 'test', r: 9 });
  pilot(g);
  await go(sec);
}

const pedals = (brake: boolean): void => {
  const g = sim().g;
  if (!brake) { pilot(g); return; }
  g.input.update = () => { const i = g.input.drive; i.throttle = 0; i.steer = 0; i.brake = g.car.v > 0.3 ? 1 : 0; };
};

/** Brings a scene to the moment people start to talk. */
export async function scene(what: 'check' | 'ride' | 'wc' | 'wash', n?: number): Promise<unknown> {
  const g = sim().g, st = g.street;
  heard.length = 0;
  if (what === 'wash') { const p = g.city.poisOf('wash')[0]; sim().tp(p.x, p.z, Math.atan2(p.front.dx, p.front.dz)); g.car.v = 0; await go(0.4); const a: any[] = []; st.actions(a); a[0]?.run(); return a.length; }
  await drive(4);
  if (what === 'wc') {
    g.jobs.detour = null;
    st.start('wc');
    await go(12, () => document.querySelector('.hojat-row'));
    (document.querySelector('.hojat-row') as HTMLElement)?.click();
    await rest(50);
    return st.rush;
  }
  let ok = false;
  for (let i = 0; i < 40 && !ok; i++) { ok = st.start(what); if (!ok) await go(2); }
  if (!ok) return 'no place';
  if (n) (what === 'check' ? st.post : st.fare).n = n;
  const at = () => (what === 'check' ? st.post : st.fare)?.at;
  await go(60, () => { const q = at(); return q && Math.hypot(q.x - g.car.x, q.z - g.car.z) < 21; });
  pedals(true);
  await go(6, () => g.car.kmh < 2);
  if (what === 'ride') { const a: any[] = []; st.actions(a); a[0]?.run(); }
  pedals(false);
  await go(1, () => st.scene);
  return { scene: st.scene, d: Math.round(Math.hypot(at()?.x - g.car.x, at()?.z - g.car.z)) };
}

/** Opens the teahouse at noon, whatever the clock says. */
export async function lunchTime(): Promise<void> {
  heard.length = 0;
  const g = sim().g, { lunch } = await import('../courier/lunch');
  void lunch(g);
  await go(1.2);
}
