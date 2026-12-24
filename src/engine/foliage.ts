// Leafy trees for the price of a few flat cards: each crown is a bunch of crossed pictures of leaves,
// drawn here on a canvas, with normals that point up and out so the light rolls over it as over a real crown.
import * as THREE from 'three';
import { mulberry32 } from '../shared/dom';

/** 0 plane tree, 1 poplar, 2 juniper: one picture each, side by side in the texture. */
const KINDS = 3;

export function leafTexture(small = false): THREE.CanvasTexture {
  const S = small ? 128 : 256;
  const cv = document.createElement('canvas');
  cv.width = S * KINDS; cv.height = S;
  const g = cv.getContext('2d')!;
  const rnd = mulberry32(5);
  const inside: ((x: number, y: number) => boolean)[] = [
    (x, y) => { const a = Math.atan2(y - 0.5, x - 0.5); return Math.hypot(x - 0.5, (y - 0.5) * 1.12) < 0.4 + 0.045 * Math.sin(a * 5 + 1) + 0.03 * Math.sin(a * 9); },
    (x, y) => Math.abs(x - 0.5) < 0.23 * Math.sin(Math.PI * Math.min(1, 0.1 + (1 - y) * 0.92)) ** 0.6 + 0.02 * Math.sin(y * 40),
    (x, y) => Math.abs(x - 0.5) < 0.03 + (y - 0.04) * 0.4 + 0.035 * Math.sin(y * 34) && y > 0.05 && y < 0.95,
  ];
  for (let k = 0; k < KINDS; k++) {
    const n = small ? 1300 : 2600;
    // dark leaves first, the sunlit ones of the upper left on top
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < n; i++) {
      const x = rnd(), y = rnd();
      if (!inside[k](x, y)) continue;
      if (pass === 2 && rnd() > 1.15 - y - Math.abs(x - 0.4) * 0.5) continue;
      const light = pass === 0 ? 74 + rnd() * 26 : pass === 1 ? 112 + rnd() * 46 : 170 + rnd() * 62;
      g.fillStyle = `rgb(${light * 0.96 | 0},${light | 0},${light * 0.78 | 0})`;
      const r = (pass === 0 ? 0.03 : 0.017) * S * (0.7 + rnd() * 0.7);
      g.beginPath();
      g.ellipse((k + Math.max(0.05, Math.min(0.95, x))) * S, Math.max(0.05, Math.min(0.95, y)) * S, r, r * 0.55, rnd() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
  }
  // see-through pixels get the colour of leaves, or the edges would show a dark rim
  const im = g.getImageData(0, 0, cv.width, cv.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = 100; d[i + 1] = 108; d[i + 2] = 82; d[i + 3] = 1; }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function crownGeometry(kind: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const [w, h, y0] = [[5.6, 5, 2.3], [2.6, 10.5, 0.9], [3.6, 6.6, 0.4]][kind];
  const cy = y0 + h / 2;
  const card = (cx: number, yy: number, cz: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number) => {
    const n = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = cx + ux * a + vx * b, y = yy + uy * a + vy * b, z = cz + uz * a + vz * b;
      pos.push(x, y, z);
      const l = Math.hypot(x, (y - cy) * 0.8 + h * 0.55, z) || 1;
      nor.push(x / l, ((y - cy) * 0.8 + h * 0.55) / l, z / l);
      uv.push((kind + (a + 1) / 2) / KINDS, (b + 1) / 2);
    }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const turns = kind === 0 ? 4 : 3;
  for (let i = 0; i < turns; i++) {
    const a = (i / turns) * Math.PI + 0.3;
    const off = kind === 0 ? 0.55 : 0;
    card(Math.cos(a * 2.3) * off, cy + (kind === 0 ? (i % 2 ? 0.35 : -0.2) : 0), Math.sin(a * 2.3) * off, (Math.cos(a) * w) / 2, 0, (Math.sin(a) * w) / 2, 0, h / 2, 0);
  }
  // cards lying almost flat close the crown when seen from above
  if (kind === 0) for (const [y, s, t] of [[cy + 0.7, 0.44, 0.25], [cy - 0.6, 0.5, -0.2]]) card(0, y, 0, w * s, w * t * 0.3, 0, 0, w * t * 0.3, w * s);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function leafMaterial(tex: THREE.Texture): THREE.Material {
  const m = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide });
  // both sides of a card take the light of its outward normal
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'); };
  return m;
}

/** Breaks up large flat colours on the ground: grain, patches and wear, computed from the place itself. */
export function roughen<T extends THREE.MeshLambertMaterial>(m: T): T {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz; vUp = normal.y;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vAt; varying float vUp;
float gh(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (vUp > 0.9) {
  float far = length(vAt - cameraPosition);
  float grain = mix(gn(vAt.xz * 9.0), 0.5, smoothstep(12.0, 45.0, far));
  float wear = gn(vAt.xz * 0.45) * 0.6 + gn(vAt.xz * 0.07) * 0.8;
  diffuseColor.rgb *= 0.72 + grain * 0.24 + wear * 0.24;
}`);
  };
  return m;
}
