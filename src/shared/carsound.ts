// The sound of driving, made from what the car is doing: each cylinder's beat at the right revs and
// firing angle, intake and exhaust, gearbox, tyres, wind, the traffic going past, crashes and sirens.
import { audioOut } from './audio';

export interface Voice {
  /** 0 for electric cars */
  cyl: 0 | 3 | 4 | 6 | 8;
  /** Hz where the engine's own sound is cut off at idle: small engines are brighter */
  tone: number;
  body: number;
  exhaust: number;
  /** how unlike the cylinders are, 0–0.4 */
  rough: number;
  bright: number;
  /** valves and belts */
  tick: number;
  turbo: number;
  /** exhaust crackle when the pedal is lifted */
  pops: number;
  /** electric motor and inverter */
  whine: number;
}
const V = (cyl: Voice['cyl'], tone: number, exhaust: number, rough: number, bright: number, tick: number, more: Partial<Voice> = {}): Voice => ({ cyl, tone, body: 1, exhaust, rough, bright, tick, turbo: 0, pops: 0, whine: 0, ...more });
const VOICES: Record<string, Voice> = {
  spark: V(4, 980, 0.86, 0.08, 1.06, 0.55), matiz: V(3, 1020, 0.95, 0.2, 1.1, 0.85), tico: V(3, 1200, 1.1, 0.29, 1.25, 1.1),
  damas: V(3, 1120, 1.05, 0.34, 1.16, 1.25, { body: 1.12 }), nexia: V(4, 1060, 1.2, 0.13, 1.12, 0.7), cobalt: V(4, 870, 1, 0.06, 1, 0.45),
  gentra: V(4, 830, 0.92, 0.06, 0.95, 0.4), onix: V(3, 820, 1, 0.15, 0.93, 0.35, { turbo: 0.55 }), tracker: V(3, 760, 1, 0.14, 0.88, 0.35, { turbo: 0.6 }),
  malibu: V(4, 700, 1.08, 0.05, 0.92, 0.3, { turbo: 0.5 }), camry: V(4, 730, 0.88, 0.05, 0.85, 0.45), tiggo7: V(4, 730, 1, 0.06, 0.88, 0.35, { turbo: 0.55 }),
  jolion: V(4, 760, 1, 0.06, 0.9, 0.35, { turbo: 0.6 }), univ: V(4, 850, 1.18, 0.09, 1.04, 0.35, { turbo: 0.7, pops: 0.35 }), monjaro: V(4, 660, 0.94, 0.05, 0.85, 0.3, { turbo: 0.5 }),
  equinox: V(4, 700, 1.08, 0.05, 0.92, 0.3, { turbo: 0.5 }), tahoe: V(8, 560, 1.4, 0.2, 0.95, 0.3, { body: 1.1 }), f1: V(6, 1500, 1.5, 0.05, 1.35, 0.55, { turbo: 0.5, pops: 0.7 }),
  gv80: V(6, 620, 1.05, 0.06, 0.88, 0.25, { turbo: 0.35 }), m5: V(8, 750, 1.36, 0.12, 1.12, 0.3, { turbo: 0.4, pops: 0.85 }), g63: V(8, 570, 1.5, 0.24, 1, 0.3, { turbo: 0.3, pops: 0.9, body: 1.12 }),
  p911: V(6, 1130, 1.3, 0.16, 1.4, 0.55, { turbo: 0.34, pops: 0.8 }), seagull: V(0, 600, 0, 0, 1, 0, { whine: 1.05 }), yuanup: V(0, 600, 0, 0, 1, 0, { whine: 1.05 }),
  chazor: V(0, 560, 0, 0, 1, 0, { whine: 0.9 }), song: V(0, 540, 0, 0, 1, 0, { whine: 0.85 }), zeekr001: V(0, 520, 0, 0, 1, 0, { whine: 1.25 }), li: V(0, 500, 0, 0, 1, 0, { whine: 0.95 }),
  coach: V(6, 480, 1.5, 0.2, 0.8, 1.4, { body: 1.4 }),
};
const SAME: Record<string, string> = { lacetti: 'gentra', han: 'zeekr001', labo: 'damas' };
export const voiceOf = (model: string | undefined): Voice => VOICES[model ?? ''] ?? VOICES[SAME[model ?? ''] ?? 'cobalt'];

/** One engine cycle as overtones: every cylinder fires at its own moment and a little differently. */
function cycle(ctx: BaseAudioContext, v: Voice, exhaust: boolean): PeriodicWave {
  const n = 40, N = v.cyl || 4, re = new Float32Array(n), im = new Float32Array(n);
  const uneven = [0.7, -0.5, 0.35, -0.8, 0.55, -0.3, 0.15, -0.65];
  // an uneven V8 beats because its two banks breathe through separate pipes
  const bank = N === 8 ? [1, 0.62, 1, 1, 0.62, 1, 0.62, 0.62] : N === 6 ? [1, 0.86, 1, 0.86, 1, 0.86] : [1, 1, 1, 1];
  const fall = N * (exhaust ? 1.15 : 0.75) * v.bright;
  for (let h = 1; h < n; h++) {
    const a = Math.exp(-h / fall) * (exhaust ? Math.min(1, 0.4 + h / N) : 1);
    for (let c = 0; c < N; c++) {
      const p = (h * c * Math.PI * 2) / N, w = (1 + v.rough * uneven[c]) * (exhaust ? bank[c % bank.length] : 1);
      re[h] += a * w * Math.cos(p); im[h] += a * w * Math.sin(p);
    }
  }
  return ctx.createPeriodicWave(re, im);
}

export interface CarState {
  rpm: number; redline: number; load: number;
  /** m/s over the ground */
  speed: number;
  /** the pedal is down */
  gas: boolean;
  gear: number; shifting: boolean;
  slipF: number; slipR: number;
  hand: boolean;
  /** on soil or paving instead of asphalt */
  soft: boolean;
  scrape: number;
  /** 0 outside, 1 inside the car */
  inside: number;
}

interface Band { f: BiquadFilterNode; g: GainNode }

export class CarSound {
  private ctx: AudioContext;
  private out: GainNode;
  /** a loud engine is held back a little: a crash, a horn and a voice must come through */
  private mix: GainNode;
  private o1: OscillatorNode; private o2: OscillatorNode; private g1: GainNode; private g2: GainNode;
  private lp: BiquadFilterNode; private drive: GainNode;
  private hum: OscillatorNode; private humG: GainNode; private hum2: OscillatorNode; private hum2G: GainNode;
  private tick: OscillatorNode; private tickG: GainNode;
  private whistle: OscillatorNode; private whistleG: GainNode;
  private back: OscillatorNode; private backG: GainNode;
  private nz: AudioBufferSourceNode;
  private breath: Band; private roll: Band; private rumble: Band; private wind: Band; private squeal: Band; private squeal2: Band; private hiss: Band; private gravel: Band; private metal: Band; private spool: Band;
  private was = false; private boost = 0; private lastGear = 1; private wobble = 0; private popAt = 0;
  private lost = false;

  constructor(private v: Voice, a: { ctx: AudioContext; out: AudioNode; noise: AudioBuffer }) {
    const c = (this.ctx = a.ctx);
    this.out = c.createGain();
    this.out.gain.value = 0;
    this.mix = c.createGain();
    this.mix.gain.value = 0.66;
    this.out.connect(this.mix).connect(a.out);
    this.out.gain.setTargetAtTime(1, c.currentTime, 0.12);
    const osc = (type: OscillatorType | PeriodicWave, to: AudioNode, hz = 60): [OscillatorNode, GainNode] => {
      const o = c.createOscillator(), g = c.createGain();
      if (typeof type === 'string') o.type = type as OscillatorType; else o.setPeriodicWave(type);
      o.frequency.value = hz; g.gain.value = 0;
      o.connect(g).connect(to); o.start();
      return [o, g];
    };
    // engine: intake and exhaust, a little overdriven when pulling, through the pipe and the body
    this.drive = c.createGain();
    const shape = c.createWaveShaper();
    shape.curve = Float32Array.from({ length: 513 }, (_, i) => { const x = (i - 256) / 256; return Math.tanh(x * 2.2 + 0.12 * x * x) * 0.8; });
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = v.tone; this.lp.Q.value = 0.5;
    const boom = c.createBiquadFilter(); boom.type = 'peaking'; boom.frequency.value = 118; boom.Q.value = 0.9; boom.gain.value = 5;
    const nasal = c.createBiquadFilter(); nasal.type = 'peaking'; nasal.frequency.value = 520; nasal.Q.value = 1.1; nasal.gain.value = 2.5;
    this.drive.connect(shape).connect(this.lp).connect(boom).connect(nasal).connect(this.out);
    [this.o1, this.g1] = osc(cycle(c, v, false), this.drive, 7);
    [this.o2, this.g2] = osc(cycle(c, v, true), this.drive, 7);
    [this.hum, this.humG] = osc(c.createPeriodicWave(new Float32Array(8), new Float32Array([0, 0.6, 1, 0.12, 0.24, 0, 0.06, 0.03])), this.out, 90);
    [this.hum2, this.hum2G] = osc('sine', this.out, 700);
    [this.tick, this.tickG] = osc(c.createPeriodicWave(new Float32Array(10), new Float32Array([0, 0.35, 0.8, 0.15, 0.6, 0.3, 0.2, 0.15, 0.05, 0.12])), this.out, 60);
    [this.whistle, this.whistleG] = osc('sine', this.out, 3000);
    [this.back, this.backG] = osc('triangle', this.out, 200);
    this.nz = c.createBufferSource(); this.nz.buffer = a.noise; this.nz.loop = true;
    const band = (f: number, q: number, type: BiquadFilterType = 'bandpass'): Band => {
      const b = c.createBiquadFilter(), g = c.createGain();
      b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0;
      this.nz.connect(b).connect(g).connect(this.out);
      return { f: b, g };
    };
    this.breath = band(480, 1.3); this.roll = band(430, 0.5); this.rumble = band(105, 0.9); this.wind = band(900, 0.4, 'highpass');
    this.squeal = band(1050, 21); this.squeal2 = band(1560, 26); this.hiss = band(2300, 0.8); this.gravel = band(240, 0.7); this.metal = band(1900, 2.4); this.spool = band(2500, 2);
    this.nz.start();
  }

  private to(p: AudioParam, v: number, t = 0.05): void { p.setTargetAtTime(v, this.ctx.currentTime, t); }

  update(s: CarState, dt: number): void {
    if (this.lost) return;
    const v = this.v, T = this.ctx.currentTime, kmh = Math.abs(s.speed) * 3.6, r = Math.min(1.05, s.rpm / s.redline), load = s.load;
    this.wobble += dt;
    const out = 1 - s.inside * 0.4;
    this.to(this.mix.gain, 0.66 - 0.2 * load * r, 0.1);
    if (v.cyl) {
      const hunt = (6 + 42 * v.rough) * Math.sin(this.wobble * 12.7) + 9 * Math.sin(this.wobble * 5.1);
      let f = (Math.max(620, s.rpm) + hunt * (1 - r)) / 120;
      const cut = s.shifting ? 0.35 : 1, limit = r > 0.985 && s.gas && this.wobble % 0.085 > 0.05 ? 0.2 : 1;
      this.to(this.o1.frequency, f, 0.03); this.to(this.o2.frequency, f, 0.03);
      const pull = (0.3 + 0.7 * load) * cut * limit;
      this.to(this.drive.gain, 0.55 + 0.75 * load, 0.05);
      this.to(this.g1.gain, (0.05 + 0.085 * pull) * v.body, 0.035);
      this.to(this.g2.gain, (0.022 + 0.115 * pull * (0.55 + 0.45 * r)) * v.exhaust * out, 0.035);
      this.to(this.lp.frequency, (v.tone * (0.72 + 0.6 * load) + 2700 * r * v.bright * (0.35 + 0.65 * load)) * (1 - 0.5 * s.inside), 0.05);
      this.to(this.tick.frequency, f * 8, 0.04);
      this.to(this.tickG.gain, v.tick * (0.012 + 0.02 * r) * out, 0.08);
      this.to(this.breath.f.frequency, 190 + 780 * r, 0.06);
      this.to(this.breath.g.gain, 0.13 * load * r * v.bright + 0.012, 0.06);
      // turbo: spools up, sighs when the pedal is lifted
      const want = s.gas ? Math.min(1, Math.max(0, r * 1.5 - 0.2)) * v.turbo : 0;
      this.boost += (want - this.boost) * Math.min(1, dt * (want > this.boost ? 2.4 : 7));
      this.to(this.whistle.frequency, 2700 + 5600 * this.boost, 0.05); this.to(this.whistleG.gain, 0.02 * this.boost * this.boost, 0.05);
      this.to(this.spool.f.frequency, 1700 + 2600 * this.boost, 0.05); this.to(this.spool.g.gain, 0.09 * this.boost * this.boost, 0.05);
      if (this.was && !s.gas) {
        if (this.boost > 0.22) this.puff(5200, 1000, 0.15 * this.boost, 0.26);
        if (v.pops > 0.3 && r > 0.4) this.popAt = 5;
      }
      if (this.popAt > 0 && Math.random() < dt * 14) { this.popAt--; this.puff(900 + Math.random() * 900, 180, v.pops * (0.09 + Math.random() * 0.1), 0.05); }
      if (s.gear > 0 && s.gear !== this.lastGear) this.thump(s.gear > this.lastGear ? 105 : 130, 46, v.pops > 0.5 ? 0.13 : 0.055, 0.1);
      f = 210 + kmh * 9; this.to(this.back.frequency, f, 0.05); this.to(this.backG.gain, s.gear < 0 ? 0.03 * Math.min(1, kmh / 8) : 0, 0.05);
    } else {
      // electric: the motor sings with speed, the inverter hums when it works
      const on = Math.min(1, kmh / 7);
      this.to(this.hum.frequency, 74 + kmh * 7.4, 0.05); this.to(this.humG.gain, v.whine * (0.022 + 0.062 * load) * on, 0.06);
      this.to(this.hum2.frequency, 430 + kmh * 17.5, 0.05); this.to(this.hum2G.gain, v.whine * (0.003 + 0.012 * load) * on, 0.06);
      // the soft chord that warns people on foot
      const warn = kmh < 28 ? Math.min(1, kmh / 5) * Math.min(1, (28 - kmh) / 8) : 0;
      this.to(this.tick.frequency, 294 * (1 + kmh * 0.004) / 2, 0.08); this.to(this.tickG.gain, 0.03 * warn, 0.1);
      this.to(this.back.frequency, 440, 0.05); this.to(this.backG.gain, s.gear < 0 ? 0.028 * (Math.sin(T * 11) > 0 ? 1 : 0.1) : 0, 0.03);
    }
    this.was = s.gas; if (s.gear > 0) this.lastGear = s.gear;
    // ---- tyres, road and wind ----
    const q = Math.min(1.3, kmh / 110), sl = Math.max(s.slipF * 0.8, s.slipR);
    this.to(this.roll.f.frequency, 330 + 330 * q, 0.1); this.to(this.roll.g.gain, 0.24 * Math.pow(q, 1.35), 0.12);
    this.to(this.rumble.g.gain, 0.42 * Math.sqrt(q) * (s.soft ? 1.7 : 1), 0.1);
    this.to(this.wind.g.gain, 0.05 * q * q, 0.15);
    this.to(this.gravel.f.frequency, 200 + 260 * q, 0.1); this.to(this.gravel.g.gain, s.soft ? 0.5 * Math.min(1, kmh / 30) : 0, 0.08);
    const sing = s.soft ? 0.1 : 1;
    this.to(this.squeal.f.frequency, 900 + 330 * q + 70 * Math.sin(this.wobble * 23) - 140 * sl, 0.03);
    this.to(this.squeal2.f.frequency, 1390 + 420 * q + 90 * Math.sin(this.wobble * 17 + 1), 0.03);
    this.to(this.squeal.g.gain, 1.5 * Math.pow(sl, 0.8) * sing, 0.045); this.to(this.squeal2.g.gain, 0.95 * Math.pow(sl, 1.2) * sing, 0.045);
    this.to(this.hiss.g.gain, 0.34 * sl * (0.4 + q) + (s.hand && kmh > 8 ? 0.06 : 0), 0.05);
    this.to(this.metal.f.frequency, 1500 + 900 * Math.random(), 0.02); this.to(this.metal.g.gain, s.scrape * (0.5 + 0.5 * Math.random()), 0.02);
  }

  private puff(f0: number, f1: number, vol: number, dur: number): void { burst(this.ctx, this.out, this.nz.buffer!, f0, f1, vol, dur); }
  private thump(f0: number, f1: number, vol: number, dur: number): void { thump(this.ctx, this.out, f0, f1, vol, dur); }

  starter(): void {
    const c = this.ctx;
    if (!this.v.cyl) { chord(c, this.out, [523, 784, 1046], 0.05, 0.5); return; }
    for (let i = 0; i < 5; i++) { burst(c, this.out, this.nz.buffer!, 900, 260, 0.16, 0.09, i * 0.105); thump(c, this.out, 150, 92, 0.12, 0.09, i * 0.105); }
    thump(c, this.out, 95, 160, 0.2, 0.35, 0.56);
  }

  /** Quieter while people talk. */
  level(k: number): void { this.to(this.out.gain, k, 0.15); }

  stop(): void {
    if (this.lost) return;
    this.lost = true;
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, 0.05);
    for (const o of [this.o1, this.o2, this.hum, this.hum2, this.tick, this.whistle, this.back, this.nz]) o.stop(t + 0.4);
    setTimeout(() => this.out.disconnect(), 600);
  }
}

// ---- single sounds ------------------------------------------------------------------------------

function burst(c: AudioContext, out: AudioNode, noise: AudioBuffer, f0: number, f1: number, vol: number, dur: number, at = 0): void {
  const t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noise; f.type = 'lowpass';
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
function thump(c: AudioContext, out: AudioNode, f0: number, f1: number, vol: number, dur: number, at = 0): void {
  const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
function chord(c: AudioContext, out: AudioNode, fs: number[], vol: number, dur: number): void {
  fs.forEach((f, i) => { const t = c.currentTime + i * 0.09, o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02); });
}

const made = new Map<string, AudioBuffer>();
/** Recorded once in memory: bent metal, a deep thud, glass that rains down afterwards. `kind` 0 light, 1 hard, 2 wreck. */
function crashBuffer(rate: number, kind: number, take: number): AudioBuffer {
  const key = kind + '/' + take, old = made.get(key);
  if (old) return old;
  const R = rate, len = Math.round(R * [0.6, 1.3, 2.1][kind]), b = new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: R }), k = [0.55, 0.85, 1][kind];
  let seed = 977 * (take + 1) + kind * 131;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    // the thud
    let ph = 0, lp = 0, lp2 = 0;
    for (let i = 0; i < len; i++) {
      const t = i / R, e = Math.exp(-t / (0.07 + 0.05 * kind));
      ph += (Math.PI * 2 * (46 + 88 * Math.exp(-t / 0.03))) / R;
      const n = rnd() * 2 - 1;
      lp += (n - lp) * 0.22; lp2 += (n - lp2) * 0.045;
      d[i] = Math.sin(ph) * e * 0.75 * k + lp * Math.exp(-t / (0.035 + 0.03 * kind)) * 1.25 + lp2 * Math.exp(-t / 0.16) * 1.1 * k;
    }
    const ring = (at: number, f: number, decay: number, a: number, noise: number) => {
      const s = Math.floor(at * R), n = Math.min(len - s, Math.floor(decay * 6 * R)), w = (Math.PI * 2 * f) / R, p = rnd() * 6;
      for (let i = 0; i < n; i++) d[s + i] += (Math.sin(w * i + p) * (1 - noise) + (rnd() * 2 - 1) * noise) * a * Math.exp(-i / (decay * R)) * Math.min(1, i / 20);
    };
    // sheet metal folding: many small knocks, thick at first
    const knocks = [16, 60, 110][kind];
    for (let i = 0; i < knocks; i++) ring(0.002 + Math.pow(rnd(), 2.2) * [0.12, 0.34, 0.6][kind], 210 + Math.pow(rnd(), 1.6) * 2600, 0.006 + rnd() * 0.03, (0.1 + rnd() * 0.24) * k, 0.3);
    if (kind > 0) {
      const glass = kind === 1 ? 26 : 70;
      for (let i = 0; i < glass; i++) ring(0.05 + Math.pow(rnd(), 1.5) * (kind === 1 ? 0.65 : 1.35), 2900 + rnd() * 6200, 0.012 + rnd() * 0.045, 0.025 + rnd() * 0.07, 0.08);
      for (let i = 0; i < 3 + kind * 3; i++) ring(0.4 + rnd() * (kind === 1 ? 0.6 : 1.2), 420 + rnd() * 700, 0.012 + rnd() * 0.02, 0.09 + rnd() * 0.09, 0.4);
    }
    let top = 0.001;
    for (let i = 0; i < len; i++) { d[i] = Math.tanh(d[i] * 1.5); top = Math.max(top, Math.abs(d[i])); }
    const tail = Math.floor(R * 0.05);
    for (let i = 0; i < len; i++) d[i] *= (0.92 / top) * Math.min(1, (len - i) / tail);
  }
  made.set(key, b);
  return b;
}

/** Works them all out ahead, one at a time: in the middle of a crash each would hold up the picture. */
export async function prepareCrashes(): Promise<void> {
  if (typeof AudioBuffer === 'undefined') return;
  for (let take = 0; take < 3; take++) for (let kind = 0; kind < 3; kind++) {
    if (made.has(kind + '/' + take)) continue;
    await new Promise((r) => setTimeout(r, 40));
    crashBuffer(RATE, kind, take);
  }
}
/** half the usual rate is enough for bent metal, and is ready in half the time */
const RATE = 32000;

/** `hard` 0–1. */
export function crashSound(hard: number, pan = 0): void {
  const a = audioOut();
  if (!a) return;
  const kind = hard > 0.72 ? 2 : hard > 0.28 ? 1 : 0, s = a.ctx.createBufferSource(), g = a.ctx.createGain(), p = a.ctx.createStereoPanner();
  // one that is ready, whatever the dice say
  const take = Math.floor(Math.random() * 3), ready = [take, 0, 1, 2].find((k) => made.has(kind + '/' + k));
  s.buffer = crashBuffer(RATE, kind, ready ?? take);
  s.playbackRate.value = 0.92 + Math.random() * 0.18;
  g.gain.value = 0.45 + 0.95 * Math.min(1, hard);
  p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
  s.connect(g).connect(p).connect(a.out); s.start();
}

export function kerbSound(k: number): void {
  const a = audioOut();
  if (!a) return;
  thump(a.ctx, a.out, 112, 40, 0.34 * k, 0.15); burst(a.ctx, a.out, a.noise, 900, 110, 0.32 * k, 0.12); thump(a.ctx, a.out, 88, 44, 0.2 * k, 0.16, 0.09);
}

/** Two notes through a tin trumpet: every car has its own. */
export function hornSound(pitch: number, dur: number, vol: number, pan = 0, times = 1): void {
  const a = audioOut();
  if (!a) return;
  const c = a.ctx, g = c.createGain(), p = c.createStereoPanner(), w = c.createPeriodicWave(new Float32Array(9), new Float32Array([0, 0.8, 1, 0.55, 0.42, 0.26, 0.16, 0.12, 0.05]));
  p.pan.value = Math.max(-0.9, Math.min(0.9, pan)); g.gain.value = 0;
  g.connect(p).connect(a.out);
  const t = c.currentTime, step = dur + 0.09;
  for (let i = 0; i < times; i++) { g.gain.setValueAtTime(0, t + i * step); g.gain.linearRampToValueAtTime(vol, t + i * step + 0.012); g.gain.setValueAtTime(vol, t + i * step + dur - 0.03); g.gain.linearRampToValueAtTime(0, t + i * step + dur); }
  for (const f of [396, 497]) { const o = c.createOscillator(); o.setPeriodicWave(w); o.frequency.setValueAtTime(f * pitch * 0.95, t); o.frequency.setTargetAtTime(f * pitch, t, 0.012); o.connect(g); o.start(t); o.stop(t + times * step); }
}

// ---- the street: cars that pass, the city far away, birds -----------------------------------------

export interface Passer { dx: number; dz: number; vx: number; vz: number; v: number; big: boolean }
interface Slot { o: OscillatorNode; og: GainNode; nf: BiquadFilterNode; ng: GainNode; p: StereoPannerNode; id: object | null }

export class StreetSound {
  private slots: Slot[] = [];
  private out: GainNode;
  private nz: AudioBufferSourceNode;
  private bed: GainNode;
  private birds = 2; private far = 6;
  private c: AudioContext;
  constructor(private a: { ctx: AudioContext; out: AudioNode; noise: AudioBuffer }) {
    const c = (this.c = a.ctx);
    this.out = c.createGain(); this.out.connect(a.out);
    this.nz = c.createBufferSource(); this.nz.buffer = a.noise; this.nz.loop = true; this.nz.playbackRate.value = 0.83;
    const w = cycle(c, voiceOf('cobalt'), true);
    for (let i = 0; i < 4; i++) {
      const o = c.createOscillator(), og = c.createGain(), nf = c.createBiquadFilter(), ng = c.createGain(), p = c.createStereoPanner(), lp = c.createBiquadFilter();
      o.setPeriodicWave(w); o.frequency.value = 14 + i; og.gain.value = 0; ng.gain.value = 0; nf.type = 'bandpass'; nf.frequency.value = 700; nf.Q.value = 0.5; lp.type = 'lowpass'; lp.frequency.value = 1100;
      o.connect(lp).connect(og).connect(p); this.nz.connect(nf).connect(ng).connect(p); p.connect(this.out); o.start();
      this.slots.push({ o, og, nf, ng, p, id: null });
    }
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 210;
    this.bed = c.createGain(); this.bed.gain.value = 0;
    this.nz.connect(f).connect(this.bed).connect(this.out); this.nz.start();
  }

  /** `near`: the closest cars as seen from the ear; `rx, rz` points to the ear's right. */
  update(dt: number, near: { id: object; s: Passer }[], rx: number, rz: number, night: number, green: number): void {
    const T = this.c.currentTime;
    this.bed.gain.setTargetAtTime(0.16 - 0.06 * night, T, 0.4);
    for (const s of this.slots) if (s.id && !near.some((n) => n.id === s.id)) { s.id = null; s.og.gain.setTargetAtTime(0, T, 0.08); s.ng.gain.setTargetAtTime(0, T, 0.08); }
    for (const n of near) {
      let s = this.slots.find((q) => q.id === n.id);
      if (!s) { s = this.slots.find((q) => !q.id); if (!s) break; s.id = n.id; }
      // one that rolls backwards has a speed below nothing, and a number that is none stops the whole picture
      const { dx, dz, vx, vz, big } = n.s, v = Math.abs(n.s.v), d = Math.max(2.5, Math.hypot(dx, dz));
      if (!Number.isFinite(d + vx + vz + v)) continue;
      const closing = -(dx * vx + dz * vz) / d, dop = 343 / (343 - Math.max(-60, Math.min(60, closing))), near1 = Math.pow(4 / (d + 2), 1.35), q = Math.min(1, v / 18);
      s.p.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, ((dx * rx + dz * rz) / d) * 0.9)), T, 0.05);
      const rpm = big ? 700 + v * 70 : 900 + ((v * 3.6) % 34) * 48 + v * 14;
      s.o.frequency.setTargetAtTime((rpm / 120) * dop, T, 0.06); s.og.gain.setTargetAtTime((big ? 0.24 : 0.1) * near1, T, 0.07);
      s.nf.frequency.setTargetAtTime((380 + 620 * q) * dop, T, 0.06); s.ng.gain.setTargetAtTime(0.85 * near1 * Math.pow(q, 1.2), T, 0.06);
    }
    this.birds -= dt;
    if (this.birds <= 0) { this.birds = 0.8 + Math.random() * (green > 0.3 ? 3 : 8); if (night < 0.4) this.bird(0.012 + 0.03 * green); }
    this.far -= dt;
    if (this.far <= 0) { this.far = 7 + Math.random() * 16; hornSound(0.86 + Math.random() * 0.5, 0.12 + Math.random() * 0.4, 0.006 + Math.random() * 0.007, Math.random() * 1.6 - 0.8, Math.random() < 0.4 ? 2 : 1); }
  }

  private bird(vol: number): void {
    const c = this.c, g = c.createGain(), p = c.createStereoPanner(), t0 = c.currentTime;
    p.pan.value = Math.random() * 1.6 - 0.8; g.connect(p).connect(this.out); g.gain.value = 0;
    const base = 3000 + Math.random() * 1900, n = 2 + Math.floor(Math.random() * 6), o = c.createOscillator();
    o.connect(g); let t = t0 + 0.02;
    for (let i = 0; i < n; i++) {
      const d = 0.045 + Math.random() * 0.06;
      o.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.3), t); o.frequency.exponentialRampToValueAtTime(base * (0.85 + Math.random() * 0.6), t + d);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + d * 0.3); g.gain.linearRampToValueAtTime(0, t + d);
      t += d + 0.03 + Math.random() * 0.09;
    }
    o.start(t0); o.stop(t + 0.05);
  }

  level(k: number): void { this.out.gain.setTargetAtTime(k, this.c.currentTime, 0.2); }
  stop(): void { const t = this.c.currentTime; this.out.gain.setTargetAtTime(0, t, 0.05); for (const s of this.slots) s.o.stop(t + 0.4); this.nz.stop(t + 0.4); setTimeout(() => this.out.disconnect(), 600); }
}

// ---- sirens -----------------------------------------------------------------------------------------

export type SirenKind = 'police' | 'ambulance' | 'fire';

/** A loudspeaker on the roof: a sweeping tone, clipped and squeezed through a horn, with the street's echo. */
export class Siren {
  private o: OscillatorNode; private o2: OscillatorNode; private g: GainNode; private p: StereoPannerNode; private far: BiquadFilterNode; private c: AudioContext;
  private lfo: number; private next = 0; private dop = 1;
  constructor(a: { ctx: AudioContext; out: AudioNode }, private kind: SirenKind) {
    const c = (this.c = a.ctx);
    this.o = c.createOscillator(); this.o2 = c.createOscillator();
    this.o.type = 'sawtooth'; this.o2.type = 'square';
    const pre = c.createGain(), clip = c.createWaveShaper(), horn = c.createBiquadFilter(), hp = c.createBiquadFilter();
    pre.gain.value = 0.7; clip.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * 3.2));
    horn.type = 'bandpass'; horn.frequency.value = kind === 'fire' ? 820 : 1250; horn.Q.value = 0.75; hp.type = 'highpass'; hp.frequency.value = 330;
    this.far = c.createBiquadFilter(); this.far.type = 'lowpass'; this.far.frequency.value = 5000;
    this.g = c.createGain(); this.g.gain.value = 0; this.p = c.createStereoPanner();
    const side = c.createGain(); side.gain.value = 0.35;
    this.o.connect(pre); this.o2.connect(side).connect(pre);
    pre.connect(clip).connect(hp).connect(horn).connect(this.far).connect(this.g).connect(this.p).connect(a.out);
    const echo = c.createDelay(1), back = c.createGain(), wet = c.createGain(), dull = c.createBiquadFilter();
    echo.delayTime.value = 0.19; back.gain.value = 0.34; wet.gain.value = 0.3; dull.type = 'lowpass'; dull.frequency.value = 1500;
    this.g.connect(echo); echo.connect(dull).connect(back).connect(echo); dull.connect(wet).connect(a.out);
    this.lfo = c.currentTime; this.o.start(); this.o2.start(); this.next = c.currentTime;
    this.sweep();
  }

  /** Writes the next few seconds of the tune. Call often; it does nothing until needed. */
  sweep(): void {
    const T = this.c.currentTime, set = (f: number, at: number, glide = false) => { for (const o of [this.o, this.o2]) if (glide) o.frequency.exponentialRampToValueAtTime(f, at); else o.frequency.setValueAtTime(f, at); };
    while (this.next < T + 1.5) {
      const t = Math.max(this.next, T + 0.01), phase = Math.floor((t - this.lfo) / 6) % 2;
      if (this.kind === 'police') {
        if (phase === 0) { set(620, t); set(1480, t + 1.15, true); set(620, t + 2.4, true); this.next = t + 2.4; } // wail
        else { for (let i = 0; i < 6; i++) { set(720, t + i * 0.34); set(1560, t + i * 0.34 + 0.19, true); set(720, t + i * 0.34 + 0.335, true); } this.next = t + 2.04; } // yelp
      } else if (this.kind === 'ambulance') { set(610, t); set(610, t + 0.52); set(815, t + 0.53, true); set(815, t + 1.04); this.next = t + 1.06; } // hi-lo
      else { set(390, t); set(930, t + 2.1, true); set(930, t + 2.7); set(390, t + 4.4, true); this.next = t + 4.4; } // slow wail
    }
  }

  /** `vol` 0–1, `pan` −1 left … 1 right, `closing` m/s towards the listener, `d` metres away */
  place(vol: number, pan: number, closing: number, d: number): void {
    const T = this.c.currentTime;
    this.sweep();
    this.g.gain.setTargetAtTime(Math.max(0, Math.min(0.24, vol)), T, 0.08); this.p.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, pan)), T, 0.08);
    this.dop = 1200 * Math.log2(343 / (343 - Math.max(-50, Math.min(50, closing))));
    this.o.detune.setTargetAtTime(this.dop, T, 0.1); this.o2.detune.setTargetAtTime(this.dop + 6, T, 0.1);
    this.far.frequency.setTargetAtTime(900 + 6000 / (1 + d / 22), T, 0.1);
  }

  stop(): void { const t = this.c.currentTime; this.g.gain.cancelScheduledValues(t); this.g.gain.setTargetAtTime(0, t, 0.06); this.o.stop(t + 0.5); this.o2.stop(t + 0.5); setTimeout(() => this.p.disconnect(), 1800); }
}
