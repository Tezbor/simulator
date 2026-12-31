// Runs in the page before the game does. It gives the game a clock and a loudspeaker of our own: time only moves
// when a picture has been taken, and every sound is written down to the sample instead of being played. However
// slow the computer is, the film runs smoothly and the sound fits.
(() => {
  const nap = window.setTimeout.bind(window), RATE = 48000, MAX = window.__recMax ?? 90;

  // ---- chance: the same every time, so that the film is what the rehearsal was
  let seed = (window.__seed ?? 7) | 0;
  Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // the dev server must not reload a page that is being filmed
  window.WebSocket = class extends EventTarget { constructor(url) { super(); this.url = url; this.readyState = 0; } send() {} close() {} };

  // ---- the clock
  const T0 = Date.parse('2026-12-25T09:00:00+05:00'), RealDate = Date;
  let now = 1000, seq = 0;
  const timers = new Map();
  let rafs = new Map();
  performance.now = () => now;
  window.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(T0 + now); } static now() { return T0 + now; } };
  const later = (f, ms, a, every) => { const id = ++seq; timers.set(id, { id, at: now + Math.max(every ? 1 : 0, +ms || 0), f, a, every: every ? Math.max(1, +ms || 0) : 0 }); return id; };
  window.setTimeout = (f, ms, ...a) => later(f, ms, a, false);
  window.setInterval = (f, ms, ...a) => later(f, ms, a, true);
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
  window.requestAnimationFrame = (f) => { const id = ++seq; rafs.set(id, f); return id; };
  window.cancelAnimationFrame = (id) => { rafs.delete(id); };
  window.requestIdleCallback = (f) => window.setTimeout(() => f({ didTimeout: false, timeRemaining: () => 10 }), 1);

  // ---- whatever is still on its way from the server or being unpacked
  let busy = 0;
  const hold = (p) => { busy++; const done = () => { busy--; }; p.then(done, done); return p; };
  const wrap = (o, k) => { const f = o[k]; o[k] = function (...a) { return hold(f.apply(this, a)); }; };
  wrap(window, 'fetch'); wrap(window, 'createImageBitmap'); wrap(BaseAudioContext.prototype, 'decodeAudioData');
  for (const k of ['arrayBuffer', 'blob', 'json', 'text']) wrap(Response.prototype, k);
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', { ...src, set(v) { src.set.call(this, v); if (v && !this.complete) hold(new Promise((r) => { this.addEventListener('load', r, { once: true }); this.addEventListener('error', r, { once: true }); })); } });
  const settle = async () => { for (let i = 0; i < 400; i++) { await new Promise((r) => nap(r, 0)); if (busy <= 0 && i) return; if (busy > 0) await new Promise((r) => nap(r, 8)); } };

  // ---- the loudspeaker
  const P = OfflineAudioContext.prototype, sound = new OfflineAudioContext(2, RATE * MAX, RATE);
  const halt = P.suspend.bind(sound), go = P.resume.bind(sound);
  sound.resume = sound.suspend = sound.close = async () => {};
  Object.defineProperty(sound, 'state', { get: () => 'running' });
  window.AudioContext = window.webkitAudioContext = function () { return sound; };
  let film = null, at = 0;

  // ---- CSS animations follow the same clock
  const moves = new WeakMap();
  const animate = (ms) => {
    for (const a of document.getAnimations()) {
      let t = moves.get(a);
      if (t === undefined) { a.pause(); t = 0; } else t += ms;
      moves.set(a, t);
      const end = a.effect?.getComputedTiming().endTime ?? 0;
      if (t >= end) a.finish(); else a.currentTime = t;
    }
  };

  const advance = (ms) => {
    const end = now + ms;
    for (let guard = 0; guard < 4000; guard++) {
      let next = null;
      for (const t of timers.values()) if (t.at <= end && (!next || t.at < next.at || (t.at === next.at && t.id < next.id))) next = t;
      if (!next) break;
      now = Math.max(now, next.at);
      if (next.every) next.at = now + next.every; else timers.delete(next.id);
      try { next.f(...next.a); } catch (e) { console.error(e); }
    }
    now = end;
    const list = [...rafs.values()];
    rafs = new Map();
    for (const f of list) try { f(now); } catch (e) { console.error(e); }
  };

  window.__rec = {
    /** From here on the sound is written down. */
    async begin() { const first = halt(0); film = sound.startRendering(); await first; },
    /** Time passes: timers, the game, its sound and what moves on the page, all by the same step. */
    async pass(ms) {
      advance(ms);
      await settle();
      animate(ms);
      if (!film) return;
      at += ms / 1000;
      if (at > MAX - 0.5) throw new Error('longer than ' + MAX + ' s of sound: raise max of this scene');
      const stop = halt(at);
      void go();
      await stop;
    },
    sec: () => at,
    /** The sound of these stretches [from, to], one after the other, as 16-bit samples, left and right by turns, in base64. */
    async end(cuts) {
      void go();
      const b = await film, L = b.getChannelData(0), R = b.getChannelData(1), at = (t) => Math.min(b.length, Math.round(t * RATE));
      const out = new Int16Array(cuts.reduce((n, [a, z]) => n + at(z) - at(a), 0) * 2), soft = RATE * 0.012;
      let o = 0;
      for (const [a, z] of cuts) for (let i = at(a), n = 0, e = at(z); i < e; i++, n++) {
        const k = 32767 * Math.min(1, n / soft, (e - i) / soft);
        out[o++] = Math.max(-1, Math.min(1, L[i])) * k; out[o++] = Math.max(-1, Math.min(1, R[i])) * k;
      }
      const u = new Uint8Array(out.buffer);
      let s = '';
      for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
      return btoa(s);
    },
  };
})();
