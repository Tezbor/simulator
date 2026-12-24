// One small texture for everybody's faces and fabrics, drawn in code: faces, ikat (atlas and
// adras) cloth, chopon stripes, the do‘ppi's embroidery, a few prints. Plain cloth and skin use
// the white corner and take their colour from the vertices, so one material dresses everyone.
import * as THREE from 'three';
import { canvasTexture } from './geo';
import { mulberry32 } from '../shared/dom';

export interface Cell { u0: number; v0: number; u1: number; v1: number }

const S = 512;
const PAD = 4;

/** A cell from its pixels (y from the top), pulled in by a margin so neighbours never bleed in. */
function cell(x: number, y: number, w: number, h: number, pad = PAD): Cell {
  return { u0: (x + pad) / S, u1: (x + w - pad) / S, v0: 1 - (y + h - pad) / S, v1: 1 - (y + pad) / S };
}

type Box = [number, number, number, number];

const PX = {
  faceM: [0, 0, 96, 128] as Box,
  faceMm: [96, 0, 96, 128] as Box,
  faceF: [192, 0, 96, 128] as Box,
  faceE: [288, 0, 96, 128] as Box,
  faceC: [384, 0, 96, 128] as Box,
  white: [480, 0, 32, 128] as Box,
  ikat: [0, 1, 2, 3, 4].map((i) => [i * 64, 128, 64, 128] as Box),
  chopon: [0, 1, 2].map((i) => [320 + i * 64, 128, 64, 128] as Box),
  shirt: [0, 256, 64, 128] as Box,
  jacket: [64, 256, 64, 128] as Box,
  zip: [128, 256, 64, 128] as Box,
  floral: [[192, 256, 64, 64] as Box, [256, 256, 64, 64] as Box, [192, 320, 64, 64] as Box],
  plaid: [256, 320, 64, 64] as Box,
  tie: [320, 256, 48, 64] as Box,
  open: [368, 256, 48, 64] as Box,
  tieNavy: [416, 256, 48, 64] as Box,
  doppiPanel: [320, 320, 64, 64] as Box,
  doppiBand: [384, 320, 64, 16] as Box,
  sash: [[384, 336, 64, 16] as Box, [384, 352, 64, 16] as Box],
};

const c = (b: Box, pad = PAD): Cell => cell(b[0], b[1], b[2], b[3], pad);

export const CELLS = {
  faceM: c(PX.faceM, 3),
  faceMm: c(PX.faceMm, 3),
  faceF: c(PX.faceF, 3),
  faceE: c(PX.faceE, 3),
  faceC: c(PX.faceC, 3),
  ikat: PX.ikat.map((b) => c(b)),
  chopon: PX.chopon.map((b) => c(b)),
  shirt: c(PX.shirt),
  jacket: c(PX.jacket),
  zip: c(PX.zip),
  floral: PX.floral.map((b) => c(b)),
  plaid: c(PX.plaid),
  tie: c(PX.tie, 3),
  open: c(PX.open, 3),
  tieNavy: c(PX.tieNavy, 3),
  doppiPanel: c(PX.doppiPanel, 3),
  doppiBand: c(PX.doppiBand, 2),
  sash: PX.sash.map((b) => c(b, 2)),
};

/** Where plain-coloured parts point: the middle of the white block. */
export const WHITE_U = (PX.white[0] + 16) / S;
export const WHITE_V = 1 - 64 / S;

export const IKAT_COUNT = PX.ikat.length;
export const CHOPON_COUNT = PX.chopon.length;
export const FLORAL_COUNT = PX.floral.length;

// ---- drawing ------------------------------------------------------------------------------------

type G = CanvasRenderingContext2D;

function inCell(g: G, b: Box, draw: (w: number, h: number) => void): void {
  g.save();
  g.beginPath();
  g.rect(b[0], b[1], b[2], b[3]);
  g.clip();
  g.translate(b[0], b[1]);
  draw(b[2], b[3]);
  g.restore();
}

interface FaceOpts {
  brow: string;
  browW: number;
  eye: number;
  lash: number;
  lip: string;
  lipW: number;
  lipH: number;
  moustache?: string;
  lines?: boolean;
  blush?: number;
}

/** A face on white: it is tinted by the skin colour, so only darker features can be drawn. */
function face(g: G, b: Box, o: FaceOpts): void {
  inCell(g, b, (w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    const cx = w / 2;
    const eyeY = h * 0.47;
    // soft shading: temples, under the brow, under the chin
    const sh = g.createRadialGradient(cx, h * 0.5, w * 0.2, cx, h * 0.52, w * 0.62);
    sh.addColorStop(0, 'rgba(120,60,30,0)');
    sh.addColorStop(1, 'rgba(120,60,30,0.2)');
    g.fillStyle = sh;
    g.fillRect(0, 0, w, h);
    const ch = g.createLinearGradient(0, h * 0.8, 0, h);
    ch.addColorStop(0, 'rgba(110,55,30,0)');
    ch.addColorStop(1, 'rgba(110,55,30,0.28)');
    g.fillStyle = ch;
    g.fillRect(0, h * 0.8, w, h * 0.2);
    if (o.blush) {
      for (const sx of [-1, 1]) {
        const bl = g.createRadialGradient(cx + sx * 22, h * 0.62, 1, cx + sx * 22, h * 0.62, 13);
        bl.addColorStop(0, `rgba(215,95,80,${o.blush})`);
        bl.addColorStop(1, 'rgba(215,95,80,0)');
        g.fillStyle = bl;
        g.fillRect(cx + sx * 22 - 14, h * 0.62 - 14, 28, 28);
      }
    }
    for (const sx of [-1, 1]) {
      const ex = cx + sx * 18.5;
      // eye socket
      const so = g.createRadialGradient(ex, eyeY - 1, 1, ex, eyeY - 1, 12);
      so.addColorStop(0, 'rgba(90,45,25,0.22)');
      so.addColorStop(1, 'rgba(90,45,25,0)');
      g.fillStyle = so;
      g.fillRect(ex - 13, eyeY - 14, 26, 26);
      // the eye: a dark almond, a little lifted at the outer corner
      g.fillStyle = '#efe6dc';
      g.beginPath();
      g.ellipse(ex, eyeY, 7.6 * o.eye, 3.5 * o.eye, sx * -0.08, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#2a1a12';
      g.beginPath();
      g.ellipse(ex, eyeY, 3.9 * o.eye, 3.5 * o.eye, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#1a100b';
      g.lineWidth = o.lash;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(ex - sx * 8.2 * o.eye, eyeY + 0.6);
      g.quadraticCurveTo(ex, eyeY - 5.6 * o.eye, ex + sx * 8.8 * o.eye, eyeY - 1.2);
      g.stroke();
      // brow
      g.strokeStyle = o.brow;
      g.lineWidth = o.browW;
      g.beginPath();
      g.moveTo(ex - sx * 9.5, eyeY - 9.5);
      g.quadraticCurveTo(ex + sx * 1, eyeY - 14, ex + sx * 11, eyeY - 10.5);
      g.stroke();
      if (o.lines) {
        g.strokeStyle = 'rgba(95,50,30,0.3)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(ex - sx * 6, eyeY + 7);
        g.quadraticCurveTo(ex, eyeY + 9.5, ex + sx * 7, eyeY + 6.5);
        g.stroke();
        g.beginPath();
        g.moveTo(cx + sx * 9, h * 0.63);
        g.quadraticCurveTo(cx + sx * 15, h * 0.7, cx + sx * 14.5, h * 0.78);
        g.stroke();
      }
    }
    // the nose: a shadow down one side and under the tip
    g.strokeStyle = 'rgba(105,55,30,0.32)';
    g.lineWidth = 1.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx - 5.5, h * 0.645);
    g.quadraticCurveTo(cx, h * 0.672, cx + 5.5, h * 0.645);
    g.stroke();
    g.strokeStyle = 'rgba(105,55,30,0.16)';
    g.beginPath();
    g.moveTo(cx - 3.2, eyeY + 3);
    g.lineTo(cx - 4.6, h * 0.625);
    g.stroke();
    // mouth
    const my = h * 0.765;
    if (o.moustache) {
      g.fillStyle = o.moustache;
      g.beginPath();
      g.moveTo(cx, my - 9.5);
      g.quadraticCurveTo(cx + 10, my - 9.5, cx + 15.5, my - 1);
      g.quadraticCurveTo(cx + 7, my - 4.2, cx, my - 3.6);
      g.quadraticCurveTo(cx - 7, my - 4.2, cx - 15.5, my - 1);
      g.quadraticCurveTo(cx - 10, my - 9.5, cx, my - 9.5);
      g.fill();
    }
    g.fillStyle = o.lip;
    g.beginPath();
    g.moveTo(cx - o.lipW, my);
    g.quadraticCurveTo(cx, my - o.lipH * 0.9, cx + o.lipW, my);
    g.quadraticCurveTo(cx, my + o.lipH * 1.5, cx - o.lipW, my);
    g.fill();
    g.strokeStyle = 'rgba(80,30,25,0.6)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(cx - o.lipW, my);
    g.quadraticCurveTo(cx, my + 1.2, cx + o.lipW, my);
    g.stroke();
    if (o.lines) {
      g.strokeStyle = 'rgba(95,50,30,0.2)';
      g.lineWidth = 1.1;
      for (const k of [0, 1]) {
        g.beginPath();
        g.moveTo(cx - 17, h * (0.235 + k * 0.045));
        g.quadraticCurveTo(cx, h * (0.222 + k * 0.045), cx + 17, h * (0.235 + k * 0.045));
        g.stroke();
      }
    }
  });
}

interface IkatPal { bg: string; a: string; aIn: string; b: string; bIn: string; dot: string; line: string }

/** Ikat: bold lozenges whose edges run along the threads, which is what makes atlas look like atlas. */
function ikat(g: G, b: Box, p: IkatPal, seed: number): void {
  inCell(g, b, (w, h) => {
    const rnd = mulberry32(seed);
    g.fillStyle = p.bg;
    g.fillRect(0, 0, w, h);
    const loz = (cx: number, cy: number, lw: number, lh: number, col: string) => {
      g.fillStyle = col;
      for (let i = -lw / 2; i < lw / 2; i += 2) {
        const k = 1 - Math.abs(i + 1) / (lw / 2);
        const hh = (lh / 2) * Math.pow(Math.max(0, k), 0.75);
        const j = (rnd() - 0.5) * 6;
        g.fillRect(cx + i, cy - hh + j, 2, hh * 2 + (rnd() - 0.5) * 5);
      }
    };
    const x0 = PAD, x1 = w - PAD, y0 = PAD, y1 = h - PAD, ym = h / 2;
    const motif = (cx: number, cy: number, col: string, inner: string, k = 1) => {
      loz(cx, cy, 34 * k, 62 * k, col);
      loz(cx, cy, 20 * k, 38 * k, inner);
      loz(cx, cy, 9 * k, 15 * k, p.dot);
    };
    // feathered lines between the columns
    for (const lx of [x0 + (x1 - x0) * 0.3, x0 + (x1 - x0) * 0.7]) {
      g.fillStyle = p.line;
      for (let y = 0; y < h; y += 3) g.fillRect(lx - 1.5 + (rnd() - 0.5) * 1.6, y, 3, 3);
    }
    motif(x0, ym, p.a, p.aIn);
    motif(x0, y0, p.b, p.bIn, 0.8);
    motif(x0, y1, p.b, p.bIn, 0.8);
    motif(x1, y0, p.a, p.aIn);
    motif(x1, y1, p.a, p.aIn);
    motif(x1, ym, p.b, p.bIn, 0.8);
    loz(w / 2, y0 + (y1 - y0) * 0.25, 12, 30, p.dot);
    loz(w / 2, y0 + (y1 - y0) * 0.25, 5, 13, p.aIn);
    loz(w / 2, y0 + (y1 - y0) * 0.75, 12, 30, p.dot);
    loz(w / 2, y0 + (y1 - y0) * 0.75, 5, 13, p.bIn);
  });
}

/** Chopon cloth: narrow stripes down the robe, with a quilting stitch across. */
function chopon(g: G, b: Box, base: string, stripes: [number, string][], seed: number): void {
  inCell(g, b, (w, h) => {
    const rnd = mulberry32(seed);
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    let x = 0;
    let i = 0;
    while (x < w) {
      const [sw, col] = stripes[i % stripes.length];
      g.fillStyle = col;
      g.fillRect(x, 0, sw, h);
      x += sw + 2 + Math.floor(rnd() * 3);
      i++;
    }
    g.fillStyle = 'rgba(0,0,0,0.1)';
    for (let y = 6; y < h; y += 12) g.fillRect(0, y, w, 1);
  });
}

function floral(g: G, b: Box, bg: string, petals: string[], leaf: string, seed: number): void {
  inCell(g, b, (w, h) => {
    const rnd = mulberry32(seed);
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 15; i++) {
      const x = rnd() * w, y = rnd() * h, r = 2.4 + rnd() * 1.8;
      g.fillStyle = leaf;
      g.beginPath();
      g.ellipse(x + r * 1.4, y + r * 1.2, r * 1.2, r * 0.6, 0.7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = petals[i % petals.length];
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + i;
        g.beginPath();
        g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.8, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#f3d36a';
      g.beginPath();
      g.arc(x, y, r * 0.55, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** The shirt seen in the opening of a jacket or robe: a collar, and a tie if there is one. */
function collar(g: G, b: Box, tie: string | null): void {
  inCell(g, b, (w, h) => {
    g.fillStyle = '#f6f5f0';
    g.fillRect(0, 0, w, h);
    const cx = w / 2;
    g.strokeStyle = 'rgba(60,70,90,0.35)';
    g.lineWidth = 1.5;
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx + sx * 20, 2);
      g.lineTo(cx + sx * 5, 17);
      g.lineTo(cx + sx * 15, 20);
      g.stroke();
    }
    if (tie) {
      g.fillStyle = tie;
      g.beginPath();
      g.moveTo(cx - 5, 9); g.lineTo(cx + 5, 9); g.lineTo(cx + 3.5, 17); g.lineTo(cx - 3.5, 17);
      g.fill();
      g.beginPath();
      g.moveTo(cx - 3.5, 17); g.lineTo(cx + 3.5, 17); g.lineTo(cx + 6, h - 6); g.lineTo(cx, h); g.lineTo(cx - 6, h - 6);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.16)';
      for (let y = 22; y < h; y += 9) { g.beginPath(); g.moveTo(cx - 6, y + 4); g.lineTo(cx + 6, y); g.lineTo(cx + 6, y + 2); g.lineTo(cx - 6, y + 6); g.fill(); }
    } else {
      g.strokeStyle = 'rgba(60,70,90,0.3)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(cx, 16); g.lineTo(cx, h); g.stroke();
      g.fillStyle = 'rgba(60,70,90,0.45)';
      for (let y = 26; y < h; y += 14) { g.beginPath(); g.arc(cx, y, 1.5, 0, Math.PI * 2); g.fill(); }
    }
  });
}

/** The front of a garment, on white so the cloth colour tints it: the left edge is the middle of the chest. */
function front(g: G, b: Box, kind: 'shirt' | 'jacket' | 'zip'): void {
  inCell(g, b, (w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    // soft folds
    for (const [fx, a] of [[0.34, 0.07], [0.62, 0.09], [0.86, 0.06]] as [number, number][]) {
      const gr = g.createLinearGradient(w * fx - 5, 0, w * fx + 5, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(0.5, `rgba(0,0,0,${a})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(w * fx - 5, 0, 10, h);
    }
    if (kind === 'shirt') {
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.fillRect(PAD + 2.5, 0, 1.2, h);
      g.fillStyle = 'rgba(0,0,0,0.42)';
      for (let y = 14; y < h; y += 17) { g.beginPath(); g.arc(PAD + 0.8, y, 1.5, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = 'rgba(0,0,0,0.2)';
      g.lineWidth = 1;
      g.strokeRect(w * 0.36, h * 0.2, 13, 13);
    } else if (kind === 'jacket') {
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(PAD, 0, 1.6, h);
      g.fillStyle = 'rgba(0,0,0,0.5)';
      for (const y of [h * 0.56, h * 0.7]) { g.beginPath(); g.arc(PAD + 3.6, y, 1.8, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = 'rgba(0,0,0,0.26)';
      g.fillRect(w * 0.42, h * 0.72, 17, 1.6);
      g.fillRect(w * 0.44, h * 0.3, 12, 1.4);
    } else {
      g.fillStyle = 'rgba(0,0,0,0.42)';
      g.fillRect(PAD, 0, 1.8, h);
      g.strokeStyle = 'rgba(0,0,0,0.22)';
      g.lineWidth = 1.2;
      g.strokeRect(w * 0.36, h * 0.66, 18, 15);
    }
  });
}

function draw(g: G): void {
  g.fillStyle = '#fff';
  g.fillRect(0, 0, S, S);

  face(g, PX.faceM, { brow: '#1f1611', browW: 3.4, eye: 1, lash: 1.8, lip: 'rgba(170,85,75,0.7)', lipW: 10.5, lipH: 2.6 });
  face(g, PX.faceMm, { brow: '#1f1611', browW: 3.8, eye: 1, lash: 1.8, lip: 'rgba(165,85,75,0.65)', lipW: 10.5, lipH: 2.4, moustache: 'rgba(30,22,18,0.92)' });
  face(g, PX.faceF, { brow: '#231812', browW: 2.4, eye: 1.08, lash: 2.6, lip: 'rgba(190,60,70,0.9)', lipW: 9.5, lipH: 3.6, blush: 0.2 });
  face(g, PX.faceE, { brow: '#8d8780', browW: 3.2, eye: 0.9, lash: 1.6, lip: 'rgba(160,90,80,0.6)', lipW: 10, lipH: 2.2, lines: true });
  face(g, PX.faceC, { brow: '#2a1d16', browW: 2.2, eye: 1.2, lash: 1.8, lip: 'rgba(200,90,85,0.75)', lipW: 7.5, lipH: 2.8, blush: 0.22 });

  const IK: IkatPal[] = [
    { bg: '#f1c232', a: '#c8202a', aIn: '#f6f1e4', b: '#1f7a44', bIn: '#f6f1e4', dot: '#1a1512', line: '#1a1512' },
    { bg: '#c21f2c', a: '#f6f1e4', aIn: '#1a1512', b: '#f1c232', bIn: '#1f7a44', dot: '#c21f2c', line: '#1a1512' },
    { bg: '#f3eee2', a: '#1f3f8a', aIn: '#4f8fd0', b: '#c8202a', bIn: '#f3eee2', dot: '#f1c232', line: '#1f3f8a' },
    { bg: '#1f7a55', a: '#6a2f8a', aIn: '#f1c232', b: '#f6f1e4', bIn: '#c8202a', dot: '#1a1512', line: '#f1c232' },
    { bg: '#d83d7a', a: '#4a2a7a', aIn: '#f6f1e4', b: '#f1c232', bIn: '#d83d7a', dot: '#1a1512', line: '#f6f1e4' },
  ];
  IK.forEach((p, i) => ikat(g, PX.ikat[i], p, 11 + i * 7));

  chopon(g, PX.chopon[0], '#1d2c58', [[5, '#2f4f9a'], [2, '#d8c060'], [6, '#101a38'], [3, '#3a63b5'], [2, '#7a2a3a'], [4, '#101a38']], 3);
  chopon(g, PX.chopon[1], '#1e4a36', [[5, '#2f7a55'], [2, '#d8c060'], [6, '#0f2a1f'], [3, '#3f9068'], [2, '#5a2f7a'], [4, '#0f2a1f']], 5);
  chopon(g, PX.chopon[2], '#4a2050', [[5, '#7a3080'], [2, '#d8c060'], [6, '#2a1030'], [3, '#8f3f96'], [2, '#1f6a4a'], [4, '#2a1030']], 8);

  front(g, PX.shirt, 'shirt');
  front(g, PX.jacket, 'jacket');
  front(g, PX.zip, 'zip');

  floral(g, PX.floral[0], '#1f2f55', ['#f2f0ea', '#e79ab0'], '#3f8a5a', 21);
  floral(g, PX.floral[1], '#f2ead6', ['#c8303a', '#d86a2a'], '#4a8a4a', 22);
  floral(g, PX.floral[2], '#6a1f3a', ['#f2d9a0', '#f2f0ea'], '#2f6a4a', 23);

  inCell(g, PX.plaid, (w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    for (let x = 4; x < w; x += 14) g.fillRect(x, 0, 5, h);
    for (let y = 4; y < h; y += 14) g.fillRect(0, y, w, 5);
    g.fillStyle = 'rgba(255,255,255,0.0)';
  });

  collar(g, PX.tie, '#7a1420');
  collar(g, PX.open, null);
  collar(g, PX.tieNavy, '#1d2c4a');

  // do‘ppi: one white pepper on each black panel
  inCell(g, PX.doppiPanel, (w, h) => {
    g.fillStyle = '#131313';
    g.fillRect(0, 0, w, h);
    const cx = w / 2;
    g.fillStyle = '#f4f1e8';
    g.beginPath();
    g.moveTo(cx + 1, h - 47);
    g.bezierCurveTo(cx + 15, h - 40, cx + 15, h - 12, cx, h - 10);
    g.bezierCurveTo(cx - 13, h - 10, cx - 13, h - 24, cx - 4, h - 27);
    g.bezierCurveTo(cx + 3, h - 29, cx + 3, h - 38, cx + 1, h - 47);
    g.fill();
    g.strokeStyle = '#131313';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(cx + 3, h - 36);
    g.bezierCurveTo(cx + 9, h - 30, cx + 8, h - 17, cx, h - 15);
    g.stroke();
    g.fillStyle = '#131313';
    g.beginPath(); g.arc(cx - 3, h - 19, 2.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f4f1e8';
    for (const sx of [-1, 1]) { g.beginPath(); g.arc(cx + sx * 20, h - 9, 1.8, 0, Math.PI * 2); g.fill(); }
  });
  inCell(g, PX.doppiBand, (w, h) => {
    g.fillStyle = '#131313';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f4f1e8';
    g.lineWidth = 1.7;
    for (let i = 0; i < 4; i++) {
      const cx = 8 + i * 16;
      g.beginPath();
      g.arc(cx, h - 3, 5.2, Math.PI, 0);
      g.stroke();
      g.fillStyle = '#f4f1e8';
      g.fillRect(cx - 0.9, h - 6, 1.8, 2);
    }
    g.fillStyle = '#f4f1e8';
    g.fillRect(0, h - 3, w, 1.2);
  });
  const sash = (b: Box, cols: string[]) => inCell(g, b, (w, h) => {
    g.fillStyle = cols[0];
    g.fillRect(0, 0, w, h);
    for (let i = -1; i < 9; i++) {
      g.fillStyle = cols[1 + ((i + 8) % (cols.length - 1))];
      g.beginPath();
      g.moveTo(i * 8, h / 2); g.lineTo(i * 8 + 4, 1); g.lineTo(i * 8 + 8, h / 2); g.lineTo(i * 8 + 4, h - 1);
      g.fill();
    }
  });
  sash(PX.sash[0], ['#b3202a', '#f1c232', '#f6f1e4', '#1f7a44']);
  sash(PX.sash[1], ['#1f5a3a', '#f1c232', '#c8202a', '#f6f1e4']);
}

export function makePeopleAtlas(): THREE.CanvasTexture {
  const t = canvasTexture(S, S, (g) => draw(g), false);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}
