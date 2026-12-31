import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rooms, type Line, type Player } from '../src/rooms.ts';
import { ARM, CODE, COPS, FOOT, GARAGE, HEAT, SIZE, PITCH, SPEECH, STATE, STATES, TANK, THIN, VOICE, WAR, WHEEL, WIRE, read, roll, write, type Down, type Moment } from '../src/wire.ts';
import { pack, thin, unpack } from '../src/speech.ts';

let clock = 1_000_000;
class Fake implements Line {
  got: Down[] = []; packs: Moment[][] = []; closed = 0; waiting = 0; words: number[] = [];
  sizes: number[] = [];
  send(d: string | Uint8Array): void {
    if (typeof d === 'string') { this.got.push(JSON.parse(d) as Down); return; }
    if (d[0] === VOICE) { this.words.push(d[1]); this.sizes.push(d.length); return; }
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
  for (const x of [0, -0.0625, 2047.9375, 2048, -2048.0625, 5120.5, -6000, 30_000, -30_000]) { const d = new DataView(new ArrayBuffer(SIZE)); write(d, 0, { id: 1, where: WHEEL, brake: false, left: false, right: false, full: false, t: 5, x, z: -x, heading: 1, vx: 0, vz: 0, pose: 0, steer: 0 }); assert.equal(read(d, 0).x, x); assert.equal(read(d, 0).z, -x || 0); }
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

test('about his car somebody hears wherever he is, and nobody else does', () => {
  const r = make(), [a] = come(r), [b, lb] = come(r), [c, lc] = come(r);
  r.moved(a, moment(0, 0)); r.moved(b, moment(900, 0)); r.moved(c, moment(5, 0));
  r.said(a, { t: 'do', k: 'car.hunt.' + b.id });
  assert.deepEqual([lb.last('do').k, lb.last('do').id, lc.count('do')], ['car.hunt.' + b.id, a.id, 0]);
  for (let i = 0; i < 9; i++) r.said(a, { t: 'do', k: 'car.hunt.' + b.id });
  assert.equal(lb.count('do'), 4);
  r.said(c, { t: 'do', k: 'car.try.250' });
  assert.equal(lb.count('do'), 4);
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
  const r = make(), [a, la] = come(r, 'Aziz'), [b, lb] = come(r, 'Bobur'), [c, lc] = come(r, 'Diyor'), all = [a, b, c];
  const pass = (ms: number): void => { for (let i = 0; i < ms; i += 50) { clock += 50; if (i % 1000 === 0) { for (const p of all) if (p.room) r.moved(p, moment(0, 0)); r.second(); } r.tick(); } };
  pass(1000);
  r.said(a, { t: 'heat' });
  assert.deepEqual([lb.last('heat').heat.s, lb.last('heat').heat.by, lb.last('heat').heat.left], ['call', a.id, HEAT.call]);
  pass(10_000); r.said(b, { t: 'heat' }); assert.deepEqual(la.last('heat').heat.in, [a.id, b.id]);
  // the third is in the city and may still make up his mind
  assert.ok(la.last('heat').heat.left > HEAT.hurry);
  pass(15_100); assert.equal(la.last('heat').heat.s, 'grid');
  r.said(a, { t: 'done', ms: 50_000 }); assert.equal(la.last('heat').heat.s, 'grid');
  pass(HEAT.grid); assert.equal(lc.last('heat').heat.s, 'run');
  // over the line after twenty seconds: that cannot be
  pass(20_000); r.said(a, { t: 'done', ms: 20_000 }); assert.equal(la.last('heat').heat.list[0][1], 0);
  r.said(b, { t: 'lap', d: 2000 }); r.said(a, { t: 'lap', d: 1500 });
  // b comes later, but his news was held up: his own clock counts
  pass(80_000); r.said(a, { t: 'done', ms: 99_800 }); pass(200); r.said(b, { t: 'done', ms: 99_500 }); pass(200);
  const end = lc.last('heat').heat;
  assert.equal(end.s, 'end');
  assert.deepEqual(end.list.map((x) => [x[0], x[1]]), [[b.id, 99_500], [a.id, 99_800]]);
  assert.deepEqual(end.names, { [a.id]: 'Aziz', [b.id]: 'Bobur' });
  // the next one can be called at once
  r.said(c, { t: 'heat' }); assert.equal(lb.last('heat').heat.s, 'call');
  // nobody comes along: it is off
  pass(HEAT.call + 200); assert.equal(lb.last('heat').heat.s, 'off');
});

test('a race waits neither for the slowest nor for somebody who has gone', () => {
  const r = make(), [a, la] = come(r, 'Aziz'), [b] = come(r, 'Bobur'), [c] = come(r, 'Diyor'), all = [a, b, c];
  const pass = (ms: number): void => { for (let i = 0; i < ms; i += 50) { clock += 50; if (i % 1000 === 0) { for (const p of all) if (p.room) r.moved(p, moment(0, 0)); r.second(); } r.tick(); } };
  pass(1000);
  for (const p of all) r.said(p, { t: 'heat' });
  // everybody is in: no need to wait for long
  assert.equal(la.last('heat').heat.left, HEAT.hurry);
  pass(HEAT.hurry + HEAT.grid + 300); assert.equal(la.last('heat').heat.s, 'run');
  pass(60_000); r.said(b, { t: 'lap', d: 900 }); r.said(c, { t: 'lap', d: 1200 }); r.said(a, { t: 'done', ms: 60_000 });
  // his line is gone for good: he keeps his place in the list, behind those who drive on
  r.leave(c); pass(10_000); assert.equal(la.last('heat').heat.s, 'run');
  pass(HEAT.wait); assert.equal(la.last('heat').heat.s, 'end');
  assert.deepEqual(la.last('heat').heat.list, [[a.id, 60_000, 0], [b.id, 0, 900], [c.id, 0, 0]]);
  // the only other one gives up: it is over at once, and the first place is his
  pass(HEAT.rest + 200); r.said(a, { t: 'heat' }); r.said(b, { t: 'heat' }); pass(HEAT.hurry + HEAT.grid + 300);
  r.said(b, { t: 'quit' }); assert.deepEqual([la.last('heat').heat.s, la.last('heat').heat.in, la.last('heat').heat.list[0]], ['end', [a.id], [a.id, 0, 0]]);
});

test('rivals see each other all the time, also at the other end of the track', () => {
  const r = make(), [a, la] = come(r), [b] = come(r);
  r.moved(a, moment(0, 1500)); r.moved(b, moment(300, 1700)); r.second();
  r.said(a, { t: 'heat' }); r.said(b, { t: 'heat' });
  for (let i = 0; i < 90; i++) { clock += 50; r.tick(); }
  assert.equal(la.last('heat').heat.s, 'grid');
  const n = la.packs.length;
  for (let i = 0; i < 20; i++) { clock += 50; r.moved(b, moment(300, 1700 + i)); r.tick(); }
  assert.ok(la.packs.length - n >= 19);
});

test('a fist reaches only whoever stands beside him, and not faster than a hand can move', () => {
  const r = make(), [a, la] = come(r), [b, lb] = come(r), [c, lc] = come(r);
  const put = (p: Player, x: number, where = FOOT): void => r.moved(p, moment(x, 0, { where }));
  put(a, 0); put(b, 1.5); put(c, 30);
  clock += 1000; r.said(a, { t: 'hit', id: b.id, k: 0.6 }); assert.deepEqual(lb.last('hit'), { t: 'hit', id: a.id, k: 0.6 });
  r.said(a, { t: 'hit', id: b.id, k: 0.6 }); assert.equal(lb.count('hit'), 1);
  clock += 300; r.said(a, { t: 'hit', id: b.id, k: 99 }); assert.equal(lb.last('hit').k, 1.4);
  clock += 300; r.said(a, { t: 'hit', id: c.id, k: 1 }); assert.equal(lc.count('hit'), 0);
  clock += 300; r.said(a, { t: 'hit', id: a.id, k: 1 }); assert.equal(la.count('hit'), 0);
  // nobody is hit in his car
  put(b, 1.5, WHEEL); r.said(a, { t: 'hit', id: b.id, k: 1 }); assert.equal(lb.count('hit'), 2);
  r.said(b, { t: 'hp', hp: 40 }); assert.deepEqual(la.last('hp'), { t: 'hp', id: b.id, hp: 40, safe: false }); assert.equal(lb.count('hp'), 0);
});

test('whoever has a weak line hears the same words in lighter pieces', () => {
  const r = make(), [a] = come(r), [b, lb] = come(r), [c, lc] = come(r);
  for (const p of [a, b, c]) { r.moved(p, moment(0, 0)); r.said(p, { t: 'mic', on: true, low: p === c }); }
  const d = new Uint8Array(SPEECH.size), x = Float32Array.from({ length: SPEECH.samples }, (_, i) => 0.4 * Math.sin((i * 2 * Math.PI * 440) / SPEECH.rate));
  pack({ at: 0, k: 40 }, x, d); d[0] = VOICE; r.moved(a, d);
  assert.deepEqual([lb.sizes, lc.sizes], [[SPEECH.size], [THIN.size]]);
  // his own line is weak: he sends the lighter ones himself, and everybody gets them
  const e = new Uint8Array(THIN.size); pack({ at: 0, k: 40 }, thin(x), e); e[0] = VOICE; r.moved(a, e);
  assert.deepEqual([lb.sizes[1], lc.sizes[1]], [THIN.size, THIN.size]);
  // it is still the same tone
  const y = unpack(e); let off = 0; for (let i = 60; i < y.length - 10; i++) off = Math.max(off, Math.abs(y[i] - 0.4 * Math.sin((i * 2 * Math.PI * 440) / THIN.rate)));
  assert.ok(off < 0.06, String(off));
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

test('the badge and the tuning reach the others, cleaned', () => {
  const r = new Rooms(), a = new Fake(), b = new Fake(), hi = (l: Fake, key: string, x: object) => r.hello(l, { t: 'hi', v: WIRE, key, room: '', name: 'Aziz', car: 'cobalt', logo: 'fargo', plate: '', ...x })!;
  const first = hi(a, 'key-of-page-badge-1', { lv: 5, kit: 's3.n1' });
  hi(b, 'key-of-page-badge-2', { lv: 999, kit: '<b>' });
  const all = (l: Fake): string => JSON.stringify(l);
  assert.match(all(b), /\\"lv\\":5,\\"kit\\":\\"s3\.n1\\"|"lv":5,"kit":"s3\.n1"/);
  assert.match(all(a), /\\"lv\\":20,\\"kit\\":\\"\\"|"lv":20,"kit":""/);
  r.said(first, { t: 'me', name: 'Aziz', car: 'cobalt', logo: '', plate: '', lv: 6, kit: 'p2' });
  assert.match(all(b), /\\"lv\\":6,\\"kit\\":\\"p2\\"|"lv":6,"kit":"p2"/);
});

test('the arena: only for pages that know it, and the server counts the hits', () => {
  const r = make(), join = (name: string, tk?: 1) => { const l = new Fake(), p = r.hello(l, { t: 'hi', v: WIRE, key: 'key-of-' + name, room: '', name, car: 'cobalt', logo: '', plate: '', tk }); assert.ok(p); return [p, l] as const; };
  const [a, la] = join('Aziz', 1), [b, lb] = join('Bobur', 1), [c, lc] = join('Diyor'), all = [a, b, c];
  const pass = (ms: number): void => { for (let i = 0; i < ms; i += 50) { clock += 50; if (i % 1000 === 0) { for (const p of all) if (p.room) r.moved(p, moment(0, 0)); r.second(); } r.tick(); } };
  pass(1000);
  r.said(c, { t: 'heat', k: 'tank' }); assert.equal(r.rooms.values().next().value!.heats.length, 0);
  r.said(a, { t: 'heat', k: 'tank' }); r.said(c, { t: 'heat' }); r.said(b, { t: 'heat' });
  assert.deepEqual([lb.last('heat').heat.k, lb.last('heat').heat.in, lb.last('heat').heat.left, lc.count('heat')], ['tank', [a.id, b.id], HEAT.hurry, 0]);
  pass(HEAT.hurry + HEAT.grid + 300); assert.equal(la.last('heat').heat.s, 'run');
  const hit = (): void => { r.said(a, { t: 'gun', a: 1 }); r.said(a, { t: 'gun', id: b.id }); };
  // without a shot nobody is struck, and one shot strikes once
  r.said(a, { t: 'gun', id: b.id }); assert.equal(lb.count('gun'), 0);
  hit(); assert.deepEqual(lb.last('gun'), { t: 'gun', by: a.id, id: b.id, hp: TANK.hp - 1 });
  r.said(a, { t: 'gun', id: b.id }); assert.equal(lb.last('gun').hp, TANK.hp - 1);
  pass(TANK.load + 50); hit(); pass(TANK.load + 50); hit(); assert.equal(la.last('gun').hp, 0);
  // a wreck neither shoots nor can be struck again
  pass(TANK.load + 50); hit(); assert.equal(la.last('gun').hp, 0); r.said(b, { t: 'gun', a: 1 }); assert.equal(la.last('gun').by, a.id);
  pass(TANK.rest); hit(); assert.equal(lb.last('gun').hp, TANK.hp - 1);
  r.said(a, { t: 'done', ms: 60_000 }); pass(TANK.run); assert.equal(la.last('heat').heat.s, 'end');
  assert.deepEqual(la.last('heat').heat.list, [[a.id, 0, 2 * TANK.hit + TANK.last + TANK.hit], [b.id, 0, 0]]);
});

/** come, with a page that knows groups */
const club = (r: Rooms, name: string, device: string, room = ''): [Player, Fake] => { const l = new Fake(), p = r.hello(l, { t: 'hi', v: WIRE, key: 'key-of-club-' + k++, room, name, car: 'cobalt', tk: 2, i: device })!; r.moved(p, moment(0, 0)); return [p, l]; };
const run = (r: Rooms, all: Player[], ms: number): void => { for (let i = 0; i < ms; i += 50) { clock += 50; if (i % 1000 === 0) { for (const p of all) if (p.room) r.moved(p, moment(0, 0)); r.second(); } r.tick(); } };

test('a group has its own contest beside that of the others', () => {
  const r = make(), calls: string[] = [];
  r.onHello = (p, d) => { p.ref = d; if (d.startsWith('group')) { p.group = 'G1'; p.g = ['UZB', 2]; } };
  r.onCall = (p, k2) => void calls.push(p.name + k2);
  const [a, la] = club(r, 'Aziz', 'group-member-0001'), [b, lb] = club(r, 'Bobur', 'group-member-0002'), [c, lc] = club(r, 'Diyor', 'somebody-else-001'), [d, ld] = club(r, 'Eldor', 'somebody-else-002'), [, lo] = come(r, 'Eski');
  const all = [a, b, c, d];
  assert.deepEqual(lc.got.filter((x) => x.t === 'in').map((x) => (x as { who: { g?: unknown } }).who.g).filter(Boolean), []);
  run(r, all, 500);
  r.said(c, { t: 'heat', k: 'drift', g: 1 }); assert.equal(lc.count('heat'), 0);
  r.said(a, { t: 'heat', k: 'drift', g: 1 });
  assert.deepEqual(calls, ['Azizdrift']);
  assert.deepEqual([lb.last('heat').heat.k, lb.last('heat').heat.g, lc.count('heat')], ['drift', 1, 0]);
  r.said(c, { t: 'heat' });
  // his group's call matters more to him than that of the others; an old page only knows races
  assert.equal(lb.last('heat').heat.g, 1); assert.equal(ld.last('heat').heat.s, 'call'); assert.equal(lo.last('heat').heat.k, undefined);
  r.said(b, { t: 'heat', k: 'drift', g: 1 }); r.said(d, { t: 'heat' });
  run(r, all, HEAT.hurry + 4_300);
  assert.equal(la.last('heat').heat.s, 'run');
  run(r, all, 2_000); r.said(a, { t: 'lap', d: 60_000 }); r.said(b, { t: 'lap', d: 300 }); run(r, all, 1_600);
  const [first, second] = la.last('heat').heat.list;
  // nobody slides for more points than there was time for
  assert.ok(first[0] === a.id && first[2] < 1_000 && second[2] === 300);
  run(r, all, 60_000); assert.equal(la.last('heat').heat.s, 'end');
  assert.equal(lc.got.filter((x) => x.t === 'heat' && x.heat.g).length, 0);
});

test('the car show: one voice each, and not for oneself', () => {
  const r = make(), [a, la] = club(r, 'Aziz', 'somebody-else-011'), [b] = club(r, 'Bobur', 'somebody-else-012'), [c] = club(r, 'Diyor', 'somebody-else-013'), all = [a, b, c];
  for (const p of all) r.said(p, { t: 'heat', k: 'show' });
  run(r, all, HEAT.hurry + 3_300); assert.equal(la.last('heat').heat.s, 'run');
  r.said(a, { t: 'lap', d: a.id }); r.said(a, { t: 'lap', d: b.id }); r.said(b, { t: 'lap', d: c.id }); r.said(c, { t: 'lap', d: b.id }); r.said(b, { t: 'lap', d: a.id });
  run(r, all, 25_000);
  assert.deepEqual(la.last('heat').heat.list.map((x) => [x[0], x[2]]), [[b.id, 2], [a.id, 1], [c.id, 0]]);
});

test('a meeting place, letters over the car, and one city for friends', () => {
  const r = make(3), [a, la] = club(r, 'Aziz', 'somebody-else-021'), [, lb] = club(r, 'Bobur', 'somebody-else-022', a.room!.code), [, lo] = come(r, 'Eski', a.room!.code);
  r.said(a, { t: 'meet', x: 100, z: -50 }); r.said(a, { t: 'meet', x: 1, z: 1 });
  assert.deepEqual(lb.got.filter((x) => x.t === 'meet'), [{ t: 'meet', by: 'Aziz', x: 100, z: -50 }]);
  assert.equal(lo.count('meet'), 0);
  a.ref = 'AAAAAAA'; r.tag('AAAAAAA', 'G1', ['UZB', 1]);
  assert.deepEqual(lb.last('tag'), { t: 'tag', id: a.id, g: ['UZB', 1] });
  assert.equal(r.find('AAAAAAA'), a); assert.equal(r.toRef('AAAAAAA', { t: 'club', k: 'ask', name: 'x' }), true); assert.equal(la.last('club').name, 'x');
  // the first city is full, so a second one opens; a friend goes where his friend is
  const [c] = club(r, 'Diyor', 'somebody-else-023'); assert.notEqual(c.room, a.room);
  c.ref = 'CCCCCCC'; r.mates = () => ['CCCCCCC'];
  const [d] = club(r, 'Eldor', 'somebody-else-024'); assert.equal(d.room, c.room);
});

test('a drag race: metres are believed only as fast as a car can go, and the farthest wins', () => {
  const r = make(), [a, la] = club(r, 'Aziz', 'somebody-else-031'), [b] = club(r, 'Bobur', 'somebody-else-032'), all = [a, b];
  for (const p of all) r.said(p, { t: 'heat', k: 'drag' });
  run(r, all, HEAT.hurry + 5_300); assert.equal(la.last('heat').heat.s, 'run');
  run(r, all, 2_000); r.said(a, { t: 'lap', d: 1_400 }); r.said(b, { t: 'lap', d: 90 }); r.said(b, { t: 'lap', d: 40 });
  run(r, all, 15_000);
  const h = la.last('heat').heat;
  assert.equal(h.s, 'end');
  assert.deepEqual(h.list.map((x) => x[0]), [a.id, b.id]);
  assert.ok(h.list[0][2] < 300 && h.list[1][2] === 90);
});

/** Some who are already on the field together. */
const field = (kind: string, n: number): { r: Rooms; ps: Player[]; ls: Fake[]; pass: (ms: number) => void } => {
  const r = make(), got = Array.from({ length: n }, (_, i) => { const l = new Fake(), p = r.hello(l, { t: 'hi', v: WIRE, key: 'key-of-field-' + k++, room: '', name: 'P' + i, car: 'cobalt', tk: 3 })!; r.moved(p, moment(0, 0)); return [p, l] as const; });
  const ps = got.map((q) => q[0]), pass = (ms: number): void => run(r, ps, ms);
  pass(500); for (const p of ps) r.said(p, { t: 'heat', k: kind }); pass(HEAT.hurry + 11_300);
  return { r, ps, ls: got.map((q) => q[1]), pass };
};

test('the car battle: tomatoes without end, rockets only for whoever has found some, a shield that holds', () => {
  const { r, ps: [a, b], ls: [la, lb], pass } = field('war', 2);
  assert.equal(la.last('heat').heat.s, 'run');
  r.said(a, { t: 'act', k: 'fire', w: ARM.rocket, x: 1, z: 1, a: 1 }); assert.equal(lb.count('act'), 0);
  r.said(a, { t: 'act', k: 'fire', w: ARM.tomato, x: 1, z: 1, a: 1 }); assert.equal(lb.last('act').k, 'fire'); assert.equal(la.count('act'), 0);
  r.said(a, { t: 'act', k: 'hit', w: ARM.tomato, id: b.id }); assert.equal(lb.last('act').hp, WAR.hp - WAR.hurt[ARM.tomato]);
  for (let i = 0; i < 40 && lb.last('act').hp !== 0; i++) { pass(400); r.said(a, { t: 'act', k: 'hit', w: ARM.rocket, id: b.id }); }
  assert.equal(lb.last('act').hp, 0);
  // out for a while, and nobody strikes the new car at once
  const n = lb.count('act'); pass(400); r.said(a, { t: 'act', k: 'hit', w: ARM.rocket, id: b.id }); r.said(b, { t: 'act', k: 'fire', w: 0 }); assert.equal(lb.count('act') + la.got.filter((x) => x.t === 'act' && x.k === 'fire').length, n);
  // one thing for one of them
  r.said(a, { t: 'act', k: 'take', id: 3 }); r.said(a, { t: 'act', k: 'take', id: 3 }); assert.equal(la.got.filter((x) => x.t === 'act' && x.k === 'take').length, 1);
  pass(160_000); assert.equal(la.last('heat').heat.s, 'end'); assert.equal(la.last('heat').heat.list[0][0], a.id);
});

test('car football: the ball rolls alike for all, a goal counts for the side, and nobody kicks it from afar', () => {
  const ball = { x: 0, z: 0, vx: 40, vz: 0 }; let side = -1; for (let i = 0; i < 200 && side < 0; i++) side = roll(ball, 0.05); assert.equal(side, 0);
  const wide = { x: 0, z: 20, vx: 40, vz: 0 }; for (let i = 0; i < 200; i++) assert.equal(roll(wide, 0.05), -1);
  const { r, ps: [a, b], ls: [la, lb], pass } = field('ball', 2);
  assert.deepEqual([la.last('heat').heat.tm, la.last('heat').heat.sc], [{ [a.id]: 0, [b.id]: 1 }, [0, 0]]);
  r.said(b, { t: 'act', k: 'kick', x: 30, z: 0, a: 40, b: 0 }); assert.equal(la.count('act'), 0);
  r.said(a, { t: 'act', k: 'kick', x: 0, z: 0, a: 40, b: 0 }); assert.equal(lb.last('act').k, 'kick');
  pass(3_000); assert.equal(lb.last('act').k, 'goal'); assert.deepEqual(la.last('heat').heat.sc, [1, 0]);
  assert.equal(la.last('heat').heat.list[0][2], 3);
  pass(PITCH.after + 180_000); assert.equal(la.last('heat').heat.s, 'end');
});

test('police and thieves: whoever is caught is an officer, and it is over when all are caught', () => {
  const { r, ps, ls: [la], pass } = field('cops', 4), tm = (): Record<number, number> => la.last('heat').heat.tm!, thieves = (): Player[] => ps.filter((p) => tm()[p.id] === 0), cop = ps.find((p) => tm()[p.id] === 1)!;
  assert.equal(thieves().length, 3);
  r.said(cop, { t: 'act', k: 'hit', id: thieves()[0].id }); assert.equal(thieves().length, 3);
  pass(COPS.hide * 1000);
  const x = thieves()[0]; r.said(x, { t: 'act', k: 'hit', id: thieves()[1].id }); assert.equal(thieves().length, 3);
  r.said(cop, { t: 'act', k: 'hit', id: x.id }); assert.equal(thieves().length, 2);
  pass(500); r.said(x, { t: 'act', k: 'hit', id: thieves()[0].id }); pass(500); r.said(x, { t: 'act', k: 'hit', id: thieves()[0].id });
  pass(300); assert.equal(la.last('heat').heat.s, 'end');
});

test('the platform: the last car on it is first', () => {
  const { r, ps: [a, b, c], ls: [la], pass } = field('sumo', 3);
  pass(9_000); r.said(b, { t: 'act', k: 'out' }); pass(4_000); assert.equal(la.last('heat').heat.s, 'run');
  r.said(c, { t: 'act', k: 'out' }); pass(300);
  assert.equal(la.last('heat').heat.s, 'end'); assert.deepEqual(la.last('heat').heat.list.map((q) => q[0]), [a.id, c.id, b.id]);
});

test('paintball: only the other side, and a goal for the side with every one who is out', () => {
  const { r, ps: [a, b, c], ls: [la], pass } = field('paint', 3);
  r.said(a, { t: 'act', k: 'hit', w: ARM.paint, id: c.id }); assert.equal(la.count('act'), 0);
  for (let i = 0; i < 3; i++) { r.said(a, { t: 'act', k: 'hit', w: ARM.paint, id: b.id }); pass(400); }
  assert.equal(la.last('act').hp, 0); pass(181_000); assert.deepEqual(la.last('heat').heat.sc, [1, 0]);
});

test('old pages are told to open anew, and every place has its own city', () => {
  const r = make(200), hi = (v: number, at?: string, room = ''): Fake => { const l = new Fake(); r.hello(l, { t: 'hi', v, key: 'other-page-' + k++, room, name: 'Eski', car: 'cobalt', ...(at ? { at } : {}) }); return l; };
  const a = hi(1), b = hi(2), c = hi(2, 'samarqand'), d = hi(2, 'samarqand'), e = hi(2, 'atlantida');
  const at = (l: Fake): string => l.last('in').room;
  assert.equal(a.count('in'), 0); assert.equal(a.count('old'), 1);
  assert.notEqual(at(b), at(c));
  assert.equal(at(c), at(d)); assert.equal(at(b), at(e));
  assert.equal(b.last('in').max, 200);
  // a friend's link leads to another place: he is told where to go
  const f = hi(2, 'toshkent', at(c));
  assert.equal(f.count('in'), 0); assert.deepEqual(f.last('place'), { t: 'place', at: 'samarqand', room: at(c) });
  assert.equal(hi(1, undefined, at(b)).count('in'), 0);
  assert.equal(hi(0).count('old'), 1);
});

test('in a crowd only the nearest are seen to move at once, and those of the own group', () => {
  const r = make(200), all = Array.from({ length: 80 }, () => come(r)), [me, line] = all[0];
  const go = (i: number, x: number): void => r.moved(all[i][0], moment(x, 0));
  me.group = all[79][0].group = 'G1';
  const round = (dx: number): void => { for (let i = 0; i < 80; i++) go(i, i * 2 + dx); };
  round(0); for (let i = 0; i < 65; i++) r.tick();
  line.packs = [];
  // four moves, all of them within one round of the slow news
  const seen = new Map<number, number>();
  for (let n = 1; n <= 40; n++) { clock += 50; round(n * 0.1); if (n % 10 === 0) for (const [p] of all) p.left = 80; r.tick(); }
  for (const l of line.packs) for (const m of l) seen.set(m.id, (seen.get(m.id) ?? 0) + 1);
  const live = [...seen].filter(([, n]) => n > 20).map(([id]) => id);
  assert.equal(live.length, 30);
  assert.ok(live.includes(all[79][0].id)); assert.ok(live.includes(all[1][0].id)); assert.ok(!live.includes(all[60][0].id));
});
