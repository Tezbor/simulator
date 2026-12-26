// Talking with whoever is right beside you. Nothing leaves the phone before the player has switched it on, and then only
// while he speaks; the server passes it on to the nearest few who have it on as well (server/src/rooms.ts) and keeps none
// of it. It goes over the server and not from phone to phone, so that no player learns the address of another.
import { lighter, pack, unpack, type Pen } from '../../server/src/speech';
import { SPEECH, THIN, VOICE } from '../../server/src/wire';
import { hush, speechOut, speechOver } from '../shared/audio';
import worklet from './talkie.worklet.js?url&no-inline';

/** `want`: seconds of him that have to wait, because his words come unevenly */
interface Ear { node: AudioWorkletNode; gain: GainNode; pan: StereoPannerNode; at: number; want: number }
type Out = NonNullable<ReturnType<typeof speechOut>>;

export class Talkie {
  /** he hears whoever is near; he is heard as well unless he has silenced himself */
  hears = false;
  muted = true;
  /** the browser is asking him for the microphone */
  asking = false;
  /** how loud he is speaking just now, 0..1 */
  level = 0;
  private out: Out | null = null;
  private stream: MediaStream | null = null;
  private nodes: AudioNode[] = [];
  private ears = new Map<number, Ear>();
  private pen: Pen = { at: 0, k: 0 };
  private buf = new Uint8Array(new ArrayBuffer(SPEECH.size));
  private seq = 0;
  private thinPen: Pen = { at: 0, k: 0 };
  /** his line is weak: what he says goes out in lighter pieces, and he asks for the same */
  low = false;
  private wellAt = 0;
  /** what his room sounds like while he says nothing; how long he is still taken to be speaking; the pieces from just before */
  private quiet = 0.01;
  private hold = 0;
  private before: Float32Array[] = [];
  private turn = 0;
  private rest = 0;
  /** pieces since the microphone came on, and the loudest moment of them: a dead one gives nothing but zeros */
  private got = 0;
  private peak = 0;

  /** `near`: is there anybody who would hear it? */
  constructor(private send: (b: Uint8Array<ArrayBuffer>) => void, private near: () => boolean) {}

  static get can(): boolean { return !!navigator.mediaDevices?.getUserMedia && typeof AudioWorkletNode === 'function'; }

  get speaks(): boolean { return this.hears && !this.muted && !!this.stream; }

  /** He hears whoever is near. No microphone is needed or asked for. */
  async listen(): Promise<boolean> {
    if (this.hears) return true;
    const out = speechOut(), turn = this.turn;
    if (!out || typeof AudioWorkletNode !== 'function') return false;
    try { await out.ctx.audioWorklet.addModule(worklet); } catch { return false; }
    if (turn !== this.turn) return false;
    this.out = out;
    this.hears = true;
    return true;
  }

  /** Lets him speak. 'no': the player or his browser refuses the microphone; 'none': there is none, or it cannot be used. */
  async on(): Promise<'ok' | 'no' | 'none' | 'gone'> {
    if (this.asking || this.speaks) return 'gone';
    window.clearTimeout(this.rest);
    // still there from before he silenced himself
    if (this.stream) { for (const t of this.stream.getTracks()) t.enabled = true; this.muted = false; return 'ok'; }
    // at once, while this still counts as his tap
    const out = speechOut(), turn = ++this.turn;
    if (!out || !Talkie.can) return 'none';
    this.asking = true;
    let stream: MediaStream | null = null;
    const gone = (): boolean => { if (turn === this.turn) return false; stream?.getTracks().forEach((t) => t.stop()); return true; };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      if (gone()) return 'gone';
      await out.ctx.audioWorklet.addModule(worklet);
      if (gone()) return 'gone';
      if (out.ctx.state !== 'running') void out.ctx.resume();
      const c = out.ctx, src = c.createMediaStreamSource(stream), mic = new AudioWorkletNode(c, 'mic', { numberOfInputs: 1, numberOfOutputs: 1, processorOptions: SPEECH }), none = c.createGain();
      // no rumble of the table, and nothing above what the line can carry
      const low = this.filter(c, 'highpass', 110), a = this.filter(c, 'lowpass', 5300), b = this.filter(c, 'lowpass', 5300);
      none.gain.value = 0;
      src.connect(low).connect(a).connect(b).connect(mic).connect(none).connect(c.destination);
      mic.port.onmessage = (e: MessageEvent<Float32Array>) => this.heard(e.data);
      // pulled out, or taken away by a telephone call
      stream.getAudioTracks()[0].onended = () => { this.mute(true); this.lost(); };
      this.nodes = [src, low, a, b, mic, none];
      this.stream = stream; this.out = out; this.hears = true; this.muted = false;
      this.got = this.peak = 0;
      return 'ok';
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      if (turn !== this.turn) return 'gone';
      const n = (e as DOMException).name;
      return n === 'NotAllowedError' || n === 'SecurityError' ? 'no' : 'none';
    } finally { if (turn === this.turn) this.asking = false; }
  }
  /** The microphone went away by itself, or it gives no sound at all. */
  lost: () => void = () => {};
  dead: () => void = () => {};

  /** He goes on hearing the others. The microphone itself is given back after half a minute, or at once with `now`. */
  mute(now = false): void {
    window.clearTimeout(this.rest);
    this.muted = true;
    this.level = this.hold = 0;
    this.before.length = 0;
    if (this.asking) { this.turn++; this.asking = false; }
    for (const t of this.stream?.getTracks() ?? []) t.enabled = false;
    if (now) this.release(); else if (this.stream) this.rest = window.setTimeout(() => this.release(), 30_000);
  }
  private release(): void {
    this.stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    this.stream = null;
    for (const n of this.nodes) n.disconnect();
    this.nodes = [];
  }

  /** Neither heard nor hearing. */
  off(): void {
    this.turn++;
    this.mute(true);
    if (!this.hears) return;
    this.hears = false;
    for (const id of [...this.ears.keys()]) this.drop(id);
    this.out = null;
    speechOver();
  }
  private filter(c: AudioContext, type: BiquadFilterType, f: number): BiquadFilterNode { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; return n; }

  /** A piece from his own microphone: sent while he speaks, with the moment before the first word. */
  private heard(x: Float32Array): void {
    if (this.muted) return;
    let s = 0;
    for (const v of x) s += v * v;
    const r = Math.sqrt(s / x.length), loud = r > Math.max(0.007, this.quiet * 2.8);
    this.peak = Math.max(this.peak, r);
    // about four seconds of nothing at all: not a quiet room but a microphone the system keeps shut
    if (++this.got === 66 && this.peak < 1e-6) this.dead();
    this.quiet += (r - this.quiet) * (r < this.quiet ? 0.3 : 0.004);
    this.level = loud ? Math.min(1, r * 7) : this.level * 0.6;
    const starts = loud && this.hold <= 0;
    if (loud) this.hold = 8;
    // a jump in the numbers says that something new begins (the ear in talkie.worklet.js)
    if (starts) this.seq += 9;
    if (!this.near()) { this.before.length = 0; return; }
    if (this.hold > 0) { this.hold--; for (const b of this.before) this.put(b); this.before.length = 0; this.put(x); } else { this.before.push(x); if (this.before.length > 1) this.before.shift(); }
  }
  private put(x: Float32Array): void {
    this.buf[0] = VOICE; this.buf[1] = 0; this.buf[2] = this.seq = (this.seq + 1) & 255;
    pack(this.pen, x, this.buf);
    this.send((this.low ? lighter(this.thinPen, this.buf) : this.buf) as Uint8Array<ArrayBuffer>);
  }

  /** Somebody beside him says something. */
  hear(id: number, d: DataView, loud: number, pan: number): void {
    const o = this.out;
    if (!o || (d.byteLength !== SPEECH.size && d.byteLength !== THIN.size)) return;
    let e = this.ears.get(id);
    if (!e) {
      const node = new AudioWorkletNode(o.ctx, 'ear', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] }), gain = o.ctx.createGain(), p = o.ctx.createStereoPanner();
      node.connect(this.filterFor(o)).connect(gain).connect(p).connect(o.out);
      gain.gain.value = loud * 1.5; p.pan.value = pan;
      this.ears.set(id, (e = { node, gain, pan: p, at: 0, want: 0 }));
      const mine = e;
      node.port.onmessage = (q: MessageEvent<number>) => { mine.want = q.data; };
    }
    e.at = performance.now();
    const x = unpack(new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
    e.node.port.postMessage({ x, seq: d.getUint8(2), rate: d.byteLength === THIN.size ? THIN.rate : SPEECH.rate }, [x.buffer]);
  }
  private filterFor(o: Out): BiquadFilterNode { return this.filter(o.ctx, 'lowpass', 5400); }
  /** Where he is now and how loud that makes him. */
  place(id: number, loud: number, pan: number): void {
    const e = this.ears.get(id), t = this.out?.ctx.currentTime ?? 0;
    e?.gain.gain.setTargetAtTime(loud * 1.5, t, 0.08); e?.pan.pan.setTargetAtTime(pan, t, 0.08);
  }
  drop(id: number): void { const e = this.ears.get(id); if (!e) return; this.ears.delete(id); e.node.port.postMessage(null); e.pan.disconnect(); }

  /** Is his line weak? At once when it is, and back only after half a minute without trouble. `rtt`: ms there and back. */
  weigh(rtt: number): boolean {
    const now = performance.now(), was = this.low;
    let want = 0;
    for (const e of this.ears.values()) if (now - e.at < 4000) want = Math.max(want, e.want);
    if (rtt > 450 || want > 0.3) { this.low = true; this.wellAt = now + 30_000; } else if (now > this.wellAt) this.low = false;
    return this.low !== was;
  }

  /** Every picture: while anybody speaks, the engine and the street step back. */
  tick(): void {
    if (!this.hears) return;
    const now = performance.now();
    let talks = this.hold > 0;
    for (const [id, e] of this.ears) { if (now - e.at < 420) talks = true; else if (now - e.at > 20_000) this.drop(id); }
    hush(talks ? 0.38 : 1);
  }
}
