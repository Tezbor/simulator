// The game in the hand. A thumb covers a good part of a small screen, so there are fewer things on it, and what is said
// aloud is not written as well. Styles for it hang on `html.tidy`; the wide screen of a computer stays as it is.
import { getLang } from './i18n';
import { save } from './store';

const SMALL = window.matchMedia('(pointer: coarse), (max-aspect-ratio: 1/1)');
const mark = (): void => { document.documentElement.classList.toggle('tidy', SMALL.matches); };
mark();
SMALL.addEventListener('change', mark);

export const tidy = (): boolean => SMALL.matches;
/** Told when a screen becomes small or large: a window that is pulled wider, a phone in a dock. */
export function onTidy(f: () => void): () => void { SMALL.addEventListener('change', f); return () => SMALL.removeEventListener('change', f); }

/** Could the words be left out at all: the recordings are Uzbek, and somebody has to hear them. */
export const canHear = (): boolean => { const s = save().settings; return tidy() && s.sound && s.voice && getLang() === 'uz'; };
/** Only heard, not written, unless the player asked for the words. */
export const heardOnly = (): boolean => canHear() && !save().settings.subs;
