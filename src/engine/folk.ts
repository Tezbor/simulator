// Real people: a body, a face, clothes, hair and a hat from the picture pack, put together for each
// look and hung on the bones that people.ts moves. When the pack is missing, people.ts draws its own.
import * as THREE from 'three';
import type { PersonLook } from './people';
import { roomy } from './world';
import { clothMaterial, dropParts, hairMaterial, part, pic, skinMaterial, wantPart, wantPic, type ClothLook, type Meta, type Part } from './folkparts';

type V3 = [number, number, number];

/** What a look may add for the real people: names of parts, a face, an age in years. */
export interface FolkExtras {
  years?: number;
  /** 0 … 23, one of the Uzbek faces */
  face?: number;
  people?: 'uzbek' | 'russian';
  /** hair, by the pack's name: short, side, wavy, crop, receding, bald … ponytail, bun, long, bob */
  cut?: string;
  /** clothes, by the pack's name: shirt, polo, hoodie, jacket, suit, chapan, ypxs, med … */
  wear?: string;
  /** hats and glasses, by the pack's name */
  gear?: string[];
  gearColor?: number;
  /** colours of single zones: under, legs, shoe, trim, accent … */
  dye?: Partial<Record<Zone, number>>;
  inks?: V3;
  /** 0 grim … 1 friendly … 1.6 beaming; without it most people look friendly */
  smile?: number;
  /** how far a full beard hangs: 1 as cut, 1.8 long */
  beardLong?: number;
  muscles?: number;
  /** a body camera on a policeman's chest: 'on' has a red light, 'off' is dark */
  camera?: 'on' | 'off';
}

const ZONES = ['main', 'under', 'legs', 'shoe', 'sole', 'sock', 'trim', 'accent', 'white', 'dark', 'print', 'print2'] as const;
type Zone = (typeof ZONES)[number];

interface Spec {
  sex: 'm' | 'f'; face: number; people: string; years: number; comps: number[]; tone: THREE.Color; hair: string; hairColor: number; iris: number;
  beard: string; beardColor: number; long: number; wear: string; cloth: ClothLook; gear: string[]; gearCloth: ClothLook[]; gloves: boolean; seed: number; stubble: number; camera?: 'on' | 'off';
}

const col = (h: number): THREE.Color => new THREE.Color(h);
const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
const step = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const YPX = { navy: 0x111b33, lime: 0xa3da1c, silver: 0xc3c8cc, black: 0x141619 };

/** Choose parts for a look. The same look always gives the same person. */
function specOf(l: PersonLook): Spec {
  const f = !!l.female, sex = f ? 'f' : 'm', x = l.real ?? {};
  const seed = hash([l.shirt, l.pants, l.skin, l.hair, l.outfit, l.hat, l.pattern, l.beard, l.hairStyle, l.age, l.build, l.height, x.face, x.wear].join('/')), h = (k: number, n: number): number => (seed >>> k) % n;
  const age = l.age ?? 'adult', years = x.years ?? (age === 'elder' ? 62 + h(3, 14) : age === 'child' ? 18 : 21 + h(3, 27));
  const old = clamp((years - 29) / 43), build = l.build ?? 'medium', muscles = x.muscles ?? 0;
  const comps = [build === 'slim' ? 1 : 0, muscles, (build === 'heavy' ? 0.95 : 0) + (build === 'medium' ? clamp((years - 34) / 60, 0, 0.35) : 0), old, x.smile ?? 0.5 + 0.6 * (h(5, 97) / 97)];
  const t = col(l.skin); // the pictures are of light skin: tint them towards the wanted one
  const tone = new THREE.Color(clamp(t.r / 0.68, 0.2, 1), clamp(t.g / 0.465, 0.2, 0.96), clamp(t.b / 0.345, 0.18, 0.95));
  const outfit = l.outfit ?? (f ? 'dress' : 'shirt');
  // clothes
  let wear = x.wear ?? '';
  if (!wear) {
    if (l.hat === 'police') wear = 'ypxs';
    else if (outfit === 'coat') wear = 'med';
    else if (l.hat === 'helmet') wear = 'jacket';
    else if (f) wear = outfit === 'atlas' ? 'atlas' : outfit === 'dress' ? 'dress' : outfit === 'suit' ? 'suit' : outfit === 'jacket' ? 'jacket' : outfit === 'tshirt' && h(7, 3) === 0 ? 'hoodie' : 'blouse';
    else wear = l.vest !== undefined ? 'polo' : outfit === 'chopon' ? 'chapan' : outfit === 'suit' ? 'suit' : outfit === 'jacket' ? (h(7, 4) === 0 ? 'hoodie' : 'jacket') : outfit === 'tshirt' ? 'polo' : 'shirt';
  }
  if (!part(`wear-${sex}-${wear}`)) wear = part(`wear-${sex}-${f ? 'blouse' : 'shirt'}`) ? (f ? 'blouse' : 'shirt') : f ? 'jacket' : 'polo';
  const main = l.vest ?? l.shirt, dye: Record<Zone, number> = {
    main, under: [0xd8d3cc, 0x8f9aa5, 0x5b2f27, 0x2c3440, 0xc7bba1][h(9, 5)], legs: l.pants, shoe: l.shoes ?? 0x1b1c1f, sole: 0x1b1a19, sock: 0x26282c, trim: col(main).multiplyScalar(0.7).getHex(),
    accent: [0x5a1f1e, 0x1f3352, 0x3f4a54, 0x6b5a2c][h(11, 4)], white: 0xe4e0d8, dark: 0x202221, print: main, print2: 0xd9b25a,
  };
  let inks: V3 | undefined, service: ClothLook['service'], gearHex = l.hatColor;
  if (wear === 'suit') { dye.legs = main; dye.under = 0xe8e8e6; }
  if (wear === 'atlas') inks = ([[0xf1e4c0, 0x1b1612, 0xe0a81c], [0xf4e7c6, 0x3c0f0a, 0x2f8a6b], [0xf0d6ba, 0x1a1440, 0xd4454f], [0xf2ead8, 0x14232f, 0xc73a2a], [0xe9c23a, 0x5a1030, 0x2b6f9e]] as V3[])[(l.pattern ?? h(4, 5)) % 5];
  if (wear === 'atlas') dye.print = [0xc22a34, 0x2a5fa8, 0x2f7f5a, 0x7a2f7a, 0xd07a1e][(l.pattern ?? h(4, 5)) % 5];
  if (wear === 'dress') inks = [[0xe9e2d2, 0x2a2330, 0xc05a4a], [0xf2e9d2, 0x243442, 0xd9a13b]][h(6, 2)] as V3;
  if (wear === 'dress' && l.pattern !== undefined) dye.main = dye.legs = dye.print = [0x2f6f73, 0xb23a48, 0x2c4f8a, 0x6a3d8f, 0x3d7a4a][l.pattern % 5];
  if (wear === 'chapan') { inks = ([[0xc9a24b, 0x201628, 0x7d2230], [0xb9bec4, 0x141f2a, 0x2f6b58], [0xd6b73d, 0x1e1a1e, 0x9c3a18]] as V3[])[h(10, 3)]; dye.legs = dye.dark = 0x23262b; dye.white = 0xd9d3c8; dye.accent = [0x8e2f36, 0xb98945, 0x2f5f68, 0x4a3848][h(8, 4)]; dye.print = dye.main = [0x1f3f74, 0x2f6b4a, 0x6d1f2b, 0x3a2a5a][(l.pattern ?? h(4, 4)) % 4]; }
  if (/^(ypx|ppx|iiv|mxs)/.test(wear)) {
    const road = wear.startsWith('ypx'), base = road ? YPX.navy : wear === 'mxs' ? 0x25292d : 0x0e4043;
    for (const z of ZONES) dye[z] = base;
    Object.assign(dye, { shoe: 0x111214, sole: 0x0c0c0d, sock: 0x111214, dark: YPX.black, accent: YPX.lime, print2: YPX.silver });
    inks = road ? [YPX.lime, YPX.silver, YPX.black] : wear === 'ppx' ? [YPX.lime, YPX.silver, YPX.black] : [0x8c111b, 0xb98c1c, YPX.black];
    service = { word: road ? 'YPX' : wear === 'ppx' ? 'PPX' : 'IIB', back: '#141d38' };
  }
  if (wear === 'med') { for (const z of ZONES) dye[z] = 0x19407a; Object.assign(dye, { shoe: 0x202226, sole: 0x111113, white: 0xe6e8ea, dark: YPX.black, print2: YPX.silver }); inks = [0xc23b2e, YPX.silver, YPX.black]; service = { word: '103', back: '#16325f' }; }
  Object.assign(dye, x.dye ?? {});
  if (x.inks) inks = x.inks;
  const cloth: ClothLook = { dye: ZONES.map((z) => col(dye[z])), inks: inks?.map(col), service, knit: wear === 'polo' || wear === 'hoodie' };
  // hair, beard, hat
  let gear = x.gear ? [...x.gear] : l.hat === 'doppi' ? ['doppi'] : l.hat === 'cap' ? ['cap'] : l.hat === 'police' ? ['ypxcap'] : l.hat === 'helmet' ? ['kepi'] : [];
  if (!x.gear && !f && age === 'elder' && h(12, 3) === 0) gear.push('glasses');
  let hair = x.cut ?? '';
  const covered = f && (l.hat === 'scarf' || l.hat === 'hijab' || x.cut === 'scarf') && !!part('gear-f-scarf');
  if (f && hair === 'scarf' && !covered) hair = '';
  if (covered) { hair = 'scarf'; if (!gear.includes('scarf')) gear.push('scarf'); gearHex = l.hatColor; }
  gear = gear.filter((g) => part(`gear-${sex}-${g}`));
  const hat = gear.some((g) => g !== 'glasses' && g !== 'scarf');
  if (!hair) {
    // hair that is tied back cannot be seen from the front, and then a woman looks like a man in a skirt
    if (f) hair = l.hairStyle === 'braids' ? 'braids' : l.hairStyle === 'bun' ? ['bob', 'long', 'layered'][h(13, 3)] : ['long', 'wavy', 'long', 'bob', 'layered', 'fringe'][h(13, 6)];
    else hair = hat ? 'crop' : l.hairStyle === 'bald' ? 'bald' : l.hairStyle === 'balding' ? 'receding' : ['short', 'side', 'wavy', 'crop', 'short'][h(13, 5)];
  }
  if (hat && f && !covered) hair = 'braids';
  const who = (n: string): string => (part(`hair-${sex}-${n}`) || part(`hair-f-${n}`) ? n : '');
  hair = who(hair) || who(f ? 'long' : 'short') || who(f ? 'bob' : 'crop');
  const beard = f || l.beard === undefined || l.beard === 'none' || !part('beard-' + l.beard) ? '' : l.beard;
  const gearCloth = gear.map((g): ClothLook => {
    const d = ZONES.map((z) => col(dye[z])), set = (z: Zone, c: number): void => { d[ZONES.indexOf(z)] = col(c); };
    if (g === 'doppi') { set('print', f ? 0x6a1c2c : 0x121318); set('main', 0x121318); return { dye: d, inks: [0xeae6da, 0x101014, f ? 0xc99a5a : 0xeae6da].map(col) }; }
    if (g === 'scarf') { const c = gearHex ?? 0xe6ddcf; set('print', c); set('main', c); return { dye: d, inks: [col(c).lerp(col(0xffffff), 0.55), col(c).multiplyScalar(0.35), col(0xd8aa5c)] }; }
    if (g === 'glasses') { set('dark', 0x15161a); return { dye: d }; }
    if (g === 'ypxcap' || g === 'kepi') { const c = l.hat === 'helmet' ? 0x8f1d17 : service ? (cloth.dye[0].getHex()) : gearHex ?? 0x1d2c4a; for (const z of ['main', 'trim', 'accent', 'print'] as Zone[]) set(z, c); return { dye: d, inks: [YPX.lime, YPX.silver, YPX.black].map(col) }; }
    const c = x.gearColor ?? gearHex ?? [0x20242b, 0x3b4a5a, 0x5a2a2a][h(14, 3)];
    set('main', c); set('trim', col(c).multiplyScalar(0.7).getHex()); set('accent', c);
    return { dye: d };
  });
  return {
    sex, face: x.face ?? h(2, 24), people: x.people ?? 'uzbek', years, comps, tone, hair, hairColor: l.hair, iris: x.people === 'russian' ? [0x5a7a92, 0x51605a, 0x5b4631][h(15, 3)] : [0x2a170c, 0x3b2413, 0x4a2c17][h(15, 3)],
    beard, beardColor: l.beardColor ?? l.hair, long: x.beardLong ?? 1, wear, cloth, gear, gearCloth, gloves: wear === 'med', seed, stubble: f || age === 'child' ? 0 : 0.12 + (h(16, 5) === 0 ? 0.35 : 0), camera: x.camera,
  };
}

// ---- shapes ---------------------------------------------------------------------------------------

/** `sets` are the triangles of each level of detail: a point takes its direction from the finest one that has it. */
function normals(p: Float32Array, sets: Num[], weld: Num | null): Float32Array {
  const n = new Float32Array(p.length), own = new Uint8Array(p.length / 3);
  sets.forEach((tris, l) => {
    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i] * 3, b = tris[i + 1] * 3, c = tris[i + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (let k = 0; k < 3; k++) { const v = weld ? weld[tris[i + k]] : tris[i + k], o = v * 3; if (own[v] && own[v] !== l + 1) continue; own[v] = l + 1; n[o] += x; n[o + 1] += y; n[o + 2] += z; }
    }
  });
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  if (weld) for (let i = 0; i < weld.length; i++) { const o = weld[i] * 3; if (o !== i * 3) { n[i * 3] = n[o]; n[i * 3 + 1] = n[o + 1]; n[i * 3 + 2] = n[o + 2]; } }
  return n;
}
type Num = ArrayLike<number>;

function plain(p: Part): Float32Array {
  const q = p.get('position'), s = p.meta.pos / 32767, r = new Float32Array(q.length);
  for (let i = 0; i < r.length; i++) r[i] = q[i] * s;
  return r;
}
function mould(r: Float32Array, p: Part, w: number[]): void {
  const c = p.get('comps'), sc = p.meta.compScale as number[], n = r.length;
  for (let k = 0; k < sc.length; k++) { const a = (w[k] ?? 0) * sc[k]; if (a) for (let i = 0, o = k * n; i < n; i++) r[i] += c[o + i] * a; }
}
/** The bare body and head of somebody. */
function flesh(s: Spec): { pos: Float32Array; eye: THREE.Vector3; rest: Record<string, V3> } {
  const p = part('body-' + s.sex)!, m = p.meta, r = plain(p), base = plain(p), nb = m.basisScale.length as number, fv = (m.faceVerts as number) * 3;
  const peoples = m.peoples as string[], faces = m.faces as number[], w = Math.max(0, peoples.indexOf(s.people)), first = faces.slice(0, w).reduce((a, b) => a + b, 0), row = first + (s.face % faces[w]);
  const table = p.get('faces'), basis = p.get('basis');
  for (let k = 0; k < nb; k++) { const u = table[row * nb + k] * m.basisScale[k]; if (u) for (let i = 0, o = k * fv; i < fv; i++) r[i] += basis[o + i] * u; }
  mould(r, p, s.comps);
  // eyes go where the face put them
  const rest = Object.fromEntries(Object.entries(m.rest as Record<string, V3>).map(([k, v]) => [k, [...v] as V3])), ids = [...new Set(Array.from(p.get('eyes0') as ArrayLike<number>))];
  for (const [n, sg] of [['eyeL', -1], ['eyeR', 1]] as const) {
    const mine = ids.filter((i) => Math.sign(base[i * 3]) === sg), d = [0, 0, 0];
    for (const i of mine) for (let k = 0; k < 3; k++) d[k] += (r[i * 3 + k] - base[i * 3 + k]) / mine.length;
    const e = rest[n]; for (let k = 0; k < 3; k++) e[k] += d[k];
    for (const i of mine) for (let k = 0; k < 3; k++) r[i * 3 + k] = e[k] + (r[i * 3 + k] - e[k]) * 0.97 + (k === 2 ? 3e-4 : 0);
  }
  return { pos: r, eye: new THREE.Vector3(...rest.eyeR), rest };
}
/** Hair, beards and hats sit on the skin: each point hangs from a triangle of it. */
function sit(p: Part, skin: Float32Array, scale?: (y: number) => number): Float32Array {
  const ref = p.get('ref'), bary = p.get('bary'), off = p.get('off'), k = p.meta.off / 32767, den = bary instanceof Uint8Array ? 255 : 65535, r = new Float32Array(off.length), pair = ref.length * 2 === off.length;
  for (let i = 0; i < off.length; i += 3) {
    const o = pair ? ((i / 3) >> 1) * 3 : i, b = (o / 3) * 2, u = bary[b] / den, v = bary[b + 1] / den, w = 1 - u - v, A = ref[o] * 3, B = ref[o + 1] * 3, C = ref[o + 2] * 3;
    const y = skin[A + 1] * u + skin[B + 1] * v + skin[C + 1] * w, s = (scale ? scale(y + off[i + 1] * k) : 1) * k;
    r[i] = skin[A] * u + skin[B] * v + skin[C] * w + off[i] * s; r[i + 1] = y + off[i + 1] * s; r[i + 2] = skin[A + 2] * u + skin[B + 2] * v + skin[C + 2] * w + off[i + 2] * s;
  }
  return r;
}

/** The do‘ppi of the pack comes down to the brows like a fez. A real one sits on the crown: low and four-sided, with a ridge over the forehead. */
function crown(q: Float32Array): Float32Array {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < q.length; i++) { const k = i % 3; if (q[i] < lo[k]) lo[k] = q[i]; if (q[i] > hi[k]) hi[k] = q[i]; }
  const cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, rx = (hi[0] - lo[0]) / 2, rz = (hi[2] - lo[2]) / 2;
  for (let i = 0; i < q.length; i += 3) {
    const u = (q[i] - cx) / rx, w = (q[i + 2] - cz) / rz, p = 2 - 0.5 * clamp(((q[i + 1] - lo[1]) / (hi[1] - lo[1])) * 1.6), l = Math.pow(Math.abs(u) ** p + Math.abs(w) ** p, 1 / p) || 1, k = Math.hypot(u, w) / l;
    q[i] = cx + u * k * rx; q[i + 2] = cz + w * k * rz; q[i + 1] = hi[1] - (hi[1] - q[i + 1]) * 0.68;
  }
  return q;
}

/** Hair cut for the other sex: put on the head it was made for, then moved to this one by the marks of both. */
function borrowed(p: Part, sex: 'm' | 'f', skin: Float32Array): Float32Array {
  const other = part('body-' + (sex === 'm' ? 'f' : 'm'))!, a = other.meta.landmarks as Record<string, number>, b = part('body-' + sex)!.meta.landmarks as Record<string, number>, r = sit(p, plain(other));
  // the head itself has been given a face since: how high and wide it is now
  let top = 0, wide = 0;
  for (let i = 0; i < skin.length; i += 3) { if (skin[i + 1] > top) top = skin[i + 1]; if (skin[i + 1] > b.earY + 0.045 && Math.abs(skin[i]) > wide) wide = Math.abs(skin[i]); }
  let was = 0;
  const plainOther = plain(other);
  for (let i = 0; i < plainOther.length; i += 3) if (plainOther[i + 1] > a.earY + 0.045 && Math.abs(plainOther[i]) > was) was = Math.abs(plainOther[i]);
  const kx = (wide / was) * 1.025, ky = ((top - b.earY) / (a.crownY - a.earY)) * 1.012, kz = kx;
  for (let i = 0; i < r.length; i += 3) { r[i] *= kx; r[i + 1] = b.earY + (r[i + 1] - a.earY) * ky; r[i + 2] = b.earZ + (r[i + 2] - a.earZ) * kz + 0.002; }
  return r;
}

interface Piece { geo: THREE.BufferGeometry; lods: [number, number][] }
const u16 = (a: ArrayLike<number>): Uint16Array => (a instanceof Uint8Array ? Uint16Array.from(a, (v) => v * 257) : (a as Uint16Array));
const i16 = (n: Float32Array): Int16Array => { const r = new Int16Array(n.length); for (let i = 0; i < r.length; i++) r[i] = n[i] * 32767; return r; };
function lodTris(p: Part): [ArrayLike<number>[], [number, number][], Uint16Array] {
  const l = [0, 1, 2].map((i) => p.get('lod' + i)), r: [number, number][] = [], n = l.reduce((a, b) => a + b.length, 0), all = new Uint16Array(n);
  let o = 0;
  for (const t of l) { all.set(t, o); r.push([o, t.length]); o += t.length; }
  return [l, r, all];
}
function shell(p: Part, pos: Float32Array, nrm: Float32Array, idx: Uint16Array): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(i16(nrm), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(u16(p.get('uv')), 2, true));
  g.setAttribute('aux', new THREE.BufferAttribute(p.get('aux'), 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(p.get('joints'), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(p.get('weights'), 4, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

interface Built { skin: Piece; cloth: Piece; hair: Piece[]; gear: Piece[]; eye: THREE.Vector3; rest: Record<string, V3>; users: number }
const built = new Map<string, Built>();

function build(s: Spec): Built {
  const key = [s.sex, s.people, s.face, s.comps.map((c) => c.toFixed(2)), s.wear, s.hair, s.beard, s.long, s.gear].join('|');
  let b = built.get(key);
  if (b) return b;
  const body = part('body-' + s.sex)!, wear = part(`wear-${s.sex}-${s.wear}`)!, weld = body.get('weld'), nv = body.meta.verts as number;
  const { pos, eye, rest } = flesh(s), bare = pos.slice(), tris: ArrayLike<number>[] = [], lods: [number, number][] = [];
  let count = 0;
  const whole = [0, 1, 2].map((l) => { const a = ['head', 'eyes', 'hands', 'limbs'].map((k) => body.get(k + (k === 'eyes' ? Math.min(l, 1) : l))), w = new Uint16Array(a.reduce((n, t) => n + t.length, 0)); let o = 0; for (const t of a) { w.set(t, o); o += t.length; } return w; });
  const nrm = normals(pos, whole, weld);
  // skin under clothes is tucked in, or not drawn at all
  const tuck = wear.get('hide-tuck');
  for (let i = 0; i < nv; i++) if ((tuck[i >> 3] >> (i & 7)) & 1) for (let k = 0; k < 3; k++) pos[i * 3 + k] -= nrm[i * 3 + k] * 0.009;
  for (let l = 0; l < 3; l++) {
    const from = count;
    for (const k of ['head', 'eyes', 'hands', 'limbs']) {
      const t = body.get(k + (k === 'eyes' ? Math.min(l, 1) : l)), hide = wear.has(`hide-${k}${l}`) ? wear.get(`hide-${k}${l}`) : null, keep: number[] = [];
      for (let i = 0; i < t.length; i += 3) { const q = i / 3; if (!hide || !((hide[q >> 3] >> (q & 7)) & 1)) keep.push(t[i], t[i + 1], t[i + 2]); }
      tris.push(keep); count += keep.length;
    }
    lods.push([from, count - from]);
  }
  const idx = new Uint16Array(count);
  { let o = 0; for (const t of tris) { idx.set(t, o); o += t.length; } }
  const skin = shell(body, pos, nrm, idx), hairPart = part(`hair-${s.sex}-${s.hair}`) ?? part('hair-f-' + s.hair);
  // how much sky and sun each spot of the head sees past the hair, nose and brow
  const seen = new Uint8Array(nv * 4);
  for (let i = 0; i < seen.length; i += 4) { seen[i] = seen[i + 1] = seen[i + 2] = 128; seen[i + 3] = 191; }
  if (body.has('seen')) seen.set(body.get('seen') as Uint8Array);
  if (hairPart?.has('seen') && hairPart.meta.sex === s.sex) { const h = hairPart.get('seen'), uv = body.get('uv'); for (let i = 0, r = 0; i < nv && r < h.length; i++) if (uv[i * 2] < 45842) { for (let k = 0; k < 4; k++) seen[i * 4 + k] = h[r + k]; r += 4; } }
  skin.setAttribute('seen', new THREE.BufferAttribute(seen, 4, true));
  const cp = plain(wear);
  mould(cp, wear, s.comps);
  const [ct, cl, ci] = lodTris(wear), cloth = shell(wear, cp, normals(cp, ct, wear.get('weld')), ci);
  const head = rest.head, chin = body.meta.landmarks.chinY as number, hair: Piece[] = [];
  for (const [i, p] of [hairPart, s.beard ? part('beard-' + s.beard) : undefined].entries()) {
    if (!p) continue;
    const q = !i && p.meta.sex && p.meta.sex !== s.sex ? borrowed(p, s.sex, bare) : sit(p, bare, i ? () => 0.95 : /crop|bald|scarf/.test(s.hair) ? undefined : (y) => 1 + (((s.seed >>> 5) % 97) / 320 - 0.08) * clamp((y - chin + 0.03) / 0.08));
    if (i && s.long > 1) for (let k = 0; k < q.length; k += 3) { const d = chin + 0.012 - q[k + 1]; if (d > 0) { q[k + 1] -= d * (s.long - 1) * 2.2; q[k + 2] -= d * (s.long - 1) * 0.35; q[k] *= 1 - 0.25 * clamp(d / 0.05); } }
    const [t, l, id] = lodTris(p), n = normals(q, t, null);
    for (let k = 0; k < q.length; k += 3) { // hair is lit as the ball of the head would be
      const x = q[k] - head[0], y = Math.max(-0.035, q[k + 1] - head[1] - 0.075), z = q[k + 2] - head[2] + 0.01, r = Math.hypot(x, y, z) || 1, sg = n[k] * x + n[k + 1] * y + n[k + 2] * z < 0 ? -0.5 : 0.5;
      const a = n[k] * sg + (x / r) * 0.62, b2 = n[k + 1] * sg + (y / r) * 0.62, c = n[k + 2] * sg + (z / r) * 0.62, m = Math.hypot(a, b2, c) || 1;
      n[k] = a / m; n[k + 1] = b2 / m; n[k + 2] = c / m;
    }
    hair.push({ geo: shell(p, q, n, id), lods: l });
  }
  const gear = s.gear.flatMap((g): Piece[] => {
    const p = part(`gear-${s.sex}-${g}`); // cut to fit one body: the other sex's would hang in shreds
    if (!p) return [];
    const q = g === 'doppi' ? crown(sit(p, bare)) : sit(p, bare), [t, l, id] = lodTris(p);
    return [{ geo: shell(p, q, normals(q, t, p.has('weld') ? p.get('weld') : null), id), lods: l }];
  });
  b = { skin: { geo: skin, lods }, cloth: { geo: cloth, lods: cl }, hair, gear, eye, rest, users: 0 };
  built.set(key, b);
  return b;
}

// ---- the figure -----------------------------------------------------------------------------------

class Bones extends THREE.Skeleton {
  constructor(n: number) { const b = new THREE.Bone(), i = new THREE.Matrix4(); super(Array(n).fill(b) as THREE.Bone[], Array(n).fill(i) as THREE.Matrix4[]); }
  override update(): void { if (this.boneTexture) this.boneTexture.needsUpdate = true; }
}

const SAME = new THREE.Matrix4(), DOWN = new THREE.Vector3(0, -1, 0), X = new THREE.Vector3(1, 0, 0);
const BALL = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.4);
let sharpHair = true, near0 = 0.3;
/** Better hair edges and closer detail on strong machines. */
export function setFolkQuality(q: 'low' | 'medium' | 'high'): void { sharpHair = q !== 'low'; near0 = q === 'high' ? 0.26 : q === 'medium' ? 0.42 : 0.7; }

let camGeo: THREE.BufferGeometry | null = null, camMat: THREE.MeshStandardMaterial | null = null, ledOn: THREE.MeshBasicMaterial | null = null, ledOff: THREE.MeshBasicMaterial | null = null;

export class Folk {
  readonly group = new THREE.Group();
  readonly bones: Bones;
  readonly meshes: THREE.SkinnedMesh[] = [];
  readonly spec: Spec;
  /** metres from the ground to the top of the head */
  readonly tall: number;
  readonly thigh = 0.435; readonly shin = 0.425; readonly hipY = 0.95;
  /** seconds of speech still to come; the mouth moves while there are some */
  talk = 0;
  /** where the eyes and head want to look, radians, for `heed` seconds */
  lookX = 0; lookY = 0; heed = 0;
  fist: [number, number] = [0.2, 0.2];
  /** children have bigger heads for their size */
  big = 1;
  private b: Built;
  private at: Record<string, number> = {};
  private rest: Record<string, THREE.Vector3> = {};
  private q0: Record<string, THREE.Quaternion> = {};
  private curl: number; private lidMax: number;
  private mats: THREE.Material[] = [];
  private shut: { value: number };
  private jaw = 0; private jawTo = 0; private syl = 0; private blink = 1 + Math.random() * 4; private blinkT = 9; private gx = 0; private gy = 0; private ex = 0; private ey = 0; private dart = 0; private dx = 0; private dy = 0; private clock = Math.random() * 20;
  private cam: THREE.Object3D | null = null;
  private held: { L?: THREE.Group; R?: THREE.Group } = {};

  constructor(l: PersonLook) {
    const s = (this.spec = specOf(l)), b = (this.b = build(s)), body = part('body-' + s.sex)!, m = body.meta as Meta, names = m.bones as string[];
    b.users++;
    names.forEach((n, i) => (this.at[n] = i));
    for (const k in b.rest) if (b.rest[k].length === 3) this.rest[k] = new THREE.Vector3(...b.rest[k]);
    this.curl = m.curl as number; this.lidMax = m.lid as number; this.tall = m.landmarks.crownY as number;
    for (const a of ['L', 'R']) {
      this.q0['arm' + a] = new THREE.Quaternion().setFromUnitVectors(this.rest['fore' + a].clone().sub(this.rest['arm' + a]).normalize(), DOWN);
      this.q0['fore' + a] = new THREE.Quaternion().setFromUnitVectors(this.rest['handDir' + a].clone().normalize(), DOWN);
    }
    this.bones = new Bones(names.length);
    this.group.rotation.y = Math.PI; // the pack looks along −z, the games along +z
    const y = s.years, f = s.sex === 'f', face = f ? (y < 34 ? 'ab'[s.seed & 1] : y < 56 ? 'cd'[s.seed & 1] : 'e') : y < 34 ? 'ab'[s.seed & 1] : y < 56 ? 'cd'[s.seed & 1] : 'e', age3 = y >= 50 ? 'old' : y >= 34 ? 'middle' : 'young';
    const has = (n: string, d: string): THREE.Texture | null => pic(n) ?? pic(d);
    const hc = col(s.hairColor), skin = skinMaterial({ face: has(`face-${s.sex}-${face}`, `face-${s.sex}-a`), faceN: has(`face-${s.sex}-${age3}-n`, `face-${s.sex}-young-n`), body: pic(`skin-${s.sex}-young`), bodyN: pic(`skin-${s.sex}-young-n`), strands: pic('strands-' + s.sex) }, m, {
      tone: s.tone, hair: hc, iris: col(s.iris), brow: 0.96, browKind: s.seed >>> 4, browFull: (f ? 0.98 : 0.95) + 0.3 * (((s.seed >>> 7) % 83) / 83), meet: f ? 0 : (s.seed >>> 19) % 5 ? 0.1 : 0.55,
      beard: f ? 0 : s.beard === 'full' ? 1 : s.beard === 'short' ? 0.95 : s.beard === 'moustache' ? 0.2 : s.stubble, scalp: s.hair === 'bald' ? 0.1 : s.hair === 'scarf' ? 0.2 : s.hair === 'crop' ? 1.35 : 1.2, flush: (f ? 0.05 : 0.02) + 0.3 * (((s.seed >>> 9) % 89) / 89), female: f, old: clamp((y - 33) / 36) * 0.9, gloves: s.gloves ? new THREE.Color(0.03, 0.15, 0.4) : undefined,
    }, b.eye);
    this.shut = skin.shut;
    this.add(b.skin, skin);
    this.add(b.cloth, clothMaterial(pic(`wear-${s.sex}-${s.wear}`), pic(`wear-${s.sex}-${s.wear}-n`), s.cloth));
    b.hair.forEach((p, i) => { const map = i ? null : pic(`hair-${s.sex}-${s.hair}`); this.add(p, hairMaterial(map, i ? col(s.beardColor) : hc, sharpHair)); });
    b.gear.forEach((p, i) => this.add(p, clothMaterial(pic(`gear-${s.sex}-${s.gear[i]}`), null, s.gearCloth[i])));
    if (s.camera) this.wearCamera(s.camera);
  }

  private add(p: Piece, mat: THREE.Material): void {
    const mesh = new THREE.SkinnedMesh(p.geo, mat);
    mesh.bindMode = THREE.DetachedBindMode;
    mesh.bind(this.bones, SAME);
    mesh.boundingSphere = BALL;
    mesh.castShadow = mesh.receiveShadow = true;
    const L = p.lods;
    mesh.onBeforeRender = (r, _s, cam) => {
      const e = mesh.matrixWorld.elements, c = cam.matrixWorld.elements, d = Math.max(0.3, Math.hypot(e[12] - c[12], e[13] + 1 - c[13], e[14] - c[14])), k = (cam as THREE.PerspectiveCamera).projectionMatrix.elements[5] / d;
      const l = L[k > near0 ? 0 : k > near0 * 0.3 ? 1 : 2];
      void r; p.geo.setDrawRange(l[0], l[1]);
    };
    mesh.onBeforeShadow = () => p.geo.setDrawRange(L[2][0], L[2][1]);
    this.group.add(mesh); this.meshes.push(mesh); this.mats.push(mat);
  }

  /** The little camera on a policeman's chest. */
  wearCamera(state: 'on' | 'off'): void {
    if (!camGeo) {
      camGeo = new THREE.BoxGeometry(0.05, 0.078, 0.024); camMat = new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.45 });
      ledOn = new THREE.MeshBasicMaterial({ color: 0xff2a1a }); ledOff = new THREE.MeshBasicMaterial({ color: 0x1c1413 });
    }
    if (!this.cam) {
      const g = new THREE.Group(), box = new THREE.Mesh(camGeo, camMat!), lens = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.01, 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.1 })), led = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 6), ledOff!);
      lens.position.set(0, 0.014, -0.015); led.position.set(0.014, -0.022, -0.013); led.name = 'led';
      g.add(box, lens, led); g.matrixAutoUpdate = false; this.cam = g; this.group.add(g);
    }
    (this.cam.getObjectByName('led') as THREE.Mesh).material = state === 'on' ? ledOn! : ledOff!;
  }

  /** Something to hold: see holdIn in people.ts. */
  hold(side: 'L' | 'R', o: THREE.Object3D | null): void {
    const was = this.held[side];
    if (was) { this.group.remove(was); this.held[side] = undefined; }
    if (!o) return;
    const g = (this.held[side] = new THREE.Group()), turn = new THREE.Group();
    turn.rotation.y = Math.PI; turn.add(o); g.add(turn); g.matrixAutoUpdate = false; this.group.add(g);
  }

  /** Where the thing in the hand is, in the world. */
  handAt(side: 'L' | 'R', out: THREE.Vector3): THREE.Vector3 {
    const h = this.held[side];
    this.group.updateWorldMatrix(true, false);
    return (h ? out.setFromMatrixPosition(h.matrix) : out.set(0, 1.1, 0.3)).applyMatrix4(this.group.matrixWorld);
  }

  private put(n: string, q: THREE.Quaternion, o: THREE.Vector3, r: THREE.Vector3, u = 1): void {
    const i = this.at[n] * 16, m = this.bones.boneMatrices!, { x, y, z, w } = q;
    const a = u * (1 - 2 * (y * y + z * z)), b = u * 2 * (x * y + z * w), c = u * 2 * (x * z - y * w), d = u * 2 * (x * y - z * w), e = u * (1 - 2 * (x * x + z * z)), f = u * 2 * (y * z + x * w), g = u * 2 * (x * z + y * w), h = u * 2 * (y * z - x * w), k = u * (1 - 2 * (x * x + y * y));
    m[i] = a; m[i + 1] = b; m[i + 2] = c; m[i + 3] = 0; m[i + 4] = d; m[i + 5] = e; m[i + 6] = f; m[i + 7] = 0; m[i + 8] = g; m[i + 9] = h; m[i + 10] = k; m[i + 11] = 0;
    m[i + 12] = o.x - (a * r.x + d * r.y + g * r.z); m[i + 13] = o.y - (b * r.x + e * r.y + h * r.z); m[i + 14] = o.z - (c * r.x + f * r.y + k * r.z); m[i + 15] = 1;
  }

  /** Take the pose of the eleven bones in people.ts and give life to the face and hands. */
  follow(B: THREE.Bone[], dt: number, awake = true): void {
    const R = this.rest, at = (q: THREE.Quaternion, o: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 => out.copy(to).sub(from).applyQuaternion(q).add(o);
    const turn = (b: THREE.Bone, out: THREE.Quaternion): THREE.Quaternion => out.set(-b.quaternion.x, b.quaternion.y, -b.quaternion.z, b.quaternion.w);
    this.clock += dt;
    const breath = Math.sin(this.clock * 1.5) * 0.006;
    const hips = turn(B[0], Q[0]), hp = P[0].copy(R.hips); hp.y += B[0].position.y - this.hipY; hp.x -= B[0].position.x; hp.z -= B[0].position.z;
    this.put('hips', hips, hp, R.hips);
    const chest = turn(B[1], Q[1]).premultiply(hips), spine = Q[2].copy(hips).slerp(chest, 0.5), sp = at(hips, hp, R.hips, R.spine, P[1]);
    this.put('spine', spine, sp, R.spine);
    const cp = at(spine, sp, R.spine, R.chest, P[2]); cp.z -= breath;
    this.put('chest', chest, cp, R.chest);
    if (this.cam) { const c = part(`wear-${this.spec.sex}-${this.spec.wear}`)?.meta.camera as V3 | undefined; at(chest, cp, R.chest, V[5].set(...(c ?? [0.05, 1.3, -0.15])), V[6]); V[6].z -= 0.012; this.cam.matrix.compose(V[6], chest, V[7].set(1, 1, 1)); }
    // the head: follows its bone, and turns to what it is looking at
    this.heed -= dt;
    const on = this.heed > 0 && awake ? 1 : 0, ks = 1 - Math.exp(-dt * 5);
    this.gx += (on * clamp(this.lookX, -1.1, 1.1) - this.gx) * ks; this.gy += (on * clamp(this.lookY, -0.4, 0.4) - this.gy) * ks;
    const head = turn(B[2], Q[3]).premultiply(chest);
    if (Math.abs(this.gx) + Math.abs(this.gy) > 0.004) head.multiply(T0.setFromEuler(E.set(this.gy * 0.75, this.gx * 0.75, 0, 'YXZ')));
    const neck = Q[4].copy(chest).slerp(head, 0.46), np = at(chest, cp, R.chest, R.neck, P[3]);
    this.put('neck', neck, np, R.neck);
    const hd = at(neck, np, R.neck, R.head, P[4]);
    this.put('head', head, hd, R.head, this.big);
    this.faceUp(head, hd, dt, awake, on);
    // arms
    for (const [i, a, s] of [[3, 'L', -1], [5, 'R', 1]] as const) {
      const up = turn(B[i], Q[5]).premultiply(chest), low = turn(B[i + 1], Q[6]).premultiply(up);
      const dir = V[0].copy(DOWN).applyQuaternion(up), rise = Math.acos(clamp(-(dir.x * V[1].set(0, 1, 0).applyQuaternion(chest).x + dir.y * V[1].y + dir.z * V[1].z), -1, 1));
      const cl = at(chest, cp, R.chest, R['clav' + a], P[5]), lift = 0.28 * step(0.7, 2.6, rise), cq = Q[7].copy(chest).multiply(T0.setFromAxisAngle(V[2].set(0, 0, 1), s * lift));
      this.put('clav' + a, cq, cl, R['clav' + a]);
      const sh = at(cq, cl, R['clav' + a], R['arm' + a], P[6]);
      const plain = this.held[a] ? HELD.copy(low) : null;
      up.multiply(this.q0['arm' + a]); low.multiply(this.q0['fore' + a]);
      this.put('delt' + a, T0.copy(chest).slerp(up, 0.55), sh, R['arm' + a]);
      this.put('arm' + a, up, sh, R['arm' + a]);
      const el = at(up, sh, R['arm' + a], R['fore' + a], P[7]);
      this.put('fore' + a, low, el, R['fore' + a]); this.put('twist' + a, low, el, R['fore' + a]);
      const wr = at(low, el, R['fore' + a], R['hand' + a], P[8]);
      this.put('hand' + a, low, wr, R['hand' + a]);
      if (plain) this.held[a]!.matrix.compose(V[6].set(0, -0.082, -0.022).applyQuaternion(plain).add(wr), plain, V[7].set(1, 1, 1));
      const fg = this.b.rest['fingers' + a] as unknown as number[], grip = R['grip' + a], fist = this.fist[i === 3 ? 0 : 1], sg = this.curl * (s > 0 ? -1 : 1);
      for (let k = 0; k < 5; k++) {
        const o = k * 18, one = V[3].set(fg[o], fg[o + 1], fg[o + 2]), two = V[4].set(fg[o + 9], fg[o + 10], fg[o + 11]), th = k === 4, u = clamp(fist + (th ? 0 : (k - 1.5) * 0.035));
        const q1 = Q[8].copy(low).multiply(T0.setFromAxisAngle(grip, sg * u * (th ? 0.55 : 1.12))), p1 = at(low, wr, R['hand' + a], one, P[9]);
        this.put((th ? 'thumb' : 'fist' + (k ? k + 1 : '')) + a, q1, p1, one);
        const p2 = at(q1, p1, one, two, P[10]), q2 = Q[9].copy(low).multiply(T0.setFromAxisAngle(grip, sg * u * (th ? 0.75 : 2.35)));
        this.put((th ? 'thumb2' : 'tips' + (k ? k + 1 : '')) + a, q2, p2, two);
      }
    }
    // legs: the foot that carries stays flat, the other one hangs from its shin and bends at the toes
    for (const [i, a] of [[7, 'L'], [9, 'R']] as const) {
      const th = turn(B[i], Q[5]).premultiply(hips), tp = at(hips, hp, R.hips, R['thigh' + a], P[5]);
      this.put('thigh' + a, th, tp, R['thigh' + a]);
      const sn = turn(B[i + 1], Q[6]).premultiply(th), kn = at(th, tp, R['thigh' + a], R['shin' + a], P[6]);
      this.put('shin' + a, sn, kn, R['shin' + a]);
      const an = at(sn, kn, R['shin' + a], R['foot' + a], P[7]), free = step(0.0, 0.2, an.y - 0.1);
      E.setFromQuaternion(sn, 'YXZ'); const pitch = E.x, flat = Q[8].setFromEuler(E.set(clamp(pitch * free, -1, 0.5), E.y, 0, 'YXZ'));
      if (an.y < 0.09) an.y = 0.09;
      this.put('foot' + a, flat, an, R['foot' + a]);
      const to = at(flat, an, R['foot' + a], R['toe' + a], P[8]);
      this.put('toe' + a, Q[9].copy(flat).slerp(T0.setFromEuler(E.set(0, E.y, 0, 'YXZ')), pitch < 0 && an.y < 0.3 ? 0.6 : 0), to, R['toe' + a]);
    }
  }

  private faceUp(head: THREE.Quaternion, hd: THREE.Vector3, dt: number, awake: boolean, on: number): void {
    const R = this.rest, u = this.big, inHead = (r: THREE.Vector3): THREE.Vector3 => P[9].copy(r).sub(R.head).multiplyScalar(u).applyQuaternion(head).add(hd);
    this.talk = Math.max(0, this.talk - dt); this.syl -= dt;
    if (this.syl <= 0) {
      const say = this.talk > 0 && awake, close = this.jawTo > 0.02 && Math.random() < 0.45;
      this.jawTo = say ? (close ? 0.006 : Math.random() < 0.08 ? 0 : 0.03 + 0.07 * Math.random()) : 0;
      this.syl = say ? 0.075 + Math.random() * 0.085 : 0.05;
    }
    this.jaw += (this.jawTo - this.jaw) * (1 - Math.exp(-dt * 21));
    this.put('jaw', Q[8].copy(head).multiply(T0.setFromAxisAngle(X, -this.jaw)), inHead(R.jaw), R.jaw, u);
    this.blink -= dt; this.blinkT += dt; this.dart -= dt;
    if (this.blink <= 0) { this.blinkT = 0; this.blink = Math.random() < 0.14 ? 0.3 : 1.8 + Math.random() * 4.4; }
    if (this.dart <= 0) { this.dart = 0.4 + Math.random() * 1.9; const k = on ? 0.3 : 1; this.dx = (Math.random() - 0.5) * 0.3 * k; this.dy = (Math.random() - 0.5) * 0.12 * k; }
    const ke = 1 - Math.exp(-dt * 36);
    this.ex += (clamp(this.dx + (on ? this.lookX - this.gx * 0.75 : 0), -0.5, 0.5) - this.ex) * ke; this.ey += (clamp(this.dy - (on ? 0 : 0.04) + (on ? this.lookY - this.gy * 0.75 : 0), -0.3, 0.3) - this.ey) * ke;
    const t = this.blinkT, sh = awake ? (t < 0.075 ? t / 0.075 : t < 0.11 ? 1 : Math.max(0, 1 - (t - 0.11) / 0.17)) : 1, c = sh * sh * (3 - 2 * sh);
    this.shut.value = c;
    const squint = 0.02 + 0.06 * (((this.spec.seed >>> 11) % 31) / 31);
    for (const a of ['L', 'R']) {
      const r = R['eye' + a], p = inHead(r);
      this.put('eye' + a, Q[8].copy(head).multiply(T0.setFromEuler(E.set(this.ey, this.ex, 0, 'YXZ'))), p, r, u);
      this.put('lid' + a, Q[8].copy(head).multiply(T0.setFromAxisAngle(X, -this.lidMax * (Math.max(c * 0.98, squint) + Math.max(0, -this.ey) * 0.4))), p, r, u);
    }
  }

  /** Out of the scene: give the small texture of the bones back (it is made again when needed). */
  sleep(): void { this.bones.dispose(); }

  dispose(): void {
    this.bones.dispose();
    for (const m of this.mats) m.dispose();
    if (--this.b.users <= 0) { for (const [k, v] of built) if (v === this.b) built.delete(k); for (const p of [this.b.skin, this.b.cloth, ...this.b.hair, ...this.b.gear]) p.geo.dispose(); }
  }
}
const Q = Array.from({ length: 10 }, () => new THREE.Quaternion()), P = Array.from({ length: 11 }, () => new THREE.Vector3()), V = Array.from({ length: 8 }, () => new THREE.Vector3()), T0 = new THREE.Quaternion(), HELD = new THREE.Quaternion(), E = new THREE.Euler();

// ---- loading --------------------------------------------------------------------------------------

let ready = false;
export const hasFolk = (): boolean => ready;

const M_WEAR = ['shirt', 'polo', 'jacket', 'suit', 'hoodie', 'chapan', 'ypxs', 'med'], F_WEAR = ['blouse', 'atlas', 'dress', 'jacket', 'suit'];
const M_HAIR = ['short', 'side', 'wavy', 'crop', 'receding'], F_HAIR = ['long', 'bun', 'bob', 'scarf', 'wavy', 'braids', 'layered', 'fringe'];

/** One named set of clothes, hair or hat for somebody special. */
export async function wantFolk(sex: 'm' | 'f', o: { wear?: string[]; hair?: string[]; gear?: string[]; beard?: string[] }, small = false): Promise<void> {
  small ||= !roomy();
  const h = small ? '-h' : '';
  await Promise.all([
    ...(o.wear ?? []).flatMap((n) => [wantPart(`wear-${sex}-${n}`), wantPic(`wear-${sex}-${n}`, false, `wear-${sex}-${n}${small && !/patrol|chapan|atlas/.test(n) ? h : ''}`), wantPic(`wear-${sex}-${n}-n`, false, `wear-${sex}-${n}-n${h}`)]),
    ...(o.hair ?? []).flatMap((n) => [wantPart(`hair-${sex}-${n}`), ...(/crop|bald|receding|pixie|scarf/.test(n) ? [wantPic(`hair-${sex}-${n}`, false)] : [])]),
    ...(o.gear ?? []).flatMap((n) => [wantPart(`gear-${sex}-${n}`), wantPic(`gear-${sex}-${n}`, false)]),
    ...(o.beard ?? []).map((n) => wantPart('beard-' + n)),
  ]);
}

const faces = (s: 'm' | 'f', which: string[]): Promise<unknown>[] => which.map((f) => wantPic(`face-${s}-${f}`, true, `face-${s}-${f}-s`));
/** Bring in what the first crowd needs: enough to make every passer-by a person. `few` (weak phones) takes smaller pictures. */
export async function loadFolk(few: boolean, onStep?: (k: number) => void): Promise<boolean> {
  if (ready) return true;
  // half-sized clothes on every phone: nobody can tell on such a screen, and they are a fifth to download
  const h = few || !roomy() ? '-h' : '', all: Promise<unknown>[] = [];
  for (const s of ['m', 'f'] as const) {
    all.push(wantPart('body-' + s), wantPic(`skin-${s}-young`, true, `skin-${s}-young${h}`), wantPic(`skin-${s}-young-n`, false, `skin-${s}-young-n${h}`), wantPic('strands-' + s, false, `strands-${s}${h}`));
    all.push(...faces(s, ['a', 'c', 'e']), wantPic(`face-${s}-young-n`, false, `face-${s}-young-n${h}`));
  }
  all.push(wantFolk('m', { wear: ['shirt', 'polo', 'jacket'], hair: ['short', 'crop'], gear: ['doppi', 'cap'], beard: ['moustache'] }, few));
  all.push(wantFolk('f', { wear: ['blouse', 'dress'], hair: ['long', 'bob', 'scarf'], gear: ['scarf'] }, few));
  let n = 0;
  for (const p of all) void p.then(() => onStep?.(++n / all.length));
  await Promise.all(all);
  ready = !!part('body-m') && !!part('body-f') && !!part('wear-m-shirt') && !!part('wear-f-blouse');
  return ready;
}
let rest: Promise<void> | null = null, complete = false;
/** Everybody's clothes, faces and hats are here. */
export const allFolk = (): boolean => complete;
/** The others, while the game is already being played: those with a part in the story and the police first. */
export function restOfFolk(few: boolean, all = true): Promise<void> {
  return (rest ??= (async () => {
    await loadFolk(few);
    const h = few || !roomy() ? '-h' : '', S = ['m', 'f'] as const;
    if (!few) await wantFolk('m', { wear: ['suit'], hair: ['receding', 'wavy'] });
    await Promise.all([wantFolk('m', { wear: ['ypxs'], hair: ['side'], gear: ['ypxcap', 'glasses'], beard: ['short', 'full'] }, few), wantFolk('f', { hair: few ? ['braids'] : ['wavy', 'braids'], gear: ['glasses'] }, few)]);
    await Promise.all(S.flatMap((s) => [...(few ? [] : faces(s, ['b', 'd'])), ...['middle', 'old'].map((a) => wantPic(`face-${s}-${a}-n`, false, `face-${s}-${a}-n${h}`))]));
    await Promise.all([wantFolk('m', { wear: ['chapan'] }, few), wantFolk('f', { wear: ['atlas'], gear: ['doppi'] }, few)]);
    await Promise.all([wantFolk('m', { wear: M_WEAR.filter((w) => !few || (w !== 'hoodie' && w !== 'suit')), hair: few ? [] : M_HAIR, gear: ['kepi'] }, few), wantFolk('f', few ? {} : { wear: F_WEAR, hair: all ? F_HAIR : F_HAIR.slice(0, 4) })]);
    complete = true;
  })());
}
export function disposeFolk(): void { rest = null; complete = false; for (const b of built.values()) for (const p of [b.skin, b.cloth, ...b.hair, ...b.gear]) p.geo.dispose(); built.clear(); dropParts(); ready = false; }
