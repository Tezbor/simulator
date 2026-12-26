// Talking with whoever is right beside you. Nothing leaves the phone before the player has switched it on, and then only
// while he speaks; the server passes it on to the nearest few who have it on as well (server/src/rooms.ts) and keeps none
// of it. It goes over the server and not from phone to phone, so that no player learns the address of another.
import { SPEECH, VOICE } from '../../server/src/wire';
import { hush, speechOut, speechOver } from '../shared/audio';
import worklet from './talkie.worklet.js?url&no-inline';

/** The steps from one sample to the next, and how they grow with a loud voice and shrink with a quiet one: four bits a sample. */
const STEP = Array.from({ length: 89 }, (_, i) => Math.round(7 * 1.1 ** i)), MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];
interface Pen { at: number; k: number }
function draw(p: Pen, code: number): number {
  const n = code & 7, d = (STEP[p.k] * (n + 0.5)) / 4;
  p.at = Math.max(-32768, Math.min(32767, Math.round(p.at + (code & 8 ? -d : d))));
  p.k = Math.max(0, Math.min(88, p.k + MOVE[n]));
  return p.at;
}
/** One piece of speech; every piece can be read without the one before. */
export function pack(p: Pen, x: Float32Array, out: Uint8Array): void {
  new DataView(out.buffer, out.byteOffset).setInt16(3, p.at, true);
  out[5] = p.k;
  for (let i = 0; i < SPEECH.samples; i++) {
    const d = x[i] * 32767 - p.at, code = Math.min(7, Math.floor((Math.abs(d) * 4) / STEP[p.k])) | (d < 0 ? 8 : 0), at = SPEECH.head + (i >> 1);
    out[at] = i & 1 ? out[at] | (code << 4) : code;
    draw(p, code);
  }
}
export function unpack(d: DataView): Float32Array<ArrayBuffer> {
  const p: Pen = { at: d.getInt16(3, true), k: Math.min(88, d.getUint8(5)) }, x = new Float32Array(SPEECH.samples);
  for (let i = 0; i < SPEECH.samples; i++) x[i] = draw(p, (d.getUint8(SPEECH.head + (i >> 1)) >> (i & 1 ? 4 : 0)) & 15) / 32768;
  return x;
}

interface Ear { node: AudioWorkletNode; gain: GainNode; pan: StereoPannerNode; at: number }
type Out = NonNullable<ReturnType<typeof speechOut>>;

export class Talkie {
  state: 'off' | 'wait' | 'on' = 'off';
  /** how loud he is speaking just now, 0..1 */
  level = 0;
  private out: Out | null = null;
  private stream: MediaStream | null = null;
  private nodes: AudioNode[] = [];
  private ears = new Map<number, Ear>();
  private pen: Pen = { at: 0, k: 0 };
  private buf = new Uint8Array(new ArrayBuffer(SPEECH.size));
  private seq = 0;
  /** what his room sounds like while he says nothing; how long he is still taken to be speaking; the pieces from just before */
  private quiet = 0.01;
  private hold = 0;
  private before: Float32Array[] = [];
  private turn = 0;

  /** `near`: is there anybody who would hear it? */
  constructor(private send: (b: Uint8Array<ArrayBuffer>) => void, private near: () => boolean) {}

  static get can(): boolean { return !!navigator.mediaDevices?.getUserMedia && typeof AudioWorkletNode === 'function'; }

  /** Asks for the microphone. 'no': the player or his browser refuses; 'none': there is no microphone, or it cannot be used. */
  async on(): Promise<'ok' | 'no' | 'none' | 'gone'> {
    if (this.state !== 'off') return 'gone';
    // at once, while this still counts as his tap
    const out = speechOut(), turn = ++this.turn;
    if (!out || !Talkie.can) return 'none';
    this.state = 'wait';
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
      stream.getAudioTracks()[0].onended = () => this.lost();
      this.nodes = [src, low, a, b, mic, none];
      this.stream = stream; this.out = out; this.state = 'on';
      return 'ok';
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      if (turn !== this.turn) return 'gone';
      this.off();
      const n = (e as DOMException).name;
      return n === 'NotAllowedError' || n === 'SecurityError' ? 'no' : 'none';
    }
  }
  /** The microphone went away by itself. */
  lost: () => void = () => this.off();

  off(): void {
    this.turn++;
    if (this.state === 'off') return;
    this.state = 'off';
    this.level = this.hold = 0;
    this.before.length = 0;
    this.stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    this.stream = null;
    for (const n of this.nodes) n.disconnect();
    this.nodes = [];
    for (const id of [...this.ears.keys()]) this.drop(id);
    this.out = null;
    speechOver();
  }
  private filter(c: AudioContext, type: BiquadFilterType, f: number): BiquadFilterNode { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; return n; }

  /** A piece from his own microphone: sent while he speaks, with the moment before the first word. */
  private heard(x: Float32Array): void {
    let s = 0;
    for (const v of x) s += v * v;
    const r = Math.sqrt(s / x.length), loud = r > Math.max(0.007, this.quiet * 2.8);
    this.quiet += (r - this.quiet) * (r < this.quiet ? 0.3 : 0.004);
    this.level = loud ? Math.min(1, r * 7) : this.level * 0.6;
    if (loud) this.hold = 8;
    if (!this.near()) { this.before.length = 0; return; }
    if (this.hold > 0) { this.hold--; for (const b of this.before) this.put(b); this.before.length = 0; this.put(x); } else { this.before.push(x); if (this.before.length > 1) this.before.shift(); }
  }
  private put(x: Float32Array): void {
    this.buf[0] = VOICE; this.buf[1] = 0; this.buf[2] = this.seq = (this.seq + 1) & 255;
    pack(this.pen, x, this.buf);
    this.send(this.buf);
  }

  /** Somebody beside him says something. */
  hear(id: number, d: DataView, loud: number, pan: number): void {
    const o = this.out;
    if (!o || d.byteLength !== SPEECH.size) return;
    let e = this.ears.get(id);
    if (!e) {
      const node = new AudioWorkletNode(o.ctx, 'ear', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: SPEECH }), gain = o.ctx.createGain(), p = o.ctx.createStereoPanner();
      node.connect(this.filterFor(o)).connect(gain).connect(p).connect(o.out);
      gain.gain.value = loud * 1.5; p.pan.value = pan;
      this.ears.set(id, (e = { node, gain, pan: p, at: 0 }));
    }
    e.at = performance.now();
    const x = unpack(d);
    e.node.port.postMessage(x, [x.buffer]);
  }
  private filterFor(o: Out): BiquadFilterNode { return this.filter(o.ctx, 'lowpass', 5400); }
  /** Where he is now and how loud that makes him. */
  place(id: number, loud: number, pan: number): void {
    const e = this.ears.get(id), t = this.out?.ctx.currentTime ?? 0;
    e?.gain.gain.setTargetAtTime(loud * 1.5, t, 0.08); e?.pan.pan.setTargetAtTime(pan, t, 0.08);
  }
  drop(id: number): void { const e = this.ears.get(id); if (!e) return; this.ears.delete(id); e.node.port.postMessage(null); e.pan.disconnect(); }

  /** Every picture: while anybody speaks, the engine and the street step back. */
  tick(): void {
    if (this.state !== 'on') return;
    const now = performance.now();
    let talks = this.hold > 0;
    for (const [id, e] of this.ears) { if (now - e.at < 420) talks = true; else if (now - e.at > 20_000) this.drop(id); }
    hush(talks ? 0.38 : 1);
  }
}
