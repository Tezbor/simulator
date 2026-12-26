// Everything that is said in the games, whoever wrote it down: one table of lines.
// `{n}` in a line is the player's name. It stands at the start or at the end and is recorded apart (nm.<who>.<n>.mp3).
import { LINES as OLD, NAMES, type Line } from './lines';
import { DOOR } from './lines.door';
import { LAW } from './lines.law';
import { BIZ_LINES } from './lines.biz';
import { TOY_LINES } from './lines.toy';
import { EMO_LINES } from './lines.emo';
import { LUCK_LINES } from './lines.luck';
import { FLAT_LINES } from './lines.flats';
import { TOGETHER_LINES } from './lines.online';
import { SCENE_LINES } from './lines.scenes';
import { TALE_LINES } from './lines.tales';

export const LINES: Record<string, Line> = { ...OLD, ...DOOR, ...LAW, ...BIZ_LINES, ...TOY_LINES, ...EMO_LINES, ...LUCK_LINES, ...FLAT_LINES, ...TOGETHER_LINES, ...SCENE_LINES, ...TALE_LINES };
export { NAMES };
export type { Line };
