// In the page, for the scenes of the video: a shift that has begun, a driver who knows the way, keys and fingers one can see.
export const nap = (ms) => new Promise((r) => setTimeout(r, ms));
export const G = () => window.__sim.g;
export async function until(f, ms = 30000) { const t = performance.now(); while (!f()) { if (performance.now() - t > ms) return false; await nap(50); } return true; }

/** The courier's own game, a shift begun, nobody calling and nothing planned. */
export async function shift(clock) {
  await until(() => window.__sim?.g, 90000);
  const g = G();
  await g.warm; await nap(300);
  document.querySelector('.g-panel .btn-primary')?.click();
  await nap(900);
  for (const b of document.querySelectorAll('.sheet .btn-primary')) b.click();
  await nap(300);
  quiet();
  if (clock) g.clock = clock;
  g.fuel = 0.86; g.energy = 92;
  return g;
}
export function quiet() {
  const g = G();
  g.jobs.closeCard?.(); g.jobs.offer = null; g.jobs.rest = true; g.jobs.nextT = 1e9;
  g.calls.plan.length = 0; g.street.plan.length = 0; g.street.jayT = 1e9;
}
/** Puts the car down somewhere, with nobody else in the way. */
export function put(x, z, h, v = 0, clear = 40) { const g = G(); if (clear) g.traffic.hideNear(x, z, clear); g.car.place(x, z, h); g.car.v = v; g.refreshCar(); g.traffic.hideNear(0, 0, 0); }
export function free(x, z, r) { const g = G(); for (const c of g.traffic.cars) if (Math.hypot(c.x - x, c.z - z) < r) { c.x += 4000; c.mesh.group.position.x = c.x; } }

export async function pilot(quick = 1) { (await import('/src/lab/bot.ts')).pilot(G(), quick); }
export function hold(brake = true) { const g = G(); g.input.update = () => { const i = g.input.drive; i.throttle = i.steer = 0; i.handbrake = false; i.brake = brake && g.car.v > 0.3 ? 1 : 0; }; }
/** Drives as the list says: [seconds, {throttle, steer, brake, handbrake}], one after the other. */
export function script(list) {
  const g = G(); let i = 0, t = 0;
  g.input.update = (dt) => {
    const d = g.input.drive; d.throttle = d.brake = d.steer = 0; d.handbrake = false;
    t += dt; while (i < list.length && t > list[i][0]) { t -= list[i][0]; i++; }
    if (i < list.length) Object.assign(d, list[i][1]);
  };
}
/** The way to somewhere far, so that the navigator has something to show. */
export function far(i = 0) {
  const g = G(), c = g.car, p = g.city.pois.filter((q) => q.type === 'depo').sort((a, b) => Math.hypot(b.x - c.x, b.z - c.z) - Math.hypot(a.x - c.x, a.z - c.z))[i];
  g.jobs.setDetour({ x: p.x, z: p.z, front: p.front, label: 'Depo+', r: 9 });
}

const css = `
.vk{position:fixed;left:44px;bottom:40px;z-index:99;display:grid;grid-template-columns:repeat(3,62px);gap:8px;font:800 24px/1 Inter,system-ui,sans-serif}
.vk b{display:grid;place-items:center;height:58px;border-radius:13px;background:rgba(20,17,14,.62);color:#fff;border:2px solid rgba(255,255,255,.34);box-shadow:0 5px 0 rgba(0,0,0,.45);transition:none}
.vk b.on{background:#e0322d;border-color:#ff8d84;transform:translateY(4px);box-shadow:0 1px 0 rgba(0,0,0,.45)}
.vk b.w{grid-column:1/4;font-size:19px}.vk i{visibility:hidden}
.fing{position:fixed;z-index:99;width:74px;height:74px;margin:-37px;border-radius:50%;background:rgba(255,255,255,.34);border:3px solid rgba(255,255,255,.85);pointer-events:none;box-shadow:0 0 24px rgba(0,0,0,.35)}`;
const style = () => { if (!document.getElementById('vk-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'vk-css', textContent: css })); };
/** The keyboard in the corner: whichever key is down lights up. `rows`: a list of [key, label, class]. */
export function keys(rows) {
  style();
  const el = document.createElement('div'), by = {};
  el.className = 'vk';
  for (const [k, label, cls] of rows) { const b = document.createElement(k ? 'b' : 'i'); b.textContent = label ?? ''; if (cls) b.className = cls; if (k) by[k] = b; el.append(b); }
  document.body.append(el);
  const set = (e, on) => by[e.key.length === 1 ? e.key.toLowerCase() : e.key]?.classList.toggle('on', on);
  addEventListener('keydown', (e) => set(e, true), true); addEventListener('keyup', (e) => set(e, false), true);
  return el;
}
/** Every finger on the glass is a light spot. */
export function fingers() {
  style();
  const on = new Map(), put = (e) => { const d = on.get(e.pointerId); if (d) { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; } };
  addEventListener('pointerdown', (e) => { const d = document.createElement('div'); d.className = 'fing'; document.body.append(d); on.set(e.pointerId, d); put(e); }, true);
  addEventListener('pointermove', put, true);
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, (e) => { on.get(e.pointerId)?.remove(); on.delete(e.pointerId); }, true);
}

/** Walks to a place; `run` in a hurry. True on arrival. */
export function walk(x, z, run = false, near = 1.4) {
  const g = G(), f = g.foot;
  g.input.update = () => {
    const m = g.input.move, dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz);
    m.x = m.y = 0; g.input.run = false;
    if (d < near) return;
    let a = Math.atan2(dx, dz) - f.yaw; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
    f.yaw += a * 0.12; m.x = -Math.sin(a); m.y = Math.cos(a); g.input.run = run;
  };
  return () => Math.hypot(x - f.x, z - f.z) < near;
}
export const press = (id) => { const a = []; const g = G(); for (const s of [g.jobs, g.street, g.brawl, g.wreck, g.repair, g.foot, g.places]) s?.actions?.(a); const x = a.find((o) => o.id === id); x?.run(); return !!x; };
export const acts = () => [...document.querySelectorAll('.hud-actions button')].map((b) => b.textContent.trim());
/** The camera goes its own way while the game goes on. */
export function camera(f) { const g = G(); let t = 0; g.camScene = f ? (dt) => { t += dt; const v = f(t, g); const c = g.world.camera; c.position.set(v[0], v[1], v[2]); c.up.set(0, 1, 0); c.lookAt(v[3], v[4], v[5]); if (v[6]) { c.fov = v[6]; c.updateProjectionMatrix(); } } : null; }
export const answer = (n = 0) => { const o = [...document.querySelectorAll('.talk-opt')]; if (o.length > 1) { o[Math.min(n, o.length - 1)].click(); return o.length; } return 0; };

/** On the lane beside a place at the kerb, `back` metres before it. */
export function beside(at, back = 5, v = 0) { put(at.x - at.nx * 0.5 - at.tx * back, at.z - at.nz * 0.5 - at.tz * back, Math.atan2(at.tx, at.tz), v, 0); }
/** Picks the answers one after the other, each after it could be read. */
export function replies(list, wait = 1.5) {
  let seen = null, since = 0;
  setInterval(() => {
    const o = [...document.querySelectorAll('.talk-opt')].filter((b) => b.offsetParent);
    if (o.length < 2) { seen = null; return; }
    if (seen !== o[0]) { seen = o[0]; since = performance.now(); return; }
    const t = (performance.now() - since) / 1000, b = o[Math.min(list[0] ?? 0, o.length - 1)];
    if (t > wait - 0.35) { b.style.outline = '3px solid #fff'; b.style.filter = 'brightness(1.5)'; }
    if (t > wait) { list.shift(); seen = null; b.click(); }
  }, 50);
}
/** A passenger, a post of the police or a wedding down the road; tries until there is room for it. */
export async function scene(what, n) {
  const st = G().street, was = st.next;
  if (n !== undefined) st.next = (k, all) => (k === 't' || k === 'p' ? String(n) : was.call(st, k, all));
  let ok = false;
  for (let i = 0; i < 24 && !ok; i++) { if (i % 6 === 0) { far(i / 6); await nap(600); } ok = st.start(what); if (!ok) await nap(300); }
  st.next = was;
  if (!ok) throw new Error('no room for ' + what);
  return st;
}
/** The first line of a scene is neither heard nor read: there the narrator speaks. */
export async function hush() {
  const set = (await import('/src/shared/store.ts')).save().settings, el = document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '.talk,.bubble{visibility:hidden!important}' }));
  const text = () => [...document.querySelectorAll('.talk')].find((e) => !e.hidden)?.querySelector('.talk-text')?.textContent ?? '';
  set.voice = false;
  let first = '';
  const t = setInterval(() => {
    const now = text();
    if (!first) { if (now) { first = now; set.voice = true; } return; }
    if (now !== first) { el.remove(); clearInterval(t); }
  }, 30);
}
/** The same with words instead of numbers: `list` are keys of lines (`lm.cam`) or of texts (`c.d.uy.a`); the last answer when it is not offered. */
export async function says(list, wait = 1.5) {
  const { lineOf } = await import('/src/talk/talk.ts'), { t } = await import('/src/shared/i18n.ts');
  const word = (k) => { const a = lineOf(k); return a && !a.startsWith('v.') ? a : t(k); };
  let seen = null, since = 0;
  setInterval(() => {
    const o = [...document.querySelectorAll('.talk-opt')].filter((b) => b.offsetParent);
    if (o.length < 2) { seen = null; return; }
    if (seen !== o[0]) { seen = o[0]; since = performance.now(); return; }
    const s = (performance.now() - since) / 1000, b = o.find((x) => x.textContent.trim() === word(list[0] ?? '')) ?? o.at(-1);
    if (s > wait - 0.35) { b.style.outline = '3px solid #fff'; b.style.filter = 'brightness(1.5)'; }
    if (s > wait) { list.shift(); seen = null; b.click(); }
  }, 50);
}
/** At a door with the parcel in his arms: who lives there, which story, how far off he stands. */
export async function door(role, tale, kind = 'plain', away = 1.2, more = {}) {
  const g = G(), J = g.jobs;
  let o = null;
  for (let i = 0; i < 80 && (!o || o.locked || o.parcels.length !== 1 || o.parcels[0].depo); i++) o = J.makeExpress();
  const p = o.parcels[0];
  Object.assign(p, { role, tale, kind, female: role === 'dq' || role === 'dx', home: true, name: { dy: 'Jasur', da: 'Rustam aka', dq: 'Malika', dx: 'Karomat xola' }[role] }, more);
  J.accept(o); J.job.phase = 'toDrop'; J.sync();
  window.__sim.toTarget(); g.car.v = 0; hold(); free(g.car.x, g.car.z, 26);
  await nap(300); J.job.deadline = g.time + 600;
  void J.parked();
  for (let i = 0; i < 60 && !J.door; i++) { document.querySelector('.sheet .btn-go')?.click(); await nap(120); }
  await nap(900);
  const d = J.door, a = J.npc ? J.npc.group.rotation.y : 0;
  g.foot.put(d.x + Math.sin(a) * away, d.z + Math.cos(a) * away, a + Math.PI);
  g.input.update = () => { const m = g.input.move; m.x = m.y = 0; };
  await nap(500);
  return p;
}
/** What can be done in a room: the label with these words. */
export const tap = (part) => { const e = [...document.querySelectorAll('.stage-ui .hot')].find((x) => x.textContent.includes(part)); e?.click(); return !!e; };
/** A button with these words, wherever it is. */
export const click = (part, sel = 'button') => { const e = [...document.querySelectorAll(sel)].find((x) => x.offsetParent && x.textContent.includes(part)); e?.click(); return !!e; };

/** A shift in which one story of the taxi or the tow truck rings at once; `fargo` only brings the missions along. */
export async function trade(work, key, clock) {
  await until(() => window.__sim?.g, 90000);
  const s = window.__sim.save().courier;
  Object.assign(s.ms, { n: 6, met: true, loan: null, lost: null }); s.work = work; s.decks = { wtaxi: [key], wtow: [key] };
  const g = await shift(clock), w = g.works;
  if (work !== 'fargo' && !w.t) w.other();
  remember();
  await until(() => w.m && (work === 'fargo' || w.t), 20000);
  w.m.gap = 1e9;
  if (work === 'taxi') { g.setCar(g.spec.id); g.refreshCar(); }
  if (work !== 'fargo') { g.jobs.wake(1e9); w.t.no = 0; w.t.gap = 0.1; await until(() => document.querySelector('.td-card'), 20000); }
  return g;
}
/** The lorry driver who knows the way; he answers the cards after they could be read. */
export function trucker() {
  const T = window.__haul, D = { steer: 0, throttle: 0, brake: 0, handbrake: false }, old = T.input;
  T.input = {
    drive: D, setMode() {}, dispose: () => old.dispose(),
    update() {
      const c = T.car, st = T.plan.metan.s, stop = !T.filled && T.fuel < 40 && st > T.s - 6 ? st : T.finish, left = stop - T.s;
      let v = left < 260 ? Math.max(left < 6 ? 0 : 3, Math.sqrt(Math.max(0, left - 3) * 5)) : Math.min(27, (T.path.sections[T.path.sec[Math.min(T.path.n - 1, T.spot.i + 12)]].limit / 3.6) * 1.05), want = left < 130 ? -5.6 : -1.85;
      const ahead = T.traffic.aheadOf(T.s, T.d, 3), g = T.gang.find((x) => !x.out && Math.abs(x.s - T.s) < 9);
      if (g && left > 200) want = Math.max(-4.5, Math.min(4.6, g.d));
      else if (ahead.found && ahead.gap < 60 && left > 260) { if (T.traffic.oncomingGap(T.s) > 230) want = 1.9; else v = Math.min(v, ahead.gap < 22 ? ahead.v - 1 : ahead.v + 3); }
      else if (T.d > 0 && T.rival.s < T.s + 12 && T.rival.s > T.s - 24) want = 1.9;
      if (window.__pass && T.rival.s > T.s - 22 && T.rival.s < T.s + 60 && T.traffic.oncomingGap(T.s) > 90) want = 2;
      const he = Math.atan2(Math.sin(c.heading - T.path.h[T.spot.i]), Math.cos(c.heading - T.path.h[T.spot.i])), aim = Math.max(-0.12, Math.min(0.12, (want - T.d) * 0.05));
      D.steer = Math.max(-1, Math.min(1, -(aim - he) * 9)); D.throttle = c.v < v - 0.5 ? 1 : 0; D.brake = c.v > v + 1.5 ? 1 : 0;
    },
  };
  let since = 0;
  setInterval(() => { if (!T.held || T.done) { since = 0; return; } since ||= performance.now(); if (performance.now() - since > 3200) { since = 0; document.querySelector('.fu-card .btn, .sheet .btn')?.click(); } }, 100);
}

/** Along the street at `v` m/s, `side` metres from its middle, whatever the lights say; `hunt`: a little aside for a car worth driving over. */
export function cruise(v, side = 5, hunt = false, also) {
  const g = G(), d = g.input.drive, c = g.car;
  let seg = null, dir = 1;
  g.input.update = (dt) => {
    d.handbrake = false; d.throttle = c.v < v ? 1 : 0; d.brake = c.v > v + 3 ? 0.6 : 0; d.steer = 0;
    const l = g.city.locate(c.x, c.z);
    let want = c.heading;
    if (l.seg) {
      const q = g.city.pose(l.seg, l.s, { x: 0, z: 0, tx: 0, tz: 0 });
      if (seg !== l.seg) { seg = l.seg; dir = q.tx * c.fx + q.tz * c.fz >= 0 ? 1 : -1; }
      const tx = q.tx * dir, tz = q.tz * dir, off = (c.x - q.x) * -tz + (c.z - q.z) * tx;
      want = Math.atan2(tx, tz) + Math.max(-0.35, Math.min(0.35, (off - side) * 0.06));
    }
    if (hunt) {
      let near = 42;
      for (const o of g.traffic.cars) { if (o.flat) continue; const x = o.x - c.x, z = o.z - c.z, k = Math.hypot(x, z), a = Math.atan2(x, z), e = Math.atan2(Math.sin(a - c.heading), Math.cos(a - c.heading)); if (k < near && Math.abs(e) < 0.42) { near = k; want = a; } }
    }
    const e = Math.atan2(Math.sin(want - c.heading), Math.cos(want - c.heading));
    d.steer = Math.max(-1, Math.min(1, -e * 2.2));
    also?.(dt);
  };
}

/** From in front of the car, looking back at those who follow. */
export function lookBack(far = 9, up = 2.2) { const g = G(); let y = null; camera(() => { const c = g.car, h = g.city.heightAt(c.x, c.z, 0); y = y === null ? h : y + (h - y) * 0.1; return [c.x + c.fx * far + c.fz * 1.6, y + up, c.z + c.fz * far - c.fx * 1.6, c.x - c.fx * 8, y + 1, c.z - c.fz * 8]; }); }

/** Back to the avenue where the shift began. */
let start = null;
export const remember = () => { const c = G().car; start = [c.x, c.z, c.heading]; };
export function home(v = 8) { const [x, z, h] = start; put(x, z, h, v, 60); free(x, z, 45); }
/** Those who follow sit right behind him. */
export function follow(first = 13, gap = 8) { const g = G(), c = g.car; g.works.m.gang.units.forEach((u, i) => { const d = first + i * gap; const w = i % 2 ? 2.4 : -1.2; u.x = c.x - c.fx * d - c.fz * w; u.z = c.z - c.fz * d + c.fx * w; u.heading = c.heading; u.v = c.v; if (u.body) { u.body.vx = c.fx * c.v; u.body.vz = c.fz * c.v; } }); }

/** The police are after him: `stars` of them want it, the robot drives (`quick`), a road block only when `block` says so. */
export async function hunt({ clock = 18 * 60 + 30, stars = 4, quick = 1.1, run = 6, keep = 30, flee = true, last = 1150 } = {}) {
  const g = await shift(clock), bot = await import('/src/lab/chasebot.ts'), S = g.services, C = S.chase, o = (window.__h = { stars, quick, keep, fuel: true });
  (await import('/src/lab/bot.ts')).tame(g);
  setInterval(() => {
    g.clock = Math.min(g.clock, last); g.fuel = 0.8; g.energy = 90; g.damage = Math.min(g.damage, o.keep); g.health = 100;
    if (C.w && C.w.phase === 'hunt') { C.w.stars = o.stars; C.w.unseen = 0; C.w.still = Math.min(C.w.still, o.stop ? 99 : 0.3); C.w.moreT = Math.min(C.w.moreT, 1); if (!o.block) C.blockT = 9; }
  }, 60);
  o.go = (quick) => { g.input.update = bot.runner(g, quick, true); };
  o.flee = () => { S.chase.w.t = 0.01; };
  g.endShift = () => {}; remember();
  S.pullOver('c.v.red', 40_000, true); await nap(150);
  if (flee) { o.flee(); await nap(200); if (C.w.phase !== 'hunt') C.flee(); C.w.stars = stars; }
  o.go(quick); await nap(run * 1000);
  return g;
}
/** Cameras of a chase; each is calm where the car is not. */
export function shot(kind, more = {}) {
  const g = G(); let h = g.car.heading, y = null, at = null;
  if (!kind) { camera(null); return; }
  const clear = (a, r) => free(a[0], a[1], r);
  camera((t) => {
    const c = g.car, e = Math.atan2(Math.sin(c.heading - h), Math.cos(c.heading - h)); h += e * 0.07;
    const gy = g.city.heightAt(c.x, c.z, 0); y = y === null ? gy : y + (gy - y) * 0.1;
    const fx = Math.sin(h), fz = Math.cos(h), rx = -fz, rz = fx, P = (f, r) => [c.x + fx * f + rx * r, c.z + fz * f + rz * r];
    if (kind === 'front') { const a = P(more.far ?? 11 + t * 0.2, 1 + Math.sin(t * 0.6) * 2), b = P(-8, 0); clear(a, 6); return [a[0], y + (more.up ?? 2.6), a[1], b[0], y + 0.6, b[1], more.fov ?? 52]; }
    if (kind === 'drone') { const a = P(-(more.far ?? 21), Math.sin(t * 0.35) * 5), b = P(4, 0); return [a[0], y + (more.up ?? 13), a[1], b[0], y, b[1], 56]; }
    if (kind === 'top') { const a = P(-6, 0), b = P(-2, 0); return [a[0], y + (more.up ?? 30), a[1], b[0], y, b[1], 50]; }
    if (kind === 'side') { const a = P((more.on ?? 2.5) - t * 0.5, more.r ?? 6.6), b = P(-1.5, 0); clear(a, 6); return [a[0], y + 1.1, a[1], b[0], y + 0.8, b[1], 64]; }
    if (kind === 'low') { const a = P(-6.4, 1.2 + Math.sin(t) * 0.5), b = P(6, 0); return [a[0], y + 0.75, a[1], b[0], y + 1.1, b[1], 72]; }
    // it stands by the road and lets them all go by
    if (!at) { const a = P(more.far ?? 38, more.r ?? 6.5); at = [a[0], g.city.heightAt(a[0], a[1], 0) + (more.up ?? 1), a[1]]; }
    return [...at, c.x, y + 0.8, c.z, more.fov ?? 46];
  });
}
/** A pilot: from point to point, each [x, y, z]; `gas`: 1 always, or by the wish for speed. */
export function flyBy(points, gas = 0) {
  const g = G(), i = g.input; let n = 0;
  i.update = () => {
    const m = g.sky.in; if (!m) { i.move.x = i.move.y = i.lifts = 0; return; }
    const p = points[Math.min(n, points.length - 1)], far = Math.hypot(p[0] - m.x, p[2] - m.z); if (far < (p[3] ?? 40)) n++;
    const w = Math.atan2(p[0] - m.x, p[2] - m.z), e = Math.atan2(Math.sin(w - m.heading), Math.cos(w - m.heading)), up = p[1] - m.y;
    i.move.x = Math.max(-1, Math.min(1, -e * 1.8));
    if (m.id === 'heli') { i.move.y = Math.abs(e) > 1.2 ? 0.15 : gas || Math.min(1, far / 60); i.lifts = up > 3 ? 1 : up < -3 ? -1 : 0; }
    else { i.move.y = Math.max(-0.7, Math.min(0.9, up / 40)); i.lifts = gas; }
  };
}
/** Around a machine in the air. */
export function air(kind, more = {}) {
  const g = G(); let h = null, at = null;
  if (!kind) { camera(null); return; }
  camera((t) => {
    const m = g.sky.in ?? g.sky.chute ?? g.foot; h ??= m.heading ?? 0; const e = Math.atan2(Math.sin((m.heading ?? h) - h), Math.cos((m.heading ?? h) - h)); h += e * 0.05;
    const fx = Math.sin(h), fz = Math.cos(h), P = (f, r) => [m.x + fx * f - fz * r, m.z + fz * f + fx * r], d = more.far ?? 15;
    if (kind === 'front') { const a = P(d, more.r ?? 5); return [a[0], m.y + (more.up ?? 1), a[1], m.x, m.y + 1.2, m.z, more.fov ?? 58]; }
    if (kind === 'side') { const a = P(more.f ?? 2 - t * 0.6, d); return [a[0], m.y + (more.up ?? 2.5), a[1], m.x, m.y + 1.2, m.z, more.fov ?? 58]; }
    if (kind === 'high') { const a = P(-d, 0); return [a[0], m.y + (more.up ?? 11), a[1], m.x + fx * 6, m.y, m.z + fz * 6, more.fov ?? 62]; }
    if (!at) { const a = P(more.far ?? 90, more.r ?? 16); at = [a[0], m.y + (more.up ?? -4), a[1]]; }
    return [...at, m.x, m.y + 1, m.z, more.fov ?? 40];
  });
}
/** On board of `id`, at x, y, z. */
export async function aboard(id, x, y, z, h, v = 0) {
  const g = G(), s = g.sky; if (!g.foot.active) g.foot.enter();
  g.mesh.fill(x, z); const m = s.make(id, x, 0, z, h, true); s.parked.push(m); g.foot.put(m.x + 2.6, m.z, 0); s.board(m);
  m.x = x; m.z = z; m.heading = h; if (y > 3) { m.y = y; s.up = true; } s.spin = 1; s.v = v; s.vx = Math.sin(h) * v; s.vz = Math.cos(h) * v; return m;
}
