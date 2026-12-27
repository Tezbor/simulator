import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Counter, readPing, type Ping } from '../src/count.ts';
import { MemoryStore } from '../src/store.ts';

const MIN = 60_000, id = (n: number): string => 'device-' + String(n).padStart(9, '0');
// 26 Dec 2026, 14:00 in Tashkent
const NOON = Date.UTC(2026, 11, 26, 9);
const p = (n: number, g: Ping['g'], f: Ping['f'] = {}, o = 0): Ping => ({ i: id(n), g, n: 'Aziz', l: 'uz', p: 1, f, o });

test('minutes go to the game he was in, a closed page stops the clock', async () => {
  let t = NOON;
  const c = new Counter(new MemoryStore(), () => t);
  await c.load();
  await c.ping(p(1, 'hub'));
  t += MIN; await c.ping(p(1, 'courier', { courier: 2 }));
  for (let i = 0; i < 9; i++) { t += MIN; await c.ping(p(1, 'courier', { courier: 5 })); }
  c.look(); assert.equal(c.crowd, 1);
  t += MIN / 2; await c.ping(p(1, 'courier', { courier: 5 }, 1));
  c.look(); assert.equal(c.crowd, 0);
  t += 30 * MIN; await c.ping(p(1, 'depo'));
  const s = c.sums();
  assert.deepEqual(s.sec, [60, 570, 0, 0, 0, 0, 0]);
  assert.deepEqual(s.who, [1, 1, 1, 0, 0, 0, 0]);
  assert.equal(s.visits, 2);
  assert.equal(s.uniq, 1);
  assert.deepEqual(s.reach[1], [1, 1, 1, 1, 1, 0, 0, 0]);
  assert.deepEqual(s.reach[2], [1, 0, 0, 0, 0]);
  assert.equal(s.peak, 1);
});

test('somebody who vanished without a word is gone after a while and costs no minutes', async () => {
  let t = NOON;
  const c = new Counter(new MemoryStore(), () => t);
  await c.load();
  await c.ping(p(1, 'courier'));
  t += 3 * MIN; c.look(); assert.equal(c.crowd, 0);
  t += 60 * MIN; await c.ping(p(1, 'courier'));
  assert.equal(c.sums().sec[1], 100);
  assert.equal(c.sums().visits, 2);
});

test('a restart forgets nothing and counts nobody twice', async () => {
  let t = NOON;
  const store = new MemoryStore();
  let c = new Counter(store, () => t);
  await c.load();
  for (let i = 0; i < 40; i++) await c.ping(p(i, 'courier', { courier: 1 + (i % 4) }));
  c.look();
  t += MIN; for (let i = 0; i < 40; i++) await c.ping(p(i, 'courier', { courier: 1 + (i % 4) }));
  const before = c.sums();
  await c.save(true);
  c = new Counter(store, () => t);
  await c.load();
  assert.deepEqual(c.sums(), before);
  t += MIN; await c.ping(p(3, 'courier', { courier: 6 })); await c.ping(p(99, 'story'));
  const s = c.sums();
  assert.equal(s.uniq, 41); assert.equal(s.fresh, 41); assert.equal(s.peak, 40);
  assert.deepEqual(s.reach[1], [40, 30, 20, 10, 1, 1, 0, 0]);
  assert.equal(s.sec[1], 40 * 60 + 60);
});

test('midnight closes the day; the same people are not new, a new month counts them once more', async () => {
  let t = Date.UTC(2026, 11, 31, 18, 58); // 23:58 on New Year's Eve
  const store = new MemoryStore();
  let c = new Counter(store, () => t);
  await c.load();
  await c.ping(p(1, 'courier', { courier: 3 })); await c.ping(p(2, 'courier'));
  c.look();
  t += MIN; await c.ping(p(1, 'courier', { courier: 3 }));
  t += 2 * MIN;
  await Promise.all([c.ping(p(1, 'courier', { courier: 4 })), c.ping(p(1, 'courier', { courier: 4 }))]);
  assert.equal(c.day, '2027-01-01');
  assert.equal(c.past.at(-1)!.uniq, 2);
  let s = c.sums();
  assert.equal(s.uniq, 1); assert.equal(s.fresh, 0); assert.equal(s.month, 1);
  assert.deepEqual(s.reach[1], [0, 0, 0, 1, 0, 0, 0, 0]);
  await c.save(true);
  // the next day, after a restart, both come again
  t += 24 * 60 * MIN;
  c = new Counter(store, () => t);
  await c.load();
  assert.deepEqual(c.past.map((d) => [d.day, d.uniq, d.fresh]), [['2026-12-31', 2, 2], ['2027-01-01', 1, 0]]);
  await c.ping(p(1, 'courier', { courier: 4 })); await c.ping(p(2, 'courier'));
  s = c.sums();
  assert.equal(s.fresh, 0); assert.equal(s.month, 1); // number 2 comes for the first time this month
  assert.deepEqual(s.reach[1], [0, 0, 0, 0, 0, 0, 0, 0]);
});

test('few writes: a player who stays costs two rows every five minutes', async () => {
  let t = NOON;
  const store = new MemoryStore(), c = new Counter(store, () => t);
  await c.load();
  for (let i = 0; i < 20; i++) { await c.ping(p(1, 'courier')); await c.save(); t += MIN; }
  assert.ok(store.writes <= 4 * 5, String(store.writes));
});

test('nonsense is turned away', () => {
  assert.equal(readPing('hello'), null);
  assert.equal(readPing('null'), null);
  assert.equal(readPing('{"i":"short","g":"courier"}'), null);
  assert.equal(readPing(JSON.stringify({ i: id(1), g: 'chess' })), null);
  assert.equal(readPing(JSON.stringify({ i: id(1) + '<script>', g: 'depo' })), null);
  assert.deepEqual(readPing(JSON.stringify({ i: id(1), g: 'depo', f: { depo: 99, courier: -3, x: 4 } }))!.f, { depo: 5 });
});

test('visits to the shared city are counted once a page, and not again after a restart', async () => {
  const store = new MemoryStore(), clock = { t: Date.UTC(2026, 11, 26, 8) }, a = new Counter(store, () => clock.t);
  await a.load();
  a.joined('page-one-1', false); a.joined('page-one-1', true); a.joined('page-two-2', true);
  assert.equal(a.sums().city, 1);
  clock.t += 5 * 60_000;
  a.joined('page-three', true);
  a.races++;
  await a.save(true);
  assert.deepEqual([a.sums().city, a.sums().races], [2, 1]);
  const b = new Counter(store, () => clock.t);
  await b.load();
  b.joined('page-one-1', true);
  assert.deepEqual([b.sums().city, b.sums().races], [2, 1]);
  clock.t += 24 * 3600_000;
  await b.save(true);
  assert.deepEqual([b.sums().city, b.sums().races, b.past.at(-1)!.city], [0, 0, 2]);
});
