// Cars are built in code: no model files, no manufacturer logos. `carbody.ts` shapes a body from
// cross-sections, `carmodels.ts` holds the models seen on Uzbekistan's streets, and this file
// turns them into meshes: one draw call for a car body, with its wheels, glass, lamps and plates.
// A car's local axes: +z is forward, +x is its LEFT side, y is up.
import * as THREE from 'three';
import { paintPlate } from '../shared/plate';
import { RATIO, disposeBrand, markTexture, plateTexture, type Brand } from './brand';
import { mulberry32 } from '../shared/dom';
import { ATLAS_H, ATLAS_W, PLATE_COLS, PLATE_DU, PLATE_DV, PLATE_H, PLATE_ROWS, PLATE_W, TEXT_PX, buildTemplate, uvOf, wheelTemplate, type Template, type WheelStyle } from './carbody';
import { modelFor } from './carmodels';
import { canvasTexture } from './geo';
import { beamTexture } from './nightlights';
import { blobTexture } from './textures';
import { buildPackCar, disposePackCars, usePlates } from './packcar';
import { buildTank } from './tank';
import { buildLorry, buildTow, type Tow } from './lorry';
import { buildCraft, isCraft } from './craft';
import { buildF1 } from './f1';

export type BodyType = 'hatch' | 'sedan' | 'van' | 'suv';

export interface CarDims {
  body: BodyType | 'bus' | 'truck' | 'ambulance';
  len: number;
  wid: number;
  hgt: number;
  wheelR: number;
  /**
   * A specific model: spark, matiz, nexia, damas, labo, cobalt, lacetti (or gentra), malibu,
   * tracker, onix, song, han, chazor; also bus, truck, fire, tractor. Without it the nearest
   * model for the body type and size is used.
   */
  model?: string;
}

/** What the tuning shop has done to a car (courier/parts.ts); only the real bodies of the picture pack can wear it. */
export type Roof = 'choynak' | 'archa' | 'disco' | 'fin' | 'karnay' | 'crown';
export interface Tune { /** lamps that flash behind the grille: blue, red and blue, white */ strobe?: 1 | 2 | 3; /** something mad on the roof */ roof?: Roof; wing: 0 | 1 | 2 | 3; neon?: number; rainbow?: boolean; rims?: number; art?: 'stripes' | 'flames' | 'atlas' | 'chequers' | 'stars' | 'bolt' }
export interface CarLook {
  tune?: Tune;
  color: number;
  stripe?: number;
  lightbar?: 'police' | 'ambulance' | 'fire';
  /** the company on the doors and on the rear window */
  brand?: Brand;
  /** a number plate of its own: "01 777 UZZ" */
  number?: string;
  taxi?: boolean;
  /** separate wheel meshes that can spin and steer (the player's car) */
  liveWheels?: boolean;
  /** picks another number plate */
  plate?: number;
}

export interface CarMesh {
  group: THREE.Group;
  /** tilts with braking and cornering */
  chassis: THREE.Group;
  wheels: THREE.Object3D[]; // FL, FR, RL, RR (empty unless liveWheels)
  barA?: THREE.Mesh;
  barB?: THREE.Mesh;
  beams?: THREE.Mesh;
  smoke?: THREE.Mesh;
  /** amber lamps on the car's left: front, rear and on the wing. Hidden until switched on. */
  indL: THREE.Mesh;
  indR: THREE.Mesh;
  /** the brake lamps, lit. Hidden until switched on. */
  brake: THREE.Mesh;
  dims: CarDims;
  wheelbase: number;
  // only the detailed cars of the picture pack have these
  /** turn and steer the wheels: steering angle, how far the front and the rear wheels have rolled (radians) */
  pose?(steer: number, front: number, rear: number): void;
  /** how far each wheel hangs above or below its place, metres */
  drops?: number[];
  /** push the metal in at a point of the car, towards (dx, dz) in the car's axes, `k` 0–1 hard */
  dent?(x: number, y: number, z: number, dx: number, dz: number, k: number, most?: number): void;
  mend?(): void;
  free?(): void;
  /** only on a car that had to take somebody else's body: its own has arrived, so build it anew */
  better?(): boolean;
  /** the trailer it pulls */
  tow?: Tow;
  /** seen from far away: drawn with a fraction of the triangles */
  far?(on: boolean): void;
  /** the tank only: what turns, and what jumps back when it fires */
  gun?: { turret: THREE.Group; barrel: THREE.Group };
}

let bodyMat: THREE.MeshPhongMaterial | null = null;
let shadowMat: THREE.MeshBasicMaterial | null = null;
let shadowGeo: THREE.PlaneGeometry | null = null;
let atlasTex: THREE.CanvasTexture | null = null;
const brandMats = new Map<string, THREE.MeshBasicMaterial>();
let beamTex: THREE.CanvasTexture | null = null;
let amberMat: THREE.MeshBasicMaterial | null = null;
let redMat: THREE.MeshBasicMaterial | null = null;
const barMats = new Map<number, THREE.MeshBasicMaterial>();
const tplCache = new Map<string, Template>();
const geoCache = new Map<string, THREE.BufferGeometry>();
const partCache = new Map<string, THREE.BufferGeometry>();
interface Shared { pos: THREE.BufferAttribute; nor: THREE.BufferAttribute; index: THREE.BufferAttribute; uv: Map<number, THREE.BufferAttribute> }
const attrCache = new Map<Template, Shared>();

const PLATES = PLATE_COLS * PLATE_ROWS;

/** Number plates as issued in Uzbekistan, with invented numbers, and a few words for service cars. */
function atlas(): THREE.CanvasTexture {
  if (atlasTex) return atlasTex;
  atlasTex = canvasTexture(ATLAS_W, ATLAS_H, (g, w, h) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    const rnd = mulberry32(20261224);
    const letters = 'ABCDEFGHJKLMNOPQRSTUVXYZ';
    const L = (): string => letters[Math.floor(rnd() * letters.length)];
    const D = (): string => String(Math.floor(rnd() * 10));
    const regions = ['01', '01', '01', '01', '10', '01', '01', '30', '01', '40', '01', '60'];
    for (let n = 0; n < PLATES; n++) {
      const x = (n % PLATE_COLS) * PLATE_W + 2, y = Math.floor(n / PLATE_COLS) * PLATE_H + 3;
      // a private car reads "A 123 BC", a company car "123 ABC"
      const text = n % 4 === 3 ? `${D()}${D()}${D()} ${L()}${L()}${L()}` : `${L()} ${D()}${D()}${D()} ${L()}${L()}`;
      paintPlate(g, x, y, PLATE_W - 4, PLATE_H - 6, regions[n] + ' ' + text);
    }
    const word = (key: string, text: string, color: string, font: string): void => {
      const [x, y, tw, th] = TEXT_PX[key];
      g.fillStyle = color;
      g.font = font;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, x + tw / 2, y + th / 2 + 2, tw - 8);
    };
    word('ypx', 'YPX', '#1d53c9', 'italic 900 44px "Montserrat Variable", Montserrat, Arial, sans-serif');
    word('n103', '103', '#d42027', '900 44px "Montserrat Variable", Montserrat, Arial, sans-serif');
    word('taxi', 'TAXI', '#111111', '900 40px "Montserrat Variable", Montserrat, Arial, sans-serif');
    word('n101', '101', '#111111', '900 44px "Montserrat Variable", Montserrat, Arial, sans-serif');
  }, false);
  return atlasTex;
}

function shared() {
  if (!bodyMat) {
    // one material for every car: the paint, glass and tyres are vertex colours, the plates a small map
    bodyMat = new THREE.MeshPhongMaterial({ vertexColors: true, map: atlas(), shininess: 46, specular: 0x40454b });
    shadowMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.85 });
    shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    amberMat = new THREE.MeshBasicMaterial({ color: 0xffa51a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    redMat = new THREE.MeshBasicMaterial({ color: 0xff2414, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  return { bodyMat: bodyMat!, shadowMat: shadowMat!, shadowGeo: shadowGeo!, amberMat: amberMat!, redMat: redMat! };
}

function template(d: CarDims, look: CarLook): { key: string; tpl: Template } {
  const { name, spec } = modelFor(d, look.lightbar === 'fire');
  const text = look.lightbar === 'police' ? 'ypx' : look.lightbar === 'ambulance' ? 'n103' : '';
  const key = [name, d.len, d.wid, d.hgt, d.wheelR, look.stripe ?? '', look.lightbar ? 'b' : '', look.taxi ? 't' : '', look.liveWheels ? '' : 'w', text].join('|');
  let tpl = tplCache.get(key);
  if (!tpl) {
    tpl = buildTemplate(spec, d.len, d.wid, d.hgt, d.wheelR, {
      wheels: !look.liveWheels,
      stripe: look.stripe,
      barBase: !!look.lightbar,
      taxi: look.taxi,
      sideText: text ? uvOf(TEXT_PX[text]) : undefined,
      taxiText: look.taxi ? uvOf(TEXT_PX.taxi) : undefined,
    });
    tplCache.set(key, tpl);
  }
  return { key, tpl };
}

const _c = new THREE.Color();

function bodyGeo(key: string, tpl: Template, color: number): THREE.BufferGeometry {
  const gk = key + '#' + color;
  const hit = geoCache.get(gk);
  if (hit) return hit;
  let sh = attrCache.get(tpl);
  if (!sh) {
    sh = { pos: new THREE.BufferAttribute(tpl.pos, 3), nor: new THREE.BufferAttribute(tpl.nor, 3), index: new THREE.BufferAttribute(tpl.index, 1), uv: new Map() };
    attrCache.set(tpl, sh);
  }
  // cars of one model and colour share a plate; another colour gets another number
  const plate = (color * 7 + key.length * 13 + key.charCodeAt(0)) % PLATES;
  let uv = sh.uv.get(plate);
  if (!uv) {
    const a = tpl.uv.slice();
    const du = (plate % PLATE_COLS) * PLATE_DU, dv = Math.floor(plate / PLATE_COLS) * PLATE_DV;
    for (let i = 0; i < tpl.plate.length; i++) if (tpl.plate[i]) { a[i * 2] += du; a[i * 2 + 1] += dv; }
    uv = new THREE.BufferAttribute(a, 2);
    sh.uv.set(plate, uv);
  }
  _c.setHex(color);
  const n = tpl.paint.length;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const p = tpl.paint[i];
    col[i * 3] = tpl.base[i * 3] * (p ? _c.r : 1);
    col[i * 3 + 1] = tpl.base[i * 3 + 1] * (p ? _c.g : 1);
    col[i * 3 + 2] = tpl.base[i * 3 + 2] * (p ? _c.b : 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', sh.pos);
  g.setAttribute('normal', sh.nor);
  g.setAttribute('uv', uv);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(sh.index);
  g.computeBoundingSphere();
  geoCache.set(gk, g);
  return g;
}

function part(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = partCache.get(key);
  if (!g) { g = make(); partCache.set(key, g); }
  return g;
}

function lampGeo(key: string, which: 'indL' | 'indR' | 'brake', tpl: Template, d: CarDims): THREE.BufferGeometry {
  return part(`lamp|${key}|${which}`, () => {
    let p = tpl.lamps[which];
    if (!p.length) {
      // a model that names no such lamp still gets one where it would be
      const x = (which === 'indR' ? -1 : 1) * (d.wid / 2 - 0.22), y = d.hgt * 0.55, z = -d.len / 2 - 0.02;
      const q = (cx: number, cz: number, s: number): number[] => [cx - 0.08, y - 0.05, cz, cx + 0.08 * s, y - 0.05, cz, cx + 0.08 * s, y + 0.05, cz];
      p = new Float32Array(which === 'brake' ? [...q(x, z, 1), ...q(-x, z, 1)] : [...q(x, z, 1), ...q(x, -z, 1)]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.computeBoundingSphere();
    return g;
  });
}

function liveWheel(R: number, w: number, side: number, style: WheelStyle): THREE.Object3D {
  const geo = part(`wheel|${style}|${w.toFixed(3)}|${side}`, () => {
    const t = wheelTemplate(style, w, side);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(t.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(t.nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(t.uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(t.base, 3));
    g.setIndex(new THREE.BufferAttribute(t.index, 1));
    g.computeBoundingSphere();
    return g;
  });
  const pivot = new THREE.Group();
  const spin = new THREE.Mesh(geo, shared().bodyMat);
  spin.scale.set(1, R, R);
  pivot.add(spin);
  return pivot;
}

/** The mark of a company on the doors and on the tail of a drawn car, and the number it was given. */
function wear(out: CarMesh, key: string, tpl: Template, look: CarLook): void {
  const back: number[] = [];
  for (let i = 0; i < tpl.plate.length; i++) if (tpl.plate[i] && tpl.nor[i * 3 + 2] < -0.5) back.push(i);
  if (look.brand) {
    const c = look.color, dark = ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11 < 105, k = look.brand + dark, ratio = RATIO[look.brand];
    let m = brandMats.get(k);
    if (!m) { m = new THREE.MeshBasicMaterial({ map: markTexture(look.brand, dark), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); brandMats.set(k, m); }
    const geo = part(`brand|${look.brand}|${key}`, () => {
      const dr = tpl.door, w = Math.min(1.6, dr.len * 0.94, dr.hgt * 0.75 * ratio), h = w / ratio;
      const x = dr.x + 0.014, y0 = dr.y - h / 2, y1 = dr.y + h / 2, zf = dr.z + w / 2, zr = dr.z - w / 2, g = new THREE.BufferGeometry();
      // read from outside: on the left side the word runs towards the tail, on the right towards the nose
      const pos = [x, y0, zf, x, y0, zr, x, y1, zr, x, y1, zf, -x, y0, zr, -x, y0, zf, -x, y1, zf, -x, y1, zr];
      if (back.length) {
        const y = Math.max(...back.map((i) => tpl.pos[i * 3 + 1])) + 0.07, z = Math.min(...back.map((i) => tpl.pos[i * 3 + 2])) - 0.006, bw = Math.min(0.84, 0.2 * ratio), bh = bw / ratio;
        pos.push(bw / 2, y, z, -bw / 2, y, z, -bw / 2, y + bh, z, bw / 2, y + bh, z);
      }
      const n = pos.length / 12, uv: number[] = [], index: number[] = [];
      for (let i = 0; i < n; i++) { uv.push(0, 0, 1, 0, 1, 1, 0, 1); index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      g.computeBoundingSphere();
      return g;
    });
    out.chassis.add(new THREE.Mesh(geo, m));
  }
  if (look.number) {
    const geo = part(`number|${key}`, () => {
      const g = new THREE.BufferGeometry(), pos: number[] = [], uv: number[] = [];
      for (const i of tpl.index) if (tpl.plate[i]) { pos.push(tpl.pos[i * 3], tpl.pos[i * 3 + 1], tpl.pos[i * 3 + 2]); uv.push(tpl.uv[i * 2], tpl.uv[i * 2 + 1]); }
      for (const o of [0, 1]) { let lo = 9, hi = -9; for (let i = o; i < uv.length; i += 2) { lo = Math.min(lo, uv[i]); hi = Math.max(hi, uv[i]); } for (let i = o; i < uv.length; i += 2) uv[i] = (uv[i] - lo) / (hi - lo || 1); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeBoundingSphere();
      return g;
    });
    const m = new THREE.MeshBasicMaterial({ map: plateTexture(look.number), color: 0xd8d8d4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    out.chassis.add(new THREE.Mesh(geo, m));
    out.free = () => m.dispose();
  }
}

export function blobMesh(): THREE.Mesh {
  const s = shared();
  return new THREE.Mesh(s.shadowGeo, s.shadowMat);
}

export function buildCar(d: CarDims, look: CarLook): CarMesh {
  if (d.model === 'tank') return buildTank(blobMesh);
  if (d.model === 'evak') return buildTow(blobMesh);
  if (d.model?.startsWith('rig')) return buildLorry(d.model, look.color, blobMesh);
  if (d.model === 'f1') return buildF1(blobMesh, look.color, look.brand, look.tune);
  if (isCraft(d.model)) return buildCraft(d.model, blobMesh, look.brand);
  const s = shared();
  usePlates({ tex: atlas(), count: PLATES, uv: (n) => {
    const x = (n % PLATE_COLS) * PLATE_W + 2, y = Math.floor(n / PLATE_COLS) * PLATE_H + 3;
    return [x / ATLAS_W, 1 - (y + PLATE_H - 6) / ATLAS_H, (x + PLATE_W - 4) / ATLAS_W, 1 - y / ATLAS_H];
  } });
  const detailed = buildPackCar(d, look, blobMesh);
  if (detailed) return detailed;
  const { key, tpl } = template(d, look);
  const group = new THREE.Group();
  const chassis = new THREE.Group();
  group.add(chassis);
  chassis.add(new THREE.Mesh(bodyGeo(key, tpl, look.color), s.bodyMat));
  const wheels: THREE.Object3D[] = [];
  if (look.liveWheels) {
    const ax = [...tpl.axles].sort((a, b) => b.z - a.z);
    for (const a of ax) {
      for (const sx of [1, -1]) {
        const w = liveWheel(a.r, a.w, sx, tpl.wheel);
        w.position.set(sx * a.x, a.r, a.z);
        group.add(w);
        wheels.push(w);
      }
    }
  }
  const shadow = new THREE.Mesh(s.shadowGeo, s.shadowMat);
  shadow.scale.set(d.wid * 1.5, 1, d.len * 1.25);
  shadow.position.y = 0.03;
  shadow.renderOrder = 1;
  group.add(shadow);

  const lamp = (which: 'indL' | 'indR' | 'brake'): THREE.Mesh => {
    const m = new THREE.Mesh(lampGeo(key, which, tpl, d), which === 'brake' ? s.redMat : s.amberMat);
    m.visible = false;
    chassis.add(m);
    return m;
  };
  const out: CarMesh = { group, chassis, wheels, dims: d, wheelbase: tpl.wheelbase, indL: lamp('indL'), indR: lamp('indR'), brake: lamp('brake') };

  if (look.lightbar) {
    const bw = tpl.barW;
    const colA = look.lightbar === 'fire' ? 0xff2a1f : 0x2a6bff;
    const colB = look.lightbar === 'ambulance' ? 0x2a6bff : 0xff2a1f;
    const geo = part(`bar|${bw.toFixed(2)}`, () => new THREE.BoxGeometry(bw * 0.48, 0.13, 0.2));
    const mat = (c: number): THREE.MeshBasicMaterial => {
      let m = barMats.get(c);
      if (!m) { m = new THREE.MeshBasicMaterial({ color: c }); barMats.set(c, m); }
      return m;
    };
    out.barA = new THREE.Mesh(geo, mat(colA));
    out.barB = new THREE.Mesh(geo, mat(colB));
    out.barA.position.set(bw * 0.25, tpl.barY + 0.11, tpl.barZ);
    out.barB.position.set(-bw * 0.25, tpl.barY + 0.11, tpl.barZ);
    chassis.add(out.barA, out.barB);
  }
  wear(out, key, tpl, look);
  return out;
}

/** Light thrown on the road in front of the car at night. */
export function addBeams(car: CarMesh): void {
  beamTex ??= beamTexture();
  const m = new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const geo = new THREE.PlaneGeometry(9, 22).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(0, 0.07, car.dims.len / 2 + 11);
  mesh.rotation.y = Math.PI;
  mesh.renderOrder = 3;
  mesh.visible = false;
  car.group.add(mesh);
  car.beams = mesh;
}

/** Size and model of each car that can be asked for by name. */
export const MODEL_DIMS = {
  spark: { body: 'hatch', len: 3.64, wid: 1.597, hgt: 1.52, wheelR: 0.285, model: 'spark' },
  matiz: { body: 'hatch', len: 3.495, wid: 1.495, hgt: 1.485, wheelR: 0.265, model: 'matiz' },
  nexia: { body: 'sedan', len: 4.33, wid: 1.69, hgt: 1.505, wheelR: 0.3, model: 'nexia' },
  cobalt: { body: 'sedan', len: 4.48, wid: 1.735, hgt: 1.51, wheelR: 0.315, model: 'cobalt' },
  lacetti: { body: 'sedan', len: 4.515, wid: 1.725, hgt: 1.445, wheelR: 0.31, model: 'lacetti' },
  malibu: { body: 'sedan', len: 4.92, wid: 1.855, hgt: 1.465, wheelR: 0.34, model: 'malibu' },
  onix: { body: 'sedan', len: 4.474, wid: 1.73, hgt: 1.471, wheelR: 0.31, model: 'onix' },
  equinox: { body: 'suv', len: 4.652, wid: 1.843, hgt: 1.661, wheelR: 0.36, model: 'equinox' },
  tahoe: { body: 'suv', len: 5.351, wid: 2.058, hgt: 1.927, wheelR: 0.42, model: 'tahoe' },
  damas: { body: 'van', len: 3.485, wid: 1.4, hgt: 1.92, wheelR: 0.265, model: 'damas' },
  labo: { body: 'van', len: 3.235, wid: 1.4, hgt: 1.8, wheelR: 0.265, model: 'labo' },
  tracker: { body: 'suv', len: 4.27, wid: 1.79, hgt: 1.627, wheelR: 0.335, model: 'tracker' },
  song: { body: 'suv', len: 4.705, wid: 1.89, hgt: 1.68, wheelR: 0.36, model: 'song' },
  han: { body: 'sedan', len: 4.995, wid: 1.91, hgt: 1.495, wheelR: 0.355, model: 'han' },
  chazor: { body: 'sedan', len: 4.78, wid: 1.837, hgt: 1.495, wheelR: 0.335, model: 'chazor' },
  // these need the detailed bodies; without them the nearest drawn car stands in
  tico: { body: 'hatch', len: 3.34, wid: 1.42, hgt: 1.396, wheelR: 0.27, model: 'tico' },
  gentra: { body: 'sedan', len: 4.515, wid: 1.725, hgt: 1.445, wheelR: 0.31, model: 'gentra' },
  monjaro: { body: 'suv', len: 4.74, wid: 1.895, hgt: 1.67, wheelR: 0.37, model: 'monjaro' },
  jolion: { body: 'suv', len: 4.45, wid: 1.87, hgt: 1.61, wheelR: 0.355, model: 'jolion' },
  tiggo7: { body: 'suv', len: 4.54, wid: 1.84, hgt: 1.715, wheelR: 0.36, model: 'tiggo7' },
  yuanup: { body: 'suv', len: 4.31, wid: 1.8, hgt: 1.67, wheelR: 0.35, model: 'yuanup' },
  univ: { body: 'sedan', len: 4.69, wid: 1.846, hgt: 1.43, wheelR: 0.34, model: 'univ' },
  seagull: { body: 'hatch', len: 3.78, wid: 1.68, hgt: 1.54, wheelR: 0.29, model: 'seagull' },
  camry: { body: 'sedan', len: 4.875, wid: 1.86, hgt: 1.495, wheelR: 0.335, model: 'camry' },
  zeekr001: { body: 'sedan', len: 4.935, wid: 2.02, hgt: 1.534, wheelR: 0.38, model: 'zeekr001' },
  gv80: { body: 'suv', len: 4.92, wid: 1.99, hgt: 1.72, wheelR: 0.39, model: 'gv80' },
  li: { body: 'suv', len: 5.21, wid: 1.998, hgt: 1.8, wheelR: 0.39, model: 'li' },
  g63: { body: 'suv', len: 4.87, wid: 1.976, hgt: 1.966, wheelR: 0.415, model: 'g63' },
  m5: { body: 'sedan', len: 4.945, wid: 1.9, hgt: 1.485, wheelR: 0.35, model: 'm5' },
  p911: { body: 'sedan', len: 4.505, wid: 1.84, hgt: 1.294, wheelR: 0.34, model: 'p911' },
} satisfies Record<string, CarDims>;

export const SERVICE = {
  // the traffic police drive white saloons with a blue stripe
  police: { dims: { ...MODEL_DIMS.cobalt } as CarDims, look: { color: 0xf7f7f5, stripe: 0x1d53c9, lightbar: 'police' } as CarLook },
  // the usual ambulance is a Damas with a red stripe
  ambulance: { dims: { ...MODEL_DIMS.damas, body: 'ambulance' } as CarDims, look: { color: 0xf7f7f5, stripe: 0xd42027, lightbar: 'ambulance' } as CarLook },
  fire: { dims: { body: 'truck', len: 7.4, wid: 2.4, hgt: 2.9, wheelR: 0.5, model: 'fire' } as CarDims, look: { color: 0xc7201f, lightbar: 'fire' } as CarLook },
  bus: { dims: { body: 'bus', len: 10.4, wid: 2.5, hgt: 3.0, wheelR: 0.48, model: 'bus' } as CarDims, look: { color: 0x2f9e58 } as CarLook },
};

/** Colours seen on Tashkent's streets: more than half the cars are white. */
export const TRAFFIC_COLORS = [
  0xf5f5f2, 0xf5f5f2, 0xf5f5f2, 0xf5f5f2, 0xf5f5f2, 0xf5f5f2, 0xf5f5f2, 0xf5f5f2, 0xf5f5f2, 0xf5f5f2,
  0xe9e7e0, 0xc6c9cd, 0xc6c9cd, 0x8b929a, 0x2b2f36, 0x1f2226, 0x1f2226, 0x7a1420, 0x2d4a7a, 0xcab98f,
];

/** What drives in the city, by share: mostly Cobalt, Nexia, Gentra, Spark and Damas. The weights add up to about 1. */
export const TRAFFIC_MIX: { w: number; d: CarDims; taxi?: boolean }[] = [
  { w: 0.14, d: MODEL_DIMS.cobalt },
  { w: 0.075, d: MODEL_DIMS.nexia },
  { w: 0.075, d: MODEL_DIMS.gentra },
  { w: 0.07, d: MODEL_DIMS.spark },
  { w: 0.06, d: MODEL_DIMS.damas },
  { w: 0.03, d: MODEL_DIMS.matiz },
  { w: 0.05, d: MODEL_DIMS.onix },
  { w: 0.05, d: MODEL_DIMS.tracker },
  { w: 0.06, d: MODEL_DIMS.malibu },
  { w: 0.045, d: MODEL_DIMS.song },
  { w: 0.025, d: MODEL_DIMS.chazor },
  { w: 0.015, d: MODEL_DIMS.tico },
  { w: 0.03, d: MODEL_DIMS.monjaro },
  { w: 0.015, d: MODEL_DIMS.tiggo7 },
  { w: 0.015, d: MODEL_DIMS.yuanup },
  { w: 0.015, d: MODEL_DIMS.jolion },
  { w: 0.03, d: MODEL_DIMS.li },
  { w: 0.03, d: MODEL_DIMS.camry },
  { w: 0.03, d: MODEL_DIMS.zeekr001 },
  { w: 0.025, d: MODEL_DIMS.g63 },
  { w: 0.025, d: MODEL_DIMS.m5 },
  { w: 0.02, d: MODEL_DIMS.equinox },
  { w: 0.02, d: MODEL_DIMS.tahoe },
  { w: 0.015, d: MODEL_DIMS.han },
  { w: 0.025, d: MODEL_DIMS.cobalt, taxi: true },
  { w: 0.014, d: MODEL_DIMS.nexia, taxi: true },
  { w: 0.016, d: SERVICE.bus.dims },
];
/** Bodies fetched before the city opens (the others borrow one of these until their own arrives), and those that follow, the commonest first. */
export const FIRST_CARS = ['cobalt', 'nexia', 'spark', 'damas', 'bus', 'ambulance'];
export const MORE_CARS = ['gentra', 'onix', 'tracker', 'malibu', 'matiz', 'song', 'chazor', 'tico', 'monjaro', 'tiggo7', 'yuanup', 'jolion', 'camry', 'zeekr001', 'g63', 'm5', 'li', 'equinox', 'tahoe', 'han'];

export function disposeCarCaches(): void {
  disposePackCars();
  for (const g of geoCache.values()) g.dispose();
  geoCache.clear();
  for (const g of partCache.values()) g.dispose();
  partCache.clear();
  tplCache.clear();
  attrCache.clear();
  for (const m of barMats.values()) m.dispose();
  barMats.clear();
  bodyMat?.dispose();
  shadowMat?.map?.dispose();
  shadowMat?.dispose();
  shadowGeo?.dispose();
  amberMat?.dispose();
  redMat?.dispose();
  for (const m of brandMats.values()) m.dispose();
  bodyMat = null;
  shadowMat = null;
  shadowGeo = null;
  amberMat = null;
  redMat = null;
  brandMats.clear();
  atlasTex?.dispose();
  atlasTex = null;
  disposeBrand();
  beamTex?.dispose();
  beamTex = null;
}
