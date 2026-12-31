// Renderer, sky, light and the time of day.
import * as THREE from 'three';
import { save } from '../shared/store';
import { Pace } from './pace';
import { setCarLamps } from './packcar';
import { RealSky } from './sky';
import { SURF, loadSurfaces } from './surface';

export type Quality = 'low' | 'medium' | 'high';

export function pickQuality(): Quality {
  const q = save().settings.quality;
  if (q !== 'auto') return q;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  const all: Quality[] = ['high', 'medium', 'low'];
  const best = !coarse ? (cores >= 8 ? 0 : 1) : mem <= 3 || cores <= 4 ? 2 : 1;
  return all[Math.min(2, best + save().settings.slow)];
}

/** A screen on which a fine picture can be told from a small one: larger than a phone's. */
export const roomy = (): boolean => pickQuality() !== 'low' && Math.min(window.innerWidth, window.innerHeight) >= 600;

/** Half the side of the square that gets real shadows, metres. */
export const SHADOW_R: Record<Quality, number> = { low: 0, medium: 46, high: 70 };

export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  sun = new THREE.DirectionalLight(0xffffff, 2.4);
  /** a little light from everywhere at night: street lamps and windows nobody counts */
  hemi = new THREE.HemisphereLight(0x9fb4d8, 0x6a5a48, 0);
  real: RealSky;
  night = 0;
  quality: Quality;
  /** what the player looks at: shadows are drawn around it */
  focus = new THREE.Vector3();
  followFocus = false;
  /** a light of one's own in place of sun and moon: where it comes from, its strength and colour */
  key: { x: number; y: number; z: number; power: number; color: number } | null = null;
  /** less light from everywhere, for a night that is really dark */
  dim = 1;
  /** draws what the picture itself needs, such as the mirror in a wet road */
  before: (() => void) | null = null;
  /** call its tick once a frame with the real time it took */
  pace: Pace;
  private ro: ResizeObserver;
  private host: HTMLElement;
  private R: number;

  constructor(host: HTMLElement, quality: Quality, fogNear = 170, fogFar = 620) {
    this.host = host;
    this.quality = quality;
    this.R = SHADOW_R[quality];
    // the stencil buffer lets a scene draw flat shadows once per pixel, however many overlap
    this.renderer = new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance', alpha: false, stencil: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'low' ? 1 : quality === 'medium' ? 1.5 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.domElement.className = 'gl';
    host.appendChild(this.renderer.domElement);
    this.pace = new Pace(this.renderer, () => this.resize(), this.sun);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2400);
    this.scene.fog = new THREE.Fog(0xcfe6f7, fogNear, fogFar);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    if (this.R) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      const s = this.sun.shadow, size = quality === 'high' ? 3072 : 1536;
      this.sun.castShadow = true;
      s.mapSize.set(size, size);
      Object.assign(s.camera, { left: -this.R, right: this.R, top: this.R, bottom: -this.R, near: 1, far: 420 });
      s.bias = -0.0002;
      s.normalBias = 0.06;
    }
    void loadSurfaces(quality === 'low');
    this.real = new RealSky(this.renderer, quality === 'low');
    this.real.bind(this.scene);
    this.scene.add(this.real.mesh);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.setTime(9 * 60);
  }

  resize(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Keep a useful sideways view on a phone held upright.
    const hfov = 74;
    const v = (2 * Math.atan(Math.tan((hfov * Math.PI) / 360) / aspect) * 180) / Math.PI;
    this.fov = Math.max(48, Math.min(86, aspect >= 1.4 ? 56 : v));
    this.camera.fov = this.fov / this.zoomK;
    this.camera.updateProjectionMatrix();
  }

  private fov = 60;
  private zoomK = 1;
  /** Less than 1 widens the picture: speed feels faster. */
  zoom(k: number): void {
    if (Math.abs(k - this.zoomK) < 0.002) return;
    this.zoomK = k;
    this.camera.fov = Math.min(100, this.fov / k);
    this.camera.updateProjectionMatrix();
  }

  /** Minutes since midnight: moves the sun and tints the sky, light and fog. */
  setTime(min: number): void {
    const r = this.real;
    r.setTime(min);
    this.night = r.night;
    this.sun.color.copy(r.sunCol);
    this.sun.intensity = r.sunI;
    this.scene.environmentIntensity = r.envI * this.dim;
    this.hemi.intensity = (0.15 + r.night * 1.15) * this.dim;
    (this.scene.fog as THREE.Fog).color.copy(r.edge);
    SURF.uSunAt.value.copy(r.sunDir);
    SURF.uNight.value = r.night;
    setCarLamps(r.night > 0.25 ? 1 : 0);
  }

  /** Keep the sky centred on the camera so it never comes closer, and the shadows around the player. */
  render(): void {
    const c = this.camera, k = this.key, d = k ? _d.set(k.x, k.y, k.z).normalize() : this.real.sunDir;
    if (k) { this.sun.intensity = k.power; this.sun.color.setHex(k.color); }
    this.real.mesh.position.copy(c.position);
    SURF.uClock.value = (performance.now() / 1000) % 3600;
    if (!this.followFocus) { c.getWorldDirection(this.focus); this.focus.y = 0; this.focus.normalize().multiplyScalar(this.R * 0.62).add(c.position); this.focus.y = 0; }
    const t = this.sun.target.position.copy(this.focus);
    if (this.R) {
      // move in whole shadow pixels, or the edges of shadows would crawl
      const px = (this.R * 2) / this.sun.shadow.mapSize.x;
      const right = _r.set(0, 1, 0).cross(d).normalize(), up = _u.crossVectors(d, right);
      const a = Math.round(t.dot(right) / px) * px - t.dot(right), b = Math.round(t.dot(up) / px) * px - t.dot(up);
      t.addScaledVector(right, a).addScaledVector(up, b);
    }
    this.sun.position.copy(t).addScaledVector(d, 200);
    this.before?.();
    this.renderer.render(this.scene, c);
  }

  dispose(): void {
    this.ro.disconnect();
    this.real.dispose();
    this.sun.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _d = new THREE.Vector3();
