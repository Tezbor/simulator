// The new things of the New Year: the airport, everything that flies, the escort of the best, shops one can walk into, the racing car.
import { css } from './chases.mjs';
const SEC = process.env.SEC ? +process.env.SEC : 0;
const AIR = { own: ['heli', 'jet', 'mig', 'drone'], n: 3, drops: 0, km: 0, max: 0 };
const BARE = css + ' .hud-stars{display:none!important} .hud-alt,.hud-crew,.sky-hawk,.dr-top,.dr-list,.dr-map,.dr-quit,.dr-speed{display:none!important}';
const setup = async (o) => { const H = await import('/tools/video/help.js'); window.H = H; const g = await H.shift(o.clock ?? 15 * 60); g.works.m.gap = 1e9; g.endShift = () => {}; g.energy = 90; await H.until(() => g.sky, 9000); g.jobs.offerT = 1e9; if (o.do) await (0, eval)('(' + o.do + ')')(g, H); };
const make = (o, cams, more = {}) => ({
  max: 260, css: BARE, ...more, courier: { delivered: 420, money: 486_400_000, air: AIR, ...more.courier }, setup, arg: { ...o, do: o.do?.toString() },
  play: async (r) => { for (const [id, sec, f, arg] of cams) { if (f) await r.off(f, arg); r.mark(id); await r.frames(SEC || sec); } r.log = await r.ev(() => { const g = window.H.G(); return [g.mode, g.sky.in && [g.sky.in.x | 0, g.sky.in.y | 0, g.sky.in.z | 0], g.sky.kmh | 0, g.online?.star, g.online?.state?.on, g.works.on]; }); },
});
const TALL = "(g) => g.city.buildings.filter((b) => !b.hidden && b.h > 55).sort((a, d) => d.h - a.h)";
export const NEWS = {
  airport: make({ do: async (g, H) => { const a = g.city.airport; g.mesh.fill(a.x, a.z + 60); H.put(a.x - 24, a.z + 34, 0.4, 0, 60); g.foot.enter(); g.foot.put(a.x, a.z + 48, 0); await H.nap(1200); } }, [
    ['gate', 4.5, async () => { const g = window.H.G(), a = g.city.airport; window.H.walk(a.x, a.z + 70, false, 0.5); window.H.camera((t) => [a.x - 1 + t * 0.15, 2.4, a.z + 30 + t * 2.2, a.x + 0.4, 6.6 - t * 0.7, a.z + 66, 70]); }],
    ['desk', 4, async () => { const g = window.H.G(), a = g.city.airport; g.foot.put(a.x - 13, a.z + 74.4, Math.PI); window.H.camera((t) => [a.x - 6.5 - t * 0.3, 2.3, a.z + 79.5, a.x - 14, 1.9, a.z + 71, 62]); await window.H.nap(400); }],
    ['scan', 5.5, async () => { const g = window.H.G(), a = g.city.airport; g.sky.checked = false; g.sky.pass = 'heli'; g.foot.put(a.x, a.z + 77.5, 0); window.H.walk(a.x, a.z + 88, false, 0.5); window.H.camera((t) => [a.x - 2.6 + t * 0.2, 2.1, a.z + 74.6 + t * 0.9, a.x + 0.4, 1.7, a.z + 84, 64]); }],
    ['belt', 4, async () => { await window.H.until(() => document.querySelector('.sheet .btn-primary'), 9000); }],
    ['pad', 4.5, async () => { const g = window.H.G(), a = g.city.airport; document.querySelector('.sheet .btn-primary')?.click(); await window.H.nap(900); g.foot.put(a.x - 78, a.z + 141, -0.8); window.H.walk(a.x - 84, a.z + 147.5, false, 0.5); window.H.camera((t) => [a.x - 71 + t * 0.2, 2.2, a.z + 134, a.x - 86, 2.2, a.z + 151, 62]); }],
  ]),
  heliUp: make({ do: async (g, H) => { const a = g.city.airport; g.foot.enter(); await H.aboard('heli', a.x - 86, 0, a.z + 150, Math.PI); await H.nap(600); } }, [
    ['up', 6, async () => { const g = window.H.G(), a = g.city.airport; g.sky.spin = 0.7; window.H.flyBy([[a.x - 86, 60, a.z + 150, 0]]); window.H.air('front', { far: 13, r: -8, up: -0.6 }); }],
    ['over', 5, async () => { const g = window.H.G(), a = g.city.airport; g.sky.in.y = 26; window.H.flyBy([[a.x - 60, 48, a.z - 400]], 1); window.H.air('high', { far: 19, up: 8 }); await window.H.nap(1800); }],
  ]),
  heliCity: make({ clock: 16 * 60, do: async (g, H) => { const T = g.city.buildings.filter((b) => !b.hidden && b.h > 55 && Math.hypot(b.x, b.z) < 900).sort((a, d) => d.h - a.h); const b = T[0]; window.T = T; g.foot.enter(); await H.aboard('heli', b.x - 20, 62, b.z - 330, 0); H.flyBy([[b.x - 46, 58, b.z, 30], [b.x - 60, 60, b.z + 900]], 1); await H.nap(1500); } }, [
    ['own', 6, async () => { window.H.air(null); }], ['side', 5, async () => { window.H.air('side', { far: 14, up: 3 }); }], ['front', 5, async () => { window.H.air('front', { far: 16, r: 4, up: 2.5 }); }],
  ]),
  heliCrash: make({ clock: 13 * 60, do: async (g, H) => { const b = g.city.buildings.filter((b) => !b.hidden && b.h > 55).sort((a, d) => d.h - a.h)[0]; window.B = b; g.foot.enter(); await H.aboard('heli', b.x, b.h - 14, b.z - 190, 0); H.flyBy([[b.x, b.h - 14, b.z + 200]], 1); await H.nap(1400); } }, [
    ['own', 3.4, async () => { window.H.air(null); }],
    ['hit', 7, async () => { const b = window.B, m = window.H.G().sky.in, z = m?.z ?? b.z - 60; window.H.camera((t) => [b.x + 46, b.h + 2, b.z - 74, b.x, b.h - 14 - Math.max(0, t - 3) * 3, b.z - 26, 58]); }],
    ['chute', 6, async () => { window.H.air(null); window.H.G().input.update = () => { window.H.G().input.move.x = 0.35; window.H.G().input.move.y = 0.5; }; }],
  ]),
  jet: make({ clock: 17 * 60 + 40, do: async (g, H) => { const a = g.city.airport; g.foot.enter(); await H.aboard('jet', a.x - 440, 0, a.z + 262.5, Math.PI / 2); H.flyBy([[a.x + 900, 130, a.z + 262, 60], [a.x + 700, 150, a.z - 500]], 1); await H.nap(1500); } }, [
    ['run', 5, async () => { window.H.air(null); }], ['lift', 6, async () => { window.H.air('side', { far: 24, f: 8, up: 1 }); }], ['turn', 5, async () => { window.H.air('high', { far: 30, up: 6 }); }],
  ]),
  mig: make({ clock: 12 * 60 + 30, do: async (g, H) => { g.foot.enter(); await H.aboard('mig', -900, 84, 60, Math.PI / 2, 120); H.flyBy([[900, 84, 60]], 1); await H.nap(700); } }, [
    ['own', 5, async () => { window.H.air(null); }],
    ['roll', 4.5, async () => { const s = window.H.G().sky; s.in.x = -760; s.in.y = 92; s.smoke = true; window.H.air('high', { far: 24, up: 5 }); await window.H.nap(900); s.rollT = 1; }],
    ['by', 4, async () => { const s = window.H.G().sky; s.in.x = -700; s.in.y = 80; s.in.heading = Math.PI / 2; window.H.air('by', { far: 330, r: 22, up: -3, fov: 34 }); }],
    ['front', 4.5, async () => { const s = window.H.G().sky; s.in.x = -700; window.H.air('front', { far: 19, r: 7, up: 3 }); }],
  ]),
  cop: { ...make({}, []), car: 'malibu', courier: { cars: ['spark', 'malibu'], delivered: 420, money: 86_400_000, sticker: false }, css: BARE.replace('.hud-stars{display:none!important}', ''),
    setup: async (o) => { const H = await import('/tools/video/help.js'); window.H = H; await H.until(() => window.__sim?.g, 60000); await H.hunt(o); const g = H.G(); g.works.m.gap = 1e9; g.sky.copT = 0.1; await H.until(() => g.sky.cop && Math.hypot(g.sky.cop.x - g.car.x, g.sky.cop.z - g.car.z) < 45, 30000); }, arg: { clock: 19 * 60 + 40, stars: 5, quick: 1.1, last: 1190 },
    play: async (r) => { for (const [k, s, m] of [[null, 6], ['front', 6, { far: 10, up: 2.2, fov: 66 }], ['drone', 5]]) { await r.ev(([c, m]) => window.H.shot(c, m), [k, m ?? {}]); r.mark(k ?? 'own'); await r.frames(SEC || s); }
      await r.ev(() => { const g = window.H.G(); window.H.camera(() => { const c = g.sky.cop ?? g.car, d = g.car, a = Math.atan2(d.x - c.x, d.z - c.z); return [c.x - Math.sin(a) * 11, (c.y ?? 20) + 4, c.z - Math.cos(a) * 11, d.x, 0.5, d.z, 60]; }); }); r.mark('hawk'); await r.frames(SEC || 5); } },
  drone: make({ clock: 14 * 60, do: async (g, H) => {
    const j = g.jobs; j.rest = false; let o = null; for (let i = 0; i < 30 && !o; i++) { const q = j.makeExpress(); if (q && !q.parcels[0].depo) o = q; }
    j.accept(o); j.job.phase = 'toDrop'; const f = o.parcels[0].to.front; H.put(f.cx + 150, f.cz + 40, 0, 0, 60); j.sync(); g.mesh.fill(g.car.x, g.car.z); await H.nap(900); g.sky.launch({ x: f.cx, z: f.cz }); await H.nap(300);
    g.input.update = () => { const d = g.sky.drone, i = g.input; if (!d) return; const w = Math.atan2(d.to.x - d.x, d.to.z - d.z), e = Math.atan2(Math.sin(w - d.heading), Math.cos(w - d.heading)), far = Math.hypot(d.x - d.to.x, d.z - d.to.z); i.move.x = Math.max(-1, Math.min(1, -e * 2)); i.move.y = Math.min(1, far / 25); i.lifts = far > 22 ? (d.y < 22 ? 1 : 0) : d.y > 9 ? -1 : 0; };
  } }, [
    ['own', 6], ['near', 5, async () => { const g = window.H.G(); window.H.camera((t) => { const d = g.sky.drone ?? g.sky.in ?? g.car, h = d.heading ?? 0; return [d.x + Math.sin(h) * 3.4 + Math.cos(h) * 1.6, d.y + 0.5, d.z + Math.cos(h) * 3.4 - Math.sin(h) * 1.6, d.x, d.y + 0.1, d.z, 54]; }); }],
  ]),
  king: make({ clock: 11 * 60, do: async (g, H) => { await H.until(() => g.kings, 5000); const s = [...(g.online ? [g.online] : [])]; s[0]?.starred?.(11); setInterval(() => { if (g.online) { g.online.star = 11; g.online.state.on = true; } }, 100); H.cruise(11, 3); await H.nap(3500); } }, [
    ['front', 5, async () => { const g = window.H.G(); window.H.camera((t) => { const c = g.car, a = 2 + Math.sin(t * 0.5) * 2; window.H.free(c.x + c.fx * 13, c.z + c.fz * 13, 6); return [c.x + c.fx * 14.5 - c.fz * a, 2.1, c.z + c.fz * 14.5 + c.fx * a, c.x + c.fx * 2, 1.3, c.z + c.fz * 2, 60]; }); }], ['own', 5, async () => { window.H.shot(null); }], ['side', 4, async () => { window.H.shot('drone', { far: 13, up: 5 }); }],
  ], { car: 'malibu', courier: { cars: ['spark', 'malibu'], delivered: 1600, money: 9e8, air: AIR } }),
  flash: make({ clock: 20 * 60 + 40, do: async (g, H) => { H.cruise(10, 3.4); await H.nap(2500); } }, [
    ['front', 5, async () => { const g = window.H.G(); window.H.camera((t) => { const c = g.car, a = Math.sin(t * 0.7) * 2.4; window.H.free(c.x + c.fx * 7, c.z + c.fz * 7, 5); return [c.x + c.fx * 7.6 - c.fz * a, 1.25, c.z + c.fz * 7.6 + c.fx * a, c.x, 0.9, c.z, 56]; }); }], ['side', 4, async () => { window.H.shot('drone', { far: 9, up: 3.4 }); }], ['own', 4, async () => { window.H.shot(null); }],
  ], { car: 'tahoe', courier: { cars: ['spark', 'tahoe'], on: ['g1'], kit: ['g1'], delivered: 1600, money: 9e8, sticker: false } }),
  shopM: make({ do: async (g, H) => { const p = g.city.poisOf('market').reduce((a, b) => (Math.hypot(b.x, b.z) < Math.hypot(a.x, a.z) ? b : a)); window.P = p; H.put(p.x, p.z, Math.atan2(p.front.dx, p.front.dz), 0, 60); await H.nap(800); } }, [
    ['door', 3, async () => { const p = window.P, f = p.front; window.H.camera((t) => [p.doorX - f.ix * (12 - t) + f.iz * 4, 2.6, p.doorZ - f.iz * (12 - t) - f.ix * 4, p.doorX, 2.2, p.doorZ, 62]); }],
    ['in', 5, async () => { window.H.camera(null); await window.H.nap(300); window.H.click('kirish', '.hud-actions button') || [...document.querySelectorAll('.hud-actions button')].find((x) => /kir/i.test(x.textContent))?.click(); await window.H.until(() => window.H.G().stage?.free, 25000); await window.H.nap(700); }],
    ['take', 5, async () => { const b = [...document.querySelectorAll('.hot')]; window.HOT = b.map((x) => x.textContent); b[1]?.click(); }],
  ], { css: BARE + ' .hot,.stage-ui{opacity:0!important}' }),
  shopC: make({ do: async (g, H) => { const p = g.city.poisOf('cafe').reduce((a, b) => (Math.hypot(b.x, b.z) < Math.hypot(a.x, a.z) ? b : a)); window.P = p; H.put(p.x, p.z, Math.atan2(p.front.dx, p.front.dz), 0, 60); await H.nap(800); } }, [
    ['door', 3, async () => { const p = window.P, f = p.front; window.H.camera((t) => [p.doorX - f.ix * (12 - t) + f.iz * 4, 2.6, p.doorZ - f.iz * (12 - t) - f.ix * 4, p.doorX, 2.2, p.doorZ, 62]); }],
    ['in', 5, async () => { window.H.camera(null); await window.H.nap(300); [...document.querySelectorAll('.hud-actions button')].find((x) => /kir/i.test(x.textContent))?.click(); await window.H.until(() => window.H.G().stage?.free, 25000); await window.H.nap(700); }],
  ], { css: BARE + ' .hot,.stage-ui{opacity:0!important}' }),
  formula: make({ clock: 14 * 60, do: async (g, H) => { const m = await import('/src/courier/robots.ts'); const cd = g.camDrive.bind(g); g.camDrive = (dt) => (g.camScene ? g.camScene(dt) : cd(dt)); m.robotRace(g); await H.nap(2600); const d = g.derby, dr = d.drive; d.drive = function (dt, now) { const i = g.input.drive; if (this.on && !this.mine) { this.cruise(i); if (g.car.v < 47) { i.throttle = Math.max(i.throttle, g.car.v < 30 ? 1 : 0.6); i.brake = 0; } } return dr.call(this, dt, now); }; } }, [
    ['start', 7], ['front', 5, async () => { window.H.shot('front', { far: 8, up: 1.6, fov: 62 }); }], ['side', 4, async () => { window.H.shot('low'); }], ['by', 4, async () => { window.H.shot('drone', { far: 15, up: 7 }); }],
  ], { car: 'f1', courier: { cars: ['spark', 'f1'], money: 9e8 }, css: BARE.replace(/,\.dr-top/, '') }),
};
