// A small mesh builder: the whole city is a handful of merged meshes, which is what keeps it
// fast on a phone.
import * as THREE from 'three';

export class Builder {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  private c = new THREE.Color();

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  /** Four corners counter-clockwise as seen from the side the normal points to. */
  quad(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    color: number,
    uv?: [number, number, number, number], // u0, v0, u1, v1
  ): void {
    const n = this.pos.length / 3;
    this.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = dx - ax, vy = dy - ay, vz = dz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    for (let k = 0; k < 4; k++) this.nor.push(nx, ny, nz);
    const u = uv ?? [0, 0, 1, 1];
    this.uv.push(u[0], u[1], u[2], u[1], u[2], u[3], u[0], u[3]);
    this.c.setHex(color);
    for (let k = 0; k < 4; k++) this.col.push(this.c.r, this.c.g, this.c.b);
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }

  tri(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, color: number): void {
    const n = this.pos.length / 3;
    this.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    for (let k = 0; k < 3; k++) this.nor.push(nx, ny, nz);
    this.uv.push(0, 0, 1, 0, 0.5, 1);
    this.c.setHex(color);
    for (let k = 0; k < 3; k++) this.col.push(this.c.r, this.c.g, this.c.b);
    this.idx.push(n, n + 1, n + 2);
  }

  /** A flat rectangle on the ground (facing up). */
  floor(x0: number, z0: number, x1: number, z1: number, y: number, color: number, uv?: [number, number, number, number]): void {
    this.quad(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0, color, uv);
  }

  /** An axis-aligned box. `tile` repeats the texture every so many metres on the walls. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number, opts: { top?: number | null; tileU?: number; tileV?: number; bottom?: boolean } = {}): void {
    const tu = opts.tileU ?? 0;
    const tv = opts.tileV ?? 0;
    const w = x1 - x0, d = z1 - z0, hgt = y1 - y0;
    const uvx: [number, number, number, number] | undefined = tu ? [0, 0, w / tu, hgt / (tv || tu)] : undefined;
    const uvz: [number, number, number, number] | undefined = tu ? [0, 0, d / tu, hgt / (tv || tu)] : undefined;
    // south wall (+z), north (−z), east (+x), west (−x)
    this.quad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, color, uvx);
    this.quad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, color, uvx);
    this.quad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, color, uvz);
    this.quad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, color, uvz);
    if (opts.top !== null) this.floor(x0, z0, x1, z1, y1, opts.top ?? color);
    if (opts.bottom) this.quad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, color);
  }

  /** Append a three.js geometry, transformed and painted one colour. */
  add(geom: THREE.BufferGeometry, matrix: THREE.Matrix4, color: number): void {
    const g = geom.index ? geom.toNonIndexed() : geom;
    const p = g.getAttribute('position');
    const nn = g.getAttribute('normal');
    const uu = g.getAttribute('uv');
    const n0 = this.pos.length / 3;
    const v = new THREE.Vector3();
    const nm = new THREE.Matrix3().getNormalMatrix(matrix);
    this.c.setHex(color);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      this.pos.push(v.x, v.y, v.z);
      if (nn) {
        v.fromBufferAttribute(nn, i).applyMatrix3(nm).normalize();
        this.nor.push(v.x, v.y, v.z);
      } else this.nor.push(0, 1, 0);
      if (uu) this.uv.push(uu.getX(i), uu.getY(i));
      else this.uv.push(0, 0);
      this.col.push(this.c.r, this.c.g, this.c.b);
      this.idx.push(n0 + i);
    }
    if (g !== geom) g.dispose();
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

export function mat(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  _e.set(rx, ry, rz, 'YXZ');
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  return _m.clone().compose(_p, _q, _s);
}

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, repeat = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.anisotropy = 4;
  return t;
}
