// Everything that is said in the games, whoever wrote it down: one table of lines and one cast.
// `{n}` in a line is the player's name. It stands at the start or at the end and is recorded apart (nm.<who>.<n>.mp3).
import { CAST, LINES as OLD, NAMES, type Line } from './lines';
import { DOOR } from './lines.door';
import { LAW } from './lines.law';

export const LINES: Record<string, Line> = { ...OLD, ...DOOR, ...LAW };
export { CAST, NAMES };
export type { Line };
