// The picture pack: detailed car bodies, people, tree and road pictures. It is not part of this
// repository (another studio made it and lets Tezbor use it), so everything here may be missing:
// then the game falls back to the shapes and pictures it draws itself.
import * as THREE from 'three';
import { asset } from '../shared/asset';

let there: Promise<boolean> | null = null;
let has = false;

async function get(path: string): Promise<Response | null> {
  try {
    const r = await fetch(asset(path));
    // a static host may answer a missing file with the start page
    if (!r.ok || (r.headers.get('content-type') ?? '').includes('text/html')) return null;
    return r;
  } catch {
    return null;
  }
}

/** Is the pack there at all? Asked once. */
export function packReady(): Promise<boolean> {
  there ??= get('cars/cars.json').then((r) => (has = !!r));
  return there;
}
export const hasPack = (): boolean => has;
export { asset };

export async function packJson<T>(path: string): Promise<T | null> {
  const r = await get(path);
  return r ? ((await r.json()) as T) : null;
}

export async function packBuffer(path: string): Promise<ArrayBuffer | null> {
  const r = await get(path);
  return r ? r.arrayBuffer() : null;
}

const images = new Map<string, Promise<ImageBitmap | null>>();

function bitmap(path: string): Promise<ImageBitmap | null> {
  let p = images.get(path);
  if (!p) {
    p = get(path).then(async (r) => (r ? createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) : null)).catch(() => null);
    images.set(path, p);
    void p.finally(() => images.delete(path));
  }
  return p;
}

export interface TexOpts { srgb?: boolean; repeat?: boolean; aniso?: number }

export async function packTexture(path: string, o: TexOpts = {}): Promise<THREE.Texture | null> {
  const img = await bitmap(path);
  if (!img) return null;
  const t = new THREE.Texture(img);
  t.flipY = false;
  t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = o.aniso ?? 8;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** A better picture takes the place of the one everybody already uses. */
export function improve(old: THREE.Texture | null, better: THREE.Texture | null): void {
  if (!old || !better) return;
  old.dispose(); // its place on the graphics card has the wrong size
  old.source = better.source;
  old.needsUpdate = true;
}

/** The eight surface details (asphalt, paving, plaster, concrete, brick, gravel, slabs, stucco) as one layered texture. */
export async function packDetail(small: boolean, aniso: number): Promise<THREE.DataArrayTexture | null> {
  const img = await bitmap('surfaces/ground' + (small ? '-s' : '') + '.webp');
  if (!img) return null;
  const S = img.width, N = 8;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const data = new Uint8Array(S * S * 4 * N);
  for (let i = 0; i < N; i++) {
    g.drawImage(img, 0, i * S, S, S, 0, 0, S, S);
    data.set(g.getImageData(0, 0, S, S).data, i * S * S * 4);
    // the large ones arrive while somebody is driving: never more than one layer between two pictures
    if (!small) await new Promise((r) => setTimeout(r, 40));
  }
  img.close();
  const t = new THREE.DataArrayTexture(data, S, S, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}
