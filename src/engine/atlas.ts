// Two painted atlases for a city: one of facade strips and one of signs. Everything is drawn on
// canvases at start-up, so there are no image files.
//
// A facade strip runs the whole width of its texture and repeats sideways for as long as a wall is;
// upwards a wall is a stack of strips (a ground floor, then floors in threes), which is what lets
// one texture, and so one draw call, hold every kind of building.
import * as THREE from 'three';
import { mulberry32 } from '../shared/dom';
import type { SignStyle } from './textures';

type G = CanvasRenderingContext2D;
type Rnd = () => number;
type Painter = (g: G, w: number, h: number, night: boolean, rnd: Rnd) => void;

export interface Strip {
  /** bottom and top of the strip in the texture */
  v0: number;
  v1: number;
  /** metres across the whole texture, and from the bottom to the top of the strip */
  mu: number;
  mv: number;
}

export type StripName =
  | 'panelG' | 'panelM' | 'grilleM' | 'brickG' | 'brickM' | 'newM' | 'shopA' | 'shopU' | 'glassG' | 'glassM'
  | 'mahalla' | 'ind' | 'hotel' | 'tower' | 'arcade' | 'tile' | 'portal' | 'marble' | 'brickwall' | 'panjara';

export interface WallAtlas {
  map: THREE.CanvasTexture;
  glow: THREE.CanvasTexture;
  s: Record<StripName, Strip>;
}

const WARM = ['#ffd98a', '#ffe7b0', '#ffc76a', '#fff1cf', '#ffe2a0'];

const dark = (g: G, x: number, y: number, w: number, h: number, a: number): void => {
  g.fillStyle = `rgba(0,0,0,${a})`;
  g.fillRect(x, y, w, h);
};
const light = (g: G, x: number, y: number, w: number, h: number, a: number): void => {
  g.fillStyle = `rgba(255,255,255,${a})`;
  g.fillRect(x, y, w, h);
};
const fill = (g: G, c: string, x: number, y: number, w: number, h: number): void => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};

/** Streaks of rain and dust, so a wall is not one flat colour. */
function weather(g: G, w: number, h: number, n: number, seed = 3): void {
  const r = mulberry32(seed);
  for (let k = 0; k < n; k++) {
    g.fillStyle = r() < 0.6 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.05)';
    g.fillRect(r() * w, r() * h, 2 + r() * 5, 6 + r() * 30);
  }
}

/** Brick courses over whatever colour is there. */
function courses(g: G, w: number, h: number): void {
  for (let y = 0; y < h; y += 4) {
    dark(g, 0, y, w, 1, 0.1);
    for (let x = (y / 4) % 2 ? 5 : 0; x < w; x += 10) dark(g, x, y + 1, 1, 3, 0.06);
  }
}

/** A pointed arch standing on y1, its tip at y0. */
function archPath(g: G, x0: number, x1: number, y0: number, y1: number, spring = 0.42): void {
  const mx = (x0 + x1) / 2;
  const ys = y0 + (y1 - y0) * spring;
  g.beginPath();
  g.moveTo(x0, y1);
  g.lineTo(x0, ys);
  g.quadraticCurveTo(x0, y0 + (ys - y0) * 0.3, mx, y0);
  g.quadraticCurveTo(x1, y0 + (ys - y0) * 0.3, x1, ys);
  g.lineTo(x1, y1);
  g.closePath();
}

/** A grid of little crossed squares: the concrete sun-screens of Tashkent. */
function lattice(g: G, x: number, y: number, w: number, h: number, cell: number, color: string, lw = 2.5): void {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.strokeStyle = color;
  g.lineWidth = lw;
  for (let cy = y; cy < y + h; cy += cell) {
    for (let cx = x; cx < x + w; cx += cell) {
      g.strokeRect(cx, cy, cell, cell);
      g.beginPath();
      g.moveTo(cx, cy + cell / 2); g.lineTo(cx + cell / 2, cy); g.lineTo(cx + cell, cy + cell / 2); g.lineTo(cx + cell / 2, cy + cell); g.closePath();
      g.stroke();
    }
  }
  g.restore();
}

interface PaneOpts { frame?: string; lit?: number; bars?: boolean; sill?: boolean; mull?: number }

/** A window: frame, glass with a little sky in it, a curtain, a sill. At night it is lit or it is not there. */
function pane(g: G, x: number, y: number, w: number, h: number, night: boolean, rnd: Rnd, o: PaneOpts = {}): void {
  const r1 = rnd(), r2 = rnd(), r3 = rnd();
  if (night) {
    if (r1 < (o.lit ?? 0.4)) {
      fill(g, WARM[Math.floor(r2 * WARM.length)], x + 3, y + 3, w - 6, h - 6);
      if (r3 < 0.5) fill(g, 'rgba(110,60,20,0.4)', x + 3, y + 3, (w - 6) * (0.2 + r3 * 0.6), h - 6);
    }
    return;
  }
  dark(g, x - 2, y - 2, w + 4, h + 5, 0.16);
  const frame = o.frame ?? '#f4f2ec';
  fill(g, frame, x, y, w, h);
  const gx = x + 3, gy = y + 3, gw = w - 6, gh = h - 6;
  const gr = g.createLinearGradient(0, gy, 0, gy + gh);
  gr.addColorStop(0, '#8fb0c8');
  gr.addColorStop(0.4, r1 < 0.5 ? '#3d5368' : '#4a6177');
  gr.addColorStop(1, '#2b3b4a');
  g.fillStyle = gr;
  g.fillRect(gx, gy, gw, gh);
  if (r2 < 0.6) {
    g.fillStyle = r3 < 0.5 ? 'rgba(240,232,214,0.78)' : 'rgba(214,224,230,0.62)';
    if (r3 < 0.33) g.fillRect(gx, gy, gw, gh * (0.25 + r2));
    else g.fillRect(r3 < 0.66 ? gx : gx + gw * 0.58, gy, gw * 0.42, gh);
  }
  dark(g, gx, gy, gw, 3, 0.3);
  g.fillStyle = frame;
  const n = o.mull ?? 2;
  for (let k = 1; k < n; k++) g.fillRect(gx + (gw * k) / n - 1, gy, 2, gh);
  if (o.bars) {
    g.fillStyle = 'rgba(30,30,30,0.6)';
    for (let k = 1; k < 6; k++) g.fillRect(gx + (gw * k) / 6, gy, 1, gh);
    for (let k = 1; k < 4; k++) g.fillRect(gx, gy + (gh * k) / 4, gw, 1);
  }
  if (o.sill !== false) {
    fill(g, '#ebe7dd', x - 3, y + h, w + 6, 3);
    dark(g, x - 3, y + h + 3, w + 6, 3, 0.2);
  }
}

/** A loggia: a dark recess, the door and window at its back, a parapet in front; many are glazed in. */
function balcony(g: G, x: number, y: number, w: number, fh: number, night: boolean, rnd: Rnd, rail = false): void {
  const r1 = rnd(), r2 = rnd(), r3 = rnd(), r4 = rnd();
  const glazed = !rail && r1 < 0.45;
  const top = y + 12, bot = y + fh - 8;
  if (night) {
    if (r2 < 0.36) {
      g.globalAlpha = glazed ? 0.85 : 0.6;
      fill(g, WARM[Math.floor(r3 * WARM.length)], x + 6, top + 5, w - 12, bot - top - 34);
      g.globalAlpha = 1;
    }
    return;
  }
  fill(g, '#39424c', x + 3, top, w - 6, bot - top);
  fill(g, '#5a6b7b', x + 10, top + 8, w * 0.28, bot - top - 8);
  fill(g, '#66798a', x + w * 0.48, top + 10, w * 0.38, (bot - top) * 0.46);
  dark(g, x + 3, top, w - 6, 11, 0.4);
  dark(g, x + 3, top, 7, bot - top, 0.25);
  if (glazed) {
    fill(g, 'rgba(168,198,218,0.8)', x + 3, top, w - 6, bot - top - 26);
    light(g, x + 3, top + 6, w - 6, 9, 0.2);
    g.fillStyle = '#f1efe8';
    for (let k = 0; k <= 3; k++) g.fillRect(x + 3 + ((w - 8) * k) / 3, top, 2.5, bot - top - 26);
    g.fillRect(x + 3, top, w - 6, 3);
  }
  const py = bot - 27;
  if (rail) {
    g.fillStyle = '#3a3f45';
    g.fillRect(x + 1, py, w - 2, 2.5);
    for (let k = 0; k <= 12; k++) g.fillRect(x + 1 + ((w - 4) * k) / 12, py, 1.5, 27);
  } else {
    fill(g, r3 < 0.5 ? '#cfc7b6' : '#c3c9ca', x + 1, py, w - 2, 27);
    light(g, x + 1, py, w - 2, 3, 0.5);
    dark(g, x + 1, py + 24, w - 2, 3, 0.22);
    for (let k = 1; k < 4; k++) dark(g, x + 1 + ((w - 2) * k) / 4, py + 3, 1.5, 21, 0.14);
  }
  fill(g, '#a9a294', x, bot, w, 4);
  dark(g, x, bot + 4, w, 5, 0.28);
  if (r4 < 0.22) {
    const cols = ['#c94f4f', '#e8e4da', '#4f7fc9', '#e0b84a'];
    for (let k = 0; k < 4; k++) fill(g, cols[(k + Math.floor(r4 * 40)) % 4], x + 10 + k * ((w - 24) / 4), py - 16, (w - 30) / 4, 14);
  }
}

function ac(g: G, x: number, y: number): void {
  dark(g, x + 2, y + 3, 24, 16, 0.25);
  fill(g, '#e9ebec', x, y, 24, 15);
  g.fillStyle = '#b3b9be';
  g.beginPath();
  g.arc(x + 8, y + 7.5, 5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#8a9096';
  for (let k = 0; k < 3; k++) g.fillRect(x + 15, y + 3 + k * 3.5, 7, 1.5);
}

/** A front door under a little canopy, in the middle bay of a ground floor. */
function entrance(g: G, x: number, w: number, h: number, night: boolean, door: string): void {
  if (night) {
    const gr = g.createRadialGradient(x + w / 2, 22, 2, x + w / 2, 30, 46);
    gr.addColorStop(0, 'rgba(255,226,160,0.95)');
    gr.addColorStop(1, 'rgba(255,226,160,0)');
    g.fillStyle = gr;
    g.fillRect(x - 20, 0, w + 40, h);
    return;
  }
  fill(g, '#b8b2a4', x - 10, 8, w + 20, 7);
  dark(g, x - 10, 15, w + 20, 9, 0.3);
  fill(g, '#474c52', x, 15, w, h - 21);
  fill(g, door, x + 10, 27, w - 20, h - 33);
  light(g, x + 10, 27, w - 20, 2, 0.25);
  fill(g, '#2f3b46', x + 17, 33, 13, 17);
  fill(g, '#d9c88a', x + w - 19, 60, 3, 7);
  fill(g, '#b5b0a5', x - 6, h - 6, w + 12, 6);
  light(g, x - 6, h - 6, w + 12, 1.5, 0.4);
  fill(g, '#f5f0d8', x + w / 2 - 4, 17, 8, 4);
}

// ---- the strips ----------------------------------------------------------------------------------

/** Concrete-panel flats, three floors to a strip: windows and loggias in turn. */
const panelM: Painter = (g, w, h, night, rnd) => {
  const bw = w / 5, fh = 96, nf = Math.round(h / fh);
  if (!night) {
    fill(g, '#d8d2c4', 0, 0, w, h);
    const r = mulberry32(7);
    for (let f = 0; f < nf; f++) for (let b = 0; b < 5; b++) dark(g, b * bw, f * fh, bw, fh, r() * 0.06);
    weather(g, w, h, 70);
    for (let f = 0; f <= nf; f++) { dark(g, 0, f * fh - 1, w, 2, 0.22); light(g, 0, f * fh + 1, w, 1, 0.25); }
    for (let b = 0; b <= 5; b++) dark(g, b * bw - 1, 0, 2, h, 0.16);
  }
  for (let f = 0; f < nf; f++) {
    for (let b = 0; b < 5; b++) {
      const x = b * bw, y = f * fh;
      if (b === 1 || b === 3) balcony(g, x + 4, y, bw - 8, fh, night, rnd);
      else {
        pane(g, x + 24, y + 22, bw - 48, 50, night, rnd, { mull: b === 2 ? 3 : 2 });
        const r = rnd();
        if (!night && r < 0.3) ac(g, x + (r < 0.15 ? 3 : bw - 27), y + 74);
      }
    }
  }
};

const panelG: Painter = (g, w, h, night, rnd) => {
  const bw = w / 5;
  if (!night) {
    fill(g, '#d0cabb', 0, 0, w, h);
    weather(g, w, h, 30, 5);
    fill(g, '#8f8a80', 0, h - 18, w, 18);
    light(g, 0, h - 18, w, 2, 0.2);
    dark(g, 0, 0, w, 2, 0.22);
    for (let b = 0; b <= 5; b++) dark(g, b * bw - 1, 0, 2, h - 18, 0.14);
  }
  for (let b = 0; b < 5; b++) if (b !== 2) pane(g, b * bw + 26, 20, bw - 52, 44, night, rnd, { bars: true, lit: 0.3 });
  entrance(g, 2 * bw + 18, bw - 36, h, night, '#6b4a35');
};

/** The Tashkent series: loggias behind ornamental concrete screens, turquoise mosaic under the windows. */
const grilleM: Painter = (g, w, h, night, rnd) => {
  const bw = w / 5, fh = 96, nf = Math.round(h / fh);
  if (!night) {
    fill(g, '#e0d6c0', 0, 0, w, h);
    weather(g, w, h, 60, 9);
    for (let f = 0; f <= nf; f++) { dark(g, 0, f * fh - 1, w, 2, 0.2); light(g, 0, f * fh + 1, w, 1, 0.25); }
  }
  for (let f = 0; f < nf; f++) {
    for (let b = 0; b < 5; b++) {
      const x = b * bw, y = f * fh;
      if (b === 1 || b === 4) {
        const lit = rnd() < 0.3;
        if (night) {
          if (lit) fill(g, 'rgba(255,214,140,0.8)', x + 8, y + 8, bw - 16, fh - 16);
          else continue;
        } else {
          fill(g, '#353d46', x + 6, y + 6, bw - 12, fh - 12);
          dark(g, x + 6, y + 6, bw - 12, 10, 0.4);
        }
        lattice(g, x + 6, y + 6, bw - 12, fh - 12, 15, night ? '#000' : '#f0e8d6');
        if (!night) { g.strokeStyle = '#f0e8d6'; g.lineWidth = 4; g.strokeRect(x + 6, y + 6, bw - 12, fh - 12); }
      } else {
        pane(g, x + 22, y + 18, bw - 44, 50, night, rnd, { mull: 2 });
        if (!night) {
          fill(g, '#2a9da3', x + 22, y + 74, bw - 44, 15);
          const r = mulberry32(f * 5 + b);
          for (let k = 0; k < 30; k++) fill(g, r() < 0.5 ? '#48bcc0' : '#1b7f86', x + 22 + Math.floor(r() * (bw - 48)), y + 74 + Math.floor(r() * 12), 4, 3);
        }
      }
    }
  }
};

/** Yellow Tashkent brick, red-brick bands and lintels, small balconies with iron rails. */
const brickM: Painter = (g, w, h, night, rnd) => {
  const bw = w / 5, fh = 96, nf = Math.round(h / fh);
  if (!night) {
    fill(g, '#d4bb88', 0, 0, w, h);
    weather(g, w, h, 50, 13);
    courses(g, w, h);
    for (let f = 0; f <= nf; f++) fill(g, '#a65a3e', 0, f * fh - 3, w, 6);
    fill(g, '#8d9296', 3, 0, 4, h);
  }
  for (let f = 0; f < nf; f++) {
    for (let b = 0; b < 5; b++) {
      const x = b * bw, y = f * fh;
      if (b === 1 || b === 3) {
        if (!night) fill(g, '#a65a3e', x + 14, y + 10, bw - 28, 5);
        balcony(g, x + 12, y + 4, bw - 24, fh - 4, night, rnd, true);
      } else {
        if (!night) fill(g, '#a65a3e', x + 20, y + 14, bw - 40, 6);
        pane(g, x + 24, y + 22, bw - 48, 52, night, rnd, { mull: 2 });
        const r = rnd();
        if (!night && r < 0.22) ac(g, x + bw - 27, y + 76);
      }
    }
  }
};

const brickG: Painter = (g, w, h, night, rnd) => {
  const bw = w / 5;
  if (!night) {
    fill(g, '#d4bb88', 0, 0, w, h);
    courses(g, w, h);
    fill(g, '#a65a3e', 0, 0, w, 4);
    fill(g, '#9b958a', 0, h - 20, w, 20);
    light(g, 0, h - 20, w, 2, 0.25);
    fill(g, '#8d9296', 3, 0, 4, h);
  }
  for (let b = 0; b < 5; b++) if (b !== 2) pane(g, b * bw + 26, 18, bw - 52, 46, night, rnd, { bars: true, lit: 0.3 });
  entrance(g, 2 * bw + 20, bw - 40, h, night, '#3f5a4a');
};

/** A newer block of flats: plaster in two colours, wide dark-framed windows, glass rails. */
const newM: Painter = (g, w, h, night, rnd) => {
  const bw = w / 4, fh = 96, nf = Math.round(h / fh);
  if (!night) {
    fill(g, '#e8e1d3', 0, 0, w, h);
    fill(g, '#b56a4c', bw, 0, bw, h);
    fill(g, '#b56a4c', 3 * bw, 0, bw, h);
    for (let f = 0; f <= nf; f++) dark(g, 0, f * fh - 1, w, 2, 0.14);
    for (let b = 0; b <= 4; b++) dark(g, b * bw - 1, 0, 2, h, 0.12);
    weather(g, w, h, 30, 17);
  }
  for (let f = 0; f < nf; f++) {
    for (let b = 0; b < 4; b++) {
      const x = b * bw, y = f * fh;
      pane(g, x + 20, y + 14, bw - 40, 64, night, rnd, { frame: '#3a3f45', mull: 3, sill: false, lit: 0.45 });
      if (!night && b % 2 === 1) {
        fill(g, 'rgba(180,210,225,0.55)', x + 16, y + 56, bw - 32, 28);
        fill(g, '#3a3f45', x + 16, y + 56, bw - 32, 2);
        dark(g, x + 16, y + 84, bw - 32, 4, 0.3);
      }
    }
  }
};

/** A room behind glass at night: lamps under the ceiling, shelves with goods, the bars of the frame; now and then it has closed. */
function inside(g: G, x: number, y: number, w: number, h: number, r1: number, lobby = false): void {
  const r = mulberry32(Math.floor(r1 * 1e6) + 3), shut = !lobby && r1 < 0.22, cool = r1 > 0.62;
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, shut ? '#3a2c1a' : cool ? '#a9c0d0' : '#d9b276');
  gr.addColorStop(0.42, shut ? '#1d150c' : cool ? '#6f8796' : '#94703f');
  gr.addColorStop(1, shut ? '#0c0905' : cool ? '#2f3b44' : '#3d2b16');
  g.fillStyle = gr;
  g.fillRect(x, y, w, h);
  if (!shut) for (let j = 0; j < 3; j++) fill(g, cool ? '#f4fbff' : '#fff1cf', x + w * (0.1 + j * 0.31), y + 4, w * 0.17, 3);
  const goods = ['#c9543c', '#e0b34a', '#5f9a6a', '#5b86b0', '#d8d2c2', '#a85f86'];
  for (let k = 0; k < (lobby ? 1 : 3); k++) {
    const sy = y + h * (lobby ? 0.78 : 0.42 + k * 0.21);
    if (!lobby) for (let gx = x + 4; gx < x + w - 8;) { const gw = 4 + r() * 7, gh = 5 + r() * (h * 0.11); g.globalAlpha = shut ? 0.16 : 0.62; fill(g, goods[Math.floor(r() * goods.length)], gx, sy - gh, gw, gh); g.globalAlpha = 1; gx += gw + 1 + r() * 5; }
    dark(g, x, sy, w, lobby ? h * 0.22 : 2.5, 0.55);
  }
  // somebody at the counter
  if (!shut && r() < 0.6) { const px = x + w * (0.2 + r() * 0.6), py = y + h * 0.5; dark(g, px, py, 9, h * 0.5, 0.7); g.fillStyle = 'rgba(0,0,0,0.7)'; g.beginPath(); g.arc(px + 4.5, py - 4, 4.4, 0, 7); g.fill(); }
  for (let j = 1; j < 3; j++) fill(g, '#000', x + (w * j) / 3 - 1.5, y, 3, h);
}

/** A row of shop fronts: glass, a door, a fascia or an awning. */
const shopA: Painter = (g, w, h, night, rnd) => {
  const units: [number, number, string][] = [[0, 176, '#7b2d2d'], [176, 160, '#2f4f6a'], [336, 176, '#3d6b4f']];
  if (!night) fill(g, '#d9d2c4', 0, 0, w, h);
  units.forEach(([x, uw, fascia], k) => {
    const r1 = rnd(), r2 = rnd();
    if (night) {
      inside(g, x + 8, r2 < 0.6 ? 50 : 38, uw - 16, h - (r2 < 0.6 ? 64 : 52), r1);
      return;
    }
    fill(g, '#3c444c', x + 5, 34, uw - 10, h - 46);
    const gr = g.createLinearGradient(0, 38, 0, h - 14);
    gr.addColorStop(0, '#9dbdd2');
    gr.addColorStop(0.45, '#4d6679');
    gr.addColorStop(1, '#31414f');
    g.fillStyle = gr;
    g.fillRect(x + 8, 38, uw - 16, h - 52);
    const r = mulberry32(k + 41);
    for (let j = 0; j < 7; j++) fill(g, `rgba(${200 + Math.floor(r() * 55)},${170 + Math.floor(r() * 60)},${120 + Math.floor(r() * 80)},0.32)`, x + 12 + r() * (uw - 50), 62 + r() * 30, 14 + r() * 16, 10 + r() * 14);
    g.fillStyle = '#3c444c';
    for (let j = 1; j < 3; j++) g.fillRect(x + 8 + ((uw - 16) * j) / 3 - 1.5, 38, 3, h - 52);
    // the door, in the middle third
    const dx = x + 8 + (uw - 16) / 3 + 4;
    fill(g, '#c9d6de', dx, 46, (uw - 16) / 3 - 8, h - 60);
    fill(g, 'rgba(60,80,95,0.75)', dx + 3, 49, (uw - 16) / 3 - 14, h - 66);
    fill(g, '#e8e2c8', dx + (uw - 16) / 3 - 16, 84, 3, 10);
    fill(g, '#6f6a62', x, h - 12, uw, 12);
    light(g, x, h - 12, uw, 1.5, 0.3);
    fill(g, '#cfc8ba', x, 0, 5, h);
    fill(g, fascia, x + 5, 5, uw - 10, 27);
    light(g, x + 5, 5, uw - 10, 2, 0.3);
    dark(g, x + 5, 32, uw - 10, 5, 0.3);
    if (r2 < 0.6) {
      const c = ['#c2452f', '#2f7f6a', '#c98a1a'][Math.floor(r1 * 3)];
      for (let j = 0; j < 8; j++) fill(g, j % 2 ? '#f2ede2' : c, x + 8 + ((uw - 16) * j) / 8, 34, (uw - 16) / 8, 15);
      dark(g, x + 8, 49, uw - 16, 6, 0.3);
    }
  });
};

/** The plastered floor above a shop. */
const shopU: Painter = (g, w, h, night, rnd) => {
  const bw = w / 5;
  if (!night) {
    fill(g, '#e6dfd1', 0, 0, w, h);
    weather(g, w, h, 30, 23);
    fill(g, '#f3eee3', 0, 0, w, 9);
    dark(g, 0, 9, w, 5, 0.22);
    dark(g, 0, h - 2, w, 2, 0.2);
  }
  for (let b = 0; b < 5; b++) {
    pane(g, b * bw + 24, 22, bw - 48, 50, night, rnd, { mull: 2, lit: 0.45 });
    const r = rnd();
    if (!night && r < 0.35) ac(g, b * bw + 2, 70);
  }
};

/** The lobby floor of an office block. */
const glassG: Painter = (g, w, h, night, rnd) => {
  if (!night) fill(g, '#4c4a48', 0, 0, w, h);
  for (let k = 0; k < 4; k++) {
    const x = k * 128 + 10, r1 = rnd();
    if (night) {
      inside(g, x, 30, 108, h - 40, r1, true);
      continue;
    }
    const gr = g.createLinearGradient(0, 28, 0, h);
    gr.addColorStop(0, '#a9c6d8');
    gr.addColorStop(0.5, '#4f6a7c');
    gr.addColorStop(1, '#2c3a46');
    g.fillStyle = gr;
    g.fillRect(x, 28, 108, h - 38);
    fill(g, '#cfd5d9', x + 53, 28, 2, h - 38);
  }
  if (night) return;
  // the doors in the middle, under a canopy
  fill(g, '#dfe6ea', 214, 40, 84, h - 50);
  fill(g, 'rgba(70,95,110,0.8)', 218, 44, 36, h - 56);
  fill(g, 'rgba(70,95,110,0.8)', 258, 44, 36, h - 56);
  fill(g, '#e8eaec', 190, 18, 132, 9);
  dark(g, 190, 27, 132, 8, 0.35);
  fill(g, '#3a3836', 0, h - 10, w, 10);
  fill(g, '#5d5a57', 0, 0, w, 14);
};

function curtainWall(cols: number, floors: number, c0: string, c1: string, c2: string, litP: number): Painter {
  return (g, w, h, night, rnd) => {
    const cw = w / cols, fh = h / floors;
    if (!night) {
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, c0);
      gr.addColorStop(0.5, c1);
      gr.addColorStop(1, c2);
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    }
    for (let f = 0; f < floors; f++) {
      for (let c = 0; c < cols; c++) {
        const r1 = rnd(), r2 = rnd();
        const x = c * cw, y = f * fh;
        if (night) {
          if (r1 < litP) fill(g, r2 < 0.5 ? '#ffe9b8' : '#d8ecff', x + 2, y + fh * 0.2, cw - 4, fh * 0.74);
          continue;
        }
        dark(g, x, y, cw, fh, r1 * 0.16);
        light(g, x, y + fh * 0.18, cw, fh * 0.2, 0.05 + r2 * 0.1);
        dark(g, x, y, cw, fh * 0.16, 0.22);
      }
    }
    if (night) return;
    // a streak of sky across the glass
    g.save();
    g.globalAlpha = 0.13;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(w * 0.1, h); g.lineTo(w * 0.42, 0); g.lineTo(w * 0.62, 0); g.lineTo(w * 0.3, h);
    g.fill();
    g.restore();
    for (let f = 0; f <= floors; f++) fill(g, 'rgba(225,232,238,0.85)', 0, f * fh - 1, w, 2);
    for (let c = 0; c <= cols; c++) fill(g, 'rgba(225,232,238,0.85)', c * cw - 1, 0, 2, h);
  };
}

/** A mahalla house on the street: a plastered wall, blue window frames and a painted iron gate. */
const mahalla: Painter = (g, w, h, night, rnd) => {
  const r1 = rnd(), r2 = rnd();
  if (night) {
    if (r1 < 0.8) fill(g, '#ffd98a', 73, 39, 38, 38);
    if (r2 < 0.5) fill(g, '#ffe7b0', 393, 39, 38, 38);
    const gr = g.createRadialGradient(256, 26, 2, 256, 40, 50);
    gr.addColorStop(0, 'rgba(255,226,160,0.9)');
    gr.addColorStop(1, 'rgba(255,226,160,0)');
    g.fillStyle = gr;
    g.fillRect(190, 0, 132, 100);
    return;
  }
  fill(g, '#ece4d2', 0, 0, w, h);
  weather(g, w, h, 40, 31);
  fill(g, '#b7c2c6', 0, h - 30, w, 30);
  dark(g, 0, h - 31, w, 2, 0.25);
  fill(g, '#8b8f93', 0, 0, w, 6);
  dark(g, 0, 6, w, 6, 0.25);
  for (const x of [70, 390]) {
    dark(g, x - 2, 34, 48, 50, 0.15);
    fill(g, '#2f7fa8', x, 36, 44, 44);
    fill(g, '#44566a', x + 3, 39, 38, 38);
    fill(g, 'rgba(235,228,210,0.7)', x + 3, 39, 38, 14);
    g.fillStyle = '#2f7fa8';
    g.fillRect(x + 20, 39, 3, 38);
    g.fillRect(x + 3, 56, 38, 3);
    fill(g, '#dcd4c0', x - 4, 80, 52, 4);
  }
  // the gate
  fill(g, '#d2c6aa', 190, 24, 132, h - 24);
  fill(g, '#8b8f93', 182, 18, 148, 8);
  dark(g, 186, 26, 140, 5, 0.3);
  fill(g, '#22707f', 200, 32, 112, h - 32);
  for (const x of [203, 258]) {
    fill(g, '#2f8d9d', x, 50, 51, h - 54);
    g.fillStyle = '#5fb7c4';
    g.beginPath();
    g.moveTo(x + 25.5, 62); g.lineTo(x + 43, 86); g.lineTo(x + 25.5, 110); g.lineTo(x + 8, 86); g.closePath();
    g.fill();
    g.fillStyle = '#184f5b';
    for (let k = 0; k < 8; k++) g.fillRect(x + 3 + k * 6.4, 35, 2, 13);
  }
  fill(g, '#f0c75e', 252, 84, 8, 4);
  fill(g, '#1f4fa8', 328, 44, 18, 12);
  fill(g, '#6b4a30', 120, h - 16, 54, 5);
  fill(g, '#4f3622', 124, h - 11, 4, 11);
  fill(g, '#4f3622', 166, h - 11, 4, 11);
};

/** A shed: ribbed sheet metal, a strip of windows up high, a roller door. */
const ind: Painter = (g, w, h, night, rnd) => {
  if (night) {
    for (let x = 0; x < 4; x++) if (rnd() < 0.5) fill(g, '#ffe7b0', x * 128 + 20, 30, 88, 22);
    fill(g, '#ffdf9a', 250, 58, 12, 5);
    return;
  }
  fill(g, '#c3c9cd', 0, 0, w, h);
  for (let x = 0; x < w; x += 8) dark(g, x, 0, 3, h, 0.08);
  weather(g, w, h, 40, 37);
  fill(g, '#8e969c', 0, 0, w, 20);
  dark(g, 0, 20, w, 3, 0.2);
  for (let x = 0; x < 4; x++) {
    fill(g, '#5b6a76', x * 128 + 20, 30, 88, 22);
    light(g, x * 128 + 20, 30, 88, 5, 0.2);
    for (let k = 1; k < 4; k++) fill(g, '#c3c9cd', x * 128 + 20 + k * 22 - 1, 30, 2, 22);
  }
  fill(g, '#9a9a94', 0, h - 22, w, 22);
  fill(g, '#5f707d', 196, 66, 120, h - 66);
  for (let y = 70; y < h; y += 7) dark(g, 196, y, 120, 1.5, 0.25);
  for (const x of [186, 316]) for (let k = 0; k < 8; k++) fill(g, k % 2 ? '#1c1c1c' : '#f2c318', x, h - 8 * (k + 1), 10, 8);
  fill(g, '#7a8791', 60, 110, 34, h - 110);
  fill(g, '#2f3b46', 66, 118, 22, 20);
};

/** Hotel Uzbekistan: floor after floor of concrete cells with rounded tops. */
const hotel: Painter = (g, w, h, night, rnd) => {
  const cw = w / 10, fh = 64, nf = Math.round(h / fh);
  if (!night) {
    fill(g, '#e3d2ad', 0, 0, w, h);
    weather(g, w, h, 30, 43);
  }
  for (let f = 0; f < nf; f++) {
    for (let c = 0; c < 10; c++) {
      const x = c * cw, y = f * fh, r1 = rnd(), r2 = rnd();
      const cell = () => {
        g.beginPath();
        g.moveTo(x + 7, y + 60);
        g.lineTo(x + 7, y + 22);
        g.quadraticCurveTo(x + 7, y + 6, x + cw / 2, y + 6);
        g.quadraticCurveTo(x + cw - 7, y + 6, x + cw - 7, y + 22);
        g.lineTo(x + cw - 7, y + 60);
        g.closePath();
      };
      if (night) {
        if (r1 < 0.34) { g.fillStyle = WARM[Math.floor(r2 * WARM.length)]; cell(); g.fill(); }
        continue;
      }
      const gr = g.createLinearGradient(0, y + 6, 0, y + 60);
      gr.addColorStop(0, '#2c2823');
      gr.addColorStop(0.6, '#4c4a44');
      gr.addColorStop(1, '#6f7474');
      g.fillStyle = gr;
      cell();
      g.fill();
      g.strokeStyle = 'rgba(255,248,228,0.7)';
      g.lineWidth = 1.5;
      g.stroke();
      fill(g, '#cdbd98', x + 7, y + 46, cw - 14, 3);
    }
    if (!night) { dark(g, 0, f * fh + 61, w, 3, 0.25); light(g, 0, f * fh, w, 2, 0.3); }
  }
};

/** Two storeys of pointed niches in yellow brick: the front of a madrasah. */
const arcade: Painter = (g, w, h, night, rnd) => {
  const bw = w / 4, sh = h / 2;
  if (!night) {
    fill(g, '#d2b783', 0, 0, w, h);
    weather(g, w, h, 40, 47);
    courses(g, w, h);
  }
  for (let s = 0; s < 2; s++) {
    for (let b = 0; b < 4; b++) {
      const x = b * bw, y = s * sh, r1 = rnd();
      if (night) {
        if (r1 < 0.25) { g.fillStyle = 'rgba(255,200,120,0.55)'; archPath(g, x + 22, x + bw - 22, y + 16, y + sh - 6); g.fill(); }
        continue;
      }
      fill(g, '#1f8f9a', x + 12, y + 8, bw - 24, sh - 14);
      const r = mulberry32(b + s * 4 + 3);
      for (let k = 0; k < 26; k++) fill(g, r() < 0.5 ? '#16408f' : '#e9e2c4', x + 14 + r() * (bw - 30), y + 10 + r() * 40, 4, 4);
      const gr = g.createLinearGradient(0, y + 14, 0, y + sh);
      gr.addColorStop(0, '#3d3429');
      gr.addColorStop(1, '#7a6a50');
      g.fillStyle = gr;
      archPath(g, x + 20, x + bw - 20, y + 14, y + sh - 6);
      g.fill();
      g.strokeStyle = '#ead9ab';
      g.lineWidth = 3;
      g.stroke();
      fill(g, '#5a3d28', x + bw / 2 - 12, y + sh - 48, 24, 42);
      lattice(g, x + bw / 2 - 12, y + sh - 74, 24, 20, 8, '#e9dcb6', 1.5);
      g.strokeStyle = '#b99d68';
      g.lineWidth = 2;
      g.strokeRect(x + 12, y + 8, bw - 24, sh - 14);
    }
    if (!night) { fill(g, '#bfa06a', 0, s * sh + sh - 6, w, 6); light(g, 0, s * sh + sh - 6, w, 1.5, 0.35); }
  }
};

/** A band of blue majolica. */
const tile: Painter = (g, w, h, night) => {
  if (night) return;
  fill(g, '#16408f', 0, 0, w, h);
  fill(g, '#25b0b5', 0, 0, w, 6);
  fill(g, '#25b0b5', 0, h - 6, w, 6);
  fill(g, '#f1ecd9', 0, 6, w, 1.5);
  fill(g, '#f1ecd9', 0, h - 7.5, w, 1.5);
  for (let x = 32; x < w; x += 64) {
    g.save();
    g.translate(x, h / 2);
    g.fillStyle = '#25b0b5';
    g.fillRect(-15, -15, 30, 30);
    g.rotate(Math.PI / 4);
    g.fillRect(-15, -15, 30, 30);
    g.strokeStyle = '#f1ecd9';
    g.lineWidth = 1.5;
    g.strokeRect(-15, -15, 30, 30);
    g.fillStyle = '#16408f';
    g.fillRect(-7, -7, 14, 14);
    g.fillStyle = '#e8b93c';
    g.fillRect(-3, -3, 6, 6);
    g.restore();
    g.fillStyle = '#f1ecd9';
    g.beginPath();
    g.moveTo(x + 32, h / 2 - 8); g.lineTo(x + 38, h / 2); g.lineTo(x + 32, h / 2 + 8); g.lineTo(x + 26, h / 2); g.closePath();
    g.fill();
  }
};

/** Three gateways side by side: a tiled pishtaq, a white marble one, and a tall arch of a theatre. */
const portal: Painter = (g, w, h, night) => {
  const scribble = (x: number, y: number, ww: number, hh: number, c: string, seed: number) => {
    const r = mulberry32(seed);
    g.fillStyle = c;
    for (let k = 0; k < ww / 5; k++) g.fillRect(x + k * 5 + r() * 2, y + 3 + r() * (hh - 9), 2 + r() * 3, 2 + r() * 5);
  };
  const niche = (x0: number, x1: number, y0: number, lightCol: string) => {
    const gr = g.createRadialGradient((x0 + x1) / 2, h - 20, 4, (x0 + x1) / 2, h - 60, 130);
    gr.addColorStop(0, lightCol);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.save();
    archPath(g, x0, x1, y0, h);
    g.clip();
    g.fillStyle = gr;
    g.fillRect(x0, 0, x1 - x0, h);
    g.restore();
  };
  if (night) {
    niche(34, 158, 52, 'rgba(255,205,130,0.9)');
    niche(226, 350, 52, 'rgba(255,230,180,0.9)');
    niche(398, 498, 18, 'rgba(255,214,140,0.95)');
    return;
  }
  // -- blue tiles on yellow brick --
  fill(g, '#d2b783', 0, 0, 192, h);
  g.save(); g.beginPath(); g.rect(0, 0, 192, h); g.clip(); courses(g, 192, h); g.restore();
  fill(g, '#16408f', 10, 8, 172, h - 8);
  fill(g, '#25b0b5', 14, 12, 164, 4);
  fill(g, '#d2b783', 24, 40, 144, h - 40);
  scribble(16, 16, 160, 24, '#f1ecd9', 3);
  for (let y = 46; y < h; y += 16) { fill(g, '#25b0b5', 13, y, 8, 8); fill(g, '#25b0b5', 171, y, 8, 8); }
  fill(g, '#1a9aa6', 34, 46, 124, 84);
  const r = mulberry32(61);
  for (let k = 0; k < 60; k++) fill(g, ['#16408f', '#f1ecd9', '#e8b93c'][Math.floor(r() * 3)], 36 + r() * 118, 48 + r() * 78, 5, 5);
  let gr = g.createLinearGradient(0, 52, 0, h);
  gr.addColorStop(0, '#1b2740');
  gr.addColorStop(1, '#5d6780');
  g.fillStyle = gr;
  archPath(g, 34, 158, 52, h);
  g.fill();
  g.strokeStyle = '#f1ecd9';
  g.lineWidth = 3;
  g.stroke();
  for (let k = 0; k < 3; k++) { g.strokeStyle = 'rgba(160,200,225,0.35)'; g.lineWidth = 2; archPath(g, 48 + k * 9, 144 - k * 9, 76 + k * 16, h); g.stroke(); }
  g.fillStyle = '#5a3d28';
  archPath(g, 74, 118, 176, h);
  g.fill();
  lattice(g, 78, 138, 36, 30, 9, '#e9dcb6', 1.5);
  // -- white marble --
  fill(g, '#f3f1ec', 192, 0, 192, h);
  for (let y = 0; y < h; y += 32) dark(g, 192, y, 192, 1, 0.07);
  fill(g, '#2a9fb8', 202, 8, 172, 30);
  scribble(206, 10, 164, 26, '#ffffff', 9);
  fill(g, '#2a9fb8', 202, 38, 8, h);
  fill(g, '#2a9fb8', 366, 38, 8, h);
  gr = g.createLinearGradient(0, 52, 0, h);
  gr.addColorStop(0, '#8fb4cc');
  gr.addColorStop(1, '#e4ecf0');
  g.fillStyle = gr;
  archPath(g, 226, 350, 52, h);
  g.fill();
  g.strokeStyle = '#2a9fb8';
  g.lineWidth = 4;
  g.stroke();
  for (let k = 0; k < 3; k++) { g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2; archPath(g, 238 + k * 9, 338 - k * 9, 74 + k * 16, h); g.stroke(); }
  g.fillStyle = '#7a5632';
  archPath(g, 264, 312, 170, h);
  g.fill();
  fill(g, '#5e411f', 287, 186, 2, h - 186);
  // -- the arch of the theatre --
  fill(g, '#dcc691', 384, 0, 128, h);
  g.save(); g.beginPath(); g.rect(384, 0, 128, h); g.clip(); courses(g, w, h); g.restore();
  gr = g.createLinearGradient(0, 18, 0, h);
  gr.addColorStop(0, '#2c2722');
  gr.addColorStop(1, '#5a5148');
  g.fillStyle = gr;
  archPath(g, 398, 498, 18, h, 0.3);
  g.fill();
  g.strokeStyle = '#f4ecd8';
  g.lineWidth = 6;
  g.stroke();
  g.save();
  archPath(g, 398, 498, 18, h, 0.3);
  g.clip();
  lattice(g, 398, 18, 100, 124, 12, 'rgba(244,236,216,0.9)', 1.6);
  fill(g, '#f4ecd8', 398, 142, 100, 5);
  for (let k = 0; k < 3; k++) { fill(g, '#4a3524', 404 + k * 31, 160, 27, h - 160); fill(g, '#7d8f9b', 408 + k * 31, 168, 19, 40); }
  g.restore();
};

/** White marble with tall lattice windows. */
const marble: Painter = (g, w, h, night, rnd) => {
  if (!night) {
    fill(g, '#f1efe9', 0, 0, w, h);
    for (let y = 0; y < h; y += 32) { dark(g, 0, y, w, 1, 0.08); for (let x = (y / 32) % 2 ? 32 : 0; x < w; x += 64) dark(g, x, y, 1, 32, 0.05); }
    fill(g, '#2a9fb8', 0, 0, w, 9);
    for (let x = 6; x < w; x += 16) fill(g, '#ffffff', x, 3, 6, 3);
    fill(g, '#c9c6bd', 0, h - 10, w, 10);
  }
  for (let b = 0; b < 4; b++) {
    const x = b * 128 + 44, r1 = rnd();
    if (night) {
      if (r1 < 0.6) { g.fillStyle = '#ffdf9e'; archPath(g, x, x + 40, 26, 104, 0.25); g.fill(); }
      continue;
    }
    dark(g, x - 3, 22, 46, 86, 0.12);
    const gr = g.createLinearGradient(0, 26, 0, 104);
    gr.addColorStop(0, '#9cc0d6');
    gr.addColorStop(1, '#4d6f88');
    g.fillStyle = gr;
    archPath(g, x, x + 40, 26, 104, 0.25);
    g.fill();
    g.strokeStyle = '#2a9fb8';
    g.lineWidth = 2.5;
    g.stroke();
    g.save();
    archPath(g, x, x + 40, 26, 104, 0.25);
    g.clip();
    lattice(g, x, 26, 40, 80, 10, 'rgba(255,255,255,0.85)', 1.4);
    g.restore();
  }
};

const brickwall: Painter = (g, w, h, night) => {
  if (night) return;
  fill(g, '#d2b783', 0, 0, w, h);
  weather(g, w, h, 20, 53);
  courses(g, w, h);
  fill(g, '#bfa06a', 0, 0, w, 6);
  light(g, 0, 6, w, 1.5, 0.3);
  fill(g, '#b59a6c', 0, h - 12, w, 12);
};

/** A white ornamental screen over dark glass: the crown of the Palace of Peoples' Friendship. */
const panjara: Painter = (g, w, h, night) => {
  if (night) {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,214,140,0.25)');
    gr.addColorStop(1, 'rgba(255,214,140,0.85)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  } else {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#222830');
    gr.addColorStop(1, '#39434f');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  }
  const c = night ? '#000000' : '#f2efe6';
  for (let x = 0; x < w; x += 64) {
    lattice(g, x + 4, 44, 56, h - 44, 14, c, 3);
    g.strokeStyle = c;
    g.lineWidth = 5;
    archPath(g, x + 5, x + 59, 5, 48, 0.55);
    g.stroke();
    g.lineWidth = 3;
    archPath(g, x + 17, x + 47, 17, 48, 0.55);
    g.stroke();
    fill(g, c, x, 0, 4, h);
    fill(g, c, x + 60, 0, 4, h);
  }
  fill(g, c, 0, 0, w, 5);
  fill(g, c, 0, h - 6, w, 6);
  fill(g, c, 0, 42, w, 4);
};

const STRIPS: { name: StripName; px: number; mu: number; mv: number; paint: Painter }[] = [
  { name: 'panelG', px: 96, mu: 16, mv: 3, paint: panelG },
  { name: 'panelM', px: 288, mu: 16, mv: 9, paint: panelM },
  { name: 'grilleM', px: 288, mu: 16, mv: 9, paint: grilleM },
  { name: 'brickG', px: 96, mu: 16, mv: 3, paint: brickG },
  { name: 'brickM', px: 288, mu: 16, mv: 9, paint: brickM },
  { name: 'brickwall', px: 64, mu: 16, mv: 4, paint: brickwall },
  { name: 'arcade', px: 224, mu: 16, mv: 7, paint: arcade },
  { name: 'portal', px: 256, mu: 16, mv: 8, paint: portal },
  { name: 'tile', px: 64, mu: 16, mv: 2, paint: tile },
  { name: 'marble', px: 128, mu: 16, mv: 8, paint: marble },
  { name: 'mahalla', px: 128, mu: 16, mv: 4, paint: mahalla },
  { name: 'shopU', px: 96, mu: 16, mv: 3, paint: shopU },
  { name: 'shopA', px: 128, mu: 16, mv: 4, paint: shopA },
  { name: 'newM', px: 192, mu: 16, mv: 6, paint: newM },
  { name: 'hotel', px: 192, mu: 16, mv: 9.6, paint: hotel },
  { name: 'panjara', px: 128, mu: 16, mv: 8, paint: panjara },
  { name: 'ind', px: 192, mu: 16, mv: 8, paint: ind },
  { name: 'glassG', px: 128, mu: 16, mv: 4.5, paint: glassG },
  { name: 'glassM', px: 192, mu: 16, mv: 10.2, paint: curtainWall(8, 3, '#8fb6cf', '#6f9bb8', '#86aec6', 0.3) },
  { name: 'tower', px: 128, mu: 16, mv: 10.8, paint: curtainWall(10, 3, '#5f9fc0', '#2f6f96', '#4f8fb2', 0.24) },
];

/** Paints the facade strips. `small` halves the size for weak phones. */
export function makeWallAtlas(small = false): WallAtlas {
  const W = 512, GUT = 8;
  let total = 0;
  for (const s of STRIPS) total += s.px + GUT;
  let H = 1024;
  while (H < total) H *= 2;
  const build = (night: boolean, sc: number): THREE.CanvasTexture => {
    const cv = document.createElement('canvas');
    cv.width = W * sc;
    cv.height = H * sc;
    const g = cv.getContext('2d')!;
    g.fillStyle = night ? '#000' : '#8a857c';
    g.fillRect(0, 0, cv.width, cv.height);
    let y = GUT / 2;
    for (const s of STRIPS) {
      const off = document.createElement('canvas');
      off.width = W * sc;
      off.height = s.px * sc;
      const og = off.getContext('2d')!;
      og.scale(sc, sc);
      if (night) { og.fillStyle = '#000'; og.fillRect(0, 0, W, s.px); }
      s.paint(og, W, s.px, night, mulberry32(s.px * 7 + s.name.length * 131 + s.name.charCodeAt(0)));
      g.drawImage(off, 0, y * sc);
      // the strip's edge rows again in the gutters, so a far-away wall does not pick up its neighbour
      g.drawImage(off, 0, 0, off.width, 1, 0, (y - GUT / 2) * sc, off.width, (GUT / 2) * sc);
      g.drawImage(off, 0, off.height - 1, off.width, 1, 0, (y + s.px) * sc, off.width, (GUT / 2) * sc);
      y += s.px + GUT;
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
    return t;
  };
  const s = {} as Record<StripName, Strip>;
  let y = GUT / 2;
  for (const d of STRIPS) {
    s[d.name] = { v0: 1 - (y + d.px - 0.5) / H, v1: 1 - (y + 0.5) / H, mu: d.mu, mv: d.mv };
    y += d.px + GUT;
  }
  return { map: build(false, small ? 0.5 : 1), glow: build(true, 0.5), s };
}

// ---- signs -----------------------------------------------------------------------------------------

export type UV = [number, number, number, number];

/** One canvas for every sign of a city: rectangles of any size, packed in rows. */
export class PaintAtlas {
  canvas = document.createElement('canvas');
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  private x = 0;
  private y = 0;
  private rowH = 0;
  private seen = new Map<string, UV>();

  constructor(private size = 2048, private scale = 1) {
    this.canvas.width = this.canvas.height = size * scale;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.fillStyle = '#222';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  /** The UV rectangle of a picture, painting it the first time it is asked for. */
  rect(key: string, w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): UV {
    const had = this.seen.get(key);
    if (had) return had;
    if (this.x + w > this.size) { this.x = 0; this.y += this.rowH + 2; this.rowH = 0; }
    if (this.y + h > this.size) { this.x = 0; this.y = 0; this.rowH = 0; } // full: start over rather than fail
    const g = this.ctx;
    g.save();
    g.scale(this.scale, this.scale);
    g.translate(this.x, this.y);
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    paint(g, w, h);
    g.restore();
    const S = this.size, p = 1.5;
    const uv: UV = [(this.x + p) / S, 1 - (this.y + h - p) / S, (this.x + w - p) / S, 1 - (this.y + p) / S];
    this.x += w + 2;
    this.rowH = Math.max(this.rowH, h);
    this.seen.set(key, uv);
    this.texture.needsUpdate = true;
    return uv;
  }

  /** A signboard: one line of text on a colour, with an optional stripe underneath. */
  sign(s: SignStyle, w = 512, h = 128): UV {
    return this.rect(s.text + s.bg + w, w, h, (g) => {
      g.fillStyle = s.bg;
      g.fillRect(0, 0, w, h);
      if (s.accent) { g.fillStyle = s.accent; g.fillRect(0, h - h * 0.11, w, h * 0.11); }
      g.fillStyle = s.fg;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let size = h * 0.6;
      const font = (px: number) => `800 ${px}px "Montserrat Variable", Montserrat, Arial, sans-serif`;
      g.font = font(size);
      while (g.measureText(s.text).width > w - w * 0.085 && size > h * 0.2) { size -= 3; g.font = font(size); }
      g.fillText(s.text, w / 2, h / 2 + (s.accent ? -h * 0.04 : h * 0.016));
    });
  }

  /** A blue street-name plate. */
  plate(text: string): UV {
    return this.rect('plate:' + text, 512, 96, (g, w, h) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#1450a8';
      g.fillRect(5, 5, w - 10, h - 10);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let size = 50;
      const font = (px: number) => `700 ${px}px "Montserrat Variable", Montserrat, Arial, sans-serif`;
      g.font = font(size);
      while (g.measureText(text).width > w - 40 && size > 20) { size -= 2; g.font = font(size); }
      g.fillText(text, w / 2, h / 2 + 2);
    });
  }

  /** Small square pictures: the metro's M, a bus stop, a clock face. */
  picto(kind: 'metro' | 'bus' | 'clock'): UV {
    return this.rect('picto:' + kind, 128, 128, (g) => {
      if (kind === 'clock') {
        g.fillStyle = '#3a3226';
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = '#d9b560';
        g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fbf7ea';
        g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#1c1a17';
        for (let k = 0; k < 12; k++) {
          g.save(); g.translate(64, 64); g.rotate((k / 12) * Math.PI * 2); g.fillRect(-2.5, -48, 5, k % 3 === 0 ? 14 : 8); g.restore();
        }
        g.save(); g.translate(64, 64); g.rotate(-1.05); g.fillRect(-3.5, -30, 7, 34); g.restore();
        g.save(); g.translate(64, 64); g.rotate(0.63); g.fillRect(-2.5, -44, 5, 48); g.restore();
        g.beginPath(); g.arc(64, 64, 6, 0, Math.PI * 2); g.fill();
        return;
      }
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#1450a8';
      g.fillRect(6, 6, 116, 116);
      if (kind === 'metro') {
        g.fillStyle = '#ffffff';
        g.font = '900 104px "Montserrat Variable", Montserrat, Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('M', 64, 70);
      } else {
        g.fillStyle = '#ffffff';
        g.fillRect(22, 26, 84, 76);
        g.fillStyle = '#17130f';
        g.fillRect(34, 40, 60, 40);
        g.fillStyle = '#ffffff';
        g.fillRect(39, 45, 50, 14);
        g.fillStyle = '#17130f';
        g.beginPath(); g.arc(46, 84, 7, 0, Math.PI * 2); g.arc(82, 84, 7, 0, Math.PI * 2); g.fill();
      }
    });
  }
}

/**
 * The horizon of Tashkent for a cylinder round the city: the snowy Chimgan range in the east,
 * fading into haze to either side, nothing in the west.
 */
export function horizonTexture(): THREE.CanvasTexture {
  const W = 2048, H = 128;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  // u = 0.25 is due east on a three.js cylinder
  const east = W * 0.25;
  const span = W * 0.3;
  const ridge = (seed: number, base: number, amp: number, col0: string, col1: string, snow: number) => {
    const r = mulberry32(seed);
    const pts: number[] = [];
    let y = base;
    for (let x = 0; x <= W; x += 8) {
      const k = Math.max(0, 1 - Math.abs(x - east) / span);
      y += (r() - 0.5) * 22;
      y = Math.max(base - amp, Math.min(base + amp * 0.4, y));
      pts.push(H - (H - y) * Math.pow(k, 0.7));
    }
    const gr = g.createLinearGradient(0, base - amp, 0, H);
    gr.addColorStop(0, col0);
    gr.addColorStop(0.75, col1);
    gr.addColorStop(1, 'rgba(190,210,232,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, H);
    pts.forEach((py, i) => g.lineTo(i * 8, py));
    g.lineTo(W, H);
    g.closePath();
    g.fill();
    if (snow > 0) {
      g.save();
      g.clip();
      const sg = g.createLinearGradient(0, base - amp, 0, base - amp + snow);
      sg.addColorStop(0, 'rgba(255,255,255,0.95)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sg;
      g.fillRect(0, 0, W, H);
      // ribs of bare rock in the snow
      g.fillStyle = 'rgba(120,140,170,0.28)';
      for (let k = 0; k < 150; k++) {
        const x = east - span + r() * span * 2;
        const yy = base - amp + r() * snow;
        g.beginPath();
        g.moveTo(x, yy); g.lineTo(x + 5 + r() * 9, yy + 14 + r() * 16); g.lineTo(x - 2, yy + 12 + r() * 12);
        g.fill();
      }
      g.restore();
    }
  };
  ridge(5, 56, 44, '#c3d0e2', '#b3c4da', 44);
  ridge(11, 82, 26, '#8ea2bd', '#a9bdd6', 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
