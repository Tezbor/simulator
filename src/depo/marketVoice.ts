// Voices of the walk-in shop. Files: tools/voice/lines.json, parts shop (Uzbek customers), shopru (customers who speak Russian) and owner (with the courier). A line without a file is only text.
import { playClip } from '../shared/audio';
import { heardOnly } from '../shared/tidy';

const FILES = import.meta.glob<string>('./voice/*.mp3', { eager: true, query: '?url', import: 'default' });

export type ShopLine = 'pickup' | 'send' | 'buy' | 'thanks' | 'wrong' | 'slow' | 'soldout' | 'more';
export type OwnerLine = 'welcome' | 'here' | 'change' | 'bring' | 'take';
export interface Voice { female: boolean; ru: boolean; pitch: number }

/** Two women and two men speak Uzbek, a woman and a man Russian; `pitch` also tells which of the two it is. */
const shopFile = (line: ShopLine, v: Voice): string | undefined => FILES[`./voice/${v.ru ? 'shopru' : 'shop'}-${line}-${v.female ? 'f' : 'm'}${!v.ru && v.pitch > 1 ? '2' : ''}.mp3`];
/** On a phone what is heard is not written as well. */
export const customerHeard = (line: ShopLine, v: Voice): boolean => heardOnly() && !!shopFile(line, v);
export const ownerHeard = (line: OwnerLine): boolean => heardOnly() && !!FILES[`./voice/owner-${line}-m.mp3`];

export function customerSays(line: ShopLine, v: Voice): void {
  const f = shopFile(line, v);
  if (f) playClip([f], { rate: v.pitch, volume: 0.95 });
}

export function ownerSays(line: OwnerLine, pitch = 1): void {
  const f = FILES[`./voice/owner-${line}-m.mp3`];
  if (f) playClip([f], { rate: pitch, volume: 1 });
}
