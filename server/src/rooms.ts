// The shared city: up to so many couriers drive round in one, and when it is full the next one opens. The server passes on
// where everybody is and holds the races; streets, parcels and money are each player's own. Nothing here is written down:
// after a restart the games come back by themselves and bring the name of their city along.
import { randomInt } from 'node:crypto';
import { cleanName } from './names.ts';
import { CODE, FOOT, GARAGE, HEAT, LETTERS, PLAY, SHUT, SIZE, SPEECH, STATE, STATES, TANK, THIN, VOICE, WIRE, type Down, type Heat, type Kind, type Look, type Parked, type Placed, type Tag, type Who } from './wire.ts';
import { lighter, type Pen } from './speech.ts';

/** One player's connection. `waiting`: bytes that have not gone out yet. */
export interface Line { send(data: string | Uint8Array): void; close(code: number): void; readonly waiting: number }

/** metres within which every move is passed on; those further away come once a second, for the map */
const NEAR = 180, EARSHOT = 150;
/** a fist: how far it can reach (both have moved on a little by the time the news is here), and ms between two blows */
const ARM = 3.6, FIST = 220;
/** ms: how long a score waits for somebody whose line broke, and after how much silence a line counts as broken */
const KEEP = 60_000, SILENT = 20_000;
/** ms after which a driver whose line broke is out of the race */
const AWAY = 12_000;
/** places in every city that only a friend's link can fill */
const FRIENDS = 4;
/** how many hear somebody who talks: the nearest, never a whole crowd */
const EARS = 3;

export class Player {
  id = 0; key = ''; name = ''; car = ''; logo = ''; plate = ''; lv = 0; kit = ''; n = 0; m = 0;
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
  /** talking: his line is weak; what packs the lighter pieces of what he says */
  low = false;
  pen: Pen = { at: 0, k: 0 };
  /** when he last hit somebody */
  struck = 0;
  /** what his page knows (PLAY.knows); in the arena: when he last fired */
  knows = 0;
  /** his mark among friends (friends.ts), his group and its letters, his place among last week's best; when he last called people together */
  ref = ''; group = ''; g: Tag | null = null; w = 0; met = 0;
  fired = 0;
  room: Room | null = null;
  line: Line;
  constructor(line: Line) { this.line = line; }
  get x(): number { return this.view.getInt16(4) / 16; }
  get z(): number { return this.view.getInt16(6) / 16; }
  get where(): number { return this.view.getUint8(1) & 3; }
  who(): Who { return { id: this.id, name: this.name, car: this.car, logo: this.logo, plate: this.plate, lv: this.lv, kit: this.kit, n: this.n, m: this.m, park: this.park, ...(this.ref ? { r: this.ref } : {}), ...(this.g ? { g: this.g } : {}), ...(this.w ? { w: this.w } : {}), ...(this.mic ? { mic: true, still: this.still } : {}) }; }
}

interface Gone { id: number; n: number; m: number; at: number }
/** A race: `far` how many metres each has driven, `done` who is home and in how many ms. */
interface Contest { s: 'call' | 'grid' | 'run' | 'end'; by: number; till: number; in: Set<number>; go: number; far: Map<number, number>; done: Map<number, number>; names: Map<number, string>; home: boolean; k: Kind; /** only for this group */ g: string; /** arena: hits left, and until when he is out; car show: for whom each has voted */ hp: Map<number, number>; out: Map<number, number>; told?: number }
interface Room { code: string; list: Map<number, Player>; gone: Map<string, Gone>; heats: Contest[]; empty: number }

const text = (x: unknown, re: RegExp): string => (typeof x === 'string' && re.test(x) ? x : '');
const whole = (x: unknown, most: number): number => { const n = Math.round(Number(x)); return n > 0 ? Math.min(n, most) : 0; };
const look = (x: Record<string, unknown>): Look => ({ name: cleanName(typeof x.name === 'string' ? x.name.slice(0, 60) : ''), car: text(x.car, /^[a-z0-9_-]{1,16}$/i), logo: text(x.logo, /^[a-z]{1,10}$/), plate: text(x.plate, /^[0-9A-Z ]{1,14}$/), lv: Math.max(0, Math.min(20, Math.floor(Number(x.lv)) || 0)), kit: text(x.kit, /^[a-z0-9.]{1,80}$/) });
const spot = (x: unknown): Parked | null => (Array.isArray(x) && x.length === 3 && x.every((n) => typeof n === 'number' && Math.abs(n) < 4000) ? [x[0], x[1], x[2]] : null);

export class Rooms {
  rooms = new Map<string, Room>();
  max: number;
  most: number;
  /** for the numbers: somebody has come in (with the name of a city or without), a race has begun */
  onJoin: (key: string, named: boolean) => void = () => {};
  onRace: () => void = () => {};
  onMic: () => void = () => {};
  /** who he is among friends: sets his mark, his group and its letters */
  onHello: (p: Player, device: string) => void = () => {};
  /** he calls his group to a contest */
  onCall: (p: Player, k: Kind, room: string) => void = () => {};
  /** he calls his group to a place */
  onMeet: (p: Player, x: number, z: number) => void = () => {};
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
    // whoever is in a group comes to where the others of it are
    if (!room && !full) room = this.with(x);
    room ??= this.open();
    if (!room) return null;
    p.id ||= this.number(room);
    Object.assign(p, look(x));
    p.knows = whole(x.tk, 9);
    this.onHello(p, text(x.i, /^[A-Za-z0-9_-]{16,24}$/));
    p.name = this.unlike(room, p);
    p.room = room;
    p.state[1] = GARAGE;
    room.empty = 0;
    this.say(room, { t: 'new', who: p.who(), back: !!again || !!was });
    room.list.set(p.id, p);
    this.tell(p, { t: 'in', id: p.id, room: room.code, max: this.max, full, who: [...room.list.values()].filter((q) => q !== p).map((q) => q.who()), heat: this.about(room, p), now: this.now(), talk: this.talk });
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

  /** The city his group is in, as long as there is a place left. */
  mates: (device: string) => string[] = () => [];
  private with(x: Record<string, unknown>): Room | null {
    const d = text(x.i, /^[A-Za-z0-9_-]{16,24}$/), refs = d ? new Set(this.mates(d)) : null;
    if (!refs?.size) return null;
    let best: Room | null = null, most = 0;
    for (const r of this.rooms.values()) { if (r.list.size >= this.max) continue; let n = 0; for (const q of r.list.values()) if (q.ref && refs.has(q.ref)) n++; if (n > most) { most = n; best = r; } }
    return best;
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
    const r: Room = { code, list: new Map(), gone: new Map(), heats: [], empty: this.now() };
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
      this.say(r, { t: 'me', id: p.id, name: p.name, car: p.car, logo: p.logo, plate: p.plate, lv: p.lv, kit: p.kit }, p);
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
    } else if (x.t === 'hit') {
      const q = r.list.get(whole(x.id, 255)), t = this.now();
      if (!q || q === p || p.where !== FOOT || q.where !== FOOT || t - p.struck < FIST || this.apart(p, q) > ARM) return;
      p.struck = t;
      this.tell(q, { t: 'hit', id: p.id, k: Math.max(0.2, Math.min(1.4, Number(x.k) || 0.6)) });
    } else if (x.t === 'hp') {
      const m = JSON.stringify({ t: 'hp', id: p.id, hp: whole(x.hp, 100), safe: !!x.safe } satisfies Down);
      for (const q of r.list.values()) if (q !== p && this.apart(p, q) < EARSHOT) q.line.send(m);
    } else if (x.t === 'mic') {
      const on = !!x.on && this.talk, still = on && !!x.still, spoke = p.mic && !p.still;
      p.low = !!x.low;
      if (p.mic === on && p.still === still) return;
      p.mic = on; p.still = still;
      if (on && !still && !spoke && !p.counted) { p.counted = true; this.onMic(); }
      this.say(r, { t: 'mic', id: p.id, on, still }, p);
    } else if (x.t === 'heat') this.call(r, p, typeof x.k === 'string' && Object.hasOwn(PLAY, x.k) ? (x.k as Kind) : 'race', !!x.g);
    else if (x.t === 'meet') {
      const t = this.now(), at = spot([x.x, x.z, 0]);
      if (!at || t - p.met < 60_000 || !p.name) return;
      p.met = t;
      if (x.g) { if (p.group) this.onMeet(p, at[0], at[1]); } else { const s = JSON.stringify({ t: 'meet', by: p.name, x: at[0], z: at[1] } satisfies Down); for (const q of r.list.values()) if (q.knows >= 2) q.line.send(s); }
    }
    else if (x.t === 'gun') this.gun(r, p, x);
    else if (x.t === 'quit') this.quit(r, p.id);
    else if (x.t === 'lap') this.lap(r, p, whole(x.d, 60_000));
    else if (x.t === 'done') this.home(r, p, whole(x.ms, HEAT.run));
  }
  /** A piece of speech: at once to the nearest few who want to talk, and then it is gone. */
  spoke(p: Player, d: Uint8Array): void {
    const r = p.room;
    if (!r || !p.mic || p.still || (d.length !== SPEECH.size && d.length !== THIN.size) || --p.words < 0) return;
    p.heard = this.now();
    const near: [number, Player][] = [];
    for (const q of r.list.values()) { if (q === p || !q.mic || q.where === GARAGE) continue; const a = this.apart(p, q); if (a < SPEECH.reach) near.push([a, q]); }
    d[1] = p.id;
    let less: Uint8Array | null = null;
    for (const [, q] of near.sort((a, b) => a[0] - b[0]).slice(0, EARS)) if (q.line.waiting < 6000) q.line.send(q.low && d.length === SPEECH.size ? (less ??= lighter(p.pen, d)) : d);
  }
  /** Nobody may drown the others: a game sends about twenty things a second. */
  private allow(p: Player): boolean {
    if (--p.left > 0) return true;
    if (p.left < -200) p.line.close(SHUT.noise);
    return false;
  }
  private apart(a: Player, b: Player): number { return Math.hypot(a.x - b.x, a.z - b.z); }

  // ---- contests -----------------------------------------------------------------------------------

  /** The one he takes part in. */
  private his(r: Room, id: number): Contest | undefined { return r.heats.find((c) => c.in.has(id) && c.s !== 'end'); }
  /** Who hears of a contest: never somebody who is busy with another one, and of a group's only the group. */
  private hears(r: Room, c: Contest, q: Player): boolean {
    if (q.knows < PLAY[c.k].knows) return false;
    const own = this.his(r, q.id);
    if (own ? own !== c : c.names.size && !c.names.has(q.id) && c.g) return false;
    if (c.g) return q.group === c.g;
    // to somebody who is free, a new call matters more than how the others are getting on
    return !!own || !r.heats.some((o) => o !== c && o.s === 'call' && (o.g ? o.g === q.group : c.s !== 'call'));
  }
  /** What somebody who has just come is told. */
  private about(r: Room, p: Player): Heat | null { const c = this.his(r, p.id) ?? [...r.heats].reverse().find((x) => x.s !== 'end' && this.hears(r, x, p)); return c ? this.heatOf(c) : null; }

  /** The first one calls, the others come along. */
  private call(r: Room, p: Player, k: Kind, own: boolean): void {
    const t = this.now(), g = own ? p.group : '';
    if ((own && !g) || p.knows < PLAY[k].knows || this.his(r, p.id)) return;
    const c = r.heats.find((x) => x.s === 'call' && x.g === g) ?? (own ? undefined : r.heats.find((x) => x.s === 'call' && x.g && x.g === p.group));
    if (c) {
      if (p.knows < PLAY[c.k].knows || c.in.size >= PLAY[c.k].most) return;
      c.in.add(p.id);
      // nobody is left to wait for
      if (c.in.size >= Math.min(PLAY[c.k].most, [...r.list.values()].filter((q) => (q.where !== GARAGE && this.hears(r, c, q)) || c.in.has(q.id)).length)) c.till = Math.min(c.till, t + HEAT.hurry);
      this.spread(r, c);
      return;
    }
    // everybody hears of one contest at a time; groups have theirs beside it
    if (r.heats.some((x) => x.g === g && x.s !== 'end' && (g || x.s === 'call'))) return;
    const n: Contest = { s: 'call', by: p.id, till: t + (g ? HEAT.group : HEAT.call), in: new Set([p.id]), go: 0, far: new Map(), done: new Map(), names: new Map(), home: false, k, g, hp: new Map(), out: new Map() };
    r.heats.push(n);
    if (g) this.onCall(p, k, r.code);
    this.spread(r, n);
  }
  /** Whoever gives up after the start is still named in the list, at its end. */
  private quit(r: Room, id: number): void {
    const c = this.his(r, id);
    if (!c || c.done.has(id)) return;
    c.in.delete(id);
    c.far.delete(id);
    // the last one left need not drive the whole way alone
    if (c.s === 'run' && c.in.size < 2 && !c.done.size) { c.s = 'end'; c.till = this.now() + HEAT.rest; }
    if (c.s === 'call' && !c.in.size) this.off(r, c); else this.spread(r, c);
  }
  /** Over the line. The time is the one on his own clock, as long as it can be true: a slow line costs nobody his place. */
  private home(r: Room, p: Player, ms: number): void {
    const c = this.his(r, p.id), t = this.now(), by = t - (c?.go ?? 0);
    if (c?.s !== 'run' || c.k !== 'race' || c.done.has(p.id) || by < HEAT.least) return;
    c.done.set(p.id, ms > by + 500 || ms < by - 4000 ? by : ms);
    if (!c.home) { c.home = true; c.till = Math.min(c.till, t + HEAT.wait); }
    this.spread(r, c);
  }
  /** Metres of a race, points of a slide; at the car show, for whom he votes. */
  private lap(r: Room, p: Player, d: number): void {
    const c = this.his(r, p.id);
    if (c?.s !== 'run' || c.done.has(p.id)) return;
    if (c.k === 'show') {
      if (d === p.id || !c.in.has(d) || c.hp.get(p.id) === d) return;
      const was = c.hp.get(p.id);
      if (was) c.far.set(was, Math.max(0, (c.far.get(was) ?? 0) - 1));
      c.hp.set(p.id, d); c.far.set(d, (c.far.get(d) ?? 0) + 1);
      this.spread(r, c);
    } else if (c.k === 'race') c.far.set(p.id, whole(d, 20_000));
    // nobody slides for more than so many points in a second
    else if (c.k === 'drag') c.far.set(p.id, Math.max(c.far.get(p.id) ?? 0, Math.min(whole(d, 1500), Math.ceil(((this.now() - c.go) / 1000) * 90))));
    else if (c.k === 'drift') c.far.set(p.id, Math.max(c.far.get(p.id) ?? 0, Math.min(whole(d, 60_000), Math.ceil(((this.now() - c.go) / 1000) * 400))));
  }
  /** The arena. Who struck whom the shooter's own page says, but who is struck, how often and what it is worth is counted here. */
  private gun(r: Room, p: Player, x: Record<string, unknown>): void {
    const c = this.his(r, p.id), t = this.now(), there = (id: number): boolean => c!.in.has(id) && t >= (c!.out.get(id) ?? 0);
    if (c?.s !== 'run' || c.k !== 'tank') return;
    let m: Down;
    if (typeof x.id === 'number') {
      const id = x.id;
      // a shell is under way for a second at the most, and there is one for every shot
      if (id === p.id || !there(id) || t - p.fired > 2_500 || p.struck === p.fired) return;
      p.struck = p.fired;
      const hp = (c.hp.get(id) ?? TANK.hp) - 1;
      c.hp.set(id, hp || TANK.hp);
      if (!hp) c.out.set(id, t + TANK.rest);
      c.far.set(p.id, (c.far.get(p.id) ?? 0) + (hp ? TANK.hit : TANK.last));
      m = { t: 'gun', by: p.id, id, hp };
    } else {
      if (!there(p.id) || t - p.fired < TANK.load) return;
      p.fired = t;
      m = { t: 'gun', by: p.id, a: Number(x.a) || 0 };
    }
    const s = JSON.stringify(m);
    for (const id of c.in) { const q = r.list.get(id); if (q && (q !== p || m.id)) q.line.send(s); }
  }
  private heatOf(c: Contest): Heat {
    const far = (id: number): number => c.far.get(id) ?? 0, ids = c.s === 'end' ? [...c.names.keys()] : [...c.in];
    const list: Placed[] = c.s === 'run' || c.s === 'end' ? ids.map((id): Placed => [id, c.done.get(id) ?? 0, far(id)]).sort((a, b) => (a[1] || 1e9) - (b[1] || 1e9) || b[2] - a[2]) : [];
    return { s: c.s, by: c.by, left: Math.max(0, c.till - this.now()), in: [...c.in], list, ...(c.s === 'end' ? { names: Object.fromEntries(c.names) } : {}), ...(c.k !== 'race' ? { k: c.k } : {}), ...(c.g ? { g: 1 as const } : {}) };
  }
  private spread(r: Room, c: Contest): void { this.hail(r, c, this.heatOf(c)); }
  private hail(r: Room, c: Contest, heat: Heat): void { const s = JSON.stringify({ t: 'heat', heat } satisfies Down); for (const q of r.list.values()) if (this.hears(r, c, q)) q.line.send(s); }
  /** It does not take place. */
  private off(r: Room, c: Contest): void { this.hail(r, c, { s: 'off', by: 0, left: 0, in: [...c.in], list: [], ...(c.k !== 'race' ? { k: c.k } : {}) }); r.heats = r.heats.filter((x) => x !== c); }

  /** Called ten times a second, so that the lights go out for everybody at the same moment. */
  private contest(r: Room, c: Contest, t: number): void {
    const here = (id: number): boolean => r.list.has(id), P = PLAY[c.k];
    if (c.s === 'call') {
      if (t < c.till) return;
      for (const id of c.in) if (!here(id)) c.in.delete(id);
      // alone it is no race
      if (c.in.size < 2) { this.off(r, c); return; }
      c.s = 'grid'; c.till = c.go = t + P.grid;
      this.spread(r, c);
    } else if (c.s === 'grid') {
      if (t < c.till) return;
      for (const id of c.in) if (!here(id)) c.in.delete(id);
      if (c.in.size < 2) { this.off(r, c); return; }
      for (const id of c.in) c.names.set(id, r.list.get(id)!.name);
      c.s = 'run'; c.till = t + P.run; c.told = t;
      this.onRace();
      this.spread(r, c);
    } else if (c.s === 'run') {
      // a broken line comes back in a moment, or not at all
      for (const id of [...c.in]) if (!here(id) && ![...r.gone.values()].some((g) => g.id === id && t - g.at < AWAY)) this.quit(r, id);
      if ((c.s as string) !== 'run') return;
      // points in the street are shown while it lasts
      if ((c.k === 'drift' || c.k === 'drag') && t - (c.told ?? 0) > (c.k === 'drag' ? 900 : 1500)) { c.told = t; this.spread(r, c); }
      // nobody waits for somebody who is not there any more
      if (t < c.till && [...c.in].some((id) => here(id) && !c.done.has(id))) return;
      this.spread(r, Object.assign(c, { s: 'end', till: t + HEAT.rest }));
    } else if (t >= c.till) r.heats = r.heats.filter((x) => x !== c);
  }
  /** On a field outside the town: which contest, so that its drivers see each other all the time and those of another one never. */
  private field(r: Room, p: Player): Contest | null { const c = r.heats.length ? this.his(r, p.id) : undefined; return c && PLAY[c.k].away && (c.s === 'grid' || c.s === 'run') ? c : null; }

  // ---- friends and groups --------------------------------------------------------------------------

  /** The player behind a mark, in whatever city he is. */
  find(ref: string): Player | null { for (const r of this.rooms.values()) for (const p of r.list.values()) if (p.ref === ref) return p; return null; }
  toRef(ref: string, d: Down): boolean { const p = this.find(ref); if (!p || p.knows < 2) return false; this.tell(p, d); return true; }
  /** He has come into a group, or has left it. */
  tag(ref: string, group: string, g: Tag | null): void {
    for (const r of this.rooms.values()) for (const p of r.list.values()) if (p.ref === ref) { p.group = group; p.g = g; this.say(r, { t: 'tag', id: p.id, g }); }
  }

  // ---- the clock ----------------------------------------------------------------------------------

  /** Twenty times a second: everybody hears where the others are, those near by at once. */
  tick(): void {
    this.n++;
    const t = this.now();
    for (const r of this.rooms.values()) {
      if (this.n % 2 === 0) for (const c of [...r.heats]) this.contest(r, c, t);
      if (r.list.size < 2) continue;
      const all = [...r.list.values()], field = new Map<Player, Contest | null>(all.map((p) => [p, this.field(r, p)]));
      for (const v of all) {
        const mine = field.get(v);
        // a line that cannot keep up gets nothing new until it has caught up
        if (v.line.waiting > 20_000) continue;
        let out: Uint8Array | null = null, k = 0;
        for (const o of all) {
          if (o === v || !o.seq || v.seen[o.id] === o.seq) continue;
          const his = field.get(o);
          // two races on the same track at the same time do not see each other
          if (mine && his && mine !== his) continue;
          if ((this.n + o.id) % 20 && (o.where === GARAGE || v.where === GARAGE || (this.apart(v, o) > NEAR && !(mine && mine === his)))) continue;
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

  /** Once a second: scores, and those who have fallen silent. */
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
