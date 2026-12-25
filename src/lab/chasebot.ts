// Development only: a robot that does not stop for the police. From the console on a dev server:
//   (await import('/src/lab/chasebot.ts')).flee(90, { stars: 2 })
/* eslint-disable @typescript-eslint/no-explicit-any */
import { planRoute } from '../courier/nav';

export interface FleeOpts { stars?: number; quick?: number; gap?: boolean; keep?: boolean; until?: (g: any) => boolean }

/** Drives away along the streets, round other cars and through the gaps he is left. */
export function runner(g: any, quick = 1, gap = true): () => void {
  const c = g.city, inp = g.input.drive, all = c.addressable();
  let pts: any[] = [], i = 0, back = 0, still = 0;
  const next = (): void => {
    for (let k = 0; k < 12; k++) {
      const b = all[Math.floor(Math.random() * all.length)];
      if (Math.hypot(b.front.cx - g.car.x, b.front.cz - g.car.z) < 350) continue;
      const r = planRoute(c, g.car.x, g.car.z, g.car.heading, { x: b.front.cx, z: b.front.cz, front: b.front } as any);
      if (r.pts.length > 4) { pts = g.services.keepRight(r.pts); i = 1; return; }
    }
  };
  next();
  return () => {
    const car = g.car, v = car.v;
    inp.steer = inp.throttle = inp.brake = 0; inp.handbrake = false;
    if (i > pts.length - 6) next();
    let best = 1e9;
    for (let k = Math.max(0, i - 4); k < Math.min(pts.length, i + 25); k++) { const d = Math.hypot(pts[k].x - car.x, pts[k].z - car.z); if (d < best) { best = d; i = k; } }
    if (best > 25) next();
    const L = 7 + v * 0.5;
    let k = i, l = 0;
    while (k < pts.length - 1 && l < L) { l += Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].z - pts[k].z); k++; }
    let ax = pts[k]?.x ?? car.x, az = pts[k]?.z ?? car.z;
    const far = pts[Math.min(pts.length - 1, k + Math.round(v * 0.3))] ?? { x: ax, z: az };
    const bend = Math.abs(Math.atan2(Math.sin(Math.atan2(far.x - car.x, far.z - car.z) - car.heading), Math.cos(Math.atan2(far.x - car.x, far.z - car.z) - car.heading)));
    let want = Math.max(6, 24 * quick * (1 - 0.8 * Math.min(1, bend / 0.8)));
    const b = g.services.chase.block;
    if (gap && b) {
      const al = (car.x - b.x) * b.tx + (car.z - b.z) * b.tz;
      if (al < 0 && al > -75) {
        const s = b.strip, sal = s ? (car.x - s.x) * s.tx + (car.z - s.z) * s.tz : 1;
        let lat = 0, on = 0;
        if (s && sal < 1.5) { lat = s.side > 0 ? s.l1 + 1.75 : s.l0 - 1.75; on = Math.min(-sal, 14); ax = s.x + s.tz * lat - s.tx * Math.max(0, on - 10); az = s.z - s.tx * lat - s.tz * Math.max(0, on - 10); want = Math.min(want, 13); }
        else if (b.units.length) {
          // the widest hole between the cars
          const half = c.locate(b.x, b.z).seg?.road.half ?? 5, ls = b.units.map((u: any) => (u.x - b.x) * b.tz - (u.z - b.z) * b.tx).sort((p: number, q: number) => p - q), ed = [-half - 2, ...ls, half + 2];
          let g0 = 0, w0 = 0;
          for (let n = 1; n < ed.length; n++) if (ed[n] - ed[n - 1] > w0) { w0 = ed[n] - ed[n - 1]; g0 = (ed[n] + ed[n - 1]) / 2; }
          ax = b.x + b.tz * g0; az = b.z - b.tx * g0; want = Math.min(want, 12);
        }
      }
    }
    const f = car.fx, z = car.fz, rx = ax - car.x, rz = az - car.z;
    let e = Math.atan2(rx * z - rz * f, rx * f + rz * z), dodge = 0;
    for (const o of g.traffic.cars) {
      const ox = o.x - car.x, oz = o.z - car.z, oa = ox * f + oz * z, ol = ox * z - oz * f, w = (o.wid + 1.8) / 2 + 0.7;
      if (oa < 1 || oa > 8 + v || Math.abs(ol) > w) continue;
      dodge += (ol >= 0 ? -1 : 1) * (w - Math.abs(ol) + 0.6) * (1 - oa / (8 + v));
    }
    e += Math.atan2(Math.max(-3, Math.min(3, dodge)), 6);
    still = Math.abs(v) < 0.6 ? still + 1 / 60 : 0;
    if (still > 1.2) { back = 1.4; still = 0; }
    if (back > 0) { back -= 1 / 60; inp.brake = 1; inp.steer = e > 0 ? 1 : -1; return; }
    inp.steer = Math.max(-1, Math.min(1, -e * 2.4));
    if (v > want + 1) inp.brake = Math.min(1, (v - want) * 0.3); else inp.throttle = v < want ? 1 : 0.2;
  };
}

/** One chase; what happened in it, second by second. */
export function flee(sec = 60, o: FleeOpts = {}): unknown {
  const g = (window as any).__sim.g, S = g.services, C = S.chase;
  cancelAnimationFrame(g.raf);
  g.frame = () => {};
  if (g.mode !== 'drive') return 'not driving: ' + g.mode;
  g.jobs.closeCard?.();
  const hits: any = { me: 0, cop: 0, impact: [] }, out: string[] = [], went = { units: 0, blocks: 0, wrecks: 0, bursts: 0, talks: 0 };
  const wrap = (ob: any, k: string, f: (...a: any[]) => void): void => { const w = ob[k].bind(ob); ob[k] = (...a: any[]) => { f(...a); return w(...a); }; };
  if (!g.__wrapped) {
    g.__wrapped = { hits, went };
    wrap(C, 'rammed', () => { g.__wrapped.hits.me++; });
    wrap(S, 'spawn', () => { g.__wrapped.went.units++; });
    wrap(C, 'wrecked', () => { g.__wrapped.went.wrecks++; });
    wrap(g, 'burst', () => { g.__wrapped.went.bursts++; });
    const set = C.setBlock.bind(C); C.setBlock = (w: any) => { const r = set(w); if (r) g.__wrapped.went.blocks++; return r; };
    const meet = S.meet.bind(S); S.meet = (c: any) => { const r = meet(c); if (r && r.hit.impact > 1.5 && r.unit.kind === 'police') { g.__wrapped.hits.cop++; g.__wrapped.hits.impact.push(+r.hit.impact.toFixed(1)); } return r; };
    C.talk = async (caught: boolean) => { g.__wrapped.went.talks++; out.push('TALK ' + caught); C.leave(); };
  } else { g.__wrapped.hits = hits; g.__wrapped.went = went; }
  if (!C.on) { S.pullOver('c.v.red', 40_000, true); C.w.t = 0.01; for (let i = 0; i < 5; i++) g.step(1 / 60); }
  if (C.w) { C.w.stars = o.stars ?? 2; if (C.w.phase !== 'hunt') C.flee(); C.w.stars = o.stars ?? 2; C.blockT = 6; }
  g.input.update = runner(g, o.quick ?? 1, o.gap ?? true);
  let worst = 0, sum = 0, x = g.car.x, z = g.car.z, km = 0, seen = 0;
  const slow: string[] = [];
  for (let i = 0; i < sec * 60; i++) {
    g.fuel = 1; g.energy = 100; g.clock = Math.min(g.clock, 1100); if (!o.keep) { g.damage = Math.min(g.damage, 60); g.health = 100; }
    const t0 = performance.now(), n0 = S.units.length;
    g.step(1 / 60);
    const ms = performance.now() - t0;
    sum += ms; if (ms > worst) worst = ms;
    if (ms > 12) slow.push(`${(i / 60).toFixed(1)}s ${ms.toFixed(0)}ms units ${n0}>${S.units.length}`);
    km += Math.hypot(g.car.x - x, g.car.z - z); x = g.car.x; z = g.car.z;
    if (C.w?.unseen === 0) seen++;
    if (i % 300 === 299) out.push(`${(i / 60).toFixed(0)}s v${g.car.kmh.toFixed(0)} st${C.stars}${C.w ? '' : '-'} un${(C.w?.unseen ?? 0).toFixed(0)} dmg${g.damage.toFixed(0)}${g.car.flat ? ' FLAT' : ''} | ` + S.units.map((u: any) => `${u.run.out ? 'x' : u.run.post ? 'P' : u.run.role}${Math.hypot(u.x - g.car.x, u.z - g.car.z).toFixed(0)}m/${(u.v * 3.6).toFixed(0)}/${u.run.hp.toFixed(0)}${u.run.sees ? '' : '?'}${u.path ? 'p' : ''}${u.crew.length ? 'c' : ''}`).join(' '));
    if (o.until?.(g) || !C.on) { out.push(`END ${(i / 60).toFixed(1)}s mode ${g.mode}`); break; }
  }
  return { out, hits, went, km: Math.round(km), seen: Math.round((seen / (sec * 60)) * 100) + '%', ms: (sum / (sec * 60)).toFixed(2), worst: worst.toFixed(0), slow: slow.slice(0, 12) };
}

/** Straight over the nails, and on for a while on four soft tyres; `see` takes the pictures. */
export async function nails(see: (what: string) => void, sec = 14): Promise<unknown> {
  await flee(60, { stars: 5, until: (g) => !!g.services.chase.block?.strip });
  const g = (window as any).__g ?? (window as any).__sim.g, ch = g.services.chase, s = ch.block?.strip, c = g.car, inp = g.input.drive, log: string[] = [];
  if (!s) return 'no strip';
  g.input.update = () => {};
  const m = (s.l0 + s.l1) / 2, x = s.x + s.tz * m - s.tx * 38, z = s.z - s.tx * m - s.tz * 38;
  g.traffic.hideNear(x, z, 60); g.traffic.hideNear(s.x, s.z, 40);
  c.place(x, z, Math.atan2(s.tx, s.tz)); c.v = 15; g.refreshCar();
  let hit = -1, top = 0;
  for (let i = 0; i < 60 * sec; i++) {
    inp.throttle = 1; inp.steer = 0; inp.brake = 0;
    g.step(1 / 60);
    if (hit < 0 && c.flat) { hit = i; log.push(`burst at ${(i / 60).toFixed(1)} s, ${Math.round(c.kmh)} km/h`); }
    if (hit >= 0 && i > hit + 120) top = Math.max(top, c.kmh);
    if (i === 60 || i === hit + 8 || i === hit + 50 || i === hit + 160 || i === hit + 260) { see(`${(i / 60).toFixed(1)} s ${Math.round(c.kmh)}`); await new Promise((r) => setTimeout(r, 0)); }
    if (g.blocking || g.mode !== 'drive') { log.push('stopped: ' + g.mode); break; }
  }
  return { log, top: Math.round(top), flat: c.flat };
}
