// Friends and groups. Everybody has a mark (friends.ts: refOf), and that is what friends know him by; the number of his
// device never leaves the server. Whoever goes on with his game on another telephone stays the same person: his old mark
// points to the new one.
//
// The rows (pk | sk):   f#<mark> | me      his friends, those who ask to be one, his group; or `to`, the mark he has now
//                       groups   | <id>    a group with its members
//                       say      | <id>    the last messages of a group
import { randomInt } from 'node:crypto';
import { fit } from './chat.ts';
import { cleanName, plain, rude } from './names.ts';
import type { Item, Store } from './store.ts';
import { COLOURS, GROUP, LETTERS, MAY, rank, type Club, type Down, type GroupCard, type Pal, type Role, type Said, type Tag } from './wire.ts';

interface Person { ref: string; name: string; n: number; list: string[]; asks: string[]; group: string; to: string; seen: number }
interface Man { name: string; n: number; role: Role; at: number; xp: number; wk: number }
interface Group { id: string; name: string; tag: string; col: number; open: boolean; made: number; xp: number; monday: string; men: Map<string, Man>; asks: string[]; bans: string[]; say: Said[]; next: number; meet: { x: number; z: number; by: string; till: number } | null; base: [number, number] | null; hour: number; off: boolean }

const FRIENDS = 100, SAY = 60, HOUR = 30 * 60_000, REF = /^[2-9A-HJKMNP-RT-Z]{7}$/, MEET = 15 * 60_000;
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v) => typeof v === 'string') : []);

export interface Where { on: boolean; room?: string }
export class Groups {
  people = new Map<string, Person>();
  groups = new Map<string, Group>();
  /** is he playing now, and in which city; tell him something at once; his letters over the car have changed */
  where: (ref: string) => Where = () => ({ on: false });
  push: (ref: string, d: Down) => void = () => {};
  tagged: (ref: string, group: string, g: Tag | null) => void = () => {};
  /** may he found a group? (a known Telegram account, once there is a bot) */
  known: (ref: string) => boolean = () => true;
  monday = '';
  private dirtyP = new Set<string>();
  /** at once, or with the next round: parcels alone can wait */
  private dirtyG = new Map<string, boolean>();
  private dirtyS = new Set<string>();
  private wrote = new Map<string, number[]>();
  private asking = new Map<string, Promise<Person>>();
  private store: Store;
  private now: () => number;
  constructor(store: Store, now: () => number = Date.now) { this.store = store; this.now = now; }

  async load(): Promise<void> {
    const say = new Map((await this.store.all('say')).map((x) => [x.sk, (Array.isArray(x.list) ? x.list : []) as Said[]]));
    for (const x of await this.store.all('groups')) {
      if (x.off) continue;
      const men = new Map(Object.entries((x.men ?? {}) as Record<string, Man>)), s = say.get(x.sk) ?? [];
      this.groups.set(x.sk, { id: x.sk, name: String(x.name), tag: String(x.tag), col: Number(x.col) || 0, open: !!x.open, made: Number(x.made) || 0, xp: Number(x.xp) || 0, monday: String(x.monday ?? ''), men, asks: strs(x.asks), bans: strs(x.bans), say: s, next: (s.at(-1)?.id ?? 0) + 1, meet: null, base: Array.isArray(x.base) ? (x.base as [number, number]) : null, hour: Number(x.hour) || 0, off: false });
    }
  }
  /** What has changed since the last time. `all`: also what could wait. */
  rows(all = false): Item[] {
    const out: Item[] = [], ttl = Math.floor(this.now() / 1000) + 400 * 86400;
    for (const r of this.dirtyP) { const p = this.people.get(r); if (p) out.push({ pk: 'f#' + r, sk: 'me', name: p.name, n: p.n, list: p.list, asks: p.asks, group: p.group, to: p.to, ttl }); }
    this.dirtyP.clear();
    for (const [id, soon] of this.dirtyG) {
      const g = this.groups.get(id);
      if (!g || !(soon || all)) continue;
      out.push({ pk: 'groups', sk: id, name: g.name, tag: g.tag, col: g.col, open: g.open, made: g.made, xp: g.xp, monday: g.monday, men: Object.fromEntries(g.men), asks: g.asks, bans: g.bans, base: g.base, hour: g.hour, off: g.off });
      this.dirtyG.delete(id);
      if (g.off) this.groups.delete(id);
    }
    for (const id of this.dirtyS) { const g = this.groups.get(id); if (g) out.push({ pk: 'say', sk: id, list: g.say, ttl: Math.floor(this.now() / 1000) + 30 * 86400 }); }
    this.dirtyS.clear();
    // nobody has asked for these for an hour: they can be read again
    for (const [r, p] of this.people) if (this.now() - p.seen > 3600_000) this.people.delete(r);
    return out;
  }
  private touch(g: Group, soon = true): void { this.dirtyG.set(g.id, soon || !!this.dirtyG.get(g.id)); }

  /** The person behind a mark; one with a newer mark is found under that. */
  person(ref: string): Promise<Person> {
    const p = this.people.get(ref);
    if (p) { p.seen = this.now(); return p.to ? this.person(p.to) : Promise.resolve(p); }
    let a = this.asking.get(ref);
    if (!a) {
      a = this.store.get('f#' + ref, 'me').then((x) => {
        const q: Person = { ref, name: String(x?.name ?? ''), n: Number(x?.n) || 0, list: strs(x?.list), asks: strs(x?.asks), group: String(x?.group ?? ''), to: String(x?.to ?? ''), seen: this.now() };
        this.people.set(ref, q);
        return q.to && q.to !== ref ? this.person(q.to) : q;
      }).finally(() => this.asking.delete(ref));
      this.asking.set(ref, a);
    }
    return a;
  }
  /** Without waiting: what is known of him already. */
  at(ref: string): Person | null { let p = this.people.get(ref); for (let i = 0; p?.to && i < 4; i++) p = this.people.get(p.to); return p && !p.to ? p : null; }
  tagOf(p: Person | null): Tag | null { const g = p?.group ? this.groups.get(p.group) : undefined; return g ? [g.tag, g.col] : null; }

  /** The same player goes on with another device: friends and group come along. */
  async moved(from: string, to: string): Promise<void> {
    if (from === to) return;
    const a = await this.person(from), b = await this.person(to);
    if (a.ref === b.ref || a.to || (!a.list.length && !a.asks.length && !a.group)) return;
    // whoever has made friends on the new device already keeps those as well
    b.list = [...new Set([...a.list, ...b.list])].filter((r) => r !== b.ref && r !== a.ref).slice(0, FRIENDS);
    b.asks = [...new Set([...a.asks, ...b.asks])].filter((r) => !b.list.includes(r) && r !== b.ref);
    b.name ||= a.name; b.n = Math.max(a.n, b.n);
    const g = a.group && !b.group ? this.groups.get(a.group) : undefined, m = g?.men.get(a.ref);
    if (g && m) { g.men.delete(a.ref); g.men.set(b.ref, m); b.group = g.id; this.touch(g); }
    a.list = []; a.asks = []; a.group = ''; a.to = b.ref;
    this.dirtyP.add(a.ref).add(b.ref);
  }

  private pal(ref: string, p = this.at(ref)): Pal { const w = this.where(p?.ref ?? ref); return { r: p?.ref ?? ref, name: p?.name ?? '', n: p?.n ?? 0, on: w.on, ...(w.room ? { room: w.room } : {}) }; }
  card(g: Group): GroupCard {
    let on = 0;
    for (const r of g.men.keys()) if (this.where(r).on) on++;
    return { id: g.id, name: g.name, tag: g.tag, col: g.col, open: g.open, n: g.men.size, xp: g.xp, wk: this.week(g), on };
  }
  /** ms its happy hour still lasts */
  private left(g: Group): number { return Math.max(0, g.hour + HOUR - this.now()); }
  own(ref: string): Down | null { const g = this.groups.get(this.at(ref)?.group ?? ''); return g ? { t: 'own', base: g.base, hour: this.left(g), rank: rank(g.xp), name: g.name, g: [g.tag, g.col] } : null; }
  private tellOwn(g: Group): void { const d = this.own([...g.men.keys()][0] ?? ''); if (d) this.all(g, d); }
  private week(g: Group): number { if (g.monday !== this.monday) return 0; let n = 0; for (const m of g.men.values()) n += m.wk; return n; }
  best(n = 30): GroupCard[] { return [...this.groups.values()].filter((g) => !g.off).map((g) => ({ g, w: this.week(g) })).sort((a, b) => b.w - a.w || b.g.xp - a.g.xp).slice(0, n).map((x) => this.card(x.g)); }

  /** He has delivered so many parcels: his group grows. */
  earned(ref: string, n: number): void {
    const g = this.groups.get(this.at(ref)?.group ?? ''), m = g?.men.get(this.at(ref)!.ref);
    if (!g || !m) return;
    if (g.monday !== this.monday) { g.monday = this.monday; for (const q of g.men.values()) q.wk = 0; }
    g.xp += n; m.xp += n; m.wk += n;
    this.touch(g, false);
  }

  /** One request: who asks (his own mark, name and parcels), what he wants to do, and what there is to see afterwards. */
  async ask(ref: string, name: string, n: number, x: Record<string, unknown>): Promise<Omit<Club, 'bot' | 'tg'>> {
    const p = await this.person(ref), nm = cleanName(name), out: Partial<Club> = {};
    if ((nm && nm !== p.name) || n > p.n) { p.name = nm || p.name; p.n = Math.max(n, p.n); if (p.list.length || p.group || p.asks.length) this.dirtyP.add(p.ref); }
    let did = typeof x.do === 'string' ? await this.act(p, x.do, x, out) : '';
    if (did && !p.name && did !== 'ok') did = 'name';
    const g = p.group ? this.groups.get(p.group) : undefined, me = g?.men.get(p.ref);
    if (p.group && !me) { p.group = ''; this.dirtyP.add(p.ref); }
    if (me && (me.name !== p.name || me.n !== p.n)) { me.name = p.name; me.n = p.n; this.touch(g!, false); }
    await Promise.all([...p.list, ...p.asks, ...(me && me.role ? g!.asks : [])].map((r) => this.person(r)));
    const pals = (l: string[]): Pal[] => l.map((r) => this.pal(r)).sort((a, b) => Number(b.on) - Number(a.on) || b.n - a.n), fresh = g?.monday === this.monday;
    return {
      did, me: p.ref, friends: pals(p.list), asks: pals(p.asks),
      group: g && me ? {
        ...this.card(g), role: me.role, ...(g.base ? { base: g.base } : {}), hour: this.left(g), had: this.now() - g.hour < 20 * 3600_000, asks: me.role ? pals(g.asks) : [], say: g.say, ...(g.meet && g.meet.till > this.now() ? { meet: { x: g.meet.x, z: g.meet.z, by: g.meet.by } } : {}),
        list: [...g.men].map(([r, m]) => ({ ...this.pal(r), name: m.name, n: m.n, role: m.role, xp: m.xp, wk: fresh ? m.wk : 0 })).sort((a, b) => Number(b.on) - Number(a.on) || b.role - a.role || b.wk - a.wk),
      } : null,
      ...(x.best ? { best: this.best() } : {}), ...out,
    };
  }

  private async act(p: Person, what: string, x: Record<string, unknown>, out: Partial<Club>): Promise<string> {
    const r = typeof x.r === 'string' && REF.test(x.r) ? x.r : '', id = typeof x.id === 'string' ? x.id : '';
    if (what === 'see') { // whoever has come by a link sees whose it was
      if (r) { const q = await this.person(r); if (q.ref !== p.ref && q.name) out.found = this.pal(q.ref, q); }
      const g = this.groups.get(id);
      if (g && !g.off) out.card = this.card(g);
      return '';
    }
    if (!p.name) return 'name';
    if (['ask', 'yes', 'no', 'drop'].includes(what)) return r ? this.friend(p, await this.person(r), what) : 'gone';
    if (what === 'make') return this.make(p, x);
    if (what === 'join') return this.join(p, id);
    const g = this.groups.get(p.group), me = g?.men.get(p.ref);
    if (!g || !me || g.off) return 'gone';
    if (what === 'say') {
      const t = this.now(), mine = (this.wrote.get(p.ref) ?? []).filter((v) => t - v < 60_000);
      if (mine.length >= 12 || t - (mine.at(-1) ?? 0) < 1200) return 'slow';
      const f = fit(String(x.text ?? '').slice(0, 600));
      if ('no' in f) return f.no;
      mine.push(t); this.wrote.set(p.ref, mine);
      this.write(g, p.ref, p.name, f.ok);
      return 'ok';
    }
    if (what === 'leave') { this.out(g, p.ref); return 'ok'; }
    if (what === 'hush') { const s = g.say.find((m) => m.id === Number(x.m)); if (!s || (!me.role && s.r !== p.ref)) return 'gone'; g.say = g.say.filter((m) => m !== s); this.dirtyS.add(g.id); return 'ok'; }
    if (!me.role) return 'may';
    if (what === 'set') {
      const col = Number(x.col);
      if (typeof x.open === 'boolean') g.open = x.open;
      if (COLOURS[col] && rank(g.xp) >= MAY.colour) { g.col = col; for (const q of g.men.keys()) this.tagged(q, g.id, [g.tag, g.col]); }
      this.touch(g);
      return 'ok';
    }
    if (what === 'base') {
      const [bx, bz] = [Number(x.x), Number(x.z)];
      if (rank(g.xp) < MAY.base || !(Math.abs(bx) < 4000 && Math.abs(bz) < 4000)) return 'may';
      g.base = [Math.round(bx), Math.round(bz)];
      this.touch(g); this.tellOwn(g);
      return 'ok';
    }
    if (what === 'hour') { // twice the money for driving together, once a day
      if (rank(g.xp) < MAY.hour || this.now() - g.hour < 20 * 3600_000) return 'may';
      g.hour = this.now();
      this.touch(g); this.tellOwn(g);
      return 'ok';
    }
    if (!r) return 'gone';
    const q = await this.person(r), him = g.men.get(q.ref);
    if (what === 'let' || what === 'deny') {
      if (!g.asks.includes(q.ref)) return 'gone';
      if (what === 'let' && g.men.size >= GROUP[rank(g.xp)].most) return 'full';
      g.asks = g.asks.filter((v) => v !== q.ref);
      this.touch(g);
      if (what === 'let') { if (q.group) return 'busy'; this.enter(g, q); this.push(q.ref, { t: 'club', k: 'in', name: g.name }); }
      return 'ok';
    }
    if (!him || q.ref === p.ref) return 'gone';
    // an admin can make others admins and send members away; only the owner can do that to an admin
    if (what === 'up') { if (him.role) return 'may'; him.role = 1; this.touch(g); this.push(q.ref, { t: 'club', k: 'role', name: g.name }); return 'ok'; }
    if (me.role <= him.role) return 'may';
    if (what === 'down') { him.role = 0; this.touch(g); return 'ok'; }
    if (what === 'own') { him.role = 2; me.role = 1; this.touch(g); this.push(q.ref, { t: 'club', k: 'role', name: g.name }); return 'ok'; }
    if (what === 'kick') { this.out(g, q.ref); g.bans = [...g.bans.filter((v) => v !== q.ref), q.ref].slice(-50); this.push(q.ref, { t: 'club', k: 'out', name: g.name }); return 'ok'; }
    return 'gone';
  }

  private friend(p: Person, q: Person, what: string): string {
    if (p.ref === q.ref) return 'self';
    if (what === 'drop' || what === 'no') {
      p.list = p.list.filter((v) => v !== q.ref); p.asks = p.asks.filter((v) => v !== q.ref);
      if (what === 'drop') { q.list = q.list.filter((v) => v !== p.ref); this.dirtyP.add(q.ref); }
      this.dirtyP.add(p.ref);
      return 'ok';
    }
    if (p.list.includes(q.ref)) return 'ok';
    if (p.list.length >= FRIENDS || q.list.length >= FRIENDS) return 'full';
    // he has asked as well, so both want it
    if (p.asks.includes(q.ref)) {
      p.asks = p.asks.filter((v) => v !== q.ref); q.asks = q.asks.filter((v) => v !== p.ref);
      p.list.push(q.ref); q.list.push(p.ref);
      this.dirtyP.add(p.ref).add(q.ref);
      this.push(q.ref, { t: 'club', k: 'yes', name: p.name });
      return 'ok';
    }
    if (what === 'yes') return 'gone';
    if (!q.asks.includes(p.ref)) { q.asks = [...q.asks, p.ref].slice(-40); this.dirtyP.add(q.ref); this.push(q.ref, { t: 'club', k: 'ask', name: p.name }); }
    return 'asked';
  }

  private make(p: Person, x: Record<string, unknown>): string {
    if (p.group) return 'busy';
    if (!this.known(p.ref)) return 'tg';
    const name = String(x.name ?? '').normalize('NFC').replace(/[^\p{L}\p{N} '‘’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20).trim(), tag = String(x.tag ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4), col = Number(x.col);
    if (name.length < 3 || tag.length < 2) return 'short';
    if (rude(name) || rude(tag) || /admin|moder|tezbor|fargo|depo/.test(plain(name + ' ' + tag))) return 'rude';
    const low = plain(name);
    for (const g of this.groups.values()) if (!g.off && (plain(g.name) === low || g.tag === tag)) return 'taken';
    let id = '';
    do id = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (this.groups.has(id));
    const g: Group = { id, name, tag, col: COLOURS[col] ? col : 0, open: x.open !== false, made: this.now(), xp: 0, monday: this.monday, men: new Map(), asks: [], bans: [], say: [], next: 1, meet: null, base: null, hour: 0, off: false };
    this.groups.set(id, g);
    this.enter(g, p, 2);
    return 'ok';
  }
  private join(p: Person, id: string): string {
    const g = this.groups.get(id);
    if (!g || g.off) return 'gone';
    if (p.group) return p.group === id ? 'ok' : 'busy';
    if (g.bans.includes(p.ref)) return 'may';
    if (g.men.size >= GROUP[rank(g.xp)].most) return 'full';
    if (g.open) { this.enter(g, p); for (const [r, m] of g.men) if (m.role && r !== p.ref) this.push(r, { t: 'club', k: 'in', name: p.name, text: g.name }); return 'ok'; }
    if (!g.asks.includes(p.ref)) { g.asks = [...g.asks, p.ref].slice(-40); this.touch(g); for (const [r, m] of g.men) if (m.role) this.push(r, { t: 'club', k: 'ask', name: p.name, text: g.name }); }
    return 'asked';
  }
  private enter(g: Group, p: Person, role: Role = 0): void {
    g.men.set(p.ref, { name: p.name, n: p.n, role, at: this.now(), xp: 0, wk: 0 });
    g.asks = g.asks.filter((v) => v !== p.ref);
    p.group = g.id;
    this.dirtyP.add(p.ref); this.touch(g);
    this.tagged(p.ref, g.id, [g.tag, g.col]);
  }
  private out(g: Group, ref: string): void {
    const m = g.men.get(ref), p = this.at(ref);
    g.men.delete(ref);
    if (p) { p.group = ''; this.dirtyP.add(p.ref); }
    this.tagged(ref, '', null);
    if (!g.men.size) g.off = true;
    // the next one is an admin, or else whoever has been there longest
    else if (m?.role === 2) [...g.men.values()].sort((a, b) => b.role - a.role || a.at - b.at)[0].role = 2;
    this.touch(g);
  }
  private write(g: Group, r: string, name: string, text: string): void {
    g.say = [...g.say, { id: g.next++, r, name, text, t: this.now() }].slice(-SAY);
    this.dirtyS.add(g.id);
    this.all(g, { t: 'club', k: 'say', name, text }, r);
  }
  /** Everybody in the group who is playing. */
  private all(g: Group, d: Down, but = ''): void { for (const r of g.men.keys()) if (r !== but) this.push(r, d); }
  /** He calls the others: to a contest in his city, or to a place there. */
  call(ref: string, d: Down): void { const p = this.at(ref), g = this.groups.get(p?.group ?? ''); if (g) this.all(g, d, p!.ref); }
  meet(ref: string, x: number, z: number, room: string): void {
    const p = this.at(ref), g = this.groups.get(p?.group ?? '');
    if (!p || !g) return;
    g.meet = { x, z, by: p.name, till: this.now() + MEET };
    for (const r of g.men.keys()) if (r !== p.ref) { if (this.where(r).room === room) this.push(r, { t: 'meet', by: p.name, x, z, g: 1 }); else this.push(r, { t: 'club', k: 'come', name: p.name, room }); }
  }
  /** Those who should be in the same city: his group and his friends. */
  near(ref: string): string[] { const p = this.at(ref), g = this.groups.get(p?.group ?? ''); return p ? [...(g ? g.men.keys() : []), ...p.list].filter((r) => r !== p.ref) : []; }

  // ---- for the admin's page ----
  overview(): object[] { return [...this.groups.values()].filter((g) => !g.off).sort((a, b) => b.men.size - a.men.size || b.xp - a.xp).slice(0, 300).map((g) => ({ ...this.card(g), made: g.made, owner: [...g.men.values()].find((m) => m.role === 2)?.name ?? '', say: g.say.slice(-60) })); }
  remove(id: string): boolean { const g = this.groups.get(id); if (!g) return false; for (const r of [...g.men.keys()]) { this.push(r, { t: 'club', k: 'out', name: g.name }); this.tagged(r, '', null); const p = this.at(r); if (p) { p.group = ''; this.dirtyP.add(p.ref); } } g.men.clear(); g.off = true; this.touch(g); return true; }
  hush(id: string, m: number): boolean { const g = this.groups.get(id); if (!g) return false; g.say = g.say.filter((s) => s.id !== m); this.dirtyS.add(id); return true; }
}
