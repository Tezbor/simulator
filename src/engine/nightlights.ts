// Light in the dark: a real spotlight in front of the player's car, soft pools of light on the road in
// front of the others, and the glow around every lamp. All of it is off by day and costs nothing then.
import * as THREE from 'three';
import { canvasTexture } from './geo';

const VS = `attribute vec4 aim;attribute vec3 tint;uniform float night,scale;varying vec3 vC;
void main(){
  vec3 w=(modelMatrix*vec4(position,1.)).xyz,c=normalize(cameraPosition-w);
  float face=dot(aim.xyz,aim.xyz)<.5?1.:smoothstep(-.02,.55,dot(aim.xyz,c));
  vec4 m=viewMatrix*vec4(w+c*.5,1.);float d=max(.1,-m.z);
  vC=tint*face*night*exp(-d*.0035);gl_Position=projectionMatrix*m;
  gl_PointSize=face*night<.01?0.:clamp(aim.w*scale/d,1.5,150.);
}`;
const FS = `varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float a=pow(1.-r,2.6)*.55+smoothstep(.2,.02,r)*.9;gl_FragColor=vec4(vC*a,1.);}`;

/** Shared by every glow in the scene. */
export const GLOW = { night: { value: 0 }, scale: { value: 800 } };
export function glowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: GLOW, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
}
export interface Lamp { x: number; y: number; z: number; /** where it shines; 0,0,0 is all round */ ax?: number; ay?: number; az?: number; size: number; color: number }
/** Lamps that never move: street lights, signs. */
export function glowPoints(lamps: Lamp[], mat: THREE.ShaderMaterial): THREE.Points {
  const n = lamps.length, p = new Float32Array(n * 3), a = new Float32Array(n * 4), t = new Float32Array(n * 3), c = new THREE.Color();
  lamps.forEach((l, i) => { p.set([l.x, l.y, l.z], i * 3); a.set([l.ax ?? 0, l.ay ?? 0, l.az ?? 0, l.size], i * 4); c.setHex(l.color).toArray(t, i * 3); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aim', new THREE.BufferAttribute(a, 4));
  g.setAttribute('tint', new THREE.BufferAttribute(t, 3));
  const m = new THREE.Points(g, mat);
  m.renderOrder = 7;
  return m;
}

/** Two lobes of light on the road that melt into each other, bright near the car, gone at the sides and at the end. */
export function beamTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 256, (g, w, h) => {
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = 1 - y / h, half = 0.1 + d * 0.36, u = x / w - 0.5;
      const lobe = (c: number): number => Math.exp(-((u - c * half) ** 2) / (0.5 * half * half + 0.0016));
      const k = (lobe(-0.45) + lobe(0.45)) * 0.62 * Math.min(1, d * 9) * Math.pow(1 - d, 1.5) * Math.max(0, 1 - Math.abs(u) * 2.05), i = (y * w + x) * 4;
      im.data[i] = 255; im.data[i + 1] = 236; im.data[i + 2] = 200; im.data[i + 3] = Math.min(255, k * 235);
    }
    g.putImageData(im, 0, 0);
  }, false);
}

export interface LitCar { x: number; z: number; heading: number; len: number; wid: number; v?: number; /** a hidden car has no lights */ mesh?: { group: { visible: boolean } } }
const MAX = 72;

export class NightLights {
  /** in the scene from the start: adding a light later would rebuild every material */
  spot: THREE.SpotLight | null = null;
  private beams: THREE.InstancedMesh;
  private mat: THREE.MeshBasicMaterial;
  private glow: THREE.Points;
  private gm = glowMaterial();
  private pos: THREE.BufferAttribute;
  private aim: THREE.BufferAttribute;
  private tint: THREE.BufferAttribute;
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private up = new THREE.Vector3(0, 1, 0);

  /** how strong the headlights are: a camera that looks into them wants less */
  power = 1;

  constructor(private scene: THREE.Scene, few: boolean) {
    const tex = beamTexture();
    const geo = new THREE.PlaneGeometry(9, 22).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.09, 11);
    this.mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.beams = new THREE.InstancedMesh(geo, this.mat, MAX);
    this.beams.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.beams.frustumCulled = false;
    this.beams.renderOrder = 3;
    this.beams.count = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos = new THREE.BufferAttribute(new Float32Array(MAX * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute);
    g.setAttribute('aim', this.aim = new THREE.BufferAttribute(new Float32Array(MAX * 4 * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute);
    g.setAttribute('tint', this.tint = new THREE.BufferAttribute(new Float32Array(MAX * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute);
    this.glow = new THREE.Points(g, this.gm);
    this.glow.frustumCulled = false;
    this.glow.renderOrder = 7;
    scene.add(this.beams, this.glow);
    if (!few) {
      this.spot = new THREE.SpotLight(0xffe9c4, 0, 70, 0.56, 0.75, 1.6);
      scene.add(this.spot, this.spot.target);
    }
  }

  /** `mine` is the player's car (or null on foot), `cars` everybody else's. Call every frame. */
  update(night: number, mine: LitCar | null, cars: LitCar[], cam: THREE.PerspectiveCamera, pixels: number): void {
    const k = Math.max(0, Math.min(1, (night - 0.18) / 0.4));
    GLOW.night.value = k;
    GLOW.scale.value = pixels * 0.5 * cam.projectionMatrix.elements[5];
    this.beams.visible = this.glow.visible = k > 0;
    if (this.spot) this.spot.intensity = mine ? k * 260 * this.power : 0;
    if (k <= 0) { return; }
    this.mat.opacity = k * 0.62 * this.power;
    let n = 0, p = 0;
    const lamp = (x: number, y: number, z: number, ax: number, az: number, size: number, r: number, g: number, b: number): void => {
      this.pos.setXYZ(p, x, y, z); this.aim.setXYZW(p, ax, 0, az, size); this.tint.setXYZ(p, r, g, b); p++;
    };
    const put = (c: LitCar, beam: number): void => {
      if (n >= MAX) return;
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading), lx = fz, lz = -fx, h = c.len / 2, w = c.wid * 0.36, y = c.len > 6 ? 0.85 : 0.68;
      this.beams.setMatrixAt(n++, this.m4.compose(this.v.set(c.x + fx * h, 0, c.z + fz * h), this.q.setFromAxisAngle(this.up, c.heading), this.one));
      for (const s of [-1, 1]) {
        lamp(c.x + fx * (h - 0.2) + lx * w * s, y, c.z + fz * (h - 0.2) + lz * w * s, fx, fz, 1.5 * beam, 1, 0.93, 0.78);
        lamp(c.x - fx * h + lx * w * s, y + 0.12, c.z - fz * h + lz * w * s, -fx, -fz, 0.7, 0.85, 0.06, 0.04);
      }
    };
    if (mine) {
      put(mine, 0.8);
      if (this.spot) {
        const fx = Math.sin(mine.heading), fz = Math.cos(mine.heading);
        this.spot.position.set(mine.x + fx * mine.len * 0.42, 0.95, mine.z + fz * mine.len * 0.42);
        this.spot.target.position.set(mine.x + fx * 22, -0.4, mine.z + fz * 22);
      }
    }
    const cx = cam.position.x, cz = cam.position.z;
    for (const c of cars) if (c.mesh?.group.visible !== false && Math.abs(c.x - cx) < 230 && Math.abs(c.z - cz) < 230) put(c, 1);
    this.beams.count = n;
    this.beams.instanceMatrix.needsUpdate = true;
    this.glow.geometry.setDrawRange(0, p);
    this.pos.needsUpdate = this.aim.needsUpdate = this.tint.needsUpdate = true;
  }

  dispose(): void {
    this.scene.remove(this.beams, this.glow);
    this.beams.geometry.dispose();
    this.beams.dispose();
    this.mat.map?.dispose();
    this.mat.dispose();
    this.glow.geometry.dispose();
    this.gm.dispose();
    this.spot?.dispose();
  }
}
