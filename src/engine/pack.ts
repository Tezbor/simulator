// The picture pack: detailed car bodies, people, tree and road pictures. It is not part of this
// repository (another studio made it and lets Tezbor use it), so everything here may be missing:
// then the game falls back to the shapes and pictures it draws itself.
import * as THREE from 'three';
import { asset } from '../shared/asset';

let there: Promise<boolean> | null = null;
let has = false;

// ---- many small files in a few big ones ----
// Most of the pack also lies in bundles (b/…), with pictures as AVIF: far less to send, and far fewer requests. Whoever cannot
// read AVIF takes the single files.
const TINY = 'AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAAXBtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAADRpbG9jAAAAAERAAAIAAQAAAAABlAABAAAAAAAAAEEAAgAAAAAB1QABAAAAAAAAAB4AAAA4aWluZgAAAAAAAgAAABVpbmZlAgAAAAABAABhdjAxAAAAABVpbmZlAgAAAAACAABhdjAxAAAAAA5waXRtAAAAAAABAAAAr2lwcnAAAACKaXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAcAAAAAA5waXhpAAAAAAEIAAAAOGF1eEMAAAAAdXJuOm1wZWc6bXBlZ0I6Y2ljcDpzeXN0ZW1zOmF1eGlsaWFyeTphbHBoYQAAAAAdaXBtYQAAAAAAAAACAAEDgQIDAAIEhAIFhgAAABppcmVmAAAAAAAAAA5hdXhsAAIAAQABAAAAZ21kYXQSAAoHOAA2kBDQaTI0GUJjBMAANDro/1w1qBArTFtDvW29d2Y3G/4PREY7m5Ojjaf50f9e0rg0oAPzcinhmeYYgBIACgQYADYVMhQYAAABQI1oyXxFyMr41la36MvKWg==';
interface Bundle { buf: ArrayBuffer; at: Map<string, [number, number]> }
let inside: Promise<{ of: Map<string, string>; list: Record<string, string[]> } | null> | null = null;
const open = new Map<string, Promise<Bundle | null>>();

const reads = (): Promise<boolean> => (async () => createImageBitmap(new Blob([Uint8Array.from(atob(TINY), (c) => c.charCodeAt(0))], { type: 'image/avif' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))().then((i) => i.width === 2, () => false);
function index(): NonNullable<typeof inside> {
  return (inside ??= (async () => {
    // on the dev server ?single=1 shows the game without the bundles, to compare
    if ((import.meta.env.DEV && new URLSearchParams(location.search).has('single')) || !(await reads())) return null;
    const r = await get('b/index.json');
    if (!r) return null;
    const list = (await r.json()) as Record<string, string[]>, of = new Map<string, string>();
    for (const [name, files] of Object.entries(list)) for (const f of files) of.set(f, name);
    return { of, list };
  })().catch(() => null));
}
async function bundle(name: string, files: string[]): Promise<Bundle | null> {
  const r = await get('b/' + name);
  if (!r) return null;
  const buf = await r.arrayBuffer(), n = new Uint32Array(buf, 0, 1)[0];
  if (n !== files.length) return null;
  const sizes = new Uint32Array(buf, 4, n), at = new Map<string, [number, number]>();
  let o = 4 + n * 4;
  files.forEach((f, i) => { at.set(f, [o, sizes[i]]); o += sizes[i]; });
  return o === buf.byteLength ? { buf, at } : null;
}
/** A file out of its bundle, or null if it lies in none. */
async function packed(path: string): Promise<ArrayBuffer | null> {
  const x = await index(), name = x?.of.get(path);
  if (!x || !name) return null;
  let p = open.get(name);
  if (!p) {
    p = bundle(name, x.list[name]).catch(() => null);
    open.set(name, p);
    // its files are asked for together; after that it need not stay in the memory of a phone
    void p.then(() => window.setTimeout(() => open.delete(name), 15_000));
  }
  const b = await p, at = b?.at.get(path);
  return b && at ? b.buf.slice(at[0], at[0] + at[1]) : null;
}
const picture = (b: ArrayBuffer): Blob => new Blob([b], { type: new Uint8Array(b, 0, 1)[0] === 0x52 ? 'image/webp' : 'image/avif' });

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
  const b = await packed(path);
  if (b) return b;
  const r = await get(path);
  return r ? r.arrayBuffer() : null;
}

/** A picture of the pack for a canvas. */
export async function packImage(path: string): Promise<HTMLImageElement | null> {
  const b = await packed(path), url = b ? URL.createObjectURL(picture(b)) : '';
  return new Promise((r) => { const i = new Image(), end = (x: HTMLImageElement | null) => (): void => { if (url) URL.revokeObjectURL(url); r(x); }; i.onload = end(i); i.onerror = end(null); i.src = url || asset(path); });
}

const images = new Map<string, Promise<ImageBitmap | null>>();

function bitmap(path: string): Promise<ImageBitmap | null> {
  let p = images.get(path);
  if (!p) {
    p = (async () => {
      const b = await packed(path), r = b ? null : await get(path), data = b ? picture(b) : r ? await r.blob() : null;
      return data ? createImageBitmap(data, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) : null;
    })().catch(() => null);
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
