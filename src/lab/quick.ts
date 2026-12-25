// Test bench: starts a shift at once and steps it by hand, faster than life. Only used from the console of the dev server.
import type { Game } from '../courier/game';

interface Bench { __sim: { g: Game; run(sec: number, dt?: number): void }; __said: string[]; __run: typeof run; __g: Game }
const w = window as unknown as Bench;
const nap = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Opens the shift; with `hand` the clock only moves in `run`. */
export async function go(hand = true): Promise<Game> {
  for (let i = 0; i < 120 && !w.__sim?.g; i++) await nap(250);
  const g = w.__sim.g;
  await g.warm;
  await nap(300);
  document.querySelector<HTMLElement>('.g-panel .btn-primary')?.click();
  await nap(900);
  for (const b of document.querySelectorAll<HTMLElement>('.sheet .btn-primary')) b.click();
  await nap(300);
  w.__said = [];
  const say = g.mouth.say.bind(g.mouth), t0 = g.time;
  g.mouth.say = ((id: string, ...a: unknown[]) => { w.__said.push((g.time - t0).toFixed(1) + ' ' + id); return (say as (...q: unknown[]) => unknown)(id, ...a); }) as typeof g.mouth.say;
  if (hand) { const q = g as unknown as { raf: number; frame: () => void }; cancelAnimationFrame(q.raf); q.frame = () => undefined; }
  w.__run = run; w.__g = g;
  await run(1);
  return g;
}

/** So many seconds of play, or until `stop` says so. True when it did. */
export async function run(sec: number, stop?: () => boolean, dt = 1 / 60): Promise<boolean> {
  const g = w.__sim.g, n = Math.round(sec / dt);
  for (let i = 0; i < n; i++) {
    g.step(dt);
    if (i % 4 === 0) await nap(0);
    if (stop?.()) return true;
  }
  g.draw();
  return false;
}

/** What is on the screen, in words. */
export function see(): Record<string, unknown> {
  const g = w.__sim.g, x = g as unknown as { acts: { id: string; label: string }[]; hud: { money: HTMLElement } }, q = <T extends Element>(s: string): string[] => [...document.querySelectorAll<T>(s)].filter((e) => e.getClientRects().length > 0).map((e) => e.textContent ?? '').filter(Boolean);
  return {
    mode: g.mode, clock: `${Math.floor(g.clock / 60)}:${String(Math.floor(g.clock % 60)).padStart(2, '0')}`, money: x.hud.money.textContent, damage: Math.round(g.damage), acts: x.acts.map((a) => `${a.id}: ${a.label}`),
    toasts: q('.toast'), sheets: q('.sheet'), curtain: q('.curtain'), calls: q('.call-card'), alert: q('.hud-alert'), said: w.__said.splice(0),
  };
}

/** Presses a button by its id. */
export function press(id: string): boolean {
  const a = (w.__sim.g as unknown as { acts: { id: string; run(): void }[] }).acts.find((q) => q.id === id);
  a?.run();
  return !!a;
}
/** Presses the n-th button of the sheet that is open. */
export function choose(n: number): string {
  const b = [...document.querySelectorAll<HTMLElement>('.sheet .btn')][n];
  b?.click();
  return b?.textContent ?? '';
}

/** The sound switched on for the game, but not for the room: nothing reaches the loudspeakers, and what is saved still says
 *  "off". For trying out what happens when lines are really played. */
export async function still(): Promise<void> {
  const { save } = await import('../shared/store'), P = AudioNode.prototype as unknown as { connect: (...a: unknown[]) => unknown; was?: (...a: unknown[]) => unknown };
  if (!P.was) {
    const was = (P.was = P.connect), sinks = new WeakMap<object, GainNode>(), S = Storage.prototype, put = S.setItem;
    P.connect = function (this: AudioNode, d: unknown, ...a: unknown[]) {
      if (!(d instanceof AudioDestinationNode) || d.context instanceof OfflineAudioContext) return was.call(this, d, ...a);
      let g = sinks.get(d);
      if (!g) { g = d.context.createGain(); g.gain.value = 0; was.call(g, d); sinks.set(d, g); }
      return was.call(this, g, ...a);
    };
    S.setItem = function (k: string, v: string) { put.call(this, k, v.replace(/"(sound|voice)":true/g, '"$1":false')); };
  }
  save().settings.sound = save().settings.voice = true;
}
