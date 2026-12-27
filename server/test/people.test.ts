import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Counter, readPing } from '../src/count.ts';
import { refOf } from '../src/friends.ts';
import { People } from '../src/people.ts';
import { MemoryStore } from '../src/store.ts';

type Page = { total: number; named: number; found: number; list: { ref: string; name: string; lv: number; n: number; ms: number; days: number; step: string; on: boolean }[] };
type How = { total: number; levels: number[]; missions: number[]; days: number[]; back: [string, number, number][]; best: Record<string, { name: string }[]> };
const A = 'device-aaaaaaaaaaaaa', B = 'device-bbbbbbbbbbbbb', C = 'device-ccccccccccccc';

test('everybody who ever played stays in the list, with level and missions', async () => {
  let t = Date.parse('2026-12-27T08:00:00Z');
  const store = new MemoryStore(), c = new Counter(store, () => t), people = new People(store, c, () => t);
  await c.load();
  const ping = (i: string, n: string, v: number, missions: number, courier = 2): Promise<void> => c.ping(readPing(JSON.stringify({ i, g: 'courier', n, v, f: { courier, missions } }))!);
  await ping(A, 'Aziz', 65, 4); await ping(B, '', 0, 0); await ping(C, 'Ғайрат', 3, 1);
  t += 60_000; await ping(A, 'Aziz', 66, 4);
  const now = await people.page({}) as Page;
  assert.deepEqual([now.total, now.named, now.list[0].name, now.list[0].lv, now.list[0].ms, now.list[0].step, now.list[0].on], [3, 2, 'Aziz', 4, 3, 'Mission 3 done', true]);

  // two days later only one of them comes back, now without a name: the list still knows it, and the others
  t += 86400_000; await ping(A, '', 70, 6);
  t += 86400_000; await ping(C, 'Ғайрат', 12, 1);
  await people.close(); await people.close();
  const p = await people.page({ sort: 'days' }) as Page;
  assert.deepEqual([p.total, p.list.map((x) => [x.name, x.n, x.days])], [3, [['Aziz', 70, 2], ['Ғайрат', 12, 2], ['', 0, 1]]]);
  assert.deepEqual((await people.page({ q: 'gayrat' }) as Page).list.map((x) => x.name), ['Ғайрат']);
  assert.deepEqual((await people.page({ q: refOf(B) }) as Page).list.length, 1);
  assert.deepEqual((await people.page({ lv: 0 }) as Page).found, 1);
  const how = await people.progress() as How;
  assert.deepEqual([how.total, how.levels.slice(0, 5), how.missions.slice(0, 7), how.days.slice(0, 2)], [3, [1, 0, 1, 0, 1], [2, 1, 1, 1, 1, 1, 0], [1, 2]]);
  assert.deepEqual(how.back, [['2026-12-27', 3, 2]]);
  assert.equal(how.best.missions[0].name, 'Aziz');
  // somebody whose parcels were not counted yet, but who did three shifts
  await ping('device-ddddddddddddd', 'Eski', 0, 0, 7);
  const old = (await people.page({ q: 'eski' }) as { list: { n: number; least: boolean }[] }).list[0];
  assert.deepEqual([old.n, old.least], [6, true]);
  // the number of the device itself never leaves the server
  assert.ok(!JSON.stringify([p, how]).includes('device-'));
});
