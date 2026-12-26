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

class Ear extends AudioWorkletProcessor {
  constructor(o) {
    super();
    const { rate } = o.processorOptions;
    this.step = rate / sampleRate;
    this.rate = rate;
    this.q = [];
    this.at = 0;
    this.have = 0;
    /** seconds that must be waiting before he is heard: more after every gap, slowly less again */
    this.want = 0.11;
    this.on = false;
    this.dry = 0;
    this.t = 0;
    this.a = 0;
    this.b = 0;
    this.loud = 0;
    this.port.onmessage = (e) => {
      if (e.data === null) { this.over = true; return; }
      // came just too late: next time wait a little longer
      if (!this.on && this.dry > 0 && this.dry < 0.35) this.want = Math.min(0.3, this.want + 0.05);
      this.q.push(e.data);
      this.have += e.data.length;
      // too much waiting means he is heard late: the oldest is left out
      while (this.have > rate * 0.55 && this.q.length > 2) { this.have -= this.q.shift().length - this.at; this.at = 0; }
    };
  }
  next() {
    const f = this.q[0];
    if (!f) return null;
    const v = f[this.at++];
    this.have--;
    if (this.at >= f.length) { this.q.shift(); this.at = 0; }
    return v;
  }
  process(_, outputs) {
    const y = outputs[0][0], k = 1 / (sampleRate * 0.006);
    if (!this.on) {
      this.dry += y.length / sampleRate;
      // a short word is said even if nothing follows it
      if (this.have >= this.want * this.rate || (this.have && this.dry > 0.2 && this.late > 0.16)) { this.on = true; this.want = Math.max(0.09, this.want - 0.004); }
      this.late = this.have ? (this.late || 0) + y.length / sampleRate : 0;
    }
    // more waiting than needed: a touch faster, which nobody notices, until he is heard sooner again
    const step = this.have > (this.want + 0.06) * this.rate ? this.step * 1.06 : this.step;
    for (let i = 0; i < y.length; i++) {
      if (this.on) {
        this.t += step;
        while (this.t >= 1) {
          this.t -= 1;
          const v = this.next();
          if (v === null) { this.on = false; this.dry = 0; this.late = 0; this.a = this.b; break; }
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
