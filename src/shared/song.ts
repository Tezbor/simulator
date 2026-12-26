// The music of the emote wheel and of the wedding hall: a loop for every dance, and two songs of our own. Tunes and words
// were written for this game. A piece is worked out once, when it is first asked for, and then only played; the singing
// itself is a recording that was fitted to these very notes (tools/voice/sing.py), and without it the reed plays the tune.
import { audioOut } from './audio';
import { tune as wedding } from './band';
import { LEVEL, beatAt, has, recorded, spbOf, type Tape } from './recorded';
import SONGS from './songs.json';

/** a step of the scale above the root, or a rest, and its length in units */
type Note = readonly [number | null, number];
type Voice = 'reed' | 'pluck' | 'synth' | 'box' | 'blip';
interface Score {
  /** seconds of a unit, units to a beat */
  unit: number; per: number;
  root: number; scale: readonly number[];
  lead: Voice; tune: Note[];
  /** chords as steps, for so many units */
  chords: (readonly [readonly number[], number])[];
  /** one bar: D and k on the doira, B a kick, S a clap, h a hat */
  drum: string[];
  /** oom-pah, a walking bass, or long notes */
  bass?: 'pah' | 'walk';
  /** where the singing starts, in units */
  sung?: number;
  loud?: number;
}

const MINOR = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17], MAJOR = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17];
const tr3 = (a: number): number[] => [a, a + 2, a + 4];

interface Line { s: string; n: number[]; ru: string; en: string }
interface Song { unit: number; per: number; root: number; /** a higher key, for a woman's voice */ high?: number; scale: number[]; rhythm: number[]; verse: Line[]; chorus: Line[]; second?: Line[] }
export type SongId = keyof typeof SONGS;
const song = (id: SongId): Song => SONGS[id] as Song;
const sing = (s: Song, l: Line[]): Note[] => l.flatMap((q) => q.n.map((n, i) => [n, s.rhythm[i]] as const));

/** The two songs: a few bars before, a verse, the refrain, a bar or two to end. */
function songScore(id: SongId, second = false): Score {
  const o = song(id), s = second && o.high ? { ...o, root: o.high } : o, v = second && s.second ? s.second : s.verse;
  if (id === 'eshik') {
    const intro: Note[] = [[7, 3], [6, 1], [5, 1], [4, 1], [5, 2], [4, 1], [3, 3]], end: Note[] = [[4, 2], [2, 1], [1, 3], [0, 6]];
    return { ...s, lead: 'reed', tune: [...intro, ...sing(s, v), ...sing(s, s.chorus), ...end], sung: 12, drum: ['D.kDk.', 'DkkDk.'], loud: 0.9,
      chords: [[tr3(0), 6], [tr3(3), 6], [tr3(0), 12], [tr3(3), 6], [tr3(2), 6], [tr3(5), 6], [tr3(6), 6], [tr3(4), 6], [tr3(0), 6], [tr3(0), 6], [tr3(2), 6], [tr3(5), 6], [tr3(2), 6], [tr3(3), 6], [tr3(6), 6], [tr3(0), 6], [tr3(4), 3], [tr3(0), 3], [tr3(4), 6], [tr3(0), 6]] };
  }
  const intro: Note[] = [[4, 1], [4, 1], [5, 1], [4, 1], [2, 2], [4, 2], [7, 1], [6, 1], [5, 1], [4, 1], [3, 1], [1, 1], [0, 2]], end: Note[] = [[2, 1], [4, 1], [7, 2], [null, 4]];
  return { ...s, lead: 'box', tune: [...intro, ...sing(s, v), ...sing(s, s.chorus), ...end], sung: 16, drum: ['B.SkBBSk', 'B.SkBkSS'], bass: 'walk', loud: 0.9,
    chords: [[tr3(0), 8], [tr3(3), 4], [tr3(4), 2], [tr3(0), 2], [tr3(0), 8], [tr3(3), 4], [tr3(4), 4], [tr3(1), 4], [tr3(3), 4], [tr3(0), 4], [tr3(4), 4], [tr3(0), 8], [tr3(0), 4], [tr3(4), 2], [tr3(0), 2], [tr3(0), 4], [tr3(4), 2], [tr3(0), 2], [tr3(3), 4], [tr3(4), 2], [tr3(0), 2], [tr3(0), 8]] };
}
const twice = (a: Note[], b: Note[] = a): Note[] => [...a, ...b];

const LOOPS: Record<string, () => Score> = {
  // Khorezm: six quick ones to the bar, the tune runs down like sparks
  lazgi: () => ({ unit: 0.142, per: 3, root: 293.66, scale: MINOR, lead: 'reed', drum: ['D.kDkk', 'DkkD.k'], loud: 1,
    tune: twice([[4, 1], [4, 1], [4, 1], [5, 1], [4, 1], [3, 1], [4, 2], [2, 1], [3, 3], [3, 1], [3, 1], [3, 1], [4, 1], [3, 1], [2, 1], [3, 2], [1, 1], [2, 3], [2, 1], [2, 1], [2, 1], [3, 1], [2, 1], [1, 1], [2, 2], [0, 1], [1, 3], [4, 1], [3, 1], [2, 1], [1, 1], [2, 1], [1, 1], [0, 6]],
      [[7, 2], [7, 1], [8, 1], [7, 1], [6, 1], [7, 2], [5, 1], [6, 3], [6, 2], [6, 1], [7, 1], [6, 1], [5, 1], [6, 2], [4, 1], [5, 3], [5, 1], [5, 1], [5, 1], [6, 1], [5, 1], [4, 1], [5, 2], [3, 1], [4, 3], [4, 1], [3, 1], [2, 1], [1, 1], [2, 1], [1, 1], [0, 6]]),
    chords: twiceC([[tr3(0), 12], [tr3(3), 6], [tr3(2), 6], [tr3(5), 6], [tr3(6), 6], [tr3(4), 6], [tr3(0), 6]]) }),
  // the driver: four on the floor and a line that goes round corners
  shopir: () => ({ unit: 0.25, per: 2, root: 220, scale: MINOR, lead: 'synth', drum: ['BhShBhSh', 'BhShBBSh'], bass: 'walk', loud: 0.85,
    tune: twice([[0, 1], [0, 1], [4, 1], [0, 1], [3, 1], [2, 1], [1, 2], [0, 1], [0, 1], [4, 1], [0, 1], [5, 1], [4, 1], [3, 2], [5, 1], [5, 1], [4, 1], [3, 1], [4, 1], [3, 1], [2, 2], [1, 1], [2, 1], [3, 1], [1, 1], [4, 2], [null, 2]],
      [[7, 1], [7, 1], [6, 1], [7, 1], [5, 1], [4, 1], [5, 2], [4, 1], [4, 1], [3, 1], [4, 1], [2, 1], [1, 1], [2, 2], [5, 1], [4, 1], [3, 1], [4, 1], [3, 1], [2, 1], [1, 2], [2, 1], [1, 1], [0, 1], [1, 1], [0, 2], [null, 2]]),
    chords: twiceC([[tr3(0), 8], [tr3(0), 8], [tr3(5), 8], [tr3(4), 8]]) }),
  // dough from hand to hand: a dutar and a doira
  somsa: () => ({ unit: 0.262, per: 2, root: 196, scale: MAJOR, lead: 'pluck', drum: ['D.kk', 'Dkk.'], bass: 'pah', loud: 1.1,
    tune: twice([[0, 1], [2, 1], [4, 1], [2, 1], [5, 1], [4, 1], [2, 2], [4, 1], [5, 1], [7, 1], [5, 1], [4, 1], [2, 1], [1, 2], [0, 1], [2, 1], [4, 1], [2, 1], [5, 1], [7, 1], [5, 2], [4, 1], [2, 1], [1, 1], [2, 1], [0, 4]],
      [[7, 1], [7, 1], [8, 1], [7, 1], [5, 1], [7, 1], [5, 2], [4, 1], [4, 1], [5, 1], [4, 1], [2, 1], [4, 1], [2, 2], [1, 1], [2, 1], [4, 1], [5, 1], [7, 1], [5, 1], [4, 2], [4, 1], [2, 1], [1, 1], [2, 1], [0, 4]]),
    chords: twiceC([[tr3(0), 8], [tr3(3), 4], [tr3(4), 4], [tr3(0), 4], [tr3(3), 4], [tr3(4), 4], [tr3(0), 4]]) }),
  // the valley's own polka: an accordion and quick heels
  polka: () => ({ unit: 0.236, per: 2, root: 261.63, scale: MAJOR, lead: 'box', drum: ['BhSh'], bass: 'pah', loud: 0.85,
    tune: twice([[4, 1], [4, 1], [5, 1], [4, 1], [2, 1], [4, 1], [2, 2], [3, 1], [3, 1], [4, 1], [3, 1], [1, 1], [3, 1], [1, 2], [2, 1], [3, 1], [4, 1], [5, 1], [7, 1], [5, 1], [4, 2], [3, 1], [2, 1], [1, 1], [3, 1], [0, 4]],
      [[7, 1], [6, 1], [7, 1], [8, 1], [7, 1], [5, 1], [4, 2], [5, 1], [4, 1], [5, 1], [6, 1], [5, 1], [3, 1], [2, 2], [4, 1], [2, 1], [4, 1], [5, 1], [7, 1], [5, 1], [4, 2], [3, 1], [2, 1], [1, 1], [3, 1], [0, 4]]),
    chords: twiceC([[tr3(0), 8], [tr3(4), 8], [tr3(0), 8], [tr3(4), 4], [tr3(0), 4]]) }),
  // slow and low, so that every shoulder has time for its turn
  yelka: () => ({ unit: 0.3, per: 2, root: 196, scale: MINOR, lead: 'pluck', drum: ['D.SkDkS.', 'DkSkD.SS'], bass: 'walk', loud: 1.1,
    tune: twice([[0, 1], [null, 1], [0, 1], [2, 1], [3, 1], [2, 1], [0, 2], [0, 1], [null, 1], [0, 1], [2, 1], [4, 1], [3, 1], [2, 2], [5, 1], [null, 1], [5, 1], [4, 1], [3, 1], [4, 1], [2, 2], [3, 1], [2, 1], [1, 1], [2, 1], [0, 4]]),
    chords: twiceC([[tr3(0), 16], [tr3(5), 8], [tr3(4), 4], [tr3(0), 4]]) }),
  robot: () => ({ unit: 0.273, per: 2, root: 220, scale: MINOR, lead: 'blip', drum: ['BhShBhSh'], bass: 'walk', loud: 0.8,
    tune: twice([[0, 1], [7, 1], [0, 1], [7, 1], [4, 1], [null, 1], [3, 1], [null, 1], [0, 1], [7, 1], [0, 1], [7, 1], [5, 1], [null, 1], [4, 1], [null, 1], [2, 1], [7, 1], [2, 1], [7, 1], [4, 1], [null, 1], [2, 1], [null, 1], [1, 1], [3, 1], [1, 1], [3, 1], [4, 2], [null, 2]]),
    chords: twiceC([[tr3(0), 16], [tr3(5), 8], [tr3(4), 8]]) }),
};
function twiceC(a: Score['chords']): Score['chords'] { return [...a, ...a]; }
/** Which loop goes with which move. */
/** what is danced to a real recording, if it is there */
const TAPE: Record<string, Tape> = { lazgi: 'lazgi', davra: 'shodiyon', tanovar: 'tanovar' };
const OF: Record<string, string> = { lazgi: 'lazgi', shopir: 'shopir', somsa: 'somsa', polka: 'polka', yelka: 'yelka', robot: 'robot' };

function render(s: Score, rate: number, sung: boolean): Promise<AudioBuffer> {
  const units = s.tune.reduce((n, q) => n + q[1], 0), len = units * s.unit, tail = 0.5, c = new OfflineAudioContext(1, Math.ceil((len + tail) * rate), rate);
  const out = c.createGain(); out.gain.value = s.loud ?? 1; out.connect(c.destination);
  const noise = c.createBuffer(1, rate, rate), nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const hz = (step: number, oct = 0): number => s.root * 2 ** (s.scale[((step % 7) + 7) % 7] / 12 + Math.floor(step / 7) + oct);
  const osc = (type: OscillatorType, f: number, t: number, d: number, to: AudioNode, detune = 0): OscillatorNode => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(to); o.start(t); o.stop(t + d); return o; };
  const env = (t: number, a: number, peak: number, d: number, end: number, to: AudioNode): GainNode => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, d * 0.72)); g.gain.exponentialRampToValueAtTime(end, t + d); g.connect(to); return g; };
  // the tune: behind a singer it only hums along
  const lead = c.createGain(), tone = c.createBiquadFilter();
  tone.type = 'lowpass'; tone.frequency.value = s.lead === 'reed' ? 4200 : s.lead === 'box' ? 2600 : 3600; tone.connect(lead); lead.connect(out);
  let at = 0;
  for (const [n, u] of s.tune) {
    const t = at * s.unit, d = u * s.unit, low = sung && s.sung !== undefined && at >= s.sung && t < len - 1.9;
    at += u;
    if (n === null) continue;
    const f = hz(n, s.sung !== undefined ? 1 : 0), k = low ? 0.3 : 1;
    if (s.lead === 'pluck') { const g = c.createGain(); g.gain.setValueAtTime(0.34 * k, t); g.gain.exponentialRampToValueAtTime(0.001, t + Math.max(0.35, d * 1.4)); g.connect(tone); osc('sawtooth', f, t, d * 1.5 + 0.1, g); osc('triangle', f * 2, t, d * 1.5 + 0.1, g, 4); } else if (s.lead === 'reed') {
      const g = env(t, 0.02, 0.13 * k, d, 0.012 * k, tone), o = osc('sawtooth', f, t, d, g), v = c.createOscillator(), vg = c.createGain();
      osc('square', f, t, d, g, 8); v.frequency.value = 5.8; vg.gain.value = u > 1 ? f * 0.01 : 0; v.connect(vg).connect(o.frequency); v.start(t); v.stop(t + d);
    } else if (s.lead === 'box') { const g = env(t, 0.03, 0.1 * k, d * 0.95, 0.02 * k, tone); osc('sawtooth', f, t, d, g, -9); osc('sawtooth', f, t, d, g, 9); osc('square', f / 2, t, d, g); } else { const g = env(t, 0.008, (s.lead === 'blip' ? 0.12 : 0.15) * k, d * (s.lead === 'blip' ? 0.45 : 0.85), 0.01, tone); osc('square', f, t, d, g); if (s.lead === 'synth') osc('sawtooth', f, t, d, g, 11); }
  }
  // chords and bass
  const pad = c.createBiquadFilter(); pad.type = 'lowpass'; pad.frequency.value = 1300; pad.connect(out);
  at = 0;
  for (const [ch, u] of s.chords) {
    const t = at * s.unit, d = u * s.unit;
    at += u;
    // the fifth of a minor key wants its leading note
    const f = ch.map((n) => hz(n) * (s.scale === MINOR || s.scale[2] === 3 ? (((ch[0] % 7) + 7) % 7 === 4 && ((n % 7) + 7) % 7 === 6 ? 2 ** (1 / 12) : 1) : 1)), down = s.root > 190 ? 0.5 : 1;
    if (s.bass !== 'pah') { const g = env(t, 0.06, 0.05, d, 0.02, pad); for (const q of f) { osc('sawtooth', q * down * 2, t, d, g, -5); osc('triangle', q * down * 2, t, d, g, 6); } }
    const root = f[0] * down * 0.5, step = s.per;
    for (let i = 0; i < u; i++) {
      const q = t + i * s.unit;
      if (s.bass === 'pah') { const g = c.createGain(); g.gain.setValueAtTime(i % 2 ? 0.09 : 0.3, q); g.gain.exponentialRampToValueAtTime(0.001, q + s.unit * 0.95); g.connect(pad); if (i % 2) for (const x of f) osc('sawtooth', x, q, s.unit, g); else osc('triangle', i % 4 ? f[2] * down * 0.5 : root, q, s.unit, g); } else if (s.bass === 'walk' || i % step === 0) { const g = c.createGain(), long = s.bass === 'walk' ? s.unit : s.unit * step; g.gain.setValueAtTime(0.34, q); g.gain.exponentialRampToValueAtTime(0.001, q + long * 0.92); g.connect(out); osc('triangle', s.bass === 'walk' && i % 4 === 3 ? f[2] * down * 0.5 : root, q, long, g); }
    }
  }
  // drums
  const hit = (t: number, k: string): void => {
    const v = 0.85 + Math.random() * 0.2;
    if (k === 'D' || k === 'k' || k === 'B') {
      const lo = k !== 'k', o = c.createOscillator(), g = c.createGain(), f0 = k === 'B' ? 150 : lo ? 132 : 330, f1 = k === 'B' ? 46 : lo ? 78 : 250;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 0.11);
      g.gain.setValueAtTime(v * (lo ? 0.75 : 0.24), t); g.gain.exponentialRampToValueAtTime(0.001, t + (lo ? 0.24 : 0.08)); o.connect(g).connect(out); o.start(t); o.stop(t + 0.28);
    }
    if (k === 'B') return;
    const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), [hz0, q, vol, d] = ({ D: [420, 0.7, 0.2, 0.05], k: [3300, 1.1, 0.3, 0.07], S: [1700, 0.8, 0.42, 0.13], h: [8200, 1.2, 0.11, 0.045] } as Record<string, number[]>)[k];
    n.buffer = noise; f.type = 'bandpass'; f.frequency.value = hz0; f.Q.value = q; g.gain.setValueAtTime(v * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); n.connect(f).connect(g).connect(out); n.start(t, Math.random() * 0.7, 0.25);
  };
  const bar = s.drum[0].length;
  for (let i = 0; i < units; i++) { const n = Math.floor(i / bar), p = s.drum[n % 4 === 3 ? s.drum.length - 1 : 0][i % bar]; if (p !== '.') hit(i * s.unit, p); }
  return c.startRendering().then((buf) => {
    if (s.sung !== undefined) return even(buf);
    // what still rings at the end belongs to the beginning of the next round
    const n = Math.round(len * rate), all = buf.getChannelData(0), r = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: rate }), d = r.getChannelData(0);
    d.set(all.subarray(0, n));
    for (let i = n; i < all.length; i++) d[i - n] += all[i];
    return even(r);
  });
}
/** All pieces are equally loud. */
function even(b: AudioBuffer): AudioBuffer {
  const d = b.getChannelData(0);
  let sum = 0, top = 0;
  for (let i = 0; i < d.length; i++) { sum += d[i] * d[i]; top = Math.max(top, Math.abs(d[i])); }
  const k = Math.min(0.145 / Math.sqrt(sum / d.length + 1e-9), 1.15 / (top + 1e-9));
  for (let i = 0; i < d.length; i++) d[i] *= k;
  return b;
}

/** a recorded voice begins a little before its first beat: that is where the first consonant is (tools/voice/sing.mjs) */
const LEAD = 0.15;
const SUNG = import.meta.glob<string>('../talk/voice/song.*.mp3', { eager: true, query: '?url', import: 'default' });
const done = new Map<string, Promise<AudioBuffer>>();
const once = (key: string, f: () => Promise<AudioBuffer>): Promise<AudioBuffer> => { let p = done.get(key); if (!p) { p = f(); p.catch(() => done.delete(key)); done.set(key, p); } return p; };

/** A piece by itself, for the test bench and for whoever fits the singing to it. */
export const piece = (id: string, sung = false, second = false, rate = 44100): Promise<AudioBuffer> => (id in SONGS ? render(songScore(id as SongId, second), rate, sung) : LOOPS[id] ? render(LOOPS[id](), rate, false) : wedding(rate));

export interface Verse { /** seconds from the start of the song, and how long it is sung */ t: number; len: number; uz: string; ru: string; en: string }
/** The words of a song and when each line is sung. */
export function words(id: SongId, second = false): Verse[] {
  const s = song(id), line = s.rhythm.reduce((a, b) => a + b, 0) * s.unit, from = (songScore(id).sung ?? 0) * s.unit;
  return [...(second && s.second ? s.second : s.verse), ...s.chorus].map((l, i) => ({ t: from + i * line, len: line, uz: l.s.replace(/-/g, ''), ru: l.ru, en: l.en }));
}
/** How long a song takes, seconds. */
export const lengthOf = (id: SongId): number => { const s = songScore(id); return s.tune.reduce((n, q) => n + q[1], 0) * s.unit; };

/** Something to dance to. It counts its own beats, so whoever dances is in time even when the sound is off. */
export class Music {
  private s: AudioBufferSourceNode[] = [];
  private g: GainNode | null = null;
  private f: BiquadFilterNode | null = null;
  private pan: StereoPannerNode | null = null;
  private t = 0;
  private t0 = -1;
  private spb: number;
  private tape: Tape | null = null;
  private loud = 0.5;
  private dead = false;

  /** a move of the wheel, or a song; `by`: whose recording of it */
  constructor(id: string, by = 'me', loud = 0.5) {
    const sung = id in SONGS, second = by !== 'me', q = sung ? songScore(id as SongId, second) : LOOPS[OF[id] ?? '']?.();
    this.spb = q ? q.unit * q.per : 0.465;
    this.loud = loud;
    const a = audioOut(), tape = TAPE[id];
    if (a && tape && has(tape)) {
      this.tape = tape; this.spb = spbOf(tape);
      void recorded(tape, a.ctx).then((r) => this.roll(a, r.buf, LEVEL, r.from, r.to), () => { if (!this.dead) { this.tape = null; this.spb = q ? q.unit * q.per : 0.465; void (q ? once(id, () => render(q, a.ctx.sampleRate, false)) : wedding(a.ctx.sampleRate)).then((b) => this.roll(a, b, 0.8), () => undefined); } });
      return;
    }
    if (!a) return;
    const url = sung ? SUNG[`../talk/voice/song.${id}.${by}.mp3`] : undefined, rate = a.ctx.sampleRate;
    const back = q ? once(id + (sung ? (url ? '+' : '-') + second : ''), () => render(q, rate, !!url)) : wedding(rate);
    const vox = url ? once(url, () => fetch(url).then((r) => r.arrayBuffer()).then((b) => a.ctx.decodeAudioData(b))) : Promise.resolve(null);
    void Promise.all([back, vox.catch(() => null)]).then(([b, v]) => {
      if (this.dead) return;
      const c = a.ctx, at = c.currentTime + 0.06;
      this.g = c.createGain(); this.f = c.createBiquadFilter(); this.pan = c.createStereoPanner();
      this.f.type = 'lowpass'; this.f.frequency.value = 12000; this.g.gain.value = this.loud;
      this.f.connect(this.g).connect(this.pan).connect(a.out);
      const src = (buf: AudioBuffer, when: number, loop: boolean, gain: number): void => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.loop = loop; g.gain.value = gain; s.connect(g).connect(this.f!); s.start(when); this.s.push(s); };
      src(b, at, !sung, sung ? 0.62 : 0.8);
      if (v && q) src(v, at + (q.sung ?? 0) * q.unit - LEAD, false, 1.5);
      this.t0 = at;
    }, () => undefined);
  }
  /** One loop, from the start; `from`, `to`: the part of it that goes round. */
  private roll(a: NonNullable<ReturnType<typeof audioOut>>, buf: AudioBuffer, gain: number, from = 0, to = buf.duration): void {
    if (this.dead) return;
    const c = a.ctx, s = c.createBufferSource(), g = c.createGain(), at = c.currentTime + 0.04;
    this.g = c.createGain(); this.f = c.createBiquadFilter(); this.pan = c.createStereoPanner();
    this.f.type = 'lowpass'; this.f.frequency.value = 12000; this.g.gain.value = this.loud; g.gain.value = gain;
    s.buffer = buf; s.loop = true; s.loopStart = from; s.loopEnd = to;
    s.connect(g).connect(this.f).connect(this.g).connect(this.pan).connect(a.out);
    s.start(at, from);
    this.s.push(s); this.t0 = at;
  }
  /** Seconds and beats since it began. The game's own clock counts when there is no sound. */
  tick(dt: number): number {
    const c = this.s[0]?.context;
    if (c && this.t0 >= 0 && c.state === 'running') { const n = c.currentTime - this.t0; if (Math.abs(n - this.t) > 0.25 || n > this.t) this.t = Math.max(0, n); else this.t += dt * 0.5; } else this.t += dt;
    return this.t;
  }
  get sec(): number { return this.t; }
  get beat(): number { return this.tape ? beatAt(this.tape, this.t) : this.t / this.spb; }
  get bpm(): number { return 60 / this.spb; }
  set(loud: number, pan = 0, dull = 0): void {
    this.loud = loud;
    if (!this.g) return;
    const t = this.g.context.currentTime;
    this.g.gain.setTargetAtTime(loud, t, 0.12); this.pan!.pan.setTargetAtTime(pan, t, 0.15); this.f!.frequency.setTargetAtTime(12000 * 0.05 ** dull, t, 0.2);
  }
  stop(): void {
    if (this.dead) return;
    this.dead = true;
    if (!this.g) return;
    const c = this.g.context;
    this.g.gain.setTargetAtTime(0, c.currentTime, 0.16);
    for (const s of this.s) s.stop(c.currentTime + 1);
    this.s.length = 0;
  }
}
