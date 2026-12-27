// Detailed car bodies from the picture pack: one half of a body per file, mirrored here, with three
// pictures (shape, colour, finish) and one material that knows paint, glass, lamps and scratches.
// Without the pack `bodyNow` returns null and cars.ts draws its own, simpler shapes.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { packBuffer, packJson, packTexture } from './pack';

export type Lod = 'hi' | 'mid' | 'lo';
type V3 = [number, number, number];

/** What the pack says about a car. Its files look towards −z; ours look towards +z, so x and z change sign. */
interface Info {
  head: V3;
  tail: V3;
  exhaust: V3[];
  plates: { front: { at: V3; n: V3; w: number; h: number }; rear: { at: V3; n: V3; w: number; h: number } };
  bytes: Record<Lod, number>;
}

export interface Rim { n: number; twin?: boolean; steel?: boolean; dark?: boolean }

/** Where the wheels of each body sit (front and rear axle, half track), how big they are and their rims. */
export interface Axles { f: number; r: number; x: number; wr: number; ww: number; rim: Rim }
const A = (f: number, r: number, x: number, arch: number, ww: number, rim: Rim): Axles => ({ f, r, x, wr: arch / 2 - 0.026, ww, rim });
export const AXLES: Record<string, Axles> = {
  camry: A(1.44, -1.385, 0.8, 0.722, 0.235, { n: 10 }),
  chazor: A(1.35, -1.368, 0.79, 0.711, 0.225, { n: 5, twin: true, dark: true }),
  cobalt: A(1.34, -1.28, 0.75, 0.696, 0.197, { n: 7 }),
  damas: A(0.71, -1.13, 0.585, 0.6, 0.155, { n: 8, steel: true }),
  g63: A(1.52, -1.37, 0.835, 0.885, 0.285, { n: 5, twin: true, dark: true }),
  gentra: A(1.33, -1.27, 0.73, 0.66, 0.197, { n: 5, twin: true }),
  gv80: A(1.54, -1.415, 0.845, 0.836, 0.265, { n: 10, twin: true }),
  jolion: A(1.31, -1.39, 0.8, 0.764, 0.225, { n: 5, twin: true, dark: true }),
  m5: A(1.61, -1.372, 0.805, 0.75, 0.275, { n: 10, dark: true }),
  malibu: A(1.48, -1.35, 0.8, 0.726, 0.24, { n: 10 }),
  matiz: A(1.1, -1.24, 0.635, 0.603, 0.155, { n: 8, steel: true }),
  monjaro: A(1.48, -1.365, 0.805, 0.801, 0.245, { n: 5, twin: true }),
  nexia: A(1.31, -1.21, 0.69, 0.639, 0.185, { n: 7 }),
  onix: A(1.36, -1.24, 0.745, 0.675, 0.197, { n: 5, twin: true }),
  p911: A(1.24, -1.21, 0.78, 0.735, 0.29, { n: 5, twin: true }),
  seagull: A(1.25, -1.25, 0.725, 0.637, 0.185, { n: 5, dark: true }),
  song: A(1.4, -1.365, 0.81, 0.783, 0.235, { n: 5, twin: true }),
  spark: A(1.04, -1.335, 0.685, 0.634, 0.17, { n: 7 }),
  tico: A(1.07, -1.265, 0.605, 0.592, 0.145, { n: 8, steel: true }),
  tiggo7: A(1.39, -1.28, 0.79, 0.782, 0.235, { n: 5, twin: true }),
  tracker: A(1.24, -1.33, 0.775, 0.72, 0.215, { n: 5, twin: true }),
  univ: A(1.4, -1.35, 0.79, 0.729, 0.225, { n: 5, twin: true, dark: true }),
  yuanup: A(1.3, -1.32, 0.775, 0.761, 0.215, { n: 5, twin: true }),
  zeekr001: A(1.58, -1.419, 0.86, 0.812, 0.265, { n: 5, twin: true, dark: true }),
};

export interface Body {
  id: string;
  lod: Lod;
  geometry: THREE.BufferGeometry;
  maps: THREE.Texture[];
  info: Info;
  axles: Axles;
}

let infos: Promise<Record<string, Info> | null> | null = null;
const loads = new Map<string, Promise<Body | null>>();
const ready = new Map<string, Body>();

interface Streams { n: number; t: number; p: Int16Array; /** numbers from one corner to the next, for places and for normals */ w: number; nn: Int16Array; ns: number; u: Uint16Array; ix: Uint16Array }
/** The parts of a body file: a header (vertices, triangles, windscreen vertices), then places, normals, uv, corners of the right half. */
function streams(buf: ArrayBuffer): Streams {
  const h = new Uint32Array(buf, 0, 3);
  if (h[0] !== 0xffffffff) {
    const [n, t] = h;
    let at = 12;
    const p = new Int16Array(buf, at, n * 3); at += n * 6;
    const nn = new Int16Array(buf, at, n * 3); at += n * 6;
    const u = new Uint16Array(buf, at, n * 2); at += n * 4;
    return { n, t, p, w: 3, nn, ns: 3, u, ix: new Uint16Array(buf, at, t * 3) };
  }
  // the packed kind: corners, places, normals and uv, each through meshopt
  const [n, t] = [h[1], h[2]], l = new Uint32Array(buf, 12, 4);
  let at = 28;
  const next = (i: number, count: number, size: number, mode: string, filter = 'NONE'): ArrayBuffer => {
    const out = new Uint8Array(count * size);
    MeshoptDecoder.decodeGltfBuffer(out, count, size, new Uint8Array(buf, at, l[i]), mode, filter);
    at += l[i];
    return out.buffer;
  };
  const ix = new Uint16Array(next(0, t * 3, 2, 'TRIANGLES')), p = new Int16Array(next(1, n, 8, 'ATTRIBUTES')), nn = new Int16Array(next(2, n, 8, 'ATTRIBUTES', 'OCTAHEDRAL')), u = new Uint16Array(next(3, n, 4, 'ATTRIBUTES'));
  return { n, t, p, w: 4, nn, ns: 4, u, ix };
}
/** The whole body out of its right half. */
function readBody(buf: ArrayBuffer): THREE.BufferGeometry {
  const { n, t, p, w, nn, ns, u, ix } = streams(buf);
  const pos = new Float32Array(n * 6), nor = new Float32Array(n * 6), uv = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (const half of [0, 1]) {
      const o = half * n + i, s = half ? 1 : -1; // turned by 180°: their +x is our −x
      pos[o * 3] = (s * p[i * w]) / 12000;
      pos[o * 3 + 1] = p[i * w + 1] / 12000;
      pos[o * 3 + 2] = -p[i * w + 2] / 12000;
      nor[o * 3] = (s * nn[i * ns]) / 32767;
      nor[o * 3 + 1] = nn[i * ns + 1] / 32767;
      nor[o * 3 + 2] = -nn[i * ns + 2] / 32767;
      uv[o * 2] = u[i * 2] / 65535;
      uv[o * 2 + 1] = u[i * 2 + 1] / 65535;
    }
  }
  const idx = n * 2 > 65535 ? new Uint32Array(t * 6) : new Uint16Array(t * 6);
  for (let i = 0; i < t * 3; i += 3) {
    idx[i] = ix[i]; idx[i + 1] = ix[i + 1]; idx[i + 2] = ix[i + 2];
    const o = i + t * 3;
    idx[o] = n + ix[i]; idx[o + 1] = n + ix[i + 2]; idx[o + 2] = n + ix[i + 1];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('wear', new THREE.BufferAttribute(new Float32Array(n * 2), 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

let none: THREE.DataTexture | null = null;
function blank(): THREE.DataTexture {
  if (!none) { none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true; }
  return none;
}

export function loadBody(id: string, lod: Lod): Promise<Body | null> {
  const key = id + '/' + lod;
  let p = loads.get(key);
  if (!p) {
    p = (async () => {
      infos ??= packJson<Record<string, Info>>('cars/cars.json');
      const info = (await infos)?.[id];
      if (!info || !AXLES[id]) return null;
      const at = `cars/${id}/${lod}`;
      const [buf, N, Cc, M] = await Promise.all([packBuffer(at + '.bin'), packTexture(at + '-N.webp'), packTexture(at + '-C.webp', { srgb: true }), packTexture(at + '-M.webp')]);
      if (!buf || !N || !Cc || !M) return null;
      await MeshoptDecoder.ready;
      const b: Body = { id, lod, geometry: readBody(buf), maps: [N, Cc, M], info, axles: AXLES[id] };
      ready.set(key, b);
      return b;
    })().catch(() => null);
    loads.set(key, p);
  }
  return p;
}

/** The body if it is already here (any detail will do when the wanted one is not). */
export function bodyNow(id: string, lod: Lod): Body | null {
  return ready.get(id + '/' + lod) ?? ready.get(id + '/mid') ?? ready.get(id + '/lo') ?? ready.get(id + '/hi') ?? null;
}

export interface CoatUniforms {
  uPaint: { value: THREE.Color };
  uBrake: { value: number };
  uLamps: { value: number };
  /** indicators, left and right */
  uInd: { value: THREE.Vector2 };
  /** a picture drawn on the sides of the car: stripes and words */
  uSide: { value: THREE.Texture | null };
  uSideOn: { value: number };
  /** a mark on the back, seen from behind: its place is x0, x1, y0, y1 */
  uTail: { value: THREE.Texture | null };
  uTailOn: { value: number };
  uTailBox: { value: THREE.Vector4 };
}

/** Paint, glass, lamps, chrome and plastic in one material. `fine` adds a clear coat (the player's car). */
export function coatMaterial(b: Body, color: number, fine: boolean, side: THREE.Texture | null = null): THREE.MeshStandardMaterial & { u: CoatUniforms } {
  const m = (fine ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.035 }) : new THREE.MeshStandardMaterial()) as THREE.MeshStandardMaterial & { u: CoatUniforms };
  m.u = {
    uPaint: { value: new THREE.Color(color) }, uBrake: { value: 0 }, uLamps: { value: 0 }, uInd: { value: new THREE.Vector2() },
    uSide: { value: side ?? blank() }, uSideOn: { value: side ? (side.userData.two ? 2 : 1) : 0 },
    uTail: { value: blank() }, uTailOn: { value: 0 }, uTailBox: { value: new THREE.Vector4(0, 1, 0, 1) },
  };
  const box = b.geometry.boundingBox!, info = b.info;
  const place = { uBox: { value: new THREE.Vector4(box.min.z, box.max.z, box.min.y, box.max.y) }, uLampX: { value: new THREE.Vector2(Math.abs(info.head[0]) + 0.02, Math.abs(info.tail[0]) + 0.01) } };
  m.envMapIntensity = fine ? 1.15 : 1;
  m.customProgramCacheKey = () => 'coat-8' + (fine ? 'f' : '');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.u, place, { uShape: { value: b.maps[0] }, uTint: { value: b.maps[1] }, uFinish: { value: b.maps[2] } });
    s.vertexShader = 'attribute float wear;varying float vWear;varying vec2 vSkin;varying vec3 vCar,vBase;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear=wear;vSkin=uv;vCar=position;vBase=normal;');
    s.fragmentShader = `uniform sampler2D uShape,uTint,uFinish;uniform vec3 uPaint;uniform float uBrake,uLamps,uSideOn,uTailOn;uniform vec2 uInd,uLampX;uniform vec4 uBox,uTailBox;uniform sampler2D uSide,uTail;
uniform mat3 normalMatrix;
varying float vWear;varying vec2 vSkin;varying vec3 vCar,vBase;
float gPaint,gGlass,gBright,gOcc,gStick;vec3 gMark;
float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);}
` + s.fragmentShader
      .replace('#include <map_fragment>', `
vec3 shapeT=texture2D(uShape,vSkin).rgb,tintT=texture2D(uTint,vSkin).rgb,finT=texture2D(uFinish,vSkin).rgb;
vec2 side=abs(vBase.x)>.5?vCar.zy:vCar.xz;
float rub=clamp(vWear,0.,1.);
// scratches show as streaks first, then as bare grey metal
float lines=vnoise(vec2(side.x*5.,side.y*95.+vnoise(side*3.)*5.)),chips=vnoise(side*38.);
float scratch=rub>.03?clamp(smoothstep(.80-rub*.42,.86-rub*.30,lines)*smoothstep(.03,.2,rub)+smoothstep(.9-rub*.55,.95-rub*.5,chips)*smoothstep(.18,.5,rub),0.,1.):0.;
gPaint=clamp(shapeT.b*2.-1.,0.,1.);
gGlass=step(shapeT.b,.13);
gOcc=finT.g;
vec3 coat=uPaint;
if(uSideOn>.5&&abs(vBase.x)>.45){float u=(vCar.z-uBox.x)/(uBox.y-uBox.x);if(vCar.x>0.)u=1.-u;float up=(vCar.y-uBox.z)/(uBox.w-uBox.z);if(uSideOn>1.5)up=up*.5+(vCar.x>0.?0.:.5);vec4 pic=texture2D(uSide,vec2(u,up));coat=mix(coat,pic.rgb,pic.a);}
float coatK=mix(.86,.72,smoothstep(.35,.8,dot(uPaint,vec3(.2126,.7152,.0722))));
diffuseColor.rgb=tintT+coat*coatK*gPaint*(1.-scratch)*(1.-.22*rub)+mix(vec3(.30,.295,.285),vec3(.07,.065,.062),smoothstep(.62,.95,rub)*chips)*scratch*gPaint;
gBright=smoothstep(.22,.55,tintT.g)*smoothstep(.17,.13,finT.r);
if(gGlass>.5){diffuseColor.rgb=vec3(.006,.009,.014);if(rub>.25){float cr=smoothstep(.05,.0,abs(vnoise(side*22.)-.5))*smoothstep(.25,.5,rub);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.6,.62),cr*.8);gBright=0.;}}
gStick=0.;gMark=vec3(0.);
if(uTailOn>.5){vec2 t=vec2((uTailBox.y-vCar.x)/(uTailBox.y-uTailBox.x),(vCar.y-uTailBox.z)/(uTailBox.w-uTailBox.z));vec4 pic=texture2D(uTail,clamp(t,0.,1.));
vec2 in01=step(vec2(0.),t)*step(t,vec2(1.));gStick=pic.a*in01.x*in01.y*step(vBase.z,-.02)*step(vCar.z,0.)*(1.-scratch);gMark=pic.rgb;diffuseColor.rgb=mix(diffuseColor.rgb,gMark,gStick);}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(.07,finT.r+scratch*.4);if(gGlass>.5)roughnessFactor=.05;roughnessFactor=mix(roughnessFactor,.5,gStick);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gGlass>.5?.0:max(gBright*.9,mix(0.,.35,gPaint));metalnessFactor*=1.-gStick;')
      .replace('#include <normal_fragment_maps>', `{
float sd=vCar.x<0.?-1.:1.;
vec3 b=normalize(vBase);b.x*=sd;b.z*=-1.;
vec2 q=(shapeT.rg*255.-127.5)/127.5;q*=abs(q);
float k=1./max(1.+b.x,.001),h=sqrt(max(0.,1.-dot(q,q)));
vec3 o=vec3(-b.y,1.-b.y*b.y*k,-b.y*b.z*k)*q.x+vec3(-b.z,-b.y*b.z*k,1.-b.z*b.z*k)*q.y+b*h;
o.x*=sd;o.z*=-1.;
if(b.x>-.96)normal=normalize(normalMatrix*o);
vec3 turn=fwidth(normal);roughnessFactor=min(1.,sqrt(roughnessFactor*roughnessFactor+min(.4,dot(turn,turn)*.5)));
}`)
      .replace('#include <emissivemap_fragment>', `{
float front=clamp((.44-finT.b)*2.273,0.,1.),rear=clamp((finT.b-.56)*2.273,0.,1.);
float red=smoothstep(.30,.16,tintT.g/max(tintT.r,.02));
float dead=1.-smoothstep(.3,.6,rub);
totalEmissiveRadiance=dead*(vec3(1.,.95,.86)*front*front*uLamps*mix(tintT*1.6,vec3(6.),smoothstep(.6,.95,front))
+rear*red*(diffuseColor.rgb*(.08+uLamps*2.2)+uBrake*vec3(3.4,.10,.05)*(.35+finT.g))
+vec3(4.2,1.35,.08)*(vCar.x>0.?uInd.x:uInd.y)*(front*step(uLampX.x,abs(vCar.x))+rear*step(uLampX.y,abs(vCar.x))));
// it throws a little of the street's light back, as such foils do
totalEmissiveRadiance+=gMark*gStick*uLamps*.22;
}`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=gOcc;reflectedLight.indirectSpecular*=mix(.25,1.,gOcc);
reflectedLight.directDiffuse*=mix(1.,gOcc,.35);reflectedLight.directSpecular*=mix(1.,gOcc,.6);`);
    if (fine) {
      s.fragmentShader = s.fragmentShader
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=max(gPaint*(1.-scratch),gGlass)*(1.-gStick*.8);');
    }
  };
  return m;
}

export function disposeBodies(): void {
  for (const b of ready.values()) { b.geometry.dispose(); for (const t of b.maps) { t.dispose(); (t.image as ImageBitmap | null)?.close?.(); } }
  ready.clear();
  loads.clear();
}
