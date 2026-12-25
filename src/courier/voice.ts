// Uzbek voice lines of the police and the customers. The files are made by tools/voice/record.py from
// tools/voice/lines.json; the same words are in strings.ts under c.vo.*, translated, and are written on the
// screen as well, except on a phone that can play them (shared/tidy.ts). A line without a file is simply not heard.
import { playClip, stopClips } from '../shared/audio';
import { heardOnly } from '../shared/tidy';

const FILES = import.meta.glob<string>('./voice/*.mp3', { eager: true, query: '?url', import: 'default' });

export type PoliceLine = 'stop1' | 'stop2' | 'stop3' | 'hello' | 'papers' | 'red' | 'speed' | 'bye';
export type CustomerLine = 'who' | 'coming' | 'hello' | 'thanks' | 'code' | 'cash' | 'late' | 'waiting' | 'ok' | 'hey'
  | 'shop' | 'depo' | 'neighbour' | 'tea' | 'complain' | 'rude1' | 'rude2';

const file = (name: string): string[] => { const u = FILES[`./voice/${name}.mp3`]; return u ? [u] : []; };

/** The shouts come from the patrol car's loudspeaker. Several lines are said one after another. */
export function police(...lines: PoliceLine[]): void {
  playClip(lines.flatMap((l) => file(`police-${l}-m`)), { speaker: lines[0].startsWith('stop'), volume: 1 });
}

/** `pitch` (about 0.93 to 1.07) makes two voices sound like many people. */
export function customer(line: CustomerLine, female: boolean, pitch: number, behindDoor = false): void {
  playClip(file(`cust-${line}-${female ? 'f' : 'm'}`), { rate: pitch, muffled: behindDoor, volume: 0.95 });
}

/** On a phone a customer's words are only heard. */
export const heardFrom = (line: CustomerLine, female: boolean): boolean => heardOnly() && file(`cust-${line}-${female ? 'f' : 'm'}`).length > 0;

export { stopClips as hush };
