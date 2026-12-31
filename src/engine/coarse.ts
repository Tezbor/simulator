// A plainer picture of the same thing for when it is far away: the corners that lie close together become one, and what
// has shrunk to nothing is not drawn. It shares the points of the fine one, only the list of triangles is its own.
import * as THREE from 'three';

const made = new WeakMap<THREE.BufferGeometry, Map<number, THREE.BufferGeometry>>();

/** `cell`: metres within which nobody can tell two corners apart. */
export function coarse(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  let all = made.get(g);
  if (!all) made.set(g, (all = new Map()));
  const had = all.get(cell);
  if (had) return had;
  const P = g.getAttribute('position'), N = g.getAttribute('normal'), I = g.index, n = P.count, to = new Uint32Array(n), first = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    // the two sides of an edge stay apart, or the light on them would smear
    const side = ax >= ay && ax >= az ? (nx > 0 ? 0 : 1) : ay >= az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5;
    const k = `${Math.round(P.getX(i) / cell)},${Math.round(P.getY(i) / cell)},${Math.round(P.getZ(i) / cell)},${side}`, q = first.get(k);
    if (q === undefined) { first.set(k, i); to[i] = i; } else to[i] = q;
  }
  const out: number[] = [], seen = new Set<string>(), count = I ? I.count : n;
  for (let i = 0; i < count; i += 3) {
    const a = to[I ? I.getX(i) : i], b = to[I ? I.getX(i + 1) : i + 1], c = to[I ? I.getX(i + 2) : i + 2];
    if (a === b || b === c || a === c) continue;
    const k = [a, b, c].sort((x, y) => x - y).join();
    if (seen.has(k)) continue;
    seen.add(k); out.push(a, b, c);
  }
  const f = new THREE.BufferGeometry();
  for (const name of Object.keys(g.attributes)) f.setAttribute(name, g.getAttribute(name));
  f.setIndex(out);
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (!g.boundingBox) g.computeBoundingBox();
  f.boundingSphere = g.boundingSphere; f.boundingBox = g.boundingBox;
  all.set(cell, f);
  return f;
}
