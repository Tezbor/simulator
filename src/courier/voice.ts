// The loudspeaker of the traffic police. The files are made by tools/voice/eleven.py from tools/voice/lines.json.
// A line without a file is simply not heard. Everybody else speaks in src/talk/.
import { playClip, stopClips } from '../shared/audio';

const FILES = import.meta.glob<string>('./voice/police-*.mp3', { eager: true, query: '?url', import: 'default' });

export type PoliceLine = 'stop1' | 'stop2' | 'stop3' | 'hello' | 'papers' | 'red' | 'speed' | 'bye';

/** Several lines are said one after another. */
export function police(...lines: PoliceLine[]): void {
  playClip(lines.flatMap((l) => FILES[`./voice/police-${l}-m.mp3`] ?? []), { speaker: lines[0].startsWith('stop'), volume: 1 });
}

export { stopClips as hush };
