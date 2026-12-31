// Parts from the tuning shop on a real body: a wing on the tail, light under the floor, pictures along the sides. The wing
// finds its place by itself: the shape of the body says where the boot lid or the edge of the roof is.
import * as THREE from 'three';
import type { Roof, Tune } from './cars';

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

// ---- lamps that flash ----
/** What flashes: the left and the right one of every kind, all in step, so that one call a frame moves every car in the city. */
const flash = new Map<string, { lamp: THREE.MeshBasicMaterial; halo: THREE.MeshBasicMaterial; hue: number }>();
let ball: THREE.Texture | null = null;
function strobe(to: THREE.Object3D, kind: 1 | 2 | 3, side: number, x: number, y: number, z: number, w: number): void {
  const hue = kind === 1 ? 0x2a6bff : kind === 3 ? 0xf2f6ff : side < 0 ? 0xff2030 : 0x2a6bff, key = kind + '|' + side, back = w < 0;
  let f = flash.get(key);
  if (!f) {
    if (!ball) { const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d')!, r = q.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = r; q.fillRect(0, 0, 64, 64); ball = new THREE.CanvasTexture(c); }
    f = { hue, lamp: new THREE.MeshBasicMaterial({ color: hue, toneMapped: false }), halo: new THREE.MeshBasicMaterial({ color: hue, map: ball, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }) };
    flash.set(key, f);
  }
  const l = new THREE.Mesh(unit, f.lamp), q = new THREE.Mesh(mat2(), f.halo);
  l.scale.set(0.15, 0.045, 0.03); l.position.set(x, y, z);
  q.scale.setScalar(2.5); q.position.set(x, y, z + (back ? -0.06 : 0.06)); q.renderOrder = 3;
  // and its light on the road
  const p = new THREE.Mesh(mat2(), f.halo);
  p.scale.set(4.4, 5.2, 1); p.rotation.x = -Math.PI / 2; p.position.set(x * 1.4, 0.07, z + (back ? -1.9 : 1.9)); p.renderOrder = 2;
  if (y < 0.55) to.add(p);
  to.add(l, q);
}
let flat: THREE.PlaneGeometry | null = null;
const mat2 = (): THREE.PlaneGeometry => (flat ??= new THREE.PlaneGeometry(1, 1));
/** Three quick flashes on one side, three on the other; the rainbow under the floor goes round. */
export function strobes(time: number): void {
  const t = (time * 1.9) % 1, burst = (u: number): boolean => u > 0 && u < 0.46 && (u * 6.5) % 1 < 0.66;
  for (const [k, f] of flash) { const on = burst(k.endsWith('-1') ? t : t - 0.5); f.lamp.color.setHex(f.hue).multiplyScalar(on ? 3 : 0.22); f.halo.opacity = on ? 0.95 : 0; }
  const r = mats.get('rainbow') as THREE.MeshBasicMaterial | undefined;
  if (r) r.color.setHSL((time * 0.22) % 1, 1, 0.55).multiplyScalar(2.2);
  const d = spinning; for (const o of d) if (o.parent) o.rotation.y = time * 1.7; else d.delete(o);
}
const spinning = new Set<THREE.Object3D>();

// ---- mad things for the roof ----
export const roofThing = (kind: Roof, paint: number): THREE.Group => topping(kind, paint);
function topping(kind: Roof, paint: number): THREE.Group {
  const o = new THREE.Group(), M = (key: string, color: number, rough = 0.35, metal = 0.1, glow = 0): THREE.Material => mat('top|' + key, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...(glow ? { emissive: color, emissiveIntensity: glow } : {}) }));
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, to: THREE.Object3D = o): THREE.Mesh => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); q.castShadow = true; to.add(q); return q; };
  if (kind === 'choynak') {
    // the blue and white one from every tea house, with cotton on its side
    const blue = M('blue', 0x173a8c, 0.18), white = M('white', 0xf4f2ea, 0.15), gold = M('gold', 0xd8a63a, 0.25, 0.8), P = [[0, 0], [0.2, 0], [0.3, 0.09], [0.34, 0.22], [0.29, 0.37], [0.16, 0.46], [0.13, 0.48]].map(([x, y]) => new THREE.Vector2(x, y));
    add(new THREE.LatheGeometry(P, 26), blue, 0, 0, 0); add(new THREE.TorusGeometry(0.335, 0.02, 6, 26), gold, 0, 0.22, 0, Math.PI / 2); add(new THREE.SphereGeometry(0.15, 16, 8, 0, 7, 0, 1.4), blue, 0, 0.44, 0); add(new THREE.SphereGeometry(0.045, 10, 8), gold, 0, 0.61, 0);
    add(new THREE.TorusGeometry(0.15, 0.032, 8, 16, 3.6), blue, 0, 0.25, -0.36, 0, Math.PI / 2, 1.3); add(new THREE.CylinderGeometry(0.03, 0.075, 0.36, 12), blue, 0, 0.32, 0.4, 0.85);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; for (const [u, v] of [[0, 0], [0.05, 0.03], [-0.05, 0.03], [0, 0.07]]) add(new THREE.SphereGeometry(0.033, 8, 6), white, Math.sin(a + u * 3) * 0.315, 0.26 + v, Math.cos(a + u * 3) * 0.315); }
  } else if (kind === 'archa') {
    const green = M('green', 0x1c6b38, 0.8), lamp = [0xff3030, 0xffd23f, 0x3aa0ff, 0xff5ad0].map((c, i) => M('bulb' + i, c, 0.3, 0, 1.6));
    add(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 8), M('trunk', 0x5a3c22, 0.9), 0, 0.08, 0);
    for (let i = 0; i < 4; i++) { add(new THREE.ConeGeometry(0.42 - i * 0.09, 0.4, 12), green, 0, 0.32 + i * 0.22, 0); for (let k = 0; k < 6 - i; k++) { const a = k * 2.1 + i, r = 0.36 - i * 0.085; add(new THREE.SphereGeometry(0.032, 8, 6), lamp[(k + i) % 4], Math.sin(a) * r, 0.2 + i * 0.22, Math.cos(a) * r); } }
    add(new THREE.OctahedronGeometry(0.1), M('star', 0xffd23f, 0.3, 0.3, 1.4), 0, 1.24, 0);
  } else if (kind === 'fin') {
    const s = new THREE.Shape(); s.moveTo(-0.55, 0); s.quadraticCurveTo(0.12, 0.12, 0.42, 0.66); s.quadraticCurveTo(0.3, 0.22, 0.5, 0); s.closePath();
    add(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.025, bevelSegments: 2 }), mat('coat' + paint, () => new THREE.MeshPhysicalMaterial({ color: paint, roughness: 0.35, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 })), -0.025, 0, 0, 0, Math.PI / 2);
  } else if (kind === 'disco') {
    const spin = new THREE.Group(); spin.position.y = 0.42; o.add(spin); spinning.add(spin);
    const g = new THREE.IcosahedronGeometry(0.3, 2), c: number[] = [], pal = [0xffffff, 0x9fd8ff, 0xffb0ea, 0xfff0a0, 0xb8ffc8].map((h) => new THREE.Color(h));
    for (let i = 0; i < g.getAttribute('position').count; i += 3) { const q = pal[(i / 3) % 5]; for (let k = 0; k < 3; k++) c.push(q.r, q.g, q.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    add(g, mat('top|mirror', () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, metalness: 0.75, roughness: 0.12, emissive: 0x8899aa, emissiveIntensity: 0.35 })), 0, 0, 0, 0, 0, 0, spin);
    add(new THREE.CylinderGeometry(0.03, 0.08, 0.16, 10), M('steel', 0x9aa2aa, 0.3, 0.8), 0, 0.07, 0);
  } else if (kind === 'karnay') {
    const brass = M('brass', 0xe0a83a, 0.22, 0.85);
    for (const k of [-1, 1]) { add(new THREE.CylinderGeometry(0.035, 0.022, 1.25, 12), brass, k * 0.26, 0.24, -0.1, Math.PI / 2 - 0.13); add(new THREE.CylinderGeometry(0.17, 0.035, 0.34, 18, 1, true), mat('top|bell', () => new THREE.MeshStandardMaterial({ color: 0xe0a83a, roughness: 0.22, metalness: 0.85, side: THREE.DoubleSide })), k * 0.26, 0.34, 0.68, Math.PI / 2 - 0.13); add(unit.clone().scale(0.05, 0.2, 0.05), M('steel', 0x9aa2aa, 0.3, 0.8), k * 0.26, 0.1, 0.1); }
  } else {
    const gold = M('gold', 0xd8a63a, 0.18, 0.95), spin = new THREE.Group(); spin.position.y = 0.05; o.add(spin); spinning.add(spin);
    add(new THREE.CylinderGeometry(0.34, 0.3, 0.16, 26, 1, true), mat('top|crown', () => new THREE.MeshStandardMaterial({ color: 0xe6b23c, roughness: 0.16, metalness: 0.95, side: THREE.DoubleSide, emissive: 0x6b4a08, emissiveIntensity: 0.4 })), 0, 0.08, 0, 0, 0, 0, spin);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, x = Math.sin(a) * 0.335, z = Math.cos(a) * 0.335; add(new THREE.ConeGeometry(0.07, 0.24, 8), gold, x, 0.27, z, 0, 0, 0, spin); add(new THREE.SphereGeometry(0.035, 10, 8), M(i % 2 ? 'ruby' : 'saph', i % 2 ? 0xe01b3a : 0x2060ff, 0.1, 0.1, 0.5), x * 1.03, 0.41, z * 1.03, 0, 0, 0, spin); add(new THREE.SphereGeometry(0.03, 8, 6), M('pearl', 0xfbf6ea, 0.15), x * 1.02, 0.08, z * 1.02, 0, 0, 0, spin); }
  }
  return o;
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
  if (t.strobe || t.roof) {
    // the nose at the height of the grille, and the middle of the roof
    const b = g.boundingBox!, P = g.getAttribute('position').array as ArrayLike<number>, high = b.max.y;
    if (t.strobe) {
      let nose = 0, low = 0;
      for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i]) < 0.42) { const y = P[i + 1] / high; if (y > 0.36 && y < 0.5) nose = Math.max(nose, P[i + 2]); else if (y > 0.14 && y < 0.26) low = Math.max(low, P[i + 2]); }
      for (const [y, z, w] of [[high * 0.43, nose || b.max.z, 0.2], [high * 0.2, low || nose || b.max.z, 0.44]]) for (const k of [-1, 1]) strobe(chassis, t.strobe, k, k * w * stretch.x, y * stretch.y, z * stretch.z + 0.012, w);
      let back = 0; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i]) < 0.5 && P[i + 1] > high * 0.16 && P[i + 1] < high * 0.28) back = Math.min(back, P[i + 2]);
      for (const k of [-1, 1]) strobe(chassis, t.strobe, k, k * 0.42 * stretch.x, high * 0.22 * stretch.y, back * stretch.z - 0.012, -0.3);
    }
    if (t.roof) { let y = 0; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i]) < 0.25 && Math.abs(P[i + 2] + 0.2) < 0.35) y = Math.max(y, P[i + 1]); const o = topping(t.roof, paint); o.position.set(0, (y || high) * stretch.y - 0.015, -0.2); chassis.add(o); }
  }
  if (t.neon !== undefined) {
    const b = g.boundingBox!, m = mat(t.rainbow ? 'rainbow' : 'neon' + t.neon, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(t.neon).multiplyScalar(2.2), map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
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
