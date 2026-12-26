// The player counter (server/): once a minute the open game says "still here". It sends a random number this device made up,
// the name chosen in the game, which game it is and how far this device has ever come in it. No phone number, e-mail or
// place, nothing about the person behind it. Built without VITE_LIVE there is no counter at all.
import { getLang } from './i18n';
import { playerName } from './name';
import { save } from './store';

/** The server behind the games, for example https://live.example.uz; '' for none. */
export const LIVE: string = (import.meta.env.VITE_LIVE ?? '').replace(/\/$/, '');
export type GameId = 'hub' | 'courier' | 'depo' | 'tezride' | 'story';

const KEY = 'tezbor.simulator.me', EVERY = 60_000, IDLE = 5 * 60_000;
interface Me { i: string; f: Partial<Record<GameId, number>> }
let me: Me | null = null;
let game: GameId = 'hub';
let sent = false, input = Date.now(), soon = 0;
/** how many play at this moment, all games together; 0 while nobody knows */
export let crowd = 0;
let town = 0;
/** how many of them drive in the shared city of Fargo Kuryer */
export const inTown = (): number => town;
const told = new Set<(n: number) => void>();

function known(): Me {
  if (me) return me;
  try { me = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Me | null; } catch { /* no storage, or nonsense in it */ }
  if (!me || typeof me.i !== 'string' || !me.f) {
    const b = crypto.getRandomValues(new Uint8Array(15));
    // whoever has played before there was a counter does not start at the first step
    const c = save().courier, d = save().depo, z = save().tezride, s = save().story, days = d.shopShifts + d.market.day - 1;
    me = {
      i: btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_'),
      f: {
        courier: c.delivered >= 100 ? 8 : c.shifts > 3 ? 7 : c.shifts > 1 ? 6 : c.delivered ? 5 : c.shifts ? 2 : 0,
        depo: days >= 5 ? 5 : days > 0 ? 4 : 0, tezride: z.trips >= 5 ? 5 : z.trips ? 4 : 0, story: s.home.month > 3 ? 5 : s.home.month > 1 ? 4 : s.film ? 2 : 0,
      },
    };
    keep();
  }
  return me;
}
function keep(): void { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch { /* counted anew next time */ } }

/** The number this device is known by. */
export const deviceId = (): string => known().i;

function send(leaving = false): void {
  if (!LIVE) return;
  const m = known(), body = JSON.stringify({ i: m.i, g: game, n: playerName(), l: getLang(), p: matchMedia('(pointer: coarse)').matches ? 1 : 0, f: m.f, o: leaving ? 1 : 0 });
  sent = !leaving;
  if (leaving) { navigator.sendBeacon?.(LIVE + '/ping', body); return; }
  fetch(LIVE + '/ping', { method: 'POST', body, keepalive: true }).then((r) => r.json()).then((r: { on?: number; city?: number }) => {
    crowd = Number(r.on) || 0;
    town = Number(r.city) || 0;
    told.forEach((f) => f(crowd));
  }).catch(() => { /* no net, no number: the game does not mind */ });
}

/** Which game is open now. */
export function playing(g: GameId): void {
  game = g;
  if (!document.hidden) send();
}

/** A step on the way into a game (server/src/steps.ts has their names). Only its own game may report one: the story lends the others. */
export function reached(g: GameId, step: number): void {
  if (!LIVE || g !== game) return;
  const f = known().f;
  if ((f[g] ?? 0) >= step) return;
  f[g] = step;
  keep();
  window.clearTimeout(soon);
  soon = window.setTimeout(() => send(), 2500);
}

/** Tells `f` how many are playing, now and whenever it changes. */
export function onCrowd(f: (n: number) => void): () => void {
  told.add(f);
  if (crowd) f(crowd);
  return () => told.delete(f);
}

if (LIVE) {
  for (const e of ['pointerdown', 'keydown', 'pointermove']) window.addEventListener(e, () => { input = Date.now(); if (!sent && !document.hidden) send(); }, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) send(true); else { input = Date.now(); send(); } });
  window.addEventListener('pagehide', () => { if (sent) send(true); });
  // a phone left lying on the table does not play
  window.setInterval(() => { if (document.hidden || !sent) return; send(Date.now() - input > IDLE); }, EVERY);
}
