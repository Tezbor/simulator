// A player's progress, kept so that another phone can go on with it. No sign-up: the key is a word and four digits that
// the server hands out ("OLMA 4821"). One device writes, the others that know the code read; who has fallen behind is
// told so and gets the newer game.
//
// The rows (pk | sk):   s#<code>   | me     the game as the browser packed it, its number, which device wrote it
//                       s#<code>   | old    what was there before another device first wrote over it
//                       d#<device> | code   the code of a device
import { randomInt } from 'node:crypto';
import type { Store } from './store.ts';

/** Short words everybody can spell, none with an apostrophe. */
const WORDS = ('OLMA NON OSH CHOY GUL BOG QUYOSH OY YULDUZ TOG DARYO BULUT QOR YOZ KUZ BAHOR QISH ANOR ANJIR UZUM GILOS SHAFTOLI TARVUZ QOVUN BEHI NOK LIMON KIVI BANAN PIYOZ SABZI KARAM RAYHON KASHNICH ' +
  'SOMSA LAGMON MANTI SHASHLIK HALVA NAVVOT ASAL QAYMOQ QATIQ KAMALAK SHAMOL CHAQMOQ OTASH OLOV TOSH QUM KUMUSH OLTIN MARVARID GILAM ATLAS BESHIK CHINNI PIYOLA CHOYNAK LAGAN QOZON TANDIR SUPA ' +
  'BURGUT LOCHIN LAYLAK TOVUS KAPTAR QALDIRGOCH BULBUL TOTI SHER ARSLON YOLBARS AYIQ TULKI QUYON OHU TUYA OTCHA ECHKI KIYIK DELFIN BALIQ TOSHBAQA KAPALAK ASALARI CHUMOLI FIL PANDA ' +
  'DUTOR DOIRA NAY RUBOB TANBUR KARNAY SURNAY QOSHIQ RAQS BAYRAM NAVROZ SAYIL VARRAK KOPTOK SHAXMAT GOLIB POYGA RAKETA KEMA POYEZD SAMOLYOT TRAKTOR VELIK MOTOR RUL GAZ CHARX KOPRIK MINORA BOZOR ' +
  'CHORSU XIVA BUXORO NUKUS TERMIZ ZOMIN CHIMYON CHORVOQ SAMARQAND ANDIJON NAMANGAN QOQON NAVOIY JIZZAX GULISTON ARCHA TERAK CHINOR TOL MAJNUN LOLA ATIRGUL BINAFSHA MOYCHECHAK NILUFAR').split(' ');
export const CODE = /^[A-Z]{3,12}\d{4}$/;
/** As people type it: small letters, spaces, a hyphen in between. */
export const tidyCode = (s: unknown): string => (typeof s === 'string' ? s.slice(0, 40).toUpperCase().replace(/[^A-Z0-9]/g, '') : '');
const DEVICE = /^[A-Za-z0-9_-]{16,24}$/;
export const LARGEST = 40_000;

interface Meta { r: number; by: string }
export interface Reply { code: number; body: object }
const no = (code: number, why: string): Reply => ({ code, body: { no: why } });

export class Saves {
  /** what was written last, so that a save costs one write and no read */
  private meta = new Map<string, Meta>();
  private codes = new Map<string, string>();
  private wrong = new Map<string, number>();
  private last = new Map<string, number>();
  /** the player behind a code goes on with another device */
  onMove: (from: string, to: string) => void = () => {};
  private store: Store;
  private now: () => number;
  constructor(store: Store, now: () => number = Date.now) { this.store = store; this.now = now; }
  /** Once an hour the guesses are forgotten. */
  hour(): void { this.wrong.clear(); if (this.meta.size > 30_000) this.meta.clear(); if (this.codes.size > 30_000) this.codes.clear(); this.last.clear(); }
  private ttl(days = 400): number { return Math.floor(this.now() / 1000) + days * 86400; }

  private async metaOf(code: string): Promise<Meta | null> {
    const m = this.meta.get(code);
    if (m) return m;
    const x = await this.store.get('s#' + code, 'me');
    if (!x) return null;
    const got = { r: Number(x.r) || 0, by: String(x.by ?? '') };
    this.meta.set(code, got);
    return got;
  }
  private async fresh(): Promise<string> {
    for (;;) {
      const code = WORDS[randomInt(WORDS.length)] + String(randomInt(1000, 10_000));
      if (!this.meta.has(code) && !(await this.store.get('s#' + code, 'me'))) return code;
    }
  }

  /** `i` device, `c` its code if it knows one, `r` the number of the game it went on from, `d` the game, `n` parcels, `f` write in any case */
  async put(x: Record<string, unknown>): Promise<Reply> {
    const i = String(x.i ?? ''), d = x.d, n = Math.max(0, Math.floor(Number(x.n) || 0)), t = this.now();
    if (!DEVICE.test(i) || typeof d !== 'string' || d.length < 20 || d.length > LARGEST || !/^[A-Za-z0-9+/=]+$/.test(d)) return no(400, 'form');
    if (t - (this.last.get(i) ?? 0) < 1000) return no(429, 'soon');
    this.last.set(i, t);
    let code = tidyCode(x.c), m = CODE.test(code) ? await this.metaOf(code) : null;
    if (!m) {
      code = this.codes.get(i) ?? tidyCode((await this.store.get('d#' + i, 'code'))?.code);
      m = CODE.test(code) ? await this.metaOf(code) : null;
      if (m && m.by !== i) m = null; // it was handed to somebody else since
      if (!m) { code = await this.fresh(); m = { r: 0, by: i }; this.meta.set(code, m); }
    }
    this.codes.set(i, code);
    if (m.by !== i && m.r !== Number(x.r) && !x.f) return this.read(code, 409);
    const rows = [], first = m.r === 0, other = m.by !== i;
    if (other) { const was = await this.store.get('s#' + code, 'me'); if (was) rows.push({ ...was, sk: 'old', ttl: this.ttl(60) }); }
    m.r++; m.by = i;
    rows.push({ pk: 's#' + code, sk: 'me', d, n, r: m.r, by: i, at: t, ttl: this.ttl() });
    if (first || other) rows.push({ pk: 'd#' + i, sk: 'code', code, ttl: this.ttl() });
    await this.store.put(rows);
    return { code: 200, body: { c: code, r: m.r } };
  }

  private async read(code: string, status = 200): Promise<Reply> {
    const x = await this.store.get('s#' + code, 'me');
    return x ? { code: status, body: { c: code, r: Number(x.r) || 0, n: Number(x.n) || 0, d: String(x.d ?? '') } } : no(404, 'none');
  }

  /** The game behind a code. With `r`: only if somebody else has written a newer one. */
  async get(x: Record<string, unknown>, from: string): Promise<Reply> {
    const i = String(x.i ?? ''), code = tidyCode(x.c), r = x.r == null ? null : Number(x.r);
    if (!DEVICE.test(i)) return no(400, 'form');
    // a code can be guessed, but not by trying: a few mistakes an hour for a device, more for a whole network
    const tries = (k: string): number => this.wrong.get(k) ?? 0, miss = (): Reply => { for (const k of [i, from]) this.wrong.set(k, tries(k) + 1); return no(404, 'none'); };
    if (tries(i) >= 8 || tries(from) >= 60) return no(429, 'wait');
    if (!CODE.test(code)) return miss();
    const m = await this.metaOf(code);
    if (!m) return miss();
    if (r !== null && (m.by === i || m.r <= r)) return { code: 200, body: { same: true } };
    if (r === null) { if (m.by !== i) this.onMove(m.by, i); this.codes.set(i, code); await this.store.put([{ pk: 'd#' + i, sk: 'code', code, ttl: this.ttl() }]); }
    return this.read(code);
  }
}
