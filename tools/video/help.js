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
