// Real music from Ohang (ohang.uz), Uzbektelecom's archive of the traditional music of Uzbekistan: short parts of three
// recordings, cut so that they go round without a seam. The files are not in this repository; without them the game plays
// its own tunes. The archive wants its name next to them: see `set.music` in the settings.
const FILES = import.meta.glob<string>('../talk/voice/music.*.mp3', { eager: true, query: '?url', import: 'default' });

/** seconds in a file before the round begins (the same again follows its end, so what a decoder adds in front does no harm) */
const PRE = 0.25;
/** The length of a round in seconds, and the milliseconds from beat to beat, for everybody who dances to it. */
const ROUNDS = {
  shodiyon: { len: 50.5052, gaps: [569, 529, 548, 559, 559, 519, 538, 509, 549, 509, 499, 518, 549, 529, 539, 549, 528, 509, 509, 529, 529, 528, 519, 509, 539, 519, 509, 538, 509, 509, 529, 519, 538, 529, 519, 519, 499, 518, 509, 529, 509, 499, 549, 479, 518, 499, 549, 459, 489, 509, 558, 549, 539, 579, 538, 549, 549, 509, 558, 519, 469, 539, 559, 528, 539, 559, 549, 499, 558, 499, 549, 509, 529, 508, 539, 529, 519, 529, 528, 519, 539, 519, 519, 528, 529, 499, 529, 499, 529, 508, 539, 509, 599, 429, 558, 549] },
  lazgi: { len: 33.1048, gaps: [559, 608, 589, 569, 588, 529, 549, 579, 578, 559, 609, 528, 539, 609, 588, 569, 589, 509, 509, 568, 569, 549, 578, 509, 519, 569, 578, 529, 549, 529, 489, 588, 549, 519, 579, 528, 519, 559, 549, 529, 578, 519, 509, 579, 558, 539, 579, 529, 518, 569, 579, 529, 588, 499, 499, 549, 578, 519, 599, 479] },
  tanovar: { len: 41.785, gaps: [878, 768, 769, 638, 659, 758, 868, 638, 639, 798, 768, 908, 769, 768, 908, 758, 898, 778, 778, 908, 779, 908, 768, 898, 798, 778, 898, 778, 779, 898, 788, 908, 788, 908, 778, 778, 918, 808, 789, 888, 748, 888, 768, 888, 768, 769, 918, 778, 898, 778, 678, 619] },
};
export type Tape = keyof typeof ROUNDS;

export interface Recorded { buf: AudioBuffer; from: number; to: number }
/** On a loudspeaker the same as what the game makes itself. */
export const LEVEL = 1.15;

const got = new Map<Tape, Promise<Recorded>>();
export const hasTapes = (): boolean => Object.keys(FILES).length > 0;
export const has = (id: Tape): boolean => !!FILES[`../talk/voice/music.${id}.mp3`];
export function recorded(id: Tape, c: BaseAudioContext): Promise<Recorded> {
  let p = got.get(id);
  if (!p) {
    p = fetch(FILES[`../talk/voice/music.${id}.mp3`]).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => c.decodeAudioData(b))
      .then((buf) => ({ buf, from: PRE, to: PRE + ROUNDS[id].len }));
    p.catch(() => got.delete(id));
    got.set(id, p);
  }
  return p;
}

export const spbOf = (id: Tape): number => ROUNDS[id].len / ROUNDS[id].gaps.length;
/** Which beat it is `t` seconds after the start: people play faster and slower, a clock does not. */
export function beatAt(id: Tape, t: number): number {
  const { len, gaps } = ROUNDS[id], round = Math.floor(t / len);
  let left = (t - round * len) * 1000, k = 0;
  while (k < gaps.length - 1 && left >= gaps[k]) left -= gaps[k++];
  return round * gaps.length + k + Math.min(1, left / gaps[k]);
}
