// Voices of the walk-in shop. Files: tools/voice/lines.json, parts shop (Uzbek customers), shopru (customers who speak Russian) and owner (with the courier). A line without a file is only text.
import { playClip } from '../shared/audio';

const FILES = import.meta.glob<string>('./voice/*.mp3', { eager: true, query: '?url', import: 'default' });

export type ShopLine = 'pickup' | 'send' | 'buy' | 'thanks' | 'wrong' | 'slow' | 'soldout' | 'more';
export type OwnerLine = 'welcome' | 'here' | 'change' | 'bring' | 'take';
export interface Voice { female: boolean; ru: boolean; pitch: number }

export function customerSays(line: ShopLine, v: Voice): void {
  const f = FILES[`./voice/${v.ru ? 'shopru' : 'shop'}-${line}-${v.female ? 'f' : 'm'}.mp3`];
  if (f) playClip([f], { rate: v.pitch, volume: 0.95 });
}

export function ownerSays(line: OwnerLine, pitch = 0.95): void {
  const f = FILES[`./voice/owner-${line}-m.mp3`];
  if (f) playClip([f], { rate: pitch, volume: 1 });
}
