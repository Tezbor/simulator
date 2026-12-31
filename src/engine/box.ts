// The parcel: a cardboard box with the mark of the company that carries it on every side, the tape over the top
// and the label with the bar code. One picture for all of them, laid on every box so that the mark is always
// in the middle and takes the same share of the side, whatever the box measures.
import * as THREE from 'three';
import { canvasTexture } from './geo';
import { RATIO, paintMark, type Brand } from './brand';

export type BoxBrand = Brand | 'depo';

const W = 512, SIDE = 640, TOP = 512, H = SIDE + TOP;
/** how much of the width of a side the mark takes */
const SHARE: Record<BoxBrand, number> = { fargo: 0.8, tezbor: 0.7, tezride: 0.72, depo: 0.7 };
const TAPE: Record<BoxBrand, string> = { fargo: '#e52a2f', tezbor: '#3f9a3c', tezride: '#2f6bff', depo: '#ff6501' };
const DEPO = { src: './brand/depo-plus-logo.svg', ratio: 426 / 128 };

const mats = new Map<BoxBrand, THREE.MeshStandardMaterial>();
const geos = new Map<string, THREE.BufferGeometry>();
let own: BoxBrand = 'fargo';
/** Whose parcels the courier carries just now: every box made after this has that mark unless it is told otherwise. */
export function carryFor(b: BoxBrand): void { own = b; }

const ratio = (b: BoxBrand): number => (b === 'depo' ? DEPO.ratio : RATIO[b]);
function stamp(g: CanvasRenderingContext2D, b: BoxBrand, x: number, y: number, w: number, later: () => void): void {
  if (b !== 'depo') { paintMark(g, b, false, x, y, w, later); return; }
  const i = new Image();
  i.onload = () => { g.drawImage(i, x, y, w, w / DEPO.ratio); later(); };
  i.src = DEPO.src;
}

function card(g: CanvasRenderingContext2D, y0: number, h: number, base: string): void {
  g.fillStyle = base; g.fillRect(0, y0, W, h);
  // the ribs of the cardboard, a few fibres, darker towards the edges
  for (let y = 0; y < h; y += 5) { g.fillStyle = y % 10 ? 'rgba(96,60,22,.035)' : 'rgba(255,240,214,.05)'; g.fillRect(0, y0 + y, W, 2); }
  for (let i = 0; i < 260; i++) { const a = (i * 7919) % W, b = (i * 6271) % h; g.fillStyle = i % 3 ? 'rgba(90,55,20,.09)' : 'rgba(255,244,220,.12)'; g.fillRect(a, y0 + b, 3 + (i % 9), 1); }
  g.strokeStyle = 'rgba(82,50,18,.34)'; g.lineWidth = 7; g.strokeRect(2, y0 + 2, W - 4, h - 4);
}

function label(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  g.fillStyle = '#fbfaf6'; g.fillRect(x, y, w, h);
  g.fillStyle = '#1b1b1b';
  for (let i = 0, p = x + 9; p < x + w - 10; i++) { const k = 2 + ((i * 7) % 4); g.fillRect(p, y + h * 0.4, k, h * 0.48); p += k + 2 + ((i * 5) % 3); }
  g.fillRect(x + 9, y + 9, w * 0.55, 6); g.fillRect(x + 9, y + 21, w * 0.38, 5);
}

function material(brand: BoxBrand): THREE.MeshStandardMaterial {
  let m = mats.get(brand);
  if (m) return m;
  const t: THREE.CanvasTexture = canvasTexture(W, H, (g) => {
    const later = (): void => { t.needsUpdate = true; };
    // a side: the mark in the middle, the tape coming over the edge, the label below
    card(g, 0, SIDE, '#cb9c60');
    g.fillStyle = TAPE[brand]; g.globalAlpha = 0.9; g.fillRect(W / 2 - 30, 0, 60, 96); g.globalAlpha = 1;
    const w = W * SHARE[brand], h = w / ratio(brand), y = SIDE / 2 - h / 2;
    g.fillStyle = 'rgba(255,253,247,.94)'; g.beginPath(); g.roundRect((W - w) / 2 - 22, y - 24, w + 44, h + 48, 14); g.fill();
    stamp(g, brand, (W - w) / 2, y, w, later);
    label(g, 306, 436, 170, 92);
    // the top: the tape right across, and the mark again
    card(g, SIDE, TOP, '#d4a76b');
    g.fillStyle = TAPE[brand]; g.globalAlpha = 0.9; g.fillRect(0, SIDE + TOP / 2 - 30, W, 60); g.globalAlpha = 1;
    const tw = W * SHARE[brand] * 0.86, th = tw / ratio(brand), ty = SIDE + TOP * 0.25 - th / 2;
    g.fillStyle = 'rgba(255,253,247,.94)'; g.beginPath(); g.roundRect((W - tw) / 2 - 18, ty - 18, tw + 36, th + 36, 12); g.fill();
    stamp(g, brand, (W - tw) / 2, ty, tw, later);
    label(g, 36, SIDE + 372, 190, 100);
  }, false);
  t.anisotropy = 8;
  m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.82, metalness: 0 });
  mats.set(brand, m);
  return m;
}

/** A box w × h × d with the picture on it, its middle at the origin. */
function geometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const key = [w, h, d].map((v) => v.toFixed(3)).join();
  let g = geos.get(key);
  if (g) return g;
  g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // px nx: sides as wide as d; py ny: the top; pz nz: sides as wide as w
  for (let f = 0; f < 6; f++) {
    const top = f === 2 || f === 3, wide = f < 2 ? d : w, high = top ? d : h, px = top ? TOP : SIDE, from = top ? SIDE : 0;
    // the picture keeps its shape: as much of its height as the side has; what is over is cut off above and below
    const part = Math.min(1, (high / wide) * (W / px));
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i, v = 1 - uv.getY(k), y = from + px * (0.5 + (v - 0.5) * part * 0.994);
      uv.setXY(k, 0.004 + uv.getX(k) * 0.992, 1 - y / H);
    }
  }
  geos.set(key, g);
  return g;
}

export function parcelBox(w: number, h: number, d: number, brand: BoxBrand = own): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const m = new THREE.Mesh(geometry(w, h, d), material(brand));
  m.castShadow = true;
  return m;
}
export const parcelGeometry = geometry;
export const parcelMaterial = material;
