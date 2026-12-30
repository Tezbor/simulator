// Winter: flakes in the air round the camera. What lies on roofs, lawns, trees and at the edge of the road is painted by the
// materials themselves (surface.ts and trees.ts: uSnow).
import * as THREE from 'three';
import { SURF } from './surface';

const VS = `attribute vec4 seed;uniform vec3 uBox;uniform vec4 uRoof;uniform float uT,uK,uPx;varying float vA;
void main(){
  float s=seed.w;vec3 fall=vec3(sin(uT*.31+seed.x*40.)*.35+uT*.55,-uT*(1.15+.9*s),cos(uT*.27+seed.z*40.)*.35+uT*.22);
  fall.xz+=vec2(sin(uT*(1.1+s)+seed.y*60.),cos(uT*(.9+s)+seed.x*50.))*.28;
  vec3 p=mod(seed.xyz*uBox+fall-cameraPosition+uBox*.5,uBox)-uBox*.5+cameraPosition;
  vec4 v=viewMatrix*vec4(p,1.);float d=-v.z;
  gl_Position=p.y<.02||(p.y<8.6&&p.x>uRoof.x&&p.x<uRoof.z&&p.z>uRoof.y&&p.z<uRoof.w)||fract(seed.x*31.+seed.z*17.)>uK?vec4(2.,2.,2.,1.):projectionMatrix*v;
  gl_PointSize=clamp((.055+.065*s)*uPx/max(d,.2),1.3,22.);
  vA=smoothstep(.5,2.,d)*(1.-smoothstep(uBox.x*.36,uBox.x*.5,d));
}`;
const FS = 'uniform vec3 uCol;varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(uCol,vA*(1.-r*r)*.92);}';

/** Is it winter where the player is? December to the end of February. */
export const winter = (d = new Date()): boolean => d.getMonth() === 11 || d.getMonth() < 2;

export class Snow {
  private pts: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private t = Math.random() * 500;
  constructor(private scene: THREE.Scene, few: boolean) {
    const n = few ? 1400 : 5200, s = new Float32Array(n * 4), g = new THREE.BufferGeometry();
    for (let i = 0; i < s.length; i++) s[i] = Math.random();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 4));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, uniforms: { uRoof: SURF.uRoof, uBox: { value: new THREE.Vector3(few ? 34 : 46, 24, few ? 34 : 46) }, uT: { value: 0 }, uK: { value: 0 }, uPx: { value: 900 }, uCol: { value: new THREE.Color(1, 1, 1) } } }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 7;
    scene.add(this.pts);
    SURF.uSnow.value = 1;
  }
  /** It snows harder for a while and then hardly at all, never quite the same. */
  update(dt: number, night: number, cam: THREE.PerspectiveCamera, high: number): void {
    this.t += dt;
    const u = this.pts.material.uniforms;
    u.uT.value = this.t;
    u.uK.value = 0.7 + 0.3 * Math.sin(this.t * 0.021);
    u.uPx.value = high / (2 * Math.tan((cam.fov * Math.PI) / 360));
    (u.uCol.value as THREE.Color).setScalar(0.96 - 0.5 * night);
  }
  dispose(): void { SURF.uSnow.value = 0; this.scene.remove(this.pts); this.pts.geometry.dispose(); this.pts.material.dispose(); }
}
