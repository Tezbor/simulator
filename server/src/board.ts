// The board of the best drivers: this week, last week and all time, by parcels. A week begins on Monday in Tashkent. Counted
// is what the counter has seen being delivered (count.ts: `got`), not what a page says it has altogether, so that a big
// number typed into the browser wins nothing.
import type { Counter } from './count.ts';
import { refOf } from './friends.ts';
import type { People } from './people.ts';
import type { Store } from './store.ts';
import type { Best, Board as Shown, GroupCard } from './wire.ts';

const DAY = 86400_000, SHOW = 50, KEEP = 60_000;
export const mondayOf = (day: string): string => { const t = Date.parse(day + 'T00:00:00Z'); return new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10); };
const back = (day: string, n: number): string => new Date(Date.parse(day + 'T00:00:00Z') - n * DAY).toISOString().slice(0, 10);
interface Sum { name: string; n: number; /** of all time, for his level */ a: number }

export class Board {
  /** the finished days of this week, and the whole of the last one */
  private weeks = new Map<string, Map<string, Sum>>();
  private kept: { at: number; week: Best[]; last: Best[]; place: Map<string, [number, number]> } | null = null;
  private ever: { at: number; list: Best[] } | null = null;
  private lastPlace = new Map<string, [number, number]>();
  private lastBest: Best[] = [];
  private c: Counter;
  private people: People;
  private store: Store;
  private now: () => number;
  constructor(c: Counter, people: People, store: Store, now: () => number = Date.now) { this.c = c; this.people = people; this.store = store; this.now = now; }
  get monday(): string { return mondayOf(this.c.day); }

  /** After a start, and whenever a day is over. */
  async load(): Promise<void> {
    const m = this.monday, first = back(m, 7), weeks = new Map([[m, new Map<string, Sum>()], [first, new Map<string, Sum>()]]);
    for (let d = first; d < this.c.day; d = back(d, -1)) {
      const w = weeks.get(mondayOf(d))!;
      for (const x of await this.store.all('day#' + d)) {
        // before the board there was no count of what came on one day: whoever was new had begun at nothing
        const n = x.got !== undefined ? Number(x.got) : x.fresh ? Math.min(Number(x.n) || 0, (Array.isArray(x.sec) ? x.sec : []).reduce((a: number, v) => a + (Number(v) || 0), 0) / 25) : 0;
        if (n < 1) continue;
        const s = w.get(x.sk) ?? { name: '', n: 0, a: 0 };
        s.a = Math.max(s.a, Number(x.n) || 0); s.n += Math.floor(n); s.name = String(x.name ?? '') || s.name;
        w.set(x.sk, s);
      }
    }
    this.weeks = weeks;
    const last = this.sort(weeks.get(first)!);
    this.lastBest = last.slice(0, SHOW).map(({ id, name, n, a }) => ({ r: refOf(id), name, n, a }));
    this.lastPlace = new Map(last.map((x, i) => [x.id, [i + 1, x.n]]));
    this.kept = null;
  }
  private sort(w: Map<string, Sum>): { id: string; name: string; n: number; a: number }[] { return [...w].filter(([, s]) => s.name && s.n > 0).map(([id, s]) => ({ id, ...s })).sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1)); }

  private week(): NonNullable<Board['kept']> {
    const t = this.now();
    if (this.kept && t - this.kept.at < KEEP) return this.kept;
    const w = new Map([...(this.weeks.get(this.monday) ?? [])].map(([k, s]) => [k, { ...s }]));
    for (const d of this.c.devs.values()) { if (!d.got) continue; const s = w.get(d.id) ?? { name: '', n: 0, a: 0 }; s.a = Math.max(s.a, d.parcels); s.n += d.got; s.name = d.name || s.name; w.set(d.id, s); }
    const list = this.sort(w);
    return (this.kept = { at: t, week: list.slice(0, SHOW).map(({ id, name, n, a }) => ({ r: refOf(id), name, n, a })), last: this.lastBest, place: new Map(list.map((x, i) => [x.id, [i + 1, x.n]])) });
  }
  /** Of all time: read rarely, it is the longest list there is. Nobody delivers more than a parcel every dozen seconds. */
  private async all(): Promise<Best[]> {
    const t = this.now();
    if (!this.ever || t - this.ever.at > 10 * KEEP) this.ever = { at: t, list: (await this.people.all()).filter((p) => p.name && p.n && p.n * 12 <= p.sec + 900).sort((a, b) => b.n - a.n).slice(0, SHOW).map((p) => ({ r: refOf(p.id), name: p.name, n: p.n, a: p.n })) };
    return this.ever.list;
  }
  /** 1 to 3: among the best of last week. */
  crown(id: string): number { const p = this.lastPlace.get(id)?.[0] ?? 0; return p <= 3 ? p : 0; }
  private dayBest = '';
  /** Who has delivered the most today. */
  kings(): void { let best = '', n = 4; for (const d of this.c.devs.values()) if (d.got > n && d.name) { n = d.got; best = d.id; } this.dayBest = best; this.week(); }
  /** 1 to 3: his place this week as it stands now; while the week is young, that of the last one. 10 more for the best of the day. */
  star(id: string): number { const w = this.week(), p = w.place.size >= 10 ? (w.place.get(id)?.[0] ?? 0) : this.crown(id); return (p <= 3 ? p : 0) + (id === this.dayBest ? 10 : 0); }
  private refs: { at: number; m: Map<string, number> } | null = null;
  /** The place this week of the player behind a mark, 0: none. */
  placeOf(ref: string): number { const w = this.week(); if (this.refs?.at !== w.at) this.refs = { at: w.at, m: new Map([...w.place].map(([id, [p]]) => [refOf(id), p])) }; return this.refs.m.get(ref) ?? 0; }
  async show(id: string, groups: GroupCard[]): Promise<Shown> {
    const w = this.week(), all = await this.all();
    return { week: w.week, last: w.last, all, groups, me: { week: w.place.get(id) ?? [0, 0], last: this.lastPlace.get(id) ?? [0, 0], monday: this.monday }, ends: Date.parse(back(this.monday, -7) + 'T00:00:00+05:00') - this.now() };
  }
}
