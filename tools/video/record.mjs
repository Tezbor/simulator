// Films scenes of the games for a video: every scene of scenes.mjs becomes one clip with the game's own sound.
//   PLAYWRIGHT=<path to a playwright package> node tools/video/record.mjs <out dir> <scene> [scene…]
// REEL=1: upright, 1080 × 1920, for short videos on a phone; the words are left to the captions. NOPICK=1: without the answers to choose from. BASE: where the dev server is.
// Needs the dev server (port 5183), ffmpeg and Chrome. Nothing is heard while it films. FAST=1: every fifth
// picture only, small, to see whether a scene does what it should.
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SCENES } from './scenes.mjs';

const [dir, ...names] = process.argv.slice(2);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT);
const REEL = !!process.env.REEL, BASE = process.env.BASE ?? 'http://localhost:5183';
const FAST = !!process.env.FAST, FPS = 30, MS = 1000 / FPS;
const out = resolve(dir);
mkdirSync(out, { recursive: true });
const inPage = readFileSync(join(import.meta.dirname, 'page.js'), 'utf8');

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio', '--force-color-profile=srgb'] });

async function film(name) {
  const s = SCENES[name], phone = s.view === 'phone' || REEL || !!process.env.PHONE;
  const view = REEL ? { width: 432, height: 768 } : phone ? { width: 390, height: 844 } : { width: 1280, height: 720 };
  const dpr = REEL ? (FAST ? 0.75 : +(process.env.DPR ?? 2.5)) : FAST ? (phone ? 0.75 : 0.625) : phone ? 2 : 1.5;
  const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: dpr, hasTouch: phone, isMobile: phone, locale: 'en-GB' });
  const page = await ctx.newPage(), errors = [], t0 = Date.now();
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
  await page.addInitScript(([sec, seed]) => { window.__recMax = sec; window.__seed = seed; }, [s.max ?? 150, +(process.env.SEED ?? s.seed ?? 7)]);
  // a film goes to places where somebody may own the recordings of the archive: there the game plays its own tunes. TAPES=1: the recordings
  let held = 0;
  if (!process.env.TAPES) await page.route(/music\.\w+\.mp3(?!.*import)/, (r) => { held++; return r.abort(); });
  await page.addInitScript(inPage);
  if (s.friends) { await page.addInitScript((f) => { window.__friends = f; }, s.friends); await page.addInitScript(readFileSync(join(import.meta.dirname, 'friends.js'), 'utf8')); }
  await page.addInitScript(([k, patch]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(patch)); }, ['tezbor.simulator.v1', save(s)]);
  const cdp = await ctx.newCDPSession(page);
  // the window of a browser without a screen is smaller than the page is told: this makes both the same
  const fit = () => cdp.send('Emulation.setDeviceMetricsOverride', { ...view, deviceScaleFactor: dpr, mobile: phone, screenWidth: view.width, screenHeight: view.height });
  await fit();
  await page.goto(BASE + '/?film=' + name + '#/' + (s.route ?? 'kuryer'));
  await fit();
  await page.addStyleTag({ content: '.toasts:empty{display:none} vite-error-overlay{display:none}' + (REEL ? '.ctl,.hud .controls,.controls,.hud-tip,.tip,.talk-box,.scene-skip,.toasts,.hud-hint{opacity:0!important} .talk>button:not(.talk-opt){display:none!important} .talk{padding-bottom:150px!important}' + (process.env.NOPICK ? '.talk-opts{opacity:0!important}' : '') : '') + (s.css ?? '') });

  // getting there: time passes, nothing is filmed
  const pass = async (sec) => { for (let i = 0; i < sec * FPS; i++) await page.evaluate((ms) => window.__rec.pass(ms), MS); };
  const work = async (f, arg) => {
    await page.evaluate(([code, a]) => { window.__job = { done: false }; (0, eval)('(' + code + ')')(a).then((v) => { window.__job = { done: true, v }; }, (e) => { window.__job = { done: true, bad: String(e.stack ?? e) }; }); }, [f.toString(), arg ?? null]);
    for (let i = 0; i < 6000; i++) {
      const j = await page.evaluate(async (ms) => { await window.__rec.pass(ms); return window.__job; }, MS);
      if (j.done) { if (j.bad) throw new Error(name + ': ' + j.bad); return j.v; }
    }
    throw new Error(name + ': never ready');
  };
  await page.evaluate(() => window.__rec.begin());
  await pass(1);
  if (s.setup) await work(s.setup, s.arg);
  await pass(s.calm ?? 0.5);

  const seen = await page.evaluate(() => innerWidth + ' x ' + innerHeight);
  if (seen !== view.width + ' x ' + view.height) throw new Error('the page is ' + seen);
  const silent = join(out, name + '.v.mp4');
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FAST ? FPS / 5 : FPS), '-i', 'pipe:0', '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', FAST ? '26' : '15', '-pix_fmt', 'yuv420p', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
  let n = 0;
  const marks = {}, words = [], said = [], cuts = [];
  const clock = () => page.evaluate(() => window.__rec.sec());
  const rec = {
    page, marks,
    get t() { return n / FPS; },
    mark(id) { marks[id] = +(n / FPS).toFixed(2); },
    ev: (f, a) => page.evaluate(f, a),
    /** Time goes on, but not in the film. */
    off: async (f, a) => { const v = await (typeof f === 'number' ? pass(f) : work(f, a)); return v; },
    /** Films `sec` seconds, or until `stop` (code run in the page after every picture) says so. */
    async frames(sec, stop) {
      const t0 = await clock(), last = cuts.at(-1);
      if (!last || Math.abs(last[1] - t0) > 0.001) cuts.push([t0, t0]);
      const cut = cuts.at(-1);
      for (let i = 0; i < Math.round(sec * FPS); i++) {
        const [end, line, who, text] = await page.evaluate(async ([ms, code]) => {
          await window.__rec.pass(ms);
          const el = [...document.querySelectorAll('.talk, .bubble')].find((e) => !e.hidden && e.querySelector('.talk-text, .bubble-text')?.textContent);
          return [code ? !!(await (0, eval)('(' + code + ')')()) : false, el ? el.textContent.trim().slice(0, 160) : '', el?.querySelector('.talk-who')?.textContent ?? '', el?.querySelector('.talk-text, .bubble-text')?.textContent ?? ''];
        }, [MS, stop ? stop.toString() : '']);
        if (line && line !== words.at(-1)?.[1]) words.push([+(n / FPS).toFixed(1), line]);
        if (text) { const l = said.at(-1), now = +(n / FPS).toFixed(2); if (l && l.text === text && now - l.end < 0.2) l.end = now; else said.push({ at: now, end: now, who, text }); }
        if (!FAST || n % 5 === 0) {
          const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93, optimizeForSpeed: true });
          if (!ff.stdin.write(Buffer.from(shot.data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
        }
        n++; cut[1] += MS / 1000;
        if (end) return true;
      }
      return false;
    },
  };
  let bad = null;
  try { await s.play(rec); } catch (e) { bad = String(e.stack ?? e).slice(0, 700); }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  const pcm = join(out, name + '.pcm');
  writeFileSync(pcm, Buffer.from(await page.evaluate((sec) => window.__rec.end(sec), cuts), 'base64'));
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', silent, '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', pcm, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', join(out, name + '.mp4')]);
  rmSync(pcm); rmSync(silent);
  writeFileSync(join(out, name + '.json'), JSON.stringify({ sec: n / FPS, marks, words, said }, null, 1));
  if (rec.log) console.log(JSON.stringify(rec.log).slice(0, 1500));
  console.log(name, (n / FPS).toFixed(1) + ' s of film in', Math.round((Date.now() - t0) / 1000) + ' s', JSON.stringify(marks), held ? held + ' recording(s) held back' : '', ...errors.slice(0, 2), bad ?? '');
  await ctx.close();
}

const MEDALS = ['first', 'p10', 'p50', 'p100', 'ontime', 'rel', 'clean', 'clean5', 'signal', 'km100', 'shift200', 'earn', 'family', 'family1m', 'kind', 'peace', 'sticker', 'cars3', 'top', 'streak3', 'streak7', 'goals', 'goals7', 'sights'];
/** A player who has got somewhere: money, a car and no hints for beginners. */
function save(s) {
  return {
    v: 3, lang: 'uz', nick: 'Qudrat', named: true, settings: { sound: true, voice: true, subs: s.subs ?? true, slow: 0, steer: 'buttons', vibrate: false, quality: 'high' },
    ...s.save,
    courier: { money: 4_250_000, tutorialDone: true, achievements: MEDALS, chosen: true, reliability: 96, delivered: 214, walks: 9, sticker: true, logo: 'fargo', plate: '01 777 UZZ', plates: ['01 777 UZZ'], car: s.car ?? 'spark', cars: [s.car ?? 'spark'], fuel: 0.9, ...s.courier },
  };
}

await Promise.all(names.map((k) => film(k).catch((e) => console.log(k, 'FAILED', String(e.stack ?? e).slice(0, 600)))));
await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 4000))]);
process.exit(0); // Chrome does not always let go
