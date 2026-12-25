// Puts a car together from the picture pack: body, wheels, number plates, light bar and the picture
// on its sides, behind the same CarMesh the drawn cars have. Bodies come in three levels of detail;
// a car takes what is loaded and changes to the better one when it arrives.
import * as THREE from 'three';
import { RATIO, markTexture, paintMark, plateTexture, type Brand } from './brand';
import type { CarDims, CarLook, CarMesh } from './cars';
import { AXLES, bodyNow, coatMaterial, loadBody, type Body, type CoatUniforms, type Lod } from './bodies';
import { COACH_AXLES, coachGlass, coachMaterial, coachNow, loadCoach, type CoachId } from './coach';
import { canvasTexture } from './geo';
import { hasPack, packReady } from './pack';
import { WheelSet, finishMaterial } from './wheels';

/** Which body stands for which of our models. */
const BODY: Record<string, string> = {
  spark: 'spark', matiz: 'matiz', tico: 'tico', nexia: 'nexia', cobalt: 'cobalt', lacetti: 'gentra', gentra: 'gentra', malibu: 'malibu', onix: 'onix', damas: 'damas',
  tracker: 'tracker', song: 'song', han: 'zeekr001', chazor: 'chazor', monjaro: 'monjaro', jolion: 'jolion', tiggo7: 'tiggo7', univ: 'univ', yuanup: 'yuanup', seagull: 'seagull',
  zeekr001: 'zeekr001', g63: 'g63', gv80: 'gv80', m5: 'm5', camry: 'camry', p911: 'p911', li: 'song',
};
const COACH: Record<string, CoachId> = { bus: 'bus-y12', bus9: 'bus-e9', van: 'van-sunray', ambulance: 'ambulance' };

let trafficLod: Lod = 'mid';
export function setTrafficLod(l: Lod): void { trafficLod = l; }

const bodyId = (d: CarDims): string | null => {
  if (d.model && BODY[d.model]) return BODY[d.model];
  if (d.model || d.body === 'truck' || d.body === 'bus' || d.body === 'ambulance') return null;
  return { hatch: 'spark', sedan: 'cobalt', van: 'damas', suv: 'tracker' }[d.body as string] ?? null;
};
/** Until a body has arrived, one of the same shape that has stands in for it. */
const STAND_IN: Record<string, string[]> = { hatch: ['spark', 'matiz', 'cobalt'], sedan: ['cobalt', 'gentra', 'nexia', 'malibu', 'onix'], suv: ['tracker', 'song', 'malibu', 'cobalt'], van: ['damas', 'spark'] };
const coachId = (d: CarDims): CoachId | null => COACH[d.model ?? ''] ?? (d.model && BODY[d.model] ? null : COACH[d.body as string] ?? null);

/** Fetch the bodies a game is going to need. Resolves when the first level of every one is there. */
export async function loadCars(models: string[], lod: Lod, onStep?: (k: number) => void): Promise<void> {
  if (!(await packReady())) return;
  let done = 0;
  const one = async (m: string): Promise<void> => {
    if (COACH[m]) await loadCoach(COACH[m], lod === 'hi' ? 'mid' : lod);
    else if (BODY[m]) await loadBody(BODY[m], lod);
    onStep?.(++done / models.length);
  };
  // a few at a time: a phone on a mobile network must not open thirty connections
  const queue = [...models];
  await Promise.all(Array.from({ length: 5 }, async () => { for (let m = queue.shift(); m; m = queue.shift()) await one(m); }));
  refresh();
}

interface Live { want: Lod; have: Body; swap(b: Body): void }
const live = new Set<Live>();
/** Cars on the road change to better bodies that have arrived since. */
export function refresh(): void {
  for (const l of live) { if (l.have.lod === l.want) continue; const b = bodyNow(l.have.id, l.want); if (b && b.lod === l.want) l.swap(b); }
}

// ---- pictures on the sides: stripes and words --------------------------------------------------------------

const sides = new Map<string, THREE.CanvasTexture>();
function sideTexture(kind: string, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  let t = sides.get(kind);
  if (!t) { t = canvasTexture(1024, 384, (g, w, h) => { g.clearRect(0, 0, w, h); paint(g, w, h); }, false); t.anisotropy = 8; sides.set(kind, t); }
  return t;
}
const FONT = '"Montserrat Variable", Montserrat, Arial, sans-serif';
function sidePicture(look: CarLook): THREE.CanvasTexture | null {
  if (look.lightbar === 'police') return sideTexture('police', (g, w, h) => {
    g.fillStyle = '#1746b8'; g.fillRect(0, h * 0.46, w, h * 0.13);
    g.fillStyle = '#d42027'; g.fillRect(0, h * 0.6, w, h * 0.02);
    g.font = `italic 900 58px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
    g.fillText('YPX', w * 0.5, h * 0.527);
  });
  if (look.lightbar === 'ambulance') return sideTexture('ambulance', (g, w, h) => { g.fillStyle = '#d42027'; g.fillRect(0, h * 0.5, w, h * 0.1); g.font = `900 64px ${FONT}`; g.textAlign = 'center'; g.fillText('103', w * 0.55, h * 0.46); });
  // white lettering on dark paint
  const c = look.color, dark = ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11 < 105;
  if (look.brand) {
    const b = look.brand, wide = b === 'fargo' ? 300 : 236, t: THREE.CanvasTexture = sideTexture(b + dark, (g, w, h) => paintMark(g, b, dark, (w - wide) / 2, h * 0.54 - wide / RATIO[b] / 2, wide, () => { t.needsUpdate = true; }));
    return t;
  }
  if (look.taxi) return sideTexture('taxi', (g, w, h) => { for (let i = 0; i < 64; i++) for (let k = 0; k < 2; k++) { g.fillStyle = (i + k) % 2 ? '#111' : '#fff'; g.fillRect(i * 16, h * 0.5 + k * 13, 16, 13); } });
  return null;
}

// ---- plates and roof lamps ---------------------------------------------------------------------------------

const parts = new Map<string, THREE.BufferGeometry>();
function part(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = parts.get(key);
  if (!g) { g = make(); parts.set(key, g); }
  return g;
}

// The place for a mark on the back of the bodies a player can own: the middle of the rear window, how wide and how
// tall it may get, and how much a leaning pane is seen shortened from straight behind. The last one sits on the paint.
const TAIL: Record<string, [number, number, number, number, 1?]> = {
  spark: [1.2, 0.8, 0.2, 0.95], nexia: [1.175, 0.92, 0.18, 0.75], damas: [1.45, 0.88, 0.3, 1], cobalt: [1.285, 0.92, 0.19, 0.75], gentra: [1.215, 0.94, 0.2, 0.75], song: [1.365, 0.96, 0.15, 0.75],
  chazor: [1.28, 0.98, 0.18, 0.7], m5: [1.24, 1, 0.2, 0.72], g63: [1.69, 0.84, 0.18, 1], zeekr001: [0.8, 0.95, 0.2, 1, 1],
};
function tail(b: Body, u: CoatUniforms, brand: Brand, color: number): void {
  const [y, w, h, lean, paint] = TAIL[b.id] ?? [b.info.plates.rear.at[1] + 0.25, 0.8, 0.18, 1, 1], tall = Math.min(h, (w / RATIO[brand]) * lean), wide = (tall / lean) * RATIO[brand];
  const lum = ((color >> 16) & 255) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11;
  u.uTail.value = markTexture(brand, !paint || lum < 105);
  u.uTailOn.value = 1;
  u.uTailBox.value.set(-wide / 2, wide / 2, y - tall / 2, y + tall / 2);
}

export interface PlateSheet { tex: THREE.Texture; uv(n: number): [number, number, number, number]; count: number }
let sheet: PlateSheet | null = null;
let plateMat: THREE.MeshStandardMaterial | null = null;
export function usePlates(s: PlateSheet): void { sheet = s; }

function plates(b: Body, no: number, own?: string): THREE.Mesh | null {
  if (!sheet) return null;
  plateMat ??= new THREE.MeshStandardMaterial({ map: sheet.tex, roughness: 0.4, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const g = part(`plate|${b.id}|${own ? 'own' : no}`, () => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], [u0, v0, u1, v1] = own ? [0, 0, 1, 1] : sheet!.uv(no);
    for (const p of [b.info.plates.front, b.info.plates.rear]) {
      const n = new THREE.Vector3(-p.n[0], p.n[1], -p.n[2]), r = new THREE.Vector3(0, 1, 0).cross(n).normalize(), u = new THREE.Vector3().crossVectors(n, r);
      const c = new THREE.Vector3(-p.at[0], p.at[1], -p.at[2]).addScaledVector(n, 0.012);
      for (const [a, k] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        const q = c.clone().addScaledVector(r, (a * p.w) / 2).addScaledVector(u, (k * p.h) / 2);
        pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); uv.push(a < 0 ? u0 : u1, k < 0 ? v0 : v1);
      }
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    o.computeBoundingSphere();
    return o;
  });
  if (!own) return new THREE.Mesh(g, plateMat);
  const m = plateMat.clone();
  m.map = plateTexture(own);
  return new THREE.Mesh(g, m);
}

/** Something that is switched on by its `visible` flag, like the lamps of the drawn cars. */
function flag(set: (on: boolean) => void): THREE.Mesh {
  const o = new THREE.Object3D() as THREE.Mesh;
  let v = false;
  Object.defineProperty(o, 'visible', { get: () => v, set: (x: boolean) => { if (x !== v) { v = x; set(x); } } });
  return o;
}

let night = 0;
const lit = new Set<{ uLamps: { value: number } }>();
/** Street-wide: head and tail lamps come on in the dark. */
export function setCarLamps(k: number): void { if (Math.abs(k - night) < 0.01) return; night = k; for (const u of lit) u.uLamps.value = k; }

const roofBars = new Map<string, THREE.MeshStandardMaterial>();
function lampMat(c: number): THREE.MeshStandardMaterial {
  let m = roofBars.get('l' + c);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 5, roughness: 0.3 }); roofBars.set('l' + c, m); }
  return m;
}
function barParts(out: CarMesh, y: number, z: number, w: number, kind: 'police' | 'ambulance' | 'fire'): void {
  let dark = roofBars.get('dark');
  if (!dark) { dark = new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.35 }); roofBars.set('dark', dark); }
  const base = new THREE.Mesh(part('barbase|' + w.toFixed(2), () => new THREE.BoxGeometry(w, 0.055, 0.24)), dark);
  base.position.set(0, y + 0.05, z);
  out.chassis.add(base);
  const lens = part('barlens|' + w.toFixed(2), () => new THREE.BoxGeometry(w * 0.44, 0.095, 0.2));
  const A = kind === 'fire' ? 0xff1c12 : 0x1450ff, B = kind === 'ambulance' ? 0x1450ff : 0xff1c12;
  out.barA = new THREE.Mesh(lens, lampMat(A));
  out.barB = new THREE.Mesh(lens, lampMat(B));
  out.barA.position.set(w * 0.27, y + 0.12, z);
  out.barB.position.set(-w * 0.27, y + 0.12, z);
  out.chassis.add(out.barA, out.barB);
}

function blob(d: CarDims, shadow: THREE.Mesh, group: THREE.Group): void {
  shadow.scale.set(d.wid * 1.32, 1, d.len * 1.14);
  shadow.position.y = 0.035;
  shadow.renderOrder = 1;
  group.add(shadow);
}

// ---- dents --------------------------------------------------------------------------------------------------

function noise3(x: number, y: number, z: number): number {
  return Math.sin(x * 11.3 + y * 4.1) * Math.sin(z * 9.7 - y * 7.3 + 1.3) * 0.6 + Math.sin(x * 23.1 + z * 19.7 + y * 17.9) * 0.4;
}

/** Push the body in around a point (car's own axes) towards `dir`, `k` 0–1 hard. */
export function dentBody(g: THREE.BufferGeometry, px: number, py: number, pz: number, dx: number, dz: number, k: number): void {
  const pos = g.getAttribute('position') as THREE.BufferAttribute, nor = g.getAttribute('normal') as THREE.BufferAttribute, wear = g.getAttribute('wear') as THREE.BufferAttribute;
  const P = pos.array as Float32Array, N = nor.array as Float32Array, W = wear.array as Float32Array;
  const o = (g.userData.home ??= P.slice()) as Float32Array;
  const R = 0.42 + 0.75 * k, deep = 0.035 + 0.3 * k * k + 0.08 * k, R2 = R * R;
  const f = (x: number, y: number, z: number): number => {
    const ex = x - px, ey = (y - py) * 0.75, ez = z - pz, d2 = ex * ex + ey * ey + ez * ez;
    if (d2 > R2) return 0;
    const w = 1 - d2 / R2;
    return deep * w * w * (0.82 + 0.5 * noise3(x, y, z));
  };
  const e = 0.02;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    const ex = x - px, ey = (y - py) * 0.75, ez = z - pz, d2 = ex * ex + ey * ey + ez * ez;
    if (d2 > R2) continue;
    const w0 = 1 - d2 / R2;
    W[i / 3] = Math.min(1, W[i / 3] + w0 * w0 * w0 * (0.12 + k * 0.62));
    const h = f(x, y, z);
    if (h <= 0) continue;
    // never further than 35 cm from where the metal was
    const mx = x + dx * h - o[i], mz = z + dz * h - o[i + 2], m = Math.hypot(mx, mz), lim = m > 0.35 ? 0.35 / m : 1;
    const gx = (f(x + e, y, z) - h) / e, gy = (f(x, y + e, z) - h) / e, gz = (f(x, y, z + e) - h) / e;
    P[i] = o[i] + mx * lim; P[i + 1] = y - Math.abs(h) * 0.12; P[i + 2] = o[i + 2] + mz * lim;
    const dn = dx * N[i] + dz * N[i + 2], q = dn / Math.max(0.3, 1 + dx * gx + dz * gz);
    const nx = N[i] - gx * q, ny = N[i + 1] - gy * q, nz = N[i + 2] - gz * q, l = Math.hypot(nx, ny, nz) || 1;
    N[i] = nx / l; N[i + 1] = ny / l; N[i + 2] = nz / l;
  }
  pos.needsUpdate = nor.needsUpdate = wear.needsUpdate = true;
}

// ---- cars ---------------------------------------------------------------------------------------------------

export function buildPackCar(d: CarDims, look: CarLook, shadow: () => THREE.Mesh): CarMesh | null {
  if (!hasPack()) return null;
  const cid = coachId(d);
  if (cid) return buildCoach(cid, d, look, shadow);
  let id = bodyId(d);
  if (!id) return null;
  const want: Lod = look.liveWheels ? 'hi' : trafficLod;
  let first = bodyNow(id, want);
  if (!first) for (const s of STAND_IN[d.body as string] ?? []) if ((first = bodyNow(s, want))) { id = s; break; }
  if (!first) return null;
  if (first.lod !== want) void loadBody(id, want).then(refresh);
  const group = new THREE.Group(), chassis = new THREE.Group();
  group.add(chassis);
  const ax = first.axles, side = sidePicture(look), fine = !!look.liveWheels;
  let mat = coatMaterial(first, look.color, fine, side);
  if (look.brand) tail(first, mat.u, look.brand, look.color);
  lit.add(mat.u);
  mat.u.uLamps.value = night;
  const mesh = new THREE.Mesh(first.geometry, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = fine;
  chassis.add(mesh);
  // our sizes and the body's own differ by a few centimetres; the Li is a bigger car on a smaller one's body
  const box = first.geometry.boundingBox!, stretch = d.model === 'li' && id === 'song' ? new THREE.Vector3(1.06, 1.085, 1.09) : new THREE.Vector3(1, 1, 1);
  mesh.scale.copy(stretch);
  const wheels = new WheelSet({ ...ax, f: ax.f * stretch.z, r: ax.r * stretch.z, x: ax.x * stretch.x, wr: ax.wr * stretch.y }, fine);
  group.add(wheels.mesh);
  const pl = plates(first, (look.color * 7 + id.length * 13 + id.charCodeAt(0) + (look.plate ?? 0)) % (sheet?.count ?? 1), look.number);
  if (pl) { pl.scale.copy(stretch); chassis.add(pl); }
  blob(d, shadow(), group);
  const out: CarMesh = {
    group, chassis, wheels: [], dims: d, wheelbase: (ax.f - ax.r) * stretch.z,
    indL: flag((on) => { mat.u.uInd.value.x = on ? 1 : 0; }), indR: flag((on) => { mat.u.uInd.value.y = on ? 1 : 0; }), brake: flag((on) => { mat.u.uBrake.value = on ? 1 : 0; }),
  };
  let own = false;
  const me: Live = {
    want, have: first,
    swap(b) {
      if (own) return; // a dented car keeps the body it has
      const old = mat;
      me.have = b;
      mat = coatMaterial(b, look.color, fine, side);
      mat.u = Object.assign(mat.u, { uInd: old.u.uInd, uBrake: old.u.uBrake, uLamps: old.u.uLamps, uTail: old.u.uTail, uTailOn: old.u.uTailOn, uTailBox: old.u.uTailBox });
      mesh.geometry = b.geometry; mesh.material = mat;
      old.dispose();
    },
  };
  live.add(me);
  out.pose = (steer, f, r) => wheels.pose(steer, f, r);
  out.drops = wheels.drop;
  out.dent = (x, y, z, dx, dz, k) => {
    if (!own) { mesh.geometry = mesh.geometry.clone(); own = true; }
    dentBody(mesh.geometry, x, y, z, dx, dz, k);
  };
  out.mend = () => { if (own) { mesh.geometry.dispose(); own = false; mesh.geometry = me.have.geometry; } };
  out.free = () => { live.delete(me); lit.delete(mat.u); if (own) mesh.geometry.dispose(); mat.dispose(); wheels.mesh.dispose(); if (look.number) (pl?.material as THREE.Material | undefined)?.dispose(); };
  if (look.lightbar) barParts(out, box.max.y - 0.03, id === 'damas' ? 0.35 : -0.12, Math.min(1.15, box.max.x * 1.15), look.lightbar);
  if (look.taxi) {
    const sign = new THREE.Mesh(part('taxisign', () => new THREE.BoxGeometry(0.62, 0.15, 0.2)), taxiMats());
    sign.position.set(0, box.max.y + 0.05, -0.1);
    chassis.add(sign);
  }
  return out;
}

let taxiM: THREE.Material[] | null = null;
function taxiMats(): THREE.Material[] {
  if (taxiM) return taxiM;
  const y = new THREE.MeshStandardMaterial({ color: 0xffc21a, roughness: 0.4, emissive: 0xffb000, emissiveIntensity: 0.25 });
  const t = canvasTexture(256, 64, (g, w, h) => { g.fillStyle = '#ffc21a'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.font = `900 50px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAXI', w / 2, h / 2 + 3); }, false);
  const f = new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25 });
  return (taxiM = [y, y, y, y, f, f]);
}

function buildCoach(id: CoachId, d: CarDims, look: CarLook, shadow: () => THREE.Mesh): CarMesh | null {
  const c = coachNow(id, trafficLod === 'hi' ? 'mid' : trafficLod);
  if (!c) return null;
  const group = new THREE.Group(), chassis = new THREE.Group(), mat = coachMaterial(id.startsWith('bus') ? look.color : undefined), ax = COACH_AXLES[id];
  group.add(chassis);
  lit.add(mat.u);
  mat.u.uLamps.value = night;
  const solid = new THREE.Mesh(c.solid, mat);
  solid.castShadow = true;
  chassis.add(solid);
  if (c.glass) { const g = new THREE.Mesh(c.glass, coachGlass()); g.renderOrder = 4; chassis.add(g); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const wm = c.wheels.slice(0, 2).map((g) => { const m = new THREE.InstancedMesh(g, mat, 2); m.frustumCulled = false; m.castShadow = true; group.add(m); return m; });
  const pose = (steer: number, f: number, r: number): void => {
    wm.forEach((m, k) => {
      for (const s of [0, 1]) {
        e.set(s ? -(k ? r : f) : k ? r : f, (k ? 0 : steer) + (s ? Math.PI : 0), 0, 'YXZ');
        m.setMatrixAt(s, m4.compose(v.set(s ? ax.x : -ax.x, ax.wr, k ? ax.r : ax.f), q.setFromEuler(e), one));
      }
      m.instanceMatrix.needsUpdate = true;
    });
  };
  pose(0, 0, 0);
  const dims: CarDims = { ...d, len: c.size[0], wid: c.size[1], hgt: c.size[2] };
  blob(dims, shadow(), group);
  const out: CarMesh = {
    group, chassis, wheels: [], dims, wheelbase: ax.f - ax.r, pose,
    indL: flag((on) => { mat.u.uInd.value.x = on ? 1 : 0; }), indR: flag((on) => { mat.u.uInd.value.y = on ? 1 : 0; }), brake: flag((on) => { mat.u.uBrake.value = on ? 1 : 0; }),
    free: () => { lit.delete(mat.u); mat.dispose(); for (const m of wm) m.dispose(); },
  };
  if (look.lightbar) barParts(out, c.size[2] - 0.02, 0.62, 1.5, look.lightbar);
  return out;
}

export function disposePackCars(): void {
  live.clear();
  lit.clear();
  for (const g of parts.values()) g.dispose();
  parts.clear();
  for (const t of sides.values()) t.dispose();
  sides.clear();
  for (const m of roofBars.values()) m.dispose();
  roofBars.clear();
  for (const m of taxiM ?? []) { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); }
  taxiM = null;
  plateMat?.dispose();
  plateMat = null;
  void finishMaterial;
}
void AXLES;
