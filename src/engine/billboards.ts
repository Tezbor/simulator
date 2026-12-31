// Billboards beside the road: a steel post, a frame and a poster on both sides. Most are three-sided slats
// that turn over to the next poster, some are bright screens. All share one sheet of posters (ads.ts), and
// every board goes through them in an order of its own.
import * as THREE from 'three';
import { ADS, adSheet, type Sheet } from './ads';
import { Builder } from './geo';
import { melt } from './melt';

export interface BoardSpot {
  x: number;
  z: number;
  y?: number;
  /** which way the front looks */
  ry: number;
  size?: number;
  /** a screen instead of turning slats */
  led?: boolean;
}

/** A poster is 6 × 3 m and hangs this high. */
const W = 6, H = 3, LIFT = 4.4;
/** Seconds a poster stays: on slats, on a screen. */
const STAY = 21, STAY_LED = 9;
const STEPS = [7, 11, 13, 17, 19, 21, 23, 27, 29, 31, 33, 37, 39, 41, 43];

const at = (x: number, y: number, z: number, rx = 0, rz = 0): THREE.Matrix4 => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z);
/** Post and frame. */
function stand(led: boolean): THREE.BufferGeometry {
  const b = new Builder(), steel = 0x7b828a, dark = 0x24272c, y0 = LIFT, y1 = LIFT + H, d = led ? 0.34 : 0.24;
  const tube = (r: number, h: number, x: number, r2 = r): void => { const g = new THREE.CylinderGeometry(r2, r, h, 14); b.add(g, at(x, h / 2, 0), steel); g.dispose(); };
  if (led) {
    for (const x of [-1.9, 1.9]) { tube(0.15, y0 + 0.4, x); b.box(x - 0.42, 0, -0.42, x + 0.42, 0.22, 0.42, 0xa9a59b); }
    b.box(-2.4, y0 - 0.34, -0.16, 2.4, y0 - 0.12, 0.16, steel);
  } else {
    tube(0.24, y0 + 0.2, 0, 0.19);
    b.box(-0.7, 0, -0.7, 0.7, 0.24, 0.7, 0xa9a59b);
    b.box(-0.36, 0.24, -0.36, 0.36, 0.3, 0.36, 0x5a6068);
    b.box(-2.7, y0 - 0.32, -0.13, 2.7, y0 - 0.12, 0.13, steel);
    // struts up to the frame
    for (const k of [-1, 1]) b.add(new THREE.BoxGeometry(1.9, 0.1, 0.1), at(k * 0.8, y0 - 0.72, 0, 0, k * 0.5), steel);
  }
  const f = 0.13;
  b.box(-W / 2 - f, y0 - f, -d, W / 2 + f, y1 + f, d, dark, { bottom: true });
  // the raised edge round the poster
  for (const s of [1, -1]) {
    const z0 = s > 0 ? d : -d - 0.05, z1 = s > 0 ? d + 0.05 : -d;
    b.box(-W / 2 - f, y0 - f, z0, W / 2 + f, y0, z1, led ? dark : 0xd5d8da, { bottom: true });
    b.box(-W / 2 - f, y1, z0, W / 2 + f, y1 + f, z1, led ? dark : 0xd5d8da, { bottom: true });
    b.box(-W / 2 - f, y0, z0, -W / 2, y1, z1, led ? dark : 0xd5d8da);
    b.box(W / 2, y0, z0, W / 2 + f, y1, z1, led ? dark : 0xd5d8da);
    if (led) continue;
    // a grating to stand on, and the lamps on their arms
    b.box(-W / 2, y0 - 0.3, s > 0 ? d : -d - 0.62, W / 2, y0 - 0.25, s > 0 ? d + 0.62 : -d, 0x50565d, { bottom: true });
    for (const x of [-2.1, 0, 2.1]) {
      b.box(x - 0.025, y1 + f, s > 0 ? 0 : -d - 0.95, x + 0.025, y1 + f + 0.05, s > 0 ? d + 0.95 : 0, 0x50565d);
      b.add(new THREE.BoxGeometry(0.42, 0.09, 0.2), at(x, y1 + f - 0.02, s * (d + 0.98), s * 0.5), 0xc9ccce);
    }
  }
  return b.build();
}

const GLSL = /* glsl */ `
uniform sampler2D tAds; uniform vec4 uGrid; uniform float uTime, uReady, uNight;
varying vec2 vBoard; varying vec4 vAd;
vec3 poster(float i, vec2 p, vec2 dx, vec2 dy) {
  i = mod(i, uGrid.z);
  vec2 c = vec2(mod(i, uGrid.x), floor(i / uGrid.x));
  p = clamp(p, 0.004, 0.996);
  return textureGrad(tAds, vec2((c.x + p.x) / uGrid.x, 1.0 - (c.y + 1.0 - p.y) / uGrid.y), dx / uGrid.xy, dy / uGrid.xy).rgb;
}
vec3 board() {
  vec2 p = vBoard, dx = dFdx(p), dy = dFdy(p);
  bool led = vAd.w > 0.5;
  float stay = led ? ${STAY_LED.toFixed(1)} : ${STAY.toFixed(1)}, T = uTime / stay + vAd.z, k = floor(T), since = fract(T) * stay;
  float now = vAd.x + vAd.y * k, was = now - vAd.y;
  if (led) {
    float up = smoothstep(0.0, 0.7, since);
    vec3 c = p.y < up ? poster(now, vec2(p.x, p.y + 1.0 - up), dx, dy) : poster(was, vec2(p.x, p.y - up), dx, dy);
    // the dots of the screen, seen from close by
    vec2 g = abs(fract(p * vec2(300.0, 150.0)) - 0.5);
    float near = 1.0 - smoothstep(0.15, 0.6, length(dx) * 300.0);
    return c * mix(1.0, 0.55 + 0.75 * (1.0 - smoothstep(0.28, 0.5, max(g.x, g.y))), near);
  }
  float n = 34.0, s = p.x * n, id = floor(s), x = s - id, w = max(length(vec2(dx.x, dy.x)) * n, 0.001);
  float a = smoothstep(0.0, 1.0, clamp((since - id * 0.022) / 0.9, 0.0, 1.0)) * 2.0944;
  float cw = max(cos(a), 0.0), cn = max(cos(2.0944 - a), 0.0), edge = cw / max(cw + cn, 0.001);
  bool old = x < edge;
  float q = old ? x / max(edge, 0.001) : (x - edge) / max(1.0 - edge, 0.001);
  vec3 c = poster(old ? was : now, vec2((id + q) / n, p.y), dx, dy) * (0.45 + 0.55 * (old ? cw : cn));
  // the gaps between the slats
  float gap = (1.0 - smoothstep(0.0, 0.035 + w, min(x, 1.0 - x))) * (0.035 / (0.035 + w));
  return c * (1.0 - 0.6 * gap);
}
`;

function posterMaterial(sheet: Sheet, time: { value: number }, night: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tAds: { value: sheet.texture }, uGrid: { value: new THREE.Vector4(sheet.cols, sheet.rows, ADS.length, 0) }, uTime: time, uReady: sheet.ready, uNight: night });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 ad; varying vec2 vBoard; varying vec4 vAd;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBoard = uv; vAd = ad;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL)
      .replace('#include <map_fragment>', melt(3.6, 6.4) + 'vec3 shown = uReady > 0.5 ? board() : vec3(0.72); diffuseColor.rgb = shown * (vAd.w > 0.5 ? 0.3 : 1.0);')
      // lit from above by its lamps at night; a screen shines by itself all day
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = shown * (vAd.w > 0.5 ? mix(0.72, 0.8, uNight) : uNight * (0.32 + 0.5 * vBoard.y));');
  };
  m.customProgramCacheKey = () => 'poster-3';
  return m;
}

export class Billboards {
  group = new THREE.Group();
  private time = { value: 0 };
  private night = { value: 0 };
  private faces: THREE.InstancedMesh | null = null;
  private stands: { mesh: THREE.InstancedMesh; led: boolean }[] = [];
  private ad!: THREE.InstancedBufferAttribute;
  private list: { s: BoardSpot; front: THREE.Matrix4; back: THREE.Matrix4; ads: [number, number, number, number][] }[] = [];
  private x = 1e9;
  private z = 1e9;
  private junk: { dispose(): void }[] = [];

  constructor(public spots: BoardSpot[], quality: 'low' | 'medium' | 'high', private see = 620, seed = 5) {
    if (!spots.length) return;
    const sheet = adSheet(quality), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3();
    let r = seed;
    const rnd = (n: number): number => { r = (r * 16807) % 2147483647; return r % n; };
    this.list = spots.map((s) => {
      const k = s.size ?? 1, turn = (a: number): THREE.Matrix4 => new THREE.Matrix4().compose(pos.set(s.x, s.y ?? 0, s.z), q.setFromAxisAngle(up, a), one.set(k, k, k));
      const ad = (): [number, number, number, number] => [rnd(ADS.length), STEPS[rnd(STEPS.length)], rnd(1000) / 1000, s.led ? 1 : 0];
      return { s, front: turn(s.ry), back: turn(s.ry + Math.PI), ads: [ad(), ad()] };
    });
    const face = new THREE.PlaneGeometry(W, H).translate(0, LIFT + H / 2, 0), fp = face.getAttribute('position') as THREE.BufferAttribute;
    // a screen is a little thicker, but one plane in front of both will do
    for (let i = 0; i < fp.count; i++) fp.setZ(i, 0.345);
    this.ad = new THREE.InstancedBufferAttribute(new Float32Array(spots.length * 8), 4);
    face.setAttribute('ad', this.ad);
    const paint = posterMaterial(sheet, this.time, this.night), steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 });
    steel.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', melt(3.6, 6.4)); };
    steel.customProgramCacheKey = () => 'stand-1';
    this.faces = new THREE.InstancedMesh(face, paint, spots.length * 2);
    this.faces.frustumCulled = false;
    this.group.add(this.faces);
    this.junk.push(face, paint, steel, sheet.texture);
    for (const led of [false, true]) {
      const n = spots.filter((s) => !!s.led === led).length;
      if (!n) continue;
      const g = stand(led), mesh = new THREE.InstancedMesh(g, steel, n);
      mesh.frustumCulled = false;
      mesh.castShadow = quality !== 'low';
      mesh.receiveShadow = true;
      this.junk.push(g);
      this.stands.push({ mesh, led });
      this.group.add(mesh);
    }
  }

  setNight(k: number): void { this.night.value = k; }

  /** `t` counts seconds; only the boards round (x, z) are drawn. */
  update(t: number, x: number, z: number): void {
    this.time.value = t;
    if (!this.faces || Math.hypot(x - this.x, z - this.z) < 25) return;
    this.x = x; this.z = z;
    const near = this.list.filter((b) => Math.hypot(b.s.x - x, b.s.z - z) < this.see);
    near.forEach((b, i) => {
      this.faces!.setMatrixAt(i * 2, b.front); this.faces!.setMatrixAt(i * 2 + 1, b.back);
      this.ad.setXYZW(i * 2, ...b.ads[0]); this.ad.setXYZW(i * 2 + 1, ...b.ads[1]);
    });
    this.faces.count = near.length * 2;
    this.faces.instanceMatrix.needsUpdate = this.ad.needsUpdate = true;
    for (const { mesh, led } of this.stands) {
      let n = 0;
      for (const b of near) if (!!b.s.led === led) mesh.setMatrixAt(n++, b.front);
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.group.visible = near.length > 0;
  }

  dispose(): void {
    for (const j of this.junk) j.dispose();
    this.faces?.dispose();
    for (const s of this.stands) s.mesh.dispose();
  }
}
