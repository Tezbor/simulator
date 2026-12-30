// Money that comes from outside a player's own game: promo codes the admin makes, and what one player gives another.
// The money itself lives in the browser; what is kept here is who may have it, and that nobody gets it twice.
//
// The rows (pk | sk):   promo | <CODE>          how much, for how many, who has had it
//                       gifts | <to>#<id>       a gift on its way, until its owner has thanked for it
import { randomInt } from 'node:crypto';
import type { Store } from './store.ts';

const DAY = 86400_000, LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const GIVE = { least: 10_000, day: 500_000_000, times: 10, from: 10, box: 40 };
const TOP = 100_000_000_000;
export interface Promo { code: string; n: number; most: number; till: number; at: number; off?: boolean; used: { d: string; name: string; at: number }[] }
export interface Gift { id: string; to: string; from: string; name: string; n: number; at: number }
export const tidyPromo = (s: unknown): string => (typeof s === 'string' ? s.slice(0, 40).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20) : '');

export class Purse {
  private codes = new Map<string, Promo>();
  private boxes = new Map<string, Map<string, Gift>>();
  private wrong = new Map<string, number>();
  private given = new Map<string, { day: number; n: number; times: number }>();
  private store: Store;
  private now: () => number;
  constructor(store: Store, now: () => number = Date.now) { this.store = store; this.now = now; }
  hour(): void { this.wrong.clear(); const d = this.today(); for (const [k, g] of this.given) if (g.day !== d) this.given.delete(k); }
  private today(): number { return Math.floor((this.now() + 5 * 3600_000) / DAY); }

  /** After a start, and once more when the server before this one has gone for certain. */
  async load(): Promise<void> {
    for (const x of await this.store.all('promo')) {
      const used = (Array.isArray(x.used) ? x.used : []) as Promo['used'], had = this.codes.get(x.sk);
      if (!had || used.length > had.used.length) this.codes.set(x.sk, { code: x.sk, n: Number(x.n) || 0, most: Number(x.most) || 0, till: Number(x.till) || 0, at: Number(x.at) || 0, ...(x.off ? { off: true } : {}), used });
    }
    for (const x of await this.store.all('gifts')) {
      const g: Gift = { id: String(x.id), to: String(x.to), from: String(x.from), name: String(x.name ?? ''), n: Number(x.n) || 0, at: Number(x.at) || 0 };
      if (x.done) this.boxes.get(g.to)?.delete(g.id); else this.box(g.to).set(g.id, g);
    }
  }
  private box(ref: string): Map<string, Gift> { let b = this.boxes.get(ref); if (!b) this.boxes.set(ref, (b = new Map())); return b; }
  private keep(c: Promo): Promise<void> { return this.store.put([{ pk: 'promo', sk: c.code, n: c.n, most: c.most, till: c.till, at: c.at, used: c.used, ...(c.off ? { off: true } : {}) }]); }

  // ---- promo codes ----
  /** The admin makes one. Without a word of his own it gets one nobody can guess. */
  async make(word: unknown, n: number, most: number, days: number): Promise<{ did: string; code?: string }> {
    n = Math.floor(n); most = Math.floor(most);
    if (!(n > 0 && n <= TOP)) return { did: 'sum' };
    if (!(most > 0 && most <= 2000)) return { did: 'most' };
    let code = tidyPromo(word);
    if (code && code.length < 5) return { did: 'short' };
    if (!code) do code = 'FARGO' + Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (this.codes.has(code));
    if (this.codes.has(code)) return { did: 'known' };
    const c: Promo = { code, n, most, till: days > 0 ? this.now() + Math.min(days, 730) * DAY : 0, at: this.now(), used: [] };
    this.codes.set(code, c);
    try { await this.keep(c); } catch (e) { this.codes.delete(code); throw e; }
    return { did: 'ok', code };
  }
  async stop(code: string, off: boolean): Promise<string> { const c = this.codes.get(code); if (!c) return 'gone'; if (off) c.off = true; else delete c.off; await this.keep(c); return 'ok'; }
  list(): (Promo & { state: string })[] { return [...this.codes.values()].sort((a, b) => b.at - a.at).map((c) => ({ ...c, state: c.off ? 'off' : c.used.length >= c.most ? 'used' : c.till && c.till < this.now() ? 'late' : 'open' })); }

  /** A player types one in. */
  async claim(device: string, name: string, word: unknown, net: string): Promise<{ did: string; n?: number }> {
    const code = tidyPromo(word), tries = (k: string): number => this.wrong.get(k) ?? 0;
    if (tries(device) >= 12 || tries(net) >= 120) return { did: 'wait' };
    const c = this.codes.get(code);
    if (!c || c.off) { for (const k of [device, net]) this.wrong.set(k, tries(k) + 1); return { did: 'none' }; }
    // the answer may have been lost on the way: whoever has it may hear so again, and his game knows whether it was paid
    if (c.used.some((u) => u.d === device)) return { did: 'mine', n: c.n };
    if (c.till && c.till < this.now()) return { did: 'late' };
    if (c.used.length >= c.most) return { did: 'used' };
    // written down first, so that nobody can slip in while the table is being asked
    const u = { d: device, name: name.slice(0, 20), at: this.now() };
    c.used.push(u);
    try { await this.keep(c); } catch (e) { c.used = c.used.filter((x) => x !== u); throw e; }
    return { did: 'ok', n: c.n };
  }

  // ---- from one player to another ----
  waiting(ref: string): number { return this.boxes.get(ref)?.size ?? 0; }
  async give(from: string, name: string, parcels: number, to: unknown, sum: unknown): Promise<{ did: string; left?: number }> {
    const n = Math.floor(Number(sum)), d = this.today();
    if (typeof to !== 'string' || !/^[2-9A-Z]{7}$/.test(to) || to === from) return { did: 'who' };
    if (!name) return { did: 'name' };
    if (parcels < GIVE.from) return { did: 'few' };
    if (!(n >= GIVE.least)) return { did: 'sum' };
    let g = this.given.get(from);
    if (!g || g.day !== d) this.given.set(from, (g = { day: d, n: 0, times: 0 }));
    if (g.n + n > GIVE.day || g.times >= GIVE.times) return { did: 'day', left: Math.max(0, g.times >= GIVE.times ? 0 : GIVE.day - g.n) };
    if (this.waiting(to) >= GIVE.box) return { did: 'full' };
    const x: Gift = { id: this.now().toString(36) + randomInt(36 ** 4).toString(36), to, from, name: name.slice(0, 20), n, at: this.now() };
    g.n += n; g.times++;
    try { await this.store.put([{ pk: 'gifts', sk: to + '#' + x.id, ...x, ttl: Math.floor(this.now() / 1000) + 60 * 86400 }]); } catch (e) { g.n -= n; g.times--; throw e; }
    this.box(to).set(x.id, x);
    return { did: 'ok', left: GIVE.day - g.n };
  }
  /** What lies there for him; `had` are those his game has already paid out. */
  async take(ref: string, had: unknown): Promise<{ did: string; gifts: { id: string; name: string; n: number }[] }> {
    const b = this.boxes.get(ref), done = (Array.isArray(had) ? had : []).slice(0, GIVE.box).map((k) => b?.get(String(k))).filter((g): g is Gift => !!g);
    if (done.length) {
      await this.store.put(done.map((g) => ({ pk: 'gifts', sk: ref + '#' + g.id, ...g, done: true, ttl: Math.floor(this.now() / 1000) + 3 * 86400 })));
      for (const g of done) b!.delete(g.id);
      if (!b!.size) this.boxes.delete(ref);
    }
    return { did: 'ok', gifts: [...(this.boxes.get(ref)?.values() ?? [])].map(({ id, name, n }) => ({ id, name, n })) };
  }
}
