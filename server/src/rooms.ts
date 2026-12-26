// The shared city: up to so many couriers drive round in one, and when it is full the next one opens. The server passes on
// where everybody is and keeps the race; streets, parcels and money are each player's own. Nothing here is written down:
// after a restart the games come back by themselves and bring the name of their city along.
import { randomInt } from 'node:crypto';
import { cleanName } from './names.ts';
import { CODE, GARAGE, LETTERS, RACE, SHUT, SIZE, SPEECH, STATE, STATES, VOICE, WIRE, type Down, type Look, type Parked, type Race, type Score, type Who } from './wire.ts';

/** One player's connection. `waiting`: bytes that have not gone out yet. */
export interface Line { send(data: string | Uint8Array): void; close(code: number): void; readonly waiting: number }

/** metres within which every move is passed on; those further away come once a second, for the map */
const NEAR = 180, EARSHOT = 150;
/** ms: how long a score waits for somebody whose line broke, and after how much silence a line counts as broken */
const KEEP = 60_000, SILENT = 20_000;
/** places in every city that only a friend's link can fill */
const FRIENDS = 4;
/** how many hear somebody who talks: the nearest, never a whole crowd */
const EARS = 3;

export class Player {
  id = 0; key = ''; name = ''; car = ''; logo = ''; plate = ''; n = 0; m = 0;
  park: Parked | null = null;
  state = new Uint8Array(SIZE);
  view = new DataView(this.state.buffer);
  /** another number with every move; `seen` is what this player has been told of the others */
  seq = 0;
  seen = new Uint32Array(256);
  heard = 0;
  /** what he may still send in this second */
  left = 40; does = 4; words = 24;
  /** his microphone has been counted */
  counted = false;
  /** he talks with those beside him, and hears them */
  mic = false;
  /** hears them, but has silenced himself */
  still = false;
  told = true;
  room: Room | null = null;
  line: Line;
  constructor(line: Line) { this.line = line; }
  get x(): number { return this.view.getInt16(4) / 16; }
  get z(): number { return this.view.getInt16(6) / 16; }
  get where(): number { return this.view.getUint8(1) & 3; }
  who(): Who { return { id: this.id, name: this.name, car: this.car, logo: this.logo, plate: this.plate, n: this.n, m: this.m, park: this.park, ...(this.mic ? { mic: true, still: this.still } : {}) }; }
}

interface Gone { id: number; n: number; m: number; at: number }
interface Contest { s: 'call' | 'run' | 'end'; by: number; till: number; in: Set<number>; base: Map<number, [number, number]>; end: Map<number, { name: string; n: number; m: number }>; dirty: boolean }
interface Room { code: string; list: Map<number, Player>; gone: Map<string, Gone>; race: Contest | null; empty: number }

const text = (x: unknown, re: RegExp): string => (typeof x === 'string' && re.test(x) ? x : '');
const whole = (x: unknown, most: number): number => { const n = Math.round(Number(x)); return n > 0 ? Math.min(n, most) : 0; };
const look = (x: Record<string, unknown>): Look => ({ name: cleanName(typeof x.name === 'string' ? x.name.slice(0, 60) : ''), car: text(x.car, /^[a-z0-9_-]{1,16}$/i), logo: text(x.logo, /^[a-z]{1,10}$/), plate: text(x.plate, /^[0-9A-Z ]{1,14}$/) });
const spot = (x: unknown): Parked | null => (Array.isArray(x) && x.length === 3 && x.every((n) => typeof n === 'number' && Math.abs(n) < 4000) ? [x[0], x[1], x[2]] : null);

export class Rooms {
  rooms = new Map<string, Room>();
  max: number;
  most: number;
  /** for the numbers: somebody has come in (with the name of a city or without), a race has begun */
  onJoin: (key: string, named: boolean) => void = () => {};
  onRace: () => void = () => {};
  onMic: () => void = () => {};
  /** the one switch for all microphones: when it is off, nobody is offered the button */
  talk = true;
  private n = 0;
  private moves = 0;
  private now: () => number;
  constructor(max = 20, most = 60, now: () => number = Date.now) { this.max = Math.min(max, 200); this.most = most; this.now = now; }

  /** How many are in a city now, and how many cities there are. */
  get players(): number { let n = 0; for (const r of this.rooms.values()) n += r.list.size; return n; }
  get sizes(): number[] { return [...this.rooms.values()].map((r) => r.list.size).filter(Boolean).sort((a, b) => b - a); }

  // ---- coming and going ---------------------------------------------------------------------------

  /** The first word of a new line. Null when there is nothing to be done with it. */
  hello(line: Line, x: Record<string, unknown>): Player | null {
    if (x.t !== 'hi') return null;
    if (x.v !== WIRE) { line.send(JSON.stringify({ t: 'old' } satisfies Down)); return null; }
    const p = new Player(line), key = text(x.key, /^[A-Za-z0-9_-]{8,24}$/), code = text(x.room, CODE);
    if (!key) return null;
    p.key = key;
    p.heard = this.now();
    let room = code ? this.rooms.get(code) ?? this.found(code) : null, full = false;
    const again = room && [...room.list.values()].find((q) => q.key === key), was = room?.gone.get(key);
    // the same page once more, before anybody noticed that its line had broken
    if (again) { p.id = again.id; p.n = again.n; p.m = again.m; again.room = null; again.line.close(SHUT.taken); room!.list.delete(again.id); }
    else if (was) { p.id = was.id; p.n = was.n; p.m = was.m; room!.gone.delete(key); }
    if (room && !p.id && room.list.size >= this.max) { full = true; room = null; }
    room ??= this.open();
    if (!room) return null;
    p.id ||= this.number(room);
    Object.assign(p, look(x));
    p.name = this.unlike(room, p);
    p.room = room;
    p.state[1] = GARAGE;
    room.empty = 0;
    this.say(room, { t: 'new', who: p.who(), back: !!again || !!was });
    room.list.set(p.id, p);
    this.tell(p, { t: 'in', id: p.id, room: room.code, max: this.max, full, who: [...room.list.values()].filter((q) => q !== p).map((q) => q.who()), race: this.raceOf(room), now: this.now(), talk: this.talk });
    this.onJoin(key, !!code);
    return p;
  }

  leave(p: Player): void {
    const r = p.room;
    if (!r) return;
    p.room = null;
    r.list.delete(p.id);
    r.gone.set(p.key, { id: p.id, n: p.n, m: p.m, at: this.now() });
    if (!r.list.size) r.empty = this.now();
    this.say(r, { t: 'bye', id: p.id });
  }

  /** The city with the most people that still has room for a stranger, or a new one. */
  private open(): Room | null {
    let best: Room | null = null;
    for (const r of this.rooms.values()) if (r.list.size < Math.max(1, this.max - FRIENDS) && (!best || r.list.size > best.list.size)) best = r;
    if (best) return best;
    let code = '';
    do code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (this.rooms.has(code));
    return this.found(code);
  }
  private found(code: string): Room | null {
    if (this.rooms.size >= this.most) return null;
    const r: Room = { code, list: new Map(), gone: new Map(), race: null, empty: this.now() };
    this.rooms.set(code, r);
    return r;
  }
  private number(r: Room): number {
    const kept = new Set([...r.gone.values()].map((g) => g.id));
    for (let i = 1; i < 256; i++) if (!r.list.has(i) && !kept.has(i)) return i;
    for (let i = 1; i < 256; i++) if (!r.list.has(i)) return i;
    return 255;
  }
  /** Two of the same name in one city: the second is "Sardor 2". */
  private unlike(r: Room, p: Player): string {
    if (!p.name) return '';
    const taken = new Set([...r.list.values()].filter((q) => q !== p).map((q) => q.name));
    let n = p.name;
    for (let i = 2; taken.has(n); i++) n = p.name + ' ' + i;
    return n;
  }

  // ---- what they send -----------------------------------------------------------------------------

  /** Where he is now, or something he says. */
  moved(p: Player, d: Uint8Array): void {
    if (d[0] === VOICE) { this.spoke(p, d); return; }
    if (d.length !== SIZE || d[0] !== STATE || !this.allow(p)) return;
    p.heard = this.now();
    p.state.set(d);
    p.state[0] = p.id;
    // one count for everybody: a number that somebody has seen never comes back on another player
    p.seq = this.moves = (this.moves + 1) >>> 0 || 1;
  }

  said(p: Player, x: Record<string, unknown>): void {
    const r = p.room;
    if (!r || !this.allow(p)) return;
    p.heard = this.now();
    if (x.t === 'echo') { this.tell(p, { t: 'echo', c: Number(x.c) || 0, now: this.now() }); return; }
    if (x.t === 'me') {
      Object.assign(p, look(x));
      p.name = this.unlike(r, p);
      this.say(r, { t: 'me', id: p.id, name: p.name, car: p.car, logo: p.logo, plate: p.plate }, p);
    } else if (x.t === 'park') {
      p.park = spot(x.at);
      this.say(r, { t: 'park', id: p.id, at: p.park }, p);
    } else if (x.t === 'do') {
      const k = text(x.k, /^[a-z0-9.]{1,16}$/);
      if (!k || p.does <= 0) return;
      p.does--;
      const m = JSON.stringify({ t: 'do', id: p.id, k } satisfies Down);
      for (const q of r.list.values()) if (q !== p && this.apart(p, q) < EARSHOT) q.line.send(m);
    } else if (x.t === 'sum') {
      p.n = Math.max(p.n, whole(x.n, 9999)); p.m = Math.max(p.m, whole(x.m, 1e10));
      p.told = false;
      if (r.race?.s === 'run' && r.race.in.has(p.id)) r.race.dirty = true;
    } else if (x.t === 'mic') {
      const on = !!x.on && this.talk, still = on && !!x.still, spoke = p.mic && !p.still;
      if (p.mic === on && p.still === still) return;
      p.mic = on; p.still = still;
      if (on && !still && !spoke && !p.counted) { p.counted = true; this.onMic(); }
      this.say(r, { t: 'mic', id: p.id, on, still }, p);
    } else if (x.t === 'race') this.call(r, p);
    else if (x.t === 'join' && r.race?.s === 'call' && !r.race.in.has(p.id)) { r.race.in.add(p.id); this.spread(r); }
  }
  /** A piece of speech: at once to the nearest few who want to talk, and then it is gone. */
  spoke(p: Player, d: Uint8Array): void {
    const r = p.room;
    if (!r || !p.mic || p.still || d.length !== SPEECH.size || --p.words < 0) return;
    p.heard = this.now();
    const near: [number, Player][] = [];
    for (const q of r.list.values()) { if (q === p || !q.mic || q.where === GARAGE) continue; const a = this.apart(p, q); if (a < SPEECH.reach) near.push([a, q]); }
    d[1] = p.id;
    for (const [, q] of near.sort((a, b) => a[0] - b[0]).slice(0, EARS)) if (q.line.waiting < 6000) q.line.send(d);
  }
  /** Nobody may drown the others: a game sends about twenty things a second. */
  private allow(p: Player): boolean {
    if (--p.left > 0) return true;
    if (p.left < -200) p.line.close(SHUT.noise);
    return false;
  }
  private apart(a: Player, b: Player): number { return Math.hypot(a.x - b.x, a.z - b.z); }

  // ---- the race -----------------------------------------------------------------------------------

  private call(r: Room, p: Player): void {
    if (r.race && r.race.s !== 'end') return;
    r.race = { s: 'call', by: p.id, till: this.now() + RACE.call, in: new Set([p.id]), base: new Map(), end: new Map(), dirty: false };
    this.spread(r);
  }
  private scores(r: Room, c: Contest): Score[] {
    const list: Score[] = [];
    if (c.s === 'end') for (const [id, e] of c.end) list.push([id, e.n, e.m]);
    else for (const [id, [n, m]] of c.base) {
      const p = c.in.has(id) ? r.list.get(id) ?? [...r.gone.values()].find((g) => g.id === id) : null;
      if (p) list.push([id, p.n - n, p.m - m]);
    }
    return list.sort((a, b) => b[2] - a[2] || b[1] - a[1]);
  }
  private raceOf(r: Room): Race | null {
    const c = r.race;
    if (!c) return null;
    const out: Race = { s: c.s, by: c.by, left: Math.max(0, c.till - this.now()), in: [...c.in], list: this.scores(r, c) };
    if (c.s === 'end') out.names = Object.fromEntries([...c.end].map(([id, e]) => [id, e.name]));
    return out;
  }
  private spread(r: Room, off = false): void { this.say(r, { t: 'race', race: off ? { s: 'off', by: 0, left: 0, in: [], list: [] } : this.raceOf(r) }); if (r.race) r.race.dirty = false; }

  private contest(r: Room, c: Contest, t: number): void {
    if (c.s === 'call') {
      if (t < c.till) return;
      for (const id of c.in) if (!r.list.has(id)) c.in.delete(id);
      // alone it is no race
      if (c.in.size < 2) { r.race = null; this.spread(r, true); return; }
      c.s = 'run'; c.till = t + RACE.run;
      for (const id of c.in) { const p = r.list.get(id)!; c.base.set(id, [p.n, p.m]); }
      this.onRace();
      this.spread(r);
    } else if (c.s === 'run') {
      // whoever has been away for too long is out of it
      for (const id of c.in) if (!r.list.has(id) && ![...r.gone.values()].some((g) => g.id === id)) { c.in.delete(id); c.dirty = true; }
      if (t >= c.till || c.in.size === 0) {
        for (const [id, n, m] of this.scores(r, c)) c.end.set(id, { name: r.list.get(id)?.name ?? '', n, m });
        c.s = 'end'; c.till = t + RACE.rest;
        this.spread(r);
      } else if (c.dirty) this.spread(r);
    } else if (t >= c.till) r.race = null;
  }

  // ---- the clock ----------------------------------------------------------------------------------

  /** Twenty times a second: everybody hears where the others are, those near by at once. */
  tick(): void {
    this.n++;
    for (const r of this.rooms.values()) {
      if (r.list.size < 2) continue;
      const all = [...r.list.values()];
      for (const v of all) {
        // a line that cannot keep up gets nothing new until it has caught up
        if (v.line.waiting > 20_000) continue;
        let out: Uint8Array | null = null, k = 0;
        for (const o of all) {
          if (o === v || !o.seq || v.seen[o.id] === o.seq) continue;
          if ((this.n + o.id) % 20 && (o.where === GARAGE || v.where === GARAGE || this.apart(v, o) > NEAR)) continue;
          out ??= new Uint8Array(1 + all.length * SIZE);
          out.set(o.state, 1 + k * SIZE);
          v.seen[o.id] = o.seq;
          k++;
        }
        if (!out) continue;
        out[0] = STATES;
        v.line.send(out.subarray(0, 1 + k * SIZE));
      }
    }
  }

  /** Once a second: scores, races, and those who have fallen silent. */
  second(): void {
    const t = this.now();
    for (const r of this.rooms.values()) {
      for (const p of [...r.list.values()]) {
        p.left = Math.min(80, Math.max(0, p.left) + 40);
        p.does = 4;
        p.words = Math.min(36, Math.max(0, p.words) + 18);
        if (t - p.heard > SILENT) { this.leave(p); p.line.close(1001); }
      }
      for (const [key, g] of r.gone) if (t - g.at > KEEP) r.gone.delete(key);
      const news = [...r.list.values()].filter((p) => !p.told);
      if (news.length) { this.say(r, { t: 'sum', list: news.map((p) => [p.id, p.n, p.m]) }); for (const p of news) p.told = true; }
      if (r.race) this.contest(r, r.race, t);
      if (!r.list.size && t - r.empty > KEEP * 2) this.rooms.delete(r.code);
    }
  }

  private tell(p: Player, d: Down): void { p.line.send(JSON.stringify(d)); }
  private say(r: Room, d: Down, but?: Player): void {
    if (!r.list.size) return;
    const s = JSON.stringify(d);
    for (const p of r.list.values()) if (p !== but) p.line.send(s);
  }
  /** The server closes: the games come back in a moment. */
  shut(): void { for (const r of this.rooms.values()) for (const p of r.list.values()) p.line.close(SHUT.again); }
}
