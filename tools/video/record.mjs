// Records a demo video of a game: a robot plays, captions explain in Uzbek. Every frame is drawn on a
// clock of our own, so the video is smooth however slow the computer is; sounds are mixed in after.
//   PLAYWRIGHT=<path to a playwright package> node tools/video/record.mjs kuryer|depo <out dir>
// Needs the dev server (port 5183), ffmpeg and Chrome.
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [game, dir] = process.argv.slice(2);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT);
const FPS = 24, W = 400, H = 711;
const out = resolve(dir);
mkdirSync(out, { recursive: true });
const { SCENES } = await import('./scenes.mjs');
const scene = SCENES[game];

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=metal', '--enable-gpu', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => {
  // which recording starts when
  const url = new WeakMap(), name = new WeakMap();
  window.__sounds = [];
  const f = window.fetch;
  window.fetch = async (u, ...a) => { const r = await f(u, ...a); const s = String(u?.url ?? u); if (s.includes('.mp3')) { const ab = r.arrayBuffer.bind(r); r.arrayBuffer = async () => { const b = await ab(); url.set(b, s); return b; }; } return r; };
  const d = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = async function (b, ...a) { const s = url.get(b); const r = await d.call(this, b, ...a); if (s) name.set(r, s); return r; };
  const st = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (at = 0, ...a) { const n = this.buffer && name.get(this.buffer); if (n) window.__sounds.push({ t: window.__frame ?? 0, off: Math.max(0, at - this.context.currentTime), url: n, rate: this.playbackRate.value }); return st.call(this, at, ...a); };
});
await page.clock.install({ time: new Date('2026-12-24T09:00:00') });
await page.goto('http://localhost:5183/?lang=uz#/' + game);
await page.addStyleTag({ content: `*,*::before,*::after{animation-duration:.001s!important;transition-duration:.001s!important}
  .stick,.stick-zone{opacity:.55}
  #cap{position:fixed;left:14px;right:14px;bottom:${scene.bottom}px;z-index:999;padding:12px 16px;border-radius:14px;background:rgba(18,18,18,.88);color:#fff;font:700 18px/1.3 'Inter Variable',sans-serif;text-align:center}
  #cap:empty{display:none} #card{position:fixed;inset:0;z-index:1000;background:${scene.color};color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:30px;font:600 21px/1.35 'Inter Variable',sans-serif} #card b{font:800 38px/1.1 'Montserrat Variable',sans-serif;margin-bottom:14px}` });
await page.evaluate(() => { for (const id of ['cap']) { const e = document.createElement('div'); e.id = id; document.body.append(e); } });
for (let i = 0; i < 40; i++) { await page.clock.runFor(50); await page.waitForTimeout(20); }

const silent = join(out, game + '-silent.mp4');
const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', 'pipe:0', '-vf', 'scale=720:1280:flags=lanczos', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
const cdp = await page.context().newCDPSession(page);
let n = 0;
const said = [];
const rec = {
  page,
  get t() { return n / FPS; },
  async frames(sec, every) {
    for (let i = 0; i < Math.round(sec * FPS); i++) {
      await page.evaluate((k) => { window.__frame = k; }, n);
      if (every && (await page.evaluate(`(${every})(${1 / FPS})`))) return true;
      await page.clock.runFor(n % 3 === 2 ? 42 : 41.5 | 0);
      if (process.env.DRY) { n++; if (n % 48 === 0 && scene.state) console.log((n / FPS).toFixed(0), await page.evaluate(scene.state)); continue; } // a rehearsal: no pictures
      const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
      if (!ff.stdin.write(Buffer.from(shot.data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
      n++;
      if (n % 120 === 0) console.error("frame", n);
    }
    return false;
  },
  async cap(id, text) { await page.evaluate((x) => { document.getElementById('cap').textContent = x; }, text); if (id) said.push({ t: n / FPS, id }); },
  async card(title, text) { await page.evaluate(([a, b]) => { document.getElementById('card')?.remove(); if (!a) return; const e = document.createElement('div'); e.id = 'card'; const s = document.createElement('b'); s.textContent = a; e.append(s, b); document.body.append(e); }, [title, text]); },
};
console.error("play");
await scene.play(rec);
if (process.env.DRY) process.exit(0);
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
const sounds = await page.evaluate(() => window.__sounds);
await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 4000))]);

// ---- the sound: the game's voices, then the narrator over them
const root = resolve(import.meta.dirname, '../..');
const ins = [], fl = [];
const add = (file, t, vol, rate = 1) => { const i = ins.length / 2 + 1; ins.push('-i', file); fl.push(`[${i}:a]aresample=48000,asetrate=${Math.round(48000 * rate)},aresample=48000,volume=${vol},adelay=${Math.round(t * 1000)}:all=1[a${i}]`); };
for (const s of sounds) { const p = decodeURIComponent(new URL(s.url, 'http://localhost').pathname); add(p.startsWith('/@fs') ? p.slice(4) : join(root, p), s.t / FPS + s.off, said.some((x) => Math.abs(x.t - s.t / FPS) < 2.5) ? 0.35 : 0.9, s.rate); }
for (const s of said) add(join(out, 'say', s.id + '.mp3'), s.t + 0.15, 1.2);
writeFileSync(join(out, game + '.json'), JSON.stringify({ frames: n, errors, said, sounds: sounds.length }, null, 1));
const mp4 = join(out, `${scene.file}.mp4`);
execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', silent, ...ins, '-filter_complex', `${fl.join(';')};${fl.map((_, i) => `[a${i + 1}]`).join('')}amix=inputs=${fl.length}:normalize=0,alimiter=limit=0.9,apad[a]`, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart', mp4]);
console.log(mp4, (n / FPS).toFixed(1) + ' s', sounds.length + ' voices', errors.slice(0, 3));
process.exit(0); // Chrome does not always let go
