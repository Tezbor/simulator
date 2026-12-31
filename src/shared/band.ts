// The music of a wedding morning: a real recording if there is one (recorded.ts), else a karnay, a surnay and a doira of our own. It is worked out once into a loop
// of a quarter of a minute, so that playing it costs next to nothing; loudness and dullness follow the distance.
import { audioOut } from './audio';
import { LEVEL, has, recorded } from './recorded';

/** seconds of a quaver, six of them to the bar */
const Q = 0.155;
const D5 = 587.33;
/** steps of the scale above D, in semitones (the seventh is low, as in the songs of the valley) */
const STEP = [0, 2, 4, 5, 7, 9, 10, 12, 14, 16];
/** what the surnay plays: step of the scale (−1 below the first) and length in quavers */
const A: [number, number][] = [[4, 3], [4, 1], [5, 1], [6, 1], [7, 3], [6, 1], [5, 1], [4, 1], [5, 2], [3, 1], [4, 2], [2, 1], [3, 3], [1, 3]];
const A2: [number, number][] = [[4, 3], [4, 1], [5, 1], [6, 1], [7, 3], [8, 1], [7, 1], [6, 1], [5, 1], [6, 1], [5, 1], [4, 1], [3, 1], [2, 1], [1, 3], [0, 3]];
const B: [number, number][] = [[7, 2], [7, 1], [8, 2], [7, 1], [6, 2], [5, 1], [6, 3], [5, 2], [5, 1], [6, 2], [5, 1], [4, 2], [3, 1], [4, 3]];
const B2: [number, number][] = [[3, 1], [4, 1], [5, 1], [6, 2], [5, 1], [4, 1], [5, 1], [4, 1], [3, 2], [2, 1], [1, 2], [2, 1], [3, 2], [1, 1], [0, 6]];
/** the drum: D the middle of the skin, k its edge, one bar each */
const BEAT = ['D.kDk.', 'DkkDk.'];
/** the long horns: quaver from the start of four bars, length, and pitch above low D */
const HORN: [number, number, number][] = [[0, 5, 0], [6, 1.6, 7], [8, 1, 7], [9, 2.8, 7], [12, 4.6, 0]];

let loop: Promise<AudioBuffer> | null = null;

function compose(rate: number): Promise<AudioBuffer> {
  const bars = 16, len = bars * 6 * Q, tail = 0.5, c = new OfflineAudioContext(1, Math.ceil((len + tail) * rate), rate);
  const out = c.createGain();
  out.gain.value = 0.8;
  out.connect(c.destination);
  const noise = c.createBuffer(1, rate, rate), nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const bell = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * 3));

  // surnay: a reed with a sharp voice, sliding into its notes, trembling on the long ones
  const reed = c.createGain(), f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(), hp = c.createBiquadFilter();
  f1.type = 'peaking'; f1.frequency.value = 1150; f1.Q.value = 1.6; f1.gain.value = 9;
  f2.type = 'peaking'; f2.frequency.value = 2900; f2.Q.value = 2.2; f2.gain.value = 8;
  hp.type = 'highpass'; hp.frequency.value = 480;
  reed.gain.value = 0.075;
  reed.connect(f1).connect(f2).connect(hp).connect(out);
  let at = 0, last = 0;
  for (const part of [A, A2, B, B2]) for (const [step, n] of part) {
    const f = D5 * 2 ** (STEP[step] / 12), t = at * Q, d = n * Q, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; o2.detune.value = 7;
    for (const q of [o, o2]) { q.frequency.setValueAtTime(last ? last + (f - last) * 0.6 : f * 0.94, t); q.frequency.exponentialRampToValueAtTime(f, t + 0.035); }
    v.frequency.value = 6.3; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(n > 1 ? f * 0.012 : 0, t + Math.min(0.2, d)); v.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.018); g.gain.setValueAtTime(0.85, t + d * 0.8); g.gain.exponentialRampToValueAtTime(0.02, t + d);
    o.connect(g); o2.connect(g); g.connect(reed);
    for (const q of [o, o2, v]) { q.start(t); q.stop(t + d + 0.02); }
    last = f; at += n;
  }

  // karnay: two men, two metres of brass each
  const brass = c.createGain(), body = c.createBiquadFilter(), clip = c.createWaveShaper();
  clip.curve = bell; body.type = 'lowpass'; body.frequency.value = 1500; body.Q.value = 0.8; brass.gain.value = 0.2;
  clip.connect(body).connect(brass).connect(out);
  for (let block = 0; block < bars / 4; block++) for (const [q0, n, up] of HORN) for (const [k, late] of [[1, 0], [1.006, 0.03]]) {
    const f = 73.42 * 2 ** (up / 12) * k, t = (block * 24 + q0) * Q + late, d = n * Q, o = c.createOscillator(), g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 0.86, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09); o.frequency.setValueAtTime(f, t + d * 0.85); o.frequency.exponentialRampToValueAtTime(f * 0.93, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55, t + 0.05); g.gain.setValueAtTime(0.5, t + d * 0.8); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(clip); o.start(t); o.stop(t + d + 0.02);
  }

  // doira
  const hit = (t: number, low: boolean, k: number): void => {
    const o = c.createOscillator(), g = c.createGain(), s = c.createBufferSource(), f = c.createBiquadFilter(), ng = c.createGain();
    o.frequency.setValueAtTime(low ? 132 : 330, t); o.frequency.exponentialRampToValueAtTime(low ? 78 : 250, t + 0.12);
    g.gain.setValueAtTime(k * (low ? 0.9 : 0.3), t); g.gain.exponentialRampToValueAtTime(0.001, t + (low ? 0.24 : 0.08));
    s.buffer = noise; f.type = 'bandpass'; f.frequency.value = low ? 420 : 3300; f.Q.value = low ? 0.7 : 1.1;
    ng.gain.setValueAtTime(k * (low ? 0.24 : 0.34), t); ng.gain.exponentialRampToValueAtTime(0.001, t + (low ? 0.05 : 0.07));
    o.connect(g).connect(out); s.connect(f).connect(ng).connect(out);
    o.start(t); o.stop(t + 0.3); s.start(t, Math.random() * 0.7, 0.2);
  };
  for (let b = 0; b < bars; b++) {
    const p = BEAT[b % 4 === 3 ? 1 : 0];
    for (let i = 0; i < 6; i++) if (p[i] !== '.') hit((b * 6 + i) * Q, p[i] === 'D', 0.8 + Math.random() * 0.25);
  }
  return c.startRendering().then((buf) => {
    // what still rings at the end belongs to the beginning of the next round
    const n = Math.round(len * rate), all = buf.getChannelData(0), r = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: rate }), d = r.getChannelData(0);
    d.set(all.subarray(0, n));
    for (let i = n; i < all.length; i++) d[i - n] += all[i];
    return r;
  });
}

/** The loop itself: 32 beats of three quavers. */
export const tune = (rate: number): Promise<AudioBuffer> => { const p = (loop ??= compose(rate)); p.catch(() => { loop = null; }); return p; };

export class Band {
  private s: AudioBufferSourceNode | null = null;
  private g: GainNode | null = null;
  private f: BiquadFilterNode | null = null;
  private p: StereoPannerNode | null = null;
  private dead = false;
  private asked = false;

  /** `loud` 0–1, `pan` −1 left to 1 right, `dull` 0 in the open to 1 behind a wall. Starts by itself when there is something to hear. */
  set(loud: number, pan = 0, dull = 0): void {
    if (this.dead) return;
    const a = audioOut();
    if (!a) return;
    if (!this.s) {
      if (loud > 0 && !this.asked) { 
        this.asked = true;
        const own = (): void => void (loop ??= compose(a.ctx.sampleRate)).then((b) => this.start(a.ctx, a.out, b), () => { loop = null; });
        if (has('shodiyon')) void recorded('shodiyon', a.ctx).then((r) => this.start(a.ctx, a.out, r.buf, LEVEL, r.from, r.to), own); else own();
      }
      return;
    }
    const t = a.ctx.currentTime;
    this.g!.gain.setTargetAtTime(loud, t, 0.12); this.p!.pan.setTargetAtTime(pan, t, 0.15);
    this.f!.frequency.setTargetAtTime(9000 * 0.06 ** dull, t, 0.2);
  }
  private start(c: AudioContext, out: AudioNode, b: AudioBuffer, gain = 1, from = 0, to = b.duration): void {
    if (this.dead) return;
    this.s = c.createBufferSource(); this.g = c.createGain(); this.f = c.createBiquadFilter(); this.p = c.createStereoPanner();
    this.s.buffer = b; this.s.loop = true; this.s.loopStart = from; this.s.loopEnd = to; this.g.gain.value = 0; this.f.type = 'lowpass'; this.f.frequency.value = 9000;
    const k = c.createGain(); k.gain.value = gain;
    this.s.connect(this.f).connect(k).connect(this.g).connect(this.p).connect(out);
    this.s.start(0, from);
  }
  stop(): void {
    this.dead = true;
    if (!this.s || !this.g) return;
    const c = this.s.context;
    this.g.gain.setTargetAtTime(0, c.currentTime, 0.25);
    this.s.stop(c.currentTime + 1.5);
    this.s = null;
  }
}
