// Parts from the tuning shop on a real body: a wing on the tail, light under the floor, pictures along the sides. The wing
// finds its place by itself: the shape of the body says where the boot lid or the edge of the roof is.
import * as THREE from 'three';
import type { Tune } from './cars';

/** Bodies with a tailgate wear the wing on the roof, the others on the boot. */
const TALL = /^(spark|matiz|tico|damas|tracker|song|monjaro|jolion|tiggo7|yuanup|seagull|g63|gv80)$/;
const seats = new Map<string, { y: number; z: number; w: number }>();
/** Where a wing can stand: height, distance from the middle, and how wide the body is there. */
function seat(g: THREE.BufferGeometry, id: string): { y: number; z: number; w: number } {
  let s = seats.get(id);
  if (s) return s;
  const P = g.getAttribute('position').array as ArrayLike<number>, b = g.boundingBox!, len = b.max.z - b.min.z, N = 60, top = new Float32Array(N).fill(-1);
  for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i]) < b.max.x * 0.45) { const k = Math.min(N - 1, Math.floor(((P[i + 2] - b.min.z) / len) * N)); top[k] = Math.max(top[k], P[i + 1]); }
  let k = TALL.test(id) ? top.findIndex((y) => y > b.max.y * 0.94) : 3;
  if (k < 0) k = 3;
  const z = b.min.z + ((k + 0.5) / N) * len;
  let w = 0;
  for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 2] - z) < 0.12 && P[i + 1] > top[k] - 0.16) w = Math.max(w, Math.abs(P[i]));
  s = { y: top[k], z, w: Math.max(0.45, w) };
  seats.set(id, s);
  return s;
}

const mats = new Map<string, THREE.Material>();
const mat = (key: string, make: () => THREE.Material): THREE.Material => { let m = mats.get(key); if (!m) mats.set(key, (m = make())); return m; };
const unit = new THREE.BoxGeometry(1, 1, 1);
function bar(to: THREE.Object3D, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0): void {
  const o = new THREE.Mesh(unit, m);
  o.scale.set(w, h, d); o.position.set(x, y, z); o.rotation.x = tilt;
  o.castShadow = true;
  to.add(o);
}

let glow: THREE.Texture | null = null;
function glowTexture(): THREE.Texture {
  if (glow) return glow;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d')!, d = g.createImageData(128, 256);
  // bright along the edge of the floor, fading outwards; dark in the middle, where the car stands
  for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) {
    const u = Math.max(0, Math.abs(x - 63.5) / 63.5 - 0.62) / 0.38, v = Math.max(0, Math.abs(y - 127.5) / 127.5 - 0.8) / 0.2, k = Math.max(0, 1 - Math.hypot(u, v)), i = (y * 128 + x) * 4;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = 255 * k * k;
  }
  g.putImageData(d, 0, 0);
  return (glow = new THREE.CanvasTexture(c));
}

export function tuneParts(g: THREE.BufferGeometry, id: string, t: Tune, paint: number, stretch: THREE.Vector3, group: THREE.Object3D, chassis: THREE.Object3D): void {
  if (t.wing) {
    const s = seat(g, id), o = new THREE.Group(), tall = TALL.test(id);
    o.position.set(0, s.y * stretch.y, s.z * stretch.z);
    const coat = mat('coat' + paint, () => new THREE.MeshPhysicalMaterial({ color: paint, roughness: 0.35, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 })), black = mat('black', () => new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.32, metalness: 0.35 })), red = mat('red', () => new THREE.MeshStandardMaterial({ color: 0xd01822, roughness: 0.4 }));
    const w = Math.min(1.5, s.w * 2 * stretch.x);
    if (t.wing === 1) bar(o, coat, w * 0.94, 0.035, 0.2, 0, 0.045, -0.05, -0.28);
    else if (t.wing === 2) {
      const h = tall ? 0.1 : 0.17;
      bar(o, black, w, 0.03, 0.24, 0, h, -0.06, -0.14);
      for (const k of [-1, 1]) bar(o, coat, 0.035, h + 0.05, 0.13, k * w * 0.36, h / 2 - 0.02, -0.03, 0.2);
    } else {
      const h = tall ? 0.18 : 0.33;
      bar(o, black, w * 1.06, 0.03, 0.27, 0, h, -0.08, -0.2);
      bar(o, black, w * 1.02, 0.022, 0.11, 0, h + 0.085, -0.2, -0.42);
      for (const k of [-1, 1]) { bar(o, black, 0.03, h + 0.06, 0.12, k * w * 0.27, h / 2 - 0.03, -0.04, 0.24); bar(o, red, 0.022, 0.2, 0.34, k * w * 0.54, h + 0.02, -0.1); }
    }
    chassis.add(o);
  }
  if (t.neon !== undefined) {
    const b = g.boundingBox!, m = mat('neon' + t.neon, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(t.neon).multiplyScalar(2.2), map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
    o.rotation.x = -Math.PI / 2; o.position.y = 0.06; o.renderOrder = 2;
    o.scale.set((b.max.x - b.min.x) * stretch.x * 1.62, (b.max.z - b.min.z) * stretch.z * 1.25, 1);
    group.add(o);
    const tube = mat('tube' + t.neon, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(t.neon).multiplyScalar(1.6), toneMapped: false }));
    for (const k of [-1, 1]) { const q = new THREE.Mesh(unit, tube); q.scale.set(0.025, 0.025, (b.max.z - b.min.z) * 0.46); q.position.set(k * b.max.x * stretch.x * 0.86, 0.17, 0); group.add(q); }
  }
}

/** A picture along the side of the car; the canvas is the car's side from tail to nose. */
export function paintArt(g: CanvasRenderingContext2D, w: number, h: number, art: NonNullable<Tune['art']>, dark: boolean): void {
  const line = dark ? '#ffffff' : '#111318', y = h * 0.62;
  g.save();
  if (art === 'stripes') { g.fillStyle = '#ed1f2b'; g.fillRect(0, y + 26, w, 26); g.fillStyle = line; g.fillRect(0, y + 58, w, 9); }
  else if (art === 'chequers') { const n = 26; for (let x = 0; x * n < w; x++) for (let k = 0; k < 3; k++) { g.fillStyle = (x + k) % 2 ? '#101114' : '#f6f6f2'; g.globalAlpha = Math.min(1, 0.25 + (x * n) / w); g.fillRect(x * n, y + k * n, n, n); } }
  else if (art === 'stars') for (let i = 0; i < 46; i++) { const a = (i * 0.618) % 1, x = a * w, q = y - 34 + ((i * 0.377) % 1) * 130, r = 6 + ((i * 0.71) % 1) * 17; g.fillStyle = i % 3 ? '#ffd23f' : line; g.beginPath(); for (let k = 0; k < 10; k++) { const e = (k * Math.PI) / 5 - Math.PI / 2, s = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(e) * s, q + Math.sin(e) * s); } g.fill(); }
  else if (art === 'bolt') for (const [c, o] of [['#17a7ff', 0], ['#ffffff', 14]] as const) { g.fillStyle = c; g.beginPath(); const P = [[0, 88], [300, 52], [286, 30], [560, 20], [544, 0], [960, 34], [640, 56], [660, 78], [380, 86], [398, 108], [0, 130]]; P.forEach(([x, q], i) => { const X = (x / 1024) * w, Q = y - 26 + (o ? 65 + (q - 65) * 0.45 : q); if (i) g.lineTo(X, Q); else g.moveTo(X, Q); }); g.fill(); }
  else if (art === 'flames') for (const [c, k] of [['#d4141e', 1], ['#ff7a12', 0.72], ['#ffd23f', 0.42]] as const) {
    g.fillStyle = c; g.beginPath(); g.moveTo(w, y - 60 * k); g.lineTo(w, y + 92);
    // tongues of fire from the nose backwards
    for (let i = 0; i < 6; i++) { const x = w - i * 92 * k, tip = w - (330 + ((i * 197) % 260)) * k - i * 34, q = y + 92 - i * 26 * k; g.quadraticCurveTo(x - 120 * k, q + 4, tip, q - 6); g.quadraticCurveTo(x - 90 * k, q - 16 * k, x - 60 * k, q - 26 * k); }
    g.fill();
  } else {
    // atlas silk: tall drops with blurred edges, as if the colours had run
    const C = ['#c22a34', '#f2c33a', '#1f7a5a', '#2a4fb0', '#8a2a8f'];
    g.fillStyle = '#f4e7c6'; g.fillRect(0, y - 6, w, 104);
    for (let i = 0; i < 30; i++) { const x = (i + 0.5) * (w / 30), c = C[i % 5]; for (let k = 0; k < 14; k++) { const u = k / 13, half = Math.sin(u * Math.PI) * 15 + ((i * 7 + k * 13) % 5); g.fillStyle = c; g.fillRect(x - half, y - 6 + u * 98, half * 2, 8); g.fillStyle = '#17120f'; g.fillRect(x - half * 0.3, y - 6 + u * 98, half * 0.6, 8); } }
    g.fillStyle = '#17120f'; g.fillRect(0, y - 10, w, 5); g.fillRect(0, y + 97, w, 5);
  }
  g.restore();
}
