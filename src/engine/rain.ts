// A wet night: drops in the air that catch every lamp, splashes on the ground, haze in the headlights,
// and a road that mirrors what stands above it. All of it runs on its own clock, so it can hang still.
import * as THREE from 'three';
import { GLOW } from './nightlights';
import { SURF } from './surface';

const HASH = 'vec2 h2(float a,float b){return fract(sin(vec2(a*127.1+b*311.7,a*269.5+b*183.3))*43758.5453);}\n';
const LIGHT = `uniform vec3 uSky,uHead,uAim,uLamp[LN];uniform float uBeam,uStill;
vec3 lit(vec3 p){
  vec3 c=uSky*(1.+2.5*uStill);
  for(int i=0;i<LN;i++){vec3 l=uLamp[i]-p;c+=vec3(1.,.77,.46)*2.6/(1.+dot(l,l)*.22);}
  vec3 o=p-uHead;float a=length(o),al=dot(o/max(a,.01),uAim);
  return c+vec3(1.,.93,.80)*uBeam*smoothstep(.80,.985,al)*3.6/(1.+a*a*.016);
}
`;
const DROP_VS = `attribute vec4 seed;uniform vec3 uBox,uWind;uniform float uT,uLen,uWide,uPx,uK;varying vec2 vQ;varying vec3 vC;
${LIGHT}
void main(){
  vec3 vel=vec3(uWind.x,-8.4-2.8*seed.w,uWind.z),p=mod(seed.xyz*uBox+vel*uT-cameraPosition+uBox*.5,uBox)-uBox*.5+cameraPosition,v=p-cameraPosition;
  float d=length(v),w=max(uWide,d*uPx*.6);
  vec3 dir=normalize(vel),side=normalize(cross(dir,v));
  vQ=position.xy;vC=lit(p)*(uWide/w)*smoothstep(.5,2.4,d);
  vec4 q=projectionMatrix*viewMatrix*vec4(p+side*w*position.x-dir*uLen*(.6+.7*seed.w)*position.y*.5,1.);
  gl_Position=p.y<.03||fract(seed.x*41.+seed.z*17.)>uK?vec4(2.,2.,2.,1.):q;
}`;
const DROP_FS = 'varying vec2 vQ;varying vec3 vC;void main(){float r=dot(vQ,vQ);if(r>1.)discard;gl_FragColor=vec4(vC*(1.-r)*(.34+.5*pow(1.-r,3.)),1.);}';
const SPLASH_VS = `attribute vec4 seed;uniform vec3 uBox;uniform float uT,uK;varying vec2 vQ;varying vec3 vC;varying float vF;
${HASH}${LIGHT}
void main(){
  float n=uT*3.1*(.8+.4*seed.z)+seed.x*31.,i=floor(n);vF=n-i;
  vec2 q=mod(h2(seed.x+i*.071,seed.y+i*.013)*uBox.xz-cameraPosition.xz+uBox.xz*.5,uBox.xz)-uBox.xz*.5+cameraPosition.xz;
  vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),p=vec3(q.x,.012,q.y);float s=(.013+.022*seed.w)*(.5+vF);
  vQ=position.xy;vC=lit(p)*(1.-vF);
  gl_Position=seed.w>uK?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p+r*position.x*s+vec3(0.,1.,0.)*(position.y+1.)*s*2.6*vF*(1.3-vF),1.);
}`;
const SPLASH_FS = 'varying vec2 vQ;varying vec3 vC;varying float vF;void main(){float y=vQ.y*.5+.5,x=abs(vQ.x),a=smoothstep(.30,.0,abs(x-(.18+.62*y)))*smoothstep(1.,.35,y)+smoothstep(.25,0.,x)*smoothstep(.7,.0,y)*.6;gl_FragColor=vec4(vC*a*.17,1.);}';
// the air around a lamp shines when it rains; a headlight that looks at us has rays
const HALO_VS = `attribute float n;uniform vec3 uHead,uAim,uLamp[LN];uniform float uBeam,uK,uSide;varying vec2 vQ;varying vec4 vC;
void main(){
  int i=int(n+.5);vec3 p;float s,ray=0.;vec3 c;
  if(i<LN){p=uLamp[i];s=2.1;c=vec3(1.,.70,.38)*.46;}
  else{vec3 r=vec3(uAim.z,0.,-uAim.x);p=uHead+r*(i==LN?uSide:-uSide);vec3 e=normalize(cameraPosition-p);float f=max(dot(e,normalize(vec3(uAim.x,0.,uAim.z))),0.);s=1.5;ray=1.;c=vec3(1.,.93,.82)*uBeam*(pow(f,6.)*1.1+pow(f,60.)*1.6);p+=e*.5;}
  vQ=position.xy;vC=vec4(c*uK,ray);vec4 m=viewMatrix*vec4(p,1.);m.xy+=position.xy*s;gl_Position=projectionMatrix*m;
  if(ray>.5)gl_Position.z=-.998*gl_Position.w; // the road does not cut a glare in two
}`;
const HALO_FS = 'varying vec2 vQ;varying vec4 vC;void main(){float r=length(vQ);if(r>1.)discard;float a=pow(1.-r,2.4)*.55+pow(1.-r,9.)*.9;if(vC.a>.5){vec2 q=abs(vQ);a+=(exp(-q.y*42.)*pow(1.-q.x,3.)*.55+exp(-q.x*70.)*pow(1.-q.y,5.)*.2);}gl_FragColor=vec4(vC.rgb*a,1.);}';
const CONE_VS = 'varying vec3 vN,vV;varying float vL;void main(){vec4 m=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-m.xyz;vL=uv.y;gl_Position=projectionMatrix*m;}';
const CONE_FS = 'uniform float uBeam;varying vec3 vN,vV;varying float vL;void main(){float r=abs(dot(normalize(vN),normalize(vV))),d=1.-vL;gl_FragColor=vec4(vec3(1.,.93,.80)*uBeam*pow(r,2.4)*pow(1.-d,2.2)*smoothstep(0.,.02,d)*.16,1.);}';

/** The headlights the drops shine in. */
export interface Beam { x: number; z: number; heading: number; /** metres from the middle to the lamps */ ahead: number; power: number }

export class Rain {
  private t = 0;
  readonly group = new THREE.Group();
  private cones: THREE.Mesh[] = [];
  private u: Record<string, THREE.IUniform>;
  private box = new THREE.Vector3(19, 10, 19);
  private pick = 9;
  private n: number;
  private trash: { dispose(): void }[] = [];

  constructor(private scene: THREE.Scene, few: boolean, private lamps: () => { x: number; y: number; z: number }[]) {
    this.n = few ? 4 : 8;
    this.u = {
      uBox: { value: this.box }, uWind: { value: new THREE.Vector3(1.1, 0, 0.5) }, uT: { value: 0 }, uK: { value: 0 }, uLen: { value: 0.4 }, uWide: { value: 0.0017 }, uPx: { value: 0.001 },
      uSky: { value: new THREE.Color(0.15, 0.17, 0.22) }, uStill: { value: 0 }, uHead: { value: new THREE.Vector3() }, uAim: { value: new THREE.Vector3(0, 0, 1) }, uSide: { value: 0.58 }, uBeam: { value: 0 }, uLamp: { value: Array.from({ length: this.n }, () => new THREE.Vector3(0, -999, 0)) },
    };
    const quad = new THREE.PlaneGeometry(2, 2), many = (count: number, vs: string, fs: string, row = false): void => {
      const g = new THREE.InstancedBufferGeometry(), s = new Float32Array(count * 4), m = new THREE.ShaderMaterial({ vertexShader: `#define LN ${this.n}\n` + vs, fragmentShader: fs, uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
      g.index = quad.index; g.setAttribute('position', quad.getAttribute('position'));
      for (let i = 0; i < s.length; i++) s[i] = Math.random();
      if (row) g.setAttribute('n', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => i), 1)); else g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4));
      g.instanceCount = count;
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.renderOrder = 8;
      this.group.add(mesh); this.trash.push(g, m);
    };
    many(few ? 1500 : 5200, DROP_VS, DROP_FS);
    many(few ? 160 : 460, SPLASH_VS, SPLASH_FS);
    many(this.n + 2, HALO_VS, HALO_FS, true);
    const cone = new THREE.CylinderGeometry(0.07, 1.5, 11, 20, 1, true).translate(0, -5.5, 0).rotateX(-Math.PI / 2 + 0.035), mat = new THREE.ShaderMaterial({ vertexShader: CONE_VS, fragmentShader: CONE_FS, uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    for (let i = 0; i < 2; i++) { const c = new THREE.Mesh(cone, mat); c.renderOrder = 8; this.cones.push(c); this.group.add(c); }
    this.trash.push(cone, mat);
    this.group.visible = false;
    scene.add(this.group);
  }

  /** `dt` is the time of the picture: slowed down with everything else. `k` 0–1 how hard it rains, `tempo` 1 for real time. */
  update(dt: number, tempo: number, k: number, cam: THREE.PerspectiveCamera, pixels: number, beam: Beam | null): void {
    const u = this.u;
    this.group.visible = k > 0.01;
    this.t += dt;
    SURF.uDrops.value = k > 0.05 ? this.t : -1;
    if (!this.group.visible) return;
    u.uT.value = this.t; u.uK.value = k;
    // what the eye sees of a falling drop is its path; when time stops it is a bead of glass
    u.uLen.value = 0.022 + 0.42 * Math.min(1, tempo * 1.2);
    u.uWide.value = 0.0017 + 0.0052 * Math.max(0, 1 - tempo * 3);
    u.uStill.value = Math.max(0, 1 - tempo * 3);
    u.uPx.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(1, pixels);
    const b = u.uBeam.value = beam?.power ?? 0;
    for (const c of this.cones) c.visible = b > 0.01;
    if (beam) {
      const f = Math.sin(beam.heading), c = Math.cos(beam.heading);
      u.uHead.value.set(beam.x + f * beam.ahead, 0.66, beam.z + c * beam.ahead); u.uAim.value.set(f, -0.05, c).normalize();
      this.cones.forEach((m, i) => { const s = (i ? 1 : -1) * 0.56; m.position.set(beam.x + f * beam.ahead + c * s, 0.66, beam.z + c * beam.ahead - f * s); m.rotation.y = beam.heading; });
    }
    if (++this.pick > 8) {
      this.pick = 0;
      const p = cam.position, near = this.lamps().map((l) => ({ l, d: (l.x - p.x) ** 2 + (l.z - p.z) ** 2 })).sort((a, z) => a.d - z.d);
      (u.uLamp.value as THREE.Vector3[]).forEach((v, i) => { const q = near[i]?.l; if (q) v.set(q.x, q.y, q.z); });
      SURF.uLampAt.value.forEach((v, i) => { const q = near[i]?.l; if (q && i < this.n) v.set(q.x, q.y, q.z); else v.set(0, -999, 0); });
    }
  }
  /** After a cut the lamps are others. */
  cut(): void { this.pick = 9; }

  dispose(): void { this.scene.remove(this.group); for (const t of this.trash) t.dispose(); SURF.uDrops.value = -1; SURF.uLampK.value = 0; }
}

/** The world upside down, for water to show. */
export class Mirror {
  private rt: THREE.WebGLRenderTarget;
  private cam = new THREE.PerspectiveCamera();
  private size = new THREE.Vector2();

  constructor(private few: boolean) {
    // written exactly as the screen would be, so that every material keeps the one shader it already has; the road turns it back into light
    this.rt = new THREE.WebGLRenderTarget(4, 4, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    (this.rt as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    SURF.uGlass.value = this.rt.texture;
  }

  /** Draws it; `hide` is left out. Call before the picture itself. */
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera, sky: THREE.Object3D, hide: THREE.Object3D[]): void {
    r.getDrawingBufferSize(this.size);
    const k = Math.min(this.few ? 0.4 : 0.5, (this.few ? 480 : 960) / this.size.x), w = Math.max(8, Math.round(this.size.x * k)), h = Math.max(8, Math.round(this.size.y * k)), c = this.cam;
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    eye.updateMatrixWorld();
    _m.extractRotation(eye.matrixWorld);
    _a.setFromMatrixPosition(eye.matrixWorld);
    _b.set(0, 0, -1).applyMatrix4(_m).add(_a);
    c.position.set(_a.x, -_a.y, _a.z);
    c.up.set(0, 1, 0).applyMatrix4(_m); c.up.y *= -1; c.up.negate();
    c.lookAt(_b.x, -_b.y, _b.z);
    c.updateMatrixWorld();
    c.projectionMatrix.copy(eye.projectionMatrix); c.projectionMatrixInverse.copy(eye.projectionMatrixInverse);
    SURF.uGlassM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const was = hide.map((o) => o.visible), shadows = r.shadowMap.autoUpdate, glow = GLOW.scale.value, wet = SURF.uWetness.value;
    hide.forEach((o) => { o.visible = false; });
    sky.position.copy(c.position);
    r.shadowMap.autoUpdate = false; GLOW.scale.value = glow * k; SURF.uWetness.value = 0;
    r.setRenderTarget(this.rt);
    r.render(scene, c);
    r.setRenderTarget(null);
    r.shadowMap.autoUpdate = shadows; GLOW.scale.value = glow; SURF.uWetness.value = wet;
    hide.forEach((o, i) => { o.visible = was[i]; });
  }

  dispose(): void { this.rt.dispose(); SURF.uGlass.value = null; SURF.uWetness.value = 0; }
}
const _m = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
