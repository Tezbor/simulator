// Three languages, Uzbek (Latin) first. Every text lives in a table of
//   key: [uz, ru, en]
// so a missing translation is a type error, not a blank on screen.

export type Lang = 'uz' | 'ru' | 'en';
export const LANGS: readonly Lang[] = ['uz', 'ru', 'en'];
export const LANG_LABEL: Record<Lang, string> = { uz: 'O‘zbekcha', ru: 'Русский', en: 'English' };
export const LANG_SHORT: Record<Lang, string> = { uz: 'O‘Z', ru: 'РУ', en: 'EN' };

export type Table = Record<string, readonly [string, string, string]>;

const strings = new Map<string, readonly [string, string, string]>();
const listeners = new Set<(l: Lang) => void>();
const IDX: Record<Lang, number> = { uz: 0, ru: 1, en: 2 };

let lang: Lang = 'uz';
const missing = new Set<string>();

export function addTable(table: Table): void {
  for (const k in table) strings.set(k, table[k]);
}

export function getLang(): Lang {
  return lang;
}

export function setLang(l: Lang): void {
  if (!LANGS.includes(l)) return;
  lang = l;
  document.documentElement.lang = l;
  for (const cb of listeners) cb(l);
}

export function onLang(cb: (l: Lang) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Text for a key. `{0}`, `{1}` … are replaced by the arguments. */
export function t(key: string, ...args: (string | number)[]): string {
  const row = strings.get(key);
  if (!row) {
    if (import.meta.env.DEV && !missing.has(key)) { missing.add(key); console.warn('i18n: no text for', key); }
    return key;
  }
  let s = row[IDX[lang]] || row[0];
  for (let i = 0; i < args.length; i++) s = s.split('{' + i + '}').join(String(args[i]));
  return s;
}

/** Pick from an inline [uz, ru, en] triple (for data such as names of places). */
export function tr(row: readonly [string, string, string]): string {
  return row[IDX[lang]] || row[0];
}

// ---- Numbers the way people in Uzbekistan read them -------------------------------------------

export function num(n: number): string {
  const s = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return (n < 0 ? '−' : '') + s;
}

/** 28 000 so‘m / 28 000 сум / 28 000 UZS */
export function som(n: number): string {
  const unit = lang === 'uz' ? 'so‘m' : lang === 'ru' ? 'сум' : 'UZS';
  return num(n) + '\u00a0' + unit;
}

/** One decimal: 11,4 in Uzbek and Russian, 11.4 in English */
export const dec = (n: number): string => (lang === 'en' ? n.toFixed(1) : n.toFixed(1).replace('.', ','));

/** Distances are always km with one decimal, as in the Depo+ and driver apps (0,3 km, never metres). */
export function km(metres: number): string {
  return dec(Math.max(0, metres) / 1000) + '\u00a0' + (lang === 'ru' ? 'км' : 'km');
}

/** Short distance for turn prompts: "200 m" under a kilometre, else km. */
export function dist(metres: number): string {
  if (metres < 950) {
    const r = metres < 100 ? Math.max(10, Math.round(metres / 10) * 10) : Math.round(metres / 50) * 50;
    return r + '\u00a0' + (lang === 'ru' ? 'м' : 'm');
  }
  return km(metres);
}

export function clock(minutes: number): string {
  const m = Math.floor(minutes) % (24 * 60);
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

export function detectLang(saved?: string | null): Lang {
  const q = new URLSearchParams(location.search).get('lang');
  if (q && (LANGS as readonly string[]).includes(q)) return q as Lang;
  if (saved && (LANGS as readonly string[]).includes(saved)) return saved as Lang;
  return 'uz';
}
