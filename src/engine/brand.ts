// What a courier's car wears: the mark of a company on the doors and, large, on the rear window, and its own number.
import * as THREE from 'three';
import { FARGO } from '../shared/ui';
import { paintPlate } from '../shared/plate';
import { canvasTexture } from './geo';

export type Brand = 'fargo' | 'tezbor' | 'tezride';
export const BRANDS: readonly Brand[] = ['fargo', 'tezbor', 'tezride'];
/** width by height of each mark */
export const RATIO: Record<Brand, number> = { fargo: 95 / 15.4, tezbor: 400 / 120, tezride: 123 / 36 };
const FILE = { tezbor: ['./brand/tezbor-logo.svg', './brand/tezbor-logo.svg'], tezride: ['./brand/tezride-logo.svg', './brand/tezride-logo-on-dark.svg'] };

const images = new Map<string, Promise<HTMLImageElement>>();
const image = (src: string): Promise<HTMLImageElement> => {
  let p = images.get(src);
  if (!p) { p = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }); images.set(src, p); }
  return p;
};

/** Paints a mark w wide at (x, y); `dark`: on dark or red ground, where the brand guide of Fargo wants the whole mark in white. `later` is called when it had to be fetched first. */
export function paintMark(g: CanvasRenderingContext2D, brand: Brand, dark: boolean, x: number, y: number, w: number, later: () => void): void {
  if (brand === 'fargo') {
    g.save(); g.translate(x, y); g.scale(w / 95, w / 95);
    g.fillStyle = dark ? '#ffffff' : '#282a2d'; g.fill(new Path2D(FARGO.ink + FARGO.word), 'evenodd');
    if (!dark) g.fillStyle = '#e52a2f';
    g.fill(new Path2D(FARGO.red));
    g.restore();
    return;
  }
  void image(FILE[brand][dark ? 1 : 0]).then((i) => { g.drawImage(i, x, y, w, w / RATIO[brand]); later(); }, () => undefined);
}

const marks = new Map<string, THREE.CanvasTexture>();
/** A mark alone, filling the whole picture. */
export function markTexture(brand: Brand, dark: boolean): THREE.CanvasTexture {
  const key = brand + dark;
  let t = marks.get(key);
  if (!t) {
    const c: THREE.CanvasTexture = canvasTexture(768, Math.round(768 / RATIO[brand]), (g, w) => { g.clearRect(0, 0, w, 400); paintMark(g, brand, dark, 0, 0, w, () => { c.needsUpdate = true; }); }, false);
    c.anisotropy = 8;
    marks.set(key, (t = c));
  }
  return t;
}

const numbers = new Map<string, THREE.CanvasTexture>();
/** A number plate of one's own, sharp enough to read from behind the wheel. */
export function plateTexture(text: string): THREE.CanvasTexture {
  let t = numbers.get(text);
  if (!t) {
    // only the last few are kept: the shop shows many
    for (const [k, old] of numbers) { if (numbers.size < 4) break; old.dispose(); numbers.delete(k); }
    t = canvasTexture(520, 112, (g, w, h) => paintPlate(g, 0, 0, w, h, text), false);
    t.anisotropy = 8;
    numbers.set(text, t);
  }
  return t;
}

export function disposeBrand(): void {
  for (const m of [marks, numbers]) { for (const t of m.values()) t.dispose(); m.clear(); }
}
