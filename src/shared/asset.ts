// Where the picture pack lives. It is not part of this repository, so any file of it may be missing.
import { h } from './dom';

// on the dev server ?bare=1 before the # shows the game as it is without the pack
const BARE = import.meta.env.DEV && new URLSearchParams(location.search).has('bare');
const PACK = import.meta.env.BASE_URL + (BARE ? 'none/' : 'td/');
// a release names the version of its pack, so that browsers can keep the files until there is a new one
const V = import.meta.env.VITE_PACK ? '?v=' + import.meta.env.VITE_PACK : '';
/** The address of a file in the pack; it may not be there. */
export const asset = (path: string): string => PACK + path + V;

/** A picture from the pack that lies over whatever was drawn in its place, and goes away if there is none. */
export function packPicture(path: string, cls: string): HTMLImageElement {
  const img = h('img', { class: cls, alt: '', decoding: 'async' }) as HTMLImageElement;
  // the smaller kind first; a browser that cannot read it, or a pack without it, takes the other
  img.onerror = () => { img.onerror = () => img.remove(); img.src = asset(path); };
  img.onload = () => img.classList.add('here');
  img.src = asset(path.replace(/\.webp$/, '.avif'));
  return img;
}
