// Runs in the browser's sound thread (talkie.ts): `mic` hands over the microphone in pieces at the rate of the line, `ear`
// plays the pieces of one speaker and bridges the uneven way they arrive in.
class Mic extends AudioWorkletProcessor {
  constructor(o) {
    super();
    const { rate, samples } = o.processorOptions;
    this.step = sampleRate / rate;
    this.size = samples;
    this.buf = new Float32Array(samples);
    this.n = 0;
    this.t = 0;
    this.last = 0;
  }
  process(inputs) {
    const x = inputs[0][0];
    if (!x) return true;
    for (let i = 0; i < x.length; i++) {
      // those of the slower rate that lie between the last sample and this one
      while (this.t < 1) {
        this.buf[this.n++] = this.last + (x[i] - this.last) * this.t;
        this.t += this.step;
        if (this.n === this.size) { this.port.postMessage(this.buf, [this.buf.buffer]); this.buf = new Float32Array(this.size); this.n = 0; }
      }
      this.t -= 1;
      this.last = x[i];
    }
    return true;
  }
}

/** Seconds: the least and the most that wait before he is heard, and beyond which the oldest is left out. */
const LEAST = 0.11, MOST = 0.5, FULL = 1;

class Ear extends AudioWorkletProcessor {
  constructor() {
    super();
    this.q = [];
    this.at = 0;
    /** seconds of speech that wait */
    this.have = 0;
    /** how long must wait before he is heard, from how unevenly the last pieces came */
    this.want = 0.14;
    this.late = [];
    this.base = Infinity;
    this.told = 0;
    this.on = false;
    this.dry = 0;
    this.slow = 0;
    this.t = 0;
    this.a = 0;
    this.b = 0;
    this.loud = 0;
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m === null) { this.over = true; return; }
      const now = currentTime, long = m.x.length / m.rate;
      // numbers go up by one while he speaks and jump when he starts again
      if (m.seq !== ((this.seq + 1) & 255) || now - this.last > 4) { this.due = now; this.base = 0; this.fresh = true; } else this.due += long;
      this.seq = m.seq; this.last = now;
      const off = now - this.due;
      this.base = Math.min(this.base, off);
      this.late.push(off - this.base);
      if (this.late.length > 90) this.late.shift();
      // nearly the worst of the last few seconds, and a little more
      const s = [...this.late].sort((x, y) => x - y), w = Math.max(LEAST, Math.min(MOST, s[Math.floor((s.length - 1) * 0.98)] + 0.08));
      this.want += (w - this.want) * (w > this.want ? 1 : 0.06);
      if (Math.abs(this.want - this.told) > 0.05) { this.told = this.want; this.port.postMessage(this.want); }
      this.q.push(m);
      this.have += long;
      while (this.have > FULL && this.q.length > 2) { const f = this.q.shift(); this.have -= (f.x.length - this.at) / f.rate; this.at = 0; }
    };
  }
  /** The next sample, at whatever rate its piece was packed. */
  next() {
    const f = this.q[0];
    if (!f) return null;
    const v = f.x[this.at++];
    this.have -= 1 / f.rate;
    if (this.at >= f.x.length) { this.q.shift(); this.at = 0; if (!this.q.length) this.have = 0; }
    return v;
  }
  process(_, outputs) {
    const y = outputs[0][0], k = 1 / (sampleRate * 0.008), long = y.length / sampleRate;
    if (!this.on) {
      this.dry += long;
      this.slow = this.have ? this.slow + long : 0;
      // a short word is said even if nothing follows it
      if (this.have >= this.want || (this.have && this.slow > this.want)) { this.on = true; this.fresh = false; }
    }
    // little is left: he speaks a touch slower, which nobody notices, and what is still under way has time to come;
    // much is waiting: a touch faster, until he is heard sooner again
    const goal = this.have < this.want * 0.45 ? 0.86 : this.have < this.want * 0.8 ? 0.95 : this.have > this.want + 0.35 ? 1.16 : this.have > this.want + 0.12 ? 1.07 : 1;
    this.pace = (this.pace || 1) + (goal - (this.pace || 1)) * 0.02;
    for (let i = 0; i < y.length; i++) {
      if (this.on) {
        this.t += ((this.q[0]?.rate || 12000) / sampleRate) * this.pace;
        while (this.t >= 1) {
          this.t -= 1;
          const v = this.next();
          if (v === null) { this.on = false; this.dry = this.slow = 0; this.a = this.b; break; }
          this.a = this.b;
          this.b = v;
        }
      }
      // in and out without a click
      this.loud += this.on ? Math.min(k, 1 - this.loud) : -Math.min(k, this.loud);
      y[i] = (this.a + (this.b - this.a) * this.t) * this.loud;
    }
    return !this.over;
  }
}

registerProcessor('mic', Mic);
registerProcessor('ear', Ear);
