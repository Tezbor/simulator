// How a voice is packed: four bits a sample, the step between two samples growing with a loud voice and shrinking with a
// quiet one. The game packs and unpacks with it; the server only makes a piece smaller for somebody whose line is weak.
import { SPEECH, THIN } from './wire.ts';

const STEP = Array.from({ length: 89 }, (_, i) => Math.round(7 * 1.1 ** i)), MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];
/** Where the packer is: the last sample and its step. Every piece carries it, so each can be read without the one before. */
export interface Pen { at: number; k: number }
function draw(p: Pen, code: number): number {
  const n = code & 7, d = (STEP[p.k] * (n + 0.5)) / 4;
  p.at = Math.max(-32768, Math.min(32767, Math.round(p.at + (code & 8 ? -d : d))));
  p.k = Math.max(0, Math.min(88, p.k + MOVE[n]));
  return p.at;
}
export function pack(p: Pen, x: Float32Array, out: Uint8Array): void {
  new DataView(out.buffer, out.byteOffset).setInt16(3, p.at, true);
  out[5] = p.k;
  for (let i = 0; i < x.length; i++) {
    const d = x[i] * 32767 - p.at, code = Math.min(7, Math.floor((Math.abs(d) * 4) / STEP[p.k])) | (d < 0 ? 8 : 0), at = SPEECH.head + (i >> 1);
    out[at] = i & 1 ? out[at] | (code << 4) : code;
    draw(p, code);
  }
}
export function unpack(b: Uint8Array): Float32Array<ArrayBuffer> {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), p: Pen = { at: d.getInt16(3, true), k: Math.min(88, b[5]) }, x = new Float32Array((b.length - SPEECH.head) * 2);
  for (let i = 0; i < x.length; i++) x[i] = draw(p, (b[SPEECH.head + (i >> 1)] >> (i & 1 ? 4 : 0)) & 15) / 32768;
  return x;
}
/** The same 60 ms with a third fewer samples: two for every three. */
export function thin(x: Float32Array): Float32Array {
  const y = new Float32Array(THIN.samples), n = x.length, at = (i: number): number => x[Math.max(0, Math.min(n - 1, i))];
  // what the slower rate cannot carry is taken out first, or it would come back as a whistle
  const soft = (i: number): number => 0.25 * at(i - 1) + 0.5 * at(i) + 0.25 * at(i + 1);
  for (let i = 0; i < y.length; i += 2) { const j = (i / 2) * 3; y[i] = soft(j); y[i + 1] = (soft(j + 1) + soft(j + 2)) / 2; }
  return y;
}
/** A whole piece made smaller; `p`: the packer that goes on from piece to piece of the same speaker. */
export function lighter(p: Pen, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(THIN.size);
  out.set(b.subarray(0, 3));
  pack(p, thin(unpack(b)), out);
  return out;
}
