// Who brought whom. Everybody who shares the game has a short name for his links (?d=K7P3XQ2), made from the number of his
// device but not leading back to it. A friend counts when he comes for the first time, and once more when he has
// delivered his first parcel: that is what the reward is for.
import { createHash } from 'node:crypto';
import { cleanName } from './names.ts';
import type { Item, Store } from './store.ts';

const LETTERS = '23456789ABCDEFGHJKMNPQRTUVWXYZ';
export const REF = /^[2-9A-HJKMNP-RT-Z]{7}$/;
export function refOf(id: string): string {
  const b = createHash('sha256').update('ref ' + id).digest();
  return Array.from({ length: 7 }, (_, i) => LETTERS[b[i] % LETTERS.length]).join('');
}

/** Where somebody came from. New ones go at the end: the numbers of old days are kept by place. */
export const SOURCES = ['direct', 'instagram', 'telegram', 'friend', 'google', 'facebook', 'tiktok', 'youtube', 'other'] as const;

export interface Host { ref: string; name: string; /** times he pressed "share", friends who came, friends who delivered */ shares: number; came: number; done: number }

export class Friends {
  hosts = new Map<string, Host>();
  private dirty = new Set<string>();
  private store: Store;
  constructor(store: Store) { this.store = store; }
  async load(): Promise<void> { for (const x of await this.store.all('top')) this.hosts.set(x.sk, { ref: x.sk, name: String(x.name ?? ''), shares: Number(x.shares) || 0, came: Number(x.came) || 0, done: Number(x.done) || 0 }); }

  /** He has pressed "share" so many times more. */
  shared(ref: string, name: string, times: number): void {
    const h = this.hosts.get(ref) ?? { ref, name: '', shares: 0, came: 0, done: 0 };
    h.shares += Math.min(20, times);
    h.name = cleanName(name) || h.name;
    this.hosts.set(ref, h);
    this.dirty.add(ref);
  }
  /** A link of somebody who never shared one is no link. */
  came(ref: string): boolean { const h = this.hosts.get(ref); if (!h) return false; h.came++; this.dirty.add(ref); return true; }
  done(ref: string): void { const h = this.hosts.get(ref); if (h) { h.done++; this.dirty.add(ref); } }
  of(ref: string): Host | undefined { return this.hosts.get(ref); }
  /** Those who brought most, first by friends who play, then by friends who came. */
  top(n: number): Host[] { return [...this.hosts.values()].sort((a, b) => b.done - a.done || b.came - a.came || b.shares - a.shares).slice(0, n); }
  rows(): Item[] { const r = [...this.dirty].map((k) => ({ pk: 'top', sk: k, ...this.hosts.get(k)! })); this.dirty.clear(); return r; }
}
