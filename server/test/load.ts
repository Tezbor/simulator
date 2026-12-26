// Made-up players on a real server: node test/load.ts [ws://localhost:8080] [players] [seconds]. They drive in circles and
// send as much as a game does; at the end it says how old the news was and how much came over the line.
import { randomInt } from 'node:crypto';
import { WebSocket } from 'ws';
import { LETTERS, RACE, SIZE, STATE, WHEEL, WIRE, read, write } from '../src/wire.ts';

const url = (process.argv[2] ?? 'ws://localhost:8080').replace(/\/$/, '') + '/city', N = Number(process.argv[3] ?? 100), SEC = Number(process.argv[4] ?? 20), origin = process.env.ORIGIN ?? 'http://localhost:5190';
const age: number[] = [], rooms = new Map<string, number>();
let bytes = 0, packs = 0, seen = 0, up = 0, closed = 0, failed = 0;
const now = (): number => performance.now();
// OWN=1: cities of their own, so that nobody who really plays meets them
const OWN = !!process.env.OWN, tag = randomInt(LETTERS.length ** 3), own = (i: number): string => { let n = tag * 100 + Math.floor(i / 20), s = ''; for (let k = 0; k < 5; k++) { s += LETTERS[n % LETTERS.length]; n = Math.floor(n / LETTERS.length); } return s; };
const start = (i: number): Promise<WebSocket | null> => new Promise((done) => {
  const ws = new WebSocket(url, { origin, perMessageDeflate: false }), b = new Uint8Array(SIZE), d = new DataView(b.buffer);
  // half of them close together, as at the start of a shift, the others all over the town
  const cx = i % 2 ? 0 : ((i * 397) % 2400) - 1200, cz = i % 2 ? 0 : ((i * 211) % 1800) - 900, v = 12, rad = 40 + (i % 7) * 12;
  let timer: NodeJS.Timeout | undefined;
  ws.on('open', () => ws.send(JSON.stringify({ t: 'hi', v: WIRE, key: 'load-' + i + '-' + process.pid, room: OWN ? own(i) : '', name: 'Sinov', car: 'cobalt', logo: 'fargo', plate: '' })));
  ws.on('message', (m: Buffer, bin: boolean) => {
    bytes += m.length;
    if (!bin) { const x = JSON.parse(m.toString()) as { t: string; room?: string }; if (x.t === 'in') { rooms.set(x.room!, (rooms.get(x.room!) ?? 0) + 1); up++; done(ws); timer = setInterval(() => {
      const t = now(), a = (t / 1000) * (v / rad) + i;
      write(d, 0, { id: STATE, where: WHEEL, brake: false, left: false, right: false, full: false, t: Math.floor(t), x: cx + Math.cos(a) * rad, z: cz + Math.sin(a) * rad, heading: -a, vx: -Math.sin(a) * v, vz: Math.cos(a) * v, pose: 0, steer: 0.1 });
      ws.send(b);
    }, 1000 / 12); } return; }
    packs++;
    const v2 = new DataView(m.buffer, m.byteOffset, m.length), t = Math.floor(now()) & 0xffff;
    // all of them share this computer's clock, so the age is exact: there and back
    for (let k = 1; k < m.length; k += SIZE) { seen++; if (seen % 7 === 0) age.push((t - read(v2, k).t + 65536) & 0xffff); }
  });
  ws.on('close', () => { closed++; clearInterval(timer); });
  ws.on('error', () => { failed++; done(null); });
});
const list: (WebSocket | null)[] = [];
for (let i = 0; i < N; i += 25) list.push(...(await Promise.all(Array.from({ length: Math.min(25, N - i) }, (_, k) => start(i + k)))));
await new Promise((r) => setTimeout(r, 1500));
bytes = packs = seen = 0; age.length = 0;
const c0 = closed;
await new Promise((r) => setTimeout(r, SEC * 1000));
age.sort((a, b) => a - b);
const at = (q: number): number => age[Math.floor(age.length * q)] ?? 0;
console.log(`${up} of ${N} players in ${rooms.size} cities (${[...rooms.values()].join(', ')}); lost ${closed - c0}, refused ${failed}`);
console.log(`age of the news: half under ${at(0.5)} ms, 95 % under ${at(0.95)} ms, worst ${at(0.9999)} ms`);
console.log(`each player gets ${(bytes / N / SEC / 1024).toFixed(2)} kB/s in ${(packs / N / SEC).toFixed(1)} packets/s`);
void RACE;
for (const w of list) w?.close(1000);
setTimeout(() => process.exit(0), 300);
