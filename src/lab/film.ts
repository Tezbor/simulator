// Test bench: plays a conversation at speed and puts one picture of every line on a contact sheet,
// which goes to a small receiver on this machine. Only used from the console of the dev server.
import type { Game } from '../courier/game';

const game = (): Game => (window as unknown as { __sim: { g: Game } }).__sim.g;
const nap = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
let shots: [string, HTMLCanvasElement][] = [];
let W = 230;
/** How wide one picture on the sheet is. */
export const wide = (px: number): void => { W = px; };

export function snap(name: string, draw: () => void = () => game().draw(), cv: HTMLCanvasElement = game().world.renderer.domElement): void {
  draw();
  const c = document.createElement('canvas');
  c.width = W; c.height = Math.round((W * cv.height) / cv.width);
  c.getContext('2d')!.drawImage(cv, 0, 0, c.width, c.height);
  shots.push([name, c]);
}
export async function send(file: string, per = 7): Promise<number> {
  const n = shots.length, sheet = document.createElement('canvas'), H = shots[0]?.[1].height ?? 1;
  sheet.width = W * Math.min(per, n); sheet.height = Math.ceil(n / per) * H;
  const x = sheet.getContext('2d')!;
  shots.forEach(([t, c], i) => { x.drawImage(c, (i % per) * W, Math.floor(i / per) * H); x.fillStyle = '#000a'; x.fillRect((i % per) * W, Math.floor(i / per) * H, W, 20); x.fillStyle = '#ff0'; x.font = '13px sans-serif'; x.fillText(t.slice(0, 32), (i % per) * W + 5, Math.floor(i / per) * H + 15); });
  shots = [];
  const b = await new Promise<Blob | null>((r) => sheet.toBlob(r, 'image/webp', 0.82));
  if (b) await fetch('http://127.0.0.1:5999/' + file, { method: 'POST', mode: 'no-cors', body: new Blob([b], { type: 'text/plain' }) });
  return n;
}
/** Every line that is said until `stop` says so: a picture `at` ms after its start, then on to the next. */
export async function lines(stop: () => boolean, maxMs = 25000, at = 700, picks: (opts: string[]) => number = () => 0): Promise<string[]> {
  const t0 = performance.now(), log: string[] = [];
  let last = '';
  while (performance.now() - t0 < maxMs && !stop()) {
    const el = [...document.querySelectorAll<HTMLElement>('.talk')].find((e) => !e.hidden && e.querySelector('.talk-text')?.textContent);
    const tx = el?.querySelector('.talk-text')?.textContent ?? '', opts = [...(el?.querySelectorAll<HTMLElement>('.talk-opt') ?? [])];
    if (opts.length) { await nap(300); opts[picks(opts.map((o) => o.textContent ?? ''))]?.click(); } else if (el && tx !== last) { last = tx; log.push(tx); await nap(at); snap(tx); el.click(); }
    await nap(50);
  }
  return log;
}

/** One good picture: the middle of the view in the wanted shape, w × h, straight to the receiver. */
export async function photo(file: string, w: number, h: number, o: { draw?: () => void; cv?: HTMLCanvasElement; ox?: number; oy?: number; zoom?: number; over?: (x: CanvasRenderingContext2D, w: number, h: number) => void } = {}): Promise<number> {
  const cv = o.cv ?? game().world.renderer.domElement;
  (o.draw ?? (() => game().draw()))();
  const c = document.createElement('canvas'), k = Math.min(cv.width / w, cv.height / h) / (o.zoom ?? 1), sw = w * k, sh = h * k;
  c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  x.imageSmoothingQuality = 'high';
  x.drawImage(cv, (cv.width - sw) / 2 + (o.ox ?? 0) * cv.width, (cv.height - sh) / 2 + (o.oy ?? 0) * cv.height, sw, sh, 0, 0, w, h);
  o.over?.(x, w, h);
  const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.84));
  if (b) await fetch('http://127.0.0.1:5999/' + file, { method: 'POST', mode: 'no-cors', body: new Blob([b], { type: 'text/plain' }) });
  return b?.size ?? 0;
}
