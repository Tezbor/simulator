// The chases of 28 December, for short upright films: a parcel the whole district is after, which car gets away, and a run on foot.
const SEC = process.env.SEC ? +process.env.SEC : 0;
/** Nothing on the picture but the stars. */
export const css = '.hud-actions,.toasts,.g-panel,.hud-tip,.hud-hint,.hud-nav,.hud-top,.minimap,.hud-place,.hud-speed,.hud-view,.map-credit,.crew,.hud-btn,.mate,.hud-pill,.map-frozen,.strikes,.hud-alert,.hud-toots,.hud-nitro,.hud-slide,.hud-gauges,.hud-bottom,.bubbles,.fx-hit{visibility:hidden!important} .hud-stars{visibility:visible!important;top:92px!important;right:0!important;left:0!important;justify-content:center;gap:4px!important} ' +
  '.hud-stars span{width:36px!important;height:36px!important} .hud-stars .on,.hud-stars .on *{animation:none!important;color:#ffc928!important;fill:#ffc928!important;opacity:1!important}';
const cars = ['spark', 'cobalt', 'm5', 'g63'];
/** One car, the same police: `cams` is a list of [camera, seconds]. */
const escape = (car, on, opt, cams, end) => ({
  car, max: 200, css, courier: { cars: ['spark', car], on, kit: on, plate: opt.plate ?? '01 777 UZZ', plates: [opt.plate ?? '01 777 UZZ'], money: 86_400_000, sticker: opt.logo ?? true },
  setup: async (o) => { const H = await import('/tools/video/help.js'); window.H = H; await H.hunt(o); }, arg: opt,
  play: async (r) => {
    for (const [cam, sec, more] of cams) { await r.ev(([c, m]) => window.H.shot(c, m), [cam, more ?? {}]); r.mark(cam || 'own'); await r.frames(SEC || sec); }
    await end?.(r);
    r.log = await r.ev(() => { const g = window.H.G(), C = g.services.chase; return { kmh: g.car.kmh | 0, stars: C.stars, units: g.services.units.length, mode: g.mode }; });
  },
});
export const CHASES = {
  /** He does not stop, and there are more and more of them. In the end somebody only wants his parcel. */
  run: {
    car: 'cobalt', max: 260, css, courier: { on: [], cars: ['spark', 'cobalt'] },
    setup: async () => { const H = await import('/tools/video/help.js'); window.H = H; await H.hunt({ clock: 17 * 60 + 40, stars: 2, quick: 0.6, run: 1.5, flee: false }); },
    play: async (r) => {
      const cam = async (c, sec, id, more = {}) => { await r.ev(([k, m]) => window.H.shot(k, m), [c, more]); r.mark(id); await r.frames(SEC || sec); };
      await cam(null, 5, 'calm');
      await r.ev(() => { const h = window.__h; h.flee(); h.go(1.15); });
      await cam(null, 7, 'flee'); await r.ev(() => { window.__h.stars = 3; }); await cam('front', 7, 'three');
      await r.ev(() => { window.__h.stars = 5; }); await r.off(5); await cam('drone', 8, 'five'); await cam('side', 5, 'side');
      await r.ev(() => { window.__h.block = true; window.H.G().services.chase.blockT = 0.1; });
      await r.off(async () => { const C = window.H.G().services.chase, c = window.H.G().car; await window.H.until(() => C.block && Math.hypot(C.block.x - c.x, C.block.z - c.z) < 95, 60000); });
      await cam(null, 8, 'block'); await cam('low', 5, 'low'); await cam('front', 7, 'last');
      // that is enough: he stops, and the officer comes to the window
      await r.ev(() => { const h = window.__h, g = window.H.G(), C = g.services.chase; h.block = false; h.stop = true; window.H.hold(); C.shoutT = 1e9;
        C.talk = async () => { window.__talk = true; C.talk = async () => {}; const o = g.services.units.flatMap((u) => u.crew)[0]; window.__o = o; if (o) o.p.pose = 'hips'; }; });
      await cam('front', 4, 'stop', { far: 7 });
      await r.off(async () => { await window.H.until(() => window.__talk, 30000); });
      await r.ev(() => { const g = window.H.G(), c = g.car, o = window.__o; for (const u of g.services.units) if (Math.hypot(u.x - c.x - c.fx * 4, u.z - c.z - c.fz * 4) < 4.5) { u.x += c.fx * 30; u.z += c.fz * 30; } const y = g.city.heightAt(c.x, c.z, 0), rx = -c.fz, rz = c.fx, h = Math.atan2(c.fx, c.fz) + Math.PI, all = g.services.units.flatMap((u) => u.crew);
        window.H.free(c.x + c.fx * 5, c.z + c.fz * 5, 9); g.world.scene.traverse((x) => { if (x.isSprite && Math.hypot(x.getWorldPosition(x.position.clone()).x - c.x, x.getWorldPosition(x.position.clone()).z - c.z) < 4) x.material.opacity = 0; });
        setInterval(() => all.forEach((w, i) => { const f = i ? 5.4 + i * 0.5 : 4.4, k = i ? (i % 2 ? 1.1 : -1.3) : 0.1; w.x = w.tx = c.x + c.fx * f + rx * k; w.z = w.tz = c.z + c.fz * f + rz * k; w.after = null; w.done = true; w.p.group.rotation.y = h; w.p.pose = i ? 'fold' : 'ask'; }), 16);
        window.H.camera((t) => [c.x + c.fx * (2.1 + t * 0.03) - rx * 0.25, y + 1.62, c.z + c.fz * (2.1 + t * 0.03) - rz * 0.25, o.x, y + 1.45, o.z, 48]); });
      r.mark('window'); await r.frames(0.6); await r.ev(() => window.H.G().mouth.say('cq.2', window.__o, 'b-angry', true)); await r.frames(4);
      r.mark('reply'); await r.ev(() => window.H.G().mouth.say('q.5', { x: window.H.G().car.x, z: window.H.G().car.z }, 'b-me', true)); await r.frames(4);
    },
  },
  eSpark: escape('spark', [], { clock: 12 * 60, stars: 4, quick: 0.62, run: 4, plate: '01 K 482 HB', last: 800 }, [[null, 5], ['front', 6], ['side', 4]], async (r) => { await r.ev(() => { window.__h.stop = true; window.H.hold(); }); await r.ev(() => window.H.shot('drone', { far: 11, up: 7 })); r.mark('caught'); await r.frames(5); }),
  eCobalt: escape('cobalt', ['k3', 's1', 'w4'], { clock: 17 * 60 + 30, stars: 5, quick: 0.95, plate: '01 100 TEZ' }, [[null, 6], ['front', 6], ['drone', 5], ['low', 5]]),
  eM5: escape('m5', ['p9', 'n1', 's3', 'w4', 'k6', 't3', 'b3'], { clock: 19 * 60 + 25, stars: 5, quick: 1.35, last: 1172 }, [[null, 5], ['front', 6], ['side', 5], ['drone', 5], ['low', 6]]),
  eG63: escape('g63', ['p10', 'w1', 'n5'], { clock: 18 * 60 + 40, stars: 5, quick: 1.2, plate: '01 007 BOS' }, [[null, 7], ['front', 6], ['drone', 5], ['low', 5]]),
  /** The shop in the garage: an ordinary car becomes one everybody looks at. */
  tune: {
    car: 'm5', max: 200, css: '.toasts{opacity:0!important}', courier: { cars: ['spark', 'cobalt', 'm5'], delivered: 5200, money: 186_400_000, on: [], kit: [], sticker: false, plate: '01 777 UZZ', plates: ['01 777 UZZ'] },
    setup: async () => { const H = await import('/tools/video/help.js'); window.H = H; await H.until(() => window.__sim?.g, 90000); const g = window.__sim.g; await g.warm; await H.nap(1500); g.garage.front(); await H.nap(700); window.__log = [...document.querySelectorAll('.sf-door')].map((b) => b.textContent); H.click('Rang', '.sf-door'); await H.nap(700); },
    play: async (r) => {
      r.log = await r.ev(() => [window.__log, [...document.querySelectorAll('.sh-tab')].map((b) => b.textContent)]);
      await r.frames(0.7);
      for (const [tab, item] of [[null, 'Binafsha'], ['Disk', 'Oltin disk'], ['Spoyler', 'Poyga qanoti'], ['Stiker', 'Chaqmoq'], ['Neon', 'Moviy'], ['Nitro', 'Nitro 3']]) {
        if (tab) { await r.ev((x) => window.H.click(x, '.sh-tab'), tab); await r.frames(0.45); }
        r.mark(tab ?? 'Rang'); await r.ev((x) => window.H.click(x, '.sh-item'), item); await r.frames(0.75); await r.ev(() => document.querySelector('.sh-panel .btn-go')?.click()); await r.frames(1.0);
      }
      r.mark('done'); await r.frames(2);
    },
  },
  /** Without the car: he runs with three parcels, two officers behind him who have had plov for lunch. */
  legs: {
    car: 'cobalt', max: 220, css, courier: { cars: ['spark', 'cobalt'], on: ['h1'], kit: ['h1'] },
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.hunt({ clock: 16 * 60 + 30, stars: 4, quick: 0.7, run: 3 }), S = g.services, C = S.chase, city = g.city;
      C.talk = async () => {}; C.shoutT = 2; H.hold(); g.car.v = 0; await H.nap(200);
      const l = city.nearestSeg(g.car.x, g.car.z), q = city.pose(l.seg, l.s, { x: 0, z: 0, tx: 0, tz: 0 }), dir = q.tx * g.car.fx + q.tz * g.car.fz >= 0 ? 1 : -1, tx = q.tx * dir, tz = q.tz * dir, w = l.seg.road.half + 2.6;
      const at = (f, r = w) => [q.x + tx * f - tz * r, q.z + tz * f + tx * r]; window.__at = at; window.__h.stop = true;
      window.__acts = H.acts(); H.press('out') || H.click('tushish'); await H.nap(1200);
      const f = g.foot, a = at(0); f.put(a[0], a[1], Math.atan2(tx, tz)); f.carry(true, 3);
      const u = S.units.filter((x) => x.kind === 'police').slice(0, 2); u.forEach((x, i) => { const p = at(-14 - i * 9, l.seg.road.half - 1.6); x.x = p[0]; x.z = p[1]; x.heading = Math.atan2(tx, tz); x.v = 0; x.crew.length || S.crew(x, 1, f.x, f.z); });
      const O = (window.__cops = u.flatMap((x) => x.crew).slice(0, 2)); O.forEach((o, i) => { const p = at(-5 - i * 2.2, w + (i ? 0.7 : -0.5)); o.x = p[0]; o.z = p[1]; o.wind = 1e9; o.after = () => ({ x: f.x + (i ? 0.8 : 0), z: f.z }); });
      window.__gap = 3.4; setInterval(() => { C.held = 0; O.forEach((o, i) => { if (!window.__tired) { o.puff = 0; const d = Math.hypot(o.x - f.x, o.z - f.z); o.speed = Math.max(1, f.pace + (d - window.__gap - i * 1.7) * 1.2); } }); }, 40);
      const e = at(160); H.walk(e[0], e[1], true); await H.nap(1500);
    },
    play: async (r) => {
      const cam = async (id, sec, code) => { await r.ev(code); r.mark(id); await r.frames(SEC || sec); };
      await cam('front', 9, () => { const f = window.H.G().foot; window.H.camera((t) => { const h = f.heading, x = Math.sin(h), z = Math.cos(h); return [f.x + x * (4.4 + t * 0.1) - z * 0.9, f.y + 1.45, f.z + z * (4.4 + t * 0.1) + x * 0.9, f.x - x * 2.5, f.y + 1.15, f.z - z * 2.5, 52]; }); });
      await cam('own', 5, () => window.H.camera(null));
      await cam('side', 6, () => { const f = window.H.G().foot; window.H.camera((t) => { const h = f.heading, x = Math.sin(h), z = Math.cos(h); return [f.x - x * 2.2 + z * 7.6, f.y + 1.4, f.z - z * 2.2 - x * 7.6, f.x - x * 2.2, f.y + 1.05, f.z - z * 2.2, 60]; }); });
      await r.ev(() => { window.__tired = true; const g = window.H.G(); g.services.chase.shoutT = 1e9; for (const o of window.__cops) { o.puff = 1e9; o.p.pose = 'hips'; } window.__cops[1].x += 0.9; setInterval(() => { for (const u of g.services.units) for (const w of u.crew) if (!window.__cops.includes(w)) { w.x = w.tx = window.__cops[0].x + 40; w.after = null; } }, 16); g.mouth.say('cq.3', window.__cops[0], 'b-angry', true); });
      await cam('tired', 6, () => { const o = window.__cops[0], h = o.p.group.rotation.y, a = [o.x + Math.sin(h + 0.4) * 3.6, 1.4, o.z + Math.cos(h + 0.4) * 3.6]; window.H.camera((t) => [...a, o.x, 1.2, o.z, 46 - t]); });
      r.log = await r.ev(() => ({ acts: window.__acts, cops: window.__cops.map((o) => [o.puff, o.wind, o.speed]), pace: window.H.G().foot.pace, mode: window.H.G().mode }));
    },
  },
  /** A watermelon meets the windscreen of a patrol car. */
  melon: {
    car: 'cobalt', max: 200, css, courier: { cars: ['spark', 'cobalt'], on: ['h1'], kit: ['h1'] },
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.hunt({ clock: 16 * 60 + 30, stars: 3, quick: 0.7, run: 3 }), S = g.services, C = S.chase, c = g.car;
      C.talk = async () => {}; C.shoutT = 1e9; H.hold(); c.v = 0; window.__h.stop = true; await H.nap(300); H.press('out') || H.click('tushish'); await H.nap(1200);
      const f = g.foot, u = (window.__u = S.units.find((x) => x.kind === 'police')), fx = c.fx, fz = c.fz, h = Math.atan2(fx, fz);
      f.put(c.x + fx * 6 - fz * 1, c.z + fz * 6 + fx * 1, h); H.free(c.x, c.z, 60);
      for (const x of [...S.units]) if (x !== u) S.remove(x);       window.__hold = () => { u.x = f.x + fx * 8.2; u.z = f.z + fz * 8.2; u.heading = h + Math.PI; u.v = 0; u.path = null; if (u.body) u.body.v = 0; u.crew.forEach((o, i) => { const s = i ? 1.5 : -1.5; o.x = o.tx = u.x + fz * s + fx * 0.6; o.z = o.tz = u.z - fx * s + fz * 0.6; o.after = null; o.puff = 1e9; o.p.group.rotation.y = h + Math.PI; }); };
      S.crewSpots = () => [{ x: u.x, z: u.z, puff: 9 }];
      setInterval(window.__hold, 16); g.input.update = () => { const m = g.input.move; m.x = m.y = 0; };
      const T = g.brawl.things; for (const o of [...T.list]) T.remove(o); T.add('melon', f.x + fx * 0.8, 0.15, f.z + fz * 0.8); await H.nap(500);
      H.camera((t) => [f.x - fx * 4.4 - fz * 1.3, 1.9, f.z - fz * 4.4 + fx * 1.3, f.x + fx * 6, 0.9, f.z + fz * 6, 50]);
    },
    play: async (r) => {
      await r.frames(0.6); r.mark('grab'); await r.off(async () => { const g = window.H.G(); await window.H.until(() => g.foot.free, 9000); }); await r.ev(() => window.H.G().brawl.tap('grab')); await r.frames(0.6); await r.ev(() => { const b = window.H.G().brawl; if (!b.held) b.tap('grab'); }); await r.frames(0.8);
      await r.ev(() => { const g = window.H.G(), f = g.foot; f.heading = f.yaw = Math.atan2(window.__u.x - f.x, window.__u.z - f.z); });
      r.mark('throw'); await r.ev(() => window.H.G().brawl.tap('grab')); await r.frames(0.62);
      await r.ev(() => { const g = window.H.G(), u = window.__u, x = Math.sin(u.heading), z = Math.cos(u.heading); window.H.camera((t) => [u.x + x * 5 + z * 2.2, 1.7, u.z + z * 5 - x * 2.2, u.x, 0.8, u.z, 46]); }); r.mark('mess'); await r.ev(() => { for (const o of window.__u.crew) o.p.pose = 'fright'; }); await r.frames(3);
      r.log = await r.ev(() => { const g = window.H.G(); return { things: g.brawl.things.list.map((o) => [o.kind, o.state]), held: g.brawl.held?.kind, mode: g.mode }; });
    },
  },
  /** The bride rang for a taxi; her brothers were quicker than the camera. */
  bride2: {
    car: 'cobalt', max: 260, css, courier: { on: ['k3', 'w4'], kit: ['k3', 'w4'] },
    setup: async () => { const H = await import('/tools/video/help.js'); window.H = H; await H.trade('taxi', 'tx.bride', 17 * 60 + 40); H.hold(); },
    play: async (r) => {
      r.mark('card'); await r.frames(3.4); await r.ev(() => document.querySelector('.td-card .btn-go').click()); await r.off(1);
      await r.off(async () => { const H = window.H, g = H.G(); await H.until(() => g.target); window.__sim.toTarget(); await H.nap(100); });
      r.mark('in'); await r.frames(5);
      await r.off(async () => { const H = window.H, g = H.G(), bot = await import('/src/lab/chasebot.ts'); await H.until(() => g.works.m.gang.units.length, 20000); H.home(12); setInterval(() => { g.damage = Math.min(g.damage, 26); g.fuel = 0.8; g.health = 100; }, 100); g.input.update = bot.runner(g, 1.05, true); await H.nap(900); H.follow(11, 7); H.shot('front', { far: 7.5 }); });
      r.mark('front'); await r.frames(7); await r.ev(() => window.H.shot(null)); r.mark('own'); await r.frames(6); await r.ev(() => window.H.shot('side')); r.mark('side'); await r.frames(4); await r.ev(() => window.H.shot('drone', { far: 15, up: 9 })); r.mark('drone'); await r.frames(5);
      r.log = await r.ev(() => window.H.G().works.m.gang.units.length);
      await r.off(async () => { const H = window.H, g = H.G(), m = g.works.m; H.shot(null); for (let i = 0; i < 60 && m.gang.units.length && !g.target; i++) { for (const u of m.gang.units) m.gang.struck(u.x, u.z, 5); await H.nap(300); } });
      await r.off(async () => { const H = window.H, g = H.G(); await H.until(() => g.target && !g.street.scene, 20000); window.__sim.toTarget(); H.hold(); H.replies([0, 0, 0], 1.4); await H.until(() => g.street.scene, 9000); }); r.mark('meet'); await r.frames(9, () => !window.H.G().street.scene);
      await r.off(async () => { const H = window.H, g = H.G(); await H.until(() => g.target && !g.street.scene, 20000); window.__sim.toTarget(); H.hold(); await H.until(() => g.street.scene, 9000); }); r.mark('groom'); await r.frames(9, () => !window.H.G().street.scene);
    },
  },
  /** The bride at the kerb, and she is in a hurry. */
  brideIn: {
    car: 'cobalt', max: 160, css, courier: { on: ['k3', 'w4'], kit: ['k3', 'w4'] },
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H; const g = await H.shift(17 * 60 + 40), { lookOf } = await import('/src/courier/missions.ts'); H.hold(); g.car.v = 0; H.free(g.car.x, g.car.z, 40);
      void g.street.show('kelin', async (s, on) => { const q = on.at(3.4, 1.6), c = g.car; window.__b = on.add('kelin', lookOf('kelin'), q.x, q.z, Math.atan2(c.fx, c.fz)); window.__q = q; await H.nap(60000); });
      await H.until(() => window.__b, 9000);
      const c = g.car, q = window.__q, y = g.city.heightAt(q.x, q.z, 0); { (await import('/src/courier/bazm.ts')).veil(window.__b); window.__b.pose = 'wave'; }
      H.camera((t) => [q.x + c.fx * (3.6 - t * 0.3) - c.fz * 0.3, y + 1.5, q.z + c.fz * (3.6 - t * 0.3) + c.fx * 0.3, q.x, y + 1.25, q.z, 44]);
    },
    play: async (r) => { r.mark('bride'); await r.frames(5); r.log = await r.ev(() => Object.keys(window.__b)); },
  },
};
