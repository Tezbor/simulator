// The page with the numbers: how many play now, a day, a month, which game, for how long and where they stop. One password
// for everybody who may see it; the browser then keeps a signed note for 90 days.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { timeOf, type Counter } from './count.ts';
import type { Chat } from './chat.ts';
import { SOURCES } from './friends.ts';
import type { Bot } from './bot.ts';
import type { Groups } from './groups.ts';
import type { Purse } from './purse.ts';
import type { People } from './people.ts';
import { GAMES, GAME_NAMES, LANGS, STEPS } from './steps.ts';

const DAYS = 90, MOST = 400;
/** whose hand it is when the admin writes from this page */
const BOSS = 'admin-of-the-stats-page';
const read = (name: string): string => readFileSync(new URL('../page/' + name, import.meta.url), 'utf8');
const FILES: Record<string, [string, string]> = { '/stats': ['text/html', read('index.html')], '/stats/page.css': ['text/css', read('page.css')], '/stats/page.js': ['text/javascript', read('page.js')], '/stats/admin.js': ['text/javascript', read('admin.js')] };
const SAFE = {
  'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

export class Stats {
  private tries = 0;
  private c: Counter;
  private password: string;
  private cities: () => number[];
  /** the list of players and the chat; without them these pages stay empty */
  people: People | null = null;
  chat: Chat | null = null;
  groups: Groups | null = null;
  bot: Bot | null = null;
  purse: Purse | null = null;
  onSaid: () => void = () => {};
  constructor(c: Counter, password: string, cities: () => number[] = () => []) { this.c = c; this.password = password; this.cities = cities; setInterval(() => { this.tries = 0; }, 60_000).unref(); }

  private sign(until: string): string { return createHmac('sha256', this.password).update('stats ' + until).digest('base64url'); }
  private same(a: string, b: string): boolean { const h = (x: string): Buffer => createHash('sha256').update(x).digest(); return timingSafeEqual(h(a), h(b)); }
  private inside(req: IncomingMessage): boolean {
    const [until, sign] = (/(?:^|; )stats=([^;]+)/.exec(req.headers.cookie ?? '')?.[1] ?? '').split('.');
    return !!sign && Number(until) > Date.now() && this.same(sign, this.sign(until));
  }

  async answer(req: IncomingMessage, res: ServerResponse, path: string, body: () => Promise<string>, query = new URLSearchParams()): Promise<void> {
    const send = (code: number, type: string, text: string, more: Record<string, string> = {}): void => void res.writeHead(code, { 'content-type': type + '; charset=utf-8', ...SAFE, ...more }).end(text);
    if (!this.password) return send(404, 'text/plain', 'not found');
    if (FILES[path]) return send(200, ...FILES[path]);
    if (path === '/stats/in' && req.method === 'POST') {
      if (++this.tries > 20) return send(429, 'application/json', '{"wait":true}');
      if (!this.same((await body()).trim(), this.password)) return send(401, 'application/json', '{}');
      const until = String(Date.now() + DAYS * 86400_000), local = /^localhost|^127\./.test(req.headers.host ?? '');
      return send(200, 'application/json', '{}', { 'set-cookie': `stats=${until}.${this.sign(until)}; Path=/stats; Max-Age=${DAYS * 86400}; HttpOnly; SameSite=Strict${local ? '' : '; Secure'}` });
    }
    if (path === '/stats/out' && req.method === 'POST') return send(200, 'application/json', '{}', { 'set-cookie': 'stats=; Path=/stats; Max-Age=0' });
    if (path === '/stats/data') return this.inside(req) ? send(200, 'application/json', JSON.stringify(this.data())) : send(401, 'application/json', '{}');
    if (path === '/stats/people' || path === '/stats/progress' || path === '/stats/chat' || path === '/stats/groups' || path === '/stats/bot' || path === '/stats/codes') {
      if (!this.inside(req)) return send(401, 'application/json', '{}');
      const json = (x: unknown): void => send(200, 'application/json', JSON.stringify(x ?? {})), q = query;
      if (path === '/stats/progress') return json(await this.people?.progress());
      if (path === '/stats/people') return json(await this.people?.page({ q: (q.get('q') ?? '').slice(0, 40), sort: q.get('sort') ?? '', page: Number(q.get('page')) || 0, lv: q.has('lv') ? Number(q.get('lv')) : undefined, named: q.get('named') === '1' }));
      const x = req.method === 'POST' ? (JSON.parse(await body()) as Record<string, unknown>) : {};
      if (path === '/stats/groups') { const did = x.do === 'remove' ? this.groups?.remove(String(x.id)) : x.do === 'hush' ? this.groups?.hush(String(x.id), Number(x.m)) : undefined; return json({ did, list: this.groups?.overview() ?? [] }); }
      if (path === '/stats/codes') {
        const p = this.purse, r = !p || !x.do ? {} : x.do === 'make' ? await p.make(x.code, Number(x.n), Number(x.most), Number(x.days) || 0) : { did: await p.stop(String(x.code), x.do === 'stop') };
        return json({ ...r, list: (p?.list() ?? []).map((c) => ({ ...c, used: c.used.map(({ name, at }) => ({ name, at })) })) });
      }
      if (path === '/stats/bot') {
        const text = String(x.text ?? '').trim().slice(0, 3500), label = String(x.label ?? '').trim().slice(0, 40), url = /^https:\/\/[^\s]+$/.test(String(x.url ?? '')) ? String(x.url).slice(0, 300) : '';
        const did = !x.do ? undefined : !text ? 'empty' : x.url && !url ? 'link' : x.do === 'test' ? ((await this.bot?.test(Number(x.to), text, label, url)) ? 'ok' : 'gone') : x.do === 'send' ? this.bot?.send(text, label, url) : undefined;
        return json({ did, ...(this.bot?.overview() ?? {}) });
      }
      return json(req.method === 'POST' ? this.moderate(x) : { list: this.chat?.read(BOSS, true) ?? [] });
    }
    if (path === '/stats/range') {
      if (!this.inside(req)) return send(401, 'application/json', '{}');
      // one period: how many different devices, and the curve of its last day
      const day = /^20\d\d-\d\d-\d\d$/, a = query.get('a') ?? '', b = query.get('b') ?? '';
      if (!day.test(a) || !day.test(b) || a > b) return send(400, 'application/json', '{}');
      const known = [...this.c.past.map((d) => d.day), this.c.day].filter((d) => d >= a && d <= b);
      return send(200, 'application/json', JSON.stringify({ a, b, uniq: await this.c.different(known), curve: await this.c.curves(b) }));
    }
    send(404, 'text/plain', 'not found');
  }

  /** The admin's hand in the chat. Whoever is inside this page is the admin; the cookie never comes from another site. */
  private moderate(x: Record<string, unknown>): object {
    const c = this.chat, id = Number(x.id) || 0;
    let did = 'gone';
    if (c && x.do === 'say') { did = c.announce(BOSS, String(x.text ?? '').slice(0, 800), !!x.pin, Number(x.re) || 0); if (did === 'ok') this.onSaid(); }
    else if (c && x.do === 'pin') did = c.pin(id, !!x.v);
    else if (c && x.do === 'off') did = c.remove(id, !!x.v);
    return { did, list: c?.read(BOSS, true) ?? [] };
  }

  /** All the page needs, at once. */
  data(): object {
    const c = this.c, today = c.sums(), days = [...c.past, today], months = new Map<string, { month: string; uniq: number; fresh: number }>(), now = Date.now();
    for (const d of days) {
      const m = d.day.slice(0, 7), x = months.get(m) ?? { month: m, uniq: 0, fresh: 0 };
      x.uniq += d.month; x.fresh += d.fresh;
      months.set(m, x);
    }
    const on = c.online().sort((a, b) => a.since - b.since);
    return {
      time: timeOf(now), games: GAMES.map((id) => ({ id, name: GAME_NAMES[id], steps: STEPS[id] })), langs: LANGS,
      on: GAMES.map((_, i) => on.filter((d) => d.game === i).length),
      list: on.slice(0, 80).map((d) => ({ name: d.name, game: d.game, min: Math.floor((now - d.since) / 60_000), phone: d.phone, lang: d.lang, step: d.far[d.game], again: !d.fresh })),
      sources: SOURCES, top: (c.friends?.top(30) ?? []).filter((x) => x.shares || x.came).map(({ name, shares, came, done }) => ({ name, shares, came, done })), day: c.day,
      days: days.slice(-MOST), since: days[0].day, total: days.reduce((a, d) => a + d.fresh, 0), months: [...months.values()].slice(-12),
      curve: c.curve, before: c.before, cities: this.cities(),
    };
  }
}
