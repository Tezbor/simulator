// Cars that change hands: one of the street, one of another player, and how he gets his own back in a patrol car.
import { css } from './chases.mjs';
const SEC = process.env.SEC ? +process.env.SEC : 0;
const BARE = css.replace('.hud-actions,', '') + ' .hud-actions button:not(:first-child){display:none!important} .hud-actions{left:0!important;right:0!important;bottom:300px!important;display:grid!important;justify-items:center!important} .act-key{display:none!important} .hud-crew,.dr-top{display:none!important} .hud-kings,.kings,.king-chip{display:none!important} .tkn-ask{top:96px!important}';
const begin = async () => {
  const H = await import('/tools/video/help.js'); window.H = H;
  const g = await H.shift(window.__clock ?? 15 * 60); g.works.m && (g.works.m.gap = 1e9); await H.until(() => g.works.m, 9000); g.works.m.gap = 1e9; g.endShift = () => {}; g.jobs.wake(1e9);
  // somebody who drives along the street, over every crossing straight on
  window.along = (x, z, heading, side) => {
    const c = g.city, l = c.nearestSeg(x, z), p = { x: 0, z: 0, tx: 0, tz: 0 }; let seg = l.seg, s = l.s; c.pose(seg, s, p);
    let dir = p.tx * Math.sin(heading) + p.tz * Math.cos(heading) >= 0 ? 1 : -1;
    let last = null, over = null; // the way across a crossing
    return (go) => {
      if (over) { over.at += go; const k = over.at / over.len; if (k < 1) return { x: over.a.x + (over.b.x - over.a.x) * k, z: over.a.z + (over.b.z - over.a.z) * k, heading: over.h }; const b = over.b; over = null; return (last = b); }
      s += dir * go;
      if (s < 0 || s > seg.len) { const rest = s < 0 ? -s : s - seg.len, e = c.exits(seg, dir).filter((q) => q.seg.open && q.kind !== 'uturn').sort((a, b) => Math.abs(a.angle) - Math.abs(b.angle))[0]; if (e) { seg = e.seg; dir = e.dir; s = dir > 0 ? rest : seg.len - rest; } }
      c.pose(seg, s, p); const tx = p.tx * dir, tz = p.tz * dir;
      const q = { x: p.x - tz * side, z: p.z + tx * side, heading: Math.atan2(tx, tz) }, far = last ? Math.hypot(q.x - last.x, q.z - last.z) : 0;
      if (far > go + 4) { over = { a: last, b: q, len: far, at: go, h: Math.atan2(q.x - last.x, q.z - last.z) }; return { ...last }; }
      return (last = q);
    };
  };
  window.act = (id) => { const x = g.acts.find((a) => a.id.startsWith(id)); x?.run(); return !!x; };
  setInterval(() => { g.health = 100; g.energy = 90; g.fuel = 0.8; g.damage = Math.min(g.damage, 20); }, 200);
  return g;
};
const play = (cams) => async (r) => { for (const [id, sec, f] of cams) { if (f) await r.off(f); r.mark(id); await r.frames(SEC || sec); } r.log = await r.ev(() => { const g = window.__sim.g, k = g.taken; return { mode: g.mode, car: g.spec.id, ride: k.ride?.id, lost: k.lost && { near: k.lost.near }, stars: g.services.chase.stars }; }); };
const JASUR = [{ name: 'Jasur', car: 'm5', logo: '' }];
export const HEIST = {
  /** A good car stops, and its driver has to walk. */
  grab: {
    car: 'spark', max: 200, css: BARE, courier: { delivered: 420, money: 86_400_000 },
    setup: `async () => { const g = await (${begin})(); const H = window.H; g.foot.enter();
      const nice = ['g63', 'm5', 'p911', 'gv80', 'zeekr001', 'camry', 'monjaro']; let c = null; const pc = await import('/src/engine/packcar.ts'); await pc.loadCars(nice, 'mid');
      const t0 = performance.now();
      await H.until(() => { const l = g.traffic.cars.filter((q) => !q.bus && !q.loose && !q.turn && !q.link && nice.includes(q.make?.d.model) && !q.mesh.better?.()); c = l.sort((a, b) => nice.indexOf(a.make.d.model) - nice.indexOf(b.make.d.model))[0]; return c && (nice.indexOf(c.make.d.model) < 3 || performance.now() - t0 > 15000); }, 25000);
      c ??= g.traffic.cars.find((q) => !q.bus && !q.turn); window.C = c; setInterval(() => { if (g.mode === 'foot') { c.hold = 9; c.v = 0; } }, 50);
      const sx = Math.cos(c.heading), sz = -Math.sin(c.heading), fx = Math.sin(c.heading), fz = Math.cos(c.heading); window.D = { sx, sz, fx, fz }; window.C = { x: c.x, z: c.z, wid: c.wid }; window.V = c.make.d.model;
      g.foot.put(c.x + sx * 6 + fx * 3.4, c.z + sz * 6 + fz * 3.4, Math.atan2(-sx, -sz)); await H.nap(1200); H.free(c.x + fx * 9, c.z + fz * 9, 6); }`,
    play: play([
      ['walk', 3, async () => { const c = window.C, d = window.D; window.H.walk(c.x + d.sx * (c.wid / 2 + 0.65), c.z + d.sz * (c.wid / 2 + 0.65), false, 0.35); window.H.camera((t) => [c.x + d.fx * (6.6 - t * 0.2) + d.sx * 3.4, 1.75, c.z + d.fz * (6.6 - t * 0.2) + d.sz * 3.4, c.x + d.sx * 0.8, 0.95, c.z + d.sz * 0.8, 58]); }],
      ['take', 3.4, async () => { const c = window.C, d = window.D, H = window.H; await H.until(() => window.__sim.g.acts.some((a) => a.id === 'take'), 5000); setTimeout(() => window.act('take'), 700); }],
      ['go', 3, async () => { window.H.cruise(17, 5); }],
      ['front', 4, async () => { window.H.shot('front', { far: 11.5, up: 2.2 }); }],
    ]),
  },
  /** The whole district is after it. */
  hot: {
    car: 'g63', max: 220, css, courier: { cars: ['spark', 'g63'], money: 86_400_000, sticker: false, plates: [] },
    setup: async () => { const H = await import('/tools/video/help.js'); window.H = H; await H.hunt({ clock: 16 * 60, stars: 4, quick: 1.05 }); },
    play: play([['front', 5, async () => { window.H.shot('front'); }], ['drone', 4.5, async () => { window.H.shot('drone'); }], ['side', 4, async () => { window.H.shot('side'); }]]),
  },
  /** Another player sits in his car, but not for long. */
  pull: {
    car: 'spark', max: 200, css: BARE, friends: JASUR, courier: { delivered: 420, money: 86_400_000 },
    setup: `async () => { const g = await (${begin})(), H = window.H, F = window.__fr, f = F.all[0]; await H.until(() => g.online?.line.up, 9000);
      const c = g.car, go = window.along(c.x + c.fx * 40, c.z + c.fz * 40, c.heading, 5), P = (window.P = { ...go(0), where: 0, pose: 0 }); f.at = () => P;
      const sx = Math.cos(P.heading), sz = -Math.sin(P.heading), fx = Math.sin(P.heading), fz = Math.cos(P.heading); window.D = { sx, sz, fx, fz };
      g.foot.enter(); g.foot.put(P.x + sx * 5.4 + fx * 3, P.z + sz * 5.4 + fz * 3, 0); setInterval(() => { if (g.mode === 'foot') H.free(P.x, P.z, 11); }, 100);
      F.ondo = (k) => { if (!k.startsWith('car.pull')) return; setTimeout(() => { const s = { x: P.x, z: P.z }; F.ws.down({ t: 'park', id: 2, at: null }); F.ws.down({ t: 'do', id: 2, k: 'car.ok.1' }); Object.assign(P, { where: 1, x: s.x + sx * 2.6, z: s.z + sz * 2.6, heading: Math.atan2(-sx, -sz), pose: 6 }); setTimeout(() => { P.pose = 4; }, 1500); }, 1100); };
      await H.until(() => g.online.mates.near[0]?.mesh, 9000); await H.nap(1500); }`,
    play: play([
      ['walk', 2.6, async () => { const P = window.P, d = window.D; window.H.walk(P.x + d.sx * 1.55, P.z + d.sz * 1.55, false, 0.3); window.H.camera((t) => [P.x + d.fx * (6.4 - t * 0.2) + d.sx * 3.6, 1.75, P.z + d.fz * (6.4 - t * 0.2) + d.sz * 3.6, P.x + d.sx * 0.8, 0.95, P.z + d.sz * 0.8, 58]); }],
      ['pull', 4, async () => { await window.H.until(() => window.__sim.g.acts.some((a) => a.id.startsWith('try')), 5000); setTimeout(() => window.act('try'), 500); }],
      ['go', 2.4, async () => { window.H.cruise(17, 5); }],
      ['front', 4, async () => { window.H.shot('front', { far: 11.5, up: 2.2 }); }],
    ]),
  },
  /** Now it is his own car, and he goes after it. */
  mine: {
    car: 'malibu', max: 300, css: BARE + ' .hud-alert{visibility:visible!important;top:96px!important;left:0!important;right:0!important;margin:0 auto!important;width:max-content!important;font-size:20px!important}', friends: [{ name: 'Jasur', car: 'spark', logo: '' }], courier: { cars: ['spark', 'malibu'], delivered: 420, money: 86_400_000 },
    setup: `async () => { const g = await (${begin})(), H = window.H, F = window.__fr, f = F.all[0]; await H.until(() => g.online?.line.up, 9000); H.hold(); F.ws.down({ t: 'me', id: 2, name: 'Jasur', car: 'malibu', logo: '', plate: '01 777 UZZ', lv: 3, kit: '' });
      const c = g.car, sx = Math.cos(c.heading), sz = -Math.sin(c.heading), fx = c.fx, fz = c.fz; window.D = { sx, sz, fx, fz };
      const P = (window.P = { where: 1, x: c.x + sx * 6 + fx * 4, z: c.z + sz * 6 + fz * 4, heading: Math.atan2(-sx, -sz), pose: 0, vx: 0, vz: 0, v: 0 }); let last = performance.now();
      window.goal = null; f.at = () => { const now = performance.now(), dt = Math.min(0.2, (now - last) / 1000); last = now; const G = window.goal;
        if (P.where === 1 && G) { const dx = G.x - P.x, dz = G.z - P.z, d = Math.hypot(dx, dz), s = Math.min(d, 2.2 * dt); if (d > 0.05) { P.x += (dx / d) * s; P.z += (dz / d) * s; P.heading = Math.atan2(dx, dz); P.vx = (dx / d) * 2.2; P.vz = (dz / d) * 2.2; P.pose = 1; } else { P.vx = P.vz = 0; P.pose = 0; P.heading = Math.atan2(-sx, -sz); } }
        if (P.where === 0 && window.road) { P.v += Math.max(-9 * dt, Math.min(5 * dt, (window.speed ?? 15) - P.v)); Object.assign(P, window.road(P.v * dt)); P.vx = Math.sin(P.heading) * P.v; P.vz = Math.cos(P.heading) * P.v; P.brake = (window.speed ?? 15) < P.v - 1; const l = (window.trail ??= []).at(-1); if (!l || Math.hypot(l[0] - P.x, l[1] - P.z) > 1) window.trail.push([P.x, P.z]); }
        return P; };
      F.ondo = (k) => {
        if (k === 'car.ok.2') { const w = window.was; F.ws.down({ t: 'me', id: 2, name: 'Jasur', car: 'malibu', logo: '', plate: '01 777 UZZ', lv: 3, kit: '' }); Object.assign(P, { where: 0, x: w.x, z: w.z, heading: w.heading, v: 0, vx: 0, vz: 0, pose: 0 }); window.road = window.along(w.x, w.z, w.heading, 5); }
        if (k === 'car.got.2') setTimeout(() => F.ws.down({ t: 'do', id: 2, k: 'car.back.1' }), 900);
      };
      window.was = { x: c.x, z: c.z, heading: c.heading }; setInterval(() => { if (g.mode === 'drive' && !g.taken.ride && !window.road) H.free(c.x, c.z, 12); }, 100);
      await H.until(() => g.online.mates.near[0]?.person, 9000); await H.nap(1200); }`,
    play: play([
      ['come', 2.6, async () => { const w = window.was, d = window.D; window.goal = { x: w.x + d.sx * 1.6, z: w.z + d.sz * 1.6 }; window.H.camera((t) => [w.x + d.fx * (6.6 - t * 0.15) + d.sx * 3.6, 1.75, w.z + d.fz * (6.6 - t * 0.15) + d.sz * 3.6, w.x + d.sx * 0.7, 0.95, w.z + d.sz * 0.7, 58]); }],
      ['ask', 9.5, async () => { window.__fr.ws.down({ t: 'do', id: 2, k: 'car.pull.1' }); }],
      ['cop', 6, async () => { const H = window.H; H.camera(null); [...document.querySelectorAll('.tkn-ask .btn')][0]?.click(); await H.until(() => window.__sim.g.taken.ride?.cop, 9000);
        const g = window.__sim.g, P = window.P, d = g.input.drive, T = window.trail; window.speed = 16;
        const i0 = Math.max(0, T.length - 34); H.put(T[i0][0], T[i0][1], Math.atan2(T[i0 + 3][0] - T[i0][0], T[i0 + 3][1] - T[i0][1]), 14, 0); let i = i0;
        // on the very track of the one in front
        g.input.update = () => { const c = g.car; while (i < T.length - 1 && Math.hypot(T[i][0] - c.x, T[i][1] - c.z) < 5 + c.v * 0.32) i++; const e = Math.atan2(T[i][0] - c.x, T[i][1] - c.z) - c.heading, k = Math.atan2(Math.sin(e), Math.cos(e)); d.steer = Math.max(-1, Math.min(1, -k * 2.4)); d.handbrake = false;
          const far = Math.hypot(P.x - c.x, P.z - c.z), want = P.v + Math.max(-14, Math.min(9, (far - (window.gap ?? 22)) * 0.6)); d.throttle = c.v < want ? 1 : 0; d.brake = c.v > want + 1.5 ? 0.7 : 0; };
        setInterval(() => { H.free(g.car.x + g.car.fx * 12, g.car.z + g.car.fz * 12, 11); for (const f of [0, 14, 32, 52]) H.free(P.x + Math.sin(P.heading) * f, P.z + Math.cos(P.heading) * f, f > 20 ? 18 : 12); H.free(g.car.x - g.car.fx * 14, g.car.z - g.car.fz * 14, 13); H.free(g.car.x, g.car.z, 10); }, 80); await H.nap(1500); }],
      ['front', 4, async () => { window.H.shot('front', { far: 11, up: 2.1 }); }],
      ['drone', 4.5, async () => { window.gap = 14; window.H.shot('drone', { far: 17, up: 10 }); }],
      ['catch', 7, async () => { window.H.camera(null); window.gap = 6.6; window.speed = 9; await window.H.nap(700); }],
      ['back', 4, async () => { const H = window.H; await H.until(() => !window.__sim.g.taken.lost, 9000); await H.nap(500); H.hold(); H.shot('front', { far: 11, up: 2.2 }); }],
    ]),
  },
};
