// Test bench for the film before the story: plays it faster than life and puts a picture of every moment on contact sheets.
// Only used from the console of the dev server: (await import('/src/lab/filmtest.ts')).roll().
import type { Game } from '../courier/game';
import { Film } from '../story/film';
import { send, snap, wide } from './film';

const nap = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** `every` seconds a picture, `per` of them in a row, a new sheet after `rows`; only between `from` and `to`. */
export async function roll(o: { every?: number; per?: number; rows?: number; from?: number; to?: number; name?: string; w?: number } = {}): Promise<string[]> {
  const { every = 1, per = 6, rows = 7, from = 0, to = 999, name = 'film' } = o, g = (window as unknown as { __sim: { g: Game } }).__sim.g, log: string[] = [];
  wide(o.w ?? 230);
  const step = g.step.bind(g), draw = g.draw.bind(g), film = new Film(g), at = film as unknown as { t: number; done: boolean };
  g.step = () => undefined; g.draw = () => undefined;
  let over = false, next = from, sheet = 0, n = 0, slow = 0;
  void film.play().then(() => { over = true; }, (e: Error) => { over = true; log.push(String(e.stack)); });
  while (!over && at.t < to) {
    const a = performance.now();
    step(1 / 20);
    if (at.t >= next && !over) {
      const words = [...document.querySelectorAll('.talk.cine:not([hidden]) .talk-text, .film-title:not([hidden]) b')].map((e) => e.textContent).join(' ');
      snap(at.t.toFixed(1) + ' ' + words, draw); next += every;
      if (++n >= per * rows) { await send(`${name}${sheet++}.webp`, per); n = 0; }
    }
    slow = Math.max(slow, performance.now() - a);
    await nap(0);
  }
  if (n) await send(`${name}${sheet++}.webp`, per);
  log.push('length ' + at.t.toFixed(1), 'slowest step ' + slow.toFixed(0) + ' ms', 'sheets ' + sheet);
  if (!over) film.close();
  g.step = step; g.draw = draw;
  return log;
}

/** In the story: goes on to second `to` of the film that is running, and holds it there until `go()`. */
export async function hold(to: number): Promise<string> {
  const w = window as unknown as { __st?: { g: Game; reel: unknown }; __hold?: () => void }, g = w.__st!.g, film = w.__st!.reel as { t: number } | null;
  if (!film) return 'no film';
  w.__hold?.();
  const step = g.step.bind(g);
  g.step = () => undefined;
  while (film.t < to && w.__st!.reel === film) { step(1 / 30); await nap(0); }
  w.__hold = () => { g.step = step; w.__hold = undefined; };
  return film.t.toFixed(1) + ' ' + [...document.querySelectorAll('.talk.cine:not([hidden]) .talk-text, .film-title:not([hidden]) b')].map((e) => e.textContent).join(' ');
}
