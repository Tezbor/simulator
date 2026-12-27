// The line to the shared city (server/src/rooms.ts). It opens when it is wanted, comes back by itself when it breaks, and
// brings the name of the city along, so that everybody finds the same people again.
import type { Place } from '../../server/src/wire';
import { SHUT, VOICE, WIRE, type Down, type Look, type Up } from '../../server/src/wire';
import { deviceId, LIVE } from '../shared/count';

export interface Ears { look(): Look; heard(m: Down): void; moved(d: DataView): void; spoke(d: DataView): void; lost(): void }

export class Line {
  /** in a city at this moment */
  up = false;
  /** which one; kept while the line is down */
  room = '';
  /** there and back, ms */
  rtt = 160;
  /** the server's clock against performance.now(), ms */
  clock = 0;
  /** the page is older than the server: only loading it again helps */
  old = false;
  private ws: WebSocket | null = null;
  private want = false;
  private tries = 0;
  private again = 0;
  private beat = 0;
  /** when the last word came from the server */
  private heardAt = 0;
  /** this page, not this phone: two windows side by side are two players */
  private key = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');

  constructor(private ears: Ears) {}

  /** the city this page shows */
  place: Place = 'toshkent';

  get wanted(): boolean { return this.want; }

  open(room = this.room): void {
    if (this.old || !LIVE) return;
    if (this.want && room !== this.room) this.close();
    this.want = true;
    this.room = room;
    if (!this.ws && !this.again) this.dial();
  }
  close(): void {
    this.want = false;
    window.clearTimeout(this.again);
    this.again = this.tries = 0;
    const w = this.ws;
    this.drop();
    w?.close(1000);
  }
  send(m: Up): void { if (this.up) this.ws!.send(JSON.stringify(m)); }
  /** A phone that has slept often holds a line that is dead and does not know it. */
  check(): void {
    if (!this.up || performance.now() - this.heardAt < 13_000) return;
    const w = this.ws!;
    this.drop();
    w.close();
    if (this.want) this.dial();
  }
  /** Where he is. Skipped when the last ones have not even left yet: old news is worth nothing. */
  move(b: Uint8Array<ArrayBuffer>): void { if (this.up && this.ws!.bufferedAmount < 1500) this.ws!.send(b); }
  /** What he says; a line that cannot keep up leaves some out. */
  speak(b: Uint8Array<ArrayBuffer>): void { if (this.up && this.ws!.bufferedAmount < 4000) this.ws!.send(b); }

  private drop(): void {
    const was = this.up;
    this.ws = null;
    this.up = false;
    window.clearInterval(this.beat);
    if (was) this.ears.lost();
  }

  private dial(): void {
    this.again = 0;
    let ws: WebSocket;
    try { ws = new WebSocket(LIVE.replace(/^http/, 'ws') + '/city'); } catch { return; }
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    const late = window.setTimeout(() => { if (!this.up) ws.close(); }, 9000);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hi', v: WIRE, key: this.key, room: this.room, at: this.place, tk: 3, i: deviceId(), ...this.ears.look() } satisfies Up));
    ws.onmessage = (e: MessageEvent<string | ArrayBuffer>) => {
      if (ws !== this.ws) return;
      this.heardAt = performance.now();
      if (typeof e.data !== 'string') { const d = new DataView(e.data); if (d.getUint8(0) === VOICE) this.ears.spoke(d); else this.ears.moved(d); return; }
      const m = JSON.parse(e.data) as Down;
      if (m.t === 'old') { this.old = true; this.want = false; }
      else if (m.t === 'in') {
        this.up = true; this.tries = 0; this.room = m.room; this.clock = m.now - performance.now();
        const ask = (): void => { this.check(); this.send({ t: 'echo', c: Math.round(performance.now()) }); };
        ask();
        this.beat = window.setInterval(ask, 5000);
      } else if (m.t === 'echo') {
        const now = performance.now(), there = now - m.c;
        this.rtt += (Math.min(there, 1200) - this.rtt) * (there < this.rtt ? 0.5 : 0.15);
        this.clock = m.now + there / 2 - now;
        return;
      }
      this.ears.heard(m);
    };
    ws.onclose = (e) => {
      window.clearTimeout(late);
      if (ws !== this.ws) return;
      this.drop();
      if (!this.want || this.old || e.code === SHUT.taken) return;
      // a server that starts anew is given a moment, and not everybody knocks at once
      const sec = (e.code === SHUT.again ? 4 : Math.min(25, 1.2 * 2 ** this.tries)) * (0.7 + Math.random() * 0.9);
      this.tries++;
      this.again = window.setTimeout(() => { if (this.want) this.dial(); }, sec * 1000);
    };
  }
}
