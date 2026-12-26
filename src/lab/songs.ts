// Test bench for the music of the wheel (dev only): how loud, any clipping, does a loop close without a jump.
import { piece } from '../shared/song';

export const NAMES = ['lazgi', 'shopir', 'somsa', 'polka', 'yelka', 'robot', 'wedding', 'eshik', 'yol'];

export async function measure(ids = NAMES): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const id of ids) {
    const t = performance.now(), b = await piece(id, false), d = b.getChannelData(0), n = d.length;
    let peak = 0, sum = 0, over = 0, bad = 0;
    for (let i = 0; i < n; i++) { const v = Math.abs(d[i]); if (!(v < 10)) bad++; if (v > peak) peak = v; if (v > 1) over++; sum += d[i] * d[i]; }
    // the loudness of every half second: is there a hole, or one place that sticks out
    const half = Math.round(b.sampleRate / 2), parts: number[] = [];
    for (let i = 0; i + half <= n; i += half) { let s = 0; for (let k = i; k < i + half; k++) s += d[k] * d[k]; parts.push(20 * Math.log10(Math.sqrt(s / half) + 1e-6)); }
    // steps between neighbours: at the seam against everywhere else
    let step = 0; for (let i = 1; i < n; i++) step = Math.max(step, Math.abs(d[i] - d[i - 1]));
    out[id] = { ms: Math.round(performance.now() - t), sec: +(n / b.sampleRate).toFixed(2), peak: +peak.toFixed(2), over, bad, rms: +(20 * Math.log10(Math.sqrt(sum / n))).toFixed(1), low: +Math.min(...parts).toFixed(1), high: +Math.max(...parts).toFixed(1), seam: +Math.abs(d[0] - d[n - 1]).toFixed(3), step: +step.toFixed(3) };
  }
  return out;
}
/** As a file, to look at it with other tools. */
export async function wav(id: string, sung = false, second = false): Promise<string> {
  const b = await piece(id, sung, second), d = b.getChannelData(0), v = new DataView(new ArrayBuffer(44 + d.length * 2)), s = (o: number, t: string): void => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
  const u = new Uint8Array(v.buffer); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(t);
}
