// Things a car or a person cannot pass: upright boxes and building outlines of any shape.

export interface Box { x0: number; x1: number; z0: number; z1: number }
/** A closed outline (x, z, x, z …) with its bounding box. */
export interface Poly extends Box { pts: number[] }
export type Solid = Box | Poly;

export interface Push { nx: number; nz: number; pen: number }

export const polyOf = (pts: number[]): Poly => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
    z0 = Math.min(z0, pts[i + 1]); z1 = Math.max(z1, pts[i + 1]);
  }
  return { pts, x0, x1, z0, z1 };
};

export function inPoly(p: number[], x: number, z: number): boolean {
  let r = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) r = !r;
  }
  return r;
}

export function insideSolid(s: Solid, x: number, z: number, pad = 0): boolean {
  if (x < s.x0 - pad || x > s.x1 + pad || z < s.z0 - pad || z > s.z1 + pad) return false;
  return 'pts' in s ? inPoly(s.pts, x, z) || (pad > 0 && pushOut(s, x, z, pad, tmp)) : true;
}

const tmp: Push = { nx: 0, nz: 0, pen: 0 };

/** Which way, and how far, a circle must move to clear the solid. False when it does not touch. */
export function pushOut(s: Solid, x: number, z: number, r: number, out: Push): boolean {
  if (x < s.x0 - r || x > s.x1 + r || z < s.z0 - r || z > s.z1 + r) return false;
  let bx: number, bz: number, inside: boolean;
  if ('pts' in s) {
    const p = s.pts;
    let bd = Infinity;
    bx = bz = 0;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const vx = p[i] - p[j], vz = p[i + 1] - p[j + 1];
      const l2 = vx * vx + vz * vz;
      const k = l2 ? Math.max(0, Math.min(1, ((x - p[j]) * vx + (z - p[j + 1]) * vz) / l2)) : 0;
      const qx = p[j] + vx * k, qz = p[j + 1] + vz * k;
      const d = (x - qx) ** 2 + (z - qz) ** 2;
      if (d < bd) { bd = d; bx = qx; bz = qz; }
    }
    inside = inPoly(p, x, z);
  } else {
    inside = x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1;
    if (inside) {
      const l = x - s.x0, rr = s.x1 - x, t = z - s.z0, b = s.z1 - z;
      const m = Math.min(l, rr, t, b);
      bx = m === l ? s.x0 : m === rr ? s.x1 : x;
      bz = m === l || m === rr ? z : m === t ? s.z0 : s.z1;
    } else { bx = Math.max(s.x0, Math.min(s.x1, x)); bz = Math.max(s.z0, Math.min(s.z1, z)); }
  }
  const dx = x - bx, dz = z - bz;
  const d = Math.hypot(dx, dz);
  if (!inside && d >= r) return false;
  if (d < 1e-5) { out.nx = 1; out.nz = 0; } else { const k = inside ? -1 / d : 1 / d; out.nx = dx * k; out.nz = dz * k; }
  out.pen = inside ? r + d : r - d;
  return true;
}
