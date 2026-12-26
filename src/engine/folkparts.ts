// What real people are made of: bodies, clothes, hair and hats from the picture pack, and the three
// materials (skin, cloth, hair) that colour them. folk.ts puts them together and moves them.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { packBuffer, packTexture } from './pack';

type Num = Int8Array | Uint8Array | Int16Array | Uint16Array | Uint32Array | Float32Array;
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export type Meta = Record<string, any>;
export interface Part { meta: Meta; has(n: string): boolean; get(n: string): Num }

const KIND: Record<number, new (b: ArrayBufferLike, o?: number, n?: number) => Num> = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array } as never;
const SIZE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** Open one body part: a GLB whose streams are packed with meshopt and named one by one. */
async function open(buf: ArrayBuffer): Promise<Part> {
  await MeshoptDecoder.ready;
  const dv = new DataView(buf), jl = dv.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))) as Meta, at = 28 + jl;
  const views = (j.bufferViews as Meta[]).map((v) => {
    const c = v.extensions?.EXT_meshopt_compression as Meta | undefined;
    if (!c) return new Uint8Array(buf.slice(at + (v.byteOffset ?? 0), at + (v.byteOffset ?? 0) + v.byteLength));
    const out = new Uint8Array(c.count * c.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, c.count, c.byteStride, new Uint8Array(buf, at + (c.byteOffset ?? 0), c.byteLength), c.mode, c.filter);
    return out;
  });
  const acc = new Map((j.accessors as Meta[]).map((a) => [a.name as string, a]));
  const done = new Map<string, Num>();
  return {
    meta: j.extras as Meta,
    has: (n) => acc.has(n),
    get(n) {
      let r = done.get(n);
      if (r) return r;
      const a = acc.get(n);
      if (!a) throw new Error('no ' + n);
      const K = KIND[a.componentType], w = SIZE[a.type], v = views[a.bufferView], bytes = new K(new ArrayBuffer(8)).BYTES_PER_ELEMENT;
      const stride = (j.bufferViews[a.bufferView].byteStride ?? w * bytes) / bytes;
      const all = new K(v.buffer, 0, Math.floor(v.byteLength / bytes));
      if (stride === w) r = all.subarray(0, a.count * w);
      else {
        r = new K(new ArrayBuffer(a.count * w * bytes));
        for (let i = 0; i < a.count; i++) for (let k = 0; k < w; k++) r[i * w + k] = all[i * stride + k];
      }
      done.set(n, r);
      return r;
    },
  };
}

const parts = new Map<string, Part>(), asked = new Map<string, Promise<unknown>>(), pics = new Map<string, THREE.Texture>();
export const part = (n: string): Part | undefined => parts.get(n);
export const pic = (n: string): THREE.Texture | null => pics.get(n) ?? null;

export function wantPart(n: string): Promise<unknown> {
  let p = asked.get(n);
  if (!p) asked.set(n, (p = packBuffer('people/' + n + '.glb').then(async (b) => { if (b) parts.set(n, await open(b)); }).catch(() => undefined)));
  return p;
}
/** A picture under the name the materials use; `file` may be a smaller copy of it. */
export function wantPic(n: string, srgb: boolean, file = n): Promise<unknown> {
  let p = asked.get('*' + n);
  if (!p) asked.set('*' + n, (p = packTexture('people/' + file + '.webp', { srgb, aniso: 4 }).then((t) => { if (t) pics.set(n, t); }).catch(() => undefined)));
  return p;
}
export function dropParts(): void {
  for (const t of pics.values()) t.dispose();
  pics.clear(); parts.clear(); asked.clear();
}

// ---- pictures drawn here --------------------------------------------------------------------------

function strokes(w: number, h: number, seed: number, draw: (g: CanvasRenderingContext2D, r: () => number) => void): Uint8ClampedArray {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
  let s = seed;
  draw(g, () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; });
  return g.getImageData(0, 0, w, h).data;
}
function sheet(data: Uint8Array, w: number, h: number, repeat = false): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

let locks: THREE.DataTexture | null = null, brows: THREE.DataTexture | null = null;
/** Locks of hair, eight kinds side by side from thick to a few loose strands: shade in red, cover in green. */
function lockSheet(): THREE.DataTexture {
  if (locks) return locks;
  const W = 1024, H = 512, C = W / 8, many = [230, 210, 190, 120, 104, 88, 40, 13], thin = [0.1, 0.16, 0.22, 0.3, 0.34, 0.42, 0.5, 0.55], wide = [0.9, 0.9, 0.8, 0.85, 0.8, 0.75, 0.7, 0.6];
  const run = (cover: boolean): Uint8ClampedArray => strokes(W, H, 71, (g, r) => {
    if (!cover) { g.fillStyle = 'rgb(96,96,96)'; g.fillRect(0, 0, W, H); }
    g.lineCap = 'butt';
    for (let c = 0; c < 8; c++) {
      g.save(); g.beginPath(); g.rect(c * C + 1, 0, C - 2, H); g.clip();
      for (let i = 0; i < many[c]; i++) {
        const x = (r() - 0.5) * wide[c] * 0.94, end = 1 - thin[c] * r() ** 1.6 - 0.03 * r(), start = (c < 3 ? 0.07 : c < 6 ? 0.16 : 0.1) * r() ** 1.2, lean = (r() - 0.5) * 0.16, pinch = 1 - (c < 3 ? 0.22 : 0.38) * r(), wave = r() * 6.3, amp = (r() - 0.3) * 0.05;
        const tone = cover ? 1 : 0.18 + 0.42 * (i / many[c]) + 0.38 * r(), v = Math.round(255 * tone);
        g.strokeStyle = `rgb(${v},${v},${v})`;
        const at = (t: number): number => (c + 0.5) * C + C * (x * (1 - (1 - pinch) * t * t) + lean * t * t * 0.6 + amp * Math.sin(t * 3.1 + wave));
        for (let k = 0; k < 14; k++) {
          const a = start + ((end - start) * k) / 14, b = start + ((end - start) * (k + 1)) / 14;
          g.lineWidth = Math.max(0.35, 1.5 * (k / 14 > 0.72 ? 1 - (k / 14 - 0.72) * 2.7 : 1));
          g.beginPath(); g.moveTo(at(a), a * H); g.lineTo(at(b), b * H); g.stroke();
        }
      }
      g.restore();
    }
  });
  const a = run(false), b = run(true), d = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { d[i * 4] = a[i * 4]; d[i * 4 + 1] = b[i * 4]; d[i * 4 + 3] = 255; }
  return (locks = sheet(d, W, H));
}
/** Four men's and four women's eyebrows, one above the other, from the nose outwards. */
function browSheet(): THREE.DataTexture {
  if (brows) return brows;
  const W = 512, H = 96, N = 8, d = new Uint8Array(W * H * N * 4);
  for (let k = 0; k < N; k++) {
    const man = k < 4, px = strokes(W, H, 40 + k, (g, r) => {
      const n = (man ? 620 : 820) * (0.85 + 0.1 * (k % 4)), bow = man ? 0.06 + 0.05 * (k % 3) : 0.12 + 0.06 * (k % 3), slim = man ? 0.42 + 0.05 * (k % 2) : 0.44;
      for (let i = 0; i < n; i++) {
        const t = Math.min(1, r() ** 0.92), half = (t < 0.12 ? 0.78 + 1.8 * t : 1) * (1 - (1 - slim) * Math.max(0, (t - 0.35) / 0.65) ** 1.25), y = -bow * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.12) / 0.95))) + (r() + r() - 1) * half;
        const up = t < 0.1 ? 1.3 - 3 * t : t < 0.45 ? 1.05 - (t - 0.1) * 1.9 : 0.36 - (t - 0.45) * 0.5, a = (y < 0.15 ? up : up * 0.35 - 0.2) + (r() - 0.5) * 0.34, l = (W / 64) * (man ? 8 : 7) * (0.55 + 0.55 * r()) * 0.8;
        const x = ((t + 0.25) / 1.4) * W, yy = H / 2 + (y * H) / 3.4, v = Math.round(255 * (0.5 + 0.5 * r()));
        g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = (W / 64) * (0.12 + 0.04 * r());
        g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5, yy - Math.sin(a) * l * 0.62, x + Math.cos(a) * l, yy - Math.sin(a) * l); g.stroke();
      }
    });
    for (let i = 0; i < W * H; i++) { const o = (k * W * H + i) * 4; d[o] = d[o + 1] = d[o + 2] = px[i * 4]; d[o + 3] = 255; }
  }
  return (brows = sheet(d, W, H * N));
}

const marks = new Map<string, THREE.Texture>();
/** Badge, name plate, shoulder strap, sleeve patch and the word on the back of a uniform. */
function markSheet(word: string, back: string): THREE.Texture {
  let t = marks.get(word);
  if (t) return t;
  const S = 192, cv = document.createElement('canvas');
  cv.width = S * 5; cv.height = S;
  const g = cv.getContext('2d')!;
  const star = (x: number, y: number, r: number, n: number, c: string, k = 0.45): void => {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n - Math.PI / 2, q = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    g.closePath(); g.fillStyle = c; g.fill();
  };
  const say = (s: string, x: number, y: number, size: number, c: string, w: number): void => {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.font = `800 ${size}px Arial, sans-serif`;
    const m = g.measureText(s).width; if (m > w) g.font = `800 ${(size * w) / m}px Arial, sans-serif`;
    g.fillText(s, x, y);
  };
  g.fillStyle = '#c4cacf'; g.fillRect(0, 0, S, S); star(S / 2, S * 0.44, S * 0.36, 8, '#17305f', 0.7); star(S / 2, S * 0.44, S * 0.16, 5, '#eef1f3');
  g.fillStyle = '#12161d'; g.fillRect(S, 0, S, S); say('AZIMOV', S * 1.5, S / 2, S * 0.2, '#e9ecef', S * 0.84);
  g.fillStyle = back; g.fillRect(S * 2, 0, S * 3, S);
  g.fillStyle = '#8b9cc0'; g.fillRect(S * 2.1, S * 0.46, S * 0.8, S * 0.08); for (const y of [0.27, 0.73]) star(S * 2.7, S * y, S * 0.1, 5, '#e6eaee');
  g.strokeStyle = '#e8edf0'; g.lineWidth = S * 0.035; g.beginPath(); g.arc(S * 3.5, S / 2, S * 0.42, 0, 7); g.stroke(); star(S * 3.5, S * 0.3, S * 0.1, 8, '#e8edf0', 0.6); say(word, S * 3.5, S * 0.58, S * 0.24, '#c4e63a', S * 0.62);
  g.strokeRect(S * 4.06, S * 0.3, S * 0.88, S * 0.4); say(word, S * 4.5, S * 0.51, S * 0.32, '#f2f5f7', S * 0.76);
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4;
  marks.set(word, t);
  return t;
}

// ---- materials ------------------------------------------------------------------------------------

const VS = 'attribute vec4 aux;varying vec4 vAux;varying vec2 vU;\n';
const VSP = '#include <begin_vertex>\nvAux=aux;vU=uv;';
const FS = `varying vec4 vAux;varying vec2 vU;
float ph(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float pn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ph(i),ph(i+vec2(1,0)),f.x),mix(ph(i+vec2(0,1)),ph(i+vec2(1,1)),f.x),f.y);}
mat3 pframe(vec3 e,vec3 n,vec2 st){vec3 a=dFdx(e),b=dFdy(e);vec2 s=dFdx(st),t=dFdy(st);vec3 p=cross(b,n),q=cross(n,a),u=p*s.x+q*t.x,v=p*s.y+q*t.y;float d=max(dot(u,u),dot(v,v));float k=d==0.?0.:inversesqrt(d);return mat3(u*k,v*k,n);}
`;

export interface SkinLook { tone: THREE.Color; hair: THREE.Color; iris: THREE.Color; brow: number; browKind: number; browFull: number; meet: number; beard: number; scalp: number; flush: number; female: boolean; old: number; gloves?: THREE.Color }
export interface SkinPics { face: THREE.Texture | null; faceN: THREE.Texture | null; body: THREE.Texture | null; bodyN: THREE.Texture | null; strands: THREE.Texture | null }

const grey1 = ((): THREE.DataTexture => { const t = new THREE.DataTexture(new Uint8Array([188, 150, 128, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; })();
const flat1 = ((): THREE.DataTexture => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 110, 255]), 1, 1); t.needsUpdate = true; return t; })();
const zero1 = ((): THREE.DataTexture => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; })();

export function skinMaterial(p: SkinPics, m: Meta, l: SkinLook, eye: THREE.Vector3): THREE.MeshStandardMaterial & { shut: { value: number } } {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5 }) as THREE.MeshStandardMaterial & { shut: { value: number } };
  const b = m.brow as Meta, s = m.seam as Meta, bones = m.bones as string[];
  mat.shut = { value: 0 };
  const u = {
    tFace: { value: p.face ?? grey1 }, tFaceN: { value: p.faceN ?? flat1 }, tBody: { value: p.body ?? grey1 }, tBodyN: { value: p.bodyN ?? flat1 }, tStrand: { value: p.strands ?? zero1 }, tBrow: { value: browSheet() },
    uTone: { value: l.tone }, uHair: { value: l.hair }, uIris: { value: l.iris }, uEyeAt: { value: eye }, uShut: mat.shut, uGloves: { value: l.gloves ?? new THREE.Color(0, 0, 0) }, uGloved: { value: l.gloves ? 1 : 0 },
    uGrow: { value: new THREE.Vector4(l.beard, l.scalp, l.brow, l.flush) }, uKind: { value: new THREE.Vector4((l.browKind % 4) + (l.female ? 4 : 0), l.browFull, l.meet, l.old) }, uWoman: { value: l.female ? 1 : 0 },
    uBrowA: { value: new THREE.Vector4(b.u, b.a, b.b, b.c[0]) }, uBrowB: { value: new THREE.Vector4(b.c[1], b.c[2], b.h[0], b.h[1]) },
    uSeamA: { value: new THREE.Vector4(s.v, s.half, s.up[0], s.up[1]) }, uSeamB: { value: new THREE.Vector4(s.up[2], s.low[0], s.low[1], s.low[2]) },
  };
  const lids = [bones.indexOf('lidL'), bones.indexOf('lidR')];
  mat.customProgramCacheKey = () => 'folk-skin-3';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute vec4 seen;varying vec4 vSeen;varying vec3 vRest,vRx,vRy;varying float vLid;uniform vec3 uEyeAt;uniform float uShut;\n' + VS + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
 vLid=dot(skinWeight,vec4(lessThan(abs(skinIndex-${lids[0]}.),vec4(.5)))+vec4(lessThan(abs(skinIndex-${lids[1]}.),vec4(.5))));
 vec3 ball=normalize(position-vec3(sign(position.x)*uEyeAt.x,uEyeAt.yz));float drawn=smoothstep(.2,.6,vLid)*uShut;objectNormal=normalize(mix(objectNormal,ball,drawn));`)
      .replace('#include <begin_vertex>', VSP + 'vRest=position;vSeen=seen;transformed+=ball*drawn*.0006;vRx=normalize(normalMatrix*(skinMatrix*vec4(1.,0.,0.,0.)).xyz);vRy=normalize(normalMatrix*(skinMatrix*vec4(0.,1.,0.,0.)).xyz);');
    sh.fragmentShader = `varying vec4 vSeen;varying vec3 vRest,vRx,vRy;varying float vLid;
uniform sampler2D tFace,tFaceN,tBody,tBodyN,tStrand,tBrow;uniform vec3 uTone,uHair,uIris,uEyeAt,uGloves;uniform float uShut,uGloved,uWoman;uniform vec4 uGrow,uKind,uBrowA,uBrowB,uSeamA,uSeamB;
float fEye=0.,fHead=0.,fGloss=.4,fHair=0.,fShow=0.,fSeam=0.;vec3 fN=vec3(.5,.5,.4),fSoft=vec3(0.,0.,1.);
` + FS + sh.fragmentShader
      .replace('#include <map_fragment>', `
{
 fEye=step(.9374,min(vU.x,vU.y));fHead=step(vU.x,.6995);vec2 dx=dFdx(vU),dy=dFdy(vU);
 if(fEye>.5){
  vec3 b=vRest-vec3(sign(vRest.x)*uEyeAt.x,uEyeAt.yz);float r=atan(length(b.xy),max(1e-4,-b.z)),a=atan(b.y,b.x);
  float iris=1.-smoothstep(.355,.40,r),pupil=1.-smoothstep(.12,.15,r);vec2 c=vec2(cos(a),sin(a));
  float f=pn(c*8.+r*5.)*.55+pn(c*21.+r*9.)*.45;
  vec3 col=uIris*(.45+1.15*f)*(1.-.82*smoothstep(.26,.38,r));col=mix(col,uIris*vec3(1.35,1.,.65)+vec3(.02,.01,0.),.35*(1.-smoothstep(.14,.25,r)));
  vec3 w=mix(vec3(.66,.56,.48),vec3(.46,.26,.21),smoothstep(.5,1.15,r)*.6);w*=1.-.3*smoothstep(.55,.38,r);
  diffuseColor.rgb=mix(w,col,iris)*(1.-.985*pupil);
  float lid=mix(.16,1.,smoothstep(.0062,-.0004,b.y+max(0.,.012*uShut)));diffuseColor.rgb*=lid;fGloss=1.;
 }else{
  vec3 skin;
  if(fHead>.5){vec2 k=vec2(1./.70,1.);skin=textureGrad(tFace,vU*k,dx*k,dy*k).rgb;fN=textureGrad(tFaceN,vU*k,dx*k,dy*k).xyz;}
  else{
   vec2 at=vU;if(at.y<.54){vec2 k=vec2(2.33333,1.85185);at=vec2(at.x-.70,at.y)*k;dx*=k;dy*=k;}
   skin=textureGrad(tBody,at,dx,dy).rgb*mix(vec3(1.075,1.13,1.187),vec3(1.),uWoman);fN=textureGrad(tBodyN,at,dx,dy).xyz;fN.y=1.-fN.y;
  }
  // the fold over the eye and the dark line of the lashes
  float fold=exp(-pow((vLid-.40)/.085,2.))*fHead,lash=smoothstep(.95,.995,vLid)*fHead;
  skin*=1.-fold*mix(.22,.30,uShut)*vec3(.8,1.,1.);skin=mix(skin,uHair*.5+skin*.10,lash*(.72+.2*uWoman));
  float red=clamp((skin.r-skin.g*1.62)*3.4,0.,.6);
  diffuseColor.rgb=skin*uTone;diffuseColor.rgb*=1.+red*(uGrow.w-.4)*vec3(.16,-.46,-.36);
  fGloss=fN.z;fShow=smoothstep(.1,.55,vLid)*uShut*fHead;
  if(fHead>.5){
   vec3 f=vRest-vec3(0.,uEyeAt.yz);float ahead=smoothstep(.02,-.01,f.z),tip=exp(-f.x*f.x/2.2e-4-(f.y+.036)*(f.y+.036)/2.2e-4)*ahead;
   diffuseColor.rgb*=1.+max(tip,vAux.a*.9)*(.45+uGrow.w)*vec3(.10,-.15,-.14);
   float s=textureGrad(tStrand,vU,dx,dy).r,scalp=vAux.b*uGrow.y,beard=vAux.g*uGrow.x;
   // eyebrows
   float bx=(abs(vU.y-uBrowA.x)-uBrowA.y)/(uBrowA.z-uBrowA.y);
   if(bx>-.24&&bx<1.14){
    float h=max(.004,uBrowB.z+uBrowB.w*bx)*uKind.y*mix(1.14,1.26,uWoman),y=(uBrowA.w+bx*(uBrowB.x+bx*uBrowB.y)-vU.x)/h;
    if(abs(y)<1.6){vec2 q=vec2((bx+.25)/1.4,(uKind.x+.5-y/3.4)/8.);float e=smoothstep(1.10,.94,bx)*smoothstep(-.03-.2*uKind.z,.1-.16*uKind.z,bx)*uGrow.z;
     float hairs=texture2D(tBrow,q).r*e*smoothstep(1.6,1.4,abs(y)),soft=textureLod(tBrow,q,3.4).r*.8*e*smoothstep(1.5,1.1,abs(y));
     diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.38,.34,.34)+uHair*.2,min(1.,soft*1.5));diffuseColor.rgb=mix(diffuseColor.rgb,uHair*.85,min(1.,hairs*1.15));fHair=hairs*.8;}
   }
   // scalp under the hair, and the shade of a shaved or growing beard
   float roots=clamp(scalp,0.,.97),strand=clamp(s*(scalp+beard*1.2),0.,1.);
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.58,.61,.68)+uHair*.10,clamp(beard*.55,0.,.85));
   diffuseColor.rgb=mix(diffuseColor.rgb,uHair*(.75+.7*s)*.8+diffuseColor.rgb*.02,roots);diffuseColor.rgb=mix(diffuseColor.rgb,uHair*1.1,strand*.85);fHair=max(fHair,max(strand,max(beard*.4,roots)));
   // the line between the lips
   float mx=abs(vU.y-uSeamA.x)/uSeamA.y;
   if(mx<1.5){float z=min(1.2,mx*mx),up=(vU.x-uSeamA.z-z*(uSeamA.w+z*uSeamB.x))*450.,lo=(uSeamB.y+z*(uSeamB.z+z*uSeamB.w)-vU.x)*450.;fSeam=max(smoothstep(-.75,.05,min(up,lo)),.8*smoothstep(-2.6,-.3,lo)*smoothstep(-.4,.2,up))*(1.-smoothstep(.88,1.05,mx));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.45,.45,.1)))*vec3(.34,.2,.155),fSeam);}
  }else if(uGloved>.5&&vU.y<.54){float g=dot(diffuseColor.rgb,vec3(.4,.5,.1));diffuseColor.rgb=uGloves*(.7+1.1*g);fGloss=.45;}
 }
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=fEye>.5?.06:clamp(.68-.34*(fGloss-.30)/.55+.06*uKind.w+.2*fHair,.34,.92);')
      .replace('#include <normal_fragment_maps>', 'fSoft=normal;if(fEye<.5)normal=normalize(pframe(-vViewPosition,normal,vU)*vec3((fN.xy*2.-1.)*(1.+.3*uKind.w),1.));')
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
float fLit(vec3 l){vec3 x=normalize(vRx),y=normalize(vRy);return max(fShow,smoothstep(.02,.94,vSeen.w*2.-.5+dot(vSeen.xyz*3.-1.5,vec3(dot(x,l),dot(y,l),dot(cross(x,y),l)))));}
void skinDirect(const in IncidentLight l,const in vec3 p,const in vec3 n,const in vec3 v,const in vec3 cn,const in PhysicalMaterial m,inout ReflectedLight o){
 float lit=fLit(l.direction);vec3 w=fEye>.5?vec3(.18):vec3(.20,.14,.11),nl=fEye>.5?vec3(dot(n,l.direction)):vec3(dot(mix(n,fSoft,.7),l.direction),dot(mix(n,fSoft,.4),l.direction),dot(mix(n,fSoft,.25),l.direction));
 vec3 d=clamp((nl+w)/(1.+w),0.,1.);d=d*d*(3.-2.*d)*.35+d*.65;
 o.directDiffuse+=d*pow(vec3(max(lit,.001)),vec3(.86,.96,1.02))*l.color*BRDF_Lambert(m.diffuseColor);
 o.directSpecular+=clamp(dot(n,l.direction),0.,1.)*l.color*lit*BRDF_GGX(l.direction,v,n,m)*(1.-.75*fHair);
}
#undef RE_Direct
#define RE_Direct skinDirect`)
      .replace('#include <aomap_fragment>', `{vec3 x=normalize(vRx),y=normalize(vRy);float open_=max(.74*fShow,clamp(vSeen.w*2.-.5+.62*dot(vSeen.xyz*3.-1.5,vec3(dot(x,fSoft),dot(y,fSoft),dot(cross(x,y),fSoft))),0.,1.)),c=mix(.35,1.,mix(min(vAux.r,open_),open_,max(fHead,fEye)));
 reflectedLight.indirectDiffuse*=c;
 if(fEye<.5)reflectedLight.indirectSpecular*=c*c*mix(.62,.08,fHair)*(1.-fSeam);
 else{reflectedLight.indirectSpecular*=.3*c;float g=smoothstep(.955,.985,dot(reflect(-normalize(vViewPosition),normal),normalize(vec3(-.3,.4,.87)))),lv=dot(reflectedLight.indirectDiffuse+reflectedLight.directDiffuse,vec3(.4))+.05;totalEmissiveRadiance+=g*vec3(.95,1.,1.05)*min(1.,.16+lv*2.6)*.8*(1.-uShut);}}`);
  };
  return mat;
}

export interface ClothLook { dye: THREE.Color[]; inks?: THREE.Color[]; /** a uniform: the picture holds masks everywhere, and marks are sewn on */ service?: { word: string; back: string }; knit?: boolean }

export function clothMaterial(map: THREE.Texture | null, folds: THREE.Texture | null, l: ClothLook): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.86, side: THREE.DoubleSide });
  const black = new THREE.Color(0.02, 0.02, 0.02), inks = l.inks ?? [black, black, black];
  const mode = l.service ? 2 : l.inks ? 1 : 0;
  const u: Record<string, THREE.IUniform> = { tShade: { value: map ?? flat1 }, tFolds: { value: folds ?? flat1 }, uDye: { value: l.dye.map((c) => new THREE.Vector3(c.r, c.g, c.b)) }, uInk: { value: inks.map((c) => new THREE.Vector3(c.r, c.g, c.b)) }, uKnit: { value: l.knit ? 1 : 0 } };
  if (l.service) u.tMarks = { value: markSheet(l.service.word, l.service.back) };
  mat.customProgramCacheKey = () => 'folk-cloth-2' + mode;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = VS + sh.vertexShader.replace('#include <begin_vertex>', VSP);
    sh.fragmentShader = `uniform sampler2D tShade,tFolds${mode === 2 ? ',tMarks' : ''};uniform vec3 uDye[12],uInk[3];uniform float uKnit;float zone=0.,fMetal=0.;\n` + FS + sh.fragmentShader
      .replace('#include <map_fragment>', `
{
 zone=floor(vAux.a*255.+.5);vec3 sh=texture2D(tShade,vU).rgb,dye=uDye[int(clamp(zone,0.,11.))];float shade=sh.g;
 if(zone>.5&&zone<1.5)shade=mix(shade,.5,.85);
 ${mode === 1 ? 'if(zone>9.5){vec3 k=smoothstep(.22,.78,sh);dye=mix(dye,uInk[0],k.r);dye=mix(dye,uInk[1],k.g);dye=mix(dye,uInk[2],k.b);shade=.5;}' : ''}
 ${mode === 2 ? `if(zone<2.5||zone>5.5){float sum=min(1.,sh.r+sh.g+sh.b);vec3 e=clamp(fwidth(sh)*.8,.05,.5),k=smoothstep(.5-e,.5+e,sh);k*=smoothstep(.35,.65,sum)/max(k.r+k.g+k.b,1e-3);
  dye=dye*(1.-k.r-k.g-k.b)+uInk[0]*k.r+uInk[1]*k.g+uInk[2]*k.b;shade=texture2D(tFolds,vU).z*.94;
  vec2 at=(vU-vec2(.32,.75))/.085;if(at.x>0.&&at.x<5.&&at.y>0.&&at.y<1.){dye=texture2D(tMarks,vec2(at.x*.2,at.y)).rgb;shade=.5;fMetal=at.x<1.?.8:0.;}}` : ''}
 dye=mix(dye,vec3(dot(dye,vec3(.3,.55,.15))),.12);
 diffuseColor.rgb=dye*pow(max(shade*2.,.02),1.5)*.95*mix(.34,1.,vAux.r);
}`)
      .replace('#include <roughnessmap_fragment>', 'float leather=float(zone>2.5&&zone<4.5),silk=float(zone>9.5&&zone<10.5);float roughnessFactor=mix(mix(mix(.88,.42,leather),.55,silk),.3,fMetal);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=fMetal;')
      .replace('#include <normal_fragment_maps>', `{vec2 f=(texture2D(tFolds,vU).xy*2.-1.)*vec2(1.,-1.);
 vec2 w=vU*8800.;float near=(1.-smoothstep(.5,1.6,length(fwidth(w))))*(1.-leather),jeans=float(zone>1.5&&zone<2.5);
 vec2 t=mix(.16*vec2(cos(w.x)*(.6+.4*sin(w.y)),cos(w.y)*(.6+.4*sin(w.x))),vec2(.19*cos(w.x*.7+w.y*.7)),jeans);f+=near*t;diffuseColor.rgb*=1.-near*.08;
 normal=normalize(pframe(-vViewPosition,normal,vU)*vec3(f,1.));}`)
      .replace('#include <aomap_fragment>', `{float c=mix(.3,1.,vAux.r),dull=mix(.38,1.,max(max(leather,silk),fMetal));reflectedLight.indirectSpecular*=c*c*dull;reflectedLight.directSpecular*=dull;reflectedLight.indirectDiffuse*=c;
 float g=1.-saturate(dot(normal,normalize(vViewPosition)));reflectedLight.indirectDiffuse+=(reflectedLight.indirectDiffuse+reflectedLight.directDiffuse*.5)*g*g*g*.45*(1.-leather);}`);
  };
  return mat;
}

/** `sharp` lets the edges of strands be smoothed by the screen's antialiasing. */
export function hairMaterial(map: THREE.Texture | null, colour: THREE.Color, sharp: boolean): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.DoubleSide, alphaTest: 0.42 });
  if (sharp) mat.alphaToCoverage = true;
  mat.customProgramCacheKey = () => 'folk-hair-3' + Number(sharp);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tHair: { value: map ?? grey1 }, tLocks: { value: lockSheet() }, uHair: { value: new THREE.Vector3(colour.r, colour.g, colour.b) } });
    sh.vertexShader = VS + sh.vertexShader.replace('#include <begin_vertex>', VSP);
    sh.fragmentShader = 'uniform sampler2D tHair,tLocks;uniform vec3 uHair;float lock_=0.,shell=0.,shine=1.;\n' + FS + sh.fragmentShader
      .replace('#include <map_fragment>', `
{
 float a=vAux.a,shade=.4;vec3 dye=uHair;vec2 dx=dFdx(vU),dy=dFdy(vU);diffuseColor.a=1.;
 if(a>.36&&a<.48){
  lock_=1.;vec4 h=textureGrad(tLocks,vU,dx,dy);vec2 px=dx*vec2(1024.,512.),py=dy*vec2(1024.,512.);float lv=max(0.,.5*log2(max(max(dot(px,px),dot(py,py)),1e-6))),c=h.g*(1.+.28*lv);
  shade=clamp(.10+1.05*h.r,0.,1.);${sharp ? 'diffuseColor.a=clamp((c-.46)/max(fwidth(c),.08)+.5,0.,1.);if(diffuseColor.a<.03)discard;' : 'if(c<.44+.16*(ph(floor(gl_FragCoord.xy))-.5))discard;'}
  dye=dye*(.82+.34*vAux.b)+dye*vec3(.26,.16,.09)*vAux.g*vAux.g;
 }else if(a>.13&&a<.19){if(1.-.72*vAux.g<.42)discard;shade=.42;dye=vec3(.012,.008,.006);
 }else if(a>.25){
  shell=1.;bool beard=a>.6;vec2 g=vU*(beard?vec2(1350.,980.):vec2(1050.));float q=pn(g*1.05+vec2(vAux.b*3.,vAux.b*2.)),far=smoothstep(beard?.8:.6,beard?2.4:1.7,length(fwidth(g))),al;
  if(beard){float f=pn(vec2(g.x*.62+vAux.b*2.6+pn(g*.05)*3.,g.y*.085+vAux.b*3.))*.62+pn(vec2(g.x*1.35-vAux.b*2.6,g.y*.16))*.38,need=mix(1.12,.22,smoothstep(.10,.97,vAux.g))+.30*vAux.b;al=mix(smoothstep(need-.17,need+.15,f),smoothstep(need-.42,need+.26,mix(f,.5,.8)),far);shade=.30+.62*f+.16*vAux.b;}
  else{float e=smoothstep(.10,.55,abs(dot(normalize(vNormal),normalize(vViewPosition)))),c=smoothstep(.10,.80,vAux.g)*(1.22-.95*vAux.b)*mix(1.,e,smoothstep(.12,.5,vAux.b)),n=mix(q,.5,far*.8);al=smoothstep(n-.2,n+.2,c);shade=.29+.26*mix(q,.5,far*.6)+.22*vAux.b;}
  if(al<.10+.80*ph(floor(gl_FragCoord.xy)+floor(vAux.b*61.)*vec2(7.,13.)))discard;
 }else{
  vec4 h=texture2D(tHair,vU);shade=h.r;float al=h.a;
  if(a>.02&&a<.05){float k=smoothstep(.8,2.4,length(fwidth(vU*vec2(2600.,0.))));shade=.34+mix(.32*pn(vU*vec2(2600.,34.)+vAux.r*3.)+.12*pn(vU*vec2(700.,12.)),.22,k);al=1.;}
  else if(vU.y<.80){vec2 w=vU*vec2(1300.,24.);float n=mix(pn(w)*.6+pn(w*vec2(.43,.6)+7.)*.4,.5,smoothstep(.7,2.2,fwidth(w.x)));al=smoothstep(n-.15,n+.15,al*1.36-.18);}
  else if(vU.x>.5){shade=.40+.14*pn(vU*vec2(900.,10.));al=min(1.,al*1.5);}
  if(al<alphaTest)discard;
 }
 vec3 lit=dye*pow(max(shade*2.,.02),1.5);diffuseColor.rgb=lit/(1.+.85*lit)*mix(.25,1.,vAux.r)*mix(1.,.8,lock_);
 if(shell<.5&&a<.05)diffuseColor.rgb*=mix(.3,1.,smoothstep(-.35,.25,dot(normalize(vNormal),normalize(vViewPosition))));
 shine=vAux.r*vAux.r;
}`)
      .replace('#include <alphatest_fragment>', '')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(vNormal);if(dot(normal,normalize(vViewPosition))<0.)normal=normalize(mix(-normal,normal,.3));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.62,.46,lock_);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular*=.35*shine;reflectedLight.directSpecular*=(shell>.5?.10:.55)*shine;reflectedLight.indirectDiffuse*=mix(.35,1.,vAux.r);');
  };
  return mat;
}
