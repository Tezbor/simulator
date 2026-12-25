// Everything that is said in the games, whoever wrote it down: one table of lines and one cast.
// `{n}` in a line is the player's name. It stands at the start or at the end and is recorded apart (nm.<who>.<n>.mp3).
import { CAST, LINES as OLD, NAMES, type Line } from './lines';
import { DOOR } from './lines.door';
import { LAW } from './lines.law';
import { BIZ_LINES } from './lines.biz';
import { TOY_LINES } from './lines.toy';
import { EMO_LINES } from './lines.emo';

export const LINES: Record<string, Line> = { ...OLD, ...DOOR, ...LAW, ...BIZ_LINES, ...TOY_LINES, ...EMO_LINES };
export { CAST, NAMES };
export type { Line };
