// Whose voice fits a body: nobody old speaks like a student, and no man like a woman. The same person always gets
// the same voice. A child has none of the recorded voices and says nothing aloud.
import type { PersonLook } from '../engine/people';

export type StreetVoice = 'pm1' | 'pm2' | 'pm3' | 'pf1' | 'pf2' | 'pf3';

export function streetVoice(l: PersonLook): StreetVoice | null {
  if (l.age === 'child') return null;
  if (l.age === 'elder') return l.female ? 'pf3' : 'pm3';
  const n = (l.shirt ^ (l.pants << 1) ^ (l.skin >> 2) ^ Math.round((l.height ?? 1.7) * 1000)) & 1;
  return l.female ? (n ? 'pf1' : 'pf2') : n ? 'pm1' : 'pm2';
}
