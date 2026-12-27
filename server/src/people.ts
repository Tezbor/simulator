// Everybody who has ever played, for the page with the numbers: name, level, missions, days and time. The counter keeps a row
// for each device and day; when a day is over it is written into one list (pk "all"), which can be read at once.
//   all      | device   what is known about it up to the last finished day
//   all-upto | x        that day
import { dayOf, nums, type Counter } from './count.ts';
import { refOf } from './friends.ts';
import { plain } from './names.ts';
import { GAMES, LEVELS, STEPS, type GameId } from './steps.ts';
import type { Item, Store } from './store.ts';

export interface Person { id: string; name: string; first: string; last: string; days: number; sec: number; far: number[]; n: number; phone: boolean; lang: number; src: number; least?: boolean }
const FRESH = 10 * 60_000, PAGE = 50, MS = GAMES.indexOf('missions');
/** missions done: the first step is only the telephone call */
const done = (p: Person): number => Math.max(0, p.far[MS] - 1);
export const levelOf = (n: number): number => { let r = 0; LEVELS.forEach((l, i) => { if (n >= l.at) r = i; }); return r; };
const SORT: Record<string, (a: Person, b: Person) => number> = {
  parcels: (a, b) => b.n - a.n || b.sec - a.sec, missions: (a, b) => done(b) - done(a) || b.n - a.n, time: (a, b) => b.sec - a.sec,
  days: (a, b) => b.days - a.days || b.sec - a.sec, last: (a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : b.sec - a.sec), first: (a, b) => (a.first < b.first ? 1 : a.first > b.first ? -1 : b.sec - a.sec),
};
const from = (x: Item, id: string): Person => ({ id, name: String(x.name ?? ''), first: String(x.first ?? ''), last: String(x.last ?? ''), days: Number(x.days) || 1, sec: Number(x.sec) || 0, far: nums(x.far, GAMES.length), n: Number(x.n) || 0, phone: !!x.phone, lang: Number(x.lang) || 0, src: Number(x.src) || 0 });
/** Parcels are counted since 27 Dec 2026. Of those who came before, only the steps are known: then this is the least it can be. */
const LEAST: [GameId, string, number][] = [['courier', 'Delivered 100 parcels', 100], ['courier', 'Finished 3 shifts', 6], ['courier', 'Delivered a parcel', 1], ['story', 'Finished a working day', 1]];
const least = (p: Person): number => LEAST.find(([g, step]) => p.far[GAMES.indexOf(g)] > STEPS[g].indexOf(step))?.[2] ?? 0;

export class People {
  private store: Store;
  private c: Counter;
  private now: () => number;
  private kept: Map<string, Person> | null = null;
  private at = 0;
  private busy: Promise<void> | null = null;
  constructor(store: Store, c: Counter, now: () => number = Date.now) { this.store = store; this.c = c; this.now = now; }

  /** Writes the days that are over into the list. Does nothing when that has been done already. */
  async close(): Promise<void> {
    if (this.busy) return this.busy;
    return (this.busy = this.closing().finally(() => { this.busy = null; }));
  }
  private async closing(): Promise<void> {
    const upto = String((await this.store.get('all-upto', 'x'))?.day ?? ''), oldest = dayOf(this.now() - 39 * 86400_000), days = this.c.past.map((d) => d.day).filter((d) => d > upto && d >= oldest);
    if (!days.length) return;
    const all = new Map((await this.store.all('all')).map((x) => [x.sk, from(x, x.sk)])), changed = new Set<string>();
    for (const day of days) for (const x of await this.store.all('day#' + day)) {
      const was = all.get(x.sk), sec = nums(x.sec, GAMES.length).reduce((a, v) => a + v, 0);
      all.set(x.sk, { id: x.sk, name: String(x.name ?? '') || was?.name || '', first: String(x.day0 ?? day), last: day, days: (Number(x.days0) || 0) + 1, sec: Math.round((Number(x.sec0) || 0) + sec), far: nums(x.far, GAMES.length).map((v, i) => Math.max(v, was?.far[i] ?? 0)), n: Math.max(Number(x.n) || 0, was?.n ?? 0), phone: !!x.phone, lang: Number(x.lang) || 0, src: Number(x.src) || 0 });
      changed.add(x.sk);
    }
    const ttl = Math.floor(this.now() / 1000) + 800 * 86400;
    await this.store.put([...changed].map((id) => { const { id: sk, ...p } = all.get(id)!; return { pk: 'all', sk, ...p, ttl }; }));
    await this.store.put([{ pk: 'all-upto', sk: 'x', day: days.at(-1)! }]);
    this.kept = null;
  }

  /** The list, with those of today as they are at this moment. */
  async all(): Promise<Person[]> {
    const t = this.now();
    if (!this.kept || t - this.at > FRESH) { this.kept = new Map((await this.store.all('all')).map((x) => [x.sk, from(x, x.sk)])); this.at = t; }
    const out = new Map(this.kept);
    for (const d of this.c.devs.values()) out.set(d.id, { id: d.id, name: d.name || out.get(d.id)?.name || '', first: d.day0, last: this.c.day, days: d.days0 + 1, sec: d.sec0 + d.sec.reduce((a, v) => a + v, 0), far: d.far, n: d.parcels, phone: d.phone, lang: d.lang, src: d.src });
    return [...out.values()].map((p) => { const l = least(p); return l > p.n ? { ...p, n: l, least: true } : p; });
  }
  /** For the memory's sake the list is not kept when nobody looks at the page. */
  forget(): void { if (this.kept && this.now() - this.at > FRESH * 2) this.kept = null; }

  /** One page of the list. `q`: a piece of a name, or the short number from the chat; `lv`: only this level. */
  async page(o: { q?: string; sort?: string; page?: number; lv?: number; named?: boolean }): Promise<object> {
    const q = plain((o.q ?? '').trim()), code = (o.q ?? '').trim(), on = new Set(this.c.online().map((d) => d.id));
    let list = await this.all();
    const total = list.length, named = list.filter((p) => p.name).length;
    if (code) list = list.filter((p) => (q && plain(p.name).includes(q)) || p.name.toLowerCase().includes(code.toLowerCase()) || refOf(p.id) === code);
    if (o.named) list = list.filter((p) => p.name);
    if (o.lv !== undefined && o.lv >= 0) list = list.filter((p) => levelOf(p.n) === o.lv);
    list.sort(SORT[o.sort ?? ''] ?? SORT.parcels);
    const pages = Math.max(1, Math.ceil(list.length / PAGE)), page = Math.max(0, Math.min(pages - 1, Math.floor(o.page ?? 0)));
    return { total, named, found: list.length, page, pages, from: page * PAGE, list: list.slice(page * PAGE, (page + 1) * PAGE).map((p) => ({ ref: refOf(p.id), name: p.name, lv: levelOf(p.n), n: p.n, least: !!p.least, ms: done(p), step: this.furthest(p), days: p.days, sec: Math.round(p.sec), first: p.first, last: p.last, phone: p.phone, lang: p.lang, on: on.has(p.id) })) };
  }
  /** The last step of the game he has come furthest in. */
  private furthest(p: Person): string {
    if (done(p)) return STEPS.missions[p.far[MS] - 1];
    let best = '', b = 0;
    GAMES.forEach((g, i) => { const n = STEPS[g].length, k = g === 'missions' || g === 'work' || !n ? 0 : p.far[i] / n; if (k > b) { b = k; best = STEPS[g][p.far[i] - 1] ?? ''; } });
    return best || 'Looked around';
  }

  /** How far everybody has come, all days together. */
  async progress(): Promise<object> {
    const list = await this.all(), count = (n: number, f: (p: Person) => number): number[] => { const a = new Array<number>(n).fill(0); for (const p of list) { const i = f(p); if (i >= 0 && i < n) a[i]++; } return a; };
    const day = Date.parse(this.c.day + 'T00:00:00Z'), ago = (d: string): number => Math.round((day - Date.parse(d + 'T00:00:00Z')) / 86400_000), min = [1, 5, 15, 60, 180], firsts = new Map<string, [number, number]>();
    for (const p of list) { const f = firsts.get(p.first) ?? [0, 0]; f[0]++; if (p.days > 1) f[1]++; firsts.set(p.first, f); }
    const levels = count(LEVELS.length, (p) => levelOf(p.n)), done30 = count(STEPS.missions.length, (p) => p.far[MS] - 1), reached = (a: number[]): number[] => a.map((_, i) => a.slice(i).reduce((x, y) => x + y, 0));
    return {
      total: list.length, named: list.filter((p) => p.name).length, levels, names: LEVELS, missions: reached(done30), titles: STEPS.missions,
      time: count(6, (p) => { const i = min.findIndex((m) => p.sec < m * 60); return i < 0 ? 5 : i; }), days: count(5, (p) => (p.days === 1 ? 0 : p.days === 2 ? 1 : p.days < 5 ? 2 : p.days < 10 ? 3 : 4)),
      seen: count(4, (p) => { const a = ago(p.last); return a <= 0 ? 0 : a < 7 ? 1 : a < 30 ? 2 : 3; }), back: [...firsts].filter(([d]) => d && d < this.c.day).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 30).map(([d, [n, k]]) => [d, n, k]),
      // the first three of each kind, whoever has a name
      best: Object.fromEntries((['parcels', 'missions', 'time', 'days'] as const).map((k) => [k, list.filter((p) => p.name && (k !== 'missions' || done(p))).sort(SORT[k]).slice(0, 3).map((p) => ({ ref: refOf(p.id), name: p.name, lv: levelOf(p.n), n: p.n, ms: done(p), sec: Math.round(p.sec), days: p.days }))])),
    };
  }
}
