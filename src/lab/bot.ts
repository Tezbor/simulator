/** Steers the car along the navigator's route: lanes, red lights, people and cars ahead. */
export function pilot(g: any, quick = 1): void {
  const c = g.city;
  const inp = g.input.drive;
  let wait = 0, back = 0, pass = 0;
  g.input.update = () => {
    const car = g.car, r = g.route;
    inp.steer = inp.throttle = inp.brake = 0; inp.handbrake = false;
    if (!r) return;
    const at = (L: number) => {
      let left = L;
      for (let i = 1; i < r.pts.length; i++) {
        const a = r.pts[i - 1], b = r.pts[i], l = Math.hypot(b.x - a.x, b.z - a.z);
        if (left <= l) return { x: a.x + ((b.x - a.x) * left) / (l || 1), z: a.z + ((b.z - a.z) * left) / (l || 1), tx: (b.x - a.x) / (l || 1), tz: (b.z - a.z) / (l || 1) };
        left -= l;
      }
      const e = r.pts[r.pts.length - 1];
      return { x: e.x, z: e.z, tx: 0, tz: 0 };
    };
    const p: any = at(7 + car.v * 0.55);
    const near = c.locate(p.x, p.z);
    if (near.seg && r.total > 16) {
      const q = c.pose(near.seg, near.s, { x: 0, z: 0, tx: 0, tz: 0 });
      const dir = q.tx * p.tx + q.tz * p.tz >= 0 ? 1 : -1;
      // out of a stand-off he goes by the next lane, like anybody would
      const off = c.laneOffset(near.seg, dir, Math.max(0, c.lanes(near.seg, dir) - (pass > 0 ? 2 : 1)));
      p.x = q.x - q.tz * off; p.z = q.z + q.tx * off;
    }
    pass -= 1 / 30;
    let dh = Math.atan2(p.x - car.x, p.z - car.z) - car.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    inp.steer = Math.max(-1, Math.min(1, -dh * 2.2));
    let want = Math.min(13 * quick, 4 + r.total * 0.12);
    if (r.turnDist < 30 && r.turn !== 'straight') want = Math.min(want, 5.5 * quick);
    if (Math.abs(dh) > 0.5) want = Math.min(want, 4);
    const loc = c.locate(car.x, car.z);
    let red = false;
    if (loc.seg) {
      const q = c.pose(loc.seg, loc.s, { x: 0, z: 0, tx: 0, tz: 0 });
      const al = q.tx * car.fx + q.tz * car.fz;
      const n = al > 0 ? loc.seg.b : loc.seg.a, left = (al > 0 ? loc.seg.len - loc.s : loc.s) - 6;
      if (n.signal && c.signal(n, loc.seg, g.time) !== 'g' && left > -3) red = left < 30, want = Math.min(want, Math.sqrt(Math.max(0, left) * 7));
    }
    for (const o of g.traffic.cars) {
      const rx = o.x - car.x, rz = o.z - car.z, al = rx * car.fx + rz * car.fz;
      if (al > (pass > 0 ? 3 : 0) && al < 26 && Math.abs(-rx * car.fz + rz * car.fx) < (pass > 0 ? 1.7 : 2.2)) want = Math.min(want, Math.max(0, al - 7) * 0.8);
    }
    // cars that wait to turn into a filling station, and whatever else stands about; the first in the list is the player
    for (const o of g.obstacles.slice(1)) {
      const rx = o.x - car.x, rz = o.z - car.z, al = rx * car.fx + rz * car.fz;
      if (al > 0 && al < 30 && Math.abs(-rx * car.fz + rz * car.fx) < 1.2 + o.r * 0.5) want = Math.min(want, Math.max(0, al - 6 - o.r) * 0.8);
    }
    for (const o of g.peds.list) {
      const rx = o.x - car.x, rz = o.z - car.z, al = rx * car.fx + rz * car.fz;
      // people on the pavement are in nobody's way
      if (o.state !== 'cross' && o.state !== 'dart') continue;
      if (al > 0 && al < 16 && Math.abs(-rx * car.fz + rz * car.fx) < 1.6) want = Math.min(want, Math.max(0, al - 4) * 0.8);
    }
    // after a stand-off, creep on, then back away
    wait = Math.abs(car.v) < 0.3 ? wait + 1 / 30 : Math.max(0, wait - 1 / 60);
    if (wait > 6 && !red) { want = Math.max(want, 2.5); if (pass <= 0) pass = 9; }
    if (wait > 11) back = 1.6;
    if (back > 0) { back -= 1 / 30; wait = 0; inp.brake = 0.7; inp.steer = -inp.steer; return; }
    if (car.v > want + 0.4) inp.brake = Math.min(1, (car.v - want) * 0.5); else inp.throttle = want > 0.2 ? 0.8 : 0;
  };
}

// Development only: a robot that drives the courier by the navigator's route, to find wrong fines,
// blocked doors and places where the car gets stuck. From the console on a dev server:
//   (await import('/src/lab/bot.ts')).drive(10)
/* eslint-disable @typescript-eslint/no-explicit-any */
/** For robots that only drive: whatever would end or interrupt the ride is noted and does not happen. */
export function tame(g: any, note: (s: string) => void = () => {}): void {
  for (const k of ['die', 'hospital', 'asleep', 'knocked']) g.wreck[k] = () => note(k);
  g.station.take = async () => note('station');
}
export function drive(trips: number, maxSec = 700, seed = 1, to: any[] = []): unknown {
  const g = (window as any).__sim.g;
  const c = g.city;
  cancelAnimationFrame(g.raf);
  g.frame = () => {};
  let rs = seed;
  const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
  const log: any[] = [];
  let fines: string[] = [];
  const note = (s: string) => { const i = fines.findIndex((f) => f.startsWith(s)); if (i < 0) fines.push(s + ' x1'); else fines[i] = s + ' x' + (Number(fines[i].split(' x').pop()) + 1); };
  const where = () => `@${g.car.x | 0},${g.car.z | 0}`;
  if (g.mode !== 'drive') g.startShift();
  g.jobs.update = () => {};
  g.services.pullOver = (k: string) => { note(k + where()); };
  g.cameraFine = (k: string) => { note(k + where()); };
  g.crash = (i: number, o: unknown) => { note((o ? 'hitcar' : 'hitwall') + where()); void i; };
  g.hitPed = () => { note('ped' + where()); };
  g.turned = () => {};
  g.places.update = () => {};
  tame(g, note);
  const inp = g.input.drive;
  pilot(g);
  const all = c.addressable();
  for (let k = 0; k < trips; k++) {
    const b = to[k] ?? all[Math.floor(rnd() * all.length)];
    fines = [];
    g.target = { x: b.front.cx, z: b.front.cz, front: b.front, label: '', r: 10 };
    
    let t = 0, still = 0, off = 0, run = 0, told = false;
    const trail: string[] = [];
    const from = Math.round(Math.hypot(b.front.cx - g.car.x, b.front.cz - g.car.z));
    while (t < maxSec && Math.hypot(b.front.cx - g.car.x, b.front.cz - g.car.z) > 9) {
      g.fuel = 1; g.energy = 100; g.damage = 0; g.clock = 600;
if (g.mode !== 'drive' || g.blocking) { note('PAUSED ' + g.mode + ' ' + (g.el.lastElementChild?.textContent ?? '').slice(0, 90)); g.blocking = 0; g.mode = 'drive'; break; }
      g.step(1 / 30); t += 1 / 30;
      if (Math.abs(g.car.v) < 0.3) { still += 1 / 30; run += 1 / 30; } else run = 0;
      if (Math.floor(t / 20) !== Math.floor((t - 1 / 30) / 20)) trail.push(where() + ':' + (g.route ? Math.round(g.route.total) : '-'));
      if (run > 30 && !told) {
        told = true;
        const l = c.locate(g.car.x, g.car.z);
        const near = g.traffic.cars.map((o: any) => { const rx = o.x - g.car.x, rz = o.z - g.car.z; return { al: +(rx * g.car.fx + rz * g.car.fz).toFixed(1), sd: +(-rx * g.car.fz + rz * g.car.fx).toFixed(1), v: +o.v.toFixed(1), jam: +o.jam.toFixed(1), gave: +o.gave.toFixed(1), turn: o.turn ? o.turn.move.kind + o.turn.u.toFixed(2) : 0, seg: o.seg.id }; }).filter((o: any) => Math.abs(o.sd) < 4 && Math.abs(o.al) < 25);
        const peds = g.peds.list.filter((p: any) => Math.hypot(p.x - g.car.x, p.z - g.car.z) < 8).map((p: any) => p.state);
        note('STUCK' + where() + ' seg ' + (l.seg ? l.seg.id + ':' + (l.s | 0) + '/' + (l.seg.len | 0) : 'node ' + l.node?.id) + ' thr ' + inp.throttle + ' ' + JSON.stringify(near) + ' peds ' + peds);
      }
      const l = c.locate(g.car.x, g.car.z);
      if (!l.seg && !l.node) off += 1 / 30;
    }
    const ok = Math.hypot(b.front.cx - g.car.x, b.front.cz - g.car.z) <= 9;
    log.push([ok ? 'ok' : 'FAIL ' + where() + ' -> ' + (b.front.cx | 0) + ',' + (b.front.cz | 0), from + ' m', Math.round(t) + ' s', 'still ' + Math.round(still), 'off ' + Math.round(off), ...fines, ...(ok ? [] : [trail.slice(-8).join(' ')])]);
    if (!ok) { g.car.place(b.front.cx, b.front.cz, Math.atan2(b.front.dx, b.front.dz)); g.car.v = 0; }
  }
  return log;
}

/** Police stops and ambulance visits at many places, and every filling station: what goes wrong where. */
export async function scenes(kind: 'police' | 'ambulance' | 'queue' | 'charge' | 'petrol', n = 20, seed = 3): Promise<unknown> {
  const { insideSolid } = await import('../engine/solid');
  const g = (window as any).__sim.g;
  const c = g.city;
  cancelAnimationFrame(g.raf);
  g.frame = () => {};
  if (g.mode !== 'drive') g.startShift();
  g.jobs.update = () => {};
  g.jobs.closeCard();
  g.input.update = () => {};
  tame(g);
  g.traffic.collide = () => null;
  g.peds.hitBy = () => null;
  let rs = seed;
  const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
  const nap = (ms = 0) => new Promise((r) => setTimeout(r, ms));
  const near: any[] = [];
  const inWall = (x: number, z: number, pad = 0.2) => c.collidersNear(x, z, near).some((w: any) => insideSolid(w, x, z, pad));
  const click = (i = 0) => { const b = [...document.querySelectorAll<HTMLButtonElement>('.sheet-wrap .btn')]; if (b.length) b[Math.min(i, b.length - 1)].click(); return b.length; };
  const p = { x: 0, z: 0, tx: 0, tz: 0 };
  const segs = c.segs.filter((s: any) => s.open && s.len > 70);
  const out: any[] = [];
  const reset = () => { g.fuel = 1; g.energy = 100; g.damage = 0; g.clock = 600; g.health = 100; g.strikes = 0; };
  if (kind === 'police' || kind === 'ambulance') {
    for (let k = 0; k < n; k++) {
      const seg = segs[Math.floor(rnd() * segs.length)], from = 12 + rnd() * 15;
      const lane = c.laneOffset(seg, 1, c.lanes(seg, 1) - 1);
      const put = (s: number) => { c.pose(seg, Math.min(seg.len - 8, s), p); g.car.place(p.x - p.tz * lane, p.z + p.tx * lane, Math.atan2(p.tx, p.tz)); };
      put(from);
      g.trail.length = 0;
      let s = from, t = 0, off = 0, wall = 0, jump = 0, crewWall = 0, talk = -1, leaveOff = 0, leaveWall = 0, first = '', gap = -1, siren = 0, through = 0;
      const roll = Math.min(40, seg.len - 40);
      let last: any = null, u: any = null, called = false;
      while (t < 75) {
        reset();
        // drive on for a while, then stop
        const driving = s < from + roll;
        if (driving) { s += 7 / 30; put(s); }
        g.car.v = driving ? 7 : 0;
        g.step(1 / 30);
        t += 1 / 30;
        if (!called && s > from + Math.min(20, roll * 0.6)) { called = true; if (kind === 'police') g.services.pullOver('c.v.red', 1000, false); else g.services.treat(); }
        const v = g.services.units[0] ?? null;
        if (v) {
          u = v;
          const l = c.locate(u.x, u.z), away = !l.seg && !l.node, w = inWall(u.x, u.z);
          if (last && Math.hypot(u.x - last.x, u.z - last.z) > 2.5) jump = Math.round(Math.hypot(u.x - last.x, u.z - last.z));
          last = { x: u.x, z: u.z };
          if (u.leaving > 0) { if (away) leaveOff += 1 / 30; if (w) leaveWall += 1 / 30; } else { if (away) off += 1 / 30; if (w) wall += 1 / 30; }
          { const rx = u.x - g.car.x, rz = u.z - g.car.z; if (Math.abs(rx * g.car.fx + rz * g.car.fz) < 3.8 && Math.abs(-rx * g.car.fz + rz * g.car.fx) < 1.6) through += 1 / 30; }
          for (const q of u.crew) if (inWall(q.x, q.z, 0)) crewWall += 1 / 30;
          if (g.services.siren) siren = t;
        }
        if (g.blocking) { if (talk < 0) { talk = t; gap = Math.hypot(u.x - g.car.x, u.z - g.car.z); first = document.querySelector('.sheet-wrap')?.textContent?.slice(0, 30) ?? ''; } click(0); await nap(); await nap(); }
        else if (Math.round(t * 30) % 8 === 0) await nap();
        if (called && !v && talk > 0) break;
      }
      const bad = talk < 0 || through > 0 || jump || wall > 0.1 || crewWall > 0.1 || leaveWall > 0.1 || off > 1.5 || leaveOff > 1 || gap > 16 || gap < 4 || g.mode !== 'drive' || g.services.units.length || g.services.siren;
      out.push({ bad: !!bad, at: [g.car.x | 0, g.car.z | 0], seg: seg.id, talk: Math.round(talk), gap: +gap.toFixed(1), jump, through: +through.toFixed(1), off: +off.toFixed(1), wall: +wall.toFixed(1), crewWall: +crewWall.toFixed(1), leaveOff: +leaveOff.toFixed(1), leaveWall: +leaveWall.toFixed(1), mode: g.mode, left: g.services.units.length, first });
      for (const x of [...g.services.units]) g.services.remove(x);
      g.services.stop = null; g.services.treating = false; g.blocking = 0;
      if (g.mode !== 'drive') g.setMode('drive');
    }
    const b = out.filter((o) => o.bad), sum = (f: string) => b.filter((o) => o[f] > 0).length;
    return { tried: out.length, bad: b.length, never: out.filter((o) => o.talk < 0).length, jumps: sum('jump'), through: sum('through'), wall: sum('wall'), crewWall: sum('crewWall'), leaveWall: sum('leaveWall'), leaveOff: b.filter((o) => o.leaveOff > 1).length, off: b.filter((o) => o.off > 1.5).length, waits: out.map((o) => o.talk).sort((a, d) => a - d).join(' '), sample: b.slice(0, 5) };
  }
  const type = kind === 'queue' ? 'methane' : kind === 'charge' ? 'charger' : 'petrol';
  const spec = g.spec;
  for (const poi of c.poisOf(type)) for (let k = 0; k < (kind === 'queue' ? n : 1); k++) {
    g.spec = { ...spec, fuel: kind === 'queue' ? 'methane' : kind === 'charge' ? 'electric' : 'petrol' };
    reset();
    // arrive by the navigator's target, as a player would
    g.car.place(poi.x, poi.z, Math.atan2(poi.front.dx, poi.front.dz));
    g.car.v = 0;
    g.step(1 / 30);
    g.fuel = 0.2;
    const acts: any[] = [], money = g.st.fuel ?? 0;
    g.places.actions(acts);
    const st = poi.station, said: string[] = [];
    let t = 0, carWall = 0, mineWall = 0, hit = 0, camWall = 0;
    const slots = st.queue.map((q: any) => { const l = c.locate(q.x, q.z); return (inWall(q.x, q.z, 1.1) ? 'WALL' : l.node ? 'node' : l.seg ? (l.seg === poi.front.seg ? 'road' : 'OTHER') : l.block?.kind ?? '?'); });
    if (!acts.length) { out.push({ poi: [poi.x | 0, poi.z | 0], error: 'no action' }); continue; }
    acts[0].run();
    const started = performance.now();
    while ((g.places.busy || g.blocking) && t < 200 && performance.now() - started < 9000) {
      if (g.blocking) { const head = document.querySelector('.sheet-wrap')?.textContent?.slice(0, 26) ?? ''; if (!said.length || said[said.length - 1].slice(0, 9) !== head.slice(0, 9)) said.push(head); click(k % 3 === 1 ? 1 : 0); await nap(g.places.q ? 0 : 120); }
      g.step(1 / 30); t += 1 / 30;
      g.energy = 100; g.clock = 600;
      const q = g.places.q;
      if (q) {
        for (const o of q.cars) if (inWall(o.mesh.group.position.x, o.mesh.group.position.z, 0.3)) carWall += 1 / 30;
        for (const o of q.cars) if (o.gone === 0 && Math.hypot(o.x - g.car.x, o.z - g.car.z) < 2.2) hit += 1 / 30;
        if (inWall(g.car.x, g.car.z, 0.5)) mineWall += 1 / 30;
        const cam = g.world.camera.position; if (t > 4 && inWall(cam.x, cam.z, 0)) { let h = 0; for (const w of near) if (insideSolid(w, cam.x, cam.z, 0)) h = Math.max(h, w.h ?? 0); if (h > cam.y) camWall += 1 / 30; }
      }
      if (Math.round(t * 30) % 10 === 0) await nap();
    }
    const l = c.locate(g.car.x, g.car.z);
    out.push({ poi: [poi.x | 0, poi.z | 0], act: acts.map((a) => a.label), t: Math.round(t), fuel: +g.fuel.toFixed(2), paid: Math.round(Math.abs((g.st.fuel ?? 0) - money)), carWall: +carWall.toFixed(1), mineWall: +mineWall.toFixed(1), hit: +hit.toFixed(1), camWall: +camWall.toFixed(1), mode: g.mode, busy: g.places.busy, end: l.seg ? 'road' : l.node ? 'node' : l.block?.kind, stuck: inWall(g.car.x, g.car.z, 0.9), slots: slots.join(','), said });
    g.places.endQueue(); g.places.busy = false; g.blocking = 0; document.querySelectorAll('.sheet-wrap').forEach((e) => e.remove());
    if (g.mode !== 'drive') g.setMode('drive');
  }
  g.spec = spec;
  return out;
}

/** Does whole jobs: the car jumps to each stop, the courier walks to the door, dialogs are answered. */
export async function work(kind: 'makeExpress' | 'makeRoute', jobs = 1): Promise<unknown> {
  const g = (window as any).__sim.g;
  cancelAnimationFrame(g.raf);
  g.frame = () => {};
  if (g.mode !== 'drive') g.startShift();
  const out: any[] = [];
  const nap = () => new Promise((r) => setTimeout(r, 0));
  for (let k = 0; k < jobs; k++) {
    const J = g.jobs;
    J.closeCard();
    let o = J[kind]();
    for (let i = 0; i < 20 && o?.locked; i++) o = J[kind]();
    const money = g.st.earned ?? 0;
    J.accept(o);
    const log: string[] = [], said: string[] = [];
    let last = '', t = 0, walk = 0, worstWalk = 0;
    while (J.job && t < 900) {
      for (let i = 0; i < 6; i++) g.step(1 / 30);
      t += 0.2;
      await nap();
      g.fuel = 1; g.energy = 100; g.clock = 600;
      const ph = J.job ? J.job.phase + J.job.idx : 'end';
      if (ph !== last) { log.push(ph + '@' + Math.round(t)); last = ph; walk = 0; }
      const btns = [...document.querySelectorAll<HTMLButtonElement>('.sheet .btn, .sheet button, .ask .btn, .acts .btn, .hud-actions button, .act-btn')].filter((b) => !b.disabled);
      if (g.blocking && btns.length) { const b = btns[Math.floor(Math.random() * btns.length)]; said.push(b.textContent!.slice(0, 24)); b.click(); continue; }
      const acts: any[] = [];
      J.actions(acts);
      if (acts.length) { acts[0].run(); continue; }
      if (g.mode === 'drive' && J.job && !J.flow) { if ((J.job.phase === 'toPickup' || J.job.phase === 'toDrop') && !g.atTarget()) (window as any).__sim.toTarget(); g.car.v = 0; }
      if (g.mode === 'foot' && !J.flow && !g.blocking) {
        const to = J.door ?? g.car, f = g.foot;
        const dx = to.x - f.x, dz = to.z - f.z, d = Math.hypot(dx, dz);
        walk += 0.2; worstWalk = Math.max(worstWalk, walk);
        if (d > 1.2) { const s = Math.min(d, 0.5); f.x += (dx / d) * s; f.z += (dz / d) * s; }
        if (!J.door && d < 3) { const a2: any[] = []; f.actions?.(a2); a2[0]?.run(); }
      }
    }
    out.push({ done: !J.job, parcels: o.parcels.length, km: +o.km.toFixed(2), allow: o.allow, price: o.price, t: Math.round(t), earned: (g.st.earned ?? 0) - money, worstWalk: Math.round(worstWalk), log: log.join(' '), said: [...new Set(said)].slice(0, 12) });
    J.job = null;
  }
  return out;
}

/** One step on the way up to a flat and down again: the lift, the stairs or the right bell. */
function climb(g: any): void {
  const s = g.stage, hots = [...document.querySelectorAll<HTMLButtonElement>('.hot')], hot = (re: RegExp) => hots.find((b) => re.test(b.textContent ?? ''));
  if (!s?.free || s.busy || !hots.length) return;
  const f = g.jobs.job?.offer.parcels[g.jobs.job.idx]?.flat;
  (hot(/▼/) ?? (f?.lift === 1 ? hot(/Lift|Лифт/) : undefined) ?? hot(/▲/) ?? hot(new RegExp('(^|\\D)' + f?.no + '(\\D|$)')))?.click();
}

/** Plays a whole shift the way a careful courier would, scenes in the street included: what is left at the end? */
export async function shift(options: { street?: boolean; car?: string; until?: number; quick?: number } = {}): Promise<unknown> {
  const g = (window as any).__sim.g, J = g.jobs;
  cancelAnimationFrame(g.raf);
  const input = g.input.update;
  g.frame = () => {};
  if (options.car) { const s = JSON.parse(localStorage.getItem('tezbor.simulator.v1') ?? '{}'); void s; g.setCar(options.car); }
  if (g.mode === 'menu') [...document.querySelectorAll('button')].find((b) => /Smenani boshlash|Ishga!|Начать смену|Start the/.test(b.textContent ?? ''))?.click();
  const nap = () => new Promise((r) => setTimeout(r, 0));
  await nap();
  if (g.lead) await new Promise((r) => setTimeout(r, 1200)); // the story fades in first
  document.querySelectorAll<HTMLButtonElement>('.sheet .btn-primary').forEach((b) => b.click());
  if (options.street === false) { g.street.plan.length = 0; g.street.jayT = 1e9; }
  pilot(g, options.quick ?? 1.25);
  const go = g.input.update, end = options.until ?? 21 * 60 - 2, log: string[] = [], jobs: any[] = [];
  let held = 0, best = 1e9;
  let t = 0, at = 0, had: any = null, idle = 0, fuel = 0, stuck = 0, last = { x: 0, z: 0 }, was = '';
  (window as any).__log = log;
  while (g.clock < end && t < 1500 && g.mode !== 'menu') {
    for (let i = 0; i < 6; i++) g.step(1 / 30);
    t += 0.2;
    if (Math.round(t * 5) % 3 === 0) await nap();
    if (g.fuel < 0.45) { fuel += (1 - g.fuel) * 58_000; g.fuel = 1; }
    if (J.job !== had) { if (had) jobs.push({ sec: Math.round(t - at), type: had.offer.type, n: had.offer.parcels.reduce((a: number, p: any) => a + p.n, 0), price: had.offer.price }); had = J.job; at = t; }
    if (!J.job && !g.street.busy) idle += 0.2;
    const ph = J.job ? J.job.phase + J.job.idx + '/' + g.mode + (J.flow ? '*' : '') : 'free/' + g.mode;
    if (ph !== was) { log.push(ph + '@' + Math.round(t)); was = ph; held = 0; best = 1e9; }
    if (g.mode === 'drive' && J.job && Math.floor(t / 15) !== Math.floor((t - 0.2) / 15)) log.push(`${g.car.x | 0},${g.car.z | 0}:${g.route ? Math.round(g.route.total) : '-'}/${Math.round(g.car.kmh)}`);
    const ring = document.querySelector<HTMLElement>('.call-card.in .call-yes');
    if (ring && !(ring as any).hit) { (ring as any).hit = true; log.push('call@' + Math.round(t) + ' ' + (document.querySelector('.call-card')?.textContent ?? '').slice(0, 24)); ring.click(); continue; }
    const talk = document.querySelectorAll<HTMLElement>('.talk-opt');
    if (talk.length) { talk[0].click(); continue; }
    if (g.blocking) { const b = [...document.querySelectorAll<HTMLButtonElement>('.sheet .btn, .sheet button')].filter((x) => !x.disabled && !x.classList.contains('done')), code = J.job?.offer.code; if (b.length) (b.find((x) => x.classList.contains('load-tile') && x.textContent!.startsWith(code)) ?? b[0]).click(); await new Promise((r) => setTimeout(r, 12)); continue; }
    if (J.offer && !J.job && J.offer.t < (J.offer.type === 'route' ? 28 : 18)) { if (J.offer.locked) J.decline(); else J.accept(J.offer); continue; }
    if (g.mode === 'stage') { climb(g); continue; }
    const acts: any[] = [];
    J.actions(acts);
    // at the address, or when the police want a word
    const stop = g.mode === 'drive' && !J.flow && (g.services.busy() || (J.job && (g.atTarget() || (g.route && g.route.total < 15))));
    g.input.update = stop ? () => { const i = g.input.drive; i.throttle = i.steer = 0; i.brake = g.car.v > 0.3 ? 1 : 0; } : go;
    if (acts.length && (g.mode === 'foot' || g.car.kmh < 3)) { acts[0].run(); continue; }
    if (g.mode === 'foot' && !J.flow) {
      const to = J.door ?? g.car, f = g.foot, dx = to.x - f.x, dz = to.z - f.z, d = Math.hypot(dx, dz);
      if (d > 1.2) { const s = Math.min(d, 0.75); f.x += (dx / d) * s; f.z += (dz / d) * s; }
      // he knows no way round his own car or a corner: after a while he is simply there
      held = d < best - 0.3 ? 0 : held + 0.2; if (!held) best = d;
      if (held > 5) { f.x = to.x + (J.door ? 0 : 2); f.z = to.z; held = 0; best = 1e9; log.push('helped'); }
      if (!J.door && d < 3.2) { const a2: any[] = []; f.actions?.(a2); a2[0]?.run(); }
    }
    // the robot is not a great driver: after half a minute on one spot it is lifted to the target
    if (g.mode === 'drive' && !g.street.busy && !g.services.busy() && J.job) {
      if (Math.hypot(g.car.x - last.x, g.car.z - last.z) > 4) { last = { x: g.car.x, z: g.car.z }; stuck = 0; } else if ((stuck += 0.2) > 30) { (window as any).__sim.toTarget(); stuck = 0; log.push('lifted'); }
    }
  }
  // the player takes over again
  delete g.frame; g.input.update = input; g.raf = requestAnimationFrame((n) => g.frame(n));
  const s = g.st;
  return { mode: g.mode, t: Math.round(t), clock: Math.round(g.clock), idle: Math.round(idle), jobs, sum: { jobs: s.jobs, tips: s.tips, bonus: s.bonus, food: s.food, fines: s.fines, repair: s.repair, other: s.other, fuel: Math.round(fuel) }, net: Math.round(g.net() - fuel), delivered: s.delivered, log };
}
