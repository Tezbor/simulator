// People: one skinned mesh each (a body with a small skeleton), dressed the way a Tashkent street
// is dressed. The shapes are in peopleGeo.ts and the faces and fabrics in peopleAtlas.ts; this
// file is what the games use: looks, building a person, and moving one.
import * as THREE from 'three';
import { parcelBox } from './box';
import { Folk, hasFolk, type FolkExtras } from './folk';
import { MOVES, MOVE_HANDS } from './moves';
import { blobTexture } from './textures';
import { CHOPON_COUNT, FLORAL_COUNT, IKAT_COUNT, makePeopleAtlas } from './peopleAtlas';
import { BONE_PARENT, buildPersonGeometry, type Age, type Beard, type Build, type HairStyle, type Hat, type Outfit, type RigDef, type Spec } from './peopleGeo';

export type { Age, Beard, Build, HairStyle, Outfit } from './peopleGeo';

export interface PersonLook {
  /** the top: shirt, T-shirt, jacket or dress (the cloth under a vest; the shirt inside a chopon) */
  shirt: number;
  /** trousers, or the skirt */
  pants: number;
  skin: number;
  hair: number;
  hat?: Hat;
  hatColor?: number;
  female?: boolean;
  /** a sleeveless vest over the top, in this colour */
  vest?: number;
  /** what is worn; without it a man gets a shirt and trousers, a woman a long dress or skirt */
  outfit?: Outfit;
  age?: Age;
  build?: Build;
  /** metres, before any scale the game puts on the group */
  height?: number;
  sleeves?: 'short' | 'long';
  hairStyle?: HairStyle;
  beard?: Beard;
  beardColor?: number;
  /** which weave or print: ikat for 'atlas', stripes for 'chopon', flowers for 'dress', 1 = checks for 'shirt' */
  pattern?: number;
  shoes?: number;
  /** a reflective band round a vest */
  vestStripe?: number;
  /** more about the person, used only when the real people of the picture pack are there */
  real?: FolkExtras;
}

export type Pose = 'idle' | 'walk' | 'wave' | 'shake' | 'give' | 'punch' | 'angry' | 'fallen' | 'phone' | 'carry' | 'sit'
  /** a policeman's greeting, and his raised baton */
  | 'salute' | 'halt'
  /** at the wheel; on the heels at a low table; the same with food; on the back in bed; bent over a phone; at the kazan; arms folded; hands on the hips; a hand held out */
  | 'drive' | 'floor' | 'eat' | 'lie' | 'play' | 'stir' | 'fold' | 'hips' | 'ask' | 'cheer' | 'hurry' | 'flex'
  /** a car comes straight at him */
  | 'fright'
  /** on the back, hands on the blanket */
  | 'rest'
  /** the other fist, a foot, an arm drawn back and let go, down to the ground, fists up, a telephone held out to film with */
  | 'jab' | 'kick' | 'aim' | 'throw' | 'pick' | 'guard' | 'film'
  /** a wedding: the hand on the heart, open palms for good wishes, a meal at a table, a long horn, a frame drum */
  | 'heart' | 'bless' | 'omin' | 'dine' | 'horn' | 'drum'
  /** a parcel swung up to be thrown; both hands out for it; one of the moves of moves.ts */
  | 'heave' | 'catch' | 'dance'
  /** after a blow: the head flies back and he staggers; up again over one knee; bent, a hand on the side that hurts */
  | 'reel' | 'rise' | 'ache';
/** How long he takes to get up, s. */
export const RISE = 0.95;

interface Anim {
  cur: Float32Array;
  tgt: Float32Array;
  started: boolean;
  /** the pose of the last picture, and for how long, s */
  was?: Pose; pt?: number;
  t: number;
  thigh: number;
  shin: number;
  hipY: number;
  stride: number;
  stoop: number;
  seed: number;
}

export interface Person {
  group: THREE.Group;
  body: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  parcel: THREE.Mesh;
  phase: number;
  pose: Pose;
  look: PersonLook;
  /** the body, and its bones in the order of peopleGeo's HIPS … SHINR */
  mesh: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  /** triangles in the body */
  tris: number;
  anim: Anim;
  /** the body from the picture pack, when there is one: it can talk and look about */
  folk: Folk | null;
  /** something in the hand: then that is what is handed over, and not a parcel */
  full?: boolean;
  /** reaches out for a parcel that is still in somebody else's hands */
  empty?: boolean;
  /** 0–1: off the ground, in the middle of a jump */
  air?: number;
  /** what he dances (pose 'dance'), where in the music he is, in beats, and how fast it goes when nobody else counts */
  move?: string;
  beat?: number;
  bpm?: number;
}

// ---- looks ----------------------------------------------------------------------------------------

const SKINS = [0xe6bd98, 0xdcae86, 0xd2a078, 0xc8946a, 0xbb875f, 0xe9c6a2], FAIR = [0xe6bd98, 0xdcae86, 0xe0b48c, 0xe9c6a2];
const HAIRS = [0x17120f, 0x1c1512, 0x241a14, 0x2b1d12];
const GREYS = [0x9a9a98, 0xc9c9c5, 0x77777a, 0xe2e2de];
const SHIRTS = [0xf2f2ee, 0xbcd3ea, 0xd9dcdf, 0x2d4a7a, 0xd8c9a8, 0xe6c6c9, 0x8fa9c4, 0xf2f2ee];
const TEES = [0x2f5fa8, 0xc23b3b, 0x3a6b4a, 0xe9e9e4, 0x1f2226, 0xd9a441, 0x6d7b8c, 0x2f8f9d, 0xe07b39, 0x7a1420];
const PANTS = [0x23262b, 0x2c3a52, 0x4a4036, 0x1b1c1f, 0x5b6068];
const JEANS = [0x3b5a82, 0x2c4468, 0x4f6f96, 0x23262b];
const SUITS = [0x1f2a44, 0x2b2d33, 0x3a3f4a, 0x4a4640];
const JACKETS = [0x2b2d33, 0x3a4a3a, 0x5a3a2a, 0x2c3a52, 0x6a6f78, 0x7a1420];
const DRESS = [0xb23a48, 0x2f6f73, 0x6a3d8f, 0xd08a2e, 0x2c4f8a, 0x8a2f5c, 0x3d7a4a];
const MODEST = [0x4a5a78, 0x6b5a6e, 0x7a6a58, 0x3f5f5a, 0x8a8f9a, 0x2b2d33, 0x7a2f45];
const BLOUSES = [0xf2ede4, 0xe7b9c2, 0xbcd3ea, 0xf2e2b0, 0xd9d2e9, 0xf2f2ee];
const SCARVES = [0xf2ede4, 0xd8c7a8, 0x9db4c9, 0xe7b9c2, 0xc8303a, 0x2f6f73, 0xe6b422, 0xf2ede4];
const HIJABS = [0xf2ede4, 0xd8c7a8, 0x8a8f9a, 0x2b2d33, 0x6b5a6e, 0xbcc8d6, 0xc9a9a0];
const SHOES = [0x1b1c1f, 0x1b1c1f, 0x4a3526, 0xe9e7e0];

/**
 * Somebody you might pass on a Tashkent pavement: mostly modern clothes, many women in bright
 * atlas dresses and headscarves, some men in a do‘ppi, a few elders in a chopon.
 */
export function randomLook(rnd: () => number, want: { female?: boolean; age?: Age } = {}): PersonLook {
  const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
  const female = want.female ?? rnd() < 0.47;
  const ar = rnd();
  const age: Age = want.age ?? (ar < 0.1 ? 'child' : ar < 0.26 ? 'elder' : 'adult');
  const br = rnd();
  const build: Build = age === 'child' ? 'medium' : br < 0.3 ? 'slim' : br < (age === 'elder' ? 0.65 : 0.8) ? 'medium' : 'heavy';
  const skin = pick(female ? FAIR : SKINS);
  const hair = age === 'elder' ? pick(GREYS) : pick(HAIRS);
  const base = age === 'child' ? 1.18 + rnd() * 0.2 : (female ? 1.56 : 1.67) + rnd() * 0.14 - (age === 'elder' ? 0.04 : 0);
  const l: PersonLook = { shirt: 0xf2f2ee, pants: pick(PANTS), skin, hair, hat: 'none', female, age, build, height: base, shoes: pick(SHOES) };
  const r = rnd();
  if (female) {
    if (age === 'child') {
      l.hairStyle = 'braids';
      if (r < 0.45) { l.outfit = 'skirt'; l.shirt = 0xf4f4f0; l.pants = 0x1f2a44; l.shoes = 0xe9e7e0; }
      else if (r < 0.72) { l.outfit = 'atlas'; l.pattern = Math.floor(rnd() * IKAT_COUNT); if (rnd() < 0.35) l.hat = 'doppi'; }
      else { l.outfit = 'tshirt'; l.shirt = pick(TEES); l.pants = pick(JEANS); }
      return l;
    }
    if (age === 'elder') {
      l.hairStyle = 'bun';
      if (r < 0.38) { l.outfit = 'atlas'; l.pattern = Math.floor(rnd() * IKAT_COUNT); }
      else if (r < 0.8) { l.outfit = 'dress'; l.pattern = Math.floor(rnd() * FLORAL_COUNT); }
      else { l.outfit = 'dress'; l.shirt = l.pants = pick(MODEST); }
      const h = rnd();
      l.hat = h < 0.55 ? 'scarf' : h < 0.93 ? 'hijab' : 'none';
      l.hatColor = h < 0.55 ? pick(SCARVES) : 0xf2ede4;
      return l;
    }
    l.hairStyle = rnd() < 0.6 ? 'long' : 'bun';
    if (r < 0.28) {
      l.outfit = 'atlas'; l.pattern = Math.floor(rnd() * IKAT_COUNT);
      if (rnd() < 0.55) { l.hat = 'scarf'; l.hatColor = pick(SCARVES); l.hairStyle = 'bun'; }
    } else if (r < 0.42) {
      l.outfit = 'dress';
      if (rnd() < 0.6) l.pattern = Math.floor(rnd() * FLORAL_COUNT); else l.shirt = l.pants = pick(DRESS);
      if (rnd() < 0.4) { l.hat = 'scarf'; l.hatColor = pick(SCARVES); l.hairStyle = 'bun'; }
    } else if (r < 0.54) {
      l.outfit = 'dress'; l.shirt = l.pants = pick(MODEST); l.hat = 'hijab'; l.hatColor = pick(HIJABS);
    } else if (r < 0.68) {
      l.outfit = 'skirt'; l.shirt = pick(BLOUSES); l.pants = pick([0x23262b, 0x2c3a52, 0x4a2a3a, 0x3a3f4a, 0x6a5a48]);
      if (rnd() < 0.15) { l.hat = 'scarf'; l.hatColor = pick(SCARVES); l.hairStyle = 'bun'; }
    } else if (r < 0.92) {
      l.outfit = rnd() < 0.55 ? 'tshirt' : 'shirt'; l.shirt = l.outfit === 'tshirt' ? pick(TEES) : pick(BLOUSES); l.pants = rnd() < 0.6 ? pick(JEANS) : pick(PANTS);
      l.shoes = rnd() < 0.5 ? 0xe9e7e0 : l.shoes;
    } else {
      l.outfit = 'suit'; l.shirt = pick(SUITS); l.pants = l.shirt; l.hairStyle = 'bun';
    }
    return l;
  }
  if (age === 'child') {
    if (r < 0.5) { l.outfit = 'school'; l.shirt = 0xf4f4f0; l.pants = 0x1f2a44; }
    else if (r < 0.9) { l.outfit = 'tshirt'; l.shirt = pick(TEES); l.pants = pick(JEANS); l.shoes = 0xe9e7e0; if (rnd() < 0.25) { l.hat = 'cap'; l.hatColor = pick(TEES); } }
    else { l.outfit = 'shirt'; l.shirt = 0xf4f4f0; l.hat = 'doppi'; }
    return l;
  }
  if (age === 'elder') {
    l.hairStyle = rnd() < 0.4 ? 'balding' : 'short';
    l.beardColor = pick([0xe2e2de, 0xc9c9c5, 0xf0f0ec]);
    if (r < 0.36) { l.outfit = 'chopon'; l.pattern = Math.floor(rnd() * CHOPON_COUNT); l.hat = 'doppi'; l.beard = rnd() < 0.75 ? 'full' : 'short'; l.pants = pick([0x23262b, 0x1b1c1f, 0x2c3a52]); l.shoes = 0x1b1c1f; }
    else if (r < 0.72) { l.outfit = 'shirt'; l.shirt = pick(SHIRTS); l.sleeves = rnd() < 0.5 ? 'short' : 'long'; l.hat = rnd() < 0.7 ? 'doppi' : 'none'; l.beard = pick<Beard>(['none', 'short', 'full', 'short']); }
    else if (r < 0.9) { l.outfit = 'suit'; l.shirt = pick(SUITS); l.pants = l.shirt; l.hat = rnd() < 0.6 ? 'doppi' : 'none'; l.beard = pick<Beard>(['none', 'short']); l.pattern = Math.floor(rnd() * 2); }
    else { l.outfit = 'jacket'; l.shirt = pick(JACKETS); l.hat = rnd() < 0.5 ? 'cap' : 'none'; l.hatColor = 0x2b2f36; }
    return l;
  }
  l.beard = pick<Beard>(['none', 'none', 'none', 'moustache', 'short']);
  if (r < 0.32) {
    l.outfit = 'tshirt'; l.shirt = pick(TEES); l.pants = rnd() < 0.7 ? pick(JEANS) : pick(PANTS);
    if (rnd() < 0.2) { l.hat = 'cap'; l.hatColor = pick([0x2b2f36, 0x1f2a44, 0x7a1420, 0xe9e9e4]); }
    if (rnd() < 0.5) l.shoes = 0xe9e7e0;
  } else if (r < 0.64) {
    l.outfit = 'shirt'; l.shirt = pick(SHIRTS); l.sleeves = rnd() < 0.5 ? 'short' : 'long';
    if (rnd() < 0.18) { l.pattern = 1; l.shirt = pick([0x8fa9c4, 0xc97a6a, 0x8aa67a, 0xd8c9a8]); }
    if (rnd() < 0.24) l.hat = 'doppi';
  } else if (r < 0.76) {
    l.outfit = 'jacket'; l.shirt = pick(JACKETS); l.pants = pick(JEANS);
    if (rnd() < 0.15) { l.hat = 'cap'; l.hatColor = 0x2b2f36; }
  } else if (r < 0.9) {
    l.outfit = 'suit'; l.shirt = pick(SUITS); l.pants = l.shirt; l.pattern = Math.floor(rnd() * 2);
    if (rnd() < 0.12) l.hat = 'doppi';
  } else if (r < 0.95) {
    l.outfit = 'chopon'; l.pattern = Math.floor(rnd() * CHOPON_COUNT); l.hat = 'doppi';
  } else {
    l.outfit = 'tshirt'; l.shirt = pick(TEES); l.pants = pick(PANTS); l.sleeves = 'long';
  }
  return l;
}

// The courier: a vest in the service's colour with a pale band across it, and a cap, so the
// player knows his own back in a crowd. No logo.
export const COURIER_LOOK: PersonLook = { shirt: 0xe4e8ee, pants: 0x2a3550, skin: 0xd6a47a, hair: 0x17120f, hat: 'cap', hatColor: 0x2a3550, outfit: 'tshirt', sleeves: 'short', vest: 0x3d7ab8, vestStripe: 0xe8edf2, shoes: 0x23262b, real: { years: 24, face: 2, smile: 1.1 } };
/** The vest and the cap of the company whose mark is on the car. */
export const COURIER_FARGO_LOOK: PersonLook = { shirt: 0x2a2624, pants: 0x17130f, skin: 0xd6a47a, hair: 0x17120f, hat: 'cap', hatColor: 0xed1f2b, outfit: 'tshirt', sleeves: 'long', vest: 0xed1f2b, vestStripe: 0xf2f2ee, shoes: 0x17130f, real: { years: 24, face: 2, smile: 1.1 } };
export const VEST: Record<'fargo' | 'tezbor' | 'tezride', PersonLook> = {
  fargo: COURIER_FARGO_LOOK,
  tezbor: { ...COURIER_FARGO_LOOK, vest: 0x46a339, hatColor: 0x46a339 },
  tezride: { ...COURIER_FARGO_LOOK, vest: 0x0c63e0, hatColor: 0x0c63e0 },
};
export const POLICE_LOOK: PersonLook = { shirt: 0xa9cbe8, pants: 0x1d2c4a, skin: 0xd6a47a, hair: 0x17120f, hat: 'police', hatColor: 0x1d2c4a, outfit: 'shirt', sleeves: 'short', beard: 'moustache', shoes: 0x15161a };
export const MEDIC_LOOK: PersonLook = { shirt: 0xf5f5f5, pants: 0x3f7fb5, skin: 0xe2b48c, hair: 0x17120f, hat: 'none', outfit: 'coat', shoes: 0xe9e7e0 };
export const FIREMAN_LOOK: PersonLook = { shirt: 0x3a3320, pants: 0x3a3320, skin: 0xd6a47a, hair: 0x17120f, hat: 'helmet', hatColor: 0xc7201f, outfit: 'jacket', vest: 0xf2c318, vestStripe: 0xd9dde0, shoes: 0x15161a };

const HAT_COLOR: Record<Hat, number> = { doppi: 0x1b1c1f, cap: 0x2b2f36, scarf: 0xf2ede4, hijab: 0xf2ede4, police: 0x1d2c4a, helmet: 0xc7201f, none: 0 };

/** Fill in everything a look leaves open, and mend one that contradicts itself. */
function resolve(l: PersonLook): Spec {
  const female = !!l.female;
  const age = l.age ?? 'adult';
  const h = ((l.shirt * 31 + l.pants * 17 + l.skin) >>> 0) % 997;
  let outfit: Outfit = l.outfit ?? (female ? (l.shirt === l.pants ? 'dress' : 'skirt') : 'shirt');
  if (!female && (outfit === 'dress' || outfit === 'atlas' || outfit === 'skirt')) outfit = h % 2 ? 'shirt' : 'tshirt';
  if (female && outfit === 'chopon') outfit = 'atlas';
  if (female && outfit === 'school') outfit = 'skirt';
  if (l.vest !== undefined && outfit !== 'tshirt' && outfit !== 'jacket') outfit = 'tshirt';
  let hat: Hat = l.hat ?? 'none';
  if (!female && (hat === 'scarf' || hat === 'hijab')) hat = 'none';
  let hairStyle: HairStyle = l.hairStyle ?? (female ? (age === 'child' ? 'braids' : age === 'elder' ? 'bun' : 'long') : 'short');
  if (!female && (hairStyle === 'long' || hairStyle === 'bun' || hairStyle === 'braids')) hairStyle = 'short';
  if (female && (hairStyle === 'bald' || hairStyle === 'balding')) hairStyle = 'bun';
  const beard: Beard = female || age === 'child' ? 'none' : l.beard ?? 'none';
  const pattern = l.pattern ?? (outfit === 'atlas' || outfit === 'chopon' ? h % 5 : -1);
  return {
    female, age, build: l.build ?? 'medium', outfit,
    sleeves: l.sleeves ?? (outfit === 'tshirt' && l.vest === undefined ? 'short' : outfit === 'school' ? 'short' : 'long'),
    shirt: l.shirt, pants: l.pants, skin: l.skin, hair: l.hair, shoes: l.shoes ?? 0x1b1c1f,
    hat, hatColor: l.hatColor ?? HAT_COLOR[hat], hairStyle, beard, beardColor: l.beardColor ?? l.hair,
    pattern, vest: l.vest ?? null, vestStripe: l.vestStripe ?? null,
  };
}

// ---- building ---------------------------------------------------------------------------------------

interface Entry { geo: THREE.BufferGeometry; rig: RigDef; tris: number; inv: THREE.Matrix4[]; long: boolean }

let mat: THREE.MeshStandardMaterial | null = null;

let shadowMat: THREE.MeshBasicMaterial | null = null;
let shadowGeo: THREE.BufferGeometry | null = null;

const cache = new Map<string, Entry>();
const skeletons = new Set<THREE.Skeleton>();
const BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
const IDENT = new THREE.Matrix4();

const N = 27;
const BRX = 0, BY = 1, HRY = 2, HRZ = 3, CRX = 4, CRY = 5, CRZ = 6, NRX = 7, NRY = 8;
const ALX = 9, ALY = 10, ALZ = 11, FLX = 12, FLZ = 13, ARX = 14, ARY = 15, ARZ = 16, FRX = 17, FRZ = 18;
const LLX = 19, LLZ = 20, SLX = 21, LRX = 22, LRZ = 23, SRX = 24, PY = 25, PZ = 26;

/** What fits into two arms: width, height, depth. */
const PARCEL = [0.4, 0.28, 0.3] as const;

export function buildPerson(look: PersonLook): Person {
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: makePeopleAtlas(), roughness: 0.85 });

    shadowMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.7 });
    shadowGeo = new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2);

  }
  if (hasFolk()) return realPerson(look);
  const sp = resolve(look);
  const key = JSON.stringify(sp);
  let e = cache.get(key);
  if (!e) {
    const b = buildPersonGeometry(sp);
    const o = sp.outfit;
    e = { ...b, inv: b.rig.joints.map((j) => new THREE.Matrix4().makeTranslation(-j[0], -j[1], -j[2])), long: o === 'dress' || o === 'atlas' || o === 'skirt' || o === 'chopon' || o === 'coat' };
    cache.set(key, e);
  }
  const J = e.rig.joints;
  const bones = J.map(() => new THREE.Bone());
  for (let i = 0; i < bones.length; i++) {
    const p = BONE_PARENT[i];
    if (p < 0) bones[i].position.set(J[i][0], J[i][1], J[i][2]);
    else { bones[i].position.set(J[i][0] - J[p][0], J[i][1] - J[p][1], J[i][2] - J[p][2]); bones[p].add(bones[i]); }
  }
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const mesh = new THREE.SkinnedMesh(e.geo, mat);
  const skeleton = new THREE.Skeleton(bones, e.inv);
  body.add(bones[0], mesh);
  mesh.bind(skeleton, IDENT);
  mesh.boundingSphere = BOUNDS;
  const child = sp.age === 'child';
  const want = look.height ?? (child ? 1.3 : (sp.female ? 1.63 : 1.74) - (sp.age === 'elder' ? 0.05 : 0));
  body.scale.setScalar(want / e.rig.height);

  const parcel = parcelBox(...PARCEL);
  parcel.position.set(0, -0.01, 0.36);
  parcel.visible = false;
  bones[1].add(parcel);
  const sh = new THREE.Mesh(shadowGeo!, shadowMat!);
  sh.position.y = 0.02;
  sh.renderOrder = 1;
  group.add(sh);
  const anim: Anim = {
    cur: new Float32Array(N), tgt: new Float32Array(N), started: false, t: Math.random() * 20,
    thigh: e.rig.thigh, shin: e.rig.shin, hipY: J[0][1], stride: e.long ? 0.72 : 1, stoop: sp.age === 'elder' ? 1 : 0, seed: Math.random() * 6,
  };
  const p: Person = { group, body, legL: bones[7], legR: bones[9], armL: bones[3], armR: bones[5], parcel, phase: Math.random() * 6, pose: 'idle', look, mesh, bones, tris: e.tris, anim, folk: null };
  // a person nobody animates still takes the pose they were given, the first time they are drawn
  mesh.onBeforeRender = () => {
    if (!anim.started) { animatePerson(p, 0); group.updateMatrixWorld(true); skeleton.update(); }
  };
  // the skeleton keeps a small texture on the graphics card: let it go with the person
  group.addEventListener('removed', () => { skeleton.dispose(); skeletons.delete(skeleton); });
  group.addEventListener('added', () => skeletons.add(skeleton));
  return p;
}

/** Joints of the pack's body, in the order of BONE_PARENT, looking along +z. */
const REAL_J: [number, number, number][] = [[0, 0.95, 0], [0, 1.22, 0], [0, 1.45, 0], [0.16, 1.41, 0], [0.16, 1.1, 0], [-0.16, 1.41, 0], [-0.16, 1.1, 0], [0.1, 0.95, 0], [0.1, 0.515, 0], [-0.1, 0.95, 0], [-0.1, 0.515, 0]];
const LONG = /^(atlas|dress|chapan)$/;

function realPerson(look: PersonLook): Person {
  const folk = new Folk(look), J = REAL_J, bones = J.map(() => new THREE.Bone());
  bones.forEach((b, i) => {
    const p = BONE_PARENT[i], o = p < 0 ? [0, 0, 0] : J[p];
    b.position.set(J[i][0] - o[0], J[i][1] - o[1], J[i][2] - o[2]);
    if (p >= 0) bones[p].add(b);
  });
  const group = new THREE.Group(), body = new THREE.Group(), child = look.age === 'child';
  group.add(body); body.add(bones[0], folk.group);
  if (child) folk.big = 1.2;
  body.scale.setScalar((look.height ?? (child ? 1.3 : (look.female ? 1.63 : 1.75) - (look.age === 'elder' ? 0.04 : 0))) / (folk.tall + (child ? 0.05 : 0)));
  const parcel = parcelBox(...PARCEL);
  parcel.position.set(0, -0.01, 0.36); parcel.visible = false;
  bones[1].add(parcel);
  const sh = new THREE.Mesh(shadowGeo!, shadowMat!);
  sh.position.y = 0.02; sh.renderOrder = 1;
  group.add(sh);
  const anim: Anim = { cur: new Float32Array(N), tgt: new Float32Array(N), started: false, t: Math.random() * 20, thigh: folk.thigh, shin: folk.shin, hipY: folk.hipY, stride: LONG.test(folk.spec.wear) ? 0.72 : 1, stoop: look.age === 'elder' ? 1 : 0, seed: Math.random() * 6 };
  const p: Person = { group, body, legL: bones[7], legR: bones[9], armL: bones[3], armR: bones[5], parcel, phase: Math.random() * 6, pose: 'idle', look, mesh: folk.meshes[0], bones, tris: 0, anim, folk };
  group.addEventListener('removed', () => folk.sleep());
  animatePerson(p, 0);
  return p;
}

/** Hands of the real people: how far they are closed in each pose, left and right. */
const FIST: Partial<Record<Pose, [number, number]>> = { punch: [0.95, 1], jab: [1, 0.95], guard: [1, 1], kick: [0.8, 0.8], aim: [0.5, 0.75], throw: [0.4, 0.1], pick: [0.3, 0.4], film: [0.5, 0.6], salute: [0.24, 0.02], halt: [0.24, 0.8], drive: [0.75, 0.75], eat: [0.3, 0.5], play: [0.5, 0.5], stir: [0.8, 0.85], fold: [0.35, 0.35], hips: [0.5, 0.5], ask: [0.12, 0.04], cheer: [0.8, 0.8], flex: [0.95, 0.95], hurry: [0.4, 0.4], phone: [0.22, 0.62], angry: [0.1, 0.1], carry: [0.42, 0.42], give: [0.36, 0.36], shake: [0.2, 0.4], wave: [0.2, 0.02], walk: [0.3, 0.3], sit: [0.3, 0.3], heart: [0.25, 0.05], bless: [0.08, 0.08], dine: [0.3, 0.5], horn: [0.72, 0.72], drum: [0.62, 0.1] };

/** The bottom rests on something, so the legs do not lift the body. */
const SITS = new Set<Pose>(['drive', 'floor', 'eat', 'play']);

/** Blows are quick; everything else flows. */
const QUICK = new Set<Pose>(['punch', 'jab', 'kick', 'aim', 'throw', 'dance', 'reel', 'fallen']);

const sm = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Advance a person's animation. `speed` is walking speed in m/s. */
export function animatePerson(p: Person, dt: number, speed = 0): void {
  const a = p.anim;
  const T = a.tgt;
  T.fill(0);
  const pose = p.pose === 'idle' && speed > 0.2 ? 'walk' : p.pose;
  const moving = (pose === 'walk' || pose === 'carry' || pose === 'phone' || pose === 'guard' || pose === 'film') && speed > 0.2;
  const sc = p.body.scale.y;
  const run = sm(2.1, 3.2, speed), fast = sm(3.6, 6, speed);
  const A = Math.max(0.3, Math.min(0.62 + 0.26 * fast, 0.25 + 0.15 * speed)) * a.stride;
  if (moving || (pose === 'hurry' && speed > 0.2)) p.phase += dt * ((Math.PI / 2) * speed) / ((a.thigh + a.shin + 0.08) * sc * Math.sin(A)) * (1 - 0.15 * run);
  else p.phase += dt * 4;
  a.t += dt;
  a.pt = a.was === pose ? (a.pt ?? 0) + dt : 0; a.was = pose;
  const since = a.pt;
  const ph = p.phase;
  const s = Math.sin(ph), c = Math.cos(ph);
  let spin = 0;
  // at rest: arms a little off the body, elbows not locked
  // (the pack's bodies are made with the arms further out)
  const off = p.folk ? 0.19 : 0.07;
  T[ALZ] = off; T[ARZ] = -off; T[FLX] = -0.14; T[FRX] = -0.14;
  if (p.folk) { T[FLZ] = -0.09; T[FRZ] = 0.09; T[ALX] = 0.05; T[ARX] = 0.05; T[FLX] = T[FRX] = -0.2; }
  T[CRX] = 0.02 + a.stoop * 0.13;
  T[NRX] = -a.stoop * 0.07;
  T[PY] = -0.01; T[PZ] = 0.36;
  if (moving) {
    const fl = Math.max(0, -c), fr = Math.max(0, c);
    T[LLX] = A * s - (0.16 + 0.22 * run) * fl;
    T[LRX] = -A * s - (0.16 + 0.22 * run) * fr;
    T[SLX] = 0.1 + (0.8 + 0.6 * run) * Math.pow(fl, 1.2);
    T[SRX] = 0.1 + (0.8 + 0.6 * run) * Math.pow(fr, 1.2);
    T[HRY] = 0.07 * s;
    T[HRZ] = 0.025 * c;
    T[CRX] += 0.02 + 0.13 * run + 0.12 * fast;
    T[NRX] -= 0.08 * run + 0.08 * fast;
    if (pose === 'walk') {
      const As = (0.4 + 0.3 * run + 0.25 * fast) * (0.6 + 0.4 * a.stride);
      T[ALX] = -As * s; T[ARX] = As * s;
      T[FLX] = -(0.2 + 1.15 * run) - 0.28 * Math.max(0, s);
      T[FRX] = -(0.2 + 1.15 * run) - 0.28 * Math.max(0, -s);
      T[CRY] = -0.13 * s;
      T[NRY] = 0.06 * s;
    }
  }
  switch (pose) {
    case 'walk':
      break;
    case 'carry':
      T[ALX] = -0.3; T[ARX] = -0.3; T[FLX] = -1.25; T[FRX] = -1.25; T[ALZ] = 0.02; T[ARZ] = -0.02;
      break;
    case 'give':
      T[ARX] = -0.95; T[FRX] = -0.45; T[ARZ] = 0; T[BRX] = 0.05; T[CRX] += 0.04;
      if (!p.full) { T[ALX] = -0.95; T[FLX] = -0.45; T[ALZ] = 0; }
      T[PY] = 0.04; T[PZ] = 0.5;
      break;
    case 'wave':
      T[ARZ] = -2.0; T[ARX] = -0.25; T[FRX] = -0.1; T[FRZ] = -0.75 + Math.sin(ph * 2.2) * 0.38; T[NRY] = -0.12; T[CRZ] = 0.03;
      break;
    case 'shake':
      T[ARX] = -0.8; T[ARZ] = 0.22; T[FRX] = -0.7 + Math.sin(ph * 3) * 0.1; T[BRX] = 0.05; T[CRX] += 0.05; T[NRX] += 0.06;
      break;
    case 'punch':
      T[ARX] = -1.5; T[ARZ] = 0.12; T[FRX] = -0.08; T[ALX] = -0.6; T[FLX] = -1.7; T[CRY] = 0.4; T[HRY] = 0.12; T[BRX] = 0.14;
      T[LLX] = -0.34; T[SLX] = 0.3; T[LRX] = 0.3; T[SRX] = 0.2;
      break;
    case 'jab':
      T[ALX] = -1.5; T[ALZ] = -0.12; T[FLX] = -0.08; T[ARX] = -0.6; T[FRX] = -1.7; T[CRY] = -0.4; T[HRY] = -0.12; T[BRX] = 0.14;
      T[LRX] = -0.34; T[SRX] = 0.3; T[LLX] = 0.3; T[SLX] = 0.2;
      break;
    case 'kick':
      T[LRX] = -1.3; T[SRX] = 0.12; T[LLX] = 0.12; T[SLX] = 0.24; T[BRX] = -0.16; T[HRY] = -0.2;
      if (p.parcel.visible) { T[ALX] = T[ARX] = -0.3; T[FLX] = T[FRX] = -1.25; T[ALZ] = 0.02; T[ARZ] = -0.02; } else { T[ALX] = -0.8; T[ALZ] = 0.5; T[FLX] = -0.9; T[ARX] = 0.5; T[ARZ] = -0.6; T[FRX] = -0.6; }
      break;
    case 'aim':
      T[ARX] = -2.7; T[ARZ] = -0.3; T[FRX] = -1.35; T[ALX] = -0.9; T[ALZ] = 0.1; T[FLX] = -0.3; T[CRX] = -0.14; T[CRY] = 0.35; T[LLX] = -0.3; T[SLX] = 0.24; T[LRX] = 0.22; T[SRX] = 0.2;
      break;
    case 'throw':
      T[ARX] = -1.05; T[ARZ] = 0.16; T[FRX] = -0.05; T[ALX] = 0.35; T[FLX] = -0.7; T[ALZ] = 0.2; T[CRX] = 0.26; T[CRY] = 0.3; T[BRX] = 0.12; T[LLX] = -0.42; T[SLX] = 0.4; T[LRX] = 0.34; T[SRX] = 0.24;
      break;
    case 'heave': {
      // with both arms, up from the knees
      const k = Math.sin(a.t * 3.1);
      T[ALX] = T[ARX] = -0.62 - 0.1 * k; T[FLX] = T[FRX] = -1.02 + 0.1 * k; T[ALZ] = 0.02; T[ARZ] = -0.02; T[CRX] = -0.08 + 0.04 * k; T[LLX] = -0.42; T[SLX] = 0.5; T[LRX] = 0.12; T[SRX] = 0.3; T[PY] = 0.1 + 0.03 * k; T[PZ] = 0.44;
      break;
    }
    case 'catch': {
      const k = Math.sin(a.t * 4.2 + a.seed) * 0.07;
      T[ALX] = -1.34 + k; T[ARX] = -1.34 - k; T[ALZ] = 0.2; T[ARZ] = -0.2; T[FLX] = T[FRX] = -0.62; T[FLZ] = -0.12; T[FRZ] = 0.12; T[CRX] = 0.08; T[NRX] = -0.16; T[LLX] = -0.36; T[SLX] = 0.62; T[LRX] = -0.2; T[SRX] = 0.62; T[LLZ] = 0.12; T[LRZ] = -0.12;
      T[HRZ] = k * 0.4;
      break;
    }
    case 'dance':
      p.beat = (p.beat ?? 0) + (dt * (p.bpm ?? 104)) / 60;
      spin = MOVES[p.move ?? 'davra']?.(T, p.beat) ?? 0;
      break;
    case 'pick':
      T[CRX] = 0.72; T[BRX] = 0.42; T[LLX] = -1.25; T[SLX] = 1.5; T[LRX] = -0.75; T[SRX] = 1.55; T[ARX] = -1.15; T[FRX] = -0.1; T[ALX] = -0.7; T[FLX] = -1.1; T[NRX] = -0.2;
      break;
    case 'guard':
      T[ALX] = -0.92; T[ARX] = -0.8; T[FLX] = -1.95; T[FRX] = -2.0; T[ALZ] = -0.05; T[ARZ] = 0.05; T[CRX] += 0.1; T[NRX] += 0.05; T[CRY] = 0.16 + Math.sin(ph * 1.6) * 0.06;
      if (!moving) { T[LLX] = -0.3; T[SLX] = 0.34; T[LRX] = 0.12; T[SRX] = 0.3; T[BY] = Math.abs(Math.sin(ph * 1.6)) * 0.03; }
      break;
    case 'film':
      // "This goes on Telegram!"
      T[ARX] = -1.12; T[ARZ] = 0.12; T[FRX] = -0.72; T[FRZ] = 0.1; T[ALX] = -0.95; T[ALZ] = -0.08; T[FLX] = -1.0; T[FLZ] = -0.3; T[NRX] += 0.03; T[CRY] = Math.sin(a.t * 0.9 + a.seed) * 0.08;
      break;
    case 'angry': {
      const k = Math.sin(ph * 3);
      T[ALX] = -1.0 + 0.3 * k; T[ARX] = -1.0 - 0.3 * k; T[ALZ] = 0.45; T[ARZ] = -0.45; T[FLX] = -1.5 - 0.2 * k; T[FRX] = -1.5 + 0.2 * k;
      T[BRX] = 0.08; T[NRY] = 0.14 * Math.sin(ph * 2); T[NRX] += 0.05;
      break;
    }
    case 'phone':
      // the palm at the ear
      T[ARX] = -1.32; T[ARZ] = -0.02; T[FRX] = -2.46; T[FRZ] = 0.13; T[NRY] = -0.1; T[NRX] += 0.04;
      T[ALX] = Math.sin(a.t * 0.4) * 0.04;
      break;
    case 'sit':
      T[LLX] = -1.5; T[LRX] = -1.5; T[SLX] = 1.5; T[SRX] = 1.5; T[ALX] = -0.4; T[ARX] = -0.4; T[FLX] = -0.9; T[FRX] = -0.9;
      break;
    case 'dine': {
      // from the dish to the mouth, now and then a word to the neighbour
      const k = sm(-0.2, 0.7, Math.sin(a.t * 1.5 + a.seed));
      T[LLX] = -1.5; T[LRX] = -1.5; T[SLX] = 1.5; T[SRX] = 1.5; T[ALX] = -0.72; T[ALZ] = 0.16; T[FLX] = -0.82; T[FLZ] = -0.3; T[ARX] = -0.7 - 0.34 * k; T[FRX] = -0.75 - 1.45 * k; T[ARZ] = -0.14;
      T[CRX] += 0.12 * (1 - k); T[NRX] += 0.14 * (1 - k); T[NRY] = Math.sin(a.t * 0.5 + a.seed) * 0.3;
      break;
    }
    case 'heart': {
      // the hand on the heart and a small bow, over and over: "Keling, keling!"
      const k = sm(0, 0.9, Math.sin(a.t * 1.15 + a.seed));
      T[ARX] = 0.1; T[ARY] = 0.26; T[ARZ] = -0.14; T[FRX] = -2.2; T[FRZ] = 0.86; T[ALX] = -0.05; T[CRX] += 0.05 + 0.2 * k; T[NRX] += 0.1 * k; T[BRX] = 0.03 * k;
      break;
    }
    case 'bless':
      // at the table, after the meal
      T[LLX] = T[LRX] = -1.5; T[SLX] = T[SRX] = 1.5; T[ALX] = T[ARX] = -0.55; T[ALZ] = 0.06; T[ARZ] = -0.06; T[FLX] = T[FRX] = -1.7; T[FLZ] = -0.14; T[FRZ] = 0.14; T[NRX] += 0.14; T[CRX] += 0.03;
      break;
    case 'omin':
      // the same, standing: both hands open before the chest
      T[ALX] = T[ARX] = -0.5; T[ALZ] = 0.05; T[ARZ] = -0.05; T[FLX] = T[FRX] = -1.72; T[FLZ] = -0.16; T[FRZ] = 0.16; T[NRX] += 0.16; T[CRX] += 0.05;
      break;
    case 'horn': {
      // two metres of brass pointed at the sky, swung from side to side
      const k = Math.sin(a.t * 0.9 + a.seed);
      T[ALX] = -1.86; T[ALZ] = -0.14; T[FLX] = -0.4; T[ARX] = -1.42; T[ARZ] = 0.12; T[FRX] = -1.36; T[CRX] = -0.12; T[NRX] = -0.16; T[CRY] = k * 0.14; T[LLX] = -0.12; T[LRX] = 0.1;
      break;
    }
    case 'drum': {
      const k = Math.abs(Math.sin(a.t * 6.6)), q = Math.sin(a.t * 3.3);
      T[ALX] = -0.72; T[ALZ] = 0.06; T[FLX] = -1.5; T[FLZ] = -0.35; T[ARX] = -0.6; T[ARZ] = -0.1; T[FRX] = -1.35 - 0.24 * k; T[FRZ] = 0.4 - 0.2 * k; T[CRZ] = q * 0.04; T[CRY] = q * 0.06; T[BY] = Math.abs(q) * 0.012;
      break;
    }
    case 'salute':
      T[ARX] = -0.36; T[ARZ] = -1.2; T[FRX] = -0.2; T[FRZ] = -2.72; T[NRX] -= 0.03; T[CRX] = -0.03;
      break;
    case 'halt':
      T[ARX] = -0.5; T[ARZ] = -2.2; T[FRX] = -0.35 + Math.sin(ph * 1.4) * 0.12; T[FRZ] = -0.35; T[ALX] = 0.05;
      break;
    case 'drive':
      T[LLX] = -1.36; T[LRX] = -1.36; T[LLZ] = 0.12; T[LRZ] = -0.12; T[SLX] = 0.95; T[SRX] = 0.95; T[ALX] = T[ARX] = -0.86; T[ALZ] = 0.1; T[ARZ] = -0.1; T[FLX] = T[FRX] = -0.52; T[CRX] = -0.12;
      T[NRY] = Math.sin(a.t * 0.4 + a.seed) * 0.12;
      break;
    case 'floor': case 'eat': case 'play':
      // on the heels, as people sit round a low table; the group stands on the floor
      T[LLX] = -1.28; T[LRX] = -1.28; T[LLZ] = 0.26; T[LRZ] = -0.26; T[SLX] = 2.72; T[SRX] = 2.72; T[CRX] += 0.1; T[BY] = -0.69;
      T[ALX] = T[ARX] = -0.42; T[ALZ] = 0.24; T[ARZ] = -0.24; T[FLX] = T[FRX] = -0.72; T[NRY] = Math.sin(a.t * 0.5 + a.seed) * 0.35;
      if (pose === 'eat') { const k = sm(-0.2, 0.7, Math.sin(a.t * 1.5 + a.seed)); T[ARX] = -0.62 - 0.42 * k; T[FRX] = -0.85 - 1.35 * k; T[ARZ] = -0.2; T[CRX] += 0.1 * (1 - k); T[NRX] += 0.16 * (1 - k); }
      if (pose === 'play') { T[ALX] = T[ARX] = -0.7; T[FLX] = T[FRX] = -1.25 + Math.sin(ph * 5) * 0.03; T[ALZ] = -0.06; T[ARZ] = 0.06; T[CRX] += 0.2; T[NRX] += 0.34; T[NRY] = Math.sin(ph) * 0.05; }
      break;
    case 'rest':
      // asleep, or trying to be
      T[BRX] = -Math.PI / 2; T[BY] = 0.12; T[ALZ] = 0.22; T[ARZ] = -0.26; T[FLX] = -0.18; T[ARX] = -0.12; T[FRX] = -0.62; T[FRZ] = 0.5; T[LRX] = -0.12; T[SRX] = 0.22; T[NRY] = Math.sin(a.t * 0.3) * 0.1; T[NRX] = 0.1; T[CRX] = Math.sin(a.t * 1.1) * 0.025;
      break;
    case 'lie':
      T[BRX] = -Math.PI / 2; T[BY] = 0.12; T[ALZ] = 0.35; T[ARZ] = -0.35; T[FLX] = -0.4; T[FRX] = -1.7; T[ARX] = -0.3; T[LRX] = -0.35; T[SRX] = 0.6; T[NRY] = 0.45; T[CRX] = Math.sin(a.t * 1.1) * 0.025;
      break;
    case 'stir': {
      const k = a.t * 2.1;
      T[ARX] = -0.86 + Math.sin(k) * 0.16; T[ARZ] = -0.08 + Math.cos(k) * 0.2; T[FRX] = -0.62 - Math.sin(k) * 0.18; T[ALX] = -0.72 + Math.sin(k + 0.6) * 0.12; T[ALZ] = -0.05; T[FLX] = -0.8; T[CRX] += 0.2; T[NRX] += 0.14; T[CRY] = Math.cos(k) * 0.1;
      break;
    }
    case 'fold':
      T[ALX] = -0.5; T[ALY] = -0.04; T[ALZ] = 0.04; T[FLX] = -1.5; T[FLZ] = -1.28; T[ARX] = -0.78; T[ARY] = 0.32; T[ARZ] = -0.04; T[FRX] = -1.3; T[FRZ] = 1.42; T[CRX] = -0.04; T[NRY] = Math.sin(a.t * 0.4 + a.seed) * 0.15;
      break;
    case 'hips':
      T[ALZ] = 0.75; T[ARZ] = -0.75; T[ALX] = T[ARX] = 0.2; T[FLX] = T[FRX] = -0.5; T[FLZ] = -1.35; T[FRZ] = 1.35; T[CRX] = -0.03;
      break;
    case 'ask': {
      const k = Math.sin(a.t * 2.2 + a.seed) * 0.08;
      T[ARX] = -0.62 + k; T[FRX] = -0.95; T[ARZ] = -0.24; T[ALX] = -0.3 - k; T[FLX] = -0.75; T[ALZ] = 0.26; T[NRX] += 0.02;
      break;
    }
    case 'cheer': {
      const k = Math.sin(ph * 2.4);
      T[ALX] = T[ARX] = -0.3; T[ALZ] = 1.86 + k * 0.1; T[ARZ] = -1.86 - k * 0.1; T[FLX] = T[FRX] = -0.3; T[FLZ] = 0.95; T[FRZ] = -0.95; T[NRX] -= 0.12; T[BY] = Math.max(0, k) * 0.05;
      break;
    }
    case 'flex': {
      // "Have you seen these muscles?"
      const k = Math.sin(ph * 1.5) * 0.1;
      T[ALX] = T[ARX] = -0.12; T[ALZ] = 1.5 + k; T[ARZ] = -1.5 - k; T[FLZ] = 1.85 + k; T[FRZ] = -1.85 - k; T[NRY] = Math.sin(ph * 0.7) * 0.5;
      break;
    }
    case 'hurry':
      // somebody who really has to go: bent forward, hands on the stomach
      T[CRX] = 0.34; T[NRX] = -0.2; T[ALX] = T[ARX] = -0.35; T[ALZ] = -0.02; T[ARZ] = 0.02; T[FLX] = T[FRX] = -1.45; T[FLZ] = -0.55; T[FRZ] = 0.55;
      if (speed > 0.2) {
        const fl = Math.max(0, -c), fr = Math.max(0, c);
        T[LLX] = 0.34 * s - 0.2 * fl; T[LRX] = -0.34 * s - 0.2 * fr; T[SLX] = 0.12 + 0.95 * fl; T[SRX] = 0.12 + 0.95 * fr; T[HRZ] = 0.06 * c;
      } else { const k = Math.sin(a.t * 9); T[LLZ] = -0.05; T[LRZ] = 0.05; T[SLX] = 0.2 + 0.14 * k; T[SRX] = 0.2 - 0.14 * k; T[LLX] = -0.1 - 0.07 * k; T[LRX] = -0.1 + 0.07 * k; }
      break;
    case 'fright': {
      // a car comes straight at him
      const k = Math.sin(a.t * 7) * 0.05;
      T[ALX] = -1.55 + k; T[ARX] = -1.45 - k; T[ALZ] = 0.5; T[ARZ] = -0.55; T[FLX] = -0.75; T[FRX] = -0.9; T[CRX] = -0.26; T[NRX] = -0.06; T[BRX] = -0.1;
      T[LLX] = -0.5; T[SLX] = 0.62; T[LRX] = 0.3; T[SRX] = 0.28;
      break;
    }
    case 'fallen': {
      // off his feet: the head goes first, the legs fly up, the ground, and there he lies and does not know what day it is
      const fly = 1 - sm(0.16, 0.5, since), daze = sm(0.7, 1.1, since), k = Math.sin(a.t * 2.3 + a.seed);
      T[BRX] = -Math.PI / 2 * Math.min(1, 0.25 + since * 3.6); T[BY] = 0.13 + 0.16 * fly * Math.min(1, since * 8);
      T[ALZ] = 0.6 + 0.95 * fly; T[ARZ] = -0.45 - 1.1 * fly; T[ALX] = -0.9 * fly; T[ARX] = -0.7 * fly - 0.5 * daze; T[FLX] = -0.3; T[FRX] = -0.5 - 1.6 * daze; T[FRZ] = 0.35 * daze;
      T[LLX] = -0.3 - 1.0 * fly - 0.12 * daze * Math.max(0, k); T[SLX] = 0.55 + 0.4 * fly; T[LRX] = -0.04 - 0.75 * fly; T[SRX] = 0.08 + 0.7 * fly;
      T[NRY] = 0.35 * (1 - daze) + 0.42 * daze * k; T[CRX] = 0; T[NRX] = -0.5 * fly + 0.1 * daze;
      break;
    }
    case 'reel': {
      const k = Math.exp(-since * 4.2), w = Math.sin(since * 13);
      T[NRX] = -0.75 * k; T[NRY] = 0.7 * k; T[CRX] = -0.42 * k + 0.12; T[CRY] = 0.75 * k; T[CRZ] = 0.16 * w * k; T[HRZ] = -0.1 * w * k; T[BRX] = -0.2 * k;
      T[ALX] = -0.5 * k; T[ALZ] = 0.5 + 0.9 * k; T[ARX] = 0.7 * k; T[ARZ] = -0.5 - 0.7 * k; T[FLX] = -0.7; T[FRX] = -0.9;
      T[LLX] = 0.42 * k; T[SLX] = 0.45; T[LRX] = -0.4 * k - 0.1; T[SRX] = 0.45;
      break;
    }
    case 'rise': {
      // sits up, one foot under him, a hand on the knee, and up with the back bent
      const sit = sm(0, 0.32, since), kneel = sm(0.26, 0.56, since), up2 = sm(0.55, RISE, since);
      T[BRX] = -Math.PI / 2 * (1 - sit); T[BY] = 0.13 * (1 - sit) - 0.62 * sit * (1 - kneel);
      T[CRX] = 0.45 * sit + 0.35 * kneel - 0.42 * up2; T[NRX] = 0.25 * sit - 0.2 * kneel;
      T[LLX] = -0.3 * (1 - sit) - 1.5 * sit + 1.36 * up2; T[SLX] = 0.55 * (1 - sit) + 1.45 * sit - 1.2 * up2;
      T[LRX] = -1.35 * sit + 1.4 * kneel - 0.1 * up2; T[SRX] = 1.35 * sit + 0.3 * kneel - 1.4 * up2;
      T[ALX] = -0.95 * kneel * (1 - up2); T[FLX] = -0.5 - 0.3 * kneel; T[ALZ] = 0.2; T[ARX] = 0.55 * sit * (1 - kneel) + 0.15; T[ARZ] = -0.5; T[FRX] = -0.4 - 1.0 * up2; T[FRZ] = 1.1 * up2;
      break;
    }
    case 'ache': {
      const k = Math.sin(a.t * 2.6 + a.seed);
      T[CRX] = 0.38 + 0.04 * k; T[CRZ] = -0.14; T[NRX] = 0.1 + 0.08 * k; T[NRY] = 0.16 * k; T[HRZ] = 0.05;
      T[ARX] = 0.12; T[ARZ] = -0.42; T[FRX] = -1.35; T[FRZ] = 1.2; T[ALX] = -0.35; T[ALZ] = 0.12; T[FLX] = -0.45; T[LLX] = -0.24; T[SLX] = 0.4; T[LRX] = 0.04; T[SRX] = 0.26;
      break;
    }
    default: {
      // standing: breathing, a small shift of weight, looking about
      const b = Math.sin(a.t * 1.3 + a.seed);
      T[CRX] += b * 0.008;
      T[ALX] = Math.sin(a.t * 0.5 + a.seed) * 0.035; T[ARX] = -T[ALX];
      T[NRY] = Math.sin(a.t * 0.37 + a.seed * 2) * 0.22;
      T[HRZ] = Math.sin(a.t * 0.23 + a.seed) * 0.02;
    }
  }
  if (p.air) {
    // off the ground: one knee up, the arms out unless they hold something
    const k = p.air;
    T[LLX] += (-1.05 - T[LLX]) * k; T[SLX] += (1.35 - T[SLX]) * k; T[LRX] += (0.1 - T[LRX]) * k; T[SRX] += (0.75 - T[SRX]) * k;
    if (pose !== 'carry' && pose !== 'kick') { T[ALX] += (-0.75 - T[ALX]) * k; T[ALZ] += (0.95 - T[ALZ]) * k; T[ARX] += (0.3 - T[ARX]) * k; T[ARZ] += (-0.95 - T[ARZ]) * k; T[FLX] += (-0.8 - T[FLX]) * k; T[FRX] += (-0.8 - T[FRX]) * k; }
  }
  const cur = a.cur;
  if (!a.started) { cur.set(T); a.started = true; } else {
    const quick = QUICK.has(pose) || !!p.air;
    const k = 1 - Math.exp(-dt * (quick ? 30 : 14)), kb = 1 - Math.exp(-dt * (quick ? 24 : 9));
    for (let i = 0; i < N; i++) cur[i] += (T[i] - cur[i]) * (i <= BY ? kb : k);
  }
  const B = p.bones;
  B[0].rotation.set(0, cur[HRY], cur[HRZ]);
  B[1].rotation.set(cur[CRX], cur[CRY] - cur[HRY], cur[CRZ] - cur[HRZ]);
  B[2].rotation.set(cur[NRX], cur[NRY], 0);
  B[3].rotation.set(cur[ALX], cur[ALY], cur[ALZ]);
  B[4].rotation.set(cur[FLX], 0, cur[FLZ]);
  B[5].rotation.set(cur[ARX], cur[ARY], cur[ARZ]);
  B[6].rotation.set(cur[FRX], 0, cur[FRZ]);
  B[7].rotation.set(cur[LLX], 0, cur[LLZ]);
  B[8].rotation.set(cur[SLX], 0, 0);
  B[9].rotation.set(cur[LRX], 0, cur[LRZ]);
  B[10].rotation.set(cur[SRX], 0, 0);
  // keep the lower foot on the ground: this is where the bob of a walk comes from
  const dl = a.thigh * Math.cos(cur[LLX]) + a.shin * Math.cos(cur[LLX] + cur[SLX]);
  const dr = a.thigh * Math.cos(cur[LRX]) + a.shin * Math.cos(cur[LRX] + cur[SRX]);
  const up = SITS.has(pose) ? 0 : 1 - Math.min(1, Math.abs(cur[BRX]) / 1.2);
  const drop = (a.thigh + a.shin - Math.max(dl, dr)) * up;
  B[0].position.y = a.hipY - drop + (moving ? 0.03 * run * Math.abs(c) : 0);
  p.body.rotation.x = cur[BRX];
  if (pose === 'dance') p.body.rotation.y = spin % (Math.PI * 2);
  else if (p.body.rotation.y) { const r = Math.atan2(Math.sin(p.body.rotation.y), Math.cos(p.body.rotation.y)); p.body.rotation.y = Math.abs(r) < 0.01 ? 0 : r * Math.exp(-dt * 9); }
  p.body.position.y = cur[BY];
  p.parcel.position.set(0, cur[PY], cur[PZ]);
  p.parcel.visible = pose === 'carry' || pose === 'heave' || (pose === 'kick' && p.parcel.visible) || (pose === 'give' && !p.full && !p.empty);
  if (p.folk) {
    const f = (pose === 'dance' ? MOVE_HANDS[p.move ?? ''] : FIST[pose]) ?? [0.24, 0.24], k = 1 - Math.exp(-dt * 10);
    p.folk.fist[0] += (f[0] - p.folk.fist[0]) * k; p.folk.fist[1] += (f[1] - p.folk.fist[1]) * k;
    p.folk.follow(B, dt, pose !== 'fallen' && pose !== 'rise');
  }
}

/** Let somebody say something for `sec` seconds: the mouth moves (drawn people only nod). */
export function speak(p: Person, sec: number): void {
  if (p.folk) p.folk.talk = Math.max(p.folk.talk, sec);
}
/** Eyes and head turn to a point in the world for `sec` seconds. */
export function lookTo(p: Person, x: number, y: number, z: number, sec = 1): void {
  const f = p.folk;
  if (!f) return;
  const g = p.group.position, dx = x - g.x, dz = z - g.z, a = Math.atan2(dx, dz) - p.group.rotation.y, s = p.body.scale.y;
  f.lookX = Math.atan2(Math.sin(a), Math.cos(a)); f.lookY = Math.atan2(y - g.y - 1.62 * s, Math.hypot(dx, dz)); f.heed = sec;
}

/** Puts a thing into somebody's hand. The thing is made with the fist at its origin, the arm coming from +y, the thumb's side towards +z. */
export function holdIn(p: Person, side: 'L' | 'R', o: THREE.Object3D | null): void {
  const i = side === 'L' ? 4 : 6;
  if (side === 'R') p.full = !!o;
  if (p.folk) { p.folk.hold(side, o); return; }
  const was = p.bones[i].getObjectByName('held');
  if (was) p.bones[i].remove(was);
  if (o) { o.name = 'held'; o.position.set(0, -0.3, 0); p.bones[i].add(o); }
}

/** Where the thing in somebody's hand is, in the world. */
export function handAt(p: Person, side: 'L' | 'R', out: THREE.Vector3): THREE.Vector3 {
  if (p.folk) return p.folk.handAt(side, out);
  const b = p.bones[side === 'L' ? 4 : 6];
  b.updateWorldMatrix(true, false);
  return out.set(0, -0.34, 0).applyMatrix4(b.matrixWorld);
}

/** How much of the graphics card one person costs: for the lab and for reports. */
export function personStats(p: Person): { triangles: number; meshes: number } {
  return { triangles: p.tris + 2, meshes: 2 };
}

export function disposePeopleCaches(): void {
  for (const e of cache.values()) e.geo.dispose();
  cache.clear();
  for (const s of skeletons) s.dispose();
  skeletons.clear();
  mat?.map?.dispose();
  mat?.dispose();

  shadowMat?.map?.dispose();
  shadowMat?.dispose();
  shadowGeo?.dispose();

  mat = null;

  shadowMat = null;
  shadowGeo = null;

}
