// Buses, vans and the ambulance from the picture pack: whole bodies whose vertices name one of a
// few dozen finishes (lacquer, rubber, chrome, seat cloth, a lamp …), with see-through windows.
import * as THREE from 'three';
import { packBuffer, packJson } from './pack';
import type { Lod } from './bodies';

export type CoachId = 'bus-y12' | 'bus-e9' | 'van-sunray' | 'ambulance';

interface Meta {
  finishes: [number, number, number, number, number, number][];
  vehicles: Record<string, { size: [number, number, number]; levels: Record<string, Record<string, [number, number, number, number]>> }>;
}

/** Front and rear axle and half the track, in our axes (the front looks towards +z). */
export const COACH_AXLES: Record<CoachId, { f: number; r: number; x: number; wr: number }> = {
  'bus-y12': { f: 3.35, r: -2.65, x: 1.06, wr: 0.49 },
  'bus-e9': { f: 2.45, r: -2.4, x: 1.0, wr: 0.42 },
  'van-sunray': { f: 2.0, r: -1.53, x: 0.88, wr: 0.345 },
  ambulance: { f: 1.76, r: -1.6, x: 0.84, wr: 0.34 },
};

export interface Coach {
  id: CoachId;
  lod: Lod;
  size: [number, number, number];
  solid: THREE.BufferGeometry;
  glass: THREE.BufferGeometry | null;
  wheels: THREE.BufferGeometry[];
}

let meta: Promise<Meta | null> | null = null;
const loads = new Map<string, Promise<Coach | null>>();
const ready = new Map<string, Coach>();

function join(buf: ArrayBuffer, parts: [number, number, number, number][], fin: Meta['finishes']): THREE.BufferGeometry {
  let n = 0, t = 0;
  for (const p of parts) { n += p[2]; t += p[3]; }
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 3), tone = new Uint8Array(n * 4), finish = new Uint8Array(n * 4);
  const idx = n > 65535 ? new Uint32Array(t * 3) : new Uint16Array(t * 3);
  let v0 = 0, i0 = 0;
  for (const [at] of parts) {
    const [d, c, wide] = new Uint32Array(buf, at, 3);
    const p = new Int16Array(buf, at + 12, d * 4), q = new Int8Array(buf, at + 12 + d * 8, d * 4);
    const ix = wide ? new Uint32Array(buf, at + 12 + d * 12, c * 3) : new Uint16Array(buf, at + 12 + d * 12, c * 3);
    for (let k = 0; k < d; k++) {
      const o = v0 + k, w = p[k * 4 + 3], f = fin[w & 255];
      // turned by 180° so that the front looks towards +z
      pos[o * 3] = -p[k * 4] / 5000; pos[o * 3 + 1] = p[k * 4 + 1] / 5000; pos[o * 3 + 2] = -p[k * 4 + 2] / 5000;
      nor[o * 3] = -q[k * 4]; nor[o * 3 + 1] = q[k * 4 + 1]; nor[o * 3 + 2] = -q[k * 4 + 2];
      tone[o * 4] = f[0]; tone[o * 4 + 1] = f[1]; tone[o * 4 + 2] = f[2]; tone[o * 4 + 3] = Math.round(f[3] * 255);
      finish[o * 4] = f[4]; finish[o * 4 + 1] = f[5]; finish[o * 4 + 2] = Math.round((((w >> 8) & 127) * 255) / 127);
    }
    for (let k = 0; k < c * 3; k++) idx[i0 + k] = ix[k] + v0;
    v0 += d; i0 += c * 3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
  g.setAttribute('tone', new THREE.BufferAttribute(tone, 4, true));
  g.setAttribute('finish', new THREE.BufferAttribute(finish, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

export function loadCoach(id: CoachId, lod: Lod): Promise<Coach | null> {
  const key = id + '/' + lod;
  let p = loads.get(key);
  if (!p) {
    p = (async () => {
      meta ??= packJson<Meta>('cars/coaches.json');
      const m = await meta, v = m?.vehicles[id];
      if (!m || !v?.levels[lod]) return null;
      const buf = await packBuffer(`cars/${key}.bin`);
      if (!buf) return null;
      const L = v.levels[lod], pick = (...names: string[]) => Object.keys(L).filter((k) => names.includes(k.replace(/\d+$/, ''))).map((k) => L[k]);
      const glass = pick('glass', 'pane');
      const c: Coach = { id, lod, size: v.size, solid: join(buf, pick('body', 'leaf'), m.finishes), glass: glass.length ? join(buf, glass, m.finishes) : null, wheels: pick('wheel').map((w) => join(buf, [w], m.finishes)) };
      ready.set(key, c);
      return c;
    })().catch(() => null);
    loads.set(key, p);
  }
  return p;
}

export function coachNow(id: CoachId, lod: Lod): Coach | null {
  return ready.get(id + '/' + lod) ?? ready.get(id + '/mid') ?? ready.get(id + '/lo') ?? null;
}

export interface CoachUniforms { uBrake: { value: number }; uLamps: { value: number }; uInd: { value: THREE.Vector2 }; uCoat: { value: THREE.Vector4 } }

let glassMat: THREE.MeshStandardMaterial | null = null;
export function coachGlass(): THREE.MeshStandardMaterial {
  glassMat ??= new THREE.MeshStandardMaterial({ color: 0x0b1112, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  return glassMat;
}

/** `coat` repaints everything lacquered (a green city bus); without it the body keeps its own colours. */
export function coachMaterial(coat?: number): THREE.MeshStandardMaterial & { u: CoachUniforms } {
  const m = new THREE.MeshStandardMaterial() as THREE.MeshStandardMaterial & { u: CoachUniforms };
  const c = new THREE.Color(coat ?? 0);
  m.u = { uBrake: { value: 0 }, uLamps: { value: 0 }, uInd: { value: new THREE.Vector2() }, uCoat: { value: new THREE.Vector4(c.r, c.g, c.b, coat === undefined ? 0 : 1) } };
  m.customProgramCacheKey = () => 'coach-1';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.u);
    s.vertexShader = 'attribute vec4 tone,finish;varying vec4 vTone,vFin;varying vec3 vCar;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTone=vec4(pow(tone.rgb,vec3(2.2)),tone.a);vFin=finish;vCar=position;');
    s.fragmentShader = 'uniform float uBrake,uLamps;uniform vec2 uInd;uniform vec4 uCoat;varying vec4 vTone,vFin;varying vec3 vCar;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `diffuseColor.rgb=vTone.rgb;int kind=int(vFin.x+.5),lamp=int(vFin.y+.5);float occ=vFin.z/255.;
if(kind==1&&uCoat.a>.5&&vCar.y>.42)diffuseColor.rgb=mix(uCoat.rgb,vTone.rgb,step(dot(vTone.rgb,vec3(.33)),.05));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(.09,vTone.a);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=kind==3||kind==4?.85:kind==1?.2:0.;')
      .replace('#include <emissivemap_fragment>', `{vec3 e=vec3(0.);
if(lamp==1||lamp==7)e=vec3(5.,4.7,4.2)*uLamps;
if(lamp==2)e=vec3(1.6,.05,.03)*(uLamps*.5+uBrake*2.);
if(lamp==4)e=vec3(4.,1.5,.1)*(vCar.x>0.?uInd.x:uInd.y);
if(lamp==6)e=diffuseColor.rgb*uLamps*1.2;
totalEmissiveRadiance=e;}`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=occ;reflectedLight.indirectSpecular*=occ;reflectedLight.directDiffuse*=mix(1.,occ,.35);reflectedLight.directSpecular*=mix(1.,occ,.6);');
  };
  return m;
}

export function disposeCoaches(): void {
  for (const c of ready.values()) { c.solid.dispose(); c.glass?.dispose(); for (const w of c.wheels) w.dispose(); }
  ready.clear();
  loads.clear();
  glassMat?.dispose();
  glassMat = null;
}
