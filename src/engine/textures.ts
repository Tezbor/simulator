// Facades and signs are painted on canvases at start-up: no image files to download.
import * as THREE from 'three';
import { mulberry32 } from '../shared/dom';
import { canvasTexture } from './geo';

export interface Facade {
  map: THREE.CanvasTexture;
  glow: THREE.CanvasTexture;
  /** metres covered by one repeat of the texture */
  tileU: number;
  tileV: number;
}

type Painter = (g: CanvasRenderingContext2D, w: number, h: number, night: boolean, rnd: () => number) => void;

function pair(w: number, h: number, tileU: number, tileV: number, seed: number, paint: Painter): Facade {
  const map = canvasTexture(w, h, (g) => paint(g, w, h, false, mulberry32(seed)));
  const glow = canvasTexture(w, h, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    paint(g, w, h, true, mulberry32(seed));
  });
  return { map, glow, tileU, tileV };
}

const LIT = ['#ffd98a', '#ffe7b0', '#ffc76a', '#fff1cf'];

export function makeFacades(): Record<string, Facade> {
  // Panel apartment block: 4 windows × 4 floors per tile (12 m × 12 m).
  const apart = pair(256, 256, 12, 12, 11, (g, w, h, night, rnd) => {
    if (!night) {
      g.fillStyle = '#f1ede4';
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,0.07)';
      for (let y = 0; y < 4; y++) g.fillRect(0, y * 64 + 61, w, 3);
      for (let x = 0; x < 4; x++) g.fillRect(x * 64, 0, 1, h);
    }
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const lit = rnd() < 0.42;
        const balcony = x % 2 === 1;
        if (night) {
          if (lit) {
            g.fillStyle = LIT[Math.floor(rnd() * LIT.length)];
            g.fillRect(x * 64 + 14, y * 64 + 12, 36, 30);
          }
          continue;
        }
        g.fillStyle = '#fbfaf6';
        g.fillRect(x * 64 + 11, y * 64 + 9, 42, 36);
        g.fillStyle = rnd() < 0.3 ? '#6f8496' : '#4c5f70';
        g.fillRect(x * 64 + 14, y * 64 + 12, 36, 30);
        g.fillStyle = '#fbfaf6';
        g.fillRect(x * 64 + 31, y * 64 + 12, 2, 30);
        if (balcony) {
          g.fillStyle = '#cfc8ba';
          g.fillRect(x * 64 + 8, y * 64 + 40, 48, 14);
          g.fillStyle = 'rgba(0,0,0,0.12)';
          for (let k = 0; k < 6; k++) g.fillRect(x * 64 + 10 + k * 8, y * 64 + 42, 2, 10);
        }
      }
    }
  });

  // Glass office: a curtain wall.
  const modern = pair(256, 256, 12, 13.6, 23, (g, w, h, night, rnd) => {
    if (!night) {
      g.fillStyle = '#8fb3c9';
      g.fillRect(0, 0, w, h);
    }
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 6; x++) {
        const px = (x * w) / 6;
        const py = y * 64;
        if (night) {
          if (rnd() < 0.3) {
            g.fillStyle = rnd() < 0.5 ? '#ffe9b8' : '#d8ecff';
            g.fillRect(px + 2, py + 3, w / 6 - 4, 58);
          }
          continue;
        }
        const shade = 150 + Math.floor(rnd() * 60);
        g.fillStyle = `rgb(${shade - 60},${shade - 10},${shade + 20})`;
        g.fillRect(px + 1, py + 2, w / 6 - 2, 60);
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.fillRect(px + 1, py + 2, w / 6 - 2, 14);
      }
    }
    if (!night) {
      g.fillStyle = '#e9eef2';
      for (let y = 0; y <= 4; y++) g.fillRect(0, y * 64 - 1, w, 3);
      for (let x = 0; x <= 6; x++) g.fillRect((x * w) / 6 - 1, 0, 2, h);
    }
  });

  // Mahalla house: plaster wall, blue window frames, a painted gate (12 m × 6 m).
  const mahalla = pair(256, 128, 12, 6, 37, (g, w, h, night, rnd) => {
    if (night) {
      if (rnd() < 0.8) {
        g.fillStyle = '#ffd98a';
        g.fillRect(30, 34, 34, 34);
      }
      if (rnd() < 0.5) {
        g.fillStyle = '#ffe7b0';
        g.fillRect(190, 34, 34, 34);
      }
      return;
    }
    g.fillStyle = '#efe6d4';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#d5c8ad';
    g.fillRect(0, h - 18, w, 18);
    g.fillStyle = 'rgba(0,0,0,0.05)';
    for (let k = 0; k < 40; k++) g.fillRect(rnd() * w, rnd() * h, 8 + rnd() * 20, 2);
    for (const x of [30, 190]) {
      g.fillStyle = '#2f7fa8';
      g.fillRect(x - 4, 30, 42, 42);
      g.fillStyle = '#48586a';
      g.fillRect(x, 34, 34, 34);
      g.fillStyle = '#2f7fa8';
      g.fillRect(x + 15, 34, 4, 34);
      g.fillRect(x, 49, 34, 4);
    }
    // gate
    g.fillStyle = '#1f6f8f';
    g.fillRect(96, 38, 64, h - 38);
    g.fillStyle = '#2b8cb1';
    g.fillRect(100, 42, 26, h - 46);
    g.fillRect(130, 42, 26, h - 46);
    g.fillStyle = '#f0c75e';
    g.fillRect(124, 84, 8, 4);
  });

  // Shops: glass front with an awning, flats above (10 m × 14 m).
  const shops = pair(256, 256, 10, 14, 51, (g, w, h, night, rnd) => {
    const gf = 78; // ground floor height in px
    if (!night) {
      g.fillStyle = '#e8e1d5';
      g.fillRect(0, 0, w, h);
    }
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 4; x++) {
        const px = x * 64 + 12;
        const py = 10 + y * 58;
        if (night) {
          if (rnd() < 0.45) {
            g.fillStyle = LIT[Math.floor(rnd() * LIT.length)];
            g.fillRect(px + 3, py + 3, 34, 36);
          }
          continue;
        }
        g.fillStyle = '#fbfaf6';
        g.fillRect(px, py, 40, 42);
        g.fillStyle = '#51626f';
        g.fillRect(px + 3, py + 3, 34, 36);
      }
    }
    const y0 = h - gf;
    const awn = ['#c2452f', '#2f7f6a', '#2e5d9c', '#c98a1a'];
    for (let x = 0; x < 2; x++) {
      const px = x * 128;
      if (night) {
        g.fillStyle = '#ffe2a6';
        g.fillRect(px + 10, y0 + 24, 108, gf - 32);
        continue;
      }
      g.fillStyle = '#3d4a55';
      g.fillRect(px + 6, y0 + 20, 116, gf - 24);
      g.fillStyle = '#7fa3b8';
      g.fillRect(px + 10, y0 + 24, 70, gf - 32);
      g.fillStyle = '#8fb1c4';
      g.fillRect(px + 86, y0 + 24, 32, gf - 28);
      g.fillStyle = awn[Math.floor(rnd() * awn.length)];
      g.fillRect(px + 2, y0 + 4, 124, 18);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      for (let k = 0; k < 6; k++) g.fillRect(px + 8 + k * 20, y0 + 4, 10, 18);
    }
  });

  // Warehouse: ribbed metal with a band (12 m × 10 m).
  const industrial = pair(256, 256, 12, 10, 67, (g, w, h, night, rnd) => {
    if (night) {
      for (let x = 0; x < 4; x++) {
        if (rnd() < 0.5) {
          g.fillStyle = '#ffe7b0';
          g.fillRect(x * 64 + 12, 40, 40, 20);
        }
      }
      return;
    }
    g.fillStyle = '#c3c9cd';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.08)';
    for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 3, h);
    g.fillStyle = '#8e969c';
    g.fillRect(0, 0, w, 22);
    for (let x = 0; x < 4; x++) {
      g.fillStyle = '#5b6a76';
      g.fillRect(x * 64 + 12, 40, 40, 20);
    }
    g.fillStyle = '#7b8389';
    g.fillRect(0, h - 26, w, 26);
  });

  return { apart, modern, mahalla, shops, industrial };
}

// ---- Signs: one atlas, one mesh ---------------------------------------------------------------

export interface SignStyle {
  text: string;
  bg: string;
  fg: string;
  accent?: string;
}

export class SignAtlas {
  static COLS = 2;
  static ROWS = 16;
  canvas = document.createElement('canvas');
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  private cells = new Map<string, number>();

  constructor() {
    this.canvas.width = 1024;
    this.canvas.height = 2048;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.fillStyle = '#222';
    this.ctx.fillRect(0, 0, 1024, 2048);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  /** UV rectangle [u0, v0, u1, v1] of a sign, drawing it the first time it is asked for. */
  cell(s: SignStyle): [number, number, number, number] {
    const key = s.text + s.bg;
    let i = this.cells.get(key);
    if (i === undefined) {
      i = this.cells.size % (SignAtlas.COLS * SignAtlas.ROWS);
      this.cells.set(key, i);
      this.draw(i, s);
      this.texture.needsUpdate = true;
    }
    const cw = 1 / SignAtlas.COLS;
    const ch = 1 / SignAtlas.ROWS;
    const cx = i % SignAtlas.COLS;
    const cy = Math.floor(i / SignAtlas.COLS);
    const pad = 0.002;
    return [cx * cw + pad, 1 - (cy + 1) * ch + pad, (cx + 1) * cw - pad, 1 - cy * ch - pad];
  }

  private draw(i: number, s: SignStyle): void {
    const g = this.ctx;
    const W = 512;
    const H = 128;
    const x = (i % SignAtlas.COLS) * W;
    const y = Math.floor(i / SignAtlas.COLS) * H;
    g.fillStyle = s.bg;
    g.fillRect(x, y, W, H);
    if (s.accent) {
      g.fillStyle = s.accent;
      g.fillRect(x, y + H - 14, W, 14);
    }
    g.fillStyle = s.fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = 76;
    const font = (px: number) => `800 ${px}px "Montserrat Variable", Montserrat, Arial, sans-serif`;
    g.font = font(size);
    while (g.measureText(s.text).width > W - 44 && size > 26) {
      size -= 4;
      g.font = font(size);
    }
    g.fillText(s.text, x + W / 2, y + H / 2 + (s.accent ? -5 : 2));
  }
}

export const SIGNS: Record<string, SignStyle> = {
  depo: { text: 'DEPO+', bg: '#ff6501', fg: '#1c1c1c' },
  hub: { text: 'FARGO', bg: '#ffffff', fg: '#ed1f2b', accent: '#17130f' },
  hub2: { text: 'SARALASH MARKAZI', bg: '#ed1f2b', fg: '#ffffff' },
  methane: { text: 'METAN', bg: '#0b6fb8', fg: '#ffffff', accent: '#6fd0ff' },
  petrol: { text: 'BENZIN', bg: '#d42027', fg: '#ffffff', accent: '#ffd21f' },
  charger: { text: 'ZARYADKA', bg: '#11834a', fg: '#ffffff', accent: '#b7f5cf' },
  usta: { text: 'USTA · AVTO TA’MIR', bg: '#f2c318', fg: '#1c1c1c' },
  choyxona: { text: 'CHOYXONA', bg: '#0f6f73', fg: '#fff3d6', accent: '#e0b354' },
  wc: { text: 'HOJATXONA · WC', bg: '#1f6fb0', fg: '#ffffff', accent: '#bfe3ff' },
  wash: { text: 'AVTOMOYKA', bg: '#0b86a8', fg: '#ffffff', accent: '#9cecff' },
  market: { text: 'SAVATCHA', bg: '#1b8a4b', fg: '#ffffff', accent: '#ff9d2e' },
  cafe: { text: 'SHIRIN · NON · TORT', bg: '#8f2436', fg: '#fbe9cf', accent: '#e8b860' },
  home: { text: 'UYIM', bg: '#3a4656', fg: '#ffffff' },
};

const SHOP_COLORS: [string, string][] = [
  ['#7b2d8e', '#ffffff'], ['#0f7a52', '#ffffff'], ['#1f4f9c', '#ffffff'], ['#a3331f', '#fff3d6'],
  ['#b6741a', '#1c1c1c'], ['#28303a', '#ffd76a'], ['#c2185b', '#ffffff'], ['#00838f', '#ffffff'],
];

export function shopSign(name: string, i: number): SignStyle {
  const [bg, fg] = SHOP_COLORS[i % SHOP_COLORS.length];
  return { text: name.toUpperCase(), bg, fg };
}

/** A soft round shadow to put under cars and people. */
export function blobTexture(): THREE.CanvasTexture {
  return canvasTexture(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 30);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  }, false);
}

/** Snow-capped mountains on the horizon: the Chimgan range seen from Tashkent. */
export function mountainTexture(): THREE.CanvasTexture {
  const t = canvasTexture(1536, 192, (g, w, h) => {
    const img = g.createImageData(w, h), px = img.data;
    const dot = (i: number, j: number, m: number): number => { const v = Math.sin((((i % m) + m) % m) * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
    // noise that closes after `m` cells, so the picture joins up with itself
    const soft = (x: number, y: number, m: number): number => {
      const i = Math.floor(x), j = Math.floor(y), f = x - i, k = y - j, u = f * f * (3 - 2 * f), v = k * k * (3 - 2 * k);
      return (dot(i, j, m) * (1 - u) + dot(i + 1, j, m) * u) * (1 - v) + (dot(i, j + 1, m) * (1 - u) + dot(i + 1, j + 1, m) * u) * v;
    };
    const sharp = (x: number, y: number, m: number): number => 1 - Math.abs(soft(x, y, m) * 2 - 1);
    const crest = (x: number, row: number, m: number): number => {
      let sum = 0, amp = 0.55, n = m;
      for (let o = 0; o < 5; o++) { sum += sharp((x / w) * n, row + o * 5.3, n) * amp; amp *= 0.5; n *= 2; }
      return sum;
    };
    for (let x = 0; x < w; x++) {
      const back = 0.24 + crest(x, 3, 9) * 0.66, front = 0.1 + crest(x, 40, 13) * 0.42;
      for (let y = 0; y < h; y++) {
        const up = 1 - y / h, near = up < front, top = near ? front : back, k = (y * w + x) * 4;
        if (up > back && !near) continue;
        // light falls along the slopes; snow holds on near the crest and runs down in tongues
        const slope = sharp((x / w) * 60 + (top - up) * 5, up * 7, 60) * 0.6 + sharp((x / w) * 150, up * 16, 150) * 0.4;
        const snow = near ? 0 : Math.max(0, Math.min(1, (up - 0.56 + (slope - 0.5) * 0.34) * 9)), lit = (near ? 0.86 : 0.9) + slope * 0.2;
        const c = near ? [126, 141, 158] : [150, 165, 186];
        for (let e = 0; e < 3; e++) px[k + e] = Math.min(255, (c[e] + ([238, 242, 248][e] - c[e]) * snow) * lit);
        // the foot is lost in the haze
        const f = Math.max(0, Math.min(1, (up - 0.03) / 0.3));
        px[k + 3] = 255 * f * f * (3 - 2 * f) * Math.min(1, (top - up) * h * 0.8 + 0.2);
      }
    }
    g.putImageData(img, 0, 0);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  return t;
}
