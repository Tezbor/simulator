// What one hears in the film: rain, a heart, a clock, the hum of a bad lamp, and at the end a dutar and a doira.
// Everything is made in the browser, like all other sounds here.
import { audioOut } from '../shared/audio';

type C = AudioContext;
interface Loop { g: GainNode; stop: (AudioScheduledSourceNode)[] }

/** A plucked silk string (Karplus and Strong). */
function pluck(c: C, hz: number, sec: number, bright: number): AudioBuffer {
  const R = c.sampleRate, n = Math.max(8, Math.round(R / hz)), len = Math.floor(R * sec), b = c.createBuffer(1, len, R), d = b.getChannelData(0), z = new Float32Array(n);
  let lp = 0, mean = 0;
  for (let i = 0; i < n; i++) { lp += (Math.random() * 2 - 1 - lp) * bright; z[i] = lp; mean += lp / n; }
  let top = 0.001;
  for (let i = 0; i < n; i++) { z[i] -= mean; top = Math.max(top, Math.abs(z[i])); }
  for (let i = 0; i < len; i++) { const p = i % n, v = z[p]; d[i] = (v / top) * Math.min(1, i / 40); z[p] = (v * 0.52 + z[(p + 1) % n] * 0.48) * 0.9965; }
  return b;
}

const HZ = (n: number): number => 440 * 2 ** ((n - 69) / 12);
/** The tune: eight bars of six quavers; a note and how long it lasts. D major with a flat seventh, as many a folk song has it. */
const TUNE: [number, number][][] = [
  [[69, 2], [71, 1], [69, 1], [67, 1], [66, 1]], [[67, 2], [69, 1], [66, 3]], [[64, 2], [66, 1], [67, 1], [66, 1], [64, 1]], [[62, 3], [57, 3]],
  [[69, 2], [71, 1], [72, 1], [71, 1], [69, 1]], [[71, 2], [69, 1], [67, 3]], [[66, 1], [67, 1], [69, 1], [67, 1], [66, 1], [64, 1]], [[62, 4], [62, 2]],
];
const CHORD: number[][] = [[50, 57, 62, 66], [50, 57, 62, 66], [48, 55, 60, 64], [50, 57, 62, 66], [50, 57, 62, 66], [55, 59, 62, 67], [57, 61, 64, 69], [50, 57, 62, 66]];
const QUAVER = 0.182;

export class Score {
  private a = audioOut();
  private out: GainNode | null = null;
  private loops = new Map<string, Loop>();
  private strings = new Map<number, AudioBuffer>();
  private beat = 0;
  private bpm = 0;
  private bar = -1;
  private nextBar = 0;
  private ending = false;

  constructor() {
    if (!this.a) return;
    this.out = this.a.ctx.createGain();
    this.out.connect(this.a.out);
  }

  // ---- things that go on ----

  private loop(key: string, make: (c: C, g: GainNode) => AudioScheduledSourceNode[]): Loop | null {
    if (!this.a || !this.out) return null;
    let l = this.loops.get(key);
    if (!l) { const g = this.a.ctx.createGain(); g.gain.value = 0; g.connect(this.out); l = { g, stop: make(this.a.ctx, g) }; for (const s of l.stop) s.start(); this.loops.set(key, l); }
    return l;
  }
  private set(key: string, k: number, t: number, make: (c: C, g: GainNode) => AudioScheduledSourceNode[]): void {
    if (k <= 0 && !this.loops.has(key)) return;
    this.loop(key, make)?.g.gain.setTargetAtTime(k, this.a!.ctx.currentTime, t);
  }
  private hiss(c: C, to: AudioNode, type: BiquadFilterType, f: number, q: number, vol: number, rate = 1): AudioBufferSourceNode {
    const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.a!.noise; s.loop = true; s.playbackRate.value = rate; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = vol;
    s.connect(b).connect(g).connect(to);
    return s;
  }
  private osc(c: C, to: AudioNode, type: OscillatorType, f: number, vol: number): OscillatorNode { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.value = vol; o.connect(g).connect(to); return o; }

  rain(k: number, t = 0.5): void { this.set('rain', k, t, (c, g) => [this.hiss(c, g, 'highpass', 2600, 0.4, 0.075), this.hiss(c, g, 'bandpass', 720, 0.5, 0.13, 0.8), this.hiss(c, g, 'lowpass', 240, 0.4, 0.2, 0.6)]); }
  /** low, dark, two tones that do not quite agree */
  drone(k: number, t = 1.2): void {
    this.set('drone', k, t, (c, g) => {
      const f = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
      f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 2; f.connect(g); lfo.frequency.value = 0.13; lg.gain.value = 110; lfo.connect(lg).connect(f.frequency);
      return [this.osc(c, f, 'sawtooth', 55, 0.16), this.osc(c, f, 'sawtooth', 55.5, 0.16), this.osc(c, f, 'sawtooth', 82.6, 0.07), this.osc(c, f, 'triangle', 58.3, 0.12), lfo];
    });
  }
  /** strings that hold their breath */
  tense(k: number, t = 0.8): void {
    this.set('tense', k, t, (c, g) => {
      const f = c.createBiquadFilter(), trem = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
      f.type = 'lowpass'; f.frequency.value = 1500; trem.gain.value = 0.7; lfo.frequency.value = 7.5; lg.gain.value = 0.3; lfo.connect(lg).connect(trem.gain); f.connect(trem).connect(g);
      return [...[440, 441.5, 466, 659, 662].map((q) => this.osc(c, f, 'sawtooth', q, 0.018)), lfo];
    });
  }
  /** a tube of light that should have been changed long ago */
  hum(k: number, t = 0.2): void { this.set('hum', k, t, (c, g) => { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6; f.connect(g); return [this.osc(c, f, 'sawtooth', 100, 0.09), this.osc(c, f, 'square', 200.5, 0.025)]; }); }

  /** beats a minute, 0 stops it */
  heart(bpm: number): void { if (!this.bpm && bpm) this.beat = 0; this.bpm = bpm; }

  /** Seconds as the picture runs: a heart slows down with it. */
  tick(dt: number): void {
    const c = this.a?.ctx;
    if (!c) return;
    if (this.bpm) { this.beat -= dt; if (this.beat <= 0) { this.beat += 60 / this.bpm; if (this.beat < 0) this.beat = 60 / this.bpm; this.thud(62, 38, 0.62, 0.16); this.thud(54, 34, 0.42, 0.2, 0.19); } }
    if (this.bar >= 0) while (c.currentTime > this.nextBar - 0.25) this.play();
  }

  // ---- things that happen once ----

  private thud(f0: number, f1: number, vol: number, dur: number, at = 0, type: OscillatorType = 'sine'): void {
    if (!this.a || !this.out) return;
    const c = this.a.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.6);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur * 1.6 + 0.05);
  }
  private burst(type: BiquadFilterType, f0: number, f1: number, q: number, vol: number, dur: number, at = 0, attack = 0.004): void {
    if (!this.a || !this.out) return;
    const c = this.a.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.a.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
  }

  /** a word on a black screen */
  boom(k = 1): void { this.thud(92, 30, 0.85 * k, 1.3); this.burst('lowpass', 420, 60, 0.6, 0.5 * k, 1.4); this.burst('bandpass', 2600, 900, 0.7, 0.05 * k, 0.9); }
  /** time stops */
  hit(): void { this.thud(150, 26, 1, 2.2); this.burst('lowpass', 900, 50, 0.7, 0.8, 1.8); this.burst('highpass', 3000, 7000, 0.7, 0.1, 2.4); for (const [f, a] of [[1396, 0], [2093, 0.05], [2637, 0.11]]) this.thud(f, f * 0.998, 0.022, 1.7, a); }
  riser(sec: number): void { this.burst('bandpass', 260, 5200, 1.4, 0.24, sec, 0, sec * 0.94); this.thud(98, 392, 0.12, sec * 0.62, 0, 'sawtooth'); }
  thunder(far = 0.5): void { if (far < 0.4) this.burst('highpass', 1200, 500, 0.5, 0.3, 0.25); for (let i = 0; i < 7; i++) this.burst('lowpass', 210 - far * 90, 48, 0.8, (0.7 - i * 0.07) * (1.1 - far * 0.6), 0.9 + Math.random() * 1.1, i * 0.24 + Math.random() * 0.2, 0.05); }
  /** the tape runs back */
  rewind(sec: number): void {
    for (let i = 0; i < sec / 0.07; i++) { const f = 500 + Math.random() * 1900; this.thud(f, f * (1.4 + Math.random()), 0.05, 0.045, i * 0.07, 'sawtooth'); }
    this.burst('bandpass', 700, 3800, 1.2, 0.2, sec, 0, 0.05); this.thud(70, 210, 0.2, sec * 0.6, 0, 'square');
  }
  clock(n: number): void { this.burst('bandpass', n % 2 ? 2100 : 2700, 1800, 5, 0.3, 0.04); }
  /** a telephone on a table */
  buzz(): void { for (const at of [0, 0.26]) { this.thud(148, 146, 0.12, 0.14, at, 'square'); this.burst('bandpass', 420, 400, 2, 0.14, 0.19, at); } }
  splash(): void { this.burst('bandpass', 900, 2600, 0.8, 0.34, 0.24); this.burst('lowpass', 600, 180, 0.8, 0.3, 0.16); }
  /** tyres on a wet road */
  screech(sec: number): void { this.burst('bandpass', 1150, 780, 9, 0.75, sec, 0, 0.05); this.burst('bandpass', 1700, 1180, 12, 0.4, sec * 0.9, 0.04, 0.05); this.burst('highpass', 2400, 1500, 0.6, 0.16, sec, 0, 0.05); }

  // ---- the tune ----

  hope(): void { const c = this.a?.ctx; if (!c || this.bar >= 0) return; this.bar = 0; this.ending = false; this.nextBar = c.currentTime + 0.12; }
  /** Seconds until a bar begins, not less than `least`: a cut on the beat. */
  toBar(least = 0): number {
    const c = this.a?.ctx, q = QUAVER * 6;
    if (!c || this.bar < 0) return least;
    let d = this.nextBar - c.currentTime;
    while (d - q >= least) d -= q;
    while (d < least) d += q;
    return d;
  }
  /** The last chord, on the next bar. */
  finale(): void { this.ending = true; }

  private string(note: number, at: number, vol: number, bright = 0.42): void {
    const c = this.a!.ctx, key = note + (bright > 0.5 ? 200 : 0);
    let b = this.strings.get(key);
    if (!b) this.strings.set(key, (b = pluck(c, HZ(note), note < 58 ? 2.4 : 1.7, bright)));
    const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), l = c.createBiquadFilter();
    s.buffer = b; s.playbackRate.value = 1 + (Math.random() - 0.5) * 0.003; g.gain.value = vol; f.type = 'peaking'; f.frequency.value = 310; f.gain.value = 6; l.type = 'lowpass'; l.frequency.value = 4200;
    s.connect(f).connect(l).connect(g).connect(this.out!); s.start(at);
  }
  private drum(low: boolean, at: number, vol: number): void {
    const d = at - this.a!.ctx.currentTime;
    if (low) { this.thud(128, 74, 0.55 * vol, 0.2, d); this.burst('lowpass', 480, 110, 0.7, 0.2 * vol, 0.12, d); } else { this.burst('bandpass', 1500, 900, 1.1, 0.34 * vol, 0.07, d); this.thud(310, 190, 0.13 * vol, 0.05, d); }
    // the small rings inside the frame
    this.burst('highpass', 6500, 7800, 0.8, 0.035 * vol, 0.12, d + 0.01);
  }
  private chord(notes: number[], at: number, dur: number, vol: number): void {
    const c = this.a!.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(500, at); f.frequency.linearRampToValueAtTime(1300, at + dur * 0.6);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, at + dur * 1.25);
    f.connect(g).connect(this.out!);
    for (const n of notes) for (const d of [-0.05, 0.05]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = HZ(n + d); o.connect(f); o.start(at); o.stop(at + dur * 1.3); }
  }
  private play(): void {
    const n = this.bar++, at = this.nextBar, q = QUAVER, turn = Math.floor(n / 8), b = n % 8;
    this.nextBar += q * 6;
    if (this.ending) {
      this.bar = -1;
      [38, 50, 57, 62, 66, 69, 74].forEach((k, i) => this.string(k, at + i * 0.045, 0.34));
      this.chord([50, 57, 62, 66, 69], at, 3.4, 0.06);
      this.drum(true, at, 1.2); for (let i = 0; i < 14; i++) this.drum(false, at + 0.4 + i * 0.075, 0.12 + 0.03 * i);
      this.drum(true, at + 1.52, 1.3); this.string(50, at + 1.52, 0.4); this.string(62, at + 1.53, 0.4); this.string(74, at + 1.55, 0.34);
      return;
    }
    let t = at;
    for (const [note, l] of TUNE[b]) {
      // long notes are kept alive by strumming; the second string hums along
      for (let i = 0; i < l; i++) { const v = i ? 0.17 : 0.33; this.string(note, t + i * q, v); if (turn) this.string(note + 12, t + i * q + 0.012, v * 0.5, 0.6); this.string(CHORD[b][1], t + i * q + 0.016, v * 0.42); if (l > 1 && turn) this.string(note, t + (i + 0.5) * q, 0.12); }
      t += l * q;
    }
    this.string(CHORD[b][0] - 12, at, 0.3); this.string(CHORD[b][0], at + 3 * q, 0.18);
    this.chord(CHORD[b], at, q * 6, turn ? 0.034 : 0.02);
    if (n >= 1) for (const [p, low, v] of [[0, true, 0.9], [2, false, 0.6], [3, true, 0.6], [4, false, 0.35], [5, false, 0.75]] as [number, boolean, number][]) this.drum(low, at + p * q, v * (turn ? 1 : 0.75));
  }

  /** Quieter under a voice. */
  duck(k: number, t = 0.25): void { if (this.a && this.out) this.out.gain.setTargetAtTime(k, this.a.ctx.currentTime, t); }

  stop(fade = 0.35): void {
    if (!this.a || !this.out) return;
    const t = this.a.ctx.currentTime, out = this.out;
    this.bpm = 0; this.bar = -1; this.out = null;
    out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, fade / 3);
    for (const l of this.loops.values()) for (const s of l.stop) s.stop(t + fade + 0.2);
    this.loops.clear();
    window.setTimeout(() => out.disconnect(), fade * 1000 + 700);
  }
}
