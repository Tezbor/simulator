// Small things people hold: made with the fist at the origin, the arm coming from +y, the thumb's side towards +z.
import * as THREE from 'three';
import { Builder, mat } from '../engine/geo';

export type Held = 'baton' | 'phone' | 'call' | 'ladle' | 'bowl' | 'spoon' | 'skewer' | 'hose' | 'keys' | 'paper' | 'pen' | 'bag' | 'tablet' | 'cash' | 'note' | 'ball' | 'board' | 'mic';

let paint: THREE.MeshStandardMaterial | null = null;
const shapes = new Map<Held, THREE.BufferGeometry>();

const rod = (b: Builder, r: number, l: number, x: number, y: number, z: number, rx: number, color: number, r2 = r): void => {
  const g = new THREE.CylinderGeometry(r2, r, l, 10);
  b.add(g, mat(x, y, z, rx), color);
  g.dispose();
};

const DRAW: Record<Held, (b: Builder) => void> = {
  // black and white, as the traffic police carry it
  baton: (b) => { for (let i = 0; i < 6; i++) rod(b, 0.017, 0.075, 0, 0, 0.09 + i * 0.075, Math.PI / 2, i % 2 ? 0x15161a : 0xf4f4f0); rod(b, 0.015, 0.16, 0, 0, 0, Math.PI / 2, 0x15161a); },
  phone: (b) => { b.box(-0.038, -0.03, 0.008, 0.038, 0.13, 0.017, 0x14161a, { bottom: true }); b.box(-0.034, -0.024, 0.017, 0.034, 0.124, 0.0175, 0x8fc4ee); },
  // the same at the ear: turned the way the palm lies there in the pose 'phone'
  call: (b) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(0.008, 0.001, 0.018), new THREE.Quaternion().setFromEuler(new THREE.Euler(2.047, 1.452, 1.378)), new THREE.Vector3(1, 1, 1));
    for (const [w, h, d, c] of [[0.084, 0.178, 0.008, 0xc3c7cc], [0.08, 0.174, 0.0125, 0x101216]]) { const g = new THREE.BoxGeometry(w, h, d); b.add(g, m, c); g.dispose(); }
  },
  // goes on from the forearm, down into the kazan
  ladle: (b) => {
    rod(b, 0.009, 0.66, 0, -0.24, -0.06, 0.24, 0xb9bdc0);
    const s = new THREE.CylinderGeometry(0.075, 0.06, 0.014, 18); b.add(s, mat(0, -0.58, -0.14, 0.9), 0xc9cdd0); s.dispose();
  },
  bowl: (b) => {
    const s = new THREE.LatheGeometry([[0.02, 0], [0.03, 0.004], [0.05, 0.025], [0.058, 0.05], [0.054, 0.05], [0.046, 0.026], [0.01, 0.008]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
    b.add(s, mat(0, -0.02, 0.06), 0x2c5fa8); s.dispose();
    const t = new THREE.CircleGeometry(0.05, 18).rotateX(-Math.PI / 2); b.add(t, mat(0, 0.022, 0.06), 0xb98a2e); t.dispose();
  },
  spoon: (b) => { rod(b, 0.004, 0.15, 0, 0, 0.05, Math.PI / 2, 0xd4d7da); const s = new THREE.SphereGeometry(0.02, 10, 6); b.add(s, mat(0, 0, 0.135, 0, 0, 0, 0.8, 0.35, 1.3), 0xd4d7da); s.dispose(); },
  skewer: (b) => { rod(b, 0.003, 0.5, 0, 0, 0.16, Math.PI / 2, 0xc2c5c8); for (let i = 0; i < 5; i++) b.box(-0.018, -0.016, 0.13 + i * 0.05, 0.018, 0.018, 0.17 + i * 0.05, i % 3 === 2 ? 0xd9b48a : 0x6b3a1e, { bottom: true }); },
  hose: (b) => { rod(b, 0.014, 0.6, 0, -0.32, 0.02, 0, 0x24262a, 0.008); rod(b, 0.02, 0.14, 0, 0, 0.01, 0.35, 0xc7361f); },
  // the head of the key between thumb and finger, a second one and a red tag on the ring
  keys: (b) => {
    const ring = new THREE.TorusGeometry(0.013, 0.0016, 6, 18); b.add(ring, mat(0, 0.004, 0.034), 0xd4d7da); ring.dispose();
    const head = new THREE.CylinderGeometry(0.0125, 0.0125, 0.0035, 14).rotateX(Math.PI / 2); b.add(head, mat(0, -0.016, 0.036), 0xd8b24a); head.dispose();
    b.box(-0.0035, -0.075, 0.0345, 0.0035, -0.02, 0.0372, 0xd8b24a, { bottom: true });
    for (const [y, w] of [[-0.05, 0.009], [-0.058, 0.007], [-0.067, 0.01]]) b.box(0.0035, y, 0.0348, w, y + 0.005, 0.0369, 0xd8b24a, { bottom: true });
    b.box(-0.03, -0.012, 0.0355, -0.012, 0.02, 0.0385, 0xdb2a2a, { bottom: true });
  },
  paper: (b) => { b.box(-0.105, -0.06, 0.02, 0.105, 0.24, 0.024, 0xfbfaf5, { bottom: true }); for (let i = 0; i < 7; i++) b.box(-0.08, 0.2 - i * 0.032, 0.0242, 0.08 - (i % 3) * 0.03, 0.206 - i * 0.032, 0.0246, 0x7c838c); },
  // an envelope with the month's pay sticking out of it
  cash: (b) => { for (let i = 0; i < 4; i++) b.box(-0.055 + i * 0.004, 0.02, 0.018 + i * 0.004, 0.047 + i * 0.004, 0.155 + (i % 2) * 0.012, 0.021 + i * 0.004, [0x6f9a7c, 0x7ba889, 0x5f8a96, 0x86ae92][i], { bottom: true }); b.box(-0.062, -0.05, 0.012, 0.062, 0.115, 0.038, 0xd9c79a, { bottom: true }); },
  // two banknotes, held out between the fingers
  note: (b) => { for (const [x, y, c] of [[-0.036, 0.004, 0x7ba889], [-0.028, 0.012, 0x7f9fb8]]) { b.box(x, y, 0.02 + (x + 0.036) * 0.2, x + 0.064, y + 0.135, 0.0215 + (x + 0.036) * 0.2, c, { bottom: true }); b.box(x + 0.014, y + 0.08, 0.0216 + (x + 0.036) * 0.2, x + 0.05, y + 0.118, 0.022 + (x + 0.036) * 0.2, 0xe9e4d2); } },
  pen: (b) => rod(b, 0.004, 0.14, 0, 0, 0.03, Math.PI / 2, 0x1f4f9c),
  mic: (b) => { rod(b, 0.012, 0.17, 0, 0, 0.0, Math.PI / 2, 0x1b1d22, 0.017); const s = new THREE.SphereGeometry(0.027, 14, 10); b.add(s, mat(0, 0, 0.1), 0x8b9096); s.dispose(); },
  bag: (b) => { b.box(-0.17, -0.52, -0.08, 0.17, -0.14, 0.08, 0x3f7a4a, { bottom: true }); for (const x of [-0.1, 0.1]) b.box(x - 0.012, -0.15, -0.012, x + 0.012, 0.01, 0.012, 0x2f5a37); },
  // a football in its net
  ball: (b) => {
    rod(b, 0.004, 0.2, 0, -0.1, 0, 0, 0xe8e8e2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(1, 1, 1), c = new THREE.Vector3(0, -0.31, 0);
    const s = new THREE.IcosahedronGeometry(0.112, 3); b.add(s, mat(c.x, c.y, c.z), 0xf6f6f2); s.dispose();
    const spot = new THREE.CircleGeometry(0.036, 5), ico = new THREE.IcosahedronGeometry(1, 0).getAttribute('position'), seen = new Set<string>();
    for (let i = 0; i < ico.count; i++) {
      const n = new THREE.Vector3().fromBufferAttribute(ico, i).normalize(), k = n.toArray().map((v) => v.toFixed(2)).join();
      if (seen.has(k)) continue;
      seen.add(k);
      b.add(spot, m.compose(n.clone().multiplyScalar(0.1125).add(c), q.setFromUnitVectors(up, n), one), 0x17181c);
    }
    spot.dispose();
  },
  // a chessboard, folded, the pieces inside
  board: (b) => {
    b.box(-0.032, -0.25, -0.21, 0.032, -0.02, 0.21, 0x5a3218, { bottom: true });
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { const y = -0.235 + j * 0.05, z = -0.2 + i * 0.05, k = (i + j) % 2 ? 0xead7b0 : 0x3b2113; for (const x of [-0.0335, 0.032]) b.box(x, y, z, x + 0.0015, y + 0.05, z + 0.05, k, { bottom: true }); }
    b.box(-0.006, -0.02, -0.05, 0.006, 0.012, 0.05, 0xb98a2e);
  },
  tablet: (b) => { b.box(-0.12, -0.03, 0.02, 0.12, 0.15, 0.03, 0x1b1d21, { bottom: true }); b.box(-0.11, -0.02, 0.03, 0.11, 0.14, 0.0305, 0xf3f6f9); b.box(-0.11, 0.115, 0.0305, 0.11, 0.14, 0.031, 0xed1f2b); },
};

export function held(kind: Held): THREE.Mesh {
  paint ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05 });
  let g = shapes.get(kind);
  if (!g) { const b = new Builder(); DRAW[kind](b); g = b.build(); shapes.set(kind, g); }
  const m = new THREE.Mesh(g, paint);
  m.castShadow = true;
  return m;
}
