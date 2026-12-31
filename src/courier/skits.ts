// What can happen at the police station and by the road, written as lists: who says which line (src/talk/lines.scenes.ts),
// what he does meanwhile, and what the player's answer leads to. Everybody sees all of them before one comes back.
import { sfx } from '../shared/audio';
import { persist, save } from '../shared/store';
import type { PersonLook, Pose } from '../engine/people';
import type { Held } from '../life/held';

/** What an answer is worth: so‘m, energy, a good deed. Nothing here ever costs the player money. */
export interface Gain { pay?: number; rest?: number; kind?: true; k?: number }
/** A line, a pause in seconds, somebody's pose (and what he holds), a sound, or a question with what follows each answer. */
export type Bit = string | number | { who: string; pose?: Pose; hold?: Held | null } | { sound: keyof typeof sfx } | { ask: [line: string, then: Bit[], gain?: Gain][] };
export interface Skit { id: string; bits: Bit[] }
/** Somebody who is only there in this scene. */
export interface Guest { who: string; pose?: Pose; hold?: Held }
export interface StationSkit extends Skit { guest?: Guest }
export interface MeetSkit extends Skit { who: string; pose: Pose; hold?: Held }

/** The next card of a shuffled deck that is kept with the save: none comes back before all have been seen. */
export function draw(key: string, all: readonly string[]): string {
  const decks = (save().courier.decks ??= {}), was = decks[key + '.last']?.[0];
  let left = (decks[key] ?? []).filter((x) => all.includes(x));
  if (!left.length) {
    left = all.slice();
    for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [left[i], left[j]] = [left[j], left[i]]; }
    // the last one of the old deck is not the first of the new
    if (left.length > 1 && left[left.length - 1] === was) left.unshift(left.pop()!);
  }
  const x = left.pop()!;
  decks[key] = left;
  decks[key + '.last'] = [x];
  persist();
  return x;
}

export interface Players {
  say(id: string): Promise<void>;
  pick(...ids: string[]): Promise<number>;
  wait(sec: number): Promise<void>;
  act(who: string, pose?: Pose, hold?: Held | null): void;
  /** the scene is over before its end */
  gone(): boolean;
}
/** Plays the list; returns what the answers were worth. */
export async function play(bits: Bit[], p: Players): Promise<Gain> {
  const sum: Gain = {};
  for (const b of bits) {
    if (p.gone()) break;
    if (typeof b === 'string') await p.say(b);
    else if (typeof b === 'number') await p.wait(b);
    else if ('who' in b) p.act(b.who, b.pose, b.hold);
    else if ('sound' in b) (sfx[b.sound] as () => void)();
    else {
      const [, then, gain] = b.ask[await p.pick(...b.ask.map((a) => a[0]))] ?? b.ask[0], more = await play(then, p);
      for (const g of [gain, more]) if (g) { if (g.pay) sum.pay = (sum.pay ?? 0) + g.pay; if (g.rest) sum.rest = (sum.rest ?? 0) + g.rest; if (g.kind) sum.kind = true; if (g.k) sum.k = (sum.k ?? 1) * g.k; }
    }
  }
  return sum;
}

const laugh: Bit[] = [{ who: 'mirshab', pose: 'cheer' }, { who: 'police', pose: 'cheer' }, { sound: 'plates' }, 0.9, { who: 'mirshab', pose: 'idle' }, { who: 'police', pose: 'hips' }];
/** the usual two answers, each with what is said to it */
const two = (id: string, a: Gain, b: Gain, then: Bit[] = []): Bit => ({ ask: [[id + '.a', [id + '.a2', ...then], a], [id + '.b', [id + '.b2', ...then], b]] });

/** The captain sits, so he only ever gets a telephone. `k`: by how much the fine is multiplied. */
export const STATION: StationSkit[] = [
  { id: 'sta', bits: ['sta.1', 'sta.2', two('sta', { k: 0.6 }, { k: 0.55 }), { who: 'mirshab', pose: 'ask' }, 'sta.3', 'sta.4', ...laugh] },
  { id: 'stb', bits: [{ who: 'mirshab', pose: 'ask' }, 'stb.1', 'stb.2', two('stb', { k: 0.5, rest: 10 }, { k: 0.65 }), { sound: 'knock' }, { who: 'police', pose: 'give', hold: 'bag' }, 'stb.3', ...laugh, 'stb.4'] },
  { id: 'stc', bits: ['stc.1', 'stc.2', { ask: [['stc.a', [{ sound: 'bad' }, 0.4, 'stc.a2'], { k: 0.75 }], ['stc.b', ['stc.b2'], { k: 0.65 }]] }, { sound: 'bad' }, 0.5, 'stc.3', ...laugh, 'stc.4'] },
  { id: 'std', bits: [{ who: 'mirshab', pose: 'film', hold: 'phone' }, 'std.1', { who: 'me', pose: 'flex' }, { sound: 'shutter' }, two('std', { k: 0.7 }, { k: 0.7 }), { sound: 'shutter' }, 'std.2', { who: 'mirshab', pose: 'cheer', hold: null }, 'std.3', { who: 'me', pose: 'sit' }] },
  { id: 'ste', bits: ['ste.1', 'ste.2', { ask: [['ste.a', [{ sound: 'ok' }, 'ste.a2'], { k: 0.5 }], ['ste.b', [{ sound: 'tin' }, 0.4, 'ste.b2'], { k: 0.65 }]] }, { who: 'mirshab', pose: 'fright' }, 0.6, { who: 'mirshab', pose: 'idle' }, 'ste.3'] },
  { id: 'stf', guest: { who: 'sayyoh', pose: 'wave', hold: 'phone' }, bits: ['stf.1', 'stf.2', { who: 'sayyoh', pose: 'ask' }, 'stf.3', two('stf', { k: 0.7 }, { k: 0.6, kind: true }), { who: 'sayyoh', pose: 'cheer' }, 'stf.4', 'stf.5'] },
  { id: 'stg', guest: { who: 'pf3', pose: 'hips' }, bits: [{ sound: 'knock' }, 0.4, { who: 'police', pose: 'fright' }, 'stg.1', { who: 'police', pose: 'hips' }, { who: 'pf3', pose: 'angry' }, 'stg.2', 'stg.3', 'stg.4', ...laugh, two('stg', { k: 0.55 }, { k: 0.5 }), { who: 'pf3', pose: 'hips' }, 'stg.5'] },
  { id: 'sth', bits: ['sth.1', { who: 'police', pose: 'fold' }, 'sth.2', two('sth', { k: 0.6 }, { k: 0.75 }), 'sth.3', ...laugh, 'sth.4'] },
  { id: 'sti', bits: [{ who: 'mirshab', pose: 'cheer' }, 'sti.1', two('sti', { k: 0.65 }, { k: 0.65, rest: 15 }), { who: 'mirshab', pose: 'heart' }, 'sti.2', { who: 'mirshab', pose: 'salute' }, 'sti.3'] },
  { id: 'stj', bits: [{ who: 'police', pose: 'carry' }, 'stj.1', { who: 'police', pose: 'hips' }, 'stj.2', 'stj.3', { ask: [['stj.a', [{ sound: 'ok' }, 'stj.a2'], { k: 0.5, rest: 25 }], ['stj.b', [{ sound: 'bad' }, 'stj.b2'], { k: 0.85, rest: 15 }]] }, 'stj.4'] },
  { id: 'stk', bits: ['stk.1', two('stk', { k: 0.6 }, { k: 0.65 }), { who: 'mirshab', pose: 'salute' }, 'stk.2', ...laugh, 'stk.3'] },
  { id: 'stl', bits: [{ who: 'police', pose: 'film', hold: 'phone' }, 'stl.1', 'stl.2', two('stl', { k: 0.6 }, { k: 0.7 }), 'stl.3', { who: 'mirshab', pose: 'dance' }, { who: 'police', pose: 'dance', hold: null }, { sound: 'fanfare' }, 2.4, { who: 'mirshab', pose: 'idle' }, { who: 'police', pose: 'hips' }, 'stl.4'] },
  { id: 'stm', guest: { who: 'aka', pose: 'fold' }, bits: ['stm.1', { who: 'aka', pose: 'angry' }, 'stm.2', { ask: [['stm.a', [{ who: 'aka', pose: 'heart' }, 'stm.a2'], { k: 0.55, kind: true }], ['stm.b', [{ who: 'aka', pose: 'ask' }, 'stm.b2', ...laugh], { k: 0.75 }]] }, 'stm.3'] },
];

/** Who waves by the road, and why. */
export const MEET: MeetSkit[] = [
  { id: 'ma', who: 'bloger', pose: 'film', hold: 'phone', bits: ['ma.1', two('ma', { pay: 20_000 }, { pay: 25_000 })] },
  { id: 'mb', who: 'sayyoh', pose: 'wave', hold: 'phone', bits: ['mb.1', two('mb', { kind: true }, { pay: 30_000, kind: true })] },
  { id: 'mc', who: 'pm1', pose: 'hurry', bits: ['mc.1', { ask: [['mc.a', [{ who: 'me', pose: 'carry' }, 0.8, { who: 'me', pose: 'idle' }, 'mc.a2'], { pay: 15_000, kind: true }], ['mc.b', [{ who: 'me', pose: 'cheer' }, 0.8, { who: 'me', pose: 'idle' }, 'mc.b2'], { kind: true }]] }] },
  { id: 'md', who: 'xola', pose: 'ask', bits: ['md.1', two('md', { rest: 8 }, { rest: 8 })] },
  { id: 'me', who: 'pm2', pose: 'hurry', bits: ['me.1', two('me', { pay: 30_000, kind: true }, { pay: 15_000 }), { who: 'pm2', pose: 'cheer' }, 0.7] },
  { id: 'mf', who: 'qiz', pose: 'wave', hold: 'tablet', bits: ['mf.1', two('mf', { pay: 10_000 }, { pay: 10_000 })] },
  { id: 'mg', who: 'pm3', pose: 'ask', hold: 'bag', bits: ['mg.1', { ask: [['mg.a', [{ who: 'pm3', pose: 'omin' }, 'mg.a2'], { rest: 20, kind: true }], ['mg.b', [{ who: 'pm3', pose: 'cheer' }, 'mg.b2'], { rest: 12, kind: true }]] }] },
  { id: 'mh', who: 'futbol', pose: 'hips', hold: 'ball', bits: ['mh.1', { ask: [['mh.a', [{ who: 'me', pose: 'kick' }, 0.6, { sound: 'crash' }, { who: 'futbol', pose: 'fright' }, 'mh.a2'], { rest: 8 }], ['mh.b', [{ who: 'futbol', pose: 'cheer' }, 'mh.b2'], { pay: 15_000 }]] }] },
  { id: 'mi', who: 'aka', pose: 'hurry', hold: 'cash', bits: ['mi.1', { ask: [['mi.a', [{ sound: 'fanfare' }, { who: 'aka', pose: 'cheer' }, 'mi.a2'], { pay: 40_000, kind: true }], ['mi.b', [{ sound: 'bad' }, { who: 'aka', pose: 'cheer' }, 'mi.b2'], {}]] }] },
  { id: 'mj', who: 'xola', pose: 'give', hold: 'bag', bits: ['mj.1', two('mj', { rest: 20 }, { rest: 15 })] },
  { id: 'mk', who: 'shaxmat', pose: 'ask', hold: 'board', bits: ['mk.1', two('mk', { pay: 25_000 }, { pay: 10_000 })] },
  { id: 'ml', who: 'pm2', pose: 'halt', bits: ['ml.1', two('ml', { rest: 5 }, { kind: true })] },
  { id: 'mm', who: 'pf3', pose: 'phone', hold: 'phone', bits: ['mm.1', two('mm', { rest: 18, kind: true }, { rest: 18, kind: true })] },
  { id: 'mn', who: 'bek', pose: 'cheer', bits: ['mn.1', { ask: [['mn.a', [{ who: 'me', pose: 'dance' }, { who: 'bek', pose: 'dance' }, { sound: 'fanfare' }, 2.6, { who: 'me', pose: 'idle' }, { who: 'bek', pose: 'heart' }, 'mn.a2'], { pay: 15_000 }], ['mn.b', [{ who: 'bek', pose: 'cheer' }, 'mn.b2'], { rest: 15 }]] }] },
];

/** Somebody from abroad with a rucksack and a good mood. */
export const SAYYOH: PersonLook = { shirt: 0xe8b04a, pants: 0x8a7a5c, skin: 0xe3b48f, hair: 0x9a6a3c, outfit: 'tshirt', real: { years: 34, wear: 'polo', cut: 'side' } };
