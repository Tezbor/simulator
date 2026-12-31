// The scenes of the highlights video. `setup` runs in the page before filming, `play` films.
import { CHASES, css as BARE } from './chases.mjs';
import { NEWS } from './news.mjs';
import { HEIST } from './heist.mjs';
const SEC = process.env.SEC ? +process.env.SEC : 0;
/** Goes on with the story at the step the save says. */
const goOn = async () => {
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 300 && !document.querySelector('.st-title .btn-primary'); i++) await nap(200);
  await nap(800);
  document.querySelector('.st-title .btn-primary').click();
};
const story = (at, more = {}) => ({ route: 'story', save: { story: { at, film: true, seen: ['roam'], ...more } }, setup: goOn, calm: 0 });
const arrows = [[null], ['ArrowUp', '↑'], [null], ['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→'], [' ', 'Space', 'w']];

/** A page of the site, looked through from the top to the bottom. */
const page = (route, there, far, save = {}) => ({
  route, save, css: '.toasts{display:none}',
  setup: `async () => { const H = await import('/tools/video/help.js'); window.H = H; await H.until(() => document.querySelectorAll('${there}').length > 1, 20000); await H.nap(1200); }`,
  play: async (r) => {
    const h = await r.ev(() => { const e = window.__page = [...document.querySelectorAll('*')].find((x) => x.scrollHeight - x.clientHeight > 40 && /auto|scroll/.test(getComputedStyle(x).overflowY)) ?? document.scrollingElement; return e.scrollHeight - e.clientHeight; });
    await r.frames(1.6);
    const to = Math.min(h, far);
    for (let i = 1; i <= 120; i++) { const k = i / 120, q = k * k * (3 - 2 * k); await r.ev((t) => { window.__page.scrollTop = t; }, to * q); await r.frames(1 / 30); }
    await r.frames(1.2); r.log = h;
  },
});
/** Looks at one place of a city from the air. */
const town = (city, clock, at, cam) => ({
  courier: { city }, css: '.hud,.bubbles,.toasts,.mate,.ms-card{display:none!important}', max: 160,
  setup: `async () => { const H = await import('/tools/video/help.js'); window.H = H; const g = await H.shift(${clock}); H.put(${at[0]}, ${at[1]}, 0, 0, 0); H.hold(); g.mesh.fill?.(${at[0]}, ${at[1]}); await H.nap(3500); g.carMesh.group.visible = false; const cam = ${String(cam)}; H.camera((t) => cam(t)); }`,
  play: (r) => r.frames(SEC || 7),
});
/** One of the games on a field, against bots; he aims at whatever is nearest. */
const game = (kind) => ({
  car: kind === 'ball' ? 'cobalt' : 'g63', max: 200, css: '.toasts,.fd-picks,.dr-quit,.ta-fire{display:none!important}',
  setup: `async () => {
    const H = await import('/tools/video/help.js'); window.H = H; const g = await H.shift(13 * 60), m = await import('/src/courier/field.ts'), kind = '${kind}';
    g.derby = new m.Field(g, kind, m.alone(kind)); await H.nap(800); const D = g.derby, inp = g.input;
    const steer = () => {
      if (!D.on) return; const c = g.car; let to = null, best = 1e9;
      if (kind === 'ball') { const b = D.ball.mesh.position, s = D.me.side ? -1 : 1, gx = b.x - s * 5; to = Math.hypot(gx - c.x, b.z - c.z) > 6 && (b.x - c.x) * s < 2 ? { x: gx, z: b.z + 4 } : b; }
      else for (const f of D.foes.values()) { if (f === D.me || (f.side >= 0 && f.side === D.me.side)) continue; const p = D.at(f); if (!p) continue; const q = D.active ? D : c, d = Math.hypot(p.x - q.x, p.z - q.z); if (d < best) { best = d; to = p; } }
      if (!to) return;
      if (D.active) { D.yaw += Math.atan2(Math.sin(Math.atan2(to.x - D.x, to.z - D.z) - D.yaw), Math.cos(Math.atan2(to.x - D.x, to.z - D.z) - D.yaw)) * 0.1; inp.move.x = Math.sin(performance.now() / 900) * 0.7; inp.move.y = best > 12 ? 1 : -0.2; D.holding = best < 30; return; }
      const e = Math.atan2(Math.sin(Math.atan2(to.x - c.x, to.z - c.z) - c.heading), Math.cos(Math.atan2(to.x - c.x, to.z - c.z) - c.heading)), d = inp.drive; d.steer = Math.max(-1, Math.min(1, -e * 2)); d.throttle = Math.abs(e) > 1.7 ? 0.45 : 1; d.brake = 0; d.handbrake = Math.abs(e) > 1.4 && c.v > 9; D.holding = kind === 'war' && Math.abs(e) < 0.5;
    };
    inp.update = steer; await H.until(() => D.on, 20000);
  }`,
  play: async (r) => { r.mark('go'); await r.frames(SEC || 16); },
});
export const SCENES = {
  ...CHASES, ...NEWS, ...HEIST,
  /** The film before the story: a wet night, a debt, a car that nearly does not stop. */
  film: { route: 'story', setup: goOn, calm: 0, max: 220, play: (r) => r.frames(SEC || 44) },
  /** Five people in one room. */
  room: { ...story('room'), play: (r) => r.frames(SEC || 24) },
  /** The Li outside, and the one who drives it. */
  street: { ...story('street'), play: (r) => r.frames(SEC || 34) },
  /** Azamat, the contract, Sodiq, the red shirt. */
  office: {
    ...story('office'), max: 220,
    play: (r) => r.frames(SEC || 78, () => {
      const b = document.querySelector('.st-desk button'), t = performance.now();
      if (b && t - (window.__sig ?? 0) > 1300) { if (window.__sig) b.click(); window.__sig = t; }
      return false;
    }),
  },
  /** With the keyboard: gas, change of lane, a slide, the horn. */
  keys: {
    car: 'lacetti',
    setup: async (rows) => { const H = await import('/tools/video/help.js'); const g = await H.shift(9 * 60 + 40); H.keys(rows); window.H = H; g.car.v = 3; },
    arg: arrows,
    play: async (r) => {
      const k = r.page.keyboard, tap = async (key, sec) => { await k.down(key); await r.frames(sec); await k.up(key); };
      await r.frames(0.5);
      await k.down('ArrowUp'); await r.frames(2.4);
      await tap('ArrowLeft', 0.34); await r.frames(0.55); await tap('ArrowRight', 0.36); await r.frames(1.2);
      await tap('h', 0.3); await r.frames(1.0);
      await k.up('ArrowUp'); await k.down(' '); await k.down('ArrowLeft'); await r.frames(1.5);
      await k.up(' '); await k.up('ArrowLeft'); await k.down('ArrowUp'); await r.frames(2.2); await k.up('ArrowUp');
      await tap('ArrowDown', 1.0);
    },
  },
  /** With two thumbs, and then on foot. */
  phone: {
    view: 'phone', car: 'lacetti', subs: false,
    setup: async () => { const H = await import('/tools/video/help.js'); const g = await H.shift(17 * 60 + 10); H.fingers(); window.H = H; Element.prototype.setPointerCapture = () => {}; setInterval(() => { const c = g.car; H.free(c.x - c.fx * 16, c.z - c.fz * 16, 15); }, 150); },
    play: async (r) => {
      // the fingers are made in the page itself: from outside, some land beside their mark while a picture is taken
      const box = (sel) => r.ev((s) => { const b = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, sel), at = new Map();
      const send = (type, id) => r.ev(([type, id, [x, y]]) => {
        const held = (window.__held ??= {}), el = held[id] ?? document.elementFromPoint(x, y);
        held[id] = el;
        el.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true, buttons: type === 'pointerup' ? 0 : 1 }));
        if (type === 'pointerup') { delete held[id]; el.click?.(); }
      }, [type, id, at.get(id)]);
      const down = async (id, p) => { at.set(id, typeof p === 'string' ? await box(p) : p); await send('pointerdown', id); };
      const move = async (id, x, y) => { at.set(id, [x, y]); await send('pointermove', id); };
      const up = (id) => send('pointerup', id);
      const tap = async (id, sel, sec = 0.2) => { await down(id, sel); await r.frames(sec); await up(id); };
      await r.frames(0.5);
      await down(1, '.ctl-gas'); await r.frames(1.8);
      await tap(2, '.ctl-left', 0.3); await r.frames(0.7);
      await tap(2, '.ctl-right', 0.2); await r.frames(1.3);
      r.mark('brake'); await up(1); await down(1, '.ctl-brake'); await r.frames(4, () => window.__sim.g.car.kmh < 0.7); await up(1);
      await r.frames(0.4);
      r.mark('out');
      const b = await r.ev(() => { const e = [...document.querySelectorAll('.hud-actions button')].find((x) => /tushish/.test(x.textContent)), q = e?.getBoundingClientRect(); return q && [q.x + q.width / 2, q.y + q.height / 2]; });
      if (b) { await down(1, b); await r.frames(0.15); await up(1); }
      await r.frames(1.3);
      r.mark('foot');
      await down(1, [100, 690]);
      for (let i = 1; i <= 8; i++) { await move(1, 100 + i * 1.2, 690 - i * 10); await r.frames(0.05); }
      await r.frames(1.3); await tap(2, '.tap-jump', 0.2); await r.frames(1.1); await tap(2, '.tap-jump', 0.2); await r.frames(0.9);
      await up(1); await r.frames(0.5);
    },
  },
  /** An offer, the way, the parcel, the door, the money. */
  job: {
    car: 'spark', max: 240,
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.shift(10 * 60 + 5);
      const J = g.jobs; let best = null, bd = 1e9;
      for (let i = 0; i < 160; i++) {
        const o = J.makeExpress(); if (!o || o.locked || o.parcels.length !== 1 || o.parcels[0].depo) continue;
        const f = o.from.front, d = Math.hypot(f.cx - g.car.x, f.cz - g.car.z), p = o.parcels[0]; p.home = true; p.mood = 'nice'; p.tale = null; p.kind = 'plain'; if (p.to.kind !== 'apart' && p.to.kind !== 'mahalla') continue;
        if (d > 120 && d < bd) { bd = d; best = o; }
      }
      window.__o = best; H.replies([0, 0, 0, 0, 0, 0], 1.1);
      H.script([[1.2, { throttle: 0.7 }], [99, { throttle: 0.25 }]]);
    },
    play: async (r) => {
      await r.frames(0.6);
      await r.ev(() => { const g = window.__sim.g; g.jobs.rest = false; g.jobs.ring(window.__o); g.jobs.rest = true; });
      r.mark('card'); await r.frames(2.6);
      await r.ev(() => { document.querySelector('.offer-card .btn-go').click(); return window.H.pilot(1.15); });
      r.mark('way'); await r.frames(7);
      await r.off(async () => { const g = window.__sim.g; window.__sim.toTarget(); g.car.v = 0; window.H.hold(); await window.H.nap(700); });
      r.mark('pickup'); await r.frames(1);
      const step = () => {
        const g = window.__sim.g, J = g.jobs, all = [...document.querySelectorAll('.sheet-wrap:not(.out) .sheet button')].filter((x) => !x.disabled), code = J.job?.parcels?.map((p) => p.code) ?? [];
        const b = all.find((x) => code.some((c) => x.textContent.replace(/\D/g, '') === c)) ?? all.find((x) => /btn-primary|btn-go/.test(x.className)) ?? all.find((x) => /btn/.test(x.className));
        window.__t = (window.__t ?? 0) + 1;
        if (b && window.__t > 26) { window.__t = 0; b.click(); return false; }
        if (g.blocking || J.flow) return J.job?.phase === window.__want;
        const a = []; J.actions(a);
        if (a.length && window.__t > 14) { window.__t = 0; a[0].run(); return false; }
        if (g.mode === 'foot') { const to = J.door ?? g.car; window.H.walk(to.x, to.z, false, 1.5); if (!J.door && Math.hypot(g.foot.x - g.car.x, g.foot.z - g.car.z) < 3) window.H.press?.('in'); }
        return J.job?.phase === window.__want || (window.__want === 'done' && !J.job);
      };
      await r.ev(() => { window.__want = 'toDrop'; }); await r.frames(26, step);
      r.mark('drop'); await r.frames(1.2);
      await r.off(async () => { const g = window.__sim.g; window.__sim.toTarget(); g.car.v = 0; window.H.hold(); await window.H.nap(700); });
      r.mark('door'); await r.ev(() => { window.__want = 'done'; }); await r.frames(40, step);
      r.mark('paid'); await r.frames(3);
      r.log = await r.ev(() => ({ phase: window.__sim.g.jobs.job?.phase, mode: window.__sim.g.mode, toast: document.querySelector('.toasts')?.textContent }));
    },
  },
  /** Out of the car: run, jump, pick up, throw, tell off. */
  foot: {
    car: 'cobalt',
    setup: async (rows) => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.shift(11 * 60); H.hold(); await H.nap(400); H.keys(rows);
      [...document.querySelectorAll('.hud-actions button')].find((b) => /tushish/.test(b.textContent))?.click();
      await H.nap(1600);
      const f = g.foot, w = Math.atan2(g.car.fx, g.car.fz); f.x += -g.car.fz * 2.2; f.z += g.car.fx * 2.2; f.yaw = f.heading = w;
      g.input.update = Object.getPrototypeOf(g.input).update;
      // a tomato on the way, and somebody who will not like it
      const at = (l, q = 0) => [f.x + Math.sin(w) * l - Math.cos(w) * q, f.z + Math.cos(w) * l + Math.sin(w) * q];
      const T = g.brawl.things; for (const o of [...T.list]) T.remove(o);
      const [tx, tz] = at(23.5, 0.1); window.__tom = T.add('tomato', tx, 0.17, tz);
      window.__near = () => g.peds.list.filter((p) => p.mesh?.group?.visible !== false).map((p) => [Math.round((p.x - f.x) * Math.sin(w) + (p.z - f.z) * Math.cos(w)), Math.round((p.x - f.x) * -Math.cos(w) + (p.z - f.z) * Math.sin(w)), p.role, p.state]).filter((q) => Math.hypot(q[0], q[1]) < 45);
      const man = g.peds.list.find((p) => p.role === 'none' && !p.p.look.female && p.p.look.age !== 'child' && p.p.look.age !== 'elder' && p.state === 'walk');
      const [mx, mz] = at(30.5, 0.25);
      if (man) { man.link = null; man.next = null; man.x = mx; man.z = mz; man.heading = w; g.peds.watch(man, 'phone', 60); man.heading = w; }
      window.__man = man;
      await H.nap(400);
    },
    arg: [['q', 'Q'], ['w', 'W'], ['g', 'G'], ['a', 'A'], ['s', 'S'], ['d', 'D'], ['Shift', 'Shift', 'w'], [' ', 'Space', 'w']],
    play: async (r) => {
      const k = r.page.keyboard, tap = async (key, sec = 0.16) => { await k.down(key); await r.frames(sec); await k.up(key); };
      const gone = () => r.ev(() => { const g = window.__sim.g, o = window.__tom; return Math.hypot(o.x - g.foot.x, o.z - g.foot.z); });
      await r.frames(0.4);
      await k.down('w'); await r.frames(0.9); await k.down('Shift'); await r.frames(1.0);
      await tap(' '); await r.frames(1.1);
      for (let i = 0; i < 60 && (await gone()) > 1.2; i++) await r.frames(0.1);
      await k.up('Shift'); await k.up('w'); await r.frames(0.15);
      r.mark('grab'); await tap('g'); await r.frames(0.9);
      r.log = await r.ev(() => ({ near: window.__near(), tom: window.__tom.state, acts: window.H.acts() }));
      r.mark('throw'); await tap('g'); await r.frames(1.4);
      r.mark('shout'); await tap('q'); await r.frames(3);
    },
  },
  /** A young sergeant is asked for his papers and for his camera. */
  check: {
    car: 'cobalt', max: 200,
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.shift(10 * 60 + 40), S = g.street; (await import('/src/shared/store.ts')).save().courier.decks = { 'st.p': ['pn'] };
      let ok = false; for (let i = 0; i < 24 && !ok; i++) { if (i % 6 === 0) { H.far(i / 6); await H.nap(500); } ok = S.setPost(); if (!ok) await H.nap(250); }
      const at = S.post.at; S.post.fast = false;
      H.beside(at, 40, 8); await H.says(['lm.id', 'lm.snap', 'lm.cam', 'lm.ok'], 1.4); await H.pilot(0.8);
      window.__post = at;
    },
    play: async (r) => {
      await r.frames(9, () => { const g = window.__sim.g, p = window.__post; if (g.street.scene) return true; if (Math.hypot(p.x - g.car.x, p.z - g.car.z) < 19) window.H.hold(); return false; });
      r.mark('talk'); await r.frames(SEC || 46, () => !window.__sim.g.street.scene && window.__sim.g.mode === 'drive');
    },
  },
  /** The start page with everything there is to play; and the pages of Depo+ and Tezride. */
  hub: page('', '.hub-card, .card', 1500),
  depo: page('depo', '.role-market, .role', 1500, { depo: { tutorialDone: true, shopShifts: 6, market: { day: 14, money: 12_400_000, best: 9_800_000, service: 1.15 } } }),
  rides: page('tezride', 'button', 900, { tezride: { coins: 5200, trips: 9, cars: ['nexia', 'cobalt', 'lacetti'], car: 'lacetti' } }),
  /** A small boy opens, and his father is not at home. TALE=pul,dy,cod: another door. */
  door: {
    car: 'cobalt', max: 200,
    setup: async ([tale, role, kind, ...say]) => {
      const H = await import('/tools/video/help.js'); window.H = H;
      await H.shift(11 * 60 + 20); await H.door(role, tale, kind); await H.says(say, 1.5);
    },
    arg: (process.env.TALE ?? 'uy,da,plain,c.d.uy.a').split(','),
    play: async (r) => {
      await r.frames(2.6); r.mark('knock'); await r.ev(() => { void window.__sim.g.jobs.atDoor(); });
      await r.frames(SEC || 40, () => !window.__sim.g.jobs.flow);
      await r.frames(3);
      if (process.env.PROBE) r.log = await r.ev(([px, py]) => {
        const g = window.__sim.g, cam = g.world.camera, out = [], v = cam.position.clone();
        g.world.scene.traverseVisible((o) => {
          if (!(o.isMesh || o.isSprite || o.isPoints || o.isInstancedMesh)) return;
          const n = o.isInstancedMesh ? o.count : 1, m = o.matrixWorld.clone(), im = o.matrixWorld.clone();
          for (let i = 0; i < n; i++) {
            if (o.isInstancedMesh) { o.getMatrixAt(i, im); im.premultiply(m); }
            v.setFromMatrixPosition(im); const d = v.distanceTo(cam.position); v.project(cam);
            if (v.z < 1 && Math.hypot((v.x + 1) * 640 - px, (1 - v.y) * 360 - py) < 14) out.push([o.name || o.type, o.parent?.name, Math.round(d), o.material?.color?.getHexString?.(), o.material?.depthTest, o.renderOrder]);
          }
        });
        return out.slice(0, 30);
      }, process.env.PROBE.split(',').map(Number));
    },
  },
  /** In a hurry: the parcel flies, the customer catches. */
  toss: {
    car: 'cobalt', max: 160,
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      await H.shift(11 * 60 + 40); await H.door('dy', null, 'plain', +(window.__AWAY ?? 6.5));
    },
    play: async (r) => {
      await r.frames(0.5); await r.ev(() => window.__sim.g.throwing.begin()); r.mark('aim');
      await r.frames(0.9);
      await r.frames(6, () => { const g = window.__sim.g, T = g.throwing, n = g.jobs.npc.group.position, d = Math.hypot(n.x - g.foot.x, n.z - g.foot.z); return Math.abs(T.far - d + 0.35) < 0.14; });
      r.mark('go'); await r.ev(() => window.__sim.g.throwing.release()); await r.frames(5);
      r.log = await r.ev(() => document.querySelector('.toasts')?.textContent);
    },
  },
  /** The horn, and somebody who is on the zebra and in the right. */
  horn: {
    car: 'cobalt', max: 200,
    setup: async (who) => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.shift(12 * 60 + 10), { streetVoice } = await import('/src/talk/who.ts'); H.hold();
      let p = null; const shops = g.city.poisOf('shop');
      for (let i = 0; i < 400 && !p; i++) {
        if (i % 40 === 39) { const s = shops[((i / 40) | 0) % shops.length].front; H.put(s.cx, s.cz, Math.atan2(s.dx, s.dz)); }
        await H.nap(250);
        p = g.peds.list.find((o) => o.state === 'cross' && !o.link?.done && streetVoice(o.p.look) === who && Math.hypot(o.tx - o.x, o.tz - o.z) > 9);
      }
      if (!p) throw new Error('nobody crosses');
      // the car stands across his way, on the side he has just left
      const a = Math.atan2(p.tx - p.x, p.tz - p.z), side = window.__side ?? 1, h = a + side * Math.PI / 2, x = p.x + (p.tx - p.x) * 0.45, z = p.z + (p.tz - p.z) * 0.45;
      const cx = x - Math.sin(h) * 7, cz = z - Math.cos(h) * 7;
      H.put(cx, cz, h, 0, 24); window.__p = p;
      // over the shoulder of the car: he walks from the left to the right, close enough to see his hands
      const rx = -Math.cos(h) * side, rz = Math.sin(h) * side;
      let lx = p.x, lz = p.z;
      H.camera((t) => { lx += (p.x - lx) * 0.08; lz += (p.z - lz) * 0.08; return [cx - Math.sin(h) * 3.9 - rx * 1.7, 2.05, cz - Math.cos(h) * 3.9 - rz * 1.7, lx * 0.7 + (cx + Math.sin(h) * 7) * 0.3, 1.25, lz * 0.7 + (cz + Math.cos(h) * 7) * 0.3, 40]; });
    },
    arg: process.env.WHO ?? 'pm1',
    play: async (r) => {
      const k = r.page.keyboard;
      await r.frames(1.5); r.mark('toot'); await k.down('h'); await r.frames(0.35); await k.up('h');
      await r.frames(4.2);
      r.mark('hazard'); await k.press('j'); await r.frames(3);
      r.log = await r.ev(() => [window.__p.state, document.querySelector('.bubble')?.textContent]);
    },
  },
  /** The map on the whole screen: a wedding hall, and the way there. */
  bigmap: {
    car: 'cobalt', max: 160,
    setup: async () => { const H = await import('/tools/video/help.js'); window.H = H; await H.shift(15 * 60); await H.pilot(0.8); await H.nap(2500); H.hold(); },
    play: async (r) => {
      const k = r.page.keyboard;
      await r.frames(0.8); await k.press('m'); r.mark('open'); await r.frames(1.4);
      r.mark('find'); await r.ev(() => window.H.click('To‘yxona')); await r.frames(1.8);
      await r.ev(() => window.H.click('', '.bm-side button:nth-child(2)')); await r.frames(1.2);
      r.mark('go'); r.log = await r.ev(() => [document.querySelector('.bm-card')?.textContent, window.H.click('Yo‘l ko‘rsat')]);
      await r.frames(0.8); await r.ev(() => window.H.pilot(1.05)); await r.frames(4);
    },
  },
  /** An evening in a wedding hall: the way in, the famous guest, the dance. DO=Kuylash: a song instead, MOVE says which. */
  hall: {
    car: 'lacetti', max: 280, courier: { shifts: 0, weddings: 2 },
    setup: async (i) => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.shift(16 * 60 + 35), p = g.city.poisOf('hall')[i], f = p.front; H.hold();
      H.put(f.cx - f.dx * 3, f.cz - f.dz * 3, Math.atan2(f.dx, f.dz)); await H.nap(1500);
      const T = g.street.toy; window.__T = T;
      const e = (u, v) => T.spot(u, v);
      H.camera((t) => { const a = e(-15 + t * 3.2, -11 + t * 0.8), b = e(0, 9); return [a.x, 2.2 + t * 0.55, a.z, b.x, 4.6, b.z, 55]; });
    },
    arg: +(process.env.HALL ?? 0),
    play: async (r) => {
      const who = process.env.STAR ?? 'Siyarov', what = process.env.MOVE ?? 'Yelka';
      await r.frames(4); r.mark('in'); await r.ev(() => { window.H.camera(null); window.H.press('toy'); });
      await r.frames(9, () => document.querySelectorAll('.stage-ui .hot').length > 4); r.mark('hall'); await r.frames(3.2);
      r.log = await r.ev(() => [...document.querySelectorAll('.stage-ui .hot')].map((e) => e.textContent));
      await r.ev((l) => { window.H.replies(l); }, (process.env.SAY ?? '0,1,0,0').split(',').map(Number));
      r.mark('star'); await r.ev((w) => window.H.tap(w), who); await r.frames(SEC || 32, () => !!document.querySelector('.sheet .icon-btn')?.offsetParent);
      r.mark('card'); await r.frames(1.5); await r.ev(() => { for (const b of document.querySelectorAll('.sheet .icon-btn')) b.click(); }); await r.frames(0.8);
      r.mark('floor'); await r.ev((w) => window.H.tap(w), process.env.DO ?? 'Raqsga'); await r.frames(12, () => !!document.querySelector('.whl-p')); r.mark('wheel'); await r.frames(1.1);
      await r.ev((w) => [...document.querySelectorAll('.whl-p')].find((e) => e.textContent.includes(w))?.dispatchEvent(new MouseEvent('click', { bubbles: true })), what); r.mark('dance'); await r.frames(11);
    },
  },
  /** On the pavement: the wheel, a dance, and everybody joins in. EMOTE=qoshiq or yor: he sings. */
  dance: {
    car: 'cobalt', max: 200, save: { codes: ['party'], emotes: ['davra', 'yelka', 'lazgi', 'qarsak', 'polka', 'qoshiq', 'yor', 'pul'] },
    arg: [process.env.SIGHT ?? 'uzhotel', +(process.env.FAR ?? 24), +(process.env.AT ?? 15 * 60)],
    setup: async ([sight, far, clock]) => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.shift(clock); H.hold();
      // in front of a sight of the city, his back to it: that way the camera sees both
      const { SIGHTS } = await import('/src/courier/sights.ts'), id = sight, v = g.sights.find((q) => q.id === id), def = SIGHTS.find((q) => q.id === id);
      const mx = v.x - (def.vx ?? 0), mz = v.z - (def.vz ?? 0), L = Math.hypot(mx - v.x, mz - v.z), dx = (mx - v.x) / L, dz = (mz - v.z) / L;
      H.put(v.x, v.z, Math.atan2(-dz, dx)); H.free(v.x, v.z, 90); await H.nap(3500);
      window.H.press('out') || H.click('Mashinadan tushish'); await H.nap(1500);
      g.foot.put(v.x + dx * far, v.z + dz * far, Math.atan2(-dx, -dz)); await H.nap(400);
      g.input.update = () => { const m = g.input.move; m.x = m.y = 0; };
      const w = g.peds.list.filter((q) => q.state === 'walk' && q.role === 'none').sort((a, b) => Math.hypot(a.x - g.foot.x, a.z - g.foot.z) - Math.hypot(b.x - g.foot.x, b.z - g.foot.z)).slice(0, 8);
      w.forEach((q, i) => { const a = i * 0.8; q.x = g.foot.x + Math.sin(a) * (7 + i % 3); q.z = g.foot.z + Math.cos(a) * (7 + i % 3); }); await H.nap(300);
    },
    play: async (r) => {
      await r.frames(0.6); r.mark('wheel'); await r.ev(() => window.__sim.g.party.toggle()); await r.frames(1.5);
      r.log = await r.ev(() => [...document.querySelectorAll('.whl-p')].map((e) => e.textContent));
      await r.ev(async (id) => { const g = window.__sim.g, { EMOTES } = await import('/src/shared/emotes.ts'); g.party.wheel?.close(); void g.party.play(EMOTES.find((e) => e.id === id)); }, process.env.EMOTE ?? 'davra');
      r.mark('dance'); await r.frames(SEC || 22);
    },
  },
  /** A Depo+ point of one's own, bought and run from the phone. */
  biz: {
    view: 'phone', car: 'song', max: 200, courier: { cars: ['spark', 'song'], money: 64_000_000 },
    setup: async () => { const H = await import('/tools/video/help.js'); window.H = H; const g = await H.shift(13 * 60); await H.pilot(0.8); await H.nap(2500); H.hold(); g.jobs.openPhone('biz'); await H.nap(900); },
    play: async (r) => {
      await r.frames(1.6); r.mark('buy'); await r.ev(() => window.H.click('Sotib olish')); await r.frames(1.5);
      r.log = await r.ev(() => [...document.querySelectorAll('.sheet button')].filter((b) => b.offsetParent).map((b) => b.textContent));
      await r.off(async () => { for (const b of document.querySelectorAll('.sheet .icon-btn')) b.click(); await window.H.nap(700); const g = window.__sim.g, p = g.biz.own[0]; g.biz.till = 486_000; p.made = 3_940_000; p.days = [180_000, 240_000, 310_000, 290_000, 420_000]; document.querySelector('.toasts')?.replaceChildren(); g.jobs.openPhone('biz'); await window.H.nap(700); });
      r.mark('own'); await r.frames(1.4); await r.ev(() => window.H.click('Olish')); r.mark('till'); await r.frames(1.6);
      for (const i of [1, 3, 1]) { await r.ev((k) => document.querySelectorAll('.biz-step button')[k]?.click(), i); await r.frames(0.8); }
      await r.frames(1.2);
    },
  },
  /** Behind the gear: the name, a secret word, and from zero again. */
  codes: {
    view: 'phone', car: 'spark', courier: { money: -7_350_000, delivered: 61 },
    setup: async () => { const H = await import('/tools/video/help.js'); window.H = H; await H.until(() => window.__sim?.g, 90000); const g = window.__sim.g; await g.warm; await H.nap(1200); },
    play: async (r) => {
      await r.frames(1.2); await r.ev(() => window.__sim.g.setup()); r.mark('gear'); await r.frames(1.4);
      await r.ev(() => window.H.click('kod')); await r.frames(1.0); r.mark('type');
      for (const c of 'PULBOR') { await r.ev((k) => { const i = document.querySelector('.cheat-in'); i.focus(); i.value += k; i.dispatchEvent(new Event('input', { bubbles: true })); }, c); await r.frames(0.2); }
      await r.frames(0.3); await r.ev(() => document.querySelector('.cheat-in').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))); r.mark('ok'); await r.frames(2.2);
      r.log = await r.ev(() => [document.querySelector('.toasts')?.textContent, [...document.querySelectorAll('.sheet button')].filter((b) => b.offsetParent).map((b) => b.textContent)]);
      await r.ev(() => { for (const b of document.querySelectorAll('.sheet .icon-btn')) b.click(); window.__sim.g.setup(); }); await r.frames(0.6);
      r.mark('zero'); await r.ev(() => window.H.click('noldan')); await r.frames(2.4);
    },
  },
  /** The rush to a toilet. */
  wc: {
    car: 'nexia', max: 200,
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.shift(13 * 60); g.street.start('wc'); await H.nap(1500);
    },
    play: async (r) => {
      r.mark('alarm'); await r.frames(16, () => { const b = document.querySelector('.hojat-row'); if (b && !window.__b) window.__b = performance.now(); return b && performance.now() - window.__b > 1700; });
      await r.ev(() => { document.querySelector('.hojat-row')?.click(); return window.H.pilot(1.5); });
      r.mark('drive'); await r.frames(5);
      await r.off(async () => { const g = window.__sim.g; if (g.target) window.__sim.toTarget(); g.car.v = 0; window.H.hold(); window.H.replies([0, 0, 0]); await window.H.nap(200); });
      r.mark('there'); await r.frames(SEC || 24, () => window.__sim.g.mode === 'drive' && !window.__sim.g.street.scene && !window.__sim.g.street.rush && window.__sim.g.time - (window.__t0 ??= window.__sim.g.time) > 4);
      r.log = await r.ev(() => [window.__sim.g.mode, [...document.querySelectorAll('.hud-actions button')].map((e) => e.textContent), window.__sim.g.street.rush && Object.keys(window.__sim.g.street.rush)]);
    },
  },
  /** The chess genius on the back seat; FARE=6: the footballer, 7: the blogger. */
  ride: {
    car: 'cobalt', max: 240,
    setup: async (n) => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.shift(15 * 60 + 20); await H.hush(); const st = await H.scene('ride', n), at = st.fare.at;
      window.__fare = at; H.beside(at, 34, 9); await H.pilot(0.9); H.replies([0, 0, 0]);
    },
    arg: +(process.env.FARE ?? 5),
    play: async (r) => {
      await r.frames(8, () => { const g = window.__sim.g, p = window.__fare; if (Math.hypot(p.x - g.car.x, p.z - g.car.z) < 11) window.H.hold(); return g.car.v < 0.2 && Math.hypot(p.x - g.car.x, p.z - g.car.z) < 18; });
      await r.frames(0.8);
      r.mark('in'); await r.ev(() => [...document.querySelectorAll('.hud-actions button')][0]?.click());
      await r.frames(4); await r.ev(() => window.H.pilot(1.05));
      r.mark('ride'); await r.frames(SEC || 40, () => !window.__sim.g.street.fare);
    },
  },
  /** Everybody at once round one ladle. */
  lunch: {
    car: 'cobalt', max: 220,
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.shift(12 * 60 + 30); H.hold(); H.replies([0, 0, 0, 0, 0]); await H.hush(); const { lunch } = await import('/src/courier/lunch.ts'); void lunch(g); await H.nap(250);
    },
    // the marker is stopped in the green
    play: (r) => r.frames(SEC || 58, () => {
      const m = document.querySelector('.tm-mark'), z = document.querySelector('.tm-zone'), t = performance.now();
      if (m && z && !document.querySelector('.sheet-wrap.out')) { window.__g0 ??= t; const a = m.getBoundingClientRect(), b = z.getBoundingClientRect(); if (t - window.__g0 > 1500 && a.x > b.x + 12 && a.x < b.right - 12) { document.querySelector('.sheet-wrap:not(.out) .btn')?.click(); window.__g0 = t; } }
      return window.__sim.g.mode === 'drive' && window.__sim.g.time - (window.__t0 ??= window.__sim.g.time) > 6;
    }),
  },
  /** He does not stop: more and more of them, rams, blocks, nails. */
  chase: {
    car: 'm5', max: 260, courier: { cars: ['spark', 'm5'] },
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.shift(18 * 60 + 48), bot = await import('/src/lab/chasebot.ts'), S = g.services, C = S.chase;
      (await import('/src/lab/bot.ts')).tame(g);
      setInterval(() => { g.clock = Math.min(g.clock, 1150); g.fuel = 0.8; g.energy = 90; g.damage = Math.min(g.damage, 34); g.health = 100; }, 100);
      S.pullOver('c.v.red', 40_000, true); C.w.t = 0.01; await H.nap(200);
      C.w.stars = 4; if (C.w.phase !== 'hunt') C.flee(); C.w.stars = 4; C.blockT = 5;
      g.input.update = bot.runner(g, 0.78, true); window.__bot = bot;
      setInterval(() => { if (C.w) { C.w.stars = 5; C.w.unseen = 0; C.w.moreT = Math.min(C.w.moreT, 1.2); } }, 200);
      await H.nap(9000);
    },
    play: async (r) => {
      r.mark('hunt'); await r.frames(SEC || 24);
      // the same from ahead: he in front, all of them behind
      r.mark('ahead'); await r.ev(() => window.H.camera((t, g) => { const c = g.car, d = 8.5 + t * 0.35, s = Math.sin(t * 0.5) * 3; return [c.x + c.fx * d + c.fz * s, 1.5 + t * 0.12, c.z + c.fz * d - c.fx * s, c.x - c.fx * 6, 0.9, c.z - c.fz * 6]; }));
      await r.frames(SEC ? 1 : 10);
      await r.ev(() => window.H.camera(null));
      r.log = await r.ev(() => { const C = window.__sim.g.services.chase; return { stars: C.stars, units: window.__sim.g.services.units.length, block: !!C.block, strip: !!C.block?.strip, on: C.on }; });
    },
  },
  /** The nails across the road, seen from behind them: he swings round at the last moment. */
  nails: {
    car: 'm5', max: 260, courier: { cars: ['spark', 'm5'] },
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.shift(18 * 60 + 44), bot = await import('/src/lab/chasebot.ts'), S = g.services, C = S.chase, c = g.car;
      (await import('/src/lab/bot.ts')).tame(g);
      setInterval(() => { g.clock = Math.min(g.clock, 1138); g.fuel = 0.8; g.energy = 90; g.damage = Math.min(g.damage, 12); g.health = 100; }, 100);
      S.pullOver('c.v.red', 40_000, true); C.w.t = 0.01; await H.nap(200);
      C.w.stars = 4; if (C.w.phase !== 'hunt') C.flee();
      setInterval(() => { if (C.w) { C.w.stars = 5; C.w.unseen = 0; C.w.moreT = Math.min(C.w.moreT, 1.2); } }, 100);
      g.input.update = bot.runner(g, 0.78, true);
      await H.nap(7000); C.blockT = 0.1;
      await H.until(() => C.block?.strip, 60000);
      const s = C.block.strip, m = (s.l0 + s.l1) / 2, at = (far, lat) => ({ x: s.x + s.tx * far + s.tz * lat, z: s.z + s.tz * far - s.tx * lat }), h = Math.atan2(s.tx, s.tz), a = at(-58, m);
      window.__nails = [s.l0, s.l1, s.side];
      H.free(s.x, s.z, 70); H.free(a.x, a.z, 60);
      c.place(a.x, a.z, h); c.v = 20; g.refreshCar(); g.damage = 8;
      S.units.filter((u) => !u.run.post).forEach((u, i) => { const q = at(-68 - Math.floor(i / 2) * 7.5, m + (i % 2 ? 2.1 : -1.4)); Object.assign(u, { x: q.x, z: q.z, heading: h, v: 20, path: null, pi: g.trail.length - 1 }); });
      g.input.update = bot.runner(g, 0.95, true);
      const e = at(5.2, m * 0.75); let lx = a.x, lz = a.z;
      H.camera((t, q) => { const k = Math.min(1, 0.06 + t * 0.05); lx += (q.car.x - lx) * k * 3; lz += (q.car.z - lz) * k * 3; return [e.x, 0.6 + t * 0.03, e.z, lx, 0.75, lz, 52]; });
    },
    play: async (r) => { r.log = await r.ev(() => window.__nails); await r.frames(SEC || 6); },
  },
  /** Afterwards, at the police station. */
  station: {
    car: 'm5', courier: { cars: ['spark', 'm5'] }, max: 200,
    setup: async () => { const H = await import('/tools/video/help.js'); window.H = H; const g = await H.shift(16 * 60); H.replies([0, 0, 0, 0]); void g.station.take(300_000); await H.nap(1500); },
    play: (r) => r.frames(SEC || 46, () => window.__sim.g.mode === 'drive' && window.__sim.g.time - (window.__t0 ??= window.__sim.g.time) > 12),
  },
  /** Ten cars, three logos, a number everybody looks at. */
  garage: {
    car: 'spark', courier: { cars: ['spark', 'nexia', 'damas', 'cobalt', 'lacetti', 'song', 'han', 'li', 'm5', 'g63'], money: 86_400_000 },
    setup: async () => { const H = await import('/tools/video/help.js'); window.H = H; await H.until(() => window.__sim?.g, 90000); const g = window.__sim.g; await g.warm; await H.nap(1200); },
    play: async (r) => {
      await r.frames(0.8);
      for (let i = 0; i < 9; i++) { await r.ev(() => document.querySelector('.g-car [aria-label=next]').click()); await r.frames(i < 8 ? 0.62 : 1.3); }
      r.mark('logo');
      for (const n of [1, 2, 0]) { await r.ev((k) => document.querySelectorAll('.g-marks button')[k].click(), n); await r.frames(0.75); }
      r.mark('plate'); await r.ev(() => document.querySelector('.g-plate').click()); await r.frames(3.4);
    },
  },
  /** Round a wide junction, sideways. */
  drift: {
    car: 'm5', courier: { cars: ['spark', 'm5'] },
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      const g = await H.shift(18 * 60 + 20), boxes = [];
      const room = (x, z) => { for (let q = 8; q < 60; q += 3) for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283; if (g.city.collidersNear(x + Math.sin(a) * q, z + Math.cos(a) * q, boxes).some((b) => Math.hypot(b.x - x - Math.sin(a) * q, b.z - z - Math.cos(a) * q) < 3 + Math.max(b.hw ?? 0, b.hd ?? 0))) return q; } return 60; };
      const best = g.city.nodes.filter((n) => n.arms.length > 3 && n.core).map((n) => ({ n, r: n.r, q: room(n.x, n.z) })).sort((a, b) => b.r + b.q - a.r - a.q);
      window.__best = best.slice(0, 6).map((b) => [b.n.x | 0, b.n.z | 0, b.r | 0, b.q]);
      const n = best[+(window.__N ?? 0)].n, c = g.car, R = 10.5;
      setInterval(() => H.free(n.x, n.z, 60), 300); H.free(n.x, n.z, 90);
      // round the middle, always to the left, the tail hanging out
      H.put(n.x + R, n.z - 5, 0, 11, 0);
      let T = 0;
      g.input.update = (dt) => {
        const d = g.input.drive, q = Math.hypot(c.x - n.x, c.z - n.z), v = Math.hypot(c.v, c.vy); T += dt;
        if (T < dt * 1.5) { c.vy = -4.5; c.v = 9.5; c.last = c.v; c.yawRate = 1.15; c.flow = 1; }
        d.brake = 0; d.handbrake = false; d.steer = -Math.max(0.32, Math.min(1, 0.62 + (q - R) * 0.11));
        d.throttle = v > 12.5 + (q - R) * -0.35 ? 0.4 : 1;
      };
      // low, inside the circle and a step ahead: the nose, the smoke and the city flying past
      let px, pz;
      H.camera((t, q) => {
        let dx = n.x - q.car.x, dz = n.z - q.car.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
        const far = 5.4 + Math.sin(t * 0.7) * 0.7, on = 3.4 - t * 0.35, x = dx * far + dz * on, z = dz * far - dx * on;
        px = px === undefined ? x : px + (x - px) * 0.12; pz = pz === undefined ? z : pz + (z - pz) * 0.12;
        return [q.car.x + px, 0.95 + t * 0.07, q.car.z + pz, q.car.x - dz * 0.7, 0.8, q.car.z + dx * 0.7, 56];
      });
    },
    play: async (r) => { r.log = await r.ev(() => window.__best); await r.frames(SEC || 9); },
  },
  /** From a mattress on the floor to a house of his own. */
  homes: {
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H; const g = await H.shift(11 * 60);
      const { LOOKS } = await import('/src/life/cast.ts'), { restAt } = await import('/src/life/visit.ts');
      window.__home = (id, key, look, pose) => { const s = g.openStage(id), a = restAt(key)?.at; s.add('me', LOOKS[look], a?.[0] ?? 0.4, a?.[1] ?? 0.4, a?.[2] ?? 0, pose, a?.[3] ?? 0); s.whole(); };
      window.__home('shared', 'room', 'student', 'lie');
    },
    play: async (r) => {
      await r.frames(1.7);
      for (const a of [['studio', 'studio', 'student', 'sit'], ['one', 'one', 'student', 'sit'], ['own', 'flat', 'rich', 'sit'], ['house', 'house', 'rich', 'sit']]) { r.mark(a[0]); await r.ev((q) => window.__home(...q), a); await r.frames(1.7); }
    },
  },
  /** A day in the Depo+ shop. */
  shop: {
    route: 'depo', max: 200, save: { depo: { tutorialDone: true, shopShifts: 6, market: { day: 14, money: 12_400_000, best: 9_800_000, service: 1.15 }, home: { shops: ['tas', 'sam', 'bux', 'and', 'far', 'nam', 'qas'] } } },
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      await H.until(() => document.querySelector('.role-market .btn-primary'), 60000);
      document.querySelector('.role-market .btn-primary').click();
      await H.until(() => window.__mk, 60000); await H.nap(2500);
      const b = (await import('/src/lab/shopbot.ts')).shopBot(window.__mk), tick = () => { b.tick(1 / 30, 0.7); requestAnimationFrame(tick); };
      tick(); await H.nap(16000);
    },
    play: async (r) => {
      r.mark('shop'); await r.frames(SEC || 26);
    },
  },
  /** The shops all over the country. */
  map: {
    route: 'depo', save: { depo: { tutorialDone: true, shopShifts: 6, market: { day: 14, money: 12_400_000, best: 9_800_000, service: 1.15 }, home: { shops: ['tas'] } } },
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      await H.until(() => document.querySelector('.role-market'), 60000); await H.nap(600);
      const { openLife } = await import('/src/life/ui.ts'), { save } = await import('/src/shared/store.ts'), d = save().depo;
      void openLife({ life: d.home, purse: { money: 412_000_000 }, shops: true, cars: d.home }, document.querySelector('.role-market').closest('[class]').parentElement, 'shops'); await H.nap(900); const see = () => document.querySelector('.life-map').scrollIntoView({ block: 'center', behavior: 'instant' }); see();
      window.__open = (id) => { d.home.shops.push(id); document.querySelector(`.dot[data-id="${id}"] .hit`).dispatchEvent(new MouseEvent('click', { bubbles: true })); see(); };
    },
    // one shop more every moment
    play: async (r) => { await r.frames(0.6); for (const id of ['sam', 'and', 'bux', 'far', 'nam', 'qas', 'xor', 'nav', 'jiz', 'sur', 'sir', 'tvl', 'qqr']) { await r.ev((i) => window.__open(i), id); await r.frames(0.2); } await r.frames(2); },
  },
  /** Over the mountains with three passengers. */
  tezride: {
    route: 'tezride', max: 200, save: { tezride: { coins: 5200, trips: 9, cars: ['nexia', 'cobalt', 'lacetti'], car: 'lacetti', routes: ['nam-and', 'nam-far', 'tosh-nam', 'nam-tosh'], tutorialDone: true, storyDone: true } },
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      await H.until(() => window.__tz, 60000); await H.nap(1500);
      const car = (await import('/src/tezride/config.ts')).CARS.map((c) => c.id); window.__cars = car;
      window.__tz.quick('tosh-nam', 3, 'malibu', true, false); await H.until(() => window.__tz.session, 60000); await H.nap(1200);
      await window.__tz.skip(); window.__tz.auto(true, 0); window.__tz.teleport(window.__AT ?? 0.52); await H.nap(5000);
    },
    play: async (r) => { await r.frames(SEC || 14); r.log = await r.ev(() => ({ cars: window.__cars, st: window.__tz.state().drive })); },
  },
  /** A race with four others on the closed track. */
  race: {
    car: 'm5', max: 200, friends: [{ name: 'Jasur', car: 'cobalt', logo: 'tezbor' }, { name: 'Malika', car: 'lacetti' }, { name: 'Bekzod', car: 'nexia', logo: 'tezride' }, { name: 'Dilnoza', car: 'spark' }],
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H; const g = await H.shift(17 * 60 + 30), C = await import('/src/courier/circuit.ts'), F = window.__fr, tr = window.__sim;
      await H.until(() => g.online?.line.up, 9000);
      const ids = [2, 3, 1, 4, 5]; let run = 0;
      const dist = (i, t) => { const top = [26, 26.6, 0, 25.4, 24.6][i], q = Math.max(0, t); return top * (q - 2.6 * (1 - Math.exp(-q / 2.6))) + Math.sin(q * 0.37 + i * 2) * Math.min(9, q * 1.2); };
      F.all.forEach((f, k) => { const i = ids.indexOf(f.id), s = C.grid(i); f.at = () => { const t = run ? (performance.now() - run) / 1000 : -1, d = dist(i, t), v = (dist(i, t + 0.05) - d) / 0.05, w = Math.min(1, Math.max(0, t / 4)), p = C.placeAt(s.s + d, s.off * (1 - w) + w * (Math.sin(t * 0.45 + k * 1.9) * 3.1)); return { x: p.x, z: p.z, heading: p.heading, vx: Math.sin(p.heading) * v, vz: Math.cos(p.heading) * v }; }; f.d = () => (run ? dist(i, (performance.now() - run) / 1000) + s.s : s.s); });
      const names = { 1: 'Qudrat' }; for (const f of F.all) names[f.id] = f.who.name;
      const say = (s, left, l = []) => F.ws.down({ t: 'heat', heat: { s, by: 2, left, in: ids, list: l, names } });
      window.__go = () => { say('grid', 6000); setTimeout(() => { run = performance.now(); say('run', 300000, ids.map((id) => [id, 0, 0])); }, 6000); };
      say('call', 20000); await H.nap(1200); window.__say = say; window.__ids = ids;
      window.__go(); await H.until(() => g.derby, 9000);
      const up = g.input.update.bind(g.input); g.input.update = (dt) => { up(dt); g.derby?.steer(g.input.drive, 31, Math.sin(performance.now() / 2600) * 2.4); };
      await H.nap(1500);
    },
    play: async (r) => {
      r.mark('grid'); await r.frames(5.2); r.mark('go'); await r.frames(SEC || 34);
      r.mark('win'); await r.ev(() => { const g = window.__sim.g, l = [[1, 96400, 1800], [3, 97900, 1800], [2, 99100, 1800], [4, 0, 1700], [5, 0, 1650]]; window.__say('end', 8000, l); });
      await r.frames(6);
    },
  },
  /** Two couriers on foot who do not agree. */
  fight: {
    car: 'cobalt', max: 160, css: '.toasts,.hud-actions,.hud .map,.hud-map{display:none!important}', friends: [{ name: 'Jasur', car: 'cobalt' }],
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H; const g = await H.shift(15 * 60), F = window.__fr, f = F.all[0];
      await H.until(() => g.online?.line.up, 9000); g.foot.enter(); await H.nap(500);
      const M = g.foot, S = ['idle', 'walk', 'carry', 'wave', 'angry', 'punch', 'fallen', 'hips', 'phone', 'ask', 'cheer', 'shake', 'give', 'flex', 'fold', 'fright', 'jab', 'kick'];
      const P = (window.__him = { x: M.x + Math.sin(M.heading) * 1.35, z: M.z + Math.cos(M.heading) * 1.35, pose: 'angry', till: 0, vx: 0, vz: 0 });
      f.at = () => { const now = performance.now(); if (now > P.till && P.pose !== 'fallen') P.pose = P.rest ?? 'angry'; const a = Math.atan2(M.x - P.x, M.z - P.z); return { where: 1, x: P.x, z: P.z, heading: a, pose: S.indexOf(P.pose) }; };
      window.__do = (pose, ms = 400) => { P.pose = pose; P.till = performance.now() + ms; };
      window.__strike = (k = 0.8) => { window.__do('punch', 380); setTimeout(() => F.ws.down({ t: 'hit', id: 2, k }), 130); };
      F.onhit = (m) => { f.hp = Math.max(0, f.hp - 17 * m.k); F.ws.down({ t: 'hp', id: 2, hp: Math.round(f.hp) }); if (f.hp <= 0) { P.pose = 'fallen'; P.till = 1e12; } else window.__do('fright', 260); };
      await H.nap(400);
      setInterval(() => { for (const p of g.peds.list) if (Math.hypot(p.x - M.x, p.z - M.z) < 9) { p.x += 60; p.z += 60; } }, 100);
      window.__cam = (side) => H.camera((t) => { const a = M.heading + Math.PI / 2 * side + Math.sin(t * 0.25) * 0.25, cx = (M.x + P.x) / 2, cz = (M.z + P.z) / 2; return [cx + Math.sin(a) * 2.9, M.y + 1.55, cz + Math.cos(a) * 2.9, cx, M.y + 0.95, cz]; });
      window.__cam(1); g.foot.turnTo(P.x, P.z);
    },
    play: async (r) => {
      const hit = () => r.ev(() => window.__sim.g.brawl.tap('hit')), his = () => r.ev(() => window.__strike());
      r.mark('stare'); await r.frames(1.6); r.mark('first'); await his(); await r.frames(0.9); await hit(); await r.frames(0.6); await hit(); await r.frames(0.7); await his(); await r.frames(0.6);
      for (let i = 0; i < 9; i++) { await hit(); await r.frames(0.52); if (i === 3) { await his(); await r.frames(0.4); } if (await r.ev(() => window.__fr.all[0].hp <= 0)) break; }
      r.mark('down'); await r.frames(1.2); await r.ev(() => window.__sim.g.foot.pose('flex')); await r.frames(2.2);
      r.mark('up'); await r.ev(() => { const F = window.__fr; F.all[0].hp = 50; window.__him.pose = 'shake'; window.__him.rest = 'idle'; F.ws.down({ t: 'hp', id: 2, hp: 50, safe: true }); window.__sim.g.foot.pose('shake'); }); await r.frames(2.6);
    },
  },
  /** Over the avenue in the evening light, for the title. */
  city: {
    css: '.hud,.bubbles,.toasts{display:none!important}',
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      // low over the square, past the rider, with the hotel ahead
      const g = await H.shift(16 * 60 + 30); H.put(120, 4, Math.PI / 2, 0, 0); H.hold(); await H.nap(2500);
      g.world.camera.fov = 44; g.world.camera.updateProjectionMatrix();
      H.camera((t) => { const k = Math.min(1, t / 9), e = k * k * (3 - 2 * k) * 0.45 + k * 0.55; return [-34 + 86 * e, 6.5 + 9 * e, 34 - 22 * e, 252, 21 + 5 * e, -8]; });
    },
    play: (r) => r.frames(SEC || 9),
  },
  // ---- cities, the long road and the games of a group --------------------------------------------------------
  /** Round the Kalyan minaret in the evening. */
  kalon: town('buxoro', 17 * 60 + 40, [60, 60], (t) => { const a = 0.9 + t * 0.13, r = 118 - t * 3; return [3 + Math.sin(a) * r, 16 + t * 2.2, 16 + Math.cos(a) * r, 0, 21, 8]; }),
  /** The citadel, from low down. */
  ark: town('buxoro', 17 * 60, [-570, -190], (t) => [-566 + t * 6, 5 + t * 0.9, -168 - t * 3, -430, 13, -206]),
  /** Over the Registan. */
  registon: town('samarqand', 17 * 60 + 30, [-6, 150], (t) => [-34 + t * 6, 9 + t * 2.6, 150 - t * 9, -8, 17, -40]),
  /** From Tashkent over the pass, in his own car. */
  trail: {
    car: 'm5', max: 300, calm: 0, css: '.fu-horn,.tl-skip,.toasts{display:none!important}',
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H; await H.until(() => window.__sim?.g, 90000); await H.G().warm; await H.nap(600);
      H.G().travel('namangan', '', true); await H.until(() => window.__trail, 30000); const T = window.__trail, i = T.input.drive;
      T.input.update = () => {
        let block = 1e9, bv = 40; for (const c of T.traffic.cars) if (c.active && !c.fixed && c.dir > 0 && c.s > T.s - 4 && c.s - T.s < block && Math.abs(c.d + 1.85) < 2) { block = c.s - T.s; bv = c.v; }
        const free = T.traffic.oncomingGap(T.s) > 150, want = block < 75 && free ? 1.9 : -1.85, max = block < 26 && !free ? bv : T.path.mt[Math.round(T.s / 3)] > 0.5 ? 25 : 43, ph = T.path.h[Math.round(T.s / 3)], he = Math.atan2(Math.sin(T.car.heading - ph), Math.cos(T.car.heading - ph));
        i.steer = Math.max(-1, Math.min(1, -(Math.max(-0.16, Math.min(0.16, (want - T.d) * 0.06)) - he) * 6)); i.throttle = T.car.v < max ? 1 : 0; i.brake = T.car.v > max + 3 ? 1 : 0; i.handbrake = false;
      };
      T.cards.length = 0; T.put(620, -1.85); T.car.v = 30;
    },
    play: async (r) => { r.mark('open'); await r.frames(16); await r.ev(() => { const T = window.__trail, k = T.path.sections.find((q) => q.region === 'pass'); T.put(k.s0 + 40, -1.85); T.car.v = 22; }); r.mark('pass'); await r.frames(12); },
  },
  /** Six cars of one group, one behind the other. */
  convoy: {
    car: 'm5', max: 200, css: '.hud-actions,.toasts,.g-panel,.ms-card,.hud-speed{display:none!important}', friends: [{ name: 'Jasur', car: 'g63' }, { name: 'Malika', car: 'lacetti' }, { name: 'Bekzod', car: 'm5' }, { name: 'Dilnoza', car: 'cobalt' }, { name: 'Sardor', car: 'li' }],
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H; const g = await H.shift(18 * 60), F = window.__fr; await H.until(() => g.online?.line.up, 9000);
      const past = []; let way = 0, x = g.car.x, z = g.car.z;
      setInterval(() => { const c = g.car; way += Math.hypot(c.x - x, c.z - z); x = c.x; z = c.z; past.push([way, c.x, c.z, c.heading]); if (past.length > 1500) past.shift(); H.free(c.x, c.z, 60); }, 30);
      F.all.forEach((f, k) => { f.at = () => { const w = way - (k + 1) * 9.5, q = past.find((e) => e[0] >= w) ?? past[0] ?? [0, g.car.x, g.car.z, g.car.heading]; return { x: q[1], z: q[2], heading: q[3], vx: Math.sin(q[3]) * g.car.v, vz: Math.cos(q[3]) * g.car.v, v: g.car.v }; }; });
      H.cruise(13, 3); await H.nap(7000);
      H.camera((t) => { const c = g.car, a = c.heading + 0.5 - t * 0.03, y = g.city.heightAt(c.x, c.z, 0); return [c.x + Math.sin(a) * (10 + t * 0.6), y + 3 + t * 0.35, c.z + Math.cos(a) * (10 + t * 0.6), c.x - Math.sin(c.heading) * 14, y + 0.8, c.z - Math.cos(c.heading) * 14]; });
    },
    play: async (r) => { r.mark('go'); await r.frames(SEC || 9); },
  },
  war: game('war'), ball: game('ball'), sumo: game('sumo'), paint: game('paint'),
  // ---- missions, the tank and other jobs -------------------------------------------------------------------
  /** The tank on the avenue: whoever is in the way is not in the way for long. */
  tank: {
    car: 'cobalt', max: 200, css: '.hud-actions,.g-panel{display:none!important}',
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H; const g = await H.trade('fargo', '', 17 * 60);
      g.setCar('tank'); g.refreshCar(); const C = g.works.m.cannon; window.__fire = false; await H.nap(300);
      H.cruise(15, +(new URLSearchParams(location.search).get('side') ?? 3), true, () => { if (window.__fire && C.aim()) C.fire(); }); await H.nap(1200);
    },
    play: async (r) => { r.mark('roll'); await r.frames(4); await r.ev(() => { window.__fire = true; }); r.mark('fire'); await r.frames(SEC || 16);
      await r.ev(() => { const g = window.H.G(); window.H.camera((t) => { const c = g.car, a = c.heading + 0.75 + t * 0.1, y = g.city.heightAt(c.x, c.z, 0); return [c.x + Math.sin(a) * 9, y + 1.7, c.z + Math.cos(a) * 9, c.x, y + 1.5, c.z]; }); }); r.mark('front'); await r.frames(6); },
  },
  /** Four tanks and one yard. */
  arena: {
    car: 'cobalt', max: 200,
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H; const g = await H.trade('fargo', '', 13 * 60);
      g.jobs.openPhone('tasks'); await H.nap(500); document.querySelector('.ms-arena .btn-go').click(); await H.until(() => g.derby?.marks, 15000); await H.nap(3000);
      const inp = g.input.drive; g.input.update = () => { const a = g.derby; if (!a?.marks) return; const c = g.car, m = a.marks(0).sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z))[0]; if (!m) return; const dh = Math.atan2(m.x - c.x, m.z - c.z) - c.heading, e = Math.atan2(Math.sin(dh), Math.cos(dh)); inp.steer = Math.max(-1, Math.min(1, -e * 2)); inp.throttle = Math.hypot(m.x - c.x, m.z - c.z) > 16 ? 0.9 : 0.25; inp.brake = 0; if (Math.abs(e) < 0.12) (a.fire ?? a.shoot)?.call(a); };
    },
    play: async (r) => { r.mark('go'); await r.frames(SEC || 24); },
  },
  /** The long road: melons, Rustam, bandits, sheep. */
  fura: {
    route: 'fura', max: 700, calm: 0, css: '.fu-foot,.fu-horn,.fu-pause{display:none!important}',
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H;
      await H.until(() => document.querySelector('.fu-row')); await H.nap(400); document.querySelector('.fu-row').click(); await H.until(() => window.__haul, 20000); await H.nap(1200); H.trucker();
    },
    play: async (r) => {
      r.mark('start'); await r.frames(6);
      const till = (code) => r.off(`async () => { for (let i = 0; i < 9000; i++) { const H = window.__haul; if (H.done || (${code})) return; await new Promise((q) => setTimeout(q, 33)); } }`);
      await till('Math.abs(H.rival.s - H.s) < 40 && H.s > 300'); r.mark('rival'); await r.frames(5);
      await till('H.gang.length > 0'); await r.off(4); r.mark('gang'); await r.frames(26, () => window.__haul.gang.some((x) => x.out > 2.2));
      await till('H.held'); r.mark('card'); await r.frames(4.5);
      await r.ev(() => { const H = window.__haul; H.rival.s = H.s + 48; window.__pass = true; setInterval(() => { if (H.rival.s > H.s - 60) H.rival.v = Math.min(H.rival.v, 15); }, 30); }); r.mark('pass'); await r.frames(12, () => window.__haul.rival.s < window.__haul.s - 26);
      await till('H.flock && H.flock.onRoad && H.flock.s > H.s && H.flock.s - H.s < 70'); r.mark('sheep'); await r.frames(6);
      await till('H.finish - H.s < 90'); r.mark('end'); await r.frames(9);
    },
  },
  /** The bride who runs away from her wedding, and the brothers behind the taxi. */
  bride: {
    car: 'cobalt', max: 260, css: '.hud-actions{display:none!important}',
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H; const g = await H.trade('taxi', 'tx.bride', 18 * 60);
      H.hold();
    },
    play: async (r) => {
      r.mark('card'); await r.frames(3.6); await r.ev(() => document.querySelector('.td-card .btn-go').click()); await r.off(1);
      await r.off(async () => { const H = window.H, g = H.G(); await H.until(() => g.target); window.__sim.toTarget(); await H.nap(100); });
      r.mark('in'); await r.frames(2.5);
      await r.off(async () => { const H = window.H, g = H.G(); await H.until(() => g.works.m.gang.units.length, 20000); H.home(12); H.cruise(15, 4); await H.nap(900); H.follow(20, 9); H.lookBack(); }); r.mark('back'); await r.frames(5); await r.ev(() => window.H.camera(null)); r.mark('chase'); await r.frames(SEC || 6);
      await r.off(async () => { const H = window.H, g = H.G(), m = g.works.m; for (let i = 0; i < 40 && m.gang.units.length && !g.target; i++) { for (const u of m.gang.units) m.gang.struck(u.x, u.z, 5); await H.nap(300); } });
      await r.off(async () => { const H = window.H, g = H.G(); await H.until(() => g.target && !g.street.scene, 20000); window.__sim.toTarget(); H.hold(); H.replies([0, 0, 0], 1.4); await H.until(() => g.street.scene, 9000); }); r.mark('meet'); await r.frames(16, () => !window.H.G().street.scene);
    },
  },
  /** A dear car on the yellow tow truck; Fargo rings on the way. */
  tow: {
    car: 'cobalt', max: 260, css: '.hud-actions{display:none!important}',
    setup: async () => { const H = await import('/tools/video/help.js'); window.H = H; await H.trade('tow', 'tw.rich', 11 * 60); H.hold(); },
    play: async (r) => {
      r.mark('card'); await r.frames(3.4); await r.ev(() => document.querySelector('.td-card .btn-go').click());
      await r.off(async () => { const H = window.H, g = H.G(); await H.until(() => g.target); window.__sim.toTarget(); H.hold(); await H.until(() => g.works.t.bed, 20000); });
      r.mark('load'); await r.frames(2.5); await r.off(async () => { const H = window.H, g = H.G(); await H.until(() => g.works.t.bed && !g.street.scene, 15000); H.home(6); H.cruise(12, 4); await H.nap(2500); });
      r.mark('drive'); await r.frames(5);
      await r.ev(() => { const g = window.H.G(); window.H.camera((t) => { const c = g.car, a = c.heading + 2.5 - t * 0.12; return [c.x + Math.sin(a) * 8.5, g.city.heightAt(c.x, c.z, 0) + 2.6, c.z + Math.cos(a) * 8.5, c.x, g.city.heightAt(c.x, c.z, 0) + 1.5, c.z]; }); }); r.mark('side'); await r.frames(6);
    },
  },
  /** Between two fares: a Fargo parcel on the way. */
  flex: {
    car: 'cobalt', max: 200, css: '.hud-actions{display:none!important}',
    setup: async () => { const H = await import('/tools/video/help.js'); window.H = H; const g = await H.trade('taxi', 'tx.egg', 15 * 60); document.querySelector('.td-card .btn-dark').click(); g.works.t.gap = 1e9; H.home(6); H.cruise(12, 4); await H.nap(1500); },
    play: async (r) => { r.mark('drive'); await r.frames(1.5); await r.ev(() => { const g = window.H.G(); g.jobs.rest = false; g.jobs.wake(0.1); }); r.mark('ring'); await r.frames(6); await r.ev(() => document.querySelector('.offer-card .btn-go')?.click()); r.mark('yes'); await r.frames(3); },
  },
  /** The car was on credit. The money was not paid. */
  debt: {
    car: 'm5', max: 220, css: '.hud-actions{display:none!important}',
    setup: async () => {
      const H = await import('/tools/video/help.js'); window.H = H; const g = await H.trade('fargo', '', 20 * 60), s = window.__sim.save().courier;
      s.ms.loan = { id: g.spec.id, left: 63e6, part: 3.5e6, t: 1, miss: 1 }; s.money = 0; H.far(0); await H.pilot(1.9);
      const up = g.input.update, d = g.input.drive; g.input.update = (dt) => { up(dt); if (window.__run && g.car.v < 19) { d.throttle = 1; d.brake = 0; } };
    },
    play: async (r) => { r.mark('drive'); await r.frames(3); await r.off(async () => { await window.H.until(() => window.H.G().works.m.gang.units.length, 30000); }); r.mark('hunt'); await r.off(async () => { window.H.home(12); window.H.cruise(16, 4); window.H.follow(20); }); await r.frames(5); await r.ev(() => window.H.lookBack()); r.mark('back'); await r.frames(5); await r.ev(() => window.H.camera(null)); r.mark('caught'); await r.ev(() => { window.H.hold(); }); await r.frames(SEC || 24); },
  },
};
// the same without anything on the picture
for (const k of ['tank', 'door', 'dance']) SCENES[k + '2'] = { ...SCENES[k], css: BARE + ' .ms-card,.td-card,.talk-opts,.talk-opt{visibility:hidden!important}' };
