// What rooms are made of: one mesh for each stuff (wood, cloth, metal …), textures painted at start-up,
// and the furniture. Metres; +z is towards the viewer, who looks into the room through its missing front wall.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mulberry32 } from '../shared/dom';
import { FARGO } from '../shared/ui';
import { parcelGeometry, parcelMaterial } from '../engine/box';
import { Builder, canvasTexture, mat } from '../engine/geo';
import type { Solid } from '../engine/solid';

type C2 = CanvasRenderingContext2D;
export type Stuff = 'wall' | 'wood' | 'matt' | 'satin' | 'gloss' | 'metal' | 'chrome' | 'cloth' | 'glass' | 'glow' | 'floor' | 'brick';

const hex = (c: number): string => '#' + c.toString(16).padStart(6, '0');
/** The same colour, lighter (k > 1) or darker. */
export const shade = (c: number, k: number): number => { const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k))); return (f(c >> 16) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255); };

// ---- painted pictures --------------------------------------------------------------------------------

export const PAINT = {
  grain: (g: C2, w: number, h: number) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) { const y = (i * 37) % h; g.strokeStyle = `rgba(70,35,10,${0.05 + ((i * 7) % 10) / 80})`; g.lineWidth = 1 + (i % 3); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + (i % 7) - 3, w * 0.66, y - (i % 9) + 4, w, y); g.stroke(); }
  },
  noise: (lo: number, seed: number) => (g: C2, w: number, h: number) => { const im = g.createImageData(w, h), r = mulberry32(seed); for (let i = 0; i < w * h; i++) { const v = lo + r() * (255 - lo); im.data.set([v, v, v, 255], i * 4); } g.putImageData(im, 0, 0); },
  weave: (g: C2, w: number, h: number) => { g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { g.fillStyle = ((x + y) / 4) % 2 ? '#ffffff' : '#a8a8a8'; g.fillRect(x, y, 3, 3); } },
  /** boards of a laminate floor */
  boards: (base: number, seed = 3) => (g: C2, w: number, h: number) => {
    const r = mulberry32(seed), n = 6, bh = h / n;
    for (let i = 0; i < n; i++) {
      let x = -r() * w * 0.5;
      while (x < w) {
        const l = w * (0.42 + r() * 0.25), k = 0.86 + r() * 0.24;
        g.fillStyle = hex(shade(base, k)); g.fillRect(x, i * bh, l, bh);
        for (let j = 0; j < 16; j++) { const y = i * bh + r() * bh; g.strokeStyle = `rgba(40,22,8,${0.05 + r() * 0.12})`; g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); g.moveTo(Math.max(0, x), y); g.bezierCurveTo(x + l * 0.3, y + r() * 6 - 3, x + l * 0.7, y + r() * 6 - 3, x + l, y); g.stroke(); }
        g.fillStyle = 'rgba(20,10,4,0.55)'; g.fillRect(x + l - 1.5, i * bh, 1.5, bh);
        x += l;
      }
      g.fillStyle = 'rgba(20,10,4,0.5)'; g.fillRect(0, i * bh, w, 1.5);
    }
  },
  tiles: (a: number, b: number, n = 4, joint = '#8d8a84') => (g: C2, w: number, h: number) => {
    const s = w / n, r = mulberry32(9);
    g.fillStyle = joint; g.fillRect(0, 0, w, h);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = hex(shade((x + y) % 2 ? a : b, 0.96 + r() * 0.07)); g.fillRect(x * s + 1.5, y * s + 1.5, s - 3, s - 3); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x * s + 1.5, y * s + 1.5, s - 3, 3); }
  },
  marble: (base: number) => (g: C2, w: number, h: number) => {
    const r = mulberry32(21);
    g.fillStyle = hex(base); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { let x = r() * w, y = r() * h; g.strokeStyle = `rgba(${r() > 0.5 ? '120,110,100' : '190,170,140'},${0.05 + r() * 0.16})`; g.lineWidth = 0.6 + r() * 5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.3) * 80; y += (r() - 0.35) * 80; g.lineTo(x, y); } g.stroke(); }
    g.strokeStyle = 'rgba(90,85,80,0.5)'; g.lineWidth = 1.5; g.strokeRect(0, 0, w, h);
  },
  paper: (base: number, ink: number, kind: 0 | 1 | 2) => (g: C2, w: number, h: number) => {
    g.fillStyle = hex(base); g.fillRect(0, 0, w, h);
    g.strokeStyle = g.fillStyle = hex(ink); g.globalAlpha = 0.5;
    if (kind === 0) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const cx = (x + (y % 2) / 2 + 0.25) * (w / 4), cy = (y + 0.5) * (h / 4); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g.beginPath(); g.ellipse(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, 8, 4, a, 0, 7); g.fill(); } g.fillRect(cx - 1, cy + 12, 2, 18); }
    else if (kind === 1) for (let x = 0; x < w; x += w / 8) { g.fillRect(x, 0, w / 24, h); }
    else { g.lineWidth = 2; for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { g.beginPath(); g.moveTo((x + 0.5) * w / 3, y * h / 3); g.lineTo((x + 1) * w / 3, (y + 0.5) * h / 3); g.lineTo((x + 0.5) * w / 3, (y + 1) * h / 3); g.lineTo(x * w / 3, (y + 0.5) * h / 3); g.closePath(); g.stroke(); } }
    g.globalAlpha = 1;
  },
  /** a red carpet as it hangs on many a wall */
  carpet: (red = '#8e1f22', dark = '#2a1a2c', gold = '#d9a955') => (g: C2, w: number, h: number) => {
    g.fillStyle = dark; g.fillRect(0, 0, w, h);
    g.fillStyle = gold; g.fillRect(10, 10, w - 20, h - 20); g.fillStyle = red; g.fillRect(16, 16, w - 32, h - 32);
    const star = (x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, q = i % 2 ? r * 0.62 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
    const n = Math.round(w / 40), m = Math.round(h / 40);
    for (let i = 0; i < n; i++) for (const y of [30, h - 30]) { star(((i + 0.5) * w) / n, y, 11, dark); star(((i + 0.5) * w) / n, y, 6, gold); }
    for (let i = 1; i < m - 1; i++) for (const x of [30, w - 30]) { star(x, ((i + 0.5) * h) / m, 11, dark); star(x, ((i + 0.5) * h) / m, 6, gold); }
    g.strokeStyle = gold; g.lineWidth = 3; g.strokeRect(48, 48, w - 96, h - 96);
    const k = Math.max(1, Math.round((w - 120) / 110)), l = Math.max(1, Math.round((h - 120) / 110));
    for (let i = 0; i < k; i++) for (let j = 0; j < l; j++) { const x = 60 + ((i + 0.5) * (w - 120)) / k, y = 60 + ((j + 0.5) * (h - 120)) / l; star(x, y, 44, dark); star(x, y, 36, '#c9803a'); star(x, y, 26, red); star(x, y, 14, '#e8d6a8'); star(x, y, 7, '#27466b'); }
  },
  /** the silk of kurpachas: long flames in bright colours */
  ikat: (cs: string[]) => (g: C2, w: number, h: number) => {
    g.fillStyle = cs[0]; g.fillRect(0, 0, w, h);
    const n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let j = -1; j < 3; j++) {
      const x = (i + 0.5) * s, y = (j + (i % 2) / 2 + 0.5) * (h / 2);
      for (let k = 1; k < cs.length; k++) {
        const rx = s * 0.52 * (1 - k * 0.2), ry = h * 0.27 * (1 - k * 0.18);
        if (rx <= 0) break;
        g.fillStyle = cs[k]; g.beginPath(); g.moveTo(x, y - ry);
        for (let q = 0; q <= 8; q++) { const v = -1 + q / 4, e = Math.sqrt(Math.max(0, 1 - v * v)); g.lineTo(x + rx * e + (q % 2 ? 3 : -3), y + v * ry); }
        for (let q = 8; q >= 0; q--) { const v = -1 + q / 4, e = Math.sqrt(Math.max(0, 1 - v * v)); g.lineTo(x - rx * e + (q % 2 ? 3 : -3), y + v * ry); }
        g.closePath(); g.fill();
      }
    }
  },
  /** Tashkent through the window; `night` 0 … 1, `high` floors up */
  town: (night: number, high = false) => (g: C2, w: number, h: number) => {
    const r = mulberry32(high ? 12 : 4), sky = g.createLinearGradient(0, 0, 0, h);
    if (night > 0.5) { sky.addColorStop(0, '#0c1430'); sky.addColorStop(0.7, '#3a3560'); sky.addColorStop(1, '#c9794f'); } else { sky.addColorStop(0, '#5d9ddb'); sky.addColorStop(0.75, '#cfe4f2'); sky.addColorStop(1, '#f0e6d2'); }
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // each layer is drawn sharp on a sheet of its own and blurred once: blurring every window would choke the graphics card
    const layer = (blur: number, f: (c: C2) => void): void => {
      const cv = document.createElement('canvas'), k = g.getTransform().a;
      cv.width = Math.ceil(w * k); cv.height = Math.ceil(h * k);
      const c = cv.getContext('2d')!;
      c.scale(k, k); f(c);
      g.filter = blur ? `blur(${blur}px)` : 'none'; g.drawImage(cv, 0, 0, w, h); g.filter = 'none';
    };
    layer(9, (c) => { for (let i = 0; i < 12; i++) { c.fillStyle = night > 0.5 ? 'rgba(200,120,110,0.18)' : 'rgba(255,255,255,0.75)'; c.beginPath(); c.ellipse(r() * w, h * (0.12 + r() * 0.35), 30 + r() * 90, 8 + r() * 16, 0, 0, 7); c.fill(); } });
    layer(2, (c) => { c.fillStyle = night > 0.5 ? '#2a2a4a' : '#9fb4c9'; c.beginPath(); c.moveTo(0, h * 0.72); for (let x = 0; x <= w; x += w / 24) c.lineTo(x, h * (0.66 + Math.sin(x * 0.013) * 0.03 + r() * 0.035)); c.lineTo(w, h); c.lineTo(0, h); c.fill(); });
    const base = high ? 0.98 : 0.9;
    for (let q = 0; q < 3; q++) layer(1.6 - q * 0.5, (c) => {
      for (let x = -20; x < w; ) {
        const tower = r() < (high ? 0.3 : 0.18), bw = (tower ? 26 : 46) + r() * 60, bh = h * (tower ? 0.42 + r() * 0.24 : 0.12 + r() * 0.13) * (0.75 + q * 0.16) * (high ? 0.85 : 1), y = h * base - bh + (2 - q) * -h * 0.06;
        c.fillStyle = hex(night > 0.5 ? shade(0x272c44, 0.7 + q * 0.25) : shade(tower ? 0x8fb1c9 : [0xd8cdb8, 0xcfc6bb, 0xe2d8c6, 0xb9c0c6][Math.floor(r() * 4)], 0.82 + q * 0.09)); c.fillRect(x, y, bw, h);
        for (let wy = y + 6; wy < h - 6; wy += 9) for (let wx = x + 5; wx < x + bw - 6; wx += 9) { const on = r() < 0.4; c.fillStyle = night > 0.5 ? (on ? '#ffd58a' : '#1a1f33') : tower ? 'rgba(210,235,250,0.5)' : 'rgba(60,80,100,0.5)'; c.fillRect(wx, wy, 4.5, 5); }
        x += bw + r() * 26 - 4;
      }
    });
    layer(2, (c) => { for (let i = 0; i < 70; i++) { c.fillStyle = night > 0.5 ? '#16201c' : ['#5f8a3e', '#77a04b', '#4f7a38'][i % 3]; c.beginPath(); c.arc(r() * w, h * (0.97 + r() * 0.05), 10 + r() * 22, 0, 7); c.fill(); } });
  },
  brick: (a: number, joint: string) => (g: C2, w: number, h: number) => {
    const r = mulberry32(8), n = 10, bh = h / n;
    g.fillStyle = joint; g.fillRect(0, 0, w, h);
    for (let y = 0; y < n; y++) for (let x = -1; x < 6; x++) { g.fillStyle = hex(shade(a, 0.82 + r() * 0.3)); g.fillRect((x + (y % 2) / 2) * (w / 5) + 1.5, y * bh + 1.5, w / 5 - 3, bh - 3); }
  },
  /** glazed tiles in blue, white and turquoise */
  majolica: (g: C2, w: number, h: number) => {
    g.fillStyle = '#f3efe2'; g.fillRect(0, 0, w, h);
    const n = 4, s = w / n;
    for (let y = 0; y < Math.ceil(h / s); y++) for (let x = 0; x < n; x++) {
      const cx = (x + 0.5) * s, cy = (y + 0.5) * s;
      const star = (R: number, c: string, p = 8) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p * 2; i++) { const a = (i * Math.PI) / p, q = i % 2 ? R * 0.6 : R; g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } g.closePath(); g.fill(); };
      star(s * 0.49, '#1c4e9c'); star(s * 0.38, '#f3efe2'); star(s * 0.3, '#1f98a6'); star(s * 0.17, '#e0a93b'); star(s * 0.08, '#1c4e9c');
      g.strokeStyle = 'rgba(60,60,70,0.35)'; g.lineWidth = 1; g.strokeRect(x * s, y * s, s, s);
    }
  },
  fargo: (dark = false) => (g: C2, w: number, h: number) => {
    g.clearRect(0, 0, w, h);
    const k = (w * 0.94) / 95;
    g.save(); g.translate(w * 0.03, (h - 15.4 * k) / 2); g.scale(k, k);
    g.fillStyle = dark ? '#ffffff' : '#282a2d'; g.fill(new Path2D(FARGO.ink + FARGO.word), 'evenodd');
    if (!dark) g.fillStyle = '#e52a2f';
    g.fill(new Path2D(FARGO.red)); g.restore();
  },
};

// ---- the builder of a set ------------------------------------------------------------------------------

export class Kit {
  readonly root = new THREE.Group();
  readonly solids: Solid[] = [];
  /** steam, flames, a swinging lamp */
  readonly moving: ((t: number, dt: number) => void)[] = [];
  private lots = new Map<string, { b: Builder; m: THREE.Material; per: number; cast: boolean }>();
  private m = new THREE.Matrix4();
  private trash: { dispose(): void }[] = [];
  private geos = new Map<string, THREE.BufferGeometry>();
  readonly rnd = mulberry32(17);

  constructor(readonly few: boolean) {}

  private keep<T extends { dispose(): void }>(o: T): T { this.trash.push(o); return o; }
  /** Something made elsewhere that goes when the room goes. */
  own<T extends { dispose(): void }>(o: T): T { return this.keep(o); }
  paint(w: number, h: number, draw: (g: C2, w: number, h: number) => void, repeat = true): THREE.CanvasTexture {
    const k = this.few ? 0.5 : 1, t = this.keep(canvasTexture(w * k, h * k, (g) => { g.scale(k, k); draw(g, w, h); }, repeat));
    t.anisotropy = 8;
    return t;
  }

  /** A stuff of one's own; `per`: metres one picture covers. */
  stuff(key: string, m: THREE.Material, per = 1, cast = true): void { this.keep(m); this.lots.set(key, { b: new Builder(), m, per, cast }); }
  private lot(k: string): Builder {
    let l = this.lots.get(k);
    if (!l) {
      const S = (o: THREE.MeshStandardMaterialParameters): THREE.Material => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
      switch (k as Stuff) {
        case 'wood': this.stuff(k, S({ map: this.paint(256, 256, PAINT.grain), roughness: 0.52 }), 0.9); break;
        case 'wall': this.stuff(k, S({ map: this.paint(256, 256, PAINT.noise(232, 5)), roughness: 0.95 }), 1.2, false); break;
        case 'cloth': { const t = this.paint(128, 128, PAINT.weave); t.colorSpace = THREE.NoColorSpace; this.stuff(k, S({ bumpMap: t, bumpScale: 1.1, roughness: 1 }), 0.14); break; }
        case 'gloss': this.stuff(k, S({ roughness: 0.14 })); break;
        case 'satin': this.stuff(k, S({ roughness: 0.42 })); break;
        case 'metal': this.stuff(k, S({ roughness: 0.38, metalness: 0.85 })); break;
        case 'chrome': this.stuff(k, S({ roughness: 0.12, metalness: 1 })); break;
        case 'glass': this.stuff(k, S({ roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false }), 1, false); break;
        case 'glow': this.stuff(k, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), 1, false); break;
        case 'brick': this.stuff(k, S({ map: this.paint(512, 512, PAINT.brick(0xc99a6a, '#9c8468')), roughness: 0.92 }), 1.3); break;
        default: this.stuff(k, S({ roughness: 0.86 }));
      }
      l = this.lots.get(k)!;
    }
    return l.b;
  }

  /** Everything inside is placed relative to a spot on the floor, turned by `ry`. */
  at(x: number, z: number, ry: number, f: () => void, y = 0): void {
    const was = this.m.clone();
    this.m.multiply(mat(x, y, z, 0, ry, 0));
    f();
    this.m.copy(was);
  }
  /** Where a local point is in the room. */
  spot(x: number, y: number, z: number): THREE.Vector3 { return new THREE.Vector3(x, y, z).applyMatrix4(this.m); }

  private geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry { let g = this.geos.get(key); if (!g) { g = make(); this.geos.set(key, g); } return g; }
  private put(k: string, g: THREE.BufferGeometry, m: THREE.Matrix4, color: number): void { this.lot(k).add(g, this.m.clone().multiply(m), color); }

  box(k: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number): void {
    this.put(k, this.geo('box', () => new THREE.BoxGeometry(1, 1, 1)), mat((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, x1 - x0, y1 - y0, z1 - z0), color);
  }
  /** A box with round edges, by its middle. */
  soft(k: string, x: number, y: number, z: number, w: number, h: number, d: number, r: number, color: number, rx = 0, ry = 0, rz = 0): void {
    const q = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
    this.put(k, this.geo(`s${w.toFixed(2)},${h.toFixed(2)},${d.toFixed(2)},${q.toFixed(3)}`, () => new RoundedBoxGeometry(w, h, d, this.few ? 2 : 3, q)), mat(x, y, z, rx, ry, rz), color);
  }
  /** A round bar from one point to another. */
  rod(k: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number, color: number, r2 = r, n = 12): void {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), d = b.clone().sub(a), l = d.length();
    const m = new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, l, 1));
    this.put(k, this.geo(`c${r.toFixed(4)},${r2.toFixed(4)},${n}`, () => new THREE.CylinderGeometry(r2, r, 1, n)), m, color);
  }
  /** Something turned on a wheel: a bowl, a pot, a lamp shade. */
  turned(k: string, x: number, y: number, z: number, prof: [number, number][], color: number, n = 28): void {
    // a lid is seen from above: its outline must run from the rim to the middle
    const a = prof[0], e = prof[prof.length - 1];
    if (a[0] === 0 && e[0] > 0 && e[1] <= a[1]) prof = prof.slice().reverse();
    const g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), this.few ? 16 : n);
    this.put(k, g, mat(x, y, z), color);
    g.dispose();
  }
  ball(k: string, x: number, y: number, z: number, r: number, color: number, sy = 1, sx = 1, sz = 1): void {
    this.put(k, this.geo('ball' + (r < 0.06 ? 's' : ''), () => new THREE.IcosahedronGeometry(1, r < 0.06 ? 1 : 3)), mat(x, y, z, 0, 0, 0, r * sx, r * sy, r * sz), color);
  }

  /** A flat picture on its own: a poster, a carpet, a sign, a view. By its middle, facing +z before it is turned. */
  pic(t: THREE.Texture, x: number, y: number, z: number, w: number, h: number, o: { ry?: number; rx?: number; glow?: boolean; rough?: number; clear?: boolean; both?: boolean; dim?: number } = {}): THREE.Mesh {
    const m = this.keep(o.glow ? new THREE.MeshBasicMaterial({ map: t, transparent: !!o.clear, toneMapped: false, color: new THREE.Color().setScalar(o.dim ?? 1) }) : new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.85, transparent: !!o.clear, side: o.both ? THREE.DoubleSide : THREE.FrontSide }));
    const mesh = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(w, h)), m);
    mesh.applyMatrix4(this.m.clone().multiply(mat(x, y, z, o.rx ?? 0, o.ry ?? 0, 0)));
    mesh.receiveShadow = !o.glow;
    this.root.add(mesh);
    return mesh;
  }
  /** The same thing in many places, in one go. */
  many(g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[]): void {
    if (!list.length) return;
    const q = this.keep(new THREE.InstancedMesh(g, m, list.length));
    list.forEach((o, i) => q.setMatrixAt(i, this.m.clone().multiply(o)));
    q.castShadow = q.receiveShadow = true;
    this.root.add(q);
  }
  /** A soft dark patch under furniture: the light that does not get there. */
  dark(x: number, z: number, w: number, d: number, k = 0.5, y = 0.006): void {
    this.blur ??= this.paint(64, 64, (g) => { const im = g.createImageData(64, 64); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const f = (v: number) => { const q = Math.min(1, Math.min(v, 63 - v) / 15); return q * q * (3 - 2 * q); }; im.data.set([0, 0, 0, 255 * f(i) * f(j)], (j * 64 + i) * 4); } g.putImageData(im, 0, 0); }, false);
    const m = this.keep(new THREE.MeshBasicMaterial({ map: this.blur, transparent: true, opacity: k, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    const mesh = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(w + 0.35, d + 0.35)), m);
    mesh.applyMatrix4(this.m.clone().multiply(mat(x, y, z, -Math.PI / 2)));
    mesh.renderOrder = 1;
    this.root.add(mesh);
  }
  private blur: THREE.Texture | null = null;

  lamp(x: number, y: number, z: number, color: number, power: number, reach = 7): THREE.PointLight {
    const l = new THREE.PointLight(color, power, reach, 1.7), p = this.spot(x, y, z);
    l.position.copy(p);
    this.root.add(l);
    return l;
  }
  /** Nobody walks through this rectangle (local, not turned by odd angles). */
  solid(x0: number, z0: number, x1: number, z1: number): void {
    const a = this.spot(x0, 0, z0), b = this.spot(x1, 0, z1);
    this.solids.push({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) });
  }

  /** Bubbles of steam or smoke rising from a spot. */
  steam(x: number, y: number, z: number, wide: number, high: number, color = 0xffffff, dense = 0.16, n = this.few ? 7 : 14): void {
    const tex = (this.puff ??= this.paint(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.5, 'rgba(255,255,255,0.35)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }, false));
    const p0 = this.spot(x, y, z), list = Array.from({ length: n }, (_, i) => {
      const s = new THREE.Sprite(this.keep(new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity: 0, depthWrite: false })));
      this.root.add(s);
      return { s, k: i / n, a: this.rnd() * 6, w: 0.7 + this.rnd() * 0.6 };
    });
    this.moving.push((_t, dt) => { for (const q of list) { q.k += dt * 0.28 * q.w; if (q.k > 1) { q.k -= 1; q.a = Math.random() * 6; } const r = wide * (0.3 + q.k * 0.8); q.s.position.set(p0.x + Math.cos(q.a + q.k * 2) * r * 0.6, p0.y + q.k * high, p0.z + Math.sin(q.a + q.k * 2) * r * 0.6); q.s.scale.setScalar(wide * (0.8 + q.k * 1.8)); (q.s.material as THREE.SpriteMaterial).opacity = dense * Math.sin(q.k * Math.PI); } });
  }
  private puff: THREE.Texture | null = null;

  /** Merges everything into its meshes. */
  done(): void {
    for (const [, l] of this.lots) {
      if (!l.b.vertexCount) continue;
      const g = this.keep(l.b.build()), p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
      // pictures lie on every side at the same size, whatever the box measures
      for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); if (ay > ax && ay > az) uv.setXY(i, p.getX(i) / l.per, p.getZ(i) / l.per); else if (ax > az) uv.setXY(i, p.getZ(i) / l.per, p.getY(i) / l.per); else uv.setXY(i, p.getX(i) / l.per, p.getY(i) / l.per); }
      const mesh = new THREE.Mesh(g, l.m);
      mesh.castShadow = l.cast; mesh.receiveShadow = !(l.m instanceof THREE.MeshBasicMaterial);
      if ((l.m as THREE.Material).transparent) mesh.renderOrder = 3;
      this.root.add(mesh);
    }
    for (const g of this.geos.values()) g.dispose();
    this.geos.clear();
  }
  dispose(): void { for (const o of this.trash) o.dispose(); }
}

// ---- furniture: each stands on the floor at the origin of the kit, its back to −z ----------------------------

const LINEN = 0xf0ede6;
/** parcels on a shelf come in three sizes: width, height, depth */
const CRATES: readonly (readonly [number, number, number])[] = [[0.32, 0.24, 0.3], [0.24, 0.18, 0.26], [0.42, 0.3, 0.34]];

export const FURN = {
  /** Four walls, a floor and a ceiling, each seen from inside only. */
  shell(k: Kit, w: number, d: number, h: number, o: { floor: THREE.Texture; per: number; rough?: number; paper?: THREE.Texture; paperPer?: number; wall?: number; skirt?: number; holes?: [number, number, number, number][]; /** how bright the ceiling is by itself */ glow?: number; /** a door in the wall behind the viewer */ door?: number }): void {
    // floor, ceiling and side walls go on past the missing wall, to where the camera stands
    const x = w / 2, z = d / 2, e = z + 5, wall = new THREE.MeshStandardMaterial({ map: o.paper ?? null, color: o.wall ?? 0xffffff, roughness: 0.94, vertexColors: true });
    k.stuff('floor', new THREE.MeshStandardMaterial({ map: o.floor, roughness: o.rough ?? 0.45, vertexColors: true }), o.per, false);
    k.stuff('paper', wall, o.paperPer ?? 1.2, false);
    k.stuff('ceiling', new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true, emissive: 0xfff8ee, emissiveIntensity: o.glow ?? 0.3 }), 1, false);
    const b = new Builder(), f = new Builder(), c = new Builder(), W = 0xffffff;
    f.floor(-x, -z, x, e, 0, W);
    // the back wall, with holes for windows: x0, y0, x1, y1
    const cut = (o.holes ?? []).slice().sort((p, q) => p[0] - q[0]);
    let at = -x;
    for (const q of cut) { if (q[0] > at) b.quad(at, 0, -z, q[0], 0, -z, q[0], h, -z, at, h, -z, W); if (q[1] > 0) b.quad(q[0], 0, -z, q[2], 0, -z, q[2], q[1], -z, q[0], q[1], -z, W); b.quad(q[0], q[3], -z, q[2], q[3], -z, q[2], h, -z, q[0], h, -z, W); at = q[2]; }
    b.quad(at, 0, -z, x, 0, -z, x, h, -z, at, h, -z, W);
    b.quad(-x, 0, e, -x, 0, -z, -x, h, -z, -x, h, e, W);
    b.quad(x, 0, -z, x, 0, e, x, h, e, x, h, -z, W);
    // the wall behind the viewer gets no light from the sun, which comes from there: it has a little of its own
    const own = wall.clone(), n = new Builder();
    own.emissive.copy(own.color); own.emissiveMap = own.map; own.emissiveIntensity = (o.glow ?? 0.3) * 1.1;
    k.stuff('front', own, o.paperPer ?? 1.2, false);
    n.quad(x, 0, e, -x, 0, e, -x, h, e, x, h, e, W);
    c.quad(-x, h, -z, x, h, -z, x, h, e, -x, h, e, 0xf4f2ec);
    const id = new THREE.Matrix4();
    for (const [key, q] of [['paper', b], ['front', n], ['floor', f], ['ceiling', c]] as const) { const g = q.build(); (k as unknown as { lot(n: string): Builder }).lot(key).add(g, id, 0xffffff); g.dispose(); }
    const s = o.skirt ?? 0xe9e4da;
    k.box('satin', -x, 0, -z, x, 0.08, -z + 0.018, s); k.box('satin', -x, 0, -z, -x + 0.018, 0.08, e, s); k.box('satin', x - 0.018, 0, -z, x, 0.08, e, s); k.box('satin', -x, 0, e - 0.018, x, 0.08, e, s);
    if (o.door !== undefined) {
      const d0 = -x + w * 0.62, d1 = d0 + 0.96;
      k.box('satin', d0 - 0.09, 0, e - 0.05, d1 + 0.09, 2.2, e - 0.01, 0xf2efe8); k.box('satin', d0, 0.01, e - 0.075, d1, 2.11, e - 0.045, o.door);
      k.box('satin', d0 + 0.14, 1.15, e - 0.085, d1 - 0.14, 1.95, e - 0.07, o.door); k.box('satin', d0 + 0.14, 0.2, e - 0.085, d1 - 0.14, 0.95, e - 0.07, o.door);
      k.rod('chrome', d1 - 0.12, 1.04, e - 0.11, d1 - 0.26, 1.04, e - 0.11, 0.011, 0xc9ccce);
    }
    k.solid(-x - 1, -z - 1, x + 1, -z + 0.05); k.solid(-x - 1, -z, -x + 0.05, z); k.solid(x - 0.05, -z, x + 1, z); k.solid(-x - 1, z - 0.05, x + 1, z + 1);
  },

  /** In a hole of the back wall. */
  window(k: Kit, x0: number, y0: number, x1: number, y1: number, z: number, view: THREE.Texture, o: { bars?: number; curtain?: number; frame?: number; dim?: number; sill?: boolean } = {}): void {
    const w = x1 - x0, h = y1 - y0, f = o.frame ?? 0xf6f5f1, n = o.bars ?? 2, t = view.clone();
    t.needsUpdate = true;
    k.pic(t, (x0 + x1) / 2, (y0 + y1) / 2 + 0.1, z - 1.6, w * 2.2, h * 2.2, { glow: true, dim: o.dim ?? 1 });
    k.box('satin', x0, y0, z - 0.14, x1, y0 + 0.05, z + 0.01, f); k.box('satin', x0, y1 - 0.05, z - 0.14, x1, y1, z + 0.01, f);
    for (let i = 0; i <= n; i++) { const x = x0 + (w * i) / n, e = i === 0 ? 0 : i === n ? -0.05 : -0.025; k.box('satin', x + e, y0, z - 0.14, x + e + 0.05, y1, z + 0.01, f); }
    k.box('glass', x0, y0, z - 0.08, x1, y1, z - 0.075, 0xcfe6f2);
    if (o.sill !== false) k.soft('satin', (x0 + x1) / 2, y0 - 0.015, z + 0.09, w + 0.14, 0.035, 0.24, 0.012, f);
    if (o.curtain !== undefined) {
      k.rod('metal', x0 - 0.28, y1 + 0.13, z + 0.13, x1 + 0.28, y1 + 0.13, z + 0.13, 0.013, 0x8d8a86);
      for (const s of [-1, 1]) { const edge = s < 0 ? x0 - 0.22 : x1 + 0.22; for (let i = 0; i < 7; i++) k.rod('cloth', edge - s * i * 0.062, 0.06, z + 0.13 + (i % 2) * 0.03, edge - s * i * 0.055, y1 + 0.12, z + 0.13 + (i % 2) * 0.03, 0.04, shade(o.curtain, i % 2 ? 1 : 0.9), 0.034, 10); }
    }
  },
  radiator(k: Kit, w: number): void { for (let x = -w / 2; x < w / 2; x += 0.08) k.soft('satin', x + 0.04, 0.38, 0.07, 0.065, 0.5, 0.1, 0.022, 0xf0eee8); k.rod('satin', -w / 2 - 0.1, 0.18, 0.05, w / 2, 0.18, 0.05, 0.013, 0xf0eee8); },
  door(k: Kit, color = 0x7a5233, open = 0): void {
    k.box('satin', -0.5, 0, 0, -0.43, 2.1, 0.05, shade(color, 1.15)); k.box('satin', 0.43, 0, 0, 0.5, 2.1, 0.05, shade(color, 1.15)); k.box('satin', -0.5, 2.03, 0, 0.5, 2.1, 0.05, shade(color, 1.15));
    if (open) k.box('matt', -0.43, 0, 0.002, 0.43, 2.03, 0.006, 0x14110f);
    k.at(-0.43, 0.02, -open, () => {
      k.box('wood', 0, 0.01, 0, 0.86, 2.03, 0.035, color);
      for (const [y0, y1] of [[0.2, 0.92], [1.08, 1.86]]) { k.box('wood', 0.13, y0, 0.035, 0.73, y1, 0.043, shade(color, 0.86)); k.box('wood', 0.17, y0 + 0.04, 0.043, 0.69, y1 - 0.04, 0.05, shade(color, 1.06)); }
      k.rod('chrome', 0.78, 1.0, 0.035, 0.78, 1.0, 0.085, 0.011, 0xd8d6d0); k.rod('chrome', 0.78, 1.0, 0.085, 0.67, 1.0, 0.085, 0.009, 0xd8d6d0);
    });
  },
  /** A bed along z, its head at −z. */
  bed(k: Kit, w: number, o: { frame?: number; blanket?: number; l?: number; metal?: boolean; high?: number; messy?: boolean; stuff?: string } = {}): void {
    const l = o.l ?? 2, f = o.frame ?? 0x6b4a30, y = o.high ?? 0.42, b = o.blanket ?? 0x7a8fa8, c = o.stuff ?? 'cloth';
    if (o.high === undefined) { k.dark(0, 0, w, l, 0.6); k.solid(-w / 2, -l / 2, w / 2, l / 2); }
    if (o.metal) {
      for (const x of [-w / 2, w / 2]) for (const z of [-l / 2, l / 2]) if (o.high === undefined) k.rod('metal', x, 0, z, x, y + 0.42, z, 0.02, f);
      for (const z of [-l / 2, l / 2]) { k.rod('metal', -w / 2, y + 0.36, z, w / 2, y + 0.36, z, 0.016, f); for (let i = 1; i < 5; i++) k.rod('metal', -w / 2 + (w * i) / 5, y - 0.1, z, -w / 2 + (w * i) / 5, y + 0.36, z, 0.007, f); }
      for (const x of [-w / 2, w / 2]) k.rod('metal', x, y - 0.1, -l / 2, x, y - 0.1, l / 2, 0.018, f);
    } else {
      k.soft('wood', 0, y - 0.18, 0, w + 0.08, 0.22, l + 0.06, 0.03, f);
      k.soft('cloth', 0, y + 0.28, -l / 2 - 0.05, w + 0.12, 1.02, 0.1, 0.045, shade(f, 1.2));
      for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) k.box('wood', x - 0.03, 0, l / 2 - 0.1, x + 0.03, y - 0.28, l / 2 - 0.04, f);
    }
    k.soft('cloth', 0, y, 0, w - 0.03, 0.17, l - 0.05, 0.05, LINEN);
    k.soft(c, o.messy ? 0.04 : 0, y + 0.075, 0.24, w + (o.messy ? 0.08 : 0.02), 0.09, l * 0.72, 0.04, b, o.messy ? 0.015 : 0, o.messy ? 0.06 : 0);
    if (o.messy) { k.soft(c, 0.05, y + 0.15, -0.28, w * 0.86, 0.12, 0.3, 0.055, shade(b, 0.92), 0.1, 0.12, 0.06); k.soft(c, -0.1, y + 0.13, 0.5, w * 0.6, 0.07, 0.4, 0.03, shade(b, 1.05), 0, 0.5); }
    const p = w > 1.2 ? [-w / 4, w / 4] : [0];
    for (const x of p) k.soft('cloth', x, y + 0.14, -l / 2 + 0.27, w > 1.2 ? w * 0.42 : w * 0.72, 0.13, 0.4, 0.06, 0xfaf8f2, -0.12, o.messy ? 0.2 : 0);
  },
  chair(k: Kit, color = 0x8a6239, seat = 0xb7a88f): void {
    k.dark(0, 0, 0.4, 0.4, 0.4);
    for (const x of [-0.19, 0.19]) { k.rod('wood', x, 0, 0.18, x, 0.44, 0.18, 0.018, color); k.rod('wood', x, 0, -0.2, x * 0.94, 0.92, -0.25, 0.018, color); }
    k.soft('wood', 0, 0.445, 0, 0.44, 0.035, 0.42, 0.012, color); k.soft('cloth', 0, 0.475, 0.005, 0.4, 0.045, 0.38, 0.02, seat);
    for (const y of [0.62, 0.74, 0.86]) k.box('wood', -0.18, y, -0.245, 0.18, y + 0.045, -0.225, color);
    k.solid(-0.2, -0.22, 0.2, 0.2);
  },
  table(k: Kit, w: number, d: number, h: number, color = 0x8a6239, cloth?: number): void {
    k.dark(0, 0, w, d, 0.42);
    k.soft('wood', 0, h - 0.02, 0, w, 0.04, d, 0.012, color);
    if (cloth !== undefined) { k.soft('cloth', 0, h + 0.004, 0, w + 0.02, 0.016, d + 0.02, 0.006, cloth); for (const s of [-1, 1]) k.box('cloth', -w / 2 - 0.01, h - 0.16, s * (d / 2 + 0.008) - 0.003, w / 2 + 0.01, h, s * (d / 2 + 0.008) + 0.003, shade(cloth, 0.95)); }
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.rod('wood', x * (w / 2 - 0.06), 0, z * (d / 2 - 0.06), x * (w / 2 - 0.06), h - 0.03, z * (d / 2 - 0.06), 0.02, color, 0.026);
    k.solid(-w / 2, -d / 2, w / 2, d / 2);
  },
  sofa(k: Kit, w: number, color: number, o: { corner?: boolean; pillow?: number } = {}): void {
    k.dark(0, 0, w, 0.95, 0.6); k.solid(-w / 2, -0.45, w / 2, 0.42);
    k.soft('cloth', 0, 0.2, 0, w, 0.26, 0.9, 0.05, shade(color, 0.9));
    k.soft('cloth', 0, 0.55, -0.36, w, 0.62, 0.2, 0.08, color, -0.08);
    for (const s of [-1, 1]) k.soft('cloth', s * (w / 2 - 0.1), 0.38, 0.0, 0.2, 0.44, 0.9, 0.07, color);
    const n = w > 2.1 ? 3 : 2, cw = (w - 0.44) / n;
    for (let i = 0; i < n; i++) { const x = -w / 2 + 0.22 + cw * (i + 0.5); k.soft('cloth', x, 0.4, 0.06, cw - 0.015, 0.17, 0.72, 0.06, shade(color, 1.06)); k.soft('cloth', x, 0.64, -0.23, cw - 0.03, 0.4, 0.16, 0.07, shade(color, 1.03), -0.16); }
    if (o.pillow !== undefined) for (const s of [-1, 1]) k.soft('cloth', s * (w / 2 - 0.4), 0.62, -0.06, 0.4, 0.4, 0.13, 0.06, o.pillow, -0.32, s * -0.3);
    if (o.corner) { k.soft('cloth', w / 2 - 0.42, 0.2, 0.85, 0.84, 0.26, 0.9, 0.05, shade(color, 0.9)); k.soft('cloth', w / 2 - 0.42, 0.4, 0.84, 0.8, 0.17, 0.86, 0.06, shade(color, 1.06)); k.solid(w / 2 - 0.84, 0.4, w / 2, 1.3); k.dark(w / 2 - 0.42, 0.85, 0.84, 0.9, 0.5); }
  },
  fridge(k: Kit, h = 1.8, color = 0xe9ebec): void {
    k.dark(0, 0, 0.6, 0.62, 0.6); k.solid(-0.3, -0.31, 0.3, 0.31);
    const m = h * 0.36;
    k.soft('satin', 0, m / 2 + 0.03, 0, 0.6, m - 0.02, 0.62, 0.025, color); k.soft('satin', 0, m + (h - m) / 2 + 0.02, 0, 0.6, h - m - 0.02, 0.62, 0.025, color);
    k.rod('metal', 0.25, m * 0.45, 0.335, 0.25, m * 0.92, 0.335, 0.011, 0xb9bdc0); k.rod('metal', 0.25, m + 0.08, 0.335, 0.25, m + 0.5, 0.335, 0.011, 0xb9bdc0);
  },
  /** Cabinets, worktop, hob, sink and wall cupboards along x. */
  kitchen(k: Kit, w: number, o: { front?: number; top?: number; tiles?: THREE.Texture; gloss?: boolean; wall?: boolean } = {}): void {
    const f = o.front ?? 0xe8e2d4, n = Math.round(w / 0.6), s = o.gloss ? 'gloss' : 'satin', cw = w / n;
    k.dark(0, 0.3, w, 0.6, 0.55); k.solid(-w / 2, 0, w / 2, 0.62);
    k.box('matt', -w / 2, 0, 0.02, w / 2, 0.1, 0.54, 0x2b2c2e);
    for (let i = 0; i < n; i++) { const x = -w / 2 + cw * (i + 0.5); k.soft(s, x, 0.48, 0.3, cw - 0.006, 0.74, 0.58, 0.012, f); k.rod('chrome', x - 0.12, 0.8, 0.605, x + 0.12, 0.8, 0.605, 0.006, 0xc9ccce); if (o.wall !== false) { k.soft(s, x, 1.82, 0.17, cw - 0.006, 0.72, 0.34, 0.012, f); k.rod('chrome', x - 0.12, 1.51, 0.352, x + 0.12, 1.51, 0.352, 0.006, 0xc9ccce); } }
    k.soft('gloss', 0, 0.88, 0.305, w + 0.02, 0.04, 0.63, 0.01, o.top ?? 0x4b4642);
    if (o.tiles) k.pic(o.tiles, 0, 1.18, 0.012, w, 0.56, { rough: 0.2 });
    const hob = -w / 2 + cw * 0.9, sink = w / 2 - cw * 1.1;
    k.soft('gloss', hob, 0.905, 0.3, 0.54, 0.012, 0.5, 0.005, 0x111214);
    for (const [x, z] of [[-0.13, -0.11], [0.13, -0.11], [-0.13, 0.12], [0.13, 0.12]]) k.turned('matt', hob + x, 0.912, 0.3 + z, [[0.055, 0], [0.075, 0.001], [0.076, 0.004], [0.05, 0.004]], 0x2e3033, 20);
    k.soft('metal', sink, 0.9, 0.31, 0.5, 0.02, 0.42, 0.01, 0xb8bcc0); k.soft('matt', sink, 0.906, 0.32, 0.4, 0.016, 0.32, 0.007, 0x5c6063);
    k.rod('chrome', sink, 0.9, 0.09, sink, 1.18, 0.09, 0.011, 0xdadcde); k.rod('chrome', sink, 1.18, 0.09, sink, 1.15, 0.27, 0.01, 0xdadcde);
    FURN.pan(k, hob - 0.13, 0.917, 0.42, 0.1, 0xb23b2e);
    // a kettle
    k.turned('chrome', hob + 0.13, 0.917, 0.19, [[0, 0], [0.085, 0], [0.09, 0.03], [0.075, 0.12], [0.035, 0.155], [0.012, 0.16], [0.012, 0.178], [0, 0.18]], 0xd5d8da);
  },
  pan(k: Kit, x: number, y: number, z: number, r: number, color: number): void { k.turned('satin', x, y, z, [[0, 0], [r * 0.94, 0], [r, 0.012], [r, r * 0.95], [r * 0.95, r * 0.95], [r * 0.93, 0.02], [0, 0.02]], color); for (const s of [-1, 1]) k.rod('satin', x + s * r, y + r * 0.72, z - 0.03, x + s * (r + 0.02), y + r * 0.72, z + 0.03, 0.007, color); },
  bowl(k: Kit, x: number, y: number, z: number, r: number, color: number, fill?: number): void { k.turned('gloss', x, y, z, [[0, 0.004], [r * 0.45, 0], [r * 0.5, 0.012], [r * 0.92, r * 0.45], [r, r * 0.62], [r * 0.95, r * 0.62], [r * 0.6, r * 0.2], [0, r * 0.12]], color); if (fill !== undefined) k.turned('satin', x, y, z, [[0, r * 0.52], [r * 0.6, r * 0.5], [r * 0.93, r * 0.45]], fill, 20); },
  /** A tea pot and cups, blue and white with gold: every table has one. */
  tea(k: Kit, x: number, y: number, z: number, cups = 3): void {
    const c = 0x1f3f9c;
    k.turned('gloss', x, y, z, [[0, 0], [0.045, 0], [0.05, 0.01], [0.078, 0.05], [0.075, 0.09], [0.04, 0.122], [0.032, 0.126], [0.03, 0.134], [0.012, 0.145], [0.012, 0.156], [0, 0.16]], c);
    k.turned('gloss', x, y + 0.085, z, [[0.077, 0], [0.0785, 0.003], [0.074, 0.012]], 0xf5f2ea);
    k.rod('gloss', x + 0.06, y + 0.045, z, x + 0.125, y + 0.115, z, 0.014, c, 0.008); k.rod('gloss', x - 0.07, y + 0.095, z, x - 0.115, y + 0.085, z, 0.007, c); k.rod('gloss', x - 0.115, y + 0.085, z, x - 0.075, y + 0.035, z, 0.007, c);
    for (let i = 0; i < cups; i++) { const a = 0.6 + i * 1.5, q = 0.19 + (i % 2) * 0.03; k.turned('gloss', x + Math.cos(a) * q, y, z + Math.sin(a) * q, [[0, 0.003], [0.02, 0], [0.024, 0.006], [0.043, 0.034], [0.046, 0.044], [0.043, 0.044], [0.036, 0.03], [0, 0.03]], i % 2 ? 0xf6f3ea : c, 18); k.turned('satin', x + Math.cos(a) * q, y, z + Math.sin(a) * q, [[0, 0.036], [0.038, 0.034]], 0xa9782c, 14); }
  },
  /** Round bread with a pattern in the middle. */
  non(k: Kit, x: number, y: number, z: number, r = 0.13): void { k.turned('matt', x, y, z, [[0, 0.004], [r * 0.9, 0], [r, 0.014], [r * 0.93, 0.034], [r * 0.7, 0.038], [r * 0.55, 0.018], [0, 0.014]], 0xd9a35a); k.turned('matt', x, y + 0.015, z, [[0, 0.004], [r * 0.4, 0.003], [r * 0.5, 0]], 0xc07f35, 16); },
  tv(k: Kit, w: number, screen: THREE.Texture, y: number): void { const h = w * 0.565; k.soft('gloss', 0, y, 0, w + 0.03, h + 0.03, 0.035, 0.008, 0x0c0d0f); k.pic(screen, 0, y, 0.0185, w, h, { glow: true, dim: 0.85 }); },
  plant(k: Kit, h: number, pot = 0xd9d4ca): void {
    k.dark(0, 0, 0.36, 0.36, 0.5);
    k.turned('satin', 0, 0, 0, [[0, 0], [0.12, 0], [0.17, 0.3], [0.16, 0.3], [0.14, 0.26], [0, 0.26]], pot);
    const g = [0x2f6b34, 0x3f8040, 0x55974b];
    for (let i = 0; i < 20; i++) { const a = i * 2.4, q = 0.2 + (i % 5) * 0.055, y = 0.3 + (i / 20) * h, x1 = Math.cos(a) * q, z1 = Math.sin(a) * q; k.rod('matt', 0, y * 0.85, 0, x1 * 0.6, y + 0.1, z1 * 0.6, 0.006, 0x4a6b35); k.soft('satin', x1, y + 0.11, z1, 0.13, 0.012, 0.27, 0.006, g[i % 3], 0.45, Math.PI / 2 - a); }
    k.solid(-0.16, -0.16, 0.16, 0.16);
  },
  rug(k: Kit, t: THREE.Texture, w: number, d: number): void { k.pic(t, 0, 0.012, 0, w, d, { rx: -Math.PI / 2, rough: 1 }); k.box('cloth', -w / 2, 0, -d / 2, w / 2, 0.01, d / 2, 0x3a2420); },
  pendant(k: Kit, y: number, color = 0xffe2b0, shadeColor?: number): void {
    k.rod('matt', 0, y, 0, 0, y + 0.8, 0, 0.004, 0x222222);
    if (shadeColor === undefined) { k.rod('matt', 0, y - 0.05, 0, 0, y + 0.01, 0, 0.018, 0x222222); k.ball('glow', 0, y - 0.09, 0, 0.034, color, 1.25); } else { k.turned('satin', 0, y - 0.18, 0, [[0.19, 0], [0.18, 0.02], [0.05, 0.17], [0.02, 0.19]], shadeColor); k.ball('glow', 0, y - 0.14, 0, 0.055, color); }
  },
  /** Shelves full of parcels. */
  parcels(k: Kit, w: number, h: number, rows = 4): void {
    k.dark(0, 0, w, 0.5, 0.6); k.solid(-w / 2, -0.25, w / 2, 0.25);
    const lots: THREE.Matrix4[][] = CRATES.map(() => []);
    for (const x of [-w / 2, 0, w / 2]) for (const z of [-0.23, 0.23]) k.box('metal', x - 0.02, 0, z - 0.02, x + 0.02, h, z + 0.02, 0x3a4654);
    for (let r = 0; r < rows; r++) {
      const y = 0.12 + (r * (h - 0.2)) / rows;
      k.box('satin', -w / 2, y - 0.025, -0.24, w / 2, y, 0.24, 0xd8dade);
      for (let x = -w / 2 + 0.05; ; ) {
        const n = Math.floor(k.rnd() * CRATES.length), [bw, bh] = CRATES[n];
        if (x + bw > w / 2 - 0.03) break;
        lots[n].push(mat(x + bw / 2, y + bh / 2, (k.rnd() - 0.5) * 0.05, 0, (k.rnd() - 0.5) * 0.14, 0));
        x += bw + 0.03 + k.rnd() * 0.06;
      }
    }
  },
  /** One parcel by the middle of its bottom. */
  parcel(k: Kit, x: number, y: number, z: number, n = 0, ry = 0): void { k.many(parcelGeometry(...CRATES[n]), parcelMaterial('fargo'), [mat(x, y + CRATES[n][1] / 2, z, 0, ry, 0)]); },
  desk(k: Kit, w: number, color = 0xb98f5e, screen = true): void {
    k.dark(0, 0, w, 0.75, 0.5); k.solid(-w / 2, -0.38, w / 2, 0.38);
    k.soft('wood', 0, 0.74, 0, w, 0.04, 0.76, 0.012, color); k.box('wood', -w / 2 + 0.03, 0.3, 0.34, w / 2 - 0.03, 0.72, 0.36, shade(color, 0.92));
    for (const s of [-1, 1]) k.box('wood', s * (w / 2 - 0.03) - 0.02, 0, -0.35, s * (w / 2 - 0.03) + 0.02, 0.72, 0.35, shade(color, 0.92));
    if (screen) { k.soft('satin', -w * 0.24, 1.06, -0.02, 0.56, 0.35, 0.03, 0.01, 0x17181b, 0, Math.PI - 0.35); k.rod('metal', -w * 0.24, 0.77, 0, -w * 0.24, 0.95, 0, 0.02, 0x9a9da1); k.turned('metal', -w * 0.24, 0.762, 0, [[0, 0.008], [0.1, 0.006], [0.105, 0]], 0x9a9da1, 20); k.soft('satin', -w * 0.2, 0.772, -0.24, 0.42, 0.018, 0.14, 0.006, 0x2a2c30); }
  },
  /** A wide wooden platform to sit on in a teahouse, with its mattresses and low table. */
  tapchan(k: Kit, silk: string, o: { w?: number; food?: boolean } = {}): void {
    const w = o.w ?? 2.6, d = 2.3, c = 0x7a4f2c, y = 0.44;
    k.dark(0, 0, w, d, 0.62); k.solid(-w / 2, -d / 2, w / 2, d / 2);
    k.soft('wood', 0, y - 0.05, 0, w, 0.1, d, 0.02, c);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const px = x * (w / 2 - 0.06), pz = z * (d / 2 - 0.06); k.rod('wood', px, 0, pz, px, z < 0 ? 1.05 : 0.86, pz, 0.045, c, 0.035); k.ball('wood', px, z < 0 ? 1.1 : 0.9, pz, 0.055, shade(c, 1.1)); }
    // the rail on three sides, turned posts between
    for (const [x0, z0, x1, z1] of [[-w / 2 + 0.06, -d / 2 + 0.06, w / 2 - 0.06, -d / 2 + 0.06], [-w / 2 + 0.06, -d / 2 + 0.06, -w / 2 + 0.06, d / 2 - 0.06], [w / 2 - 0.06, -d / 2 + 0.06, w / 2 - 0.06, d / 2 - 0.06]]) { k.rod('wood', x0, 0.82, z0, x1, 0.82, z1, 0.026, c); const n = 9; for (let i = 1; i < n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; k.rod('wood', x, y, z, x, 0.82, z, 0.013, shade(c, 1.15), 0.02, 8); } }
    k.soft(silk, 0, y + 0.05, -d / 2 + 0.42, w - 0.24, 0.1, 0.62, 0.045, 0xffffff);
    for (const s of [-1, 1]) k.soft(silk, s * (w / 2 - 0.42), y + 0.05, 0.2, 0.62, 0.1, d - 0.75, 0.045, 0xffffff);
    k.soft('wood', 0, y + 0.29, 0.14, 1.02, 0.04, 0.78, 0.014, shade(c, 1.25)); for (const x of [-0.44, 0.44]) for (const z of [-0.18, 0.46]) k.rod('wood', x, y, z, x, y + 0.27, z, 0.024, c);
    if (o.food !== false) { const t = y + 0.311; FURN.tea(k, -0.3, t, 0.02, 3); FURN.non(k, 0.33, t, -0.08); FURN.non(k, 0.3, t + 0.03, 0.02); FURN.plov(k, 0.02, t, 0.26); FURN.salad(k, 0.36, t, 0.32); }
  },
  /** Rice, carrots, meat and a head of garlic on a blue dish. */
  plov(k: Kit, x: number, y: number, z: number, r = 0.19): void {
    k.turned('gloss', x, y, z, [[0, 0.004], [r * 0.5, 0], [r * 0.95, 0.028], [r, 0.034], [r * 0.93, 0.034], [r * 0.5, 0.012], [0, 0.012]], 0x2c62b8);
    k.turned('matt', x, y + 0.012, z, [[0, 0.085], [r * 0.3, 0.078], [r * 0.6, 0.045], [r * 0.82, 0.012]], 0xd8a648, 22);
    for (let i = 0; i < 90; i++) { const a = i * 2.4, q = r * 0.8 * Math.sqrt(k.rnd()), h = y + 0.018 + 0.08 * (1 - (q / (r * 0.85)) ** 1.6); k.ball('matt', x + Math.cos(a) * q, h, z + Math.sin(a) * q, 0.008, i % 4 ? 0xe9bf62 : 0xd9761f, 0.7, 1.5); }
    for (let i = 0; i < 7; i++) { const a = i * 0.9, q = r * 0.22 * (0.4 + k.rnd()); k.soft('satin', x + Math.cos(a) * q, y + 0.105, z + Math.sin(a) * q, 0.042, 0.026, 0.034, 0.01, shade(0x6b3a22, 0.85 + k.rnd() * 0.4), k.rnd(), k.rnd() * 3); }
    k.ball('matt', x + r * 0.42, y + 0.085, z, 0.024, 0xe8dcc0, 0.85);
  },
  salad(k: Kit, x: number, y: number, z: number): void { FURN.bowl(k, x, y, z, 0.085, 0xf4f1e8); for (let i = 0; i < 22; i++) { const a = i * 2.4, q = 0.06 * Math.sqrt(k.rnd()); k.soft('gloss', x + Math.cos(a) * q, y + 0.045 + k.rnd() * 0.012, z + Math.sin(a) * q, 0.03, 0.006, 0.022, 0.003, [0xd63a26, 0xe2563a, 0xf2ead8, 0x58a03c][i % 4], k.rnd() - 0.5, k.rnd() * 3); } },
};
