import assert from 'node:assert/strict';
import test from 'node:test';
import { Board, mondayOf } from '../src/board.ts';
import { Bot } from '../src/bot.ts';
import { Counter } from '../src/count.ts';
import { refOf } from '../src/friends.ts';
import { Groups } from '../src/groups.ts';
import { People } from '../src/people.ts';
import { MemoryStore } from '../src/store.ts';
import type { Down } from '../src/wire.ts';

const id = (n: number): string => 'device-number-' + String(n).padStart(4, '0'), R = (n: number): string => refOf(id(n));
function set(): { g: Groups; store: MemoryStore; heard: [string, Down][]; tick(ms: number): void; ask(n: number, x?: object, name?: string): ReturnType<Groups['ask']> } {
  let t = Date.parse('2026-12-30T10:00:00Z');
  const store = new MemoryStore(), g = new Groups(store, () => t), heard: [string, Down][] = [];
  g.monday = '2026-12-28';
  g.push = (r, d) => void heard.push([r, d]);
  return { g, store, heard, tick: (ms) => { t += ms; }, ask: (n, x = {}, name = 'Player' + 'abcdefghijklmnopqrst'[n]) => g.ask(R(n), name, 5, x as Record<string, unknown>) };
}

test('two become friends only when both want it', async () => {
  const { ask, heard } = set();
  await ask(1); await ask(2);
  assert.equal((await ask(1, { do: 'ask', r: R(2) })).did, 'asked');
  assert.deepEqual(heard[0], [R(2), { t: 'club', k: 'ask', name: 'Playerb' }]);
  const b = await ask(2);
  assert.deepEqual([b.friends.length, b.asks.map((p) => p.r)], [0, [R(1)]]);
  assert.equal((await ask(2, { do: 'yes', r: R(1) })).did, 'ok');
  assert.deepEqual((await ask(1)).friends.map((p) => p.name), ['Playerc']);
  assert.equal((await ask(3, { do: 'yes', r: R(1) })).did, 'gone');
  assert.equal((await ask(1, { do: 'ask', r: R(1) })).did, 'self');
  await ask(1, { do: 'drop', r: R(2) });
  assert.equal((await ask(2)).friends.length, 0);
});

test('a group: who may do what', async () => {
  const { ask, heard, g } = set();
  assert.equal((await ask(1, { do: 'make', name: 'Fargo admin', tag: 'AA' })).did, 'rude');
  assert.equal((await ask(1, { do: 'make', name: 'X', tag: 'AA' })).did, 'short');
  const a = await ask(1, { do: 'make', name: 'Chilonzor', tag: 'chl', open: true }), gid = a.group!.id;
  assert.deepEqual([a.did, a.group!.tag, a.group!.role], ['ok', 'CHL', 2]);
  assert.equal((await ask(2, { do: 'make', name: 'chilonzor', tag: 'ZZ' })).did, 'taken');
  for (const n of [2, 3, 4]) assert.equal((await ask(n, { do: 'join', id: gid })).did, 'ok');
  assert.equal((await ask(2, { do: 'kick', r: R(3) })).did, 'may');
  assert.equal((await ask(1, { do: 'up', r: R(2) })).did, 'ok');
  // an admin makes admins and sends members away, but not another admin and not the owner
  assert.equal((await ask(2, { do: 'up', r: R(3) })).did, 'ok');
  assert.equal((await ask(2, { do: 'kick', r: R(3) })).did, 'may');
  assert.equal((await ask(2, { do: 'kick', r: R(1) })).did, 'may');
  assert.equal((await ask(2, { do: 'down', r: R(3) })).did, 'may');
  assert.equal((await ask(2, { do: 'kick', r: R(4) })).did, 'ok');
  assert.deepEqual(heard.at(-1), [R(4), { t: 'club', k: 'out', name: 'Chilonzor' }]);
  assert.equal((await ask(4)).group, null);
  assert.equal((await ask(4, { do: 'join', id: gid })).did, 'may');
  // the owner goes: an admin takes over
  await ask(1, { do: 'leave' });
  assert.equal((await ask(2)).group!.role, 2);
  assert.equal(g.groups.get(gid)!.men.size, 2);
});

test('a closed group asks its admins, and is only so large', async () => {
  const { ask, tick, g } = set(), gid = (await ask(0, { do: 'make', name: 'Yopiq', tag: 'YP', open: false })).group!.id;
  assert.equal((await ask(1, { do: 'join', id: gid })).did, 'asked');
  assert.equal((await ask(0)).group!.asks[0].r, R(1));
  assert.equal((await ask(0, { do: 'let', r: R(1) })).did, 'ok');
  await ask(0, { do: 'set', open: true });
  for (let i = 2; i < 10; i++) assert.equal((await ask(i, { do: 'join', id: gid })).did, 'ok');
  assert.equal((await ask(11, { do: 'join', id: gid })).did, 'full');
  g.earned(R(1), 120);
  assert.equal((await ask(11, { do: 'join', id: gid })).did, 'ok');
  assert.equal((await ask(1)).group!.wk, 120);
  assert.equal((await ask(1, { do: 'say', text: 'Salom hammaga' })).did, 'ok');
  assert.equal((await ask(1, { do: 'say', text: 'yana' })).did, 'slow');
  tick(2000);
  assert.equal((await ask(1, { do: 'say', text: '+998 90 123 45 67' })).did, 'private');
  assert.equal((await ask(2)).group!.say.length, 1);
});

test('everything is there after a restart, and on another telephone', async () => {
  const { ask, g, store } = set();
  const gid = (await ask(1, { do: 'make', name: 'Yunusobod', tag: 'YN' })).group!.id;
  await ask(2, { do: 'join', id: gid }); await ask(1, { do: 'ask', r: R(2) }); await ask(2, { do: 'yes', r: R(1) }); await ask(1, { do: 'say', text: 'Ketdik' });
  await g.moved(R(1), R(7));
  await store.put(g.rows(true));
  const h = new Groups(store); h.monday = '2026-12-28'; await h.load();
  const x = await h.ask(R(7), 'Yangi', 6, {});
  assert.deepEqual([x.me, x.group!.role, x.friends[0].r, x.group!.say[0].text], [R(7), 2, R(2), 'Ketdik']);
  // the old telephone is still the same player
  assert.equal((await h.ask(R(1), 'Yangi', 6, {})).me, R(7));
  assert.deepEqual((await h.ask(R(2), 'Playerc', 5, {})).friends.map((p) => p.r), [R(7)]);
});

test('the board counts what was delivered, week by week', async () => {
  let t = Date.parse('2026-12-27T08:00:00Z'); // a Sunday
  const now = (): number => t, store = new MemoryStore(), c = new Counter(store, now), people = new People(store, c, now), b = new Board(c, people, store, now);
  assert.equal(mondayOf('2026-12-27'), '2026-12-21'); assert.equal(mondayOf('2026-12-28'), '2026-12-28');
  await c.load(); await b.load();
  const play = async (n: number, name: string, v: number): Promise<void> => c.ping({ i: id(n), g: 'courier', n: name, v });
  await play(1, 'Aziz', 0); await play(2, 'Bobur', 9000); // whoever comes with a big number has not delivered it here
  for (let i = 1; i <= 10; i++) { t += 60_000; await play(1, 'Aziz', i * 3); await play(2, 'Bobur', 9000 + i); }
  let s = await b.show(id(2), []);
  assert.deepEqual(s.week.map((x) => [x.name, x.n]), [['Aziz', 30], ['Bobur', 13]]);
  assert.deepEqual(s.me.week, [2, 13]);
  assert.ok(!s.all.some((x) => x.name === 'Bobur'));
  await c.save(true);
  t = Date.parse('2026-12-28T04:00:00Z');
  await play(2, 'Bobur', 9012); await people.close(); await b.load();
  s = await b.show(id(1), []);
  assert.deepEqual([s.last.map((x) => x.name), s.week.map((x) => [x.name, x.n]), s.me.last, b.crown(id(1))], [['Aziz', 'Bobur'], [['Bobur', 2]], [1, 30], 1]);
});

test('the bot: a link, his word, news, and stop', async () => {
  const said: { method: string; x: Record<string, unknown> }[] = [], real = globalThis.fetch;
  globalThis.fetch = (async (u: string, o: { body: string }) => { const x = JSON.parse(o.body) as Record<string, unknown>; said.push({ method: String(u).split('/').pop()!, x }); return { json: async () => (x.chat_id === 9 ? { ok: false, error_code: 403 } : { ok: true, result: {} }) }; }) as unknown as typeof fetch;
  try {
    const store = new MemoryStore(), b = new Bot('secret', 'https://example.uz/', store);
    b.name = 'sinov_bot';
    const from = { id: 5, first_name: 'Ali', username: 'ali', language_code: 'uz' }, msg = (text: string) => b.got({ update_id: 1, message: { chat: { id: 5, type: 'private' }, from, text } });
    await msg('/start ' + b.word(R(1)));
    assert.equal(b.has(R(1)), false);
    await b.got({ update_id: 2, callback_query: { id: 'q', from, data: 'yes' } });
    assert.equal(b.has(R(1)), true);
    b.fans.set(9, { id: 9, name: 'x', user: '', lang: 0, ref: R(3), at: 0, off: false });
    assert.equal(b.send('Yangilik!', '', ''), 'ok'); assert.equal(b.send('Yana', '', ''), 'busy');
    await b.second();
    assert.equal(b.fans.has(9), false);
    assert.ok(said.some((s) => s.method === 'sendMessage' && s.x.text === 'Yangilik!' && s.x.chat_id === 5));
    const again = new Bot('secret', '', store); await again.load(); assert.equal(again.has(R(1)), true);
    // how many pressed Start: each once, those who are connected not again, and nothing about who they are
    const press = (id: number, text: string) => again.got({ update_id: 3, message: { chat: { id, type: 'private' }, from: { id, first_name: 'Vali' + id }, text } });
    const sums = (x: Bot) => (x.overview() as { starts: { all: number; game: number; yes: number }[] }).starts.reduce((n, d) => [n[0] + d.all, n[1] + d.game, n[2] + d.yes], [0, 0, 0]);
    const before = sums(again); assert.equal(before[2], 1);
    await press(5, '/start'); assert.deepEqual(sums(again), before);
    await press(71, '/start'); await press(71, '/start'); await press(72, '/start ' + again.word(R(2))); await press(73, 'salom');
    assert.deepEqual(sums(again), [before[0] + 2, before[1] + 1, 1]);
    assert.ok(![...store.rows.values()].some((x) => /Vali|7[12]\b/.test(JSON.stringify({ ...x, sk: x.pk === 'start' ? '' : x.sk }))));
    const third = new Bot('secret', '', store); await third.load(); assert.deepEqual(sums(third), sums(again));
    await msg('/stop');
    assert.equal(b.has(R(1)), false);
    assert.equal((await store.get('tg', '5'))?.name, undefined);
  } finally { globalThis.fetch = real; }
});
