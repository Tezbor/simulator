// The Telegram bot: it knows which player is which Telegram account, tells him his level and his group, and brings news.
// It fetches its messages itself (getUpdates), so it needs no address of its own and no second server. Without a token
// (TG_TOKEN) there is no bot and the game does not speak of it.
//
// A player comes from the game with a link that holds a word only this server knows, for a quarter of an hour. Nothing is
// kept before he has agreed, and /stop takes everything away again.
//
// The rows (pk | sk):   tg   | <telegram number>   name, user name, language, the player's mark
//                       start | <day>            how many pressed Start, from the game's link, and agreed: numbers only
//                       news | <time>              a message to everybody: text, button, how far it has got
import { randomBytes } from 'node:crypto';
import { dayOf } from './count.ts';
import type { Item, Store } from './store.ts';

export interface Fan { id: number; name: string; user: string; lang: number; ref: string; at: number; off: boolean }
interface News { at: number; text: string; label: string; url: string; ids: number[]; next: number; sent: number; gone: number; over: boolean }
interface Update { update_id: number; message?: { chat: { id: number; type: string }; from?: From; text?: string }; callback_query?: { id: string; from: From; data?: string; message?: { chat: { id: number }; message_id: number } }; my_chat_member?: { chat: { id: number; type: string }; new_chat_member: { status: string } } }
interface Day { all: number; game: number; yes: number }
interface From { id: number; first_name?: string; last_name?: string; username?: string; language_code?: string }
/** what the bot tells a player about himself */
export interface Card { name: string; n: number; level: [string, string, string]; group: string; place: number }

const WORD = 15 * 60_000, PER_SECOND = 25;
type Three = [string, string, string];
const T = {
  hello: ['Assalomu alaykum! Bu Tezbor o‘yinining boti. Profilingizni ulash uchun o‘yinda «Do‘stlar» sahifasini oching va «Telegramni ulash»ni bosing.', 'Здравствуйте! Это бот игры Tezbor. Чтобы подключить профиль, откройте в игре страницу «Друзья» и нажмите «Подключить Telegram».', 'Hello! This is the bot of the Tezbor game. To connect your profile, open the page “Friends” in the game and press “Connect Telegram”.'],
  ask: ['{0}, o‘yindagi profilingizni shu Telegramga ulaymizmi?\n\nBiz saqlaymiz: Telegram ismingiz, username va raqamli ID. Telefon raqamingizni so‘ramaymiz. Bot sizga o‘yin yangiliklarini yuboradi. Istalgan payt /stop yozsangiz, hammasi o‘chiriladi.', '{0}, подключить ваш игровой профиль к этому Telegram?\n\nМы сохраним имя в Telegram, username и числовой ID. Номер телефона не спрашиваем. Бот будет присылать новости игры. В любой момент напишите /stop, и всё удалится.', '{0}, connect your game profile to this Telegram?\n\nWe keep your Telegram name, user name and numeric ID. We do not ask for your phone number. The bot will send you news of the game. Write /stop at any time and everything is deleted.'],
  yes: ['Roziman ✅', 'Согласен ✅', 'I agree ✅'], no: ['Yo‘q', 'Нет', 'No'],
  done: ['Tayyor! Profilingiz ulandi. O‘yinga qayting: sovg‘a sizni kutyapti 🎁', 'Готово! Профиль подключён. Вернитесь в игру: там ждёт подарок 🎁', 'Done! Your profile is connected. Go back to the game: a present is waiting 🎁'],
  nope: ['Yaxshi, hech narsa saqlanmadi.', 'Хорошо, ничего не сохранено.', 'All right, nothing was kept.'],
  late: ['Bu havolaning muddati tugagan. O‘yinda «Telegramni ulash»ni yana bir marta bosing.', 'Срок этой ссылки истёк. Нажмите в игре «Подключить Telegram» ещё раз.', 'This link has expired. Press “Connect Telegram” in the game once more.'],
  me: ['👤 {0}\n🏅 Daraja: {1}\n📦 Posilkalar: {2}\n👥 Guruh: {3}\n🏆 Shu haftadagi o‘rin: {4}', '👤 {0}\n🏅 Уровень: {1}\n📦 Посылки: {2}\n👥 Группа: {3}\n🏆 Место на этой неделе: {4}', '👤 {0}\n🏅 Level: {1}\n📦 Parcels: {2}\n👥 Group: {3}\n🏆 Place this week: {4}'],
  stop: ['Hammasi o‘chirildi. Endi yangilik yubormaymiz. Qaytmoqchi bo‘lsangiz, o‘yindan yana ulang.', 'Всё удалено, новостей больше не будет. Захотите вернуться, подключитесь из игры снова.', 'Everything is deleted and there will be no more news. If you want to come back, connect again from the game.'],
  play: ['O‘ynash ▶️', 'Играть ▶️', 'Play ▶️'],
} satisfies Record<string, Three>;
const say = (k: keyof typeof T, l: number, ...a: (string | number)[]): string => T[k][l].replace(/\{(\d)\}/g, (_, i) => String(a[Number(i)] ?? ''));
const langOf = (f?: From): number => (f?.language_code?.startsWith('ru') ? 1 : f?.language_code?.startsWith('en') ? 2 : 0);

export class Bot {
  name = '';
  fans = new Map<number, Fan>();
  private byRef = new Map<string, Fan>();
  private words = new Map<string, { ref: string; till: number }>();
  private waiting = new Map<number, string>();
  private news: News | null = null;
  /** Who pressed Start is not kept, only how many: these lists live until the server restarts, so that one person counts once. */
  private days = new Map<string, Day>();
  private seen = { all: new Set<number>(), game: new Set<number>(), yes: new Set<number>() };
  private past: News[] = [];
  private offset = 0;
  private live = false;
  /** the player behind a mark, and the mark somebody has by now */
  card: (ref: string) => Promise<Card> = async () => ({ name: '', n: 0, level: ['', '', ''], group: '', place: 0 });
  same: (ref: string) => string = (r) => r;
  private token: string;
  private game: string;
  private store: Store;
  private now: () => number;
  private api: string;
  constructor(token: string, game: string, store: Store, now: () => number = Date.now, api = 'https://api.telegram.org') { this.token = token; this.game = game; this.store = store; this.now = now; this.api = api; }

  async load(): Promise<void> {
    if (!this.token) return;
    for (const x of await this.store.all('tg')) { if (x.off) continue; const f: Fan = { id: Number(x.sk), name: String(x.name ?? ''), user: String(x.user ?? ''), lang: Number(x.lang) || 0, ref: String(x.ref ?? ''), at: Number(x.at) || 0, off: false }; this.fans.set(f.id, f); this.byRef.set(f.ref, f); }
    for (const x of await this.store.all('start')) this.days.set(x.sk, { all: Number(x.all) || 0, game: Number(x.game) || 0, yes: Number(x.yes) || 0 });
    this.past = (await this.store.all('news')).slice(-20).map((x) => ({ at: Number(x.at), text: String(x.text), label: String(x.label ?? ''), url: String(x.url ?? ''), ids: (x.ids as number[]) ?? [], next: Number(x.next) || 0, sent: Number(x.sent) || 0, gone: Number(x.gone) || 0, over: !!x.over }));
    // a restart in the middle of a round: it goes on where it was
    this.news = this.past.find((n) => !n.over) ?? null;
  }
  has(ref: string): boolean { return this.byRef.has(ref); }
  /** A word for the link into the bot. */
  word(ref: string): string { const w = randomBytes(9).toString('base64url'); this.words.set(w, { ref, till: this.now() + WORD }); return w; }
  /** He goes on with another device: his mark has changed. */
  moved(from: string, to: string): void { const f = this.byRef.get(from); if (!f) return; this.byRef.delete(from); f.ref = to; this.byRef.set(to, f); void this.keep(f).catch(() => undefined); }

  private async call<R = unknown>(method: string, x: object, wait = 15_000): Promise<{ ok: boolean; result?: R; error_code?: number; parameters?: { retry_after?: number } }> {
    // the address holds the token: an error must never carry it into the log
    try { const r = await fetch(`${this.api}/bot${this.token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x), signal: AbortSignal.timeout(wait) }); return (await r.json()) as { ok: boolean }; } catch { return { ok: false, error_code: 0 }; }
  }
  private write(chat: number, text: string, keys?: object): Promise<{ ok: boolean; error_code?: number; parameters?: { retry_after?: number } }> { return this.call('sendMessage', { chat_id: chat, text, link_preview_options: { is_disabled: true }, ...(keys ? { reply_markup: { inline_keyboard: [[keys].flat()] } } : {}) }); }
  private async count(id: number, ...what: (keyof Day)[]): Promise<void> {
    const fresh = what.filter((k) => !this.seen[k].has(id));
    if (!fresh.length) return;
    const sk = dayOf(this.now()), d = this.days.get(sk) ?? { all: 0, game: 0, yes: 0 };
    for (const k of fresh) { if (this.seen[k].size > 200_000) this.seen[k].clear(); this.seen[k].add(id); d[k]++; }
    this.days.set(sk, d);
    // a number that is not saved must not keep the bot from answering
    await this.store.put([{ pk: 'start', sk, ...d }]).catch((e: Error) => console.error('bot:', e.message));
  }
  private keep(f: Fan): Promise<void> { return this.store.put([{ pk: 'tg', sk: String(f.id), name: f.name, user: f.user, lang: f.lang, ref: f.ref, at: f.at, off: f.off } as Item]); }

  /** Listens until the server closes. */
  async run(): Promise<void> {
    if (!this.token) return;
    this.live = true;
    while (this.live && !this.name) {
      const me = await this.call<{ username?: string }>('getMe', {});
      this.name = me.result?.username ?? '';
      if (!this.name) { console.error('bot: Telegram does not know this token or cannot be reached'); await new Promise((r) => setTimeout(r, 60_000)); }
    }
    void this.call('setMyCommands', { commands: [{ command: 'men', description: 'Darajam va guruhim' }, { command: 'stop', description: 'Uzish va hammasini o‘chirish' }] });
    while (this.live) {
      const r = await this.call<Update[]>('getUpdates', { offset: this.offset, timeout: 25, allowed_updates: ['message', 'callback_query', 'my_chat_member'] }, 35_000);
      if (!r.ok) { await new Promise((d) => setTimeout(d, (r.parameters?.retry_after ?? 5) * 1000)); continue; }
      for (const u of r.result ?? []) { this.offset = u.update_id + 1; await this.got(u).catch((e: Error) => console.error('bot:', e.message)); }
    }
  }
  stop(): void { this.live = false; }

  async got(u: Update): Promise<void> {
    const q = u.callback_query, m = u.message, t = this.now();
    if (u.my_chat_member) { if (u.my_chat_member.chat.type === 'private' && u.my_chat_member.new_chat_member.status === 'kicked') await this.forget(u.my_chat_member.chat.id); return; }
    if (q) {
      const ref = this.waiting.get(q.from.id), l = langOf(q.from);
      void this.call('answerCallbackQuery', { callback_query_id: q.id });
      if (q.message) void this.call('editMessageReplyMarkup', { chat_id: q.message.chat.id, message_id: q.message.message_id });
      this.waiting.delete(q.from.id);
      if (q.data === 'no') { await this.write(q.from.id, say('nope', l)); return; }
      if (q.data !== 'yes' || !ref) { await this.write(q.from.id, say('late', l)); return; }
      const now = this.same(ref), was = this.byRef.get(now);
      // one player, one account: the newer one counts
      if (was && was.id !== q.from.id) { this.fans.delete(was.id); await this.keep({ ...was, name: '', user: '', ref: '', off: true }); }
      const old = this.fans.get(q.from.id);
      if (!old) await this.count(q.from.id, 'yes');
      if (old) this.byRef.delete(old.ref);
      const f: Fan = { id: q.from.id, name: [q.from.first_name, q.from.last_name].filter(Boolean).join(' ').slice(0, 60), user: q.from.username ?? '', lang: l, ref: now, at: t, off: false };
      this.fans.set(f.id, f); this.byRef.set(now, f);
      await this.keep(f);
      await this.write(f.id, say('done', l), { text: say('play', l), url: this.game });
      return;
    }
    if (!m?.from || m.chat.type !== 'private') return;
    const l = langOf(m.from), text = (m.text ?? '').trim(), word = /^\/start (\S{8,40})$/.exec(text)?.[1];
    // whoever is connected already has been counted, or came before the counting began
    if (/^\/start\b/.test(text) && !this.fans.has(m.from.id)) await this.count(m.from.id, ...(word ? (['all', 'game'] as const) : (['all'] as const)));
    if (word) {
      const w = this.words.get(word);
      this.words.delete(word);
      if (!w || w.till < t) { await this.write(m.from.id, say('late', l)); return; }
      this.waiting.set(m.from.id, w.ref);
      const c = await this.card(this.same(w.ref));
      await this.write(m.from.id, say('ask', l, c.name || m.from.first_name || ''), [{ text: say('yes', l), callback_data: 'yes' }, { text: say('no', l), callback_data: 'no' }]);
      return;
    }
    const f = this.fans.get(m.from.id);
    if (/^\/stop\b/.test(text)) { await this.forget(m.from.id); await this.write(m.from.id, say('stop', l)); return; }
    if (f) { const c = await this.card(this.same(f.ref)); await this.write(f.id, say('me', l, c.name || f.name, c.level[l], c.n, c.group || '-', c.place || '-'), { text: say('play', l), url: this.game }); return; }
    await this.write(m.from.id, say('hello', l), { text: say('play', l), url: this.game });
  }
  private async forget(id: number): Promise<void> {
    const f = this.fans.get(id);
    if (!f) return;
    this.fans.delete(id); this.byRef.delete(f.ref);
    await this.store.put([{ pk: 'tg', sk: String(id), off: true }]);
  }
  minute(): void { const t = this.now(); for (const [k, w] of this.words) if (w.till < t) this.words.delete(k); if (this.waiting.size > 5000) this.waiting.clear(); }

  // ---- news to everybody ---------------------------------------------------------------------------

  /** Writes to one account only, to see how it looks. */
  async test(id: number, text: string, label: string, url: string): Promise<boolean> { return this.fans.has(id) && (await this.write(id, text, url ? { text: label || 'Tezbor', url } : undefined)).ok; }
  send(text: string, label: string, url: string): string {
    if (!this.name) return 'nobot';
    if (this.news) return 'busy';
    if (!this.fans.size) return 'nobody';
    this.news = { at: this.now(), text, label, url, ids: [...this.fans.keys()], next: 0, sent: 0, gone: 0, over: false };
    this.past.push(this.news);
    return 'ok';
  }
  private busy = false;
  /** Once a second: the next few. Telegram takes about thirty messages a second for nothing. */
  async second(): Promise<void> {
    const n = this.news;
    if (!n || this.busy || !this.name) return;
    this.busy = true;
    try {
      const some = n.ids.slice(n.next, n.next + PER_SECOND);
      let wait = 0;
      const again: number[] = [];
      await Promise.all(some.map(async (id) => {
        if (!this.fans.has(id)) { n.gone++; return; }
        const r = await this.write(id, n.text, n.url ? { text: n.label || 'Tezbor', url: n.url } : undefined);
        if (r.ok) n.sent++;
        else if (r.error_code === 429) { wait = Math.max(wait, r.parameters?.retry_after ?? 5); again.push(id); }
        else { n.gone++; if (r.error_code === 403) await this.forget(id); }
      }));
      n.next += some.length;
      if (again.length) n.ids.push(...again);
      n.over = n.next >= n.ids.length;
      if (n.over || (n.next / PER_SECOND) % 10 < 1) await this.store.put([{ pk: 'news', sk: String(n.at), ...n, ids: n.over ? [] : n.ids } as unknown as Item]);
      if (n.over) this.news = null;
      if (wait) await new Promise((r) => setTimeout(r, wait * 1000));
    } finally { this.busy = false; }
  }
  /** For the admin's page. */
  overview(): object { return { bot: this.name, set: !!this.token, fans: [...this.fans.values()].sort((a, b) => b.at - a.at).slice(0, 2000).map((f) => ({ id: f.id, name: f.name, user: f.user, ref: f.ref, at: f.at, lang: f.lang })), total: this.fans.size, starts: [...this.days].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([day, d]) => ({ day, ...d })), news: this.past.slice(-20).reverse().map((n) => ({ at: n.at, text: n.text, all: n.over ? n.sent + n.gone : n.ids.length, sent: n.sent, gone: n.gone, over: n.over })) }; }
}
