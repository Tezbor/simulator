// The names players choose are seen by others, so they are looked through: letters only, not too long, nothing rude.
import { existsSync, readFileSync } from 'node:fs';

const CYR: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h' };
/** One spelling for all alphabets: small Latin letters, no signs, no letter twice in a row. */
export const plain = (s: string): string => [...s.toLowerCase()].map((c) => CYR[c] ?? c).join('').replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');

// one word a line, kept outside the public repository; "=word" must be the whole name
const file = new URL('../rude.txt', import.meta.url);
const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('#')) : [];
const whole = new Set(lines.filter((x) => x.startsWith('=')).map((x) => plain(x.slice(1)))), parts = lines.filter((x) => !x.startsWith('=')).map(plain);

export function cleanName(s: string): string {
  const n = s.replace(/['`’ʻʼ]/g, '‘').replace(/[^\p{L}‘\- ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14).trim();
  const p = plain(n);
  return whole.has(p) || parts.some((x) => p.includes(x)) ? '' : n;
}

/** Whether a sentence has a rude word in it. Word by word, so that the end of one and the start of the next make none; letters written one by one are read together. */
export function rude(s: string): boolean {
  const words = s.split(/[^\p{L}\p{N}'`’ʻʼ‘@$*]+/u).filter(Boolean), one: string[] = [];
  let run = '';
  for (const w of words) { if ([...w].length <= 2) run += w; else { if (run) one.push(run); run = ''; one.push(w); } }
  if (run) one.push(run);
  return one.some((w) => { const p = plain(w); return p.length > 1 && (whole.has(p) || parts.some((x) => p.includes(x))); });
}
