// Renderer, sky, light and the time of day.
import * as THREE from 'three';
import { mulberry32 } from '../shared/dom';
import { save } from '../shared/store';

export type Quality = 'low' | 'medium' | 'high';

export function pickQuality(): Quality {
  const q = save().settings.quality;
  if (q !== 'auto') return q;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (!coarse) return cores >= 8 ? 'high' : 'medium';
  if (mem <= 3 || cores <= 4) return 'low';
  return 'medium';
}

const SKY_VS = `
varying vec3 vPos;
void main() {
  vPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
// A gradient from the hazy horizon to the zenith, the sun with its glow, a layer of soft clouds
// (one small noise texture read twice) and a few stars at night.
const SKY_FS = `
uniform vec3 top;
uniform vec3 bottom;
uniform vec3 sunDir;
uniform vec3 sunCol;
uniform sampler2D clouds;
uniform float drift;
uniform float night;
uniform float cover;
varying vec3 vPos;
float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
void main() {
  vec3 d = normalize(vPos);
  vec3 sd = normalize(sunDir);
  float h = clamp(d.y * 1.5 + 0.03, 0.0, 1.0);
  vec3 c = mix(bottom, top, pow(h, 0.58));
  float s = max(dot(d, sd), 0.0);
  c += sunCol * (pow(s, 9.0) * 0.14 + pow(s, 80.0) * 0.28);
  float up = max(d.y, 0.0);
  vec2 uv = d.xz / (up + 0.16);
  float a = texture2D(clouds, uv * 0.085 + vec2(drift, drift * 0.37)).r;
  float b = texture2D(clouds, uv * 0.23 - vec2(drift * 1.7, 0.13)).r;
  float dens = smoothstep(0.62 - cover * 0.3, 0.95, a * 0.74 + b * 0.36) * smoothstep(0.035, 0.2, d.y);
  vec3 lit = mix(bottom, vec3(1.0), 0.8) * (1.0 - night * 0.86) + sunCol * (0.06 + pow(s, 5.0) * 0.35) * (1.0 - night);
  vec3 shade = mix(top, bottom, 0.55) * (0.86 - night * 0.3);
  c = mix(c, mix(shade, lit, smoothstep(0.35, 0.95, a + b * 0.2)), dens * 0.9);
  c += sunCol * smoothstep(0.99945, 0.9997, s) * (1.0 - dens) * 1.5;
  if (night > 0.3 && d.y > 0.0) {
    float st = step(0.9982, hash(floor(d * 190.0)));
    c += vec3(st) * (night - 0.3) * (1.0 - dens) * smoothstep(0.0, 0.25, d.y);
  }
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

/** Soft tiling noise for the cloud layer. */
function cloudTexture(): THREE.DataTexture {
  const N = 256;
  const rnd = mulberry32(4107);
  const val = new Float32Array(N * N);
  let amp = 0.5;
  for (let n = 4; n <= 64; n *= 2) {
    const grid = new Float32Array(n * n);
    for (let i = 0; i < grid.length; i++) grid[i] = rnd();
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * n;
      const y0 = Math.floor(fy);
      const ty = fy - y0;
      const sy = ty * ty * (3 - 2 * ty);
      const y1 = (y0 + 1) % n;
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * n;
        const x0 = Math.floor(fx);
        const tx = fx - x0;
        const sx = tx * tx * (3 - 2 * tx);
        const x1 = (x0 + 1) % n;
        const a = grid[y0 * n + x0] + (grid[y0 * n + x1] - grid[y0 * n + x0]) * sx;
        const b = grid[y1 * n + x0] + (grid[y1 * n + x1] - grid[y1 * n + x0]) * sx;
        val[y * N + x] += (a + (b - a) * sy) * amp;
      }
    }
    amp *= 0.5;
  }
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    const v = Math.max(0, Math.min(255, Math.round(val[i] * 263)));
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

interface Key {
  at: number; // minutes of the day
  top: number;
  bottom: number;
  sun: number;
  sunI: number;
  hemi: number;
  night: number;
}

// 09:00 bright morning → 21:00 dark. The colours are what the screen shows: the sky is written
// in the display's colour space, so the horizon and the fog are the same colour.
const KEYS: Key[] = [
  { at: 6 * 60, top: 0x4f79b8, bottom: 0xf1c8a2, sun: 0xffd2a0, sunI: 1.3, hemi: 0.85, night: 0.25 },
  { at: 9 * 60, top: 0x2c70c8, bottom: 0xbfdaf0, sun: 0xfff0d8, sunI: 2.65, hemi: 1.12, night: 0 },
  { at: 13 * 60, top: 0x276ccc, bottom: 0xc6def2, sun: 0xfffaf0, sunI: 2.95, hemi: 1.16, night: 0 },
  { at: 17 * 60 + 30, top: 0x3a72c2, bottom: 0xf0d8b2, sun: 0xffdfa8, sunI: 2.45, hemi: 1.04, night: 0 },
  { at: 19 * 60, top: 0x33457f, bottom: 0xf09a5c, sun: 0xff9a4a, sunI: 1.35, hemi: 0.8, night: 0.35 },
  { at: 20 * 60, top: 0x151c3e, bottom: 0x5f4868, sun: 0xff7a3a, sunI: 0.35, hemi: 0.56, night: 0.8 },
  { at: 21 * 60, top: 0x080c1c, bottom: 0x1a223c, sun: 0x8fa6ff, sunI: 0.22, hemi: 0.42, night: 1 },
  { at: 24 * 60, top: 0x060915, bottom: 0x141c32, sun: 0x8fa6ff, sunI: 0.2, hemi: 0.4, night: 1 },
];

export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  sun = new THREE.DirectionalLight(0xffffff, 2.4);
  hemi = new THREE.HemisphereLight(0xdfefff, 0x8a8470, 1.2);
  sky: THREE.Mesh;
  skyMat: THREE.ShaderMaterial;
  night = 0;
  quality: Quality;
  private fogCol = new THREE.Color();
  private tmpCol = new THREE.Color();
  private cloudTex: THREE.DataTexture;
  private slowAvg = 1 / 60;
  private paceT = 0;
  private ro: ResizeObserver;
  private host: HTMLElement;

  constructor(host: HTMLElement, quality: Quality, fogNear = 170, fogFar = 620) {
    this.host = host;
    this.quality = quality;
    // the stencil buffer lets a scene draw flat shadows once per pixel, however many overlap
    this.renderer = new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance', alpha: false, stencil: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'low' ? 1 : quality === 'medium' ? 1.5 : 2));
    this.renderer.domElement.className = 'gl';
    host.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2400);
    this.scene.fog = new THREE.Fog(0xcfe6f7, fogNear, fogFar);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.cloudTex = cloudTexture();
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VS,
      fragmentShader: SKY_FS,
      uniforms: {
        top: { value: new THREE.Color(0x3f8fe0) },
        bottom: { value: new THREE.Color(0xcfe6f7) },
        sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3) },
        sunCol: { value: new THREE.Color(0xfff4e0) },
        clouds: { value: this.cloudTex },
        drift: { value: 0 },
        night: { value: 0 },
        cover: { value: 0.55 },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 24, 12), this.skyMat);
    this.sky.renderOrder = -2;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.setTime(9 * 60);
  }

  /**
   * Call once a frame with the real time it took. When the device cannot keep about 30 frames a
   * second, the picture is drawn with fewer pixels (down to 60% of the screen's), which is the
   * cheapest thing to give up. It never goes back up: a hot phone only gets slower.
   */
  pace(dt: number): void {
    if (dt > 0.2) return; // a hitch (tab switch, a dialog), not the frame rate
    this.slowAvg += (dt - this.slowAvg) * 0.04;
    this.paceT += dt;
    if (this.paceT < 3) return;
    this.paceT = 0;
    const pr = this.renderer.getPixelRatio();
    const floor = Math.max(0.6, (window.devicePixelRatio || 1) * 0.3);
    if (this.slowAvg > 1 / 27 && pr > floor) {
      this.renderer.setPixelRatio(Math.max(floor, pr * 0.8));
      this.resize();
      this.slowAvg = 1 / 40;
    }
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
    this.camera.fov = Math.max(48, Math.min(86, aspect >= 1.4 ? 56 : v));
    this.camera.updateProjectionMatrix();
  }

  /** Minutes since midnight: moves the sun and tints the sky, light and fog. */
  setTime(min: number): void {
    let a = KEYS[0];
    let b = KEYS[KEYS.length - 1];
    for (let i = 0; i < KEYS.length - 1; i++) {
      if (min >= KEYS[i].at && min <= KEYS[i + 1].at) { a = KEYS[i]; b = KEYS[i + 1]; break; }
    }
    const k = b.at === a.at ? 0 : Math.max(0, Math.min(1, (min - a.at) / (b.at - a.at)));
    const u = this.skyMat.uniforms;
    const tmp = this.tmpCol;
    (u.top.value as THREE.Color).setHex(a.top).lerp(tmp.setHex(b.top), k);
    (u.bottom.value as THREE.Color).setHex(a.bottom).lerp(tmp.setHex(b.bottom), k);
    this.sun.color.setHex(a.sun).lerp(tmp.setHex(b.sun), k);
    this.sun.intensity = a.sunI + (b.sunI - a.sunI) * k;
    this.hemi.intensity = a.hemi + (b.hemi - a.hemi) * k;
    this.night = a.night + (b.night - a.night) * k;
    (u.sunCol.value as THREE.Color).copy(this.sun.color).multiplyScalar(this.night > 0.9 ? 0.25 : 1);
    u.night.value = this.night;
    // the sun crosses from east to west, low in the morning and evening
    const day = Math.max(0, Math.min(1, (min - 6 * 60) / (14.5 * 60)));
    const ang = day * Math.PI;
    const dir = new THREE.Vector3(Math.cos(ang) * 0.85, Math.max(0.16, Math.sin(ang)) * 0.9 + 0.05, 0.42).normalize();
    (u.sunDir.value as THREE.Vector3).copy(dir);
    this.sun.position.copy(dir).multiplyScalar(300);
    this.fogCol.copy(u.bottom.value as THREE.Color).lerp(u.top.value as THREE.Color, 0.05);
    (this.scene.fog as THREE.Fog).color.copy(this.fogCol);
    // light from the sky is a little blue, light off the ground a little warm: walls in the shade stay readable
    this.hemi.color.copy(u.top.value as THREE.Color).lerp(tmp.setHex(0xffffff), 0.62);
    this.hemi.groundColor.setHex(0x8f8672).lerp(tmp.setHex(0x20222c), this.night);
  }

  /** Keep the sky centred on the camera so it never comes closer. */
  render(): void {
    this.sky.position.copy(this.camera.position);
    this.skyMat.uniforms.drift.value = (performance.now() * 0.0000035) % 1;
    this.sun.target.position.copy(this.camera.position);
    this.sun.position.copy(this.camera.position).addScaledVector(this.skyMat.uniforms.sunDir.value as THREE.Vector3, 300);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.ro.disconnect();
    this.sky.geometry.dispose();
    this.skyMat.dispose();
    this.cloudTex.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
