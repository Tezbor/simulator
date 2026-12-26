// The sky of the realistic picture: panoramas of real clouds from the picture pack (or clouds made
// here when it is missing), blended by the time of day, and the light it throws on everything.
import * as THREE from 'three';
import { packTexture } from './pack';

const VS = `varying vec3 vPos;
void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
// Colours are light, not screen colours: the renderer's tone mapping turns them into the picture.
// `edge` is the colour of the haze at the horizon as the screen shows it, the same as the fog.
const FS = `uniform sampler2D noon,dawn,clouds;uniform vec4 mixes;uniform vec3 edge,edgeLight,sunDir,sunCol,tint;uniform vec3 turn;uniform float night,env,time,veil,glare;
varying vec3 vPos;
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
vec3 pano(sampler2D t,vec3 d,float turn,float gain){
  float u=atan(d.x,d.z)*.15915494+turn,v=1.-asin(clamp(d.y,0.,1.))*.63661977;
  vec3 a=textureLod(t,vec2(fract(u),clamp(v,.004,.994)),0.).rgb;
  // the seam where the picture closes on itself
  float s=min(fract(u),1.-fract(u));if(s<.006){vec3 b=textureLod(t,vec2(fract(u+.012),clamp(v,.004,.994)),0.).rgb;a=mix((a+b)*.5,a,s/.006);}
  return pow(a,vec3(2.2))*gain;
}
void main(){
  vec3 d=normalize(vPos);vec3 up=vec3(d.x,max(d.y,0.),d.z);
  vec3 c=pano(noon,up,turn.x,9.)*mixes.x+pano(dawn,up,turn.y,5.2)*mixes.y+pano(clouds,up,turn.z,5.5)*mixes.z;
  c*=tint;
  float s=max(dot(d,normalize(sunDir)),0.);
  c+=sunCol*(pow(s,350.)*2.+pow(s,24.)*.16+(env<.5?smoothstep(.99985,.99994,s)*60.:pow(s,900.)*8.))*(1.-night);
  if(night>.25&&d.y>0.&&env<.5){vec3 q=d*190.,i=floor(q);float st=hash(i);st=step(.9972,st)*(.35+.65*hash(i+7.))*smoothstep(.34,.06,length(fract(q)-.5));c+=vec3(st)*(night-.25)*(1.-veil)*smoothstep(0.,.3,d.y);}
  // straight into the rising sun
  if(glare>0.&&env<.5)c+=sunCol*glare*(pow(s,14.)*.35+pow(s,110.)*1.6+smoothstep(.9990,.9995,s)*30.);
  // rain clouds, lit from below by the town
  if(veil>0.)c=mix(c,vec3(.010,.012,.020)+vec3(.060,.038,.022)*pow(1.-max(d.y,0.),4.)*(.7+.3*sin(d.x*5.+d.z*3.)),veil);
  if(env>.5){
    vec3 g=edgeLight*vec3(.34,.32,.29);
    c=mix(g,mix(edgeLight,c,smoothstep(0.,.16,d.y)),smoothstep(-.04,.03,d.y));
    gl_FragColor=vec4(c,1.);return;
  }
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb=mix(edge,gl_FragColor.rgb,smoothstep(.005,.2,d.y+.02));
}`;

function flat(r: number, g: number, b: number): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

/** Where the sun stands in each panorama: how far round, 0–1. */
const SUN_AT = { noon: 0.617, dawn: 0.655, clouds: 0.62 };

interface Key { at: number; n: number; d: number; c: number; tint: number; edge: number; light: number; sun: number; sunI: number; env: number; night: number }
// n, d, c: how much of the noon, dawn and cloud panorama; edge: the haze on screen; light: the haze as light
const KEYS: Key[] = [
  { at: 5 * 60, n: 0, d: 0.9, c: 0, tint: 0x8c93b8, edge: 0x59607e, light: 0x59607e, sun: 0xffb27a, sunI: 0.5, env: 0.5, night: 0.6 },
  { at: 6.5 * 60, n: 0.1, d: 0.9, c: 0, tint: 0xfff2e6, edge: 0xdcc0ae, light: 0xd8b9a2, sun: 0xffc48c, sunI: 2.2, env: 0.75, night: 0 },
  { at: 8.5 * 60, n: 0.95, d: 0.05, c: 0, tint: 0xffffff, edge: 0xc3d3e2, light: 0xc3d3e2, sun: 0xffe7c6, sunI: 4.2, env: 0.92, night: 0 },
  { at: 13 * 60, n: 1, d: 0, c: 0, tint: 0xffffff, edge: 0xc4d6e6, light: 0xc9d9e8, sun: 0xfff6e8, sunI: 4.9, env: 1, night: 0 },
  { at: 17 * 60, n: 0.9, d: 0.1, c: 0, tint: 0xfff7ec, edge: 0xd3cfc6, light: 0xd8cdbb, sun: 0xffe2b4, sunI: 4.1, env: 0.92, night: 0 },
  { at: 18.8 * 60, n: 0.15, d: 0.85, c: 0, tint: 0xffe6d2, edge: 0xd9a888, light: 0xcf9a78, sun: 0xffa860, sunI: 2.4, env: 0.7, night: 0.12 },
  { at: 19.8 * 60, n: 0, d: 0.75, c: 0, tint: 0x9d92ae, edge: 0x5c5470, light: 0x54496a, sun: 0xff8a4a, sunI: 0.5, env: 0.42, night: 0.7 },
  { at: 21 * 60, n: 0.02, d: 0.12, c: 0, tint: 0x55618e, edge: 0x1a2136, light: 0x161c30, sun: 0x9db2ff, sunI: 0.32, env: 0.24, night: 1 },
  { at: 24 * 60, n: 0.02, d: 0.08, c: 0, tint: 0x4c5886, edge: 0x141a2c, light: 0x11172a, sun: 0x9db2ff, sunI: 0.28, env: 0.22, night: 1 },
];

const skies = new Map<string, Promise<THREE.Texture | null>>(), here = new Map<string, THREE.Texture>();
const skyFile = (k: string, small: boolean): string => `surfaces/sky-${k}${small ? '-s' : ''}.webp`;
/** The two painted skies: fetched once, shared by every world. */
function skyPicture(k: 'noon' | 'dawn', small: boolean): Promise<THREE.Texture | null> {
  const file = skyFile(k, small);
  let p = skies.get(file);
  if (!p) {
    p = packTexture(file, { aniso: 4 }).then((t) => {
      if (t) { t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; here.set(file, t); }
      return t;
    });
    skies.set(file, p);
  }
  return p;
}
/** Small ones to begin with: the first light must already come from the real sky. */
export const loadSkies = (): Promise<unknown> => Promise.all([skyPicture('noon', true), skyPicture('dawn', true)]);
const watchers = new Set<(k: 'noon' | 'dawn', t: THREE.Texture) => void>();
/** The fine ones, for every sky that wants them. */
export async function fineSkies(): Promise<void> {
  for (const k of ['noon', 'dawn'] as const) { const t = await skyPicture(k, false); if (t) for (const f of watchers) f(k, t); }
}

export class RealSky {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  sunDir = new THREE.Vector3(0.4, 0.7, 0.3);
  sunCol = new THREE.Color();
  sunI = 4;
  night = 0;
  /** 0–1: how much the camera is dazzled by the sun */
  set glare(k: number) { this.mat.uniforms.glare.value = k; }
  /** 0–1: how much of the sky is behind rain clouds */
  set veil(k: number) { this.mat.uniforms.veil.value = k; }
  /** the haze as the screen shows it: the fog must have this colour */
  edge = new THREE.Color();
  envI = 1;
  private pmrem: THREE.PMREMGenerator;
  private envScene = new THREE.Scene();
  private target: THREE.WebGLRenderTarget | null = null;
  private envAt = -1e9;
  private texs: THREE.Texture[] = [];
  private stale = true;

  constructor(private renderer: THREE.WebGLRenderer, small: boolean) {
    const blank = [flat(48, 74, 118), flat(92, 84, 110), flat(100, 108, 112)];
    this.texs.push(...blank);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        noon: { value: blank[0] }, dawn: { value: blank[1] }, clouds: { value: blank[2] }, mixes: { value: new THREE.Vector4(1, 0, 0, 0) },
        edge: { value: this.edge }, edgeLight: { value: new THREE.Color() }, sunDir: { value: this.sunDir }, sunCol: { value: this.sunCol }, tint: { value: new THREE.Color(1, 1, 1) },
        turn: { value: new THREE.Vector3() }, night: { value: 0 }, env: { value: 0 }, time: { value: 0 }, veil: { value: 0 }, glare: { value: 0 },
      },
    });
    const g = new THREE.SphereGeometry(2000, 32, 16);
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.renderOrder = -2;
    this.mesh.frustumCulled = false;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    const em = this.mat.clone();
    em.uniforms = { ...this.mat.uniforms, env: { value: 1 } };
    em.toneMapped = false;
    this.envScene.add(new THREE.Mesh(g, em));
    this.use = (k, t) => { this.mat.uniforms[k].value = t; this.stale = true; };
    for (const k of ['noon', 'dawn'] as const) {
      const t = (small ? undefined : here.get(skyFile(k, false))) ?? here.get(skyFile(k, true));
      if (t) this.use(k, t); else void skyPicture(k, true).then((s) => { if (s && this.mat.uniforms[k].value === blank[k === 'noon' ? 0 : 1]) this.use(k, s); });
    }
    if (!small) watchers.add(this.use);
  }
  private use: (k: 'noon' | 'dawn', t: THREE.Texture) => void;

  setTime(min: number): void {
    let a = KEYS[0], b = KEYS[KEYS.length - 1];
    for (let i = 0; i < KEYS.length - 1; i++) if (min >= KEYS[i].at && min <= KEYS[i + 1].at) { a = KEYS[i]; b = KEYS[i + 1]; break; }
    const k = b.at === a.at ? 0 : Math.max(0, Math.min(1, (min - a.at) / (b.at - a.at)));
    const u = this.mat.uniforms, L = (x: number, y: number): number => x + (y - x) * k, t = new THREE.Color();
    (u.mixes.value as THREE.Vector4).set(L(a.n, b.n), L(a.d, b.d), L(a.c, b.c), 0);
    (u.tint.value as THREE.Color).setHex(a.tint).lerp(t.setHex(b.tint), k);
    // the edge is written to the screen as it is, so it stays in screen colours
    this.edge.setHex(a.edge, THREE.LinearSRGBColorSpace).lerp(t.setHex(b.edge, THREE.LinearSRGBColorSpace), k);
    (u.edgeLight.value as THREE.Color).setHex(a.light).lerp(t.setHex(b.light), k);
    this.sunCol.setHex(a.sun).lerp(t.setHex(b.sun), k);
    this.sunI = L(a.sunI, b.sunI);
    this.envI = L(a.env, b.env);
    this.night = u.night.value = L(a.night, b.night);
    // the sun crosses from east to west; in winter Tashkent's noon it stands about 40° high, here a little higher
    const day = Math.max(0, Math.min(1, (min - 6 * 60) / (14.2 * 60))), ang = day * Math.PI;
    this.sunDir.set(Math.cos(ang) * 0.9, Math.max(0.13, Math.sin(ang) * 0.86), 0.46).normalize();
    const az = Math.atan2(this.sunDir.x, this.sunDir.z) / (Math.PI * 2);
    (u.turn.value as THREE.Vector3).set(SUN_AT.noon - az, SUN_AT.dawn - az, SUN_AT.clouds - az);
    if (Math.abs(min - this.envAt) > 14 || this.stale) this.renderEnv(min);
  }

  private onEnv: ((t: THREE.Texture) => void) | null = null;
  /** the scene that gets its light from this sky */
  scene: THREE.Scene | null = null;
  bind(scene: THREE.Scene): void {
    this.scene = scene;
    this.onEnv = (t) => { scene.environment = t; };
    this.stale = true;
  }

  private renderEnv(min: number): void {
    this.envAt = min;
    this.stale = false;
    const old = this.target;
    this.target = this.pmrem.fromScene(this.envScene, 0, 1, 3000);
    this.onEnv?.(this.target.texture);
    old?.dispose();
  }

  dispose(): void {
    watchers.delete(this.use);
    this.target?.dispose();
    this.pmrem.dispose();
    this.mesh.geometry.dispose();
    this.mat.dispose();
    for (const t of this.texs) t.dispose();
  }
}
