// The packaging of everything in the shop: one picture with a printed label for each product, and the
// boxes, bottles, bags, jars and loaves that wear it. All of it is drawn here; there are no real brands.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../shared/dom';
import { num } from '../shared/i18n';
import { GOODS, goodName, type Shape } from './marketData';

const COLS = 10, ROWS = 10, CW = 204, CH = 256;
/** what is pictured on each pack, in the order of GOODS */
const SIGN = [...'🫓🫓🍞🍞🥐🥟🍪🧇🍫🍬🍥🍯💎🎂🍩😁🍭' + '🌻🎃🥔🥖🍿🥜🌰🥜🌰🍇🍑⚪🍘🌽🥩🐟🍫' + '💧💦🥤🍊🍋🍊🍏🍒🍎🍃🍂⚡🌾🍑☕🥛🗻' + '🐄🥛🥛🍶🥣🧈🧀🍚🍓🥣🥚🥩🌭🥟🍦🍳' + '👶💧🥕🍼🧻🌸🧼🌿🦷🪥👕🍵🧽🔥🔋🧺' + '🍵🫖🍋☕☕🍫🧊🧂🍚🌾🍝🥣🌻🍅🍜🍯🍓'].filter((c) => c !== '\ufe0f');

const css = (c: THREE.Color): string => '#' + c.getHexString();
function shade(hex: number, k: number): string {
  const c = new THREE.Color(hex);
  return css(k < 0 ? c.lerp(new THREE.Color(0x000000), -k) : c.lerp(new THREE.Color(0xffffff), k));
}
const bright = (hex: number): number => { const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255; return (r * 0.3 + g * 0.59 + b * 0.11) / 255; };

/** Words on up to three lines, as large as the space allows. */
function words(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, font: string, max: number): void {
  let size = max, lines: string[] = [];
  for (; size > 9; size--) {
    g.font = font.replace('$', String(size));
    lines = [];
    let cur = '';
    for (const word of text.split(' ')) { const next = cur ? cur + ' ' + word : word; if (cur && g.measureText(next).width > w) { lines.push(cur); cur = word; } else cur = next; }
    lines.push(cur);
    if (lines.length * size * 1.02 <= h && lines.every((l) => g.measureText(l).width <= w)) break;
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * 1.02));
}

function bread(g: CanvasRenderingContext2D, hex: number, rnd: () => number): void {
  const cx = CW / 2, cy = CH / 2, R = 128;
  const q = g.createRadialGradient(cx, cy, 8, cx, cy, R);
  q.addColorStop(0, shade(hex, -0.12)); q.addColorStop(0.4, shade(hex, 0.12)); q.addColorStop(0.62, shade(hex, -0.02)); q.addColorStop(0.86, shade(hex, 0.2)); q.addColorStop(1, shade(hex, -0.35));
  g.fillStyle = q; g.fillRect(0, 0, CW, CH);
  // the stamp pressed into the middle, and sesame
  g.save(); g.translate(cx, cy); g.scale(1, CH / CW);
  g.fillStyle = shade(hex, -0.45);
  for (const [r, n] of [[10, 6], [24, 12], [38, 18]]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 2.6, 0, 7); g.fill(); }
  for (let i = 0; i < 90; i++) { const a = rnd() * 6.3, r = 44 + rnd() * 48; g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r); g.rotate(rnd() * 6); g.fillStyle = rnd() < 0.6 ? '#fbeecb' : '#8a5424'; g.beginPath(); g.ellipse(0, 0, 3.4, 1.7, 0, 0, 7); g.fill(); g.restore(); }
  g.restore();
}

function label(g: CanvasRenderingContext2D, i: number): void {
  const p = GOODS[i], rnd = mulberry32(77 + i * 13), hex = p.color, light = bright(hex) > 0.62;
  if (p.shape === 'round') { bread(g, hex, rnd); return; }
  const accent = new THREE.Color().setHSL((i * 0.618) % 1, 0.75, light ? 0.36 : 0.6).getHex();
  const ink = light ? '#2a221c' : '#ffffff', name = goodName(i), sign = SIGN[i] ?? '⭐';
  // the body of the pack: the bottom of the cell; caps and lids take the top strip
  const q = g.createLinearGradient(0, 0, CW, CH);
  q.addColorStop(0, shade(hex, 0.16)); q.addColorStop(0.55, shade(hex, 0)); q.addColorStop(1, shade(hex, -0.24));
  g.fillStyle = q; g.fillRect(0, 0, CW, CH);
  const style = p.shape === 'bottle' || p.shape === 'jar' ? 9 : i % 4;
  if (style === 9) {
    // a paper label round a bottle or a jar
    const y0 = p.shape === 'jar' ? 92 : 104, y1 = 232;
    g.fillStyle = light ? shade(accent, 0.1) : '#fffdf6'; g.fillRect(0, y0, CW, y1 - y0);
    g.fillStyle = light ? '#fff' : shade(accent, -0.15); g.fillRect(0, y0 + 6, CW, 4); g.fillRect(0, y1 - 10, CW, 4);
    g.font = '46px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sign, CW / 2, y0 + 40);
    g.fillStyle = light ? '#fff' : '#231c16'; words(g, name, CW / 2, y0 + 92, CW - 24, 50, '800 $px "Montserrat Variable", sans-serif', 32);
    g.fillStyle = shade(accent, -0.35); g.fillRect(0, 0, CW, 24);
    // light along the glass
    const s = g.createLinearGradient(0, 0, CW, 0);
    s.addColorStop(0, 'rgba(0,0,0,.28)'); s.addColorStop(0.2, 'rgba(255,255,255,.22)'); s.addColorStop(0.36, 'rgba(255,255,255,0)'); s.addColorStop(1, 'rgba(0,0,0,.28)');
    g.fillStyle = s; g.fillRect(0, 0, CW, CH);
    return;
  }
  if (style === 0) { g.fillStyle = shade(accent, 0); g.beginPath(); g.moveTo(0, CH * 0.52); g.quadraticCurveTo(CW * 0.5, CH * 0.36, CW, CH * 0.56); g.lineTo(CW, CH); g.lineTo(0, CH); g.fill(); }
  else if (style === 1) { g.save(); g.translate(CW / 2, CH * 0.62); g.fillStyle = shade(hex, 0.35); for (let k = 0; k < 18; k++) { g.rotate(Math.PI / 9); g.beginPath(); g.moveTo(0, 0); g.lineTo(-14, -190); g.lineTo(14, -190); g.fill(); } g.restore(); }
  else if (style === 2) { g.fillStyle = 'rgba(255,255,255,.88)'; g.beginPath(); g.ellipse(CW / 2, CH * 0.66, 78, 70, 0, 0, 7); g.fill(); g.strokeStyle = shade(accent, -0.1); g.lineWidth = 5; g.stroke(); }
  else { g.fillStyle = shade(accent, 0.05); g.fillRect(0, CH * 0.78, CW, CH * 0.22); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(0, CH * 0.76, CW, 5); }
  // what is inside
  g.font = '86px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
  g.fillText(sign, CW / 2, CH * 0.65);
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.fillStyle = style === 0 && light ? '#2a221c' : ink;
  words(g, name, CW / 2, CH * 0.22, CW - 22, 78, '900 $px "Montserrat Variable", sans-serif', 40);
  // the small print
  g.fillStyle = style === 0 || style === 3 ? '#fff' : ink; g.font = '700 14px "Inter Variable", sans-serif'; g.textAlign = 'left';
  g.fillText([90, 120, 180, 200, 250, 400, 500, 900][i % 8] + ' g', 12, CH - 18);
  g.fillStyle = '#fff'; g.fillRect(CW - 58, CH - 34, 48, 24); g.fillStyle = '#111';
  for (let k = 0; k < 15; k++) if (rnd() < 0.6) g.fillRect(CW - 55 + k * 3, CH - 31, rnd() < 0.4 ? 2 : 1, 18);
  if (p.shape === 'bag') {
    // folds of the foil
    for (let k = 0; k < 9; k++) { const x = rnd() * CW, y = rnd() * CH, l = 30 + rnd() * 60, a = (rnd() - 0.5) * 1.4; g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.12)'; g.lineWidth = 3 + rnd() * 5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y + Math.cos(a) * l); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, 0, CW, 9); g.fillRect(0, CH - 7, CW, 7);
  }
}

export function goodsPicture(small: boolean): THREE.CanvasTexture {
  const k = small ? 0.5 : 1, cv = document.createElement('canvas');
  cv.width = COLS * CW * k; cv.height = ROWS * CH * k;
  const g = cv.getContext('2d')!;
  for (let i = 0; i < GOODS.length; i++) {
    g.save();
    g.scale(k, k); g.translate((i % COLS) * CW, Math.floor(i / COLS) * CH);
    g.beginPath(); g.rect(0, 0, CW, CH); g.clip();
    label(g, i);
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Where a product's label starts in the picture. */
export const cellOf = (i: number): [number, number] => [(i % COLS) / COLS, 1 - (Math.floor(i / COLS) + 1) / ROWS];

/** The price tickets along the edge of a shelf: six products. */
export function ticketStrip(goods: number[]): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 768; cv.height = 36;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#d9d4cb'; g.fillRect(0, 0, 768, 36);
  goods.forEach((i, k) => {
    g.fillStyle = i % 7 === 0 ? '#ffe14a' : '#fff'; g.fillRect(k * 128 + 14, 3, 100, 30);
    g.fillStyle = i % 7 === 0 ? '#c01818' : '#1c1c1c'; g.font = '800 22px "Inter Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(num(GOODS[i].price), k * 128 + 64, 19);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---- shapes: every one has its label on the front, u and v from 0 to 1 -------------------------------

function round(profile: [number, number, number][], n: number): THREE.BufferGeometry {
  // two halves, so the label is seen from the front and from behind
  const half = (from: number): THREE.BufferGeometry => {
    const g = new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), n, from, Math.PI);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute, m = profile.length;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - Math.floor(i / m) / n, profile[i % m][2]);
    return g;
  };
  return mergeGeometries([half(-Math.PI / 2), half(Math.PI / 2)])!;
}

function pouch(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, 6, 8, 1), p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2);
    const fat = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(y), 5))) * (1 - 0.55 * Math.pow(Math.abs(x), 3)) + 0.05;
    p.setZ(i, p.getZ(i) * fat);
    p.setX(i, p.getX(i) * (0.94 + 0.06 * y * y));
  }
  g.computeVertexNormals();
  return g.translate(0, h / 2, 0);
}

function loaf(): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry([[0, 0], [0.085, 0], [0.108, 0.02], [0.104, 0.048], [0.08, 0.062], [0.055, 0.044], [0, 0.036]].map((q) => new THREE.Vector2(q[0], q[1])), 18);
  const p = g.getAttribute('position') as THREE.BufferAttribute, uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + (p.getX(i) / 0.11) * 0.49, 0.5 + (p.getZ(i) / 0.11) * 0.49);
  // tilted towards the customer, so the stamp shows
  return g.rotateX(0.62).translate(0, 0.07, 0);
}

export function goodShapes(): Record<Shape, THREE.BufferGeometry> {
  return {
    box: new THREE.BoxGeometry(0.155, 0.25, 0.11).translate(0, 0.125, 0),
    bottle: round([[0, 0, 0], [0.058, 0, 0], [0.06, 0.012, 0.02], [0.06, 0.21, 0.84], [0.05, 0.245, 0.87], [0.024, 0.282, 0.895], [0.024, 0.3, 0.9], [0.027, 0.3, 0.95], [0.027, 0.325, 0.97], [0, 0.325, 0.97]], 9),
    bag: pouch(0.19, 0.255, 0.1),
    jar: round([[0, 0, 0], [0.064, 0, 0], [0.07, 0.012, 0.03], [0.07, 0.132, 0.86], [0.06, 0.15, 0.89], [0.066, 0.15, 0.95], [0.066, 0.182, 0.97], [0, 0.182, 0.97]], 10),
    round: loaf(),
  };
}

const ROUGH: Record<Shape, number> = { box: 0.5, bottle: 0.16, bag: 0.34, jar: 0.2, round: 0.82 };
/** One material per shape: the picture, shifted to the product by the instance attribute `cell`. */
export function goodMaterial(shape: Shape, map: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, roughness: ROUGH[shape], metalness: shape === 'bag' ? 0.12 : 0 });
  m.customProgramCacheKey = () => 'goods-1';
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec2 cell;\n' + s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv=cell+(.012+.976*uv)*vec2(${(1 / COLS).toFixed(5)},${(1 / ROWS).toFixed(5)});`);
  };
  return m;
}
