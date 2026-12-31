// Runs in the page after page.js: other players for the film, without a server. The game believes it is in a shared city.
//   window.__friends = [{ name, car, logo }]; each gets `at`, a function of the film's time that returns a Moment (wire.ts).
(() => {
  const F = (window.__fr = { all: [], hits: 0, heat: null, at: () => performance.now() / 1000 });
  const list = window.__friends ?? [];
  F.all = list.map((w, i) => ({ id: i + 2, who: { id: i + 2, name: w.name, car: w.car, logo: w.logo ?? 'fargo', plate: '01 ' + (111 * (i + 1)) + ' AAA', n: 3 + i, m: 90000, park: null }, at: null, hp: 100 }));
  const Quiet = window.WebSocket;
  let wire = null;
  void import('/server/src/wire.ts').then((m) => { wire = m; });
  window.WebSocket = class extends EventTarget {
    constructor(url) {
      super(); this.url = url; this.readyState = 0; this.bufferedAmount = 0;
      if (!String(url).includes('/city')) return;
      F.ws = this;
      setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 60);
      setInterval(() => this.tell(), 50);
    }
    down(m) { this.onmessage?.({ data: typeof m === 'string' || m instanceof ArrayBuffer ? m : JSON.stringify(m) }); }
    tell() {
      const on = F.all.filter((f) => f.at); if (!on.length || !wire || this.readyState !== 1) return;
      const b = new ArrayBuffer(1 + on.length * wire.SIZE), d = new DataView(b), t = performance.now(); d.setUint8(0, wire.STATES);
      on.forEach((f, i) => wire.write(d, 1 + i * wire.SIZE, { where: 0, brake: false, left: false, right: false, full: false, vx: 0, vz: 0, pose: 0, steer: 0, ...f.at(t / 1000), id: f.id, t: Math.round(t) & 0xffff }));
      this.down(b);
    }
    send(x) {
      if (typeof x !== 'string') return;
      const m = JSON.parse(x), now = performance.now();
      if (m.t === 'hi') this.down({ t: 'in', id: 1, room: 'FRNDS', max: 20, full: false, who: F.all.map((f) => f.who), heat: null, now, talk: true });
      else if (m.t === 'echo') setTimeout(() => this.down({ t: 'echo', c: m.c, now: performance.now() }), 40);
      else if (m.t === 'hit') { F.hits++; F.onhit?.(m); }
      else if (m.t === 'do') F.ondo?.(m.k);
      else if (m.t === 'lap') F.mine = m.d;
      else if (m.t === 'done') F.done = m.ms;
    }
    close() { this.readyState = 3; }
    addEventListener(...a) { return Quiet.prototype.addEventListener.apply(this, a); }
  };
})();
