// Where the picture pack lives. It is not part of this repository, so any file of it may be missing.
import { h } from './dom';

const PACK = import.meta.env.BASE_URL + 'td/';
// a release names the version of its pack, so that browsers can keep the files until there is a new one
const V = import.meta.env.VITE_PACK ? '?v=' + import.meta.env.VITE_PACK : '';
/** The address of a file in the pack; it may not be there. */
export const asset = (path: string): string => PACK + path + V;

/** A picture from the pack that lies over whatever was drawn in its place, and goes away if there is none. */
export function packPicture(path: string, cls: string): HTMLImageElement {
  const img = h('img', { class: cls, alt: '', decoding: 'async' }) as HTMLImageElement;
  img.onerror = () => img.remove();
  img.onload = () => img.classList.add('here');
  img.src = asset(path);
  return img;
}
