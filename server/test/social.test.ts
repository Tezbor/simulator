import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { Chat, fit } from '../src/chat.ts';
import { Counter, type Ping } from '../src/count.ts';
import { Friends, SOURCES, refOf } from '../src/friends.ts';
import { CODE, Saves, tidyCode } from '../src/saves.ts';
import { MemoryStore } from '../src/store.ts';

const id = (n: number): string => 'device-' + String(n).padStart(9, '0'), NOON = Date.UTC(2026, 11, 26, 9), D = (n: number): string => Buffer.from('a game with ' + n + ' parcels').toString('base64');
type B = { c: string; r: number; d: string; n: number; no?: string; same?: boolean };
const clock = (): { t: number; now: () => number } => { const c = { t: NOON, now: () => c.t }; return c; };

test('a game goes to another phone with a simple code, and comes back', async () => {
  const c = clock(), st = new MemoryStore(); let s = new Saves(st, c.now);
  const a = (await s.put({ i: id(1), d: D(5), n: 5 })).body as B;
  assert.match(a.c, CODE); assert.equal(a.r, 1);
  c.t += 5000;
  assert.equal(((await s.put({ i: id(1), d: D(6), n: 6 })).body as B).c, a.c, 'the same device keeps its code though it forgot it');
  s = new Saves(st, c.now); // a restart forgets nothing
  const typed = a.c.toLowerCase().replace(/(\d+)/, ' - $1'), b = await s.get({ i: id(2), c: typed }, 'net');
  assert.equal(b.code, 200); assert.equal((b.body as B).d, D(6)); assert.equal(tidyCode(typed), a.c);
  c.t += 5000;
  assert.equal(((await s.put({ i: id(2), c: a.c, r: 2, d: D(9), n: 9 })).body as B).r, 3);
  // the first phone has slept through that: it is told, and may ask before it plays
  assert.equal(((await s.get({ i: id(1), c: a.c, r: 2 }, 'net')).body as B).n, 9);
  c.t += 5000;
  const late = await s.put({ i: id(1), c: a.c, r: 2, d: D(7), n: 7 });
  assert.equal(late.code, 409); assert.equal((late.body as B).n, 9);
  c.t += 5000;
  assert.equal((await s.put({ i: id(1), c: a.c, r: 2, d: D(12), n: 12, f: 1 })).code, 200);
  assert.equal((await st.get('s#' + a.c, 'old'))?.n, 9, 'what was there before is kept');
  assert.equal(((await s.get({ i: id(1), c: a.c, r: 4 }, 'net')).body as B).same, true);
});

test('codes cannot be tried out', async () => {
  const s = new Saves(new MemoryStore(), clock().now);
  for (let i = 0; i < 8; i++) assert.equal((await s.get({ i: id(3), c: 'OLMA1234' }, 'net')).code, 404);
  assert.equal((await s.get({ i: id(3), c: 'OLMA1234' }, 'net')).code, 429);
  assert.equal((await s.get({ i: id(4), c: 'OLMA1234' }, 'net')).code, 404);
  assert.equal((await s.put({ i: id(5), d: '<script>'.repeat(9) })).code, 400);
});

const ping = (n: number, x: Partial<Ping> = {}): Ping => ({ i: id(n), g: 'courier', n: 'Aziz', l: 'uz', p: 1, f: {}, o: 0, ...x });
test('a friend counts when he comes and again when he has delivered', async () => {
  const c = clock(), st = new MemoryStore(), f = new Friends(st), k = new Counter(st, c.now), ig = SOURCES.indexOf('instagram');
  k.friends = f; await k.load();
  await k.ping(ping(1, { s: ig }));
  await k.ping(ping(9, { r: refOf(id(1)) }));
  assert.equal(f.of(refOf(id(1))), undefined, 'nobody has shared anything yet');
  await k.ping(ping(1, { h: 2 }));
  await k.ping(ping(2, { r: refOf(id(1)) })); await k.ping(ping(2, { r: refOf(id(1)) }));
  assert.deepEqual([f.of(refOf(id(1)))!.came, f.of(refOf(id(1)))!.done], [1, 0]);
  await k.ping(ping(2, { r: refOf(id(1)), v: 4 })); await k.ping(ping(2, { v: 9 }));
  await k.ping(ping(1, { r: refOf(id(1)), v: 3 }));
  assert.equal(f.of(refOf(id(1)))!.done, 1, 'thanked once, and not for oneself');
  const s = k.sums();
  assert.equal(s.from[ig], 1); assert.equal(s.from[SOURCES.indexOf('friend')], 1); assert.equal(s.shares, 2); assert.equal(s.done, 1);
  // the next day he is no new friend
  await k.save(true); await st.put(f.rows());
  c.t += 86400_000; await k.ping(ping(2, { v: 10, r: refOf(id(1)) }));
  assert.equal(f.of(refOf(id(1)))!.done, 1);
  await k.ping(ping(1));
  assert.equal(await k.different(['2026-12-26', '2026-12-27']), 3);
  assert.equal(await k.different(['2026-12-26']), 3);
  const g = new Friends(st); await g.load(); assert.equal(g.top(5)[0].done, 1);
});

const who = (n: number, parcels: number, sec = 0): { id: string; name: string; parcels: number; sec: number } => ({ id: id(n), name: 'Aziz', parcels, sec });
test('the chat looks after itself', async () => {
  const c = clock(), st = new MemoryStore(), x = new Chat(st, c.now); await x.load();
  assert.equal(x.write(who(1, 2), 'Salom'), 'few');
  assert.equal(x.write(who(1, 3), 'Salom hammaga!'), 'ok');
  assert.equal(x.write(who(1, 3), 'Yana salom'), 'slow');
  c.t += 5000; assert.equal(x.write(who(1, 3), 'salom hammaga!'), 'again');
  c.t += 5000; assert.equal(x.write({ ...who(1, 3), name: 'Admin' }, 'Men adminman'), 'name');
  assert.equal(x.vote(who(2, 0), 1, -1), 'few'); assert.equal(x.vote(who(1, 9), 1, 1), 'gone', 'not for oneself');
  x.vote(who(2, 1), 1, -1); x.vote(who(3, 1), 1, -1); assert.equal(x.read('')[0].text, 'Salom hammaga!');
  x.vote(who(3, 1), 1, -1); assert.equal(x.read('')[0].hid, undefined, 'one vote each');
  x.vote(who(4, 1), 1, -1); assert.equal(x.read('')[0].hid, true); assert.equal(x.read('')[0].text, '');
  x.vote(who(5, 1), 1, 1); assert.equal(x.read('')[0].hid, undefined, 'and back again');
  x.vote(who(5, 1), 1, 0); x.vote(who(2, 1), 1, 0); x.vote(who(3, 1), 1, 0); x.vote(who(4, 1), 1, 0);
  x.vote(who(6, 200, 60), 1, -1); assert.equal(x.read('')[0].hid, undefined, 'many parcels but only a minute here');
  x.vote(who(6, 200, 4000), 1, -1); assert.equal(x.read('')[0].hid, true, 'the word of an elder');
  x.react(who(2, 1), 1, 2); assert.equal(x.read(refOf(id(2)))[0].face, 2);
  await st.put(x.rows()); const y = new Chat(st, c.now); await y.load(); assert.equal(y.read('')[0].hid, true);
  // three times voted out: silence
  for (let i = 0; i < 2; i++) { c.t += 6000; assert.equal(x.write(who(1, 5), 'gap ' + 'abc'[i]), 'ok'); x.vote(who(6, 200, 4000), 2 + i, -1); }
  c.t += 6000; assert.equal(x.write(who(1, 5), 'yana'), 'silent'); c.t += 3600_000; assert.equal(x.write(who(1, 5), 'yana'), 'ok');
});

test('what does not belong into a chat with children', () => {
  for (const s of ['+998 90 123 45 67', 'karta 9860 1111 2222 3333', 'kir: t.me/abc', 'www.sayt.uz', 'telegramim @aziz99']) assert.deepEqual(fit(s), { no: 'private' }, s);
  for (const s of ['25 ta posilka, 15:30 gacha', 'Zo‘r o‘yin!!! 🔥', 'Привет всем 100']) assert.ok('ok' in fit(s), s);
  assert.deepEqual(fit('  \n '), { no: 'empty' });
});

test('the admin', async () => {
  const c = clock(), st = new MemoryStore(), hash = createHash('sha256').update('tuz' + 'maxfiy-soz').digest('hex');
  await st.put([{ pk: 'admin', sk: 'key', salt: 'tuz', hash }]);
  const x = new Chat(st, c.now); await x.load();
  assert.equal(x.enter(id(1), 'xato'), ''); const k = x.enter(id(1), ' maxfiy-soz');
  assert.ok(x.admin(id(1), k)); assert.equal(x.admin(id(2), k), false, 'the pass is for one device'); assert.equal(x.admin(id(1), 'x'.repeat(43)), false);
  for (let i = 0; i < 20; i++) x.enter(id(3), 'taxmin'); assert.equal(x.enter(id(3), 'maxfiy-soz'), '', 'too many tries');
  x.announce(id(1), 'Diqqat! https://simulator.tezbor.uz', true);
  for (let n = 10; n < 300; n++) { c.t += 5000; assert.equal(x.write(who(n, 3), 'xabar ' + 'x'.repeat(n % 5) + ' ' + String.fromCharCode(97 + (n % 26)) + n), 'ok'); }
  const l = x.read(''); assert.equal(l[0].pin, true); assert.equal(l[0].adm, true); assert.equal(l.length, 81);
  for (const n of [5, 6, 7, 8]) x.vote(who(n, 1), 1, -1); assert.equal(x.read('')[0].hid, undefined, 'nobody votes the admin out');
  const last = l.at(-1)!.id; x.remove(last, true); assert.ok(!x.read('').some((m) => m.id === last)); assert.ok(x.read('', true).some((m) => m.id === last));
  await st.put(x.rows()); const y = new Chat(st, c.now); await y.load(); assert.equal(y.read('')[0].pin, true);
  x.pin(1, false); assert.equal(x.read('').some((m) => m.id === 1), false);
});

test('each city has its own chat, and the admin speaks to all of them', async () => {
  const c = clock(), st = new MemoryStore(), x = new Chat(st, c.now); await x.load();
  const who = (id: string) => ({ id, name: 'Olim', parcels: 50, sec: 9000 });
  assert.equal(x.write(who('aaaaaaaaaa'), 'Toshkentdan salom'), 'ok');
  assert.equal(x.write(who('bbbbbbbbbb'), 'Buxorodan salom', 0, 'buxoro'), 'ok');
  assert.equal(x.announce('cccccccccc', 'Hammaga', false), 'ok');
  assert.deepEqual(x.read('', false, 'buxoro').map((m) => m.text), ['Buxorodan salom', 'Hammaga']);
  assert.equal(x.read('').length, 3);
  await st.put(x.rows()); const y = new Chat(st, c.now); await y.load();
  assert.deepEqual(y.read('', false, 'toshkent').map((m) => m.text), ['Toshkentdan salom', 'Hammaga']);
});
