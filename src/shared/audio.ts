// Every sound is synthesised in the browser: nothing to download and nothing to license.
// The one exception is recorded speech: playClip at the end.
import { save } from './store';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

function ac(): AudioContext | null {
  if (!save().settings.sound) return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      return null;
    }
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    const len = ctx.sampleRate;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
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
    if (ctx && ctx.state === 'running') void ctx.suspend();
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
  horn: () => {
    tone(415, 0.35, 'square', 0.14);
    tone(523, 0.35, 'square', 0.14);
  },
  crash: (hard = 1) => {
    noise(0.45, 0.5 * hard, 900, 0.6);
    tone(90, 0.3, 'sawtooth', 0.25 * hard, 0, 45);
  },
  bump: () => noise(0.12, 0.25, 500, 0.8),
  flash: () => {
    noise(0.03, 0.2, 6000, 1, 0, 'highpass');
    tone(2400, 0.05, 'sine', 0.08);
  },
  door: () => noise(0.09, 0.3, 320, 1.2),
  step: () => noise(0.04, 0.06, 700, 1),
  punch: () => {
    noise(0.1, 0.4, 420, 1);
    tone(120, 0.1, 'sine', 0.3, 0, 60);
  },
  fuel: () => noise(0.5, 0.08, 1800, 2, 0, 'bandpass'),
  fanfare: () => {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, 'triangle', 0.18, i * 0.13));
  },
  gameOver: () => {
    [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'sawtooth', 0.14, i * 0.22));
  },
  ring: () => {
    for (let i = 0; i < 2; i++) {
      tone(440, 0.35, 'sine', 0.1, i * 0.9);
      tone(480, 0.35, 'sine', 0.1, i * 0.9);
    }
  },
  tick: () => tone(1200, 0.03, 'square', 0.05),
  /** the relay of a turn indicator: one click on, a lower one off */
  blink: (on: boolean) => tone(on ? 1500 : 1050, 0.022, 'square', 0.045),
  whoosh: () => noise(0.25, 0.12, 900, 0.5, 0, 'bandpass'),
  paper: () => noise(0.18, 0.12, 3000, 0.8, 0, 'highpass'),
};

// ---- Engine: a saw and a square through a low-pass, pitched by revs ---------------------------

let eng: { o1: OscillatorNode; o2: OscillatorNode; f: BiquadFilterNode; g: GainNode } | null = null;

export function startEngine(electric = false): void {
  const c = ac();
  if (!c || !master || eng) return;
  const o1 = c.createOscillator();
  const o2 = c.createOscillator();
  o1.type = electric ? 'sine' : 'sawtooth';
  o2.type = electric ? 'triangle' : 'square';
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 400;
  const g = c.createGain();
  g.gain.value = 0.0001;
  o1.connect(f);
  o2.connect(f);
  f.connect(g).connect(master);
  o1.start();
  o2.start();
  eng = { o1, o2, f, g };
}

/** revs 0..1, load 0..1 (how hard the pedal is pressed). */
export function setEngine(revs: number, load: number, electric = false): void {
  if (!eng || !ctx) return;
  const t0 = ctx.currentTime;
  const base = electric ? 180 + revs * 900 : 48 + revs * 150;
  eng.o1.frequency.setTargetAtTime(base, t0, 0.05);
  eng.o2.frequency.setTargetAtTime(base * (electric ? 1.5 : 0.502), t0, 0.05);
  eng.f.frequency.setTargetAtTime(300 + revs * 1400 + load * 500, t0, 0.08);
  eng.g.gain.setTargetAtTime(electric ? 0.012 + revs * 0.03 : 0.05 + load * 0.05 + revs * 0.03, t0, 0.08);
}

export function stopEngine(): void {
  if (!eng) return;
  try {
    eng.o1.stop();
    eng.o2.stop();
  } catch {
    /* already stopped */
  }
  eng.g.disconnect();
  eng = null;
}

// ---- Sirens: each service has its own pattern ------------------------------------------------

let siren: { o: OscillatorNode; lfo: OscillatorNode; g: GainNode } | null = null;

export function startSiren(kind: 'police' | 'ambulance' | 'fire'): void {
  const c = ac();
  if (!c || !master) return;
  stopSiren();
  const o = c.createOscillator();
  const lfo = c.createOscillator();
  const lg = c.createGain();
  const g = c.createGain();
  o.type = kind === 'fire' ? 'sawtooth' : 'square';
  if (kind === 'police') {
    o.frequency.value = 900;
    lfo.type = 'sawtooth';
    lfo.frequency.value = 3.2;
    lg.gain.value = 320;
  } else if (kind === 'ambulance') {
    o.frequency.value = 760;
    lfo.type = 'square';
    lfo.frequency.value = 1.1;
    lg.gain.value = 180;
  } else {
    o.frequency.value = 520;
    lfo.type = 'sine';
    lfo.frequency.value = 0.35;
    lg.gain.value = 220;
  }
  lfo.connect(lg).connect(o.frequency);
  g.gain.value = 0.05;
  o.connect(g).connect(master);
  o.start();
  lfo.start();
  siren = { o, lfo, g };
}

export function setSirenVolume(v: number): void {
  if (siren && ctx) siren.g.gain.setTargetAtTime(Math.max(0, Math.min(0.09, v)), ctx.currentTime, 0.1);
}

export function stopSiren(): void {
  if (!siren) return;
  try {
    siren.o.stop();
    siren.lfo.stop();
  } catch {
    /* already stopped */
  }
  siren.g.disconnect();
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

interface ClipOpts { rate?: number; volume?: number; /** through a car's loudspeaker */ speaker?: boolean; /** from behind a door */ muffled?: boolean }

const clips = new Map<string, Promise<AudioBuffer>>();
let playing: AudioBufferSourceNode[] = [];
let clipTurn = 0;

export function stopClips(): void {
  clipTurn++;
  for (const s of playing) try { s.stop(); } catch { /* already over */ }
  playing = [];
}

/** Plays the files one after another. A new call cuts off the one before: one person talks at a time. */
export function playClip(urls: string[], o: ClipOpts = {}): void {
  stopClips();
  const c = ac();
  if (!c || !master || !urls.length || !save().settings.voice) return;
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
  Promise.all(urls.map(load)).then((bufs) => {
    // too late to make sense, or somebody else is talking by now
    if (mine !== clipTurn || !master || performance.now() - asked > 2500) return;
    const g = c.createGain();
    g.gain.value = (o.volume ?? 1) * 1.5;
    let head: AudioNode = g;
    if (o.speaker || o.muffled) {
      const lo = c.createBiquadFilter();
      lo.type = 'lowpass';
      lo.frequency.value = o.speaker ? 3200 : 900;
      lo.connect(g);
      head = lo;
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
    let at = c.currentTime + 0.02;
    for (const b of bufs) {
      const s = c.createBufferSource();
      s.buffer = b;
      s.playbackRate.value = o.rate ?? 1;
      s.connect(head);
      s.start(at);
      at += b.duration / (o.rate ?? 1) + 0.28;
      playing.push(s);
    }
  }).catch(() => { /* the words are on the screen */ });
}
