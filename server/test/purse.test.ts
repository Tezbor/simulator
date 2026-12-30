import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GIVE, Purse } from '../src/purse.ts';
import { MemoryStore } from '../src/store.ts';

const NOON = Date.UTC(2026, 11, 31, 9), A = 'AAAAAA2', B = 'BBBBBB2';

test('a code for one person works for one person', async () => {
  const st = new MemoryStore(), p = new Purse(st, () => NOON), c = (await p.make('', 10_000_000, 1, 0)).code!;
  assert.match(c, /^FARGO[A-Z2-9]{6}$/);
  // a hundred at the same moment
  const got = await Promise.all(Array.from({ length: 100 }, (_, i) => p.claim('dev' + i, 'N', c.toLowerCase(), 'net' + i)));
  assert.equal(got.filter((x) => x.did === 'ok').length, 1); assert.equal(got.filter((x) => x.did === 'used').length, 99);
  assert.deepEqual(got[0], { did: 'ok', n: 10_000_000 });
  // after a restart as well
  const q = new Purse(st, () => NOON); await q.load();
  assert.equal((await q.claim('dev7', 'N', c, 'x')).did, 'used'); assert.equal((await q.claim('dev0', 'N', c, 'x')).did, 'mine');
  assert.equal(q.list()[0].state, 'used'); assert.equal(q.list()[0].used[0].name, 'N');
});

test('codes: own words, days, stopped, and no guessing', async () => {
  let t = NOON; const p = new Purse(new MemoryStore(), () => t);
  assert.equal((await p.make('konkurs 1', 5, 2, 1)).code, 'KONKURS1'); assert.equal((await p.make('KONKURS1', 5, 2, 1)).did, 'known');
  assert.equal((await p.make('ab', 5, 2, 1)).did, 'short'); assert.equal((await p.make('', -5, 2, 1)).did, 'sum'); assert.equal((await p.make('', 5, 0, 1)).did, 'most');
  assert.equal((await p.claim('a', '', 'Konkurs-1', 'n')).did, 'ok');
  await p.stop('KONKURS1', true); assert.equal((await p.claim('b', '', 'KONKURS1', 'n')).did, 'none'); await p.stop('KONKURS1', false);
  t += 2 * 86400_000; assert.equal((await p.claim('b', '', 'KONKURS1', 'n')).did, 'late');
  for (let i = 0; i < 12; i++) await p.claim('z', '', 'NOSUCH' + i, 'm');
  assert.equal((await p.claim('z', '', 'KONKURS1', 'm')).did, 'wait');
});

test('a gift arrives once, and a day has its limit', async () => {
  const st = new MemoryStore(), p = new Purse(st, () => NOON);
  assert.equal((await p.give(A, 'Ali', 3, B, 50_000)).did, 'few'); assert.equal((await p.give(A, 'Ali', 30, A, 50_000)).did, 'who'); assert.equal((await p.give(A, 'Ali', 30, B, 5)).did, 'sum');
  assert.equal((await p.give(A, 'Ali', 30, B, 50_000)).did, 'ok'); assert.equal(p.waiting(B), 1);
  const q = new Purse(st, () => NOON); await q.load();
  const g = (await q.take(B, [])).gifts; assert.equal(g.length, 1); assert.equal(g[0].n, 50_000); assert.equal(g[0].name, 'Ali');
  assert.equal((await q.take(B, [])).gifts.length, 1, 'until he has said thank you it stays'); assert.equal((await q.take(B, [g[0].id])).gifts.length, 0);
  const r = new Purse(st, () => NOON); await r.load(); assert.equal(r.waiting(B), 0);
  assert.equal((await p.give(A, 'Ali', 30, B, GIVE.day)).did, 'day');
});
