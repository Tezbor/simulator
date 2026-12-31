// Who meets which of the scenes in talk/lines.tales.ts, what everybody does meanwhile and what the answers are worth.
// Most doors have one; a scene comes back only when all the others of his level have been seen. Besides, everybody lives
// through long tales, one after another, in an order of his own: the same people open the door again, a chapter further on.
import { addTable } from '../shared/i18n';
import { persist, save } from '../shared/store';
import type { Pose } from '../engine/people';
import type { Held } from '../life/held';
import type { sfx } from '../shared/audio';
import { levelOf } from './levels';
import type { Role } from './doorstep';

type P = Pose | [Pose, Held];
/** pose while asking, after the first answer and after the second; tips in thousands; sounds; energy; the level he has to have */
export interface Scene { id: string; who: Role; ask: P; a: P; b: P; tip?: [number, number]; rest?: number; snd?: [keyof typeof sfx | '', keyof typeof sfx | '']; first?: keyof typeof sfx; me?: [Pose | '', Pose | '']; lv: number }
const S = (id: string, who: Role, lv: number, ask: P, a: P, b: P, x: Partial<Scene> = {}): Scene => ({ id, who, lv, ask, a, b, ...x });

export const SCENES: Scene[] = [
  S('k01', 'dx', 0, 'ask', ['give', 'bag'], ['give', 'bag'], { rest: 18 }), S('k02', 'dy', 0, 'cheer', 'flex', 'flex', { tip: [10, 10], me: ['flex', ''] }),
  S('k03', 'dq', 1, 'halt', 'cheer', 'hips', { tip: [15, 0], me: ['salute', ''] }), S('k04', 'da', 1, 'ask', 'cheer', 'heart', { tip: [10, 15] }),
  S('k05', 'da', 0, 'angry', 'cheer', 'ask', { tip: [5, 0] }), S('k06', 'da', 0, 'fold', 'cheer', 'cheer', { tip: [10, 15] }),
  S('k07', 'dx', 0, 'halt', 'heart', 'cheer', { rest: 6 }), S('k08', 'dq', 1, ['wave', 'tablet'], 'cheer', 'cheer', { tip: [10, 10] }),
  S('k09', 'dy', 0, ['film', 'phone'], 'cheer', ['film', 'phone'], { me: ['wave', ''], tip: [15, 5], snd: ['fanfare', ''] }), S('k10', 'da', 2, 'ask', 'flex', ['give', 'cash'], { tip: [0, 15] }),
  S('k11', 'dx', 0, 'hurry', 'cheer', 'cheer', { tip: [20, 5], snd: ['ok', ''] }), S('k12', 'dy', 0, 'halt', 'heart', 'fright', { tip: [20, 0] }),
  S('k13', 'dq', 1, 'cheer', 'heart', 'cheer', { tip: [5, 5] }), S('k14', 'da', 2, 'ask', 'cheer', 'fright', { tip: [5, 10] }),
  S('k15', 'dy', 1, 'fright', 'cheer', 'cheer', { tip: [30, 15], snd: ['door', 'door'] }), S('k16', 'dx', 1, ['give', 'bag'], 'heart', 'cheer', { me: ['flex', ''], tip: [15, 5] }),
  S('k17', 'da', 1, 'halt', 'salute', 'fright', { me: ['salute', ''], tip: [15, 0] }), S('k18', 'dq', 2, 'fold', 'cheer', 'heart', { tip: [15, 15] }),
  S('k19', 'dy', 0, ['film', 'phone'], 'cheer', 'cheer', { me: ['dance', ''], tip: [25, 5], snd: ['fanfare', ''] }), S('k20', 'dx', 0, ['ask', 'paper'], 'cheer', 'hips', { tip: [15, 0] }),
  S('k21', 'dx', 0, 'angry', ['give', 'cash'], 'cheer', { tip: [10, 5] }), S('k22', 'da', 0, 'idle', 'cheer', 'fright', { tip: [5, 0] }),
  S('k23', 'dy', 1, 'heart', 'cheer', 'fright', { tip: [30, 20], me: ['heart', ''] }), S('k24', 'dq', 1, 'ask', 'cheer', 'fright', { tip: [5, 5] }),
  S('k25', 'da', 0, ['ask', 'ball'], ['give', 'ball'], 'cheer', { rest: 16 }), S('k26', 'dx', 2, 'cheer', 'cheer', 'ask', { rest: 14, me: ['cheer', ''] }),
  S('k27', 'dy', 2, 'fright', 'ask', 'cheer', { tip: [10, 10] }), S('k28', 'dq', 0, ['give', 'bowl'], 'fright', 'cheer', { me: ['', 'fright'], tip: [15, 5] }),
  S('k29', 'da', 2, 'halt', 'salute', 'ask', { tip: [15, 5] }), S('k30', 'dy', 2, 'ask', 'cheer', 'cheer', { tip: [5, 5] }),
  S('k31', 'dx', 0, ['ask', 'phone'], 'heart', 'angry', { tip: [25, 20] }), S('k32', 'da', 1, 'cheer', ['give', 'bag'], 'cheer', { rest: 12 }),
  S('k33', 'dq', 1, ['ask', 'phone'], 'heart', 'cheer', { tip: [15, 5] }), S('k34', 'dy', 2, 'flex', 'cheer', ['give', 'cash'], { tip: [10, 10], snd: ['', 'coin'] }),
  S('k35', 'da', 2, ['ask', 'paper'], 'cheer', 'cheer', { tip: [15, 5] }), S('k36', 'dq', 1, 'fright', 'cheer', 'cheer', { tip: [10, 5] }),
  S('k37', 'dq', 3, ['ask', 'mic'], 'heart', 'cheer', { tip: [20, 10] }), S('k38', 'dy', 1, 'fright', 'cheer', ['phone', 'call'], { first: 'ring', tip: [15, 5] }),
  S('k39', 'dx', 2, ['play', 'phone'], 'cheer', ['give', 'phone'], { snd: ['fanfare', 'bad'], tip: [15, 5] }), S('k40', 'da', 3, 'ask', 'cheer', ['give', 'cash'], { tip: [10, 5] }),
];
export interface Tale { id: string; people: Partial<Record<Role, string>>; parts: Scene[]; end: number }
export const TALES: Tale[] = [
  { id: 'ya', people: { da: 'Toxir aka' }, end: 1_500_000, parts: [S('ya1', 'da', 0, 'halt', 'ask', 'shake'), S('ya2', 'da', 0, 'cheer', 'halt', 'cheer'), S('ya3', 'da', 0, 'ask', 'cheer', 'cheer'), S('ya4', 'da', 0, 'hurry', 'salute', 'cheer'), S('ya5', 'da', 0, 'cheer', 'heart', 'cheer', { me: ['', 'cheer'] })] },
  { id: 'yb', people: { dq: 'Dilnoza' }, end: 1_500_000, parts: [S('yb1', 'dq', 0, 'cheer', 'ask', 'cheer'), S('yb2', 'dq', 0, 'cheer', 'heart', 'cheer'), S('yb3', 'dq', 0, 'fright', 'cheer', 'flex'), S('yb4', 'dq', 0, 'hurry', 'cheer', 'cheer'), S('yb5', 'dq', 0, 'cheer', 'heart', 'cheer')] },
  { id: 'yc', people: { dx: 'Karomat xola', da: 'Ergash aka' }, end: 1_500_000, parts: [S('yc1', 'dx', 0, 'hips', 'angry', 'fold', { first: 'horn' }), S('yc2', 'da', 0, 'angry', 'flex', 'ask'), S('yc3', 'dx', 0, 'dance', 'fold', 'hips'), S('yc4', 'da', 0, 'heart', 'fright', 'dance'), S('yc5', 'dx', 0, 'cheer', 'heart', 'heart')] },
  { id: 'yd', people: { dy: 'Jasur' }, end: 1_500_000, parts: [S('yd1', 'dy', 0, 'angry', 'cheer', 'ask'), S('yd2', 'dy', 0, 'flex', 'halt', 'fright'), S('yd3', 'dy', 0, 'fold', 'cheer', 'flex'), S('yd4', 'dy', 0, 'cheer', 'dance', 'cheer'), S('yd5', 'dy', 0, 'flex', 'heart', ['give', 'cash'])] },
  { id: 'ye', people: { dx: 'Gulnora opa', da: 'Baxtiyor aka' }, end: 1_500_000, parts: [S('ye1', 'dx', 0, ['give', 'paper'], 'heart', 'heart'), S('ye2', 'dx', 0, ['give', 'paper'], 'heart', 'ask'), S('ye3', 'da', 0, ['ask', 'paper'], 'heart', 'hurry'), S('ye4', 'dx', 0, 'cheer', 'heart', 'cheer'), S('ye5', 'da', 0, 'heart', 'heart', 'cheer')] },
];

addTable({
  'ta.ya': ['Toxir akaning siri', 'Тайна Тохира-ака', 'Toxir’s secret'], 'ta.yb': ['Dilnozaning do‘koni', 'Магазин Дильнозы', 'Dilnoza’s shop'], 'ta.yc': ['Devor ortidagi urush', 'Война за стеной', 'The war over the wall'],
  'ta.yd': ['Jasur kinoda', 'Жасур в кино', 'Jasur in the movies'], 'ta.ye': ['Ellik yillik xat', 'Письмо длиной в пятьдесят лет', 'A letter fifty years late'],
  'ta.part': ['{0} · {1}-qism', '{0} · часть {1}', '{0} · part {1}'], 'ta.more': ['Davomi bor…', 'Продолжение следует…', 'To be continued…'], 'ta.end': ['Hikoya tugadi! Sovg‘a: +{0}', 'История окончена! Подарок: +{0}', 'The end! A present: +{0}'],
});

export const sceneOf = (id: string | null): Scene | undefined => (id ? SCENES.find((x) => x.id === id) ?? TALES.flatMap((x) => x.parts).find((x) => x.id === id) : undefined);
/** A chapter: which tale, and the how manieth. */
export function chapterOf(id: string | null): { tale: Tale; n: number } | null {
  for (const tale of TALES) { const n = tale.parts.findIndex((x) => x.id === id); if (n >= 0) return { tale, n }; }
  return null;
}

/** One he has not seen yet, of those his level lets him meet. `extra`: the older stories, which are in the same pack. */
export function drawDoor(extra: readonly string[]): string {
  const c = save().courier, lv = levelOf(c.delivered), decks = (c.decks ??= {}), pool = [...extra, ...SCENES.filter((x) => x.lv <= lv).map((x) => x.id)];
  let left = pool.filter((x) => !(decks.doors ?? []).includes(x));
  if (!left.length) { const last = decks.doors?.[decks.doors.length - 1]; decks.doors = []; left = pool.filter((x) => x !== last); }
  const x = left[Math.floor(Math.random() * left.length)];
  decks.doors = [...(decks.doors ?? []), x];
  persist();
  return x;
}

/** The chapter that is due, if one is. The first tale begins with the first parcels, and which one it is differs from player to player. */
export function due(taken: (id: string) => boolean): Scene | null {
  const c = save().courier;
  if (!TALES.some((x) => x.id === c.tale)) {
    const told = (c.decks ??= {}).tales ?? [], left = TALES.filter((x) => !told.includes(x.id)), list = left.length ? left : TALES;
    c.tale = list[Math.floor(Math.random() * list.length)].id; c.chapter = 0;
    if (!left.length) c.decks.tales = [];
  }
  if (c.delivered < c.taleAt) return null;
  const x = TALES.find((q) => q.id === c.tale)!.parts[c.chapter];
  return x && !taken(x.id) ? x : null;
}
/** He has lived through it. Returns what the end of a tale is worth. */
export function turned(id: string): number {
  const c = save().courier, k = chapterOf(id);
  if (!k || k.tale.id !== c.tale || k.n !== c.chapter) return 0;
  c.chapter++;
  c.taleAt = c.delivered + 8 + Math.floor(Math.random() * 9);
  const over = c.chapter >= k.tale.parts.length;
  if (over) { (c.decks ??= {}).tales = [...(c.decks.tales ?? []), k.tale.id]; c.tale = ''; c.chapter = 0; c.taleAt += 12; }
  persist();
  return over ? k.tale.end : 0;
}
