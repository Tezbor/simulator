// A tab stays open for days, on a phone above all, and the page in it grows old. This one looks now and then whether there
// is a newer one, and opens it by itself: on the start page, in the garage, or on the way from one page to another. Never
// while somebody drives, writes or reads something.
import { addTable, t } from './i18n';
import { persist } from './store';
import { toast } from './ui';

addTable({ 'fresh.done': ['O‘yin yangilandi!', 'Игра обновилась!', 'The game has been updated!'] });

const KEY = 'tezbor.simulator.fresh', EVERY = 10 * 60_000, SOON = 60_000, IDLE = 8_000;
const NAME = /assets\/index-[\w-]+\.js/;
/** the program this page runs; in the workshop there is none */
const own = NAME.exec(document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? '')?.[0] ?? '';
let next = '', seen = 0, input = Date.now(), hid = 0, asking = false, going = false;
const memo = (v?: string): string => { try { if (v !== undefined) sessionStorage.setItem(KEY, v); return sessionStorage.getItem(KEY) ?? ''; } catch { return v === undefined ? 'off' : ''; } };

/** Is there a newer page? The answer also replaces the old one in the browser's own store. */
export async function look(): Promise<void> {
  if (!own || asking || next) return;
  asking = true; seen = Date.now();
  try {
    const r = await fetch(location.pathname, { cache: 'reload' }), name = r.ok ? NAME.exec(await r.text())?.[0] : '';
    // the same one is tried once only: a browser that keeps giving out the old page must not go round in circles
    if (name && name !== own && memo() !== name && memo() !== 'off') next = name;
  } catch { /* no line: another time */ }
  asking = false;
}
function open(): void {
  going = true;
  persist();
  memo(next);
  location.reload();
}
/** Nothing is lost here if the page opens anew. */
function calm(): boolean {
  const at = document.body.dataset.route === 'hub' || !!document.querySelector('.courier[data-mode="menu"]');
  return at && !document.hidden && !document.querySelector('.sheet, .hub-setup, .st-film') && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');
}
/** He is on his way to another page anyway. True: the new one is being opened. */
export function onTheWay(): boolean { if (next && !going) open(); return going; }

export function keepFresh(): void {
  if (!own) return;
  if (memo() === own) { memo(''); window.setTimeout(() => toast(t('fresh.done'), 'good', 2600), 900); }
  for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, () => { input = Date.now(); }, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hid = Date.now(); return; }
    const back = Date.now() - hid > 20_000;
    if (Date.now() - seen > SOON) void look().then(() => { if (next && !going && back && calm()) open(); });
  });
  window.setInterval(() => {
    if (going || document.hidden) return;
    if (!next && Date.now() - seen > EVERY) void look();
    if (next && Date.now() - input > IDLE && calm()) open();
  }, 5_000);
  // a part of the game is not there any more: the page is too old to go on with
  window.addEventListener('vite:preloadError', () => { if (!going) void look().then(() => { if (next) open(); }); });
  seen = Date.now();
}
