#!/usr/bin/env node
// Lets a voice of ElevenLabs sing the songs of src/shared/songs.json: our own words to our own tunes.
//
//   node tools/voice/sing.mjs                    every song that has no file yet
//   node tools/voice/sing.mjs eshik.me yol.me    only these (<song>.<who>)
//   --takes 4     how many takes to choose from (each costs about 60 credits)
//   --keep DIR    where the takes are kept; takes that are there already are used again and cost nothing
//
// The voice sings the words as it likes (the tag in the text asks for singing). Then every syllable is put on its beat and
// every note on its pitch: the letters come back with their times, the vowel of a syllable starts exactly with the note and is
// stretched, consonants keep their length (PSOLA, so the voice keeps its colour). A second, quieter take doubles the chorus.
// Writes src/talk/voice/song.<song>.<who>.mp3, whose first LEAD seconds lie before the first beat.
// The key is read from ~/.elevenlabs/key and never printed. Needs node 22 and ffmpeg.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), RATE = 44100, LEAD = 0.15;
const SONGS = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/shared/songs.json'), 'utf8')), CAST = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/voice/cast.json'), 'utf8')).voices;
/** who sings what, in the higher key or not, and in what manner each part is asked for */
const POP = '[singing an upbeat Uzbek pop song, melodic]', HIGH = '[sings passionately in a high voice, long held notes]', LOUD = '[sings loudly and joyfully at a wedding]';
const SETS = {
  'eshik.me': { parts: [['verse', POP], ['chorus', LOUD, HIGH]] },
  'yol.me': { parts: [['verse', POP], ['chorus', POP, LOUD]] },
  'eshik.xonanda': { parts: [['second', POP], ['chorus', POP, LOUD]], high: true },
};
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args.splice(i, 2)[1]; };
const TAKES = +opt('--takes', 4), KEEP = opt('--keep', path.join(os.tmpdir(), 'song-takes'));

// ---------------------------------------------------------------- sound
const ff = (input, ...a) => execFileSync('ffmpeg', ['-v', 'error', ...input, ...a], { maxBuffer: 1 << 28 });
const pcm = (f, rate = RATE, af) => { const b = ff(['-i', f], ...(af ? ['-af', af] : []), '-ar', String(rate), '-ac', '1', '-f', 'f32le', '-'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const HOP = 0.005;
/** the pitch every 5 ms (0 = no voice), by normalised autocorrelation at 16 kHz */
function track(x16, lo = 90, hi = 620) {
  const r = 16000, w = 480, hop = r * HOP, a = Math.floor(r / hi), b = Math.ceil(r / lo), out = [];
  for (let s = 0; s + w + b < x16.length; s += hop) {
    let e = 0; for (let i = 0; i < w; i++) e += x16[s + i] ** 2;
    if (e / w < 2e-5) { out.push(0); continue; }
    const q = new Float32Array(b + 2); let best = 0, at = 0;
    for (let l = a; l <= b; l++) { let c = 0, n = 0; for (let i = 0; i < w; i++) { c += x16[s + i] * x16[s + i + l]; n += x16[s + i + l] ** 2; } q[l] = c / Math.sqrt(e * n + 1e-9); if (q[l] > best) { best = q[l]; at = l; } }
    if (best < 0.6) { out.push(0); continue; }
    for (let l = a + 1; l < at; l++) if (q[l] > best * 0.92 && q[l] >= q[l - 1] && q[l] >= q[l + 1]) { at = l; break; }
    const [y0, y1, y2] = [q[at - 1] || 0, q[at], q[at + 1] || 0], d = y0 - 2 * y1 + y2;
    out.push(r / (at + (d ? (0.5 * (y0 - y2)) / d : 0)));
  }
  const med = out.map((_, i) => { const s = out.slice(Math.max(0, i - 3), i + 4).filter((v) => v).sort((p, q) => p - q); return s.length > 3 ? s[s.length >> 1] : 0; });
  // a gap of a few frames inside a vowel is no consonant
  for (let i = 1; i < med.length; i++) if (!med[i] && med[i - 1]) { let j = i; while (j < med.length && !med[j]) j++; if (j - i <= 4 && med[j]) for (let k = i; k < j; k++) med[k] = med[i - 1] + ((med[j] - med[i - 1]) * (k - i + 1)) / (j - i + 1); }
  return med;
}
/** one mark per swing of the vocal cords */
function marks(x, f0) {
  const at = (s) => f0[Math.min(f0.length - 1, Math.max(0, Math.round(s / RATE / HOP)))] || 0, out = [];
  let i = 0;
  while (i < f0.length) {
    if (!f0[i]) { i++; continue; }
    let j = i; while (j < f0.length && f0[j]) j++;
    const a = Math.round(i * HOP * RATE), b = Math.min(x.length - 1, Math.round(j * HOP * RATE)), run = [];
    if (b - a > RATE * 0.02) {
      const p0 = RATE / f0[i]; let e = a; for (let k = a; k < Math.min(b, a + p0 * 1.2); k++) if (x[k] > x[e]) e = k;
      run.push(e);
      for (;;) {
        const p = RATE / (at(e) || f0[i]), h = Math.round(p * 0.5); let best = -2, to = 0;
        for (let c = Math.round(e + p * 0.8); c <= e + p * 1.2; c++) { if (c + h >= x.length) break; let s = 0, n = 0, m = 0; for (let k = -h; k < h; k += 2) { const u = x[e + k] || 0, v = x[c + k] || 0; s += u * v; n += u * u; m += v * v; } const q = s / Math.sqrt(n * m + 1e-9) - Math.abs(c - e - p) / p * 0.15; if (q > best) { best = q; to = c; } }
        if (!to || to > b) break;
        run.push(to); e = to;
      }
    }
    if (run.length > 2) out.push(run);
    i = j;
  }
  return out;
}

// ---------------------------------------------------------------- words
const VOWEL = /[aeiou]/i, LETTER = /[a-z‘’]/i;
/** Every 5 ms: how loud it is, and how suddenly the sound of a vowel comes up (12 bands from 250 to 4200 Hz). */
function onsets(x16) {
  const n = Math.floor(x16.length / 80), bands = Array.from({ length: 12 }, (_, i) => 250 * (4200 / 250) ** (i / 11)), loud = new Float32Array(n), lv = bands.map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < 80; j++) s += (x16[i * 80 + j] || 0) ** 2; loud[i] = 10 * Math.log10(s / 80 + 1e-9); }
  bands.forEach((f, q) => { // one resonator per band, its strength smoothed over 10 ms
    const r = Math.exp((-Math.PI * f * 0.28) / 16000), c = 2 * r * Math.cos((2 * Math.PI * f) / 16000); let a = 0, b = 0;
    for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < 80; j++) { const y = (x16[i * 80 + j] || 0) * (1 - r) + c * a - r * r * b; b = a; a = y; s += y * y; } lv[q][i] = Math.log(s / 80 + 3e-8); }
  });
  const up = new Float32Array(n); for (let i = 4; i < n - 4; i++) { let u = 0; for (const l of lv) u += Math.max(0, l[i] + l[i + 1] + l[i + 2] - l[i - 1] - l[i - 2] - l[i - 3]) / 3; up[i] = u / 12; }
  return { loud, up };
}
/** Where the vowel of every syllable starts in the take, and where a line ends (seconds). The letters come back with times that are only good to a tenth of a second. */
function syllables(lines, al, x16) {
  const ch = al.characters, t0 = al.character_start_times_seconds, t1 = al.character_end_times_seconds, { loud, up } = onsets(x16), n = up.length, top = [...loud].sort((p, q) => q - p)[Math.floor(n * 0.1)]; let k = ch.lastIndexOf(']') + 1;
  const all = lines.map((q) => q.s.split(/[-\s]+/).map((syl) => {
    const s = [...syl].filter((c) => LETTER.test(c)), at = [];
    for (const c of s) { while (k < ch.length && !LETTER.test(ch[k])) k++; if (ch[k]?.toLowerCase() !== c.toLowerCase()) throw new Error(`"${syl}": ${ch[k]} where ${c} should be`); at.push(k++); }
    const v = s.findIndex((c) => VOWEL.test(c));
    return { syl, start: t0[at[0]], v0: t0[at[v]], end: t1[at.at(-1)], hard: v > 0 };
  }));
  // the best row of beginnings: sudden, near the time that came back, and not too close to each other
  const flat = all.flat(), W = 22; let prev = null; const back = [];
  for (const y of flat) {
    const c = Math.round(y.v0 / HOP), row = Array.from({ length: 2 * W + 1 }, (_, i) => { const at = c + i - W, own = (up[at] || 0) * (y.hard ? 1 : 0.6) - ((i - W) / 11) ** 2 * 0.35; return { at, v: at > 3 && at < n ? own : -9, from: -1 }; });
    if (prev) for (const r of row) { let best = -1e9, from = -1; prev.forEach((p, i) => { const gap = r.at - p.at, v = p.v - (gap < 16 ? 3 : gap < 22 ? 0.6 : 0); if (v > best) { best = v; from = i; } }); r.v += best; r.from = from; }
    back.push(row); prev = row;
  }
  let i = prev.reduce((b, r, j) => (r.v > prev[b].v ? j : b), 0);
  for (let q = flat.length - 1; q >= 0; q--) { flat[q].v0 = back[q][i].at * HOP; i = back[q][i].from; }
  for (const [l, s] of all.entries()) { // a line ends when nothing is heard any more
    const y = s.at(-1), stop = all[l + 1] ? all[l + 1][0].v0 - 0.12 : n * HOP; let e = Math.round(Math.max(y.v0 + 0.12, y.end - 0.1) / HOP); while (e < stop / HOP && loud[e] > top - 26) e++;
    y.end = e * HOP;
  }
  // silence inside a line is left out
  const quiet = (a, b) => { let best = null, from = -1; for (let q = Math.round(a / HOP); q <= Math.round(b / HOP); q++) { const z = q < b / HOP && loud[q] < top - 34; if (z && from < 0) from = q; if (!z && from >= 0) { if (q - from > 12 && (!best || q - from > best[1] - best[0])) best = [from, q]; from = -1; } } return best && [best[0] * HOP + 0.02, best[1] * HOP - 0.02]; };
  return all.map((s) => ({ s, gaps: s.map((y, j) => (s[j + 1] ? quiet(y.v0, s[j + 1].v0) : null)), first: Math.max(0.03, Math.min(0.17, s[0].v0 - Math.max(0, s[0].start - 0.06))) }));
}

// ---------------------------------------------------------------- the tune
const hz = (song, root, step) => root * 2 ** (song.scale[((step % 7) + 7) % 7] / 12 + Math.floor(step / 7));
const smooth = (a) => (a <= 0 ? 0 : a >= 1 ? 1 : a * a * (3 - 2 * a));
/** what is taken from the take at which moment, and how high it is sung */
function plan(song, root, lines, syl, from, shift = 0) {
  const map = [], notes = []; let t = from;
  lines.forEach((q, l) => {
    const { s, gaps, first } = syl[l], T = []; let u = t; for (const r of song.rhythm) { T.push(u); u += r * song.unit; } T.push(u);
    map.push([T[0] - first, T[0], s[0].v0 - first, s[0].v0]); // the consonant before the first note
    s.forEach((y, i) => {
      const last = i === s.length - 1, D = (T[i + 1] - T[i]) * (last ? 0.88 : 1), to = last ? y.end : s[i + 1].v0, gap = gaps[i], own = to - y.v0 - (gap ? gap[1] - gap[0] : 0);
      // longer: only the vowel is drawn out. Shorter: the vowel gives way first, then everything
      const vow = Math.min(0.22, own * 0.45), rest = own - vow, V = D >= own ? D - rest : Math.max(vow * 0.7, D - rest), k = (D - V) / rest;
      let a = T[i]; const put = (len, s0, s1) => { if (len > 0.001 && s1 > s0) { map.push([a, a + len, s0, s1]); a += len; } };
      const cut = (s0, s1, r) => { if (gap && gap[0] >= s0 && gap[1] <= s1) { put((gap[0] - s0) * r, s0, gap[0]); put((s1 - gap[1]) * r, gap[1], s1); } else put((s1 - s0) * r, s0, s1); };
      put(V, y.v0, y.v0 + vow); cut(y.v0 + vow, to, k);
      notes.push({ t: T[i], len: T[i + 1] - T[i], step: q.n[i] + shift, last });
    });
    t = u;
  });
  const cents = (t) => {
    let i = notes.findIndex((n) => n.t > t); i = i < 0 ? notes.length - 1 : Math.max(0, i - 1);
    const n = notes[i], p = notes[i - 1], x = notes[i + 1], C = (s) => 1200 * Math.log2(hz(song, root, s)), into = t - n.t; let c = C(n.step);
    if (p && into < 0.04) c = C(p.step) + (c - C(p.step)) * smooth((into + 0.04) / 0.08);
    if (x && x.t - t < 0.04) c = C(n.step) + (C(x.step) - C(n.step)) * smooth((t - x.t + 0.04) / 0.08);
    // the little turn over the neighbour on the last note of a line, as singers here do it
    if (n.last && n.len > 0.4) c += (C(n.step + 1) - C(n.step)) * Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (into - 0.11) / 0.1)))) ** 2;
    if (n.len > 0.3) c += 32 * smooth((into - 0.2) / 0.18) * Math.sin(2 * Math.PI * 5.6 * t);
    return c;
  };
  return { map, notes, cents, end: t };
}
function sung(x, f0, pl, len) {
  const N = Math.ceil(len * RATE), out = new Float32Array(N), sum = new Float32Array(N), runs = marks(x, f0), all = runs.flat();
  const f = (s) => f0[Math.round(s / HOP)] || 0;
  // the singer's own pitch without its fast movement, so that a little of that movement stays
  const slow = f0.map((v, i) => { if (!v) return 0; let a = 0, n = 0; for (let k = -12; k <= 12; k++) if (f0[i + k]) { a += Math.log2(f0[i + k]); n++; } return 2 ** (a / n); });
  const grain = (to, c, half) => { for (let i = -half; i < half; i++) { const o = to + i, s = c + i; if (o < 0 || o >= N || s < 0 || s >= x.length) continue; const w = 0.5 + 0.5 * Math.cos((Math.PI * i) / half); out[o] += x[s] * w; sum[o] += w; } };
  let k = 0;
  for (const [a, b, s0, s1] of pl.map) {
    let t = a;
    while (t < b) {
      const s = s0 + ((s1 - s0) * (t - a)) / (b - a), v = f(s), o = Math.round((t + LEAD) * RATE);
      if (v) {
        const q = Math.round(s * RATE); while (k > 0 && all[k] > q) k--; while (k < all.length - 1 && Math.abs(all[k + 1] - q) <= Math.abs(all[k] - q)) k++;
        const own = slow[Math.round(s / HOP)], wob = own ? Math.max(-45, Math.min(45, 1200 * Math.log2(v / own))) * 0.3 : 0, hzT = 2 ** ((pl.cents(t) + wob) / 1200);
        if (Math.abs(all[k] - q) < RATE / v * 1.5) grain(o, all[k], Math.round(RATE / v)); else grain(o, q, Math.round(RATE / v));
        t += 1 / hzT;
      } else { grain(o, Math.round(s * RATE), 220); t += 0.0045; }
    }
  }
  for (let i = 0; i < N; i++) out[i] /= Math.max(sum[i], 0.5);
  return out;
}

// ---------------------------------------------------------------- takes
const KEY = fs.readFileSync(path.join(os.homedir(), '.elevenlabs/key'), 'utf8').trim(), AZ = path.join(os.homedir(), '.azure-speech');
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
async function take(name, voice, tag, lines, seed) {
  const f = path.join(KEEP, name); if (fs.existsSync(f + '.json')) return f;
  const text = `${tag} ` + lines.map((q) => `♪ ${q.s.replaceAll('-', '')} ♪`).join('\n');
  for (let k = 0; ; k++) {
    const r = await fetch('https://api.elevenlabs.io/v1/text-to-dialogue/with-timestamps?output_format=mp3_44100_128', { method: 'POST', headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ inputs: [{ text, voice_id: voice }], model_id: 'eleven_v4', language_code: 'uz', settings: { stability: 0.35 }, seed }) }).catch(() => null);
    if (r?.ok) { const j = await r.json(); fs.writeFileSync(f + '.mp3', Buffer.from(j.audio_base64, 'base64')); fs.writeFileSync(f + '.json', JSON.stringify(j.alignment)); return f; }
    if ((r && ![429, 500, 502, 503].includes(r.status)) || k > 6) throw new Error(`ElevenLabs: HTTP ${r?.status}`);
    await wait(2 + 2 * k);
  }
}
const plain = (s) => s.toLowerCase().replace(/[‘’ʻ'`]/g, '').replace(/[^a-z0-9]/g, '');
function like(a, b) { a = plain(a); b = plain(b); if (!a || !b) return 0; let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return 1 - p[b.length] / Math.max(a.length, b.length); }
/** what a speech recogniser understands (only when a key of Azure Speech is there) */
async function heard(f) {
  if (!fs.existsSync(path.join(AZ, 'key'))) return null;
  const [k, r] = ['key', 'region'].map((n) => fs.readFileSync(path.join(AZ, n), 'utf8').trim()), body = ff(['-i', f], '-ar', '16000', '-ac', '1', '-f', 'wav', '-');
  for (let i = 0; i < 5; i++) { try { const q = await fetch(`https://${r}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=uz-UZ&format=simple`, { method: 'POST', body, headers: { 'Ocp-Apim-Subscription-Key': k, 'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000' }, signal: AbortSignal.timeout(40000) }); if (q.ok) return (await q.json()).DisplayText ?? ''; } catch { /* again */ } await wait(1 + i); }
  return '';
}
const med = (a) => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1] || 0; };

async function record(id) {
  const [sid, who] = id.split('.'), set = SETS[id], song = SONGS[sid], root = set.high ? song.high : song.root, voice = CAST[who][0], bar = song.rhythm.reduce((a, b) => a + b, 0) * song.unit;
  const jobs = set.parts.flatMap(([part, ...tags]) => Array.from({ length: TAKES }, (_, i) => ({ part, name: `${id}.${part}.${i}`, tag: tags[i % tags.length], seed: 21 + i * 5 }))), takes = [];
  await Promise.all([0, 1, 2].map(async () => { for (let j; (j = jobs.shift()); ) takes.push({ ...j, f: await take(j.name, voice, j.tag, song[j.part], j.seed) }); }));
  let from = 0; const layers = [], total = set.parts.length * 4 * bar + LEAD + 0.6;
  for (const [part] of set.parts) {
    const lines = song[part], want = med(lines.flatMap((q) => q.n.map((n) => hz(song, root, n)))), words = lines.map((q) => q.s.replaceAll('-', '')).join(' '), good = [];
    for (const t of takes.filter((q) => q.part === part)) {
      const x16 = pcm(t.f + '.mp3', 16000), f0 = track(x16), al = JSON.parse(fs.readFileSync(t.f + '.json', 'utf8')); let syl;
      try { syl = syllables(lines, al, x16); } catch (e) { console.log(t.name, String(e.message)); continue; }
      const own = med(f0.filter((v) => v)), y = sung(pcm(t.f + '.mp3'), f0, plan(song, root, lines, syl, 0), 4 * bar + LEAD + 0.3), raw = path.join(KEEP, `${t.name}.f32`); fs.writeFileSync(raw, Buffer.from(y.buffer));
      const wav = path.join(KEEP, `${t.name}.sung.mp3`); ff(['-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', raw], '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', String(RATE), wav); fs.unlinkSync(raw);
      good.push({ ...t, syl, f0, own, words });
    }
    await Promise.all(good.map(async (g) => { g.r = like(words, (await heard(path.join(KEEP, `${g.name}.sung.mp3`))) ?? words); g.mark = g.r - Math.max(0, Math.abs(Math.log2(want / g.own)) - 0.3) * 0.3; }));
    good.sort((a, b) => b.mark - a.mark);
    console.log(id, part, `should lie at ${want.toFixed(0)} Hz:`, good.map((g) => `${g.name.split('.').at(-1)}: ${g.own.toFixed(0)} Hz, understood ${g.r.toFixed(2)}`).join(' | '));
    const lead = good[0], second = good[1];
    layers.push([sung(pcm(lead.f + '.mp3'), lead.f0, plan(song, root, lines, lead.syl, from), total), 1]);
    if (part === 'chorus' && second) layers.push([sung(pcm(second.f + '.mp3'), second.f0, plan(song, root, lines, second.syl, from + 0.012), total), 0.3]);
    from += 4 * bar;
  }
  const mix = new Float32Array(Math.ceil(total * RATE)); for (const [y, g] of layers) for (let i = 0; i < mix.length; i++) mix[i] += (y[i] || 0) * g;
  const out = path.join(ROOT, 'src/talk/voice', `song.${id}.mp3`), raw = path.join(KEEP, `${id}.f32`); fs.writeFileSync(raw, Buffer.from(mix.buffer));
  // evens out loud and soft, takes away the rumble, and puts the singer into a hall
  ff(['-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', raw], '-af', 'highpass=f=90,acompressor=threshold=-22dB:ratio=3:attack=8:release=120:makeup=2,equalizer=f=3200:t=q:w=1:g=2,aecho=0.9:0.5:43|71|113:0.16|0.11|0.07,loudnorm=I=-15:TP=-1.5:LRA=7', '-ar', String(RATE), '-b:a', '96k', out);
  const s16 = pcm(out, 16000), f0 = track(s16), miss = [];
  let at = 0; for (const [part] of set.parts) for (const q of song[part]) { let u = at; q.n.forEach((n, i) => { const len = song.rhythm[i] * song.unit, a = Math.round((LEAD + u + len * 0.3) / HOP), b = Math.round((LEAD + u + len * 0.5) / HOP), v = med(f0.slice(a, b).filter((z) => z)); if (v) miss.push(Math.abs(1200 * Math.log2(v / hz(song, root, n)))); u += len; }); at += bar; }
  const got = await heard(out), said = set.parts.flatMap(([p]) => song[p].map((q) => q.s.replaceAll('-', ''))).join(' ');
  console.log(`${id}: ${(s16.length / 16000).toFixed(1)} s, ${miss.length} notes checked, half of them within ${med(miss).toFixed(0)} cents, ${miss.filter((m) => m > 60).length} off; understood ${like(said, got ?? said).toFixed(2)}: ${got}`);
}

fs.mkdirSync(KEEP, { recursive: true });
for (const id of args.length ? args : Object.keys(SETS).filter((k) => !fs.existsSync(path.join(ROOT, 'src/talk/voice', `song.${k}.mp3`)))) await record(id);
