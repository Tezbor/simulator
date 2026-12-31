// A sheep in its wool: a lumpy coat, a dark face with hanging ears, thin legs and the fat tail of the Hisar breed.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** One ball pushed into shape; `rough` gives it curls of wool. */
function lump(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number, rough = 0, seg = 10): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, seg, Math.max(5, Math.round(seg * 0.7))), at = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3(), n = at.count;
  const c = new THREE.Color(color), col = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) {
    v.fromBufferAttribute(at, k);
    const curl = Math.sin(v.x * 9.1 + v.y * 5.3) * Math.sin(v.y * 8.3 - v.z * 6.7) * Math.sin(v.z * 9.7 + v.x * 3.1), q = 1 + curl * rough;
    at.setXYZ(k, x + v.x * rx * q, y + v.y * ry * q, z + v.z * rz * q);
    // the belly is darker than the back, and so are the hollows between the curls
    const lit = (0.72 + 0.28 * Math.min(1, v.y * 0.7 + 0.75)) * (1 + curl * rough * 2.2);
    col[k * 3] = c.r * lit; col[k * 3 + 1] = c.g * lit; col[k * 3 + 2] = c.b * lit;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

export function sheepGeometry(): THREE.BufferGeometry {
  const wool = 0xe9e2d0, skin = 0x2f2822, parts = [
    lump(0, 0.62, -0.04, 0.29, 0.27, 0.47, wool, 0.16, 16),
    lump(0, 0.6, -0.5, 0.2, 0.2, 0.13, wool, 0.1, 9), // the fat tail
    lump(0, 0.79, 0.4, 0.15, 0.19, 0.17, wool, 0.14, 9),
    lump(0, 0.9, 0.6, 0.085, 0.1, 0.17, skin),
    lump(0, 0.98, 0.5, 0.1, 0.06, 0.09, wool, 0.12, 8),
    lump(0.13, 0.9, 0.52, 0.08, 0.03, 0.04, skin, 0, 7),
    lump(-0.13, 0.9, 0.52, 0.08, 0.03, 0.04, skin, 0, 7),
  ];
  for (const [x, z] of [[-0.15, -0.34], [0.15, -0.34], [-0.14, 0.26], [0.14, 0.26]]) parts.push(lump(x, 0.2, z, 0.045, 0.24, 0.05, skin, 0, 7));
  const g = mergeGeometries(parts)!;
  for (const q of parts) q.dispose();
  return g;
}

/** Coats of a flock: mostly cream, some brown, a black one. */
export const COATS = [0xffffff, 0xfff6e6, 0xf2e6d2, 0xffffff, 0xb58a62, 0xf7efe0, 0x8a6a4c, 0xffffff, 0x4c4038];

/** A cotton bush in September: leaves in a loose heap, open bolls on top. */
export function cottonGeometry(): THREE.BufferGeometry {
  const parts = [
    lump(-0.16, 0.3, 0.02, 0.34, 0.3, 0.32, 0x4d7a36, 0.42, 7),
    lump(0.2, 0.26, -0.1, 0.32, 0.27, 0.3, 0x5a8640, 0.42, 7),
    lump(0.05, 0.34, 0.16, 0.28, 0.26, 0.24, 0x446e30, 0.42, 6),
  ];
  for (const [x, y, z, r] of [[-0.3, 0.52, 0.12, 0.075], [-0.08, 0.62, -0.06, 0.085], [0.2, 0.52, -0.16, 0.08], [0.36, 0.4, 0.06, 0.07], [0.1, 0.56, 0.24, 0.08], [-0.42, 0.34, -0.12, 0.065], [0.02, 0.4, 0.4, 0.07]]) parts.push(lump(x, y, z, r, r * 0.85, r, 0xfbfaf4, 0.12, 5));
  const g = mergeGeometries(parts)!;
  for (const q of parts) q.dispose();
  return g;
}
