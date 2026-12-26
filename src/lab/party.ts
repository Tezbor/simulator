// Test bench for the wedding houses and the party in them (dev only).
import * as q from './quick';

interface W { g: any; out: unknown[] }
export const st: W = { g: null, out: [] };
/** In front of hall `i`; `clock` minutes since midnight. */
export async function hall(i = 0, clock = 600, off = -3): Promise<any> {
  const g = (await q.go()) as any; st.g = g;
  g.street.plan.length = 0; g.calls.plan.length = 0; g.jobs.rest = true;
  const p = g.city.poisOf('hall')[i], f = p.front;
  g.clock = clock; g.setTarget(null);
  g.car.place(f.cx + f.dx * off, f.cz + f.dz * off, Math.atan2(f.dx, f.dz)); g.refreshCar(); g.camYaw = g.car.heading;
  await q.run(3);
  return g;
}
/** A fixed camera in the frame of the place: along the street, towards the house, height. */
export function eye(u: number, v: number, y: number, tu: number, tv: number, ty: number, fov = 55): void {
  const g = st.g, T = g.street.toy, e = T.spot(u, v), p = T.spot(tu, tv);
  g.camScene = () => { const c = g.world.camera; c.position.set(e.x, y, e.z); c.fov = fov; c.updateProjectionMatrix(); c.lookAt(p.x, ty, p.z); };
}
/** Straight into the party of hall `i`. */
export async function inside(i = 0, clock = 760): Promise<any> { const g = await hall(i, clock); q.press('toy'); await q.run(4.5); return g; }
/** What can be done: labels of the hall. */
export const labels = (): string[] => [...document.querySelectorAll<HTMLElement>('.stage-ui .hot')].map((e) => e.textContent ?? '');
export function tap(part: string): boolean { const e = [...document.querySelectorAll<HTMLElement>('.stage-ui .hot')].find((x) => x.textContent?.includes(part)); e?.click(); return !!e; }
/** Runs on, answers with these numbers one after another, and keeps what was said. */
export async function talk(answers: number[], max = 60, stop?: () => boolean): Promise<string[]> {
  const g = st.g, heard: string[] = []; let last = '', t = 0;
  while (t < max && !stop?.()) {
    await q.run(0.5); t += 0.5;
    const who = document.querySelector('.talk:not([hidden]) .talk-who')?.textContent ?? '', txt = document.querySelector('.talk:not([hidden]) .talk-text')?.textContent ?? '';
    if (txt && who + txt !== last) { last = who + txt; heard.push(who + ': ' + txt); }
    const o = [...document.querySelectorAll<HTMLElement>('.talk:not([hidden]) .talk-opts button')];
    if (o.length) { const n = answers.shift() ?? 0; heard.push('> ' + (o[n] ?? o[0]).textContent); (o[n] ?? o[0]).click(); await q.run(0.3); } else if (g.stage?.free && !g.stage.talk.on && t > 2 && labels().length) break;
  }
  return heard;
}

/** Everybody else out of the hall, and these moves in a row before a plain wall: how do they look at beat `b`? */
export async function row(moves: string[], b: number, look?: any): Promise<void> {
  const g = st.g, s = g.stage, P = window as any;
  s.free = false; s.offer([]);
  if (!P.__row) { P.__row = moves.map((_m, i) => s.add('', look?.[i] ?? g.me, (i - (moves.length - 1) / 2) * 1.55, 2.4, 0, 'dance')); }
  for (const a of s.actors) a.p.group.visible = P.__row.includes(a);
  s.eyes = () => { s.camera.position.set(0, 1.5, 2.4 + 6.4); s.camera.lookAt(0, 1.0, 2.4); s.zoom(1); for (const a of s.actors) a.p.group.visible = P.__row.includes(a); };
  P.__row.forEach((a: any, i: number) => { a.p.move = moves[i]; a.pose = 'dance'; });
  for (let i = 0; i < 14; i++) { P.__row.forEach((a: any) => { a.p.beat = b - (13 - i) * 0.06; }); s.kit.moving.length = 0; g.step(1 / 30); }
  g.draw();
}
/** Goes to each of these labels in turn, answers, and writes down what was said; also what is on screen when nobody talks. */
export async function tour(list: [string, number[]][], max = 50): Promise<Record<string, string[]>> {
  const g = st.g, out: Record<string, string[]> = {}; (window as any).__tour = out;
  for (const [name, answers] of list) {
    const heard: string[] = (out[name] = []); let last = '', began = false;
    if (!tap(name)) { heard.push('NOT THERE'); continue; }
    for (let t = 0; t < max; t += 0.4) {
      await q.run(0.4); if ((window as any).__slow) await new Promise((r) => setTimeout(r, (window as any).__slow));
      const box = document.querySelector('.talk:not([hidden]):not(.bare)'), who = box?.querySelector('.talk-who')?.textContent ?? '', txt = box?.querySelector('.talk-text')?.textContent ?? '';
      if (txt && who + txt !== last) { last = who + txt; heard.push(who + ': ' + txt); }
      const k = document.querySelector('.karaoke:not([hidden])')?.textContent ?? ''; if (k && k !== last) { last = k; heard.push(k); }
      const o = [...document.querySelectorAll<HTMLElement>('.talk:not([hidden]) .talk-opts button')], stop = o.length === 1 && /Yetar/.test(o[0].textContent ?? '');
      if (o.length && !stop) { const n = Math.min(answers.shift() ?? 0, o.length - 1); heard.push('> ' + o.map((e) => e.textContent).join(' | ') + ' => ' + o[n].textContent); o[n].click(); continue; }
      const w = document.querySelector('.whl'); if (w) { const p = w.querySelectorAll<SVGElement>('.whl-p')[answers.shift() ?? 0]; heard.push('wheel: ' + p.textContent); p.dispatchEvent(new MouseEvent('click', { bubbles: true })); continue; }
      const tug = document.querySelector<HTMLElement>('.tug-go');
      if (tug) { if (heard[heard.length - 1] !== 'tug') heard.push('tug'); const n = (window as any).__weak ? 1 : 4; for (let i = 0; i < n; i++) tug.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); continue; }
      const sheet = document.querySelector<HTMLElement>('.sheet-wrap:not(.out) .sheet');
      if (sheet) { heard.push('SHEET ' + sheet.textContent?.slice(0, 260)); if ((window as any).__halt) return out; sheet.querySelector<HTMLElement>('.icon-btn')?.click(); await new Promise((r) => setTimeout(r, 300)); }
      if (!labels().length) began = true; else if (began && g.stage?.free) break;
    }
    heard.push("toasts: " + ((q.see() as any).toasts ?? []).join(" / "));
  }
  out.done = ['yes']; return out;
}
/** On foot on a pavement where people walk, near the big square; everything planned for the day is off. */
export async function street(clock = 700): Promise<any> {
  const g = (await q.go()) as any; st.g = g;
  g.street.plan.length = 0; g.calls.plan.length = 0; g.jobs.rest = true; g.clock = clock; g.setTarget(null);
  await q.run(2);
  // where most people are about
  let best = g.city.home, most = -1;
  for (const p of g.city.pois) { if (!['shop', 'choyxona', 'depo', 'hub'].includes(p.type)) continue; const n = g.city.locate(p.x, p.z).seg?.road.cls ?? 9; if (n > most && n < 3) { most = n; best = p; } }
  const f = best.front; g.car.place(f.cx + f.dx * -2, f.cz + f.dz * -2, Math.atan2(f.dx, f.dz)); g.refreshCar(); g.camYaw = g.car.heading;
  await q.run(4); g.car.v = 0; q.press('out'); await q.run(2.5);
  return g;
}
(window as any).__pt = { st, hall, eye, inside, labels, tap, talk, tour, row, street, q };
