// Every sound is synthesised in the browser: nothing to download and nothing to license.
// The one exception is recorded speech: playClip at the end.
import { save } from './store';
import { CarSound, Siren, crashSound, hornSound, voiceOf } from './carsound';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let limiter: AudioNode | null = null;
let noiseBuf: AudioBuffer | null = null;
/** players talk with each other: then there is sound even if the game itself is silent */
let speech = false, low = 1;
const LOUD = 0.82;

function ac(): AudioContext | null { return save().settings.sound ? make() : null; }
function make(): AudioContext | null {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      return null;
    }
    master = ctx.createGain();
    master.gain.value = LOUD;
    // loud moments are held down together instead of crackling
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -10; limit.ratio.value = 7; limit.knee.value = 9; limit.attack.value = 0.004; limit.release.value = 0.16;
    master.connect(limit).connect(ctx.destination);
    limiter = limit;
    const len = ctx.sampleRate * 3;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  // a phone also stops the sound by itself, when a call comes in or the microphone is switched on
  if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume();
  return ctx;
}

/** Where speech between players goes: past the game's own volume, and also while the game is silent. Call it from a tap. */
export function speechOut(): { ctx: AudioContext; out: AudioNode } | null {
  const c = make();
  speech = !!c;
  return c && limiter ? { ctx: c, out: limiter } : null;
}
export function speechOver(): void {
  speech = false;
  hush(1);
  if (!save().settings.sound && ctx?.state === 'running') void ctx.suspend();
}
/** The game's own sounds, 1 as always, less while somebody speaks. */
export function hush(k: number): void {
  if (!ctx || !master || low === k) return;
  low = k;
  master.gain.setTargetAtTime(LOUD * k, ctx.currentTime, k < 1 ? 0.06 : 0.35);
}

/** Where sounds are made and mixed, or null while the sound is off. */
export function audioOut(): { ctx: AudioContext; out: AudioNode; noise: AudioBuffer } | null {
  const c = ac();
  return c && master && noiseBuf ? { ctx: c, out: master, noise: noiseBuf } : null;
}

/** Browsers only allow sound after a tap. Call from the first user gesture. */
export function unlockAudio(): void {
  ac();
}

export function setSound(on: boolean): void {
  save().settings.sound = on;
  if (!on) {
    stopEngine();
    stopSiren();
    if (ctx && ctx.state === 'running' && !speech) void ctx.suspend();
  } else {
    ac();
  }
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, when = 0, slideTo?: number): void {
  const c = ac();
  if (!c || !master) return;
  const t0 = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}

function noise(dur: number, vol = 0.3, freq = 1200, q = 0.7, when = 0, type: BiquadFilterType = 'lowpass'): void {
  const c = ac();
  if (!c || !master || !noiseBuf) return;
  const t0 = c.currentTime + when;
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t0);
  s.stop(t0 + dur + 0.03);
}

export const sfx = {
  keys: () => { for (let i = 0; i < 6; i++) tone(2600 + (i * 911) % 1700, 0.05, 'triangle', 0.09, i * 0.055 + (i % 2) * 0.02); },
  knock: () => { for (const at of [0, 0.17, 0.34]) tone(150, 0.07, 'triangle', 0.5, at, 85); },
  tap: () => tone(520, 0.06, 'triangle', 0.12),
  ok: () => {
    tone(660, 0.09, 'triangle', 0.16);
    tone(990, 0.14, 'triangle', 0.16, 0.08);
  },
  bad: () => {
    tone(220, 0.16, 'sawtooth', 0.14);
    tone(160, 0.24, 'sawtooth', 0.14, 0.12);
  },
  coin: () => {
    tone(1318, 0.07, 'square', 0.1);
    tone(1760, 0.2, 'square', 0.1, 0.07);
  },
  cash: () => {
    noise(0.05, 0.2, 5000, 1, 0, 'highpass');
    tone(1568, 0.08, 'square', 0.09, 0.03);
    tone(2093, 0.25, 'square', 0.09, 0.1);
  },
  /** a dog behind the gate */
  bark: () => { for (const at of [0, 0.24, 0.62]) { tone(310, 0.13, 'sawtooth', 0.2, at, 150); noise(0.11, 0.32, 760, 1.6, at + 0.008, 'bandpass'); } },
  /** the second till, a few steps away */
  till: () => {
    tone(1568, 0.06, 'square', 0.022, 0);
    tone(2093, 0.16, 'square', 0.022, 0.06);
  },
  offer: () => {
    tone(784, 0.12, 'sine', 0.22);
    tone(1046, 0.12, 'sine', 0.22, 0.13);
    tone(1318, 0.22, 'sine', 0.22, 0.26);
  },
  raise: () => tone(1046, 0.1, 'sine', 0.14, 0, 1318),
  lost: () => tone(440, 0.3, 'sine', 0.16, 0, 220),
  nav: () => {
    tone(880, 0.1, 'sine', 0.16);
    tone(880, 0.1, 'sine', 0.16, 0.16);
  },
  scan: () => tone(1900, 0.07, 'square', 0.1),
  shutter: () => {
    noise(0.04, 0.3, 4000, 1, 0, 'highpass');
    noise(0.06, 0.25, 2500, 1, 0.07, 'highpass');
  },
  horn: () => hornSound(1, 0.38, 0.24),
  crash: (hard = 1) => crashSound(hard),
  bump: () => noise(0.12, 0.25, 500, 0.8),
  flash: () => {
    noise(0.03, 0.2, 6000, 1, 0, 'highpass');
    tone(2400, 0.05, 'sine', 0.08);
  },
  /** a car door: the latch, the thud, the panel after it */
  door: () => {
    noise(0.03, 0.3, 2600, 1.2, 0, 'bandpass');
    noise(0.14, 1.1, 380, 0.8, 0.012);
    tone(96, 0.16, 'triangle', 0.55, 0.012, 46);
    noise(0.1, 0.12, 900, 1.5, 0.05, 'bandpass');
  },
  step: (k = 1) => noise(0.04, 0.06 * k, 700, 1),
  /** off the ground, and back on it */
  jump: () => { noise(0.12, 0.07, 1100, 0.7, 0, 'bandpass'); tone(150, 0.09, 'sine', 0.07, 0, 240); },
  land: (k = 1) => { noise(0.09, 0.12 + 0.3 * k, 420, 0.9); tone(84, 0.1, 'sine', 0.16 + 0.3 * k, 0, 46); },
  /** a shoe on a car roof */
  tin: (k = 1) => { noise(0.09, 0.5 * k, 900, 2.2, 0, 'bandpass'); tone(172, 0.16, 'triangle', 0.32 * k, 0, 118); tone(96, 0.12, 'sine', 0.3 * k, 0.01, 60); },
  /** a tyre gives up */
  burst: () => { noise(0.07, 0.9, 1500, 0.6); tone(150, 0.12, 'sine', 0.5, 0, 48); noise(0.5, 0.22, 3400, 0.8, 0.05, 'highpass'); },
  /** a fist that misses, and one that does not */
  swing: () => noise(0.13, 0.13, 1500, 0.9, 0, 'bandpass'),
  slap: () => { noise(0.05, 0.6, 1900, 0.9, 0, 'bandpass'); noise(0.09, 0.3, 700, 0.8, 0.01); },
  /** a full, wet sound */
  splat: (k = 1) => { noise(0.16, 0.55 * k, 620, 0.7); noise(0.28, 0.24 * k, 1700, 1.1, 0.02, 'bandpass'); tone(118, 0.13, 'sine', 0.35 * k, 0, 52); },
  /** a big gun, or what it hits */
  boom: (k = 1) => { noise(0.09, 1.1 * k, 1300, 0.6); noise(0.9, 0.9 * k, 210, 0.7, 0.01); noise(1.7, 0.4 * k, 90, 0.8, 0.06); tone(74, 0.55, 'sine', 0.8 * k, 0, 28); },
  /** a football */
  ball: (k = 1) => { tone(196, 0.13, 'sine', 0.42 * k, 0, 98); noise(0.05, 0.2 * k, 1100, 1); },
  clack: (k = 1) => { noise(0.035, 0.3 * k, 2300, 1.6, 0, 'bandpass'); tone(620, 0.05, 'triangle', 0.1 * k, 0, 410); },
  punch: () => {
    noise(0.1, 0.4, 420, 1);
    tone(120, 0.1, 'sine', 0.3, 0, 60);
  },
  fuel: () => noise(0.5, 0.08, 1800, 2, 0, 'bandpass'),
  fanfare: () => {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, 'triangle', 0.18, i * 0.13));
  },
  /** everything goes black */
  faint: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.42, 'triangle', 0.16, i * 0.24)); noise(1.4, 0.12, 300, 0.7, 0.1); },
  /** an engine that coughs, rattles and gives up */
  stall: () => { for (let i = 0; i < 6; i++) { const at = i * (0.09 + i * 0.028); tone(92 - i * 8, 0.09, 'sawtooth', 0.26 - i * 0.03, at, 54); noise(0.07, 0.4 - i * 0.05, 520, 1, at); } noise(1.5, 0.2, 2600, 0.7, 0.75, 'highpass'); tone(64, 0.5, 'triangle', 0.3, 0.8, 34); },
  /** the same engine a while later */
  starter: () => { for (let i = 0; i < 7; i++) { tone(118 + (i % 2) * 16, 0.07, 'sawtooth', 0.15, i * 0.085, 96); noise(0.05, 0.16, 1300, 1, i * 0.085); } tone(74, 0.7, 'sawtooth', 0.22, 0.62, 118); noise(0.6, 0.24, 480, 0.8, 0.62); },
  ratchet: () => { for (let i = 0; i < 7; i++) noise(0.022, 0.42, 3300 + (i % 3) * 240, 3, i * 0.052, 'bandpass'); },
  hammer: () => { tone(820, 0.12, 'triangle', 0.3, 0, 640); noise(0.05, 0.6, 2100, 1.8, 0, 'bandpass'); tone(1630, 0.2, 'sine', 0.09, 0.005); },
  /** sticky tape off the roll */
  tape: () => { noise(0.42, 0.42, 3000, 0.8, 0, 'bandpass'); noise(0.05, 0.4, 5200, 1, 0.44, 'highpass'); },
  /** a telephone that shakes on the dashboard */
  buzz: () => { for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) tone(i % 2 ? 168 : 150, 0.034, 'square', 0.12, k * 0.36 + i * 0.036); tone(1175, 0.1, 'sine', 0.12, 0.02); tone(1568, 0.14, 'sine', 0.12, 0.13); },
  /** a doorbell */
  bell: () => { tone(784, 0.6, 'sine', 0.24); tone(1568, 0.3, 'sine', 0.05); tone(622, 0.95, 'sine', 0.24, 0.42); tone(1244, 0.4, 'sine', 0.04, 0.42); },
  ring: () => {
    for (let i = 0; i < 2; i++) {
      tone(440, 0.35, 'sine', 0.1, i * 0.9);
      tone(480, 0.35, 'sine', 0.1, i * 0.9);
    }
  },
  tick: () => tone(1200, 0.03, 'square', 0.05),
  /** the relay of a turn indicator: one click on, a lower one off */
  blink: (on: boolean) => tone(on ? 1500 : 1050, 0.022, 'square', 0.045),
  nitro: () => { noise(0.9, 0.2, 2600, 0.7, 0, 'highpass'); noise(1.1, 0.24, 420, 0.8, 0, 'bandpass'); },
  whoosh: () => noise(0.25, 0.12, 900, 0.5, 0, 'bandpass'),
  /** a policeman's whistle, with the pea in it */
  whistle: () => { for (let i = 0; i < 16; i++) tone(i % 2 ? 2750 : 3050, 0.05, 'sine', 0.13, i * 0.034); noise(0.55, 0.05, 3000, 6, 0, 'bandpass'); },
  /** a stomach with something to say */
  rumble: () => { for (let i = 0; i < 9; i++) tone(58 + Math.random() * 46, 0.17, 'sawtooth', 0.09 + Math.random() * 0.06, i * 0.09 + Math.random() * 0.04, 46 + Math.random() * 30); noise(0.9, 0.16, 130, 3); },
  flush: () => { noise(2.6, 0.32, 950, 0.6, 0, 'bandpass'); noise(1.9, 0.26, 380, 0.9, 0.25); noise(1.2, 0.16, 2400, 0.8, 0.1, 'bandpass'); for (let i = 0; i < 7; i++) tone(180 + Math.random() * 160, 0.09, 'sine', 0.09, 1.7 + i * 0.13, 420); },
  /** water under pressure */
  spray: (sec = 3) => { for (let i = 0; i < sec / 0.8; i++) { noise(1.1, 0.13, 3600, 0.5, i * 0.8, 'bandpass'); noise(1.1, 0.07, 900, 0.6, i * 0.8 + 0.2, 'bandpass'); } },
  /** too late */
  accident: () => { sfx.rumble(); tone(150, 0.7, 'sawtooth', 0.16, 0.7, 62); noise(0.6, 0.2, 260, 1.4, 0.75); tone(330, 0.22, 'triangle', 0.14, 1.6, 247); tone(247, 0.5, 'triangle', 0.14, 1.85, 165); },
  /** many people talking at once over plates and bowls */
  plates: () => { for (let i = 0; i < 5; i++) tone(1900 + Math.random() * 1700, 0.12, 'sine', 0.03 + Math.random() * 0.03, Math.random() * 1.2); },
  sizzle: (sec = 2) => noise(sec, 0.1, 5200, 0.7, 0, 'highpass'),
  paper: () => noise(0.18, 0.12, 3000, 0.8, 0, 'highpass'),
};

// ---- Engine and sirens ---------------------------------------------------------------------------

let eng: CarSound | null = null;
let engEl = false;
let engAt = 0;

/** The player's car, by model name. Returns it so that a game can feed it the full state of the car. */
export function startCar(model: string | undefined): CarSound | null {
  const a = audioOut();
  eng?.stop();
  eng = a ? new CarSound(voiceOf(model), a) : null;
  return eng;
}

export function startEngine(electric = false): void {
  engEl = electric;
  if (!eng) startCar(electric ? 'song' : 'cobalt');
}

/** For a game without gears of its own: revs 0..1 of the top speed, load 0..1. */
export function setEngine(revs: number, load: number, electric = false): void {
  if (electric !== engEl) { engEl = electric; if (eng) startCar(electric ? 'song' : 'cobalt'); }
  if (!eng || !ctx) return;
  const now = performance.now(), dt = Math.min(0.1, (now - engAt) / 1000), kmh = revs * 110;
  engAt = now;
  const g = kmh < 28 ? 1 : kmh < 48 ? 2 : kmh < 72 ? 3 : kmh < 100 ? 4 : 5, top = [32, 54, 80, 112, 160][g - 1];
  eng.update({ rpm: Math.max(820, (kmh / top) * 5200), redline: 6200, load, speed: kmh / 3.6, gas: load > 0.05, gear: g, shifting: false, slipF: 0, slipR: 0, hand: false, soft: false, scrape: 0, inside: 0 }, dt);
}

export function stopEngine(): void {
  eng?.stop();
  eng = null;
}

let siren: Siren | null = null;

export function startSiren(kind: 'police' | 'ambulance' | 'fire'): void {
  stopSiren();
  const a = audioOut();
  if (a) { siren = new Siren(a, kind); siren.place(0.09, 0, 0, 30); }
}

/** `v` as loud as before (up to 0.09); where it is and how fast it nears are optional. */
export function setSirenVolume(v: number, pan = 0, closing = 0, d = 30): void {
  siren?.place(v * 2.2, pan, closing, d);
}

export function stopSiren(): void {
  siren?.stop();
  siren = null;
}

// ---- Spoken turn prompts, when the phone has a voice for the language --------------------------

export function speak(text: string, lang: string): void {
  if (!save().settings.sound || !save().settings.voice) return;
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const code = lang === 'uz' ? 'uz' : lang === 'ru' ? 'ru' : 'en';
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(code));
    if (!voice) return; // no voice for this language on this device: the banner and chime are enough
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 1.05;
    u.volume = 0.9;
    synth.cancel();
    synth.speak(u);
  } catch {
    /* speech is a bonus */
  }
}

// ---- Recorded voices --------------------------------------------------------------------------

interface ClipOpts { rate?: number; volume?: number; /** seconds between two files */ gap?: number; /** through a car's loudspeaker */ speaker?: boolean; /** from behind a door */ muffled?: boolean; /** out of a telephone */ phone?: boolean }

const clips = new Map<string, Promise<AudioBuffer>>();
let playing: AudioBufferSourceNode[] = [];
let clipTurn = 0;

export function stopClips(): void {
  clipTurn++;
  for (const s of playing) try { s.stop(); } catch { /* already over */ }
  playing = [];
}

/** Plays the files one after another. A new call cuts off the one before: one person talks at a time. */
export function playClip(urls: string[], o: ClipOpts = {}): Promise<number> {
  stopClips();
  const c = ac();
  if (!c || !master || !urls.length || !save().settings.voice) return Promise.resolve(0);
  const mine = clipTurn, asked = performance.now();
  const load = (u: string) => {
    let p = clips.get(u);
    if (!p) {
      p = fetch(u).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => c.decodeAudioData(b));
      p.catch(() => clips.delete(u));
      clips.set(u, p);
    }
    return p;
  };
  return Promise.all(urls.map(load)).then((bufs) => {
    // too late to make sense, or somebody else is talking by now
    if (mine !== clipTurn || !master || performance.now() - asked > 2500) return 0;
    const g = c.createGain();
    g.gain.value = (o.volume ?? 1) * 1.15;
    let head: AudioNode = g;
    if (o.speaker || o.muffled || o.phone) {
      const lo = c.createBiquadFilter();
      lo.type = 'lowpass';
      lo.frequency.value = o.speaker ? 3200 : o.phone ? 3900 : 900;
      lo.connect(g);
      head = lo;
      if (o.phone) {
        const hi = c.createBiquadFilter();
        hi.type = 'highpass';
        hi.frequency.value = 330;
        hi.connect(lo);
        head = hi;
      }
      if (o.speaker) {
        const hi = c.createBiquadFilter();
        hi.type = 'highpass';
        hi.frequency.value = 480;
        const crunch = c.createWaveShaper();
        crunch.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * 3));
        hi.connect(crunch).connect(lo);
        head = hi;
      }
    }
    g.connect(master);
    const gap = o.gap ?? 0.28;
    let at = c.currentTime + 0.02;
    for (const b of bufs) {
      const s = c.createBufferSource();
      s.buffer = b;
      s.playbackRate.value = o.rate ?? 1;
      s.connect(head);
      s.start(at);
      at += b.duration / (o.rate ?? 1) + gap;
      playing.push(s);
    }
    return at - c.currentTime - gap;
  }).catch(() => 0 /* the words are on the screen */);
}
