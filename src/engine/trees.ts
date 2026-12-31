// Street trees out of the picture pack: a trunk with real bark (whitewashed at the foot, as in
// Tashkent) and a crown of branch pictures that point outwards, lit as one round crown and moved by the wind.
import * as THREE from 'three';
import { mulberry32 } from '../shared/dom';
import { improve, packTexture } from './pack';
import { SURF } from './surface';
import { THIN, gone } from './melt';

/** 0 plane tree, 1 poplar, 2 juniper, 3 elm, 4 lime, 5 a bush */
export const TREE_KINDS = 6, BUSH = 5;
interface Kind { cells: [number, number][]; cards: number; trunk: [number, number, number]; y0: number; y1: number; len: [number, number]; lean: [number, number]; wide: number; bark: 0 | 1; wash: number }
// cells: column and row in the 4 × 4 sheet; len and lean run from the lowest branches to the top
const KINDS: Kind[] = [
  { cells: [[0, 0], [1, 0]], cards: 26, trunk: [0.24, 0.13, 5.6], y0: 2.5, y1: 6.3, len: [3.7, 3.0], lean: [1.35, 0.2], wide: 1.05, bark: 0, wash: 1.35 },
  { cells: [[3, 0], [1, 1]], cards: 24, trunk: [0.19, 0.08, 9.5], y0: 1.6, y1: 9.6, len: [2.4, 2.3], lean: [0.62, 0.12], wide: 0.9, bark: 1, wash: 1.3 },
  { cells: [[2, 2], [3, 2]], cards: 20, trunk: [0.16, 0.05, 5.2], y0: 0.5, y1: 5.0, len: [2.1, 1.5], lean: [1.0, 0.1], wide: 0.95, bark: 1, wash: 0 },
  { cells: [[0, 2], [0, 3]], cards: 26, trunk: [0.2, 0.1, 5.0], y0: 2.3, y1: 5.6, len: [3.3, 2.7], lean: [1.3, 0.2], wide: 1.05, bark: 1, wash: 1.35 },
  { cells: [[2, 1], [0, 1]], cards: 24, trunk: [0.18, 0.09, 4.4], y0: 2.1, y1: 4.9, len: [2.9, 2.5], lean: [1.25, 0.2], wide: 1.0, bark: 1, wash: 1.3 },
  { cells: [[2, 1], [0, 1]], cards: 17, trunk: [0.03, 0.02, 0.5], y0: 0.06, y1: 0.6, len: [1.15, 1.0], lean: [1.22, 0.2], wide: 1.05, bark: 1, wash: 0 },
];
/** how far a crown reaches and how high it stands, for shadows drawn flat on the ground */
export const CROWN: [number, number][] = [[3.6, 5.6], [1.6, 6.5], [1.9, 3], [3.3, 5], [2.9, 4.4], [1.1, 0.6]];

let map: THREE.Texture | null = null, relief: THREE.Texture | null = null, first: Promise<void> | null = null, fine: Promise<void> | null = null;
const leaves = (e: string): Promise<THREE.Texture | null> => packTexture(`surfaces/tree${e}.webp`, { srgb: true, aniso: 2 }), bumps = (e: string): Promise<THREE.Texture | null> => packTexture(`surfaces/tree-n${e}.webp`, { aniso: 2 });
/** The small pictures; `fineTrees` puts the large ones in their place on a large screen. */
export function loadTrees(): Promise<void> {
  return (first ??= Promise.all([leaves('-s'), bumps('-s')]).then(([a, b]) => { map = a; relief = b; }));
}
export function fineTrees(): Promise<void> {
  return (fine ??= (async () => { await loadTrees(); improve(map, await leaves('')); improve(relief, await bumps('')); })());
}
export const hasTrees = (): boolean => !!map && !!relief;

export function treeGeometry(kind: number, few: boolean): THREE.BufferGeometry {
  const K = KINDS[kind], rnd = mulberry32(31 + kind * 7);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], part: number[] = [], idx: number[] = [];
  const cy = (K.y0 + K.y1) / 2 + 0.8, ry = (K.y1 - K.y0) / 2 + K.len[1], rx = K.len[0] * Math.sin(K.lean[0]) + 0.4;
  // ---- trunk ----
  const sides = few ? 5 : 8, rings = 5;
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, y = t * K.trunk[2], r = K.trunk[0] + (K.trunk[1] - K.trunk[0]) * t + (j === 0 ? 0.09 : 0);
    const ox = Math.sin(t * 2.6 + kind) * 0.1 * t, oz = Math.cos(t * 2.1 + kind * 2) * 0.1 * t;
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(ox + c * r, y, oz + s * r); nor.push(c, 0.05, s);
      uv.push((i / sides) * 1.0, y * 0.42);
      part.push(1 + K.bark, K.wash, 0.35 + 0.65 * Math.min(1, Math.max(0, 1 - (y - K.y0) / 2)));
      if (j < rings && i < sides) { const n = j * (sides + 1) + i; idx.push(n, n + sides + 1, n + 1, n + 1, n + sides + 1, n + sides + 2); }
    }
  }
  // ---- branches: pictures that grow out of the trunk ----
  const N = few ? Math.round(K.cards * 0.55) : K.cards, golden = 2.39996;
  const d = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), az = i * golden + rnd() * 0.5, lean = K.lean[0] + (K.lean[1] - K.lean[0]) * Math.pow(t, 0.85) + (rnd() - 0.5) * 0.25;
    const L = (K.len[0] + (K.len[1] - K.len[0]) * t) * (0.86 + rnd() * 0.3) * (few ? 1.18 : 1), W = (L * K.wide) / 2;
    const y = K.y0 + (K.y1 - K.y0) * t;
    d.set(Math.cos(az) * Math.sin(lean), Math.cos(lean), Math.sin(az) * Math.sin(lean));
    b.set(d.x * 0.1, y, d.z * 0.1);
    // the card stands across the branch, rolled a little so that no two lie alike
    s.crossVectors(d, up.set(0, 1, 0));
    if (s.lengthSq() < 1e-3) s.set(1, 0, 0);
    s.normalize().applyAxisAngle(d, (rnd() - 0.5) * 1.9 + (t > 0.8 ? rnd() * 3 : 0));
    const [cx, cyy] = K.cells[i % K.cells.length], flip = rnd() < 0.5, u0 = (cx + 0.012) / 4, u1 = (cx + 0.988) / 4, v0 = (cyy + 0.99) / 4, v1 = (cyy + 0.012) / 4;
    const n = pos.length / 3;
    for (const [a, c] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      const x = b.x + d.x * L * c + s.x * W * a, yy = b.y + d.y * L * c + s.y * W * a, z = b.z + d.z * L * c + s.z * W * a;
      pos.push(x, yy, z);
      const ex = x / rx, ey = (yy - cy) / ry + 0.18, ez = z / rx, l = Math.hypot(ex, ey, ez) || 1;
      nor.push(ex / l, ey / l, ez / l);
      uv.push((a < 0) !== flip ? u0 : u1, c ? v1 : v0);
      // how open to the sky this corner is
      part.push(0, 0, Math.min(1, 0.22 + 0.8 * Math.min(1.1, Math.hypot(ex, (yy - cy) / ry, ez))));
    }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 3));
  g.setIndex(idx);
  return g;
}

const SWAY = `
#ifdef USE_INSTANCING
{vec2 st=instanceMatrix[3].xz;float hgt=max(0.,transformed.y-1.5);float w=sin(uClock*1.1+st.x*.21+st.y*.13)+.5*sin(uClock*2.7+st.x*.5);
transformed.xz+=vec2(.006,.004)*w*hgt;if(part.x<.5)transformed+=vec3(.022,.03,.022)*sin(uClock*3.1+position.zxy*2.3+st.x)*(uv.y>0.?1.:0.);}
#endif`;

/** `tint` comes from the instance colour. */
export function treeMaterial(sharp: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.72, metalness: 0, alphaToCoverage: sharp });
  m.customProgramCacheKey = () => 'tree-8';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uClock: SURF.uClock, uSnow: SURF.uSnow, uSunAt: SURF.uSunAt, uRelief: { value: relief } });
    s.vertexShader = 'attribute vec3 part;uniform float uClock;varying vec3 vPart;varying float vHigh;varying vec3 vAt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart=part;vHigh=position.y;' + SWAY + '\n#ifdef USE_INSTANCING\nvAt=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nvAt=transformed;\n#endif');
    s.fragmentShader = 'uniform sampler2D uRelief;uniform float uSnow;uniform vec3 uSunAt;varying vec3 vPart,vAt;varying float vHigh;float gLeaf=0.;vec3 gBump=vec3(0.,0.,1.);\n' + s.fragmentShader
      .replace('#include <map_fragment>', `
gLeaf=1.-step(.5,vPart.x);vec4 px;
if(gLeaf>.5){
  px=texture2D(map,vMapUv,-.6);gBump=texture2D(uRelief,vMapUv,-.6).rgb*2.-1.;
  vec2 tx=vMapUv*vec2(textureSize(map,0));float mip=max(0.,.5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx)))));
  px.a*=1.+mip*.16;
  // a card seen from its edge would show as a squeezed band of leaves: let it thin out instead
  vec3 flat_=normalize(cross(dFdx(vAt),dFdy(vAt)));px.a*=smoothstep(.14,.42,abs(dot(flat_,normalize(cameraPosition-vAt))))*${THIN};
}else{
  vec2 b=vec2((vPart.x>1.5?3.:2.)/4.+fract(vMapUv.x)*.246+.002,.752+fract(vMapUv.y)*.246);
  px=textureGrad(map,b,dFdx(vMapUv)*.25,dFdy(vMapUv)*.25);px.a=${gone(2.6, 5.4)}?0.:1.;
  float wash=smoothstep(vPart.y+.06,vPart.y-.02,vHigh+px.g*.15);px.rgb=mix(px.rgb*vec3(1.05,1.,.92),vec3(.86,.85,.80)*(.75+.5*px.g),wash*.92);
}
diffuseColor*=px;`)
      .replace('#include <color_fragment>', '#if defined(USE_COLOR)||defined(USE_INSTANCING_COLOR)\nif(gLeaf>.5)diffuseColor.rgb*=vColor.rgb;\n#endif\nif(uSnow>.002){float h=fract(sin(dot(floor(vAt*4.),vec3(12.9,78.2,37.7)))*4375.5);if(gLeaf>.5){if(h<.34*uSnow)discard;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.19,.14)*(.7+.6*h),.8*uSnow);}float u=smoothstep(.05,.6,gBump.y)*.6+.3*smoothstep(.45,.9,h);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.81,.88),clamp(u,0.,.9)*uSnow*(gLeaf>.5?1.:.22));}')
      // both sides of a leaf card take the light of the crown it belongs to
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal+(gLeaf>.5?vec3(gBump.xy*.75,0.):vec3(gBump.xy*.0,0.)));vec3 nonPerturbedNormal=normal;float faceDirection=1.;')
      .replace('#include <aomap_fragment>', `{float open=vPart.z;reflectedLight.indirectDiffuse*=(gLeaf>.5?1.25:1.)*(.25+.75*open);reflectedLight.indirectSpecular*=.35*open;
if(gLeaf>.5){vec3 v=normalize(cameraPosition-vAt);float through=pow(max(0.,dot(-v,normalize(uSunAt))),3.);reflectedLight.directDiffuse*=.55+.6*open;
#if NUM_DIR_LIGHTS>0
reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*vec3(1.05,1.1,.45)*(.07+.42*through)*open;
#endif
}}`);
  };
  return m;
}
/** The shadow of a crown sways with it. */
export function treeDepth(): THREE.MeshDepthMaterial {
  return new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42, side: THREE.DoubleSide });
}

export function disposeTrees(): void {
  map?.dispose(); relief?.dispose();
  map = relief = null;
}
