// Together in one city: the other couriers are players too (server/src/rooms.ts). Everybody delivers parcels of his own; they
// see each other, hoot, greet, dance and race on a track of their own (derby.ts). Nothing in the game depends on it: without the server, or
// when the player would rather be alone, the city is his as before.
import { look } from '../shared/fresh';
import { askTown } from './towns';
import { COLOURS, CODE, FOOT, GARAGE, INSIDE, LETTERS, SIZE, SPEECH, STATE, WHEEL, read, isField, spot, write, type Down, type Kind, type Look, type Moment, type Parked, type Heat, type Tag } from '../../server/src/wire';
import { btn, clear, h, svg } from '../shared/dom';
import { t } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { hornSound } from '../shared/carsound';
import { inTown, onCrowd } from '../shared/count';
import { EMOTES, type Emote } from '../shared/emotes';
import { playerName } from '../shared/name';
import { Music } from '../shared/song';
import { tidy } from '../shared/tidy';
import { invite } from '../shared/friends';
import { badge, levelName, levelOf } from './levels';
import { fetchGifts, give } from '../shared/purse';
import { befriend, clubButton, isPal, openClub, tagEl } from '../shared/club';
import { Gather, tune } from './gather';
import { chatButton, openChat } from '../shared/chat';
import { ICON, share, toast, type Sheet } from '../shared/ui';
import { short } from '../life/ui';
import { lineOf, voice } from '../talk/talk';
import { Derby } from './derby';
import { Duel } from './duel';
import { Line } from './line';
import { DANCE, Mates, stanceOf, type Mate } from './mates';
import { Talkie } from './talkie';
import type { Game, Stats } from './game';
import type { Action } from './hud';
import './strings.online';
import './strings.derby';
import './strings.field';
import { openGames } from './games';
import './strings.arena';

export const PEOPLE = ICON.people;
/** ms between two pieces of news while something changes, and when nothing does */
const SEND = 66, SIGN = 4000;
/** ms a page may lie in the background, and seconds somebody may sit in the garage, before the place in the city is given up */
const AWAY = 25_000, SIT = 150;
/** metres: somebody to greet, and a song that can be heard */
const HAIL = 15, SONG = 26, CLOSE = 26;
/** how loud somebody is who talks so many metres away: as he is up to six, a quarter where speech ends */
const loud = (far: number): number => 1 - 0.75 * Math.min(1, Math.max(0, (far - 6) / (SPEECH.reach - 6)));
/** pages inside these apps get no microphone on many phones */
const INAPP = /Instagram|FBA[NV]|Telegram|TikTok|musical_ly|Bytedance/i;

/** so long after the start one may still come along, ms */
const LATE = 15_000;
/** The words for a contest: each kind has its own. */
const ofKind = (k: Kind | undefined, what: 'ask' | 'off' | 'mine' | 'call' | 'note', ...a: string[]): string => isField(k) ? t('fd.' + what, ...(what === 'call' ? [...a, t('cb.k.' + k)] : [t('cb.k.' + k)])) : t(k === 'tank' ? 'ta.' + what : spot(k) ? (what === 'off' || what === 'mine' ? 'ga.' + what : `ga.${k}.${what}`) : 'c.tg.race' + what[0].toUpperCase() + what.slice(1), ...a);
const mmss = (ms: number): string => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const newCode = (): string => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => LETTERS[b % LETTERS.length]).join('');

/** the company he is on his way to, while one city closes and the next one opens */
export const arrive = { room: '' };

export class Online {
  line: Line;
  mates: Mates;
  /** his own number in the city; parcels and so‘m since he came into it */
  id = 0;
  n = 0;
  m = 0;
  heat: Heat | null = null;
  duel: Duel;
  gather: Gather;
  /** the letters of his own group */
  tag: Tag | null = null;
  /** when what the race waits for is over (performance.now) */
  private till = 0;
  private city = '';
  private chip: HTMLElement;
  /** seconds left in which the car may still be moved to a free place */
  private fresh = 0;
  private chipT = 0;
  private st: Stats | null = null;
  private had = [0, 0];
  private sum = [0, 0];
  private sumAt = 0;
  private buf = new Uint8Array(new ArrayBuffer(SIZE));
  private view = new DataView(this.buf.buffer);
  private prev = new Uint8Array(SIZE);
  private mine: Moment = { id: STATE, where: GARAGE, brake: false, left: false, right: false, full: false, t: 0, x: 0, z: 0, heading: 0, vx: 0, vz: 0, pose: 0, steer: 0 };
  private sentAt = -1e9;
  private park: Parked | null = null;
  private known = '';
  private knownT = 0;
  private sat = 0;
  private held = 0;
  private away = 0;
  private lostAt = 0;
  private cameAt = -1e9;
  private invited = false;
  /** came by a friend's link */
  private guest = false;
  private told = false;
  private page: (() => void) | null = null;
  /** who said hello to him last, and whom he has greeted: until when */
  private hail: { m: Mate; till: number } | null = null;
  private greeted = new Map<number, number>();
  private oops = 0;
  private band: { m: Mate; pose: number; music: Music } | null = null;
  private off: (() => void)[] = [];
  /** talking with those right beside him: only after he has switched it on himself */
  private talk = new Talkie((b) => this.line.speak(b), () => this.line.up && this.g.hud.shown === 'play' && this.ears.length > 0);
  private may = false;
  private mic: HTMLElement;
  private micKey = '';
  /** when he may be told again that somebody is near, and by whom he has been asked */
  private tipT = 0;
  private called = new Map<number, number>();
  /** those who hear him now */
  private ears: Mate[] = [];

  constructor(private g: Game) {
    this.line = new Line(this);
    this.mates = new Mates(g);
    this.gather = new Gather(g, this);
    this.mates.tapped = (m) => this.card(m);
    this.duel = new Duel(g, (m) => { if (this.line.up) this.line.send(m); }, () => this.mates.near);
    const code = /^#\/?kuryer\/([a-z0-9]{5})(?![a-z0-9])/i.exec(location.hash)?.[1].toUpperCase() ?? '';
    const first = arrive.room || code;
    arrive.room = '';
    this.line.place = g.city.place.id;
    if (CODE.test(first)) { this.line.room = first; this.guest = true; save().courier.alone = false; }
    this.chip = h('button', { type: 'button', class: 'hud-crew hidden', 'aria-label': t('c.tg.together'), onclick: () => (this.asked ? this.join() : this.open()) }, svg(PEOPLE), h('b', null, ''));
    g.hud.el.appendChild(this.chip);
    this.mic = h('button', { type: 'button', class: 'icon-btn hud-btn hud-mic hidden', title: t('c.tk.talk') + ' (T)', 'aria-label': t('c.tk.talk'), onclick: () => this.tapMic() }, svg(ICON.mic), h('b', null, ''));
    // beside the telephone, on every screen: no order and no question ever lies over it
    g.hud.el.querySelector('.hud-phone')!.before(this.mic);
    this.talk.lost = () => { this.tellMic(); toast(t('c.tk.off'), 'info', 3000); };
    this.talk.dead = () => { this.talk.mute(true); this.tellMic(); toast(t('c.tk.dead'), 'bad', 9000); };
    const vis = (): void => {
      window.clearTimeout(this.away);
      this.away = 0;
      // nobody is listened to who does not look at the game
      if (document.hidden && this.talk.hears) { this.talk.mute(true); this.tellMic(); }
      if (document.hidden) { if (this.line.wanted) { this.tell(performance.now()); this.away = window.setTimeout(() => { this.away = -1; this.line.close(); }, AWAY); } }
      else if (this.wants && !this.line.wanted) this.line.open(); else this.line.check();
    };
    document.addEventListener('visibilitychange', vis);
    this.off.push(() => document.removeEventListener('visibilitychange', vis), onCrowd(() => { if (g.mode === 'menu') this.pill?.(); }));
  }

  /** He would like company, and there is somebody who can arrange it. */
  get together(): boolean { return !save().courier.alone && !this.line.old; }
  /** somebody calls a race, and he has not said yes yet */
  get asked(): boolean { return this.line.up && this.heat?.s === 'call' && !this.heat.in.includes(this.id); }
  /** The city he is in, and ms until what the contest waits for. */
  get here(): string { return this.city; }
  get left(): number { return Math.max(0, this.till - performance.now()); }
  /** Into the city of a friend or of his group: at once, or when the shift begins. */
  enter(room: string): void {
    if (!CODE.test(room) || this.line.old) return;
    save().courier.alone = false; persist();
    this.guest = true; this.told = false;
    if (this.wants || this.line.wanted) { this.silence(); this.wants = true; this.line.open(room); } else this.line.room = room;
    this.pill?.();
  }
  /** a shift is on, so there should be a line */
  private wants = false;
  /** the garage's little button, when it is on the page */
  pill: (() => void) | null = null;

  // ---- coming and going ---------------------------------------------------------------------------

  /** A shift begins. */
  begin(): void {
    if (!this.together) return;
    const g = this.g;
    this.wants = true;
    this.greeted.clear();
    this.duel.clear();
    this.mates.haze();
    this.settle();
    this.fresh = 5;
    // whoever has talked before hears the others again; he himself stays silent until he taps
    if (save().settings.talk) void this.talk.listen().then((ok) => { if (ok) this.tellMic(); });
    if (!this.line.wanted) { this.st = g.st; this.had = [0, 0]; }
    this.line.open();
  }
  /** A place at the kerb near the house, but not on top of somebody else who has just come out of the same door. */
  private settle(): void {
    const g = this.g, free = g.city.kerbside(g.city.home, 8, 13).filter((p) => !this.mates.near.some((m) => m.car.on && Math.hypot(m.car.x - p.x, m.car.z - p.z) < 6.5)), p = free[Math.floor(Math.random() * Math.min(5, free.length))];
    if (!p) return;
    g.car.place(p.x, p.z, p.heading); g.refreshCar();
    // the traffic does not know about it yet: one car may be on this very spot, another too fast to stop behind it
    g.traffic.clearAround(p.x, p.z, 18, p.x, p.z);
  }
  /** He has been put somewhere on purpose (the truck depot): he stays there, whoever else stands on that spot. */
  landed(): void { this.fresh = 0; this.mates.haze(); }
  /** Alone from now on. */
  quit(): void {
    this.wants = false;
    this.silence();
    this.line.close();
    this.mates.clear();
    this.duel.clear();
    this.heat = null;
    this.guest = false;
    this.quiet();
  }

  look(): Look {
    const s = save().courier, not = this.g.taken.on;
    return { name: playerName(), car: this.g.sky?.model ?? this.g.spec.id, logo: s.sticker && !not ? s.logo : '', plate: s.plate, lv: levelOf(s.delivered), kit: not ? '' : s.on.join('.') };
  }

  // ---- what the server says -----------------------------------------------------------------------

  heard(m: Down): void {
    const all = this.mates.list, g = this.g;
    if (m.t === 'place') {
      // his friend is in another city: nobody is taken there without being asked
      this.line.close(); this.line.room = ''; this.guest = false;
      askTown(g, m.at, m.room, () => { if (this.wants) this.line.open(''); });
      return;
    }
    if (m.t === 'in') {
      if (m.room !== this.city) this.mates.clear();
      this.city = m.room;
      this.id = m.id;
      const here = new Set(m.who.map((w) => w.id));
      for (const id of [...all.keys()]) if (!here.has(id)) this.mates.drop(id);
      for (const w of m.who) { const q = all.get(w.id); if (q) { q.be(w); q.g = w.g ?? null; q.n = w.n; q.m = w.m; q.park = w.park; q.mic = !!w.mic; q.still = !!w.still; } else this.mates.put(w); }
      this.may = !!m.talk;
      if (this.talk.hears) this.tellMic();
      // everything is told anew
      this.prev.fill(0); this.sentAt = -1e9; this.park = null; this.sum = [0, 0]; this.known = JSON.stringify(this.look());
      this.setHeat(m.heat ?? null);
      if (m.full) toast(t('c.tg.full'), 'info', 5200);
      else if (!this.told) toast(m.who.length ? t('c.tg.in', m.who.length) : t('c.tg.first'), 'info', 5200);
      this.told = true;
      this.guest = false;
    } else if (m.t === 'new') {
      const old = all.get(m.who.id);
      if (old) { old.be(m.who); old.g = m.who.g ?? null; old.park = m.who.park; } else this.mates.put(m.who);
      const now = performance.now();
      if (!m.back && g.mode !== 'menu' && (this.invited || (!tidy() && now - this.cameAt > 20_000))) { this.cameAt = now; toast(t('c.tg.came', this.mates.list.get(m.who.id)!.name), 'info', 2600); if (this.invited) sfx.coin(); }
    } else if (m.t === 'bye') { this.talk.drop(m.id); this.mates.drop(m.id); }
    else if (m.t === 'mic') { const q = all.get(m.id); if (q) { q.mic = m.on; q.still = !!m.still; } if (!m.on) this.talk.drop(m.id); }
    else if (m.t === 'me') all.get(m.id)?.be(m);
    else if (m.t === 'park') { const q = all.get(m.id); if (q) q.park = m.at; }
    else if (m.t === 'do') this.act(m.id, m.k);
    else if (m.t === 'sum') { for (const [id, n, sum] of m.list) { const q = all.get(id); if (q) { q.n = n; q.m = sum; } } }
    else if (m.t === 'hit') { const q = all.get(m.id); if (q) this.duel.taken(q, m.k); }
    else if (m.t === 'hp') { const q = all.get(m.id); if (q) this.duel.news(q, m.hp, !!m.safe); }
    else if (m.t === 'heat') this.setHeat(m.heat);
    else if (m.t === 'gun') g.derby?.shots?.(m);
    else if (m.t === 'act') g.derby?.act?.(m);
    else if (m.t === 'club' || m.t === 'meet' || m.t === 'own') this.gather.heard(m);
    else if (m.t === 'gift') void fetchGifts();
    else if (m.t === 'star') { if (m.id === this.id) this.starred(m.w); else { const q = all.get(m.id); if (q) q.w = m.w; } }
    else if (m.t === 'tag') { const q = all.get(m.id); if (q) q.g = m.g; this.gather.heard(m); }
    else if (m.t === 'old') { toast(t('c.tg.old'), 'info', 7000); void look(); }
    this.chipT = 0;
    this.page?.();
  }
  moved(d: DataView): void {
    const now = performance.now();
    for (let at = 1; at + SIZE <= d.byteLength; at += SIZE) { const m = read(d, at); this.mates.list.get(m.id)?.news(m, now, this.line.rtt); }
  }
  spoke(d: DataView): void {
    const m = this.mates.list.get(d.getUint8(1));
    if (!m || m.deaf || !this.talk.hears) return;
    m.talks();
    this.talk.hear(m.id, d, loud(m.far), this.g.pan(m.x, m.z) * 0.7);
  }
  lost(): void { this.lostAt = performance.now(); this.chipT = 0; this.page?.(); }

  /** Something to be heard or seen of somebody near by. */
  private act(id: number, k: string): void {
    const m = this.mates.list.get(id), g = this.g;
    if (m && k.startsWith('car.')) { g.taken.heard(m, k); return; }
    if (!m || (g.mode !== 'drive' && g.mode !== 'foot' && g.mode !== 'race' && !g.hall)) return;
    if (k === 'horn') { hornSound(0.86 + (id % 7) * 0.05, 0.34, 0.3 * Math.min(1, 12 / (6 + m.far)), g.pan(m.x, m.z)); m.said = performance.now() + 700; return; }
    if (k === 'nitro') { m.boost = performance.now() + 1500; return; }
    if (k === 'hornm') { if (m.far < 160) tune(0.3 * Math.min(1, 12 / (6 + m.far)), g.pan(m.x, m.z)); m.said = performance.now() + 1400; return; }
    if (!/^(em|tg)\.[a-z]+\.\d$/.test(k) || lineOf(k) === 'v.' + k || m.far > 45) return;
    if (g.hall) { void voice(k, { volume: Math.max(0.2, 1 - m.far / 20), p: m.person ?? undefined }); m.said = performance.now() + 2600; return; }
    if (g.mouth.say(k, m, 'b-mate')) m.said = performance.now() + 2600;
    if (/salom|\.hi\./.test(k) && m.far < 30) this.hail = { m, till: performance.now() + 9000 };
  }

  // ---- what this player tells ----------------------------------------------------------------------

  /** Seen or heard by those near by: a horn, or a recorded line by its name. */
  did(k: string): void { if (this.line.up && this.mates.near.some((m) => m.far < 150)) this.line.send({ t: 'do', k }); }

  /** About somebody's car, to him alone, wherever he is. */
  tell2(what: string, id: number): void { if (this.line.up) this.line.send({ t: 'do', k: `car.${what}.${id}` }); }

  private tell(now: number): void {
    const g = this.g, c = g.car, f = g.hall ?? g.foot, m = this.mine, stop = g.blocking > 0;
    this.held = stop ? this.held || now : 0;
    const air = g.mode === 'fly' && g.sky?.in ? g.sky.in : null, where = g.mode === 'menu' ? GARAGE : air && !document.hidden ? WHEEL : g.hall && !document.hidden ? FOOT : g.mode === 'stage' || g.mode === 'call' || document.hidden ? INSIDE : f.active ? FOOT : g.derby ? WHEEL : stop && now - this.held > 2500 ? INSIDE : WHEEL;
    // the car stays where he left it
    if (where === FOOT || where === INSIDE || air) {
      const p = this.park;
      if (!p || Math.hypot(p[0] - c.x, p[1] - c.z) > 0.3 || Math.abs(p[2] - c.heading) > 0.05) { this.park = [Math.round(c.x * 100) / 100, Math.round(c.z * 100) / 100, Math.round(c.heading * 1000) / 1000]; this.line.send({ t: 'park', at: this.park }); }
    } else this.park = null;
    const on = where === FOOT, go = !stop && (g.mode === 'drive' || g.mode === 'foot' || g.mode === 'race' || !!g.hall) && where !== INSIDE, hz = g.hazards;
    m.where = where;
    m.x = on ? f.x : c.x; m.z = on ? f.z : c.z; m.heading = on ? f.heading : c.heading;
    m.vx = go ? (on ? Math.sin(f.heading) * f.pace : c.wx) : 0; m.vz = go ? (on ? Math.cos(f.heading) * f.pace : c.wz) : 0;
    m.brake = !on && !!g.carMesh.brake.visible; m.left = hz || g.ind < 0; m.right = hz || g.ind > 0;
    m.full = on && f.loaded; m.pose = on && f.person ? stanceOf(f.person) : 0; m.steer = on ? 0 : c.steerAngle;
    if (air) { m.x = air.x; m.z = air.z; m.heading = air.heading; const v = g.sky!.going; m.vx = v.x; m.vz = v.z; m.brake = m.left = m.right = m.full = false; m.pose = Math.min(255, Math.round(g.sky!.high0 / 2)); m.steer = 0; }
    m.t = Math.floor(now) & 0xffff;
    write(this.view, 0, m);
    let same = true;
    for (let i = 0; i < SIZE; i++) if (i !== 2 && i !== 3 && this.buf[i] !== this.prev[i]) { same = false; break; }
    if (now - this.sentAt < (same ? SIGN : SEND)) return;
    this.prev.set(this.buf);
    this.sentAt = now;
    this.line.move(this.buf);
  }

  /** What he has earned since he came: wages and tips, no bonuses, so that nobody starts ahead. */
  private tally(now: number): void {
    const st = this.g.st, n = st.delivered, m = st.jobs + st.tips;
    if (st !== this.st) { this.st = st; this.had = [0, 0]; }
    if (n > this.had[0]) { this.n += n - this.had[0]; this.had[0] = n; }
    if (m > this.had[1]) { this.m += m - this.had[1]; this.had[1] = m; }
    if ((this.n !== this.sum[0] || this.m !== this.sum[1]) && now - this.sumAt > 1500) { this.sumAt = now; this.sum = [this.n, this.m]; this.line.send({ t: 'sum', n: this.n, m: Math.round(this.m) }); }
    if (now < this.knownT || this.g.mode === 'menu') return;
    this.knownT = now + 1500;
    const l = this.look(), s = JSON.stringify(l);
    if (s !== this.known) { this.known = s; this.line.send({ t: 'me', ...l }); }
  }

  // ---- every picture ------------------------------------------------------------------------------

  /** Also while a question has stopped this player's own world: the others drive on. */
  update(dt: number): void {
    const g = this.g, now = performance.now(), hall = g.hall, foot = g.foot.active || !!hall, px = hall ? hall.x : foot ? g.foot.x : g.car.x, pz = hall ? hall.z : foot ? g.foot.z : g.car.z;
    // who sits in the garage for long leaves the place to somebody else
    if (g.mode === 'menu') { this.sat += dt; if (this.sat > SIT && this.line.wanted) { this.wants = false; this.line.close(); } } else this.sat = 0;
    if (this.line.up) { this.tell(now); this.tally(now); g.city.beat = this.beat(now); }
    else if (this.mates.list.size && now - this.lostAt > 5000) this.mates.clear();
    if (this.mates.list.size) this.mates.update(dt, px, pz);
    this.listen(dt);
    this.voices();
    // where the others stand is known only now: whoever came later makes room, unless he has driven off already
    if (this.fresh > 0) {
      const was = this.fresh;
      this.fresh -= dt;
      if (g.mode === 'menu' || foot || Math.abs(g.car.v) > 0.5) this.fresh = 0;
      // a look round every 0.7 s: somebody else may have chosen the same way out
      else if (Math.floor(was / 0.7) !== Math.floor(this.fresh / 0.7) && this.mates.near.some((m) => m.id < this.id && m.car.on && Math.hypot(m.car.x - g.car.x, m.car.z - g.car.z) < 5.5)) this.settle();
    }
    this.toGrid(now);
    this.gather.update(dt);
    this.chipT -= dt;
    if (this.chipT <= 0) { this.chipT = 0.25; this.badge(now); if (this.heat) this.page?.(); }
  }
  /** One clock for the traffic lights of everybody in the city: how far it is ahead of this player's own. */
  private beat(now: number): number {
    const want = ((now + this.line.clock) / 1000) % 86_400 - this.g.time, d = want - this.g.city.beat;
    // small differences are caught up with unseen; after a dialog the lights have moved on
    return Math.abs(d) > 0.8 ? want : this.g.city.beat + d * 0.02;
  }

  private badge(now: number): void {
    const c = this.chip, on = this.line.wanted && this.g.mode !== 'menu', r = this.heat, b = c.lastElementChild!;
    c.classList.toggle('hidden', !on);
    if (!on) return;
    const mine = r?.s === 'call' && !this.asked;
    this.g.el.classList.toggle('race-on', this.ringing);
    c.classList.toggle('lost', !this.line.up);
    // while an offer rings this is the only place left to say yes to a race
    c.classList.toggle('race', mine || this.asked);
    c.classList.toggle('asks', this.asked);
    const s = this.asked || mine ? `${ofKind(r?.k, 'ask')} ${Math.max(0, Math.ceil((this.till - now) / 1000))}` : this.line.up ? String(this.mates.list.size + 1) : '…';
    if (b.textContent !== s) b.textContent = s;
  }

  // ---- meeting ------------------------------------------------------------------------------------

  /** Things to do here because of somebody else. */
  actions(out: Action[]): void {
    this.gather.actions(out);
    if (!this.line.up) return;
    const now = performance.now(), g = this.g;
    if (this.asked) out.splice(Math.min(out.length, 2), 0, { id: 'race', label: !this.heat?.k ? t('c.tg.join') : t('cb.k.' + this.heat.k) + ': ' + t('fd.join'), cls: 'btn-race', run: () => this.join() });
    if (this.hail && (now > this.hail.till || this.hail.m.far > 40)) this.hail = null;
    if (g.mode === 'drive' && g.car.kmh > 45 && !this.hail) return;
    if (this.hail) { const m = this.hail.m; out.push({ id: 'reply' + m.id, label: t('c.tg.reply', m.name), cls: 'btn-dark', run: () => this.greet(m, true) }); return; }
    const m = this.mates.near[0];
    if (m && m.far < HAIL && (this.greeted.get(m.id) ?? 0) < now && m.where !== INSIDE) out.push({ id: 'hail' + m.id, label: t('c.tg.hello', m.name), cls: 'btn-dark', run: () => this.greet(m, false) });
  }

  // ---- talking ------------------------------------------------------------------------------------

  /** On, silent, on again. The first time he is told who will hear him; then the browser asks for the microphone. */
  tapMic(): void {
    const g = this.g, x = save().settings, k = this.talk;
    if (g.blocking || k.asking || this.mic.classList.contains('hidden')) return;
    sfx.tap();
    if (!this.line.up) { toast(t('c.tg.lost'), 'info', 2600); return; }
    if (k.speaks) { k.mute(); this.tellMic(); toast(t('c.tk.muted'), 'info', 3600); return; }
    if (x.talk) { void this.start(); return; }
    const s = g.modal([h('p', { class: 'talk-how' }, t('c.tk.how')), h('p', { class: 'talk-how' }, t('c.tk.rules')),
      btn([svg(ICON.mic), t('c.tk.on')], () => { x.talk = true; persist(); s.close(); void this.start(); }, 'btn btn-go btn-lg btn-block'), btn(t('c.tk.later'), () => s.close(), 'btn btn-ghost btn-block')], { title: t('c.tk.title'), dismissable: true, cls: 'crew-sheet' });
  }
  private async start(): Promise<void> {
    const g = this.g, k = this.talk, r = await k.on();
    if (r === 'gone') return;
    if (g.mode === 'menu' || document.hidden) { if (g.mode === 'menu') this.silence(); else k.mute(true); return; }
    if (r === 'ok') {
      this.tellMic();
      sfx.ok();
      this.voices();
      const by = this.mates.near.find((m) => m.far < SPEECH.reach && m.where !== GARAGE);
      toast(this.ears.length ? t('c.tk.live', this.ears.map((m) => m.name).join(', ')) : by ? t('c.tk.wait', by.name) : t('c.tk.alone'), 'good', 5200);
      return;
    }
    // without a microphone he can at least hear them
    if (await k.listen()) this.tellMic();
    const app = INAPP.test(navigator.userAgent), s = g.modal([h('p', { class: 'talk-how' }, t(app ? 'c.tk.app' : r === 'no' ? 'c.tk.no' : 'c.tk.none')), k.hears ? h('p', { class: 'talk-how' }, t('c.tk.only')) : '',
      app ? btn(t('c.tk.copy'), () => { void share('', location.origin + location.pathname); s.close(); }, 'btn btn-go btn-block') : '', btn(t('ui.ok'), () => s.close(), 'btn btn-primary btn-block')], { title: t('c.tk.noTitle'), dismissable: true, cls: 'crew-sheet' });
  }
  /** The others learn whether he hears them, and whether he can be heard. */
  private tellMic(): void { if (this.line.up) this.line.send({ t: 'mic', on: this.talk.hears, still: !this.talk.speaks, low: this.talk.low }); }
  private silence(tell = false): void {
    const was = this.talk.hears;
    this.talk.off();
    this.ears.length = 0;
    if (!was) return;
    this.tellMic();
    if (tell) toast(t('c.tk.gone'), 'info', 3000);
  }
  /** Every picture: who hears him, how loud each of them is to him, and what the button shows. */
  private voices(): void {
    const k = this.talk, g = this.g, c = this.mic, now = performance.now();
    if (g.mode === 'menu' && k.hears) this.silence();
    if (k.hears && k.weigh(this.line.rtt)) this.tellMic();
    this.ears.length = 0;
    let by: Mate | null = null, calls: Mate | null = null;
    for (const m of this.mates.near) {
      if (m.far > SPEECH.reach + 8) break;
      if (m.where === GARAGE) continue;
      if (m.far < CLOSE) { by ??= m; if (m.mic && !m.still) calls ??= m; }
      if (!m.mic || !k.hears) continue;
      if (m.far < SPEECH.reach && this.ears.length < 3) this.ears.push(m);
      k.place(m.id, loud(m.far), g.pan(m.x, m.z) * 0.7);
    }
    k.tick();
    const on = k.speaks, n = on ? this.ears.length : 0, state = !this.may || !this.line.wanted ? 'hidden' : [on ? 'on' : k.hears ? 'mute' : 'off', !k.hears && by ? 'near' : '', !k.hears && calls ? 'asks' : '', this.line.up ? '' : 'lost'].join(' '), key = state + n;
    if (key !== this.micKey) {
      this.micKey = key;
      c.className = 'icon-btn hud-btn hud-mic ' + state;
      c.lastElementChild!.textContent = n ? String(n) : '';
      c.setAttribute('aria-label', t(on ? 'c.tk.stop' : 'c.tk.talk'));
    }
    if (on) c.style.setProperty('--l', k.level.toFixed(2));
    if (k.hears || k.asking || state === 'hidden' || g.blocking || g.hud.shown !== 'play' || (g.mode !== 'drive' && g.mode !== 'foot')) return;
    // he cannot know that one can talk here: told three times at most, and whenever somebody near him is talking already
    if (calls && (this.called.get(calls.id) ?? 0) < now) { this.called.set(calls.id, now + 240_000); this.tipT = now + 100_000; sfx.nav(); toast(t('c.tk.asks', calls.name), 'info', 6500); return; }
    const x = save().settings;
    if (by && !x.talk && x.near < 3 && now > this.tipT) { this.tipT = now + 100_000; x.near++; persist(); sfx.nav(); toast(t('c.tk.near', by.name), 'info', 7000); }
  }

  /** With the hand and out loud; from the car through the window. */
  private greet(m: Mate, back: boolean): void {
    const g = this.g, f = g.foot;
    this.greeted.set(m.id, performance.now() + 45_000);
    this.hail = null;
    const id = back ? g.mouth.next('tg.re.1', 'tg.re.2', 'tg.re.3') : g.mouth.next('tg.hi.1', 'tg.hi.2', 'tg.hi.3', 'em.salom.3');
    if (f.active && f.free && !f.loaded) { f.turnTo(m.x, m.z); f.pose('wave'); g.later(1.8, () => { if (!g.party.on) f.pose('idle'); }); }
    if (g.mouth.say(id, f.active ? { get x() { return f.x; }, get z() { return f.z; }, get y() { return f.y; }, p: f.person } : g.car, 'b-me', true)) this.did(id);
  }

  /** Bumped into somebody: nobody is hurt, and nothing is broken. */
  bumped(impact: number): void {
    const now = performance.now(), g = this.g;
    if (impact < 2.4 || now < this.oops) return;
    this.oops = now + 14_000;
    const id = g.mouth.next('tg.oops.1', 'tg.oops.2', 'tg.oops.3');
    if (g.mouth.say(id, g.car, 'b-me')) this.did(id);
  }

  /** Somebody near dances: his song, as loud as he is near, and he moves to it. */
  private listen(dt: number): void {
    const g = this.g, b = this.band;
    let m: Mate | null = null, e: Emote | null = null;
    if ((g.mode === 'drive' || g.mode === 'foot') && !g.party.on) for (const q of this.mates.near) {
      if (q.far > SONG) break;
      const x = q.where === FOOT && q.last!.pose >= DANCE ? EMOTES[q.last!.pose - DANCE] : null;
      if (x && x.kind !== 'say') { m = q; e = x; break; }
    }
    if (b && (b.m !== m || b.pose !== m.last!.pose)) this.quiet();
    if (!m || !e) return;
    this.band ??= { m, pose: m.last!.pose, music: new Music(e.song ?? e.id, 'me', 0) };
    this.band.music.tick(dt);
    this.band.music.set(0.42 * Math.max(0, 1 - m.far / SONG), g.pan(m.x, m.z) * 0.6);
    m.beat = this.band.music.beat;
  }
  private quiet(): void { this.band?.music.stop(); this.band = null; }

  blips(out: { x: number; z: number; col: string }[]): void { this.gather.blips(out); for (const m of this.mates.near) if (m.car.on || m.man.on) out.push({ x: m.x, z: m.z, col: m.ref && isPal(m.ref) ? '#3ddc64' : m.g && this.tag && m.g[0] === this.tag[0] ? COLOURS[m.g[1]] : '#35d0ff' }); }

  // ---- the race -----------------------------------------------------------------------------------

  nameOf(id: number): string { return id === this.id ? playerName() || t('c.tg.noname', id) : this.mates.list.get(id)?.name ?? t('c.tg.noname', id); }
  /** he has said yes, and the server has not yet put him on the list */
  private wish: Kind | null = null;
  private join(): void { sfx.ok(); this.wish = this.heat?.k ?? 'race'; this.line.send({ t: 'heat' }); }
  /** A contest rings, or he is in one that is about to begin: nothing else asks for him now. */
  get ringing(): boolean { const r = this.heat; return this.line.up && !!r && (r.s === 'call' || (r.s === 'grid' && r.in.includes(this.id))); }
  /** Nobody else has come, or there was no place left: robots take the grid, so that everybody who said yes gets his race. */
  private robots(k: Kind, tries = 0): void {
    const g = this.g;
    if (spot(k) || tries > 12) return;
    g.later(tries ? 0.7 : 1.3, () => {
      if (g.derby || g.mode === 'menu' || (this.heat && this.heat.s !== 'end' && this.heat.in.includes(this.id))) return;
      g.makeRoom();
      if (g.blocking || g.camScene || (g.mode !== 'drive' && g.mode !== 'foot')) { this.robots(k, tries + 1); return; }
      if (k === 'race') void import('./robots').then((m) => m.robotRace(g));
      else if (k === 'tank') void import('./arena').then((m) => { if (!g.derby && !g.blocking) g.derby = new m.Arena(g, m.alone()); });
      else if (isField(k)) void import('./field').then((m) => { if (!g.derby && !g.blocking) g.derby = new m.Field(g, k, m.alone(k)); });
    });
  }
  private goAt = 0;
  private setHeat(r: Heat | null): void {
    const was = this.heat, mine = (x: Heat | null): boolean => !!x?.in.includes(this.id), g = this.g;
    if (r && this.wish && mine(r)) { this.wish = null; toast(t('c.tg.joined'), 'good', 2600); }
    if (r?.s === 'off') {
      const my = mine(was) || !!this.wish;
      this.wish = null;
      if (g.derby) g.derby.leave();
      if (my) { toast(ofKind(was?.k, 'off'), 'info', 3600); this.robots(was?.k ?? 'race'); }
      r = null;
    } else if (r?.s === 'grid' && this.wish) { toast(t('c.tg.raceFull'), 'info', 3600); this.robots(this.wish); this.wish = null; }
    // the line was broken for so long that the others have finished without him
    if (!r && g.derby) g.derby.leave();
    this.heat = r;
    this.till = r ? performance.now() + r.left - (r.s === 'grid' ? this.line.rtt / 2 : 0) : 0;
    if (!r) return;
    if (r.s === 'grid') this.goAt = this.till;
    if (r.s === 'run' || r.s === 'end') g.derby?.news(r);
    if (r.s === was?.s || r.s !== 'call') return;
    if (r.by === this.id) toast(ofKind(r.k, 'mine'), 'good', 3600); else if (g.mode !== 'menu') { sfx.raise(); toast((r.g ? '🛡 ' : '') + ofKind(r.k, 'call', this.nameOf(r.by)), 'info', 5600); }
  }
  /** The race begins in a moment: he leaves the town as soon as he has his hands free, or the others go without him. */
  private toGrid(now: number): void {
    const g = this.g, r = this.heat;
    if (g.derby || !r || spot(r.k) || !r.in.includes(this.id) || !this.line.up) return;
    // whoever was busy for a moment still gets on the track, some seconds behind the others
    const late = r.s === 'run' && now - this.goAt < LATE;
    if (r.s !== 'grid' && !late) return;
    g.makeRoom();
    if ((g.mode === 'drive' || g.mode === 'foot') && !g.blocking && !g.camScene && !g.street.scene && !g.party.on && !g.works.on) {
      if (r.k === 'tank' || isField(r.k)) { this.toArena(r); return; }
      g.derby = new Derby(g, r, this.id, this.goAt, { send: (d) => this.line.send({ t: 'lap', d }), home: (ms) => this.line.send({ t: 'done', ms }), quit: () => this.line.send({ t: 'quit' }), name: (id) => this.nameOf(id), done: () => { g.derby = null; } });
      return;
    }
    if (now - this.goAt > LATE - 1000) { this.line.send({ t: 'quit' }); this.heat = null; toast(t('c.dr.busy'), 'info', 4200); }
  }
  private arenaT = 0;
  private toArena(r: Heat): void {
    const now = performance.now();
    if (now < this.arenaT) return;
    this.arenaT = now + 3000;
    if (isField(r.k)) {
      const k = r.k;
      void import('./field').then(({ Field }) => {
        const g = this.g;
        if (g.derby || this.heat?.k !== k || (this.heat.s !== 'grid' && this.heat.s !== 'run') || (g.mode !== 'drive' && g.mode !== 'foot') || g.blocking) return;
        g.derby = new Field(g, k, { ids: [...r.in], id: this.id, go: this.goAt, sides: r.tm, send: (x) => this.line.send({ t: 'act', ...x }), quit: () => this.line.send({ t: 'quit' }), name: (id) => this.nameOf(id) });
      }).catch(() => { this.arenaT = 0; });
      return;
    }
    void import('./arena').then(({ Arena }) => {
      const g = this.g;
      if (g.derby || this.heat?.k !== 'tank' || (this.heat.s !== 'grid' && this.heat.s !== 'run') || (g.mode !== 'drive' && g.mode !== 'foot') || g.blocking) return;
      g.derby = new Arena(g, { ids: r.in, id: this.id, go: this.goAt, send: (x) => this.line.send({ t: 'gun', ...x }), quit: () => this.line.send({ t: 'quit' }), name: (id) => this.nameOf(id) });
    }).catch(() => { this.arenaT = 0; });
  }
  /** Calls everybody into the arena, or comes along. */
  tanks(): boolean {
    if (!this.line.up || (this.heat && this.heat.s !== 'call' && this.heat.s !== 'end')) return false;
    sfx.ok(); this.line.send({ t: 'heat', k: 'tank' });
    return true;
  }
  /** how many others are in the city */
  get others(): number { return this.line.up ? this.mates.list.size : 0; }
  /** Back in town: what he has to say about it. */
  cheer(won: boolean): void { const g = this.g, id = won ? 'tg.win.1' : 'tg.lose.1'; if (g.mouth.say(id, g.foot.active ? g.foot : g.car, 'b-me')) this.did(id); }

  /** One player as a row: place, name, what he drives, what he has earned. */
  private row(place: number, id: number, name: string, sub: string, m: number, lv = 0): HTMLElement {
    return h('div', { class: 'crew-row' + (id === this.id ? ' me' : '') + (place === 1 ? ' first' : '') }, h('i', null, String(place)), h('span', { class: 'crew-lv', html: badge(lv) }), h('div', null, h('b', null, name, id === this.id ? h('small', null, t('c.tg.you')) : null), h('span', null, sub)), h('em', null, short(m)));
  }
  // ---- pages --------------------------------------------------------------------------------------

  /** Everybody in the city, with the buttons for a friend and for a race. */
  open(): void {
    const g = this.g;
    if (g.blocking) return;
    sfx.tap();
    const list = h('div', { class: 'crew-list' }), note = h('p', { class: 'goal-note' });
    const ask = btn('', () => { if (this.heat?.s === 'call') this.join(); else if (!this.mates.list.size) this.robots('race'); else { sfx.ok(); this.line.send({ t: 'heat' }); } s.close(); }, 'btn btn-race');
    const call = (k: Kind): HTMLElement => btn(t('cb.k.' + k), () => { s.close(); this.gather.call(k); }, 'btn'), tank = h('div', { class: 'crew-calls' }, call('tank'), call('drag'), call('drift'), call('show'), btn('🎮 ' + t('fd.play'), () => { s.close(); window.setTimeout(() => openGames(g), 60); }, 'btn btn-primary'), btn(t('cb.meet'), () => { s.close(); this.gather.meet(); }, 'btn btn-go'));
    const s: Sheet = g.modal([note, list, ask, tank, clubButton('crew-chat club-pill', () => { s.close(); openClub((c, o) => g.modal(c, o), 'friends'); }, true) ?? '', chatButton('crew-chat', () => { s.close(); openChat((c, o) => g.modal(c, o)); }) ?? '', btn([svg(PEOPLE), t('c.tg.invite')], () => this.invite(), 'btn btn-go'), this.talk.hears ? btn(t('c.tk.leave'), () => { save().settings.talk = false; persist(); s.close(); this.silence(true); }, 'btn') : '', btn(t('c.tg.leave'), () => { save().courier.alone = true; persist(); s.close(); this.quit(); }, 'btn btn-ghost')],
      { title: t('c.tg.crew', this.mates.list.size + 1), dismissable: true, cls: 'crew-sheet', onClose: () => { this.page = null; } });
    const title = s.el.querySelector('h2')!;
    this.page = () => {
      const r = this.heat, left = mmss(this.till - performance.now()), up = this.line.up, all = [...this.mates.list.values()];
      title.textContent = t('c.tg.crew', all.length + 1);
      note.textContent = !up ? t('c.tg.lost') : r?.s === 'call' ? ofKind(r.k, 'note') : all.length ? t('c.tg.inviteNote') : t('c.tg.raceAlone');
      const me = { id: this.id, name: playerName() || t('c.tg.noname', this.id), n: this.n, m: this.m, car: g.spec.name, lv: levelOf(save().courier.delivered) };
      const rows = [me, ...all.map((q) => ({ id: q.id, name: q.name, n: q.n, m: q.m, car: q.spec.name, lv: q.lv }))].sort((a, b) => b.m - a.m || b.n - a.n);
      clear(list);
      list.append(...rows.map((q, i) => {
        const el = this.row(i + 1, q.id, q.name, [q.car, t('c.tg.parcels', q.n)].filter(Boolean).join(' · '), q.m, q.lv), o = this.mates.list.get(q.id);
        if (o?.mic && this.talk.hears) el.append(btn(svg(o.deaf ? ICON.mute : ICON.sound), () => { sfx.tap(); o.deaf = !o.deaf; if (o.deaf) this.talk.drop(o.id); this.page?.(); }, 'crew-mute' + (o.deaf ? ' on' : ''), { 'aria-label': t(o.deaf ? 'c.tk.hear' : 'c.tk.mute', o.name) }));
        return el;
      }));
      tank.hidden = !up || !all.length || (!!r && r.s !== 'end');
      ask.textContent = r?.s === 'call' ? `${t('c.tg.join')} · ${left}` : t(all.length ? 'c.tg.race' : 'c.tg.raceBots');
      // while others are on the track the next race has to wait
      ask.hidden = !up || (r?.s === 'call' && r.in.includes(this.id)) || r?.s === 'grid' || r?.s === 'run';
    };
    this.page();
  }

  /** His own place among the best (1 to 3, 10 more: the best of the day). */
  star = 0;
  private starred(w: number): void {
    const was = this.star % 10, now = w % 10, day = w >= 10 && this.star < 10;
    this.star = w;
    if (now && (!was || now < was)) { sfx.fanfare(); toast(t('kg.up' + now), 'good', 6000); } else if (was && (!now || now > was)) { sfx.lost(); toast(t(was === 1 ? 'kg.lost' : 'kg.down'), 'bad', 6000); } else if (day) { sfx.fanfare(); toast(t('kg.day'), 'good', 5200); }
  }

  /** Somebody's name was tapped: who he is, and what can be done with him. */
  private card(m: Mate): void {
    const g = this.g;
    if (g.blocking || (g.mode !== 'drive' && g.mode !== 'foot')) return;
    sfx.tap();
    const pal = !!m.ref && isPal(m.ref), s: Sheet = g.modal([h('div', { class: 'cb-row on' }, h('span', { class: 'cb-lv', html: badge(m.lv) }), m.g ? tagEl(m.g[0], m.g[1]) : null, h('div', null, h('b', null, m.name), h('small', null, levelName(m.lv) + ' · ' + m.spec.name))),
      m.ref && !pal ? btn(t('cb.add'), () => { s.close(); void befriend(m.ref); }, 'btn btn-go btn-lg btn-block') : '',
      m.ref ? btn(t('cb.go'), () => { s.close(); this.gather.visit(this.city, m.ref, m.name); }, 'btn btn-block') : '',
      m.ref ? btn(t('pu.give'), () => { s.close(); give((c, o) => g.modal(c, o), m.ref, m.name); }, 'btn btn-block') : '',
      btn(t('cb.title'), () => { s.close(); openClub((c, o) => g.modal(c, o), 'friends'); }, 'btn btn-ghost btn-block')], { title: m.name, dismissable: true, cls: 'crew-sheet mate-card' });
  }

  /** The link that leads into this very city. */
  private invite(): void {
    this.line.room ||= newCode();
    this.invited = true;
    void invite(t('c.tg.inviteText'), '#/kuryer/' + this.line.room);
  }

  /** In the garage: with the others or alone. */
  choose(): void {
    const g = this.g, c = save().courier, now = inTown();
    sfx.tap();
    const pick = (alone: boolean): void => { c.alone = alone; persist(); if (alone) this.quit(); sfx.ok(); s.close(); g.garage.refresh(); };
    const opt = (alone: boolean, name: string, note: string): HTMLElement => h('button', { type: 'button', class: 'crew-opt' + (!!c.alone === alone ? ' on' : ''), 'aria-pressed': String(!!c.alone === alone), onclick: () => pick(alone) }, h('b', null, t(name)), h('span', null, t(note)));
    const s: Sheet = g.modal([opt(false, 'c.tg.all', 'c.tg.allNote'), opt(true, 'c.tg.one', 'c.tg.oneNote'), now ? h('p', { class: 'goal-note' }, t('c.tg.now', now)) : '',
      btn([svg(PEOPLE), t('c.tg.invite')], () => { c.alone = false; persist(); this.invite(); s.close(); g.garage.refresh(); }, 'btn btn-go btn-block')], { title: t('c.tg.how'), dismissable: true, cls: 'crew-sheet' });
  }
  /** What the garage shows of it. */
  get state(): { on: boolean; n: number; guest: boolean } { return { on: this.together, n: this.line.up ? this.mates.list.size + 1 : inTown(), guest: this.guest }; }

  dispose(): void {
    window.clearTimeout(this.away);
    for (const f of this.off) f();
    this.silence();
    this.line.close();
    this.quiet();
    this.gather.dispose();
    this.mates.dispose();
    this.chip.remove();
    this.mic.remove();
  }
}
