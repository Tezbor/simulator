// Who plays, what, for how long, and where they stop. A device says "still here" once a minute. Nothing personal is kept:
// a number the device made up by itself and the name chosen in the game, no address, phone or e-mail.
//
// The rows (pk | sk):   d#<device> | me      what is known about a device over all days
//                       day#<date> | device  one device on one day, so that a restart forgets nothing (kept for 40 days)
//                       all        | device  the same for all finished days, one list for the page (people.ts)
//                       top        | link    who shared the game, and how many came (friends.ts)
//                       days       | date    the sums of a day
//                       curve      | date    how many were there at the same time, every five minutes
// All sums are worked out from the devices of the day, so nothing is counted twice after a restart.
import { REF, SOURCES, refOf, type Friends } from './friends.ts';
import { cleanName } from './names.ts';
import { GAMES, LANGS, STEPS, type GameId } from './steps.ts';
import type { Item, Store } from './store.ts';

/** What a device sends: its number, the game it is in, name, language, whether it is a phone, and how far it has ever come. */
export interface Ping { i: string; g: GameId; n?: string; l?: string; p?: number; f?: Partial<Record<GameId, number>>; o?: number; /** whose link brought him, where he came from (SOURCES), parcels, and how often he has shared since the last sign */ r?: string; s?: number; v?: number; h?: number }

interface Dev {
  id: string; name: string; lang: number; phone: boolean;
  /** first day ever, first day this month */
  fresh: boolean; month: boolean;
  /** first and latest sign of life today, and the start of the present visit (ms) */
  first: number; last: number; since: number; on: boolean; game: number;
  /** seconds in each game today, and how many visits */
  sec: number[]; visits: number;
  /** the furthest step in each game: when the day began, and now */
  far0: number[]; far: number[];
  /** over all days before today: seconds and days */
  sec0: number; days0: number; day0: string;
  /** where he came from the first time, whose link it was, and whether that one has been thanked */
  src: number; ref: string; paid: boolean; parcels: number;
  /** parcels he was seen to deliver today, no faster than anybody can (board.ts) */
  got: number;
  dirty: boolean; saved: number;
}

export interface DaySums {
  day: string; uniq: number; fresh: number; month: number; visits: number; phone: number; lang: number[];
  /** seconds and devices per game (GAMES) */
  sec: number[]; who: number[];
  /** devices that came to each step for the first time */
  reach: number[][];
  peak: number; peakAt: string;
  /** visits to the shared city, races there, and how often somebody switched talking on */
  city: number; races: number; mics: number;
  /** new devices by where they came from (SOURCES); times somebody shared; friends who delivered a parcel; messages */
  from: number[]; shares: number; done: number; chat: number;
}

const N = GAMES.length, MIN = 60_000;
export const GONE = 100_000, SAVE_EVERY = 5 * MIN, NEW_VISIT = 5 * MIN, SLOTS = 288;
const zeros = (n: number): number[] => new Array(n).fill(0);
export const nums = (x: unknown, n: number): number[] => { const a = Array.isArray(x) ? x : []; return Array.from({ length: n }, (_, i) => Number(a[i]) || 0); };
/** Tashkent is five hours ahead the whole year round. */
export const local = (ms: number): Date => new Date(ms + 5 * 60 * MIN);
export const dayOf = (ms: number): string => local(ms).toISOString().slice(0, 10);
export const timeOf = (ms: number): string => local(ms).toISOString().slice(11, 16);
const ttl = (ms: number, days: number): number => Math.floor(ms / 1000) + days * 86400;

/** Checks what came over the net. Anything odd is no ping at all. */
export function readPing(text: string): Ping | null {
  let x: Record<string, unknown>;
  try { x = JSON.parse(text) as Record<string, unknown>; } catch { return null; }
  if (!x || typeof x !== 'object' || typeof x.i !== 'string' || !/^[A-Za-z0-9_-]{16,24}$/.test(x.i) || !GAMES.includes(x.g as GameId)) return null;
  const f: Partial<Record<GameId, number>> = {}, got = (x.f && typeof x.f === 'object' ? x.f : {}) as Record<string, unknown>;
  for (const g of GAMES) { const n = Math.floor(Number(got[g])); if (n > 0) f[g] = Math.min(n, STEPS[g].length); }
  return { i: x.i, g: x.g as GameId, r: typeof x.r === 'string' && REF.test(x.r) ? x.r : '', s: SOURCES[Number(x.s)] ? Number(x.s) : 0, v: Math.max(0, Math.min(1e6, Math.floor(Number(x.v)) || 0)), h: Math.max(0, Math.min(20, Math.floor(Number(x.h)) || 0)), n: typeof x.n === 'string' ? x.n : '', l: typeof x.l === 'string' ? x.l : '', p: x.p ? 1 : 0, f, o: x.o ? 1 : 0 };
}

export class Counter {
  day = '';
  devs = new Map<string, Dev>();
  /** the sums of every day before today, oldest first */
  past: DaySums[] = [];
  curve: number[] = zeros(SLOTS);
  before: number[] = zeros(SLOTS);
  peak = 0;
  peakAt = '';
  /** how many are in each game (GAMES), as of the last look */
  on: number[] = zeros(N);
  /** the shared city today: visits, races and microphones */
  city = 0;
  races = 0;
  mics = 0;
  shares = 0;
  done = 0;
  /** how many messages were written today before this start */
  chat = 0;
  friends: Friends | null = null;
  /** a day is over and written down */
  onTurn: () => void = () => {};
  /** somebody has delivered so many more */
  onParcels: (id: string, n: number) => void = () => {};
  private came = new Set<string>();
  private start = 0;
  private prev = new Map<string, Dev>();
  private coming = new Map<string, Promise<Dev>>();
  private store: Store;
  private now: () => number;
  constructor(store: Store, now: () => number = Date.now) { this.store = store; this.now = now; }

  /** After a start: what was counted today so far, and the days before. */
  async load(): Promise<void> {
    const t = this.start = this.now();
    this.day = dayOf(t);
    const days = await this.store.all('days'), today = days.find((x) => x.sk === this.day);
    this.past = days.filter((x) => x.sk < this.day).map((x) => sums(x));
    this.city = Number(today?.city) || 0;
    this.races = Number(today?.races) || 0;
    this.mics = Number(today?.mics) || 0;
    this.shares = Number(today?.shares) || 0;
    this.done = Number(today?.done) || 0;
    this.chat = Number(today?.chat) || 0;
    for (const x of await this.store.all('day#' + this.day)) { const d = fromRow(x); this.devs.set(d.id, d); }
    const c = await this.store.get('curve', this.day);
    this.curve = nums(c?.v, SLOTS);
    this.peak = Number(c?.peak) || 0;
    this.peakAt = String(c?.peakAt ?? '');
    this.before = nums((await this.store.get('curve', dayOf(t - 86400_000)))?.v, SLOTS);
  }

  async ping(p: Ping): Promise<void> {
    const t = this.now();
    if (dayOf(t) !== this.day) await this.turn(t);
    const d = this.devs.get(p.i) ?? (await this.arrive(p.i, t));
    // the time since the last sign counts for the game he was in
    const gap = t - d.last;
    if (d.on && gap > 0) d.sec[d.game] += Math.min(gap, GONE) / 1000;
    if (!d.visits || (gap > NEW_VISIT && !p.o)) { d.visits++; d.since = t; }
    d.last = t;
    d.on = !p.o;
    d.game = GAMES.indexOf(p.g);
    d.name = cleanName(p.n ?? '');
    d.lang = Math.max(0, (LANGS as readonly string[]).indexOf(p.l ?? ''));
    d.phone = !!p.p;
    GAMES.forEach((g, i) => { d.far[i] = Math.max(d.far[i], p.f?.[g] ?? 0); });
    if (STEPS[p.g].length) d.far[d.game] = Math.max(d.far[d.game], 1);
    const more = Math.min((p.v ?? 0) - d.parcels, 3 + Math.ceil((Math.min(gap, 2 * MIN) / MIN) * 4));
    if (more > 0) { d.got += more; this.onParcels(d.id, more); }
    d.parcels = Math.max(d.parcels, p.v ?? 0);
    const fr = this.friends;
    if (p.h && fr) { this.shares += p.h; fr.shared(refOf(d.id), d.name, p.h); }
    if (d.fresh && !d.src) d.src = p.s ?? 0;
    if (d.fresh && !d.ref && p.r && p.r !== refOf(d.id) && fr?.came(p.r)) { d.ref = p.r; d.src = SOURCES.indexOf('friend'); }
    if (d.ref && !d.paid && d.parcels > 0) { d.paid = true; this.done++; fr?.done(d.ref); }
    d.dirty = true;
    if (p.o) d.saved = 0;
  }

  /** The first sign of a device today: has it ever been here? */
  private arrive(id: string, t: number): Promise<Dev> {
    let p = this.coming.get(id);
    if (!p) {
      const day = this.day, was = this.prev.get(id);
      const known = was ? Promise.resolve({ last: this.past.at(-1)?.day, far: was.far, sec: was.sec0 + was.sec.reduce((a, x) => a + x, 0), days: was.days0 + 1, first: was.day0, src: was.src, ref: was.ref, paid: was.paid, n: was.parcels } as Record<string, unknown>) : this.store.get('d#' + id, 'me');
      p = known.then((x) => {
        const last = String(x?.last ?? ''), far = nums(x?.far, N);
        const d: Dev = {
          id, name: '', lang: 0, phone: false, fresh: !x, month: last.slice(0, 7) !== day.slice(0, 7), first: t, last: t, since: t, on: false, game: 0,
          sec: zeros(N), visits: 0, far0: far, far: [...far], sec0: Number(x?.sec) || 0, days0: Number(x?.days) || 0, day0: String(x?.first ?? day), src: Number(x?.src) || 0, ref: String(x?.ref ?? ''), paid: !!x?.paid, got: 0, parcels: Number(x?.n) || 0, dirty: true, saved: 0,
        };
        if (this.day === day) this.devs.set(id, d);
        return d;
      }).finally(() => this.coming.delete(id));
      this.coming.set(id, p);
    }
    return p;
  }

  /**
   * A game has come into a shared city. `key` is new with every page. After a restart of the server the games come back by
   * themselves with the name of their city (`named`), and those are no new visits.
   */
  joined(key: string, named: boolean): void {
    if (this.came.has(key)) return;
    this.came.add(key);
    if (!named || this.now() - this.start > 2 * MIN) this.city++;
  }

  /** Who is there at this moment. */
  online(): Dev[] { const t = this.now(); return [...this.devs.values()].filter((d) => d.on && t - d.last < GONE); }

  /** A look round every few seconds: how many are there at the same time? */
  look(): void {
    const t = this.now(), l = local(t), slot = Math.floor((l.getUTCHours() * 60 + l.getUTCMinutes()) / 5);
    this.on = zeros(N);
    for (const d of this.online()) this.on[d.game]++;
    const n = this.crowd;
    if (dayOf(t) !== this.day) return;
    if (n > this.curve[slot]) this.curve[slot] = n;
    if (n > this.peak) { this.peak = n; this.peakAt = timeOf(t); }
  }
  get crowd(): number { return this.on.reduce((a, x) => a + x, 0); }

  sums(): DaySums {
    const s: DaySums = { day: this.day, uniq: 0, fresh: 0, month: 0, visits: 0, phone: 0, lang: zeros(LANGS.length), sec: zeros(N), who: zeros(N), reach: GAMES.map((g) => zeros(STEPS[g].length)), peak: this.peak, peakAt: this.peakAt, city: this.city, races: this.races, mics: this.mics, from: zeros(SOURCES.length), shares: this.shares, done: this.done, chat: this.chat };
    for (const d of this.devs.values()) {
      s.uniq++;
      if (d.fresh) { s.fresh++; s.from[d.src]++; }
      if (d.month) s.month++;
      if (d.phone) s.phone++;
      s.visits += d.visits;
      s.lang[d.lang]++;
      for (let i = 0; i < N; i++) {
        s.sec[i] += d.sec[i];
        if (d.sec[i] > 0 || (d.on && d.game === i)) s.who[i]++;
        for (let k = d.far0[i]; k < d.far[i]; k++) s.reach[i][k]++;
      }
    }
    s.sec = s.sec.map(Math.round);
    return s;
  }

  /** Writes what has changed: the sums, and every device that has left or was not saved for five minutes. */
  async save(all = false): Promise<void> {
    const t = this.now(), rows: Item[] = [];
    if (dayOf(t) !== this.day) return this.turn(t);
    this.look();
    for (const d of this.devs.values()) {
      if (!d.dirty || (!all && d.saved && t - d.saved < SAVE_EVERY)) continue;
      rows.push(...toRows(d, this.day, t));
      d.dirty = false;
      d.saved = t;
    }
    if (rows.length || all) rows.push({ pk: 'days', sk: this.day, ...this.sums() }, { pk: 'curve', sk: this.day, v: this.curve, peak: this.peak, peakAt: this.peakAt });
    if (rows.length) await this.store.put(rows);
  }

  /** The two curves of an earlier day: itself, and the day before it. */
  async curves(day: string): Promise<{ v: number[]; before: number[] }> {
    const one = async (d: string): Promise<number[]> => (d === this.day ? this.curve : nums((await this.store.get('curve', d))?.v, SLOTS));
    return { v: await one(day), before: await one(dayOf(Date.parse(day + 'T00:00:00+05:00') - 86400_000)) };
  }
  private seen = new Map<string, Set<string>>();
  /** How many different devices came in these days; null when a day is too long ago to know. */
  async different(days: string[]): Promise<number | null> {
    if (days.length === 1) return days[0] === this.day ? this.devs.size : this.past.find((x) => x.day === days[0])?.uniq ?? 0;
    const all = new Set<string>(), oldest = dayOf(this.now() - 38 * 86400_000);
    if (days.some((d) => d < oldest)) return null;
    for (const d of days) {
      let s = d === this.day ? new Set(this.devs.keys()) : this.seen.get(d);
      if (!s) { s = new Set((await this.store.all('day#' + d)).map((x) => x.sk)); this.seen.set(d, s); }
      for (const id of s) all.add(id);
    }
    return all.size;
  }

  /** Midnight: the day is closed and a new one begins. */
  private async turn(t: number): Promise<void> {
    const day = this.day, devs = this.devs, done = this.sums(), curve = this.curve;
    const rows = [...devs.values()].filter((d) => d.dirty).flatMap((d) => toRows(d, day, t));
    this.day = dayOf(t);
    this.prev = devs;
    this.devs = new Map();
    this.coming.clear();
    this.past.push(done);
    this.before = curve;
    this.curve = zeros(SLOTS);
    this.peak = 0;
    this.peakAt = '';
    this.city = this.races = this.mics = this.shares = this.done = this.chat = 0;
    this.came.clear();
    await this.store.put([...rows, { pk: 'days', sk: day, ...done }, { pk: 'curve', sk: day, v: curve, peak: done.peak, peakAt: done.peakAt }]);
    this.onTurn();
  }
}

const sums = (x: Item): DaySums => ({
  day: x.sk, uniq: Number(x.uniq) || 0, fresh: Number(x.fresh) || 0, month: Number(x.month) || 0, visits: Number(x.visits) || 0, phone: Number(x.phone) || 0, lang: nums(x.lang, LANGS.length),
  sec: nums(x.sec, N), who: nums(x.who, N), reach: GAMES.map((g, i) => nums((x.reach as unknown[] | undefined)?.[i], STEPS[g].length)), peak: Number(x.peak) || 0, peakAt: String(x.peakAt ?? ''), city: Number(x.city) || 0, races: Number(x.races) || 0, mics: Number(x.mics) || 0,
  from: nums(x.from, SOURCES.length), shares: Number(x.shares) || 0, done: Number(x.done) || 0, chat: Number(x.chat) || 0,
});

function toRows(d: Dev, day: string, t: number): Item[] {
  const sec = d.sec.map(Math.round);
  return [
    { pk: 'd#' + d.id, sk: 'me', name: d.name, first: d.day0, last: day, days: d.days0 + 1, sec: Math.round(d.sec0 + sec.reduce((a, x) => a + x, 0)), far: d.far, src: d.src, ref: d.ref, paid: d.paid, n: d.parcels, ttl: ttl(t, 400) },
    { pk: 'day#' + day, sk: d.id, name: d.name, lang: d.lang, phone: d.phone, fresh: d.fresh, month: d.month, first: d.first, at: d.last, since: d.since, on: d.on, game: d.game, sec, visits: d.visits, far0: d.far0, far: d.far, sec0: d.sec0, days0: d.days0, day0: d.day0, src: d.src, ref: d.ref, paid: d.paid, n: d.parcels, got: d.got, ttl: ttl(t, 40) },
  ];
}
function fromRow(x: Item): Dev {
  return {
    id: x.sk, name: String(x.name ?? ''), lang: Number(x.lang) || 0, phone: !!x.phone, fresh: !!x.fresh, month: !!x.month, first: Number(x.first) || 0, last: Number(x.at) || 0, since: Number(x.since) || 0, on: !!x.on, game: Number(x.game) || 0,
    sec: nums(x.sec, N), visits: Number(x.visits) || 0, far0: nums(x.far0, N), far: nums(x.far, N), sec0: Number(x.sec0) || 0, days0: Number(x.days0) || 0, day0: String(x.day0 ?? ''), src: Number(x.src) || 0, ref: String(x.ref ?? ''), paid: !!x.paid, parcels: Number(x.n) || 0, got: Number(x.got) || 0, dirty: false, saved: Number(x.at) || 0,
  };
}
