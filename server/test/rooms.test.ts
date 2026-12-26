import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rooms, type Line, type Player } from '../src/rooms.ts';
import { CODE, FOOT, GARAGE, RACE, SIZE, SPEECH, STATE, STATES, VOICE, WHEEL, WIRE, read, write, type Down, type Moment } from '../src/wire.ts';

let clock = 1_000_000;
class Fake implements Line {
  got: Down[] = []; packs: Moment[][] = []; closed = 0; waiting = 0; words: number[] = [];
  send(d: string | Uint8Array): void {
    if (typeof d === 'string') { this.got.push(JSON.parse(d) as Down); return; }
    if (d[0] === VOICE) { assert.equal(d.length, SPEECH.size); this.words.push(d[1]); return; }
    assert.equal(d[0], STATES); assert.equal((d.length - 1) % SIZE, 0);
    const v = new DataView(d.buffer, d.byteOffset, d.length), l: Moment[] = [];
    for (let i = 1; i < d.length; i += SIZE) l.push(read(v, i));
    this.packs.push(l);
  }
  close(code: number): void { this.closed = code; }
  last<T extends Down['t']>(t: T): Extract<Down, { t: T }> { const m = this.got.filter((x) => x.t === t).at(-1); assert.ok(m, 'no ' + t); return m as Extract<Down, { t: T }>; }
  count(t: string): number { return this.got.filter((x) => x.t === t).length; }
}
const moment = (x: number, z: number, more: Partial<Moment> = {}): Uint8Array => {
  const b = new Uint8Array(SIZE);
  write(new DataView(b.buffer), 0, { id: STATE, where: WHEEL, brake: false, left: false, right: false, full: false, t: 5, x, z, heading: 1, vx: 0, vz: 0, pose: 0, steer: 0, ...more });
  return b;
};
let k = 0;
const come = (r: Rooms, name = 'Aziz', room = '', key = 'key-of-page-' + k++): [Player, Fake] => { const l = new Fake(), p = r.hello(l, { t: 'hi', v: WIRE, key, room, name, car: 'cobalt', logo: 'fargo', plate: '01 777 UZZ' }); assert.ok(p); return [p, l]; };
const make = (max = 20): Rooms => new Rooms(max, 60, () => clock);

test('a moment comes back as it was sent', () => {
  const m: Moment = { id: 7, where: FOOT, brake: true, left: false, right: true, full: true, t: 60_001, x: -1699.5, z: 1269.25, heading: 6.1, vx: -31.5, vz: 12, pose: 33, steer: -0.5 };
  const d = new DataView(new ArrayBuffer(SIZE + 3));
  write(d, 3, m);
  const b = read(d, 3);
  assert.ok(Math.abs(b.heading - m.heading) < 1e-3);
  assert.deepEqual({ ...b, heading: 0 }, { ...m, heading: 0 });
  write(d, 0, { ...m, heading: -0.5, vx: 900, x: 1e6 });
  assert.ok(Math.abs(read(d, 0).heading - (Math.PI * 2 - 0.5)) < 1e-3);
  assert.equal(read(d, 0).vx, 63.5);
});

test('strangers fill one city, then the next; a friend still finds room', () => {
  const r = make(10), all = Array.from({ length: 10 }, () => come(r));
  // four places in each are kept for friends
  assert.deepEqual(r.sizes, [6, 4]);
  const code = all[0][1].last('in').room;
  assert.match(code, CODE);
  for (let i = 0; i < 4; i++) assert.equal(come(r, 'Do‘st', code)[1].last('in').room, code);
  assert.deepEqual(r.sizes, [10, 4]);
  const [, late] = come(r, 'Kech', code);
  assert.equal(late.last('in').full, true);
  assert.notEqual(late.last('in').room, code);
  assert.deepEqual(r.sizes, [10, 5]);
  assert.equal(r.players, 15);
});

test('an unknown code opens a city of that name', () => {
  const r = make(), [, a] = come(r, 'Aziz', 'BCD29'), [, b] = come(r, 'Bobur', 'BCD29');
  assert.equal(a.last('in').room, 'BCD29');
  assert.deepEqual(b.last('in').who.map((w) => w.name), ['Aziz']);
  assert.equal(a.last('new').who.name, 'Bobur');
  assert.equal(come(r, 'X', 'aeiou<script>')[1].last('in').full, false);
});

test('names: none twice, nothing rude or odd', () => {
  const r = make();
  assert.deepEqual(['Sardor', 'Sardor', 'Sardor', '  <b>Ali</b>  ', ''].map((n) => come(r, n)[0].name), ['Sardor', 'Sardor 2', 'Sardor 3', 'bAlib', '']);
});

test('those near by hear every move, the others once a second', () => {
  const r = make(), [a, la] = come(r), [b, lb] = come(r), [c, lc] = come(r);
  r.moved(a, moment(0, 0)); r.moved(b, moment(50, 0)); r.moved(c, moment(900, 0));
  for (let i = 0; i < 20; i++) r.tick();
  la.packs.length = lb.packs.length = lc.packs.length = 0;
  for (let i = 0; i < 20; i++) { r.moved(b, moment(50 + i, 0, { vx: 10 })); r.tick(); }
  assert.equal(la.packs.length, 20);
  assert.equal(la.packs.at(-1)![0].id, b.id);
  assert.equal(la.packs.at(-1)![0].x, 69);
  assert.equal(lb.packs.length, 0);
  assert.equal(lc.packs.length, 1);
  // nothing new, nothing sent
  for (let i = 0; i < 20; i++) r.tick();
  la.packs.length = 0;
  for (let i = 0; i < 40; i++) r.tick();
  assert.equal(la.packs.length, 0);
  // a line that is stuck is spared
  la.waiting = 1e6; r.moved(b, moment(51, 0)); r.tick(); assert.equal(la.packs.length, 0);
});

test('whoever comes later learns where the others stand', () => {
  const r = make(), [a] = come(r);
  r.moved(a, moment(10, 20));
  r.said(a, { t: 'park', at: [8, 20, 1.5] });
  const [b, lb] = come(r);
  assert.deepEqual(lb.last('in').who[0].park, [8, 20, 1.5]);
  r.moved(b, moment(0, 0));
  for (let i = 0; i < 20; i++) r.tick();
  assert.deepEqual([lb.packs[0][0].x, lb.packs[0][0].z], [10, 20]);
});

test('a horn is heard near by only, and not without end', () => {
  const r = make(), [a] = come(r), [b, lb] = come(r), [c, lc] = come(r);
  r.moved(a, moment(0, 0)); r.moved(b, moment(100, 0)); r.moved(c, moment(400, 0));
  for (let i = 0; i < 9; i++) r.said(a, { t: 'do', k: 'horn' });
  assert.equal(lb.count('do'), 4);
  assert.equal(lc.count('do'), 0);
  r.said(b, { t: 'do', k: '<img src=x>' });
  assert.equal(lb.count('do'), 4);
});

test('a broken line: the same page gets its number and score back', () => {
  const r = make(), [a, la] = come(r, 'Aziz', '', 'page-one-1'), [, lb] = come(r, 'Bobur'), room = la.last('in').room, id = a.id;
  r.said(a, { t: 'sum', n: 3, m: 90_000 }); r.second();
  assert.deepEqual(lb.last('sum').list, [[id, 3, 90_000]]);
  r.leave(a); assert.equal(lb.last('bye').id, id);
  clock += 5000; r.second();
  const [a2] = come(r, 'Aziz', room, 'page-one-1');
  assert.deepEqual([a2.id, a2.n, a2.m], [id, 3, 90_000]);
  assert.equal(lb.last('new').back, true);
  // the new line may be there before the old one is known to be dead
  const [a3] = come(r, 'Aziz', room, 'page-one-1');
  assert.equal(a3.id, id); assert.equal(r.players, 2);
  r.leave(a2); assert.equal(r.players, 2);
  // and the numbers of the others stay theirs while he is away
  r.leave(a3); assert.notEqual(come(r, 'Yangi', room)[0].id, id);
});

test('silence and noise', () => {
  const r = make(), [a, la] = come(r), [b, lb] = come(r);
  for (let i = 0; i < 25; i++) { clock += 1000; r.moved(b, moment(0, 0)); r.second(); }
  assert.equal(la.closed, 1001); assert.equal(r.players, 1); assert.equal(a.room, null);
  for (let i = 0; i < 400; i++) r.said(b, { t: 'echo', c: i });
  assert.equal(lb.closed, 4001); assert.ok(lb.count('echo') < 100);
});

test('an empty city is forgotten after a while', () => {
  const r = make(), [a] = come(r);
  r.leave(a); r.second(); assert.equal(r.rooms.size, 1);
  clock += 121_000; r.second(); assert.equal(r.rooms.size, 0);
});

test('a race: called, joined, driven, won', () => {
  const r = make(), [a, la] = come(r, 'Aziz'), [b, lb] = come(r, 'Bobur'), [c, lc] = come(r, 'Diyor');
  const sec = (n: number): void => { for (let i = 0; i < n; i++) { clock += 1000; for (const p of [a, b, c]) if (p.room) r.moved(p, moment(0, 0, { where: GARAGE })); r.second(); } };
  r.said(a, { t: 'sum', n: 10, m: 1_000_000 });
  r.said(a, { t: 'race' });
  assert.deepEqual([lb.last('race').race!.s, lb.last('race').race!.by, lb.last('race').race!.left], ['call', a.id, RACE.call]);
  r.said(b, { t: 'race' }); assert.equal(la.last('race').race!.by, a.id);
  sec(10); r.said(b, { t: 'join' }); assert.deepEqual(la.last('race').race!.in, [a.id, b.id]);
  sec(15); assert.equal(la.last('race').race!.s, 'run');
  r.said(c, { t: 'join' }); assert.deepEqual(la.last('race').race!.in, [a.id, b.id]);
  r.said(a, { t: 'sum', n: 11, m: 1_040_000 }); r.said(b, { t: 'sum', n: 2, m: 70_000 }); r.said(c, { t: 'sum', n: 9, m: 900_000 }); sec(1);
  assert.deepEqual(lc.last('race').race!.list, [[b.id, 2, 70_000], [a.id, 1, 40_000]]);
  // his line breaks for a moment and he is still in it
  const room = la.last('in').room; r.leave(a); sec(5);
  const back = r.hello(new Fake(), { t: 'hi', v: WIRE, key: a.key, room, name: 'Aziz', car: '', logo: '', plate: '' })!;
  r.said(back, { t: 'sum', n: 14, m: 1_100_000 });
  for (let i = 0; i < 294; i++) { clock += 1000; for (const p of [back, b, c]) r.moved(p, moment(0, 0)); r.second(); }
  const end = lb.last('race').race!;
  assert.equal(end.s, 'end');
  assert.deepEqual(end.list, [[back.id, 4, 100_000], [b.id, 2, 70_000]]);
  assert.deepEqual(end.names, { [back.id]: 'Aziz', [b.id]: 'Bobur' });
  // the next one can be called at once
  r.said(c, { t: 'race' }); assert.equal(lb.last('race').race!.s, 'call');
  // nobody comes along: it is off
  for (let i = 0; i < 26; i++) { clock += 1000; for (const p of [back, b, c]) r.moved(p, moment(0, 0)); r.second(); }
  assert.equal(lb.last('race').race!.s, 'off');
});

test('an old game is told to load the page again', () => {
  const l = new Fake();
  assert.equal(make().hello(l, { t: 'hi', v: 0, key: 'key-of-page' }), null);
  assert.equal(l.got[0].t, 'old');
});

test('talking is heard by the nearest three who want to, and by nobody else', () => {
  const r = make(), all = Array.from({ length: 7 }, (_, i) => come(r, 'P' + i)), say = (p: Player): void => { const d = new Uint8Array(SPEECH.size); d[0] = VOICE; d[1] = 99; r.moved(p, d); };
  // side by side, three and a half metres apart; the last is far away
  all.forEach(([p], i) => r.moved(p, moment(i === 6 ? 500 : i * 3.5, 0)));
  const heard = (): number[] => all.map(([, l]) => l.words.length);
  // nobody has switched it on: not even he who speaks
  say(all[0][0]);
  assert.deepEqual(heard(), [0, 0, 0, 0, 0, 0, 0]);
  for (const i of [0, 2, 3, 4, 5, 6]) r.said(all[i][0], { t: 'mic', on: true });
  assert.deepEqual(all[1][1].got.filter((m) => m.t === 'mic').map((m) => m.t === 'mic' && m.id), [1, 3, 4, 5, 6, 7]);
  say(all[0][0]);
  // the second hears nothing, the fourth-nearest neither, and nobody can speak in another's name
  assert.deepEqual(heard(), [0, 0, 1, 1, 1, 0, 0]);
  assert.deepEqual(all[2][1].words, [all[0][0].id]);
  // whoever comes now is told who talks
  assert.equal(come(r, 'Yangi', all[0][1].last('in').room)[1].last('in').who.filter((w) => w.mic).length, 6);
  // in the garage nobody listens, and after switching off nobody hears him
  r.moved(all[2][0], moment(7, 0, { where: GARAGE }));
  say(all[0][0]);
  assert.deepEqual(heard(), [0, 0, 1, 2, 2, 1, 0]);
  r.said(all[0][0], { t: 'mic', on: false });
  say(all[0][0]);
  assert.deepEqual(heard(), [0, 0, 1, 2, 2, 1, 0]);
  // muted: he is not heard, but he hears, and the others are told
  r.said(all[0][0], { t: 'mic', on: true, still: true });
  say(all[0][0]);
  assert.deepEqual(heard(), [0, 0, 1, 2, 2, 1, 0]);
  const last = all[1][1].last('mic');
  assert.deepEqual([last.on, last.still], [true, true]);
  say(all[3][0]);
  assert.equal(heard()[0], 1);
});

test('speech cannot flood a city, and does not stand in the way of driving', () => {
  const r = make(), [a] = come(r, 'A'), [b, lb] = come(r, 'B');
  for (const p of [a, b]) { r.moved(p, moment(0, 0)); r.said(p, { t: 'mic', on: true }); }
  const d = new Uint8Array(SPEECH.size); d[0] = VOICE;
  for (let i = 0; i < 400; i++) r.moved(a, d);
  assert.ok(lb.words.length <= 24, String(lb.words.length));
  assert.equal(lb.closed, 0);
  r.moved(a, moment(3, 0));
  assert.equal(a.x, 3);
  // at the usual pace nothing is lost
  lb.words.length = 0;
  for (let s = 0; s < 5; s++) { r.second(); for (let i = 0; i < 17; i++) r.moved(a, d); }
  assert.equal(lb.words.length, 85);
});
