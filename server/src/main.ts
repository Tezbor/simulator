// The small server behind the games. It counts players (count.ts), shows the numbers on a page behind a password, and
// carries the shared city of Fargo Kuryer (rooms.ts) over a WebSocket at /city.
// Settings, all from the environment: PORT, TABLE (DynamoDB; without it nothing outlives a restart), STATS_PASSWORD
// (without it there is no page), ORIGINS (the sites that may talk to it, by commas; * for all), CITY (players in one city).
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { Board } from './board.ts';
import { Bot } from './bot.ts';
import { Chat } from './chat.ts';
import { isPlace } from './wire.ts';
import { readPing, Counter } from './count.ts';
import { Friends, refOf } from './friends.ts';
import { Groups } from './groups.ts';
import { LARGEST, Saves } from './saves.ts';
import { Purse } from './purse.ts';
import { Rooms, type Line, type Player } from './rooms.ts';
import { LEVELS, LEVEL_RU, LEVEL_UZ } from './steps.ts';
import { MemoryStore, TableStore } from './store.ts';
import { People, levelOf } from './people.ts';
import { Stats } from './stats.ts';

const env = process.env, PORT = Number(env.PORT ?? 8080), ORIGINS = (env.ORIGINS ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const store = env.TABLE ? new TableStore(env.TABLE) : new MemoryStore();
const counter = new Counter(store), friends = new Friends(store), saves = new Saves(store), chat = new Chat(store);
counter.friends = friends;
const rooms = new Rooms(Number(env.CITY) || 200);
rooms.onJoin = (key, named) => counter.joined(key, named);
rooms.onRace = () => { counter.races++; };
rooms.onMic = () => { counter.mics++; };
rooms.talk = env.TALK !== 'off';
const stats = new Stats(counter, env.STATS_PASSWORD ?? '', () => rooms.sizes), people = new People(store, counter);
stats.people = people; stats.chat = chat; stats.onSaid = () => { counter.chat++; };
// friends, groups, the board of the best and the bot
const groups = new Groups(store), board = new Board(counter, people, store), bot = new Bot(env.TG_TOKEN ?? '', env.GAME_URL ?? 'https://simulator.tezbor.uz/', store);
const purse = new Purse(store);
stats.groups = groups; stats.bot = bot; stats.purse = purse;
/** marks are worked out from the number of a device; asked for so often that they are kept */
const marks = new Map<string, string>(), mark = (id: string): string => { let r = marks.get(id); if (!r) { if (marks.size > 50_000) marks.clear(); marks.set(id, (r = refOf(id))); } return r; };
let here = new Set<string>();
groups.where = (ref) => { const p = rooms.find(ref); return p ? { on: true, room: p.room?.code } : { on: here.has(ref) }; };
groups.push = (ref, d) => void rooms.toRef(ref, d);
groups.tagged = (ref, group, g) => rooms.tag(ref, group, g);
groups.known = (ref) => !bot.name || bot.has(ref);
rooms.mates = (device) => groups.near(mark(device));
rooms.onHello = (p, device) => {
  if (!device) return;
  p.w = board.star(device); stars.set(p, device);
  if (p.w) setTimeout(() => { if (p.room) rooms.star(p, p.w); }, 900);
  const ref = mark(device), was = groups.at(ref);
  p.ref = was?.ref ?? ref; p.group = was?.group ?? ''; p.g = groups.tagOf(was);
  // after the greeting
  setTimeout(() => { const d = p.room && groups.own(p.ref); if (d) rooms.toRef(p.ref, d); }, 700);
  // not known yet: his letters come a moment later
  if (!was) void groups.person(ref).then((q) => { if (!p.room) return; p.ref = q.ref; if (q.group) rooms.tag(q.ref, q.group, groups.tagOf(q)); const d = groups.own(q.ref); if (d) rooms.toRef(q.ref, d); }).catch(() => undefined);
};
const stars = new WeakMap<object, string>();
/** Who is first right now: his gold is seen at once, and so is that somebody has taken it from him. */
setInterval(() => {
  board.kings();
  rooms.each((p) => { const d = stars.get(p), w = d ? board.star(d) : 0; if (w !== p.w) rooms.star(p, w); });
}, 15_000).unref();
rooms.onCall = (p, k, room) => groups.call(p.ref, { t: 'club', k: 'call', name: p.name, what: k, room });
rooms.onMeet = (p, x, z) => groups.meet(p.ref, x, z, p.room?.code ?? '');
counter.onParcels = (id, n) => void groups.person(mark(id)).then((p) => groups.earned(p.ref, n)).catch(() => undefined);
saves.onMove = (from, to) => void groups.moved(mark(from), mark(to)).then(() => bot.moved(mark(from), mark(to))).catch((e: Error) => console.error('friends:', e.message));
bot.same = (ref) => groups.at(ref)?.ref ?? ref;
bot.card = async (ref) => { const p = await groups.person(ref), i = levelOf(p.n), l = LEVELS[i], g = groups.groups.get(p.group); return { name: p.name, n: p.n, level: [LEVEL_UZ[i], LEVEL_RU[i], l.name], group: g ? `${g.name} [${g.tag}]` : '', place: board.placeOf(p.ref) }; };
counter.onTurn = () => { groups.monday = board.monday; void people.close().then(() => board.load()).catch((e: Error) => console.error('list of players:', e.message)); };

export const allowed = (origin: string | undefined): boolean => ORIGINS.includes('*') || (!!origin && ORIGINS.includes(origin));
/** The address the load balancer saw. It is only used to stop floods, and forgotten after a minute. */
const from = (req: IncomingMessage): string => String(req.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim() || req.socket.remoteAddress || '?';
const seen = new Map<string, number>();
// a whole town can come from one address of a mobile operator, so the limit is high
const flood = (ip: string, most = 900): boolean => { const n = (seen.get(ip) ?? 0) + 1; seen.set(ip, n); return n > most; };
setInterval(() => seen.clear(), 60_000).unref();

const body = (req: IncomingMessage, most: number): Promise<string> => new Promise((done, bad) => {
  let s = '';
  req.setEncoding('utf8');
  req.on('data', (c: string) => { s += c; if (s.length > most) { bad(new Error('too long')); req.destroy(); } });
  req.on('end', () => done(s));
  req.on('error', bad);
});

/** What a device is told about itself: the name of its links, and the friends it has brought. */
const mine = (id: string): object => { const ref = refOf(id), h = friends.of(ref); return { ref, ...(h ? { came: h.came, done: h.done } : {}) }; };

/** One request of the chat: something to do, perhaps, and what there is to read afterwards. */
function talk(x: Record<string, unknown>): object {
  const d = typeof x.i === 'string' ? counter.devs.get(x.i) : undefined;
  // only somebody the counter knows from today can say anything; reading is free
  const p = d ? { id: d.id, name: typeof x.n === 'string' ? x.n : d.name, parcels: d.parcels, sec: d.sec0 + d.sec.reduce((a, v) => a + v, 0) } : null, id = Number(x.id) || 0;
  let did = '', pass: string | undefined;
  const boss = !!d && chat.admin(d.id, x.k);
  if (x.do) {
    const text = String(x.text ?? '');
    if (!d || !p) did = 'few';
    else if (x.do === 'enter') { pass = chat.enter(d.id, text.slice(0, 100)); did = pass ? 'ok' : 'wrong'; }
    else if (boss && x.do === 'say') did = chat.announce(d.id, text.slice(0, 800), !!x.pin, Number(x.re) || 0);
    else if (boss && x.do === 'pin') did = chat.pin(id, !!x.v);
    else if (boss && x.do === 'off') did = chat.remove(id, !!x.v);
    else if (x.do === 'say') did = chat.write(p, text.slice(0, 600), Number(x.re) || 0, isPlace(x.at) ? x.at : undefined);
    else if (x.do === 'vote') did = chat.vote(p, id, Number(x.v) || 0);
    else if (x.do === 'face') did = chat.react(p, id, Number(x.v));
    if (x.do === 'say' && did === 'ok') counter.chat++;
  }
  const me = p ? refOf(p.id) : '', high = boss || !!pass;
  return { did, me, n: p?.parcels ?? 0, elder: !!p && Chat.elder(p), silent: me ? chat.silent(me) : 0, list: chat.read(me, high, isPlace(x.in) ? x.in : ''), ...(high ? { boss: true } : {}), ...(pass ? { pass } : {}) };
}

/** How many want to be his friend, for the red dot. Read for the first time, it is known at the next ping. */
function asked(i: unknown): number { if (typeof i !== 'string' || !counter.devs.has(i)) return 0; const p = groups.at(mark(i)); if (!p) { void groups.person(mark(i)).catch(() => undefined); return 0; } const g = groups.groups.get(p.group); return p.asks.length + (g?.men.get(p.ref)?.role ? g.asks.length : 0); }
/** Friends and groups, or the board. */
async function club(x: Record<string, unknown>, best: boolean): Promise<object> {
  const d = typeof x.i === 'string' ? counter.devs.get(x.i) : undefined;
  if (best) return board.show(d?.id ?? '', groups.best(20));
  // only somebody the counter knows from today
  if (!d) return { did: 'soon', me: '', friends: [], asks: [], group: null, bot: bot.name, tg: false };
  const a = await groups.ask(mark(d.id), typeof x.n === 'string' ? x.n : d.name, d.parcels, x);
  return { ...a, bot: bot.name, tg: bot.has(a.me), ...(x.do === 'tg' && bot.name ? { code: bot.word(a.me), did: 'ok' } : {}) };
}

/** A promo code, a gift to somebody, or what others have sent. */
async function money(x: Record<string, unknown>, net: string): Promise<object> {
  const d = typeof x.i === 'string' ? counter.devs.get(x.i) : undefined;
  if (!d) return { did: 'soon' };
  const name = d.name, me = await groups.person(mark(d.id));
  if (x.do === 'code') return purse.claim(d.id, name, x.code, net);
  if (x.do === 'give') {
    const to = typeof x.to === 'string' && /^[2-9A-Z]{7}$/.test(x.to) ? (await groups.person(x.to)).ref : '', r = await purse.give(me.ref, name, d.parcels, to, x.sum);
    if (r.did === 'ok') void rooms.toRef(to, { t: 'gift' });
    return r;
  }
  return purse.take(me.ref, x.had);
}

async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://x'), path = url.pathname, origin = req.headers.origin;
  if (path === '/health') return void res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
  if (path === '/ping' && req.method === 'POST') {
    if (!allowed(origin) || flood(from(req))) return void res.writeHead(403).end();
    const p = readPing(await body(req, 800));
    if (!p) return void res.writeHead(400).end();
    await counter.ping(p);
    return void res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': origin ?? '*', vary: 'origin', 'cache-control': 'no-store' }).end(JSON.stringify({ asks: asked(p.i), gift: purse.waiting(groups.at(mark(p.i))?.ref ?? mark(p.i)), on: Math.max(1, counter.crowd), city: rooms.players, at: rooms.places, chat: chat.last, ...mine(p.i) }));
  }
  // what the games ask for with a sent text: the saved game, and the chat
  if (req.method === 'POST' && ['/save', '/load', '/chat', '/club', '/board', '/purse'].includes(path)) {
    if (!allowed(origin) || flood(from(req))) return void res.writeHead(403).end();
    const say = (code: number, x: object): void => void res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': origin ?? '*', vary: 'origin', 'cache-control': 'no-store' }).end(JSON.stringify(x));
    let x: Record<string, unknown>;
    try { x = JSON.parse(await body(req, path === '/save' ? LARGEST + 400 : 1200)) as Record<string, unknown>; } catch { return say(400, { no: 'form' }); }
    if (!x || typeof x !== 'object') return say(400, { no: 'form' });
    if (path === '/chat') return say(200, talk(x));
    if (path === '/club' || path === '/board') return say(200, await club(x, path === '/board'));
    if (path === '/purse') return say(200, await money(x, from(req)));
    const r = path === '/save' ? await saves.put(x) : await saves.get(x, from(req));
    return say(r.code, r.body);
  }
  if (path === '/stats' || path.startsWith('/stats/')) return stats.answer(req, res, path, () => body(req, 9000), url.searchParams);
  res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
}

const server = createServer((req, res) => {
  answer(req, res).catch((e: Error) => { if (e.message !== 'too long') console.error('request failed:', e.message); if (!res.headersSent) res.writeHead(500); res.end(); });
});
server.keepAliveTimeout = 65_000; // longer than the load balancer's, or it meets closed connections

// ---- the shared city ----
const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 1024, clientTracking: false });
server.on('upgrade', (req, socket, head) => {
  socket.on('error', () => socket.destroy());
  if (!ready || new URL(req.url ?? '/', 'http://x').pathname !== '/city' || !allowed(req.headers.origin) || flood(from(req))) { socket.end('HTTP/1.1 403 Forbidden\r\nconnection: close\r\n\r\n'); return; }
  wss.handleUpgrade(req, socket, head, welcome);
});
function welcome(ws: WebSocket): void {
  const line: Line = { send: (d) => { if (ws.readyState === ws.OPEN) ws.send(d); }, close: (code) => ws.close(code), get waiting() { return ws.bufferedAmount; } };
  let p: Player | null = null;
  // whoever has nothing to say in the first seconds is no game
  const late = setTimeout(() => { if (!p) ws.terminate(); }, 6000);
  ws.on('error', () => ws.terminate());
  ws.on('close', () => { clearTimeout(late); if (p) rooms.leave(p); });
  ws.on('message', (d: Buffer, binary: boolean) => {
    if (binary) { if (p) rooms.moved(p, d); return; }
    let x: unknown;
    try { x = JSON.parse(d.toString()); } catch { return void ws.close(1003); }
    if (!x || typeof x !== 'object') return void ws.close(1003);
    if (p) rooms.said(p, x as Record<string, unknown>);
    else if (!(p = rooms.hello(line, x as Record<string, unknown>))) ws.close(1008);
  });
}

let ready = false;
const every = (ms: number, f: () => unknown): void => void setInterval(async () => { try { await f(); } catch (e) { console.error('later:', (e as Error).message); } }, ms);
await Promise.all([counter.load(), friends.load(), chat.load(), groups.load(), bot.load(), purse.load()]);
// what the server before this one still wrote while this one was starting
setTimeout(() => void purse.load().catch((e: Error) => console.error('purse:', e.message)), 240_000).unref();
ready = true;
void bot.run();
counter.onTurn();
every(10_000, () => { counter.look(); here = new Set(counter.online().map((d) => groups.at(mark(d.id))?.ref ?? mark(d.id))); });
every(60_000, () => counter.save());
/** Links, messages, friends: a few rows, soon after they change; the parcels of the groups every five minutes. */
let round = 0;
const keep = async (): Promise<void> => { const r = [...friends.rows(), ...chat.rows(), ...groups.rows(++round % 20 === 0 || !ready)]; if (r.length) await store.put(r); };
every(15_000, keep);
every(60_000, () => { chat.minute(); bot.minute(); });
every(3600_000, () => { saves.hour(); purse.hour(); people.forget(); });
every(50, () => rooms.tick());
every(1000, () => rooms.second());
every(1000, () => bot.second());
server.listen(PORT, () => console.log('listening on ' + PORT + (env.TABLE ? '' : ', numbers only in memory')));

async function stop(): Promise<void> {
  if (!ready) return;
  ready = false;
  console.log('closing');
  server.close();
  rooms.shut();
  bot.stop();
  await keep().catch((e: Error) => console.error('last words lost:', e.message));
  await counter.save(true).catch((e: Error) => console.error('last save failed:', e.message));
  process.exit(0);
}
process.on('SIGTERM', () => void stop());
process.on('SIGINT', () => void stop());
