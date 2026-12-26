// The small server behind the games. It counts players (count.ts), shows the numbers on a page behind a password, and
// carries the shared city of Fargo Kuryer (rooms.ts) over a WebSocket at /city.
// Settings, all from the environment: PORT, TABLE (DynamoDB; without it nothing outlives a restart), STATS_PASSWORD
// (without it there is no page), ORIGINS (the sites that may talk to it, by commas; * for all), CITY (players in one city).
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { readPing, Counter } from './count.ts';
import { Rooms, type Line, type Player } from './rooms.ts';
import { MemoryStore, TableStore } from './store.ts';
import { Stats } from './stats.ts';

const env = process.env, PORT = Number(env.PORT ?? 8080), ORIGINS = (env.ORIGINS ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const counter = new Counter(env.TABLE ? new TableStore(env.TABLE) : new MemoryStore());
const rooms = new Rooms(Number(env.CITY) || 20);
rooms.onJoin = (key, named) => counter.joined(key, named);
rooms.onRace = () => { counter.races++; };
rooms.onMic = () => { counter.mics++; };
rooms.talk = env.TALK !== 'off';
const stats = new Stats(counter, env.STATS_PASSWORD ?? '', () => rooms.sizes);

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

async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://x'), path = url.pathname, origin = req.headers.origin;
  if (path === '/health') return void res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
  if (path === '/ping' && req.method === 'POST') {
    if (!allowed(origin) || flood(from(req))) return void res.writeHead(403).end();
    const p = readPing(await body(req, 800));
    if (!p) return void res.writeHead(400).end();
    await counter.ping(p);
    return void res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': origin ?? '*', vary: 'origin', 'cache-control': 'no-store' }).end(JSON.stringify({ on: Math.max(1, counter.crowd), city: rooms.players }));
  }
  if (path === '/stats' || path.startsWith('/stats/')) return stats.answer(req, res, path, () => body(req, 400));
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
await counter.load();
ready = true;
every(10_000, () => counter.look());
every(60_000, () => counter.save());
every(50, () => rooms.tick());
every(1000, () => rooms.second());
server.listen(PORT, () => console.log('listening on ' + PORT + (env.TABLE ? '' : ', numbers only in memory')));

async function stop(): Promise<void> {
  if (!ready) return;
  ready = false;
  console.log('closing');
  server.close();
  rooms.shut();
  await counter.save(true).catch((e: Error) => console.error('last save failed:', e.message));
  process.exit(0);
}
process.on('SIGTERM', () => void stop());
process.on('SIGINT', () => void stop());
