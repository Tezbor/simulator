// The player counter (server/): once a minute the open game says "still here". It sends a random number this device made up,
// the name chosen in the game, which game it is and how far this device has ever come in it. No phone number, e-mail or
// place, nothing about the person behind it. Built without VITE_LIVE there is no counter at all.
import { getLang } from './i18n';
import { playerName } from './name';
import { parcels, save } from './store';

/** The server behind the games, for example https://live.example.uz; '' for none. */
export const LIVE: string = (import.meta.env.VITE_LIVE ?? '').replace(/\/$/, '');
export type GameId = 'hub' | 'courier' | 'depo' | 'tezride' | 'story' | 'missions' | 'work';

const KEY = 'tezbor.simulator.me', EVERY = 60_000, IDLE = 5 * 60_000;
interface Me {
  i: string; f: Partial<Record<GameId, number>>;
  /** the code of the saved game and its number (cloud.ts) */
  c?: string; r?: number;
  /** the name of his links, whose link brought him, where he came from (SOURCES in server/src/friends.ts) */
  ref?: string; by?: string; src?: number;
  /** shares not reported yet, the day the last one was paid, friends paid for (friends.ts) */
  h?: number; day?: string; paid?: number;
  /** the pass of the chat's admin (chat.ts) */
  k?: string;
  /** he has had the present for connecting Telegram (club.ts) */
  tg?: number;
  /** promo codes and gifts that were paid out (purse.ts) */
  codes?: string[]; had?: string[];
}
let me: Me | null = null;
let game: GameId = 'hub';
let sent = false, input = Date.now(), soon = 0;
/** how many play at this moment, all games together; 0 while nobody knows */
export let crowd = 0;
let town = 0;
/** how many of them drive in the shared city of Fargo */
let towns: Record<string, number> = {};
/** How many are driving in one of the cities. */
export const townOf = (p: string): number => Number(towns[p]) || 0;
export const inTown = (): number => town;
const told = new Set<(n: number) => void>();

/** What the server says about this device: friends who came by his link, and those who delivered a parcel; the latest message. */
export const news = { came: 0, done: 0, chat: 0, asks: 0, gift: 0 };
/** What this device remembers about itself, apart from the game. */
export const mine = (): Me => known();
export function keepMine(x: Partial<Me>): void { Object.assign(known(), x); keep(); }
/** Tells the counter soon, not only at the next full minute. */
export function tell(ms = 400): void { if (LIVE) { window.clearTimeout(soon); soon = window.setTimeout(() => send(), ms); } }

/** Where somebody comes from: written in the link, or else what the browser says. Once the save is loaded. */
export function origin(): void {
  if (!LIVE) return;
  const q = new URLSearchParams(location.search), d = q.get('d') ?? q.get('f') ?? '', m = (q.get('m') ?? '').toLowerCase(), ua = navigator.userAgent, from = document.referrer.toLowerCase();
  const NAMES: [RegExp, number][] = [[/^ig|insta/, 1], [/^tg|telegram|\/\/t\.me/, 2], [/^fb|facebook/, 5], [/tiktok|musical_ly/, 6], [/^yt|youtu/, 7], [/google|yandex|bing|duckduck/, 4]];
  const find = (s: string): number => NAMES.find(([r]) => r.test(s))?.[1] ?? 0;
  const me = known(), src = find(m) || (/^[2-9A-Z]{7}$/.test(d) ? 3 : 0) || find(from.includes(location.host) ? '' : from) || (/Instagram/.test(ua) ? 1 : /FBAN|FBAV/.test(ua) ? 5 : /TikTok|musical_ly/.test(ua) ? 6 : from && !from.includes(location.host) ? 8 : 0);
  if (!me.src && src) me.src = src;
  if (!me.by && /^[2-9A-Z]{7}$/.test(d)) me.by = d;
  keep();
  // the address is copied and sent on: it should not carry somebody else's name
  if (d || m) { q.delete('d'); q.delete('m'); const s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); }
}

function known(): Me {
  if (me) return me;
  try { me = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Me | null; } catch { /* no storage, or nonsense in it */ }
  if (!me || typeof me.i !== 'string' || !me.f) {
    const b = crypto.getRandomValues(new Uint8Array(15));
    // whoever has played before there was a counter does not start at the first step
    const s = save().story, c = s.courier, d = save().depo, z = save().tezride, days = d.shopShifts + d.market.day - 1;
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
  const m = known(), body = JSON.stringify({ i: m.i, g: game, n: playerName(), l: getLang(), p: matchMedia('(pointer: coarse)').matches ? 1 : 0, f: m.f, o: leaving ? 1 : 0, v: parcels(), ...(m.src ? { s: m.src } : {}), ...(m.by ? { r: m.by } : {}), ...(m.h ? { h: m.h } : {}) }), h = m.h ?? 0;
  sent = !leaving;
  if (leaving) { navigator.sendBeacon?.(LIVE + '/ping', body); return; }
  fetch(LIVE + '/ping', { method: 'POST', body, keepalive: true }).then((r) => r.json()).then((r: { on?: number; city?: number; chat?: number; ref?: string; came?: number; done?: number; asks?: number; gift?: number; at?: Record<string, number> }) => {
    if (h) m.h = Math.max(0, (m.h ?? 0) - h);
    if (r.ref) m.ref = r.ref;
    if (h || r.ref) keep();
    news.came = Number(r.came) || 0; news.done = Number(r.done) || 0; news.chat = Number(r.chat) || 0; news.asks = Number(r.asks) || 0; news.gift = Number(r.gift) || 0;
    crowd = Number(r.on) || 0;
    town = Number(r.city) || 0; towns = r.at ?? {};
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
  if (!LIVE || (g !== game && g !== 'missions' && g !== 'work')) return;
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
