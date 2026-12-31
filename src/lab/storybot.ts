// Test bench for the story, only used from the console of the dev server: skips through a working day
// with a given income and presses the buttons of the evening.
import type { Game } from '../courier/game';

type Win = { __sim?: { g: Game; set(o: Record<string, number>): void } };
const w = window as unknown as Win;
export const nap = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
export const story = (): { at: string; money: number; seen: string[]; home: { home: string; month: number; shops: string[] }; courier: { car: string } } => (JSON.parse(localStorage.getItem('tezbor.simulator.v1') ?? '{}') as { story: ReturnType<typeof story> }).story;
export function press(re: RegExp, within = ''): boolean {
  const b = [...document.querySelectorAll<HTMLButtonElement>((within + ' button').trim())].filter((x) => x.offsetParent && !x.disabled && re.test(x.textContent ?? '')).pop();
  b?.click();
  return !!b;
}
export async function until(f: () => boolean, ms = 9000): Promise<boolean> { const t = performance.now(); while (!f()) { if (performance.now() - t > ms) return false; await nap(120); } return true; }

/** From the title to the morning card. */
export async function begin(): Promise<void> { await until(() => { const b = document.querySelector<HTMLElement>('.st-title .btn-primary'); b?.click(); return !!b; }); await nap(3200); }
/** From the morning card into the car. */
export async function work(): Promise<boolean> {
  if (!(await until(() => press(/Ishga!/, '.st-page')))) return false;
  await nap(2300);
  press(/Tushunarli/);
  await nap(400);
  return true;
}
/** One working day that brings `sum`, up to the bill at the end of the month. */
export async function day(sum: number): Promise<string> {
  if (!(await work())) return 'no morning';
  const s = w.__sim!;
  s.g.pay(sum, 'jobs'); s.g.st.delivered = 38; s.set({ clock: 1259.5 });
  if (!(await until(() => press(/Uyga/, '.st-page')))) return 'no summary';
  return (await until(() => !!document.querySelector('.life-month'))) ? 'ok' : 'no bill';
}
