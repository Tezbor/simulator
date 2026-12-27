// The players' chat. Everybody may read. Whoever has delivered a parcel may vote and react, after three he may write.
// Nobody is the boss: a message that more people dislike than like disappears for all, and the word of an experienced
// player weighs more. Whoever is voted out again and again is silent for a while.
//
// One person stands above that: the admin, who has a password. He can pin messages, write to everybody and take any message away.
//
// The rows (pk | sk):   chat | <number>   a message, for a week; a pinned one until it is unpinned
//                       admin | key       the salted hash of the admin's password, put there by hand
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { refOf } from './friends.ts';
import { cleanName, plain, rude } from './names.ts';
import type { Item, Store } from './store.ts';
import type { Shown } from './wire.ts';

export const FACES = ['❤️', '😂', '🔥', '👏', '😮'] as const;
/** parcels until one may vote and react, write, and until his vote weighs three */
export const MAY = { vote: 1, write: 3, elder: 100 };
/** an elder has also really been here so long, by the server's own clock (seconds) */
const PLAYED = 3600;
export const HIDE = 3;
/** where a message without a city was written: there was only one */
const HOME = 'toshkent';
const LONG = 160, KEEP = 200, GAP = 4000, BURST = 8, SPAN = 5 * 60_000, STRIKES = 3, SILENT = 60 * 60_000, DAY = 86400_000;

export interface Speaker { id: string; name: string; parcels: number; sec: number }
interface Msg { /** the city it was written in; the admin speaks to all of them */ at: string; id: number; t: number; by: string; name: string; n: number; text: string; re: number; votes: Map<string, number>; faces: Map<string, number>; /** written by the admin; when it was pinned (0: not); taken away by the admin */ adm: boolean; pin: number; off: boolean }

/** No telephone numbers, cards or links: many of the players are children. */
const PRIVATE = /https?:|www\.|t\.me|@\w{3}|\b[a-z0-9-]+\.(uz|ru|com|net|org|me|io|gg|ly|tv)\b/i;
export function fit(text: string): { ok: string } | { no: 'empty' | 'private' | 'rude' } {
  const s = text.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Co}]/gu, (c) => (c === '\u200d' ? c : ' ')).replace(/\s+/g, ' ').replace(/(.)\1{5,}/gu, '$1$1$1').trim().slice(0, LONG).trim();
  if (!/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(s)) return { no: 'empty' };
  if (PRIVATE.test(s) || (s.replace(/[\s().+-]/g, '').match(/\d{7,}/) ?? null)) return { no: 'private' };
  return rude(s) ? { no: 'rude' } : { ok: s };
}

export class Chat {
  list: Msg[] = [];
  /** written today, for the numbers */
  count = 0;
  private next = 1;
  private dirty = new Set<number>();
  private wrote = new Map<string, number[]>();
  private strikes = new Map<string, number[]>();
  private key: { salt: string; hash: string } | null = null;
  private tries = 0;
  private store: Store;
  private now: () => number;
  constructor(store: Store, now: () => number = Date.now) { this.store = store; this.now = now; }

  async load(): Promise<void> {
    const k = await this.store.get('admin', 'key');
    this.key = k?.hash ? { salt: String(k.salt ?? ''), hash: String(k.hash) } : null;
    const every = await this.store.all('chat'), many = new Map<string, number>(), rows = every.reverse().filter((x) => { const c = String(x.at ?? HOME), n = (many.get(c) ?? 0) + 1; many.set(c, n); return x.pin || n <= KEEP; }).reverse(), pairs = (x: unknown): Map<string, number> => new Map(Object.entries((x ?? {}) as Record<string, number>));
    this.list = rows.map((x) => ({ id: Number(x.id), t: Number(x.t), by: String(x.by), name: String(x.name ?? ''), at: String(x.at ?? HOME), n: Number(x.n) || 0, text: String(x.text ?? ''), re: Number(x.re) || 0, votes: pairs(x.votes), faces: pairs(x.faces), adm: !!x.adm, pin: Number(x.pin) || 0, off: !!x.off }));
    this.next = (this.list.at(-1)?.id ?? 0) + 1;
  }
  rows(): Item[] {
    const out = this.list.filter((m) => this.dirty.has(m.id)).map((m) => ({ pk: 'chat', sk: String(m.id).padStart(10, '0'), id: m.id, t: m.t, by: m.by, name: m.name, at: m.at, n: m.n, text: m.text, re: m.re, votes: Object.fromEntries(m.votes), faces: Object.fromEntries(m.faces), adm: m.adm, pin: m.pin, off: m.off, ...(m.pin ? {} : { ttl: Math.floor(Math.max(m.t, this.now() - 6 * DAY) / 1000) + 7 * 86400 }) }));
    this.dirty.clear();
    return out;
  }
  get last(): number { return this.list.findLast((m) => !this.hidden(m))?.id ?? 0; }

  private sum(m: Msg): number { let s = 0; for (const v of m.votes.values()) s += v; return s; }
  private hidden(m: Msg): boolean { return m.off || (!m.adm && !m.pin && this.sum(m) <= -HIDE); }

  // ---- the admin ----
  minute(): void { this.tries = 0; }
  private pass(id: string): string { return createHmac('sha256', this.key!.hash).update('admin ' + id).digest('base64url'); }
  /** The right password gives this device a pass; it is worth nothing on another one, nor after the password has changed. */
  enter(id: string, password: string): string {
    if (!this.key || ++this.tries > 10) return '';
    return timingSafeEqual(createHash('sha256').update(this.key.salt + password.trim()).digest(), Buffer.from(this.key.hash, 'hex')) ? this.pass(id) : '';
  }
  admin(id: string, pass: unknown): boolean {
    if (!this.key || typeof pass !== 'string' || pass.length !== 43) return false;
    return timingSafeEqual(Buffer.from(pass), Buffer.from(this.pass(id)));
  }
  pin(id: number, on: boolean): 'ok' | 'gone' { const m = this.list.find((x) => x.id === id); if (!m) return 'gone'; m.pin = on ? this.now() : 0; this.dirty.add(id); return 'ok'; }
  remove(id: number, on: boolean): 'ok' | 'gone' { const m = this.list.find((x) => x.id === id); if (!m) return 'gone'; m.off = on; if (on) m.pin = 0; this.dirty.add(id); return 'ok'; }
  /** The admin's word: no limits, links are allowed, and it is pinned if he likes. */
  announce(id: string, text: string, pin: boolean, re = 0): 'ok' | 'empty' {
    const s = text.replace(/\s+/g, ' ').trim().slice(0, 400);
    if (!s) return 'empty';
    this.add({ at: '', by: refOf(id), name: 'Admin', n: 0, text: s, re, adm: true, pin: pin ? this.now() : 0 });
    return 'ok';
  }
  private add(m: Pick<Msg, 'at' | 'by' | 'name' | 'n' | 'text' | 're' | 'adm' | 'pin'>): void {
    const x: Msg = { ...m, id: this.next++, t: this.now(), re: this.list.some((q) => q.id === m.re) ? m.re : 0, votes: new Map(), faces: new Map(), off: false };
    this.list.push(x);
    // the oldest one of this city that is not pinned makes room
    if (this.list.filter((q) => q.at === x.at).length > KEEP) { const i = this.list.findIndex((q) => !q.pin && q.at === x.at); if (i >= 0) this.list.splice(i, 1); }
    this.dirty.add(x.id);
    this.count++;
  }
  static elder(p: Speaker): boolean { return p.parcels >= MAY.elder && p.sec >= PLAYED; }

  /** The latest messages as this reader sees them: of one city, or of all. */
  read(me: string, boss = false, at = ''): Shown[] {
    const here = at ? this.list.filter((m) => m.at === at || !m.at) : this.list, from = here.length - 80;
    return here.filter((m, i) => (i >= from || m.pin) && (!m.off || boss)).map((m) => {
      const hid = this.hidden(m), faces = FACES.map(() => 0);
      for (const f of m.faces.values()) faces[f]++;
      return { id: m.id, t: m.t, by: m.by, name: m.name, at: m.at, n: m.n, text: hid && !boss ? '' : m.text, up: this.sum(m), my: Math.sign(m.votes.get(me) ?? 0), faces: hid ? [] : faces, face: m.faces.get(me) ?? -1, ...(hid ? { hid: true as const } : {}), ...(m.re ? { re: m.re } : {}), ...(m.adm ? { adm: true as const } : {}), ...(m.pin ? { pin: true as const } : {}) };
    });
  }
  /** Until when somebody has to be silent (ms), or 0. */
  silent(by: string): number { const s = (this.strikes.get(by) ?? []).filter((t) => this.now() - t < DAY); return s.length >= STRIKES ? Math.max(0, s.at(-1)! + SILENT - this.now()) && s.at(-1)! + SILENT : 0; }

  write(p: Speaker, text: string, re = 0, at = HOME): 'ok' | 'few' | 'name' | 'slow' | 'silent' | 'again' | 'empty' | 'private' | 'rude' {
    const by = refOf(p.id), t = this.now(), name = cleanName(p.name);
    if (p.parcels < MAY.write) return 'few';
    // nobody may look like the admin
    if (!name || /admin|moder|tezbor|fargo/.test(plain(name))) return 'name';
    if (this.silent(by)) return 'silent';
    const mine = (this.wrote.get(by) ?? []).filter((x) => t - x < SPAN);
    if (mine.length >= BURST || t - (mine.at(-1) ?? 0) < GAP) return 'slow';
    const f = fit(text);
    if ('no' in f) return f.no;
    if (this.list.slice(-12).some((m) => m.by === by && m.text.toLowerCase() === f.ok.toLowerCase())) return 'again';
    mine.push(t); this.wrote.set(by, mine);
    this.add({ at, by, name, n: p.parcels, text: f.ok, re, adm: false, pin: 0 });
    return 'ok';
  }

  /** `v`: 1 for it, -1 against it, 0 takes the vote back. */
  vote(p: Speaker, id: number, v: number): 'ok' | 'few' | 'gone' {
    const m = this.list.find((x) => x.id === id), by = refOf(p.id);
    if (p.parcels < MAY.vote) return 'few';
    if (!m || m.by === by) return 'gone';
    const was = this.hidden(m);
    if (v) m.votes.set(by, Math.sign(v) * (Chat.elder(p) ? 3 : 1)); else m.votes.delete(by);
    this.dirty.add(id);
    if (!was && this.hidden(m)) this.strikes.set(m.by, [...(this.strikes.get(m.by) ?? []), this.now()]);
    else if (was && !this.hidden(m)) this.strikes.get(m.by)?.pop();
    return 'ok';
  }
  react(p: Speaker, id: number, face: number): 'ok' | 'few' | 'gone' {
    const m = this.list.find((x) => x.id === id), by = refOf(p.id);
    if (p.parcels < MAY.vote) return 'few';
    if (!m || !FACES[face]) return 'gone';
    if (m.faces.get(by) === face) m.faces.delete(by); else m.faces.set(by, face);
    this.dirty.add(id);
    return 'ok';
  }
}
