// The wedding halls of the game: a long house with columns behind a forecourt, a red carpet up to its doors, fountains
// and places for cars. The names are invented and so are the houses. Drawn like the sights in landmarks.ts: round the
// middle of the plot, the front towards +z.
import type { ModelDef } from './landmarks';
import type { Kit } from './kit';

export type Tone = 0 | 1 | 2;
export interface HallDef { id: string; name: [string, string, string]; board: string; tone: Tone; /** stands on the free plot nearest to this */ x: number; z: number }
export const HALLS: HallDef[] = [
  { id: 'qumri', name: ['“Qo‘sha qumri” to‘yxonasi', 'Тойхона «Куша кумри»', '“Qo‘sha qumri” wedding hall'], board: 'QO‘SHA QUMRI', tone: 0, x: -359, z: 668 },
  { id: 'yoryor', name: ['“Yor-yor” to‘yxonasi', 'Тойхона «Ёр-ёр»', '“Yor-yor” wedding hall'], board: 'YOR-YOR', tone: 1, x: 556, z: 981 },
  { id: 'kelin', name: ['“Kelin salom” to‘yxonasi', 'Тойхона «Келин салом»', '“Kelin salom” wedding hall'], board: 'KELIN SALOM', tone: 2, x: 1014, z: -112 },
  { id: 'anjir', name: ['“Qo‘sha anjir” to‘yxonasi', 'Тойхона «Куша анжир»', '“Qo‘sha anjir” wedding hall'], board: 'QO‘SHA ANJIR', tone: 1, x: -1177, z: 1021 },
];

/** The plot, and where the doors are on it: metres from its middle towards the street. */
export const PLOT = { w: 46, d: 36, door: -1.85, arch: 3.1 };

const GOLD = 0xd9b24c, WHITE = 0xf6f1e6, GLASS = 0x54718a, WARM = 0xf3cf92, PI = Math.PI;
const TONES = [
  { wall: 0xf1e9d9, trim: WHITE, band: GOLD, dome: 0x9a7a2c, sign: '#7a1430', lamp: 0xffe2a8 },
  { wall: 0xe2cd9f, trim: 0xf3e8cd, band: 0x1f98a6, dome: 0x1ea5ab, sign: '#0f5a6b', lamp: 0xffe2a8 },
  { wall: 0xf0d3cc, trim: 0xfff7f2, band: 0xb8456a, dome: 0xb8456a, sign: '#8c2350', lamp: 0xffd6e2 },
] as const;

/** The half round over a window or a gate, filled, or a ring of it. `point` lifts its top like the arches of Samarkand. */
function arc(k: Kit, x: number, y: number, z: number, r0: number, r1: number, color: number, point = 0, n = 12, b = k.flat): void {
  const at = (r: number, a: number): [number, number] => [x + Math.cos(a) * r, y + Math.sin(a) * r * (1 + point * Math.max(0, Math.sin(a) - 0.55))];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI, c = ((i + 1) / n) * PI, [px, py] = at(r1, a), [qx, qy] = at(r1, c);
    if (r0 <= 0) { b.tri(x, y, z, px, py, z, qx, qy, z, color); continue; }
    const [sx, sy] = at(r0, a), [tx, ty] = at(r0, c);
    b.quad(sx, sy, z, px, py, z, qx, qy, z, tx, ty, z, color);
  }
}
const pane = (k: Kit, x: number, w: number, y0: number, y1: number, z: number, color: number, b = k.flat): void => b.quad(x - w / 2, y0, z, x + w / 2, y0, z, x + w / 2, y1, z, x - w / 2, y1, z, color);
/** What is left of a wall round an arch: from the bow up to `top`, `half` wide on each side. */
function spandrel(k: Kit, x: number, y: number, z: number, r: number, half: number, top: number, color: number, point = 0, n = 14): void {
  const at = (a: number): [number, number] => [x + Math.cos(a) * r, y + Math.sin(a) * r * (1 + point * Math.max(0, Math.sin(a) - 0.55))];
  for (let i = 0; i < n; i++) { const [px, py] = at((i / n) * PI), [qx, qy] = at(((i + 1) / n) * PI); k.flat.quad(qx, qy, z, px, py, z, px, top, z, qx, top, z, color); }
  for (const s of [-1, 1]) pane(k, x + (s * (r + half)) / 2, half - r, y, top, z, color);
}

export function saroy(def: HallDef): ModelDef {
  const T = TONES[def.tone], point = def.tone === 1 ? 0.55 : 0;
  return {
    w: PLOT.w, d: PLOT.d,
    solids: [[-18, -17, 18, -2], [-18.4, -2, -2.5, 0.4], [2.5, -2, 18.4, 0.4], [-8.3, 8.4, -5.1, 11.6], [5.1, 8.4, 8.3, 11.6], [-22, 16.2, -21.4, 16.8]],
    trees: [[-21.3, -15.5, 1, 1.15], [21.3, -15.5, 1, 1.15], [-21.3, -9.5, 1, 1.05], [21.3, -9.5, 1, 1.05], [-20.6, 1.6, 2, 0.9], [20.6, 1.6, 2, 0.9]],
    build(k) {
      const H = 8.2, F = -2;
      // the ground: paving, the carpet with its gold edges, places for cars
      k.flat.floor(-23, -18, 23, 18, 0.012, 0xcfc6b4);
      k.ground(-1.55, PLOT.door, 1.55, 17.6, GOLD, 0.03); k.ground(-1.42, PLOT.door, 1.42, 17.6, 0x9c1a2b, 0.042);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.ground(s * (11 + i * 2.7) - 0.06, 5.2, s * (11 + i * 2.7) + 0.06, 10.4, 0xf3f1ea, 0.03);
      // the house
      k.box(-18, 0, -17, 18, H, F, T.wall, { top: 0x8a867e });
      k.box(-18.35, 0, -17.35, 18.35, 0.42, -2.02, 0xbfb3a0);
      for (const [y, o, c] of [[H - 1.05, 0.2, T.trim], [H - 0.3, 0.34, T.band], [H - 0.1, 0.5, T.trim]] as const) k.box(-18 - o, y, -17 - o, 18 + o, y + 0.24, F + o, c, { bottom: true });
      k.box(-18.1, H + 0.14, F - 0.35, 18.1, H + 0.95, F - 0.1, T.trim); k.box(-18.1, H + 0.14, -17.1, 18.1, H + 0.95, -16.85, T.trim);
      for (const x of [-18.1, 17.85]) k.box(x, H + 0.14, -17.1, x + 0.25, H + 0.95, F - 0.1, T.trim);
      // a terrace on both sides of the way in, with flowers along it and a colonnade on it
      for (const s of [-1, 1]) {
        const a = s < 0 ? -18.4 : 2.5, b = s < 0 ? -2.5 : 18.4;
        k.box(a, 0, F, b, 0.34, 0.4, 0xe9e2d2);
        k.bed(s < 0 ? -18.2 : 6.2, 0.6, s < 0 ? -6.2 : 18.2, 1.45, def.tone === 1 ? [0xf2c230, 0xd8413a, 0xf2c230] : [0xe8798f, 0xfbf3f0, 0xe8798f]);
        for (const x of [7.05, 10.75, 14.45, 17.75]) {
          k.cyl(s * x, 0.34, -0.25, 0.5, 0.44, 0.4, T.trim, 12); k.cyl(s * x, 0.74, -0.25, 0.36, 0.31, 5.9, T.trim, 12, false);
          k.lathe(s * x, 6.5, -0.25, [[0.31, 0], [0.54, 0.34], [0.54, 0.5], [0, 0.5]], T.band, 12);
        }
        // the roof over the terrace
        k.box(s < 0 ? -18.4 : 5.4, 6.98, F, s < 0 ? -5.4 : 18.4, 7.42, 0.35, T.trim, { bottom: true, top: 0x8a867e });
        k.box(s < 0 ? -18.45 : 5.4, 7.42, F, s < 0 ? -5.4 : 18.45, 7.54, 0.42, T.band);
        // tall windows with the evening light of the hall behind them
        for (const x of [8.9, 12.6, 16.2]) {
          const X = s * x, y1 = 4.5;
          pane(k, X, 2.0, 0.9, y1, F + 0.03, GLASS); arc(k, X, y1, F + 0.03, 0, 1.0, GLASS, point);
          pane(k, X, 1.84, 1.0, y1, F + 0.035, WARM, k.glow); arc(k, X, y1, F + 0.035, 0, 0.92, WARM, point, 12, k.glow);
          for (const q of [-1.1, 1.1]) k.box(X + q - 0.11, 0.8, F, X + q + 0.11, y1, F + 0.13, T.trim, { top: null });
          arc(k, X, y1, F + 0.13, 0.99, 1.21, T.trim, point); k.box(X - 1.25, 0.72, F, X + 1.25, 0.9, F + 0.2, T.trim);
          k.box(X - 0.035, 0.9, F, X + 0.035, y1 + 0.9, F + 0.07, T.trim, { top: null }); k.box(X - 1, 2.8, F, X + 1, 2.87, F + 0.07, T.trim);
        }
        // the sides
        for (const z of [-5.5, -9.5, -13.5]) {
          k.box(s * 18 - 0.03, 1.2, z - 0.95, s * 18 + 0.03, 5.2, z + 0.95, GLASS);
          k.box(s * 18 - 0.1, 5.2, z - 1.1, s * 18 + 0.1, 5.42, z + 1.1, T.trim); k.box(s * 18 - 0.1, 1.0, z - 1.1, s * 18 + 0.1, 1.2, z + 1.1, T.trim);
        }
        for (const z of [-3.5, -7.5, -11.5, -15.5]) k.box(s * 18 - 0.14, 0.4, z - 0.3, s * 18 + 0.14, H - 1.05, z + 0.3, T.trim, { top: null });
      }
      // the gate house in the middle
      const G = 0.55, P = 5.4, R = 2.55;
      for (const s of [-1, 1]) {
        k.box(s < 0 ? -P : R, 0, F, s < 0 ? -R : P, 3.4, G - 0.01, T.wall, { top: null });
        for (const x of [R + 0.24, P - 0.24]) k.box(s * x - 0.24, 0, G - 0.12, s * x + 0.24, 6.9, G + 0.12, T.trim, { top: null });
        k.box(s * P - (s > 0 ? 0 : 0.012), 3.4, F, s * P + (s > 0 ? 0.012 : 0), 9.9, G, T.wall);
      }
      spandrel(k, 0, 3.4, G, R, P, 9.9, T.wall, point);
      arc(k, 0, 3.4, G + 0.06, R - 0.03, R + 0.34, T.band, point, 18); arc(k, 0, 3.4, G + 0.07, R + 0.08, R + 0.2, T.trim, point, 18);
      k.box(-P, 9.9, F, P, 10.05, G, 0x8a867e, { bottom: false });
      k.box(-P - 0.25, 6.86, G - 0.05, P + 0.25, 7.08, G + 0.26, T.band, { bottom: true });
      k.box(-P - 0.3, 9.72, F, P + 0.3, 10.1, G + 0.3, T.trim, { bottom: true }); k.box(-P - 0.36, 10.1, F, P + 0.36, 10.22, G + 0.36, T.band, { bottom: true });
      // the doors stand open, it is warm inside
      const Z = F + 0.05;
      pane(k, 0, R * 2, 0, 3.4, Z, 0x6d4a2c); arc(k, 0, 3.4, Z, 0, R, 0x3f5a70, point, 16);
      pane(k, 0, 3.0, 0, 3.05, Z + 0.02, 0xe9b873); pane(k, 0, 2.9, 0.05, 3.0, Z + 0.03, WARM, k.glow); arc(k, 0, 3.45, Z + 0.02, 0, R - 0.25, WARM, point, 16, k.glow);
      for (const s of [-1, 1]) { k.box(s * 1.55 - 0.05, 0, Z, s * 1.55 + 0.05, 3.1, Z + 0.95, 0x6d4a2c); k.box(s * 1.55 - 0.07, 1.0, Z + 0.3, s * 1.55 + 0.07, 2.6, Z + 0.72, 0xc99a55); }
      k.box(-R, 3.1, Z, R, 3.38, Z + 0.1, GOLD);
      for (let i = -2; i <= 2; i++) k.box(i * 0.85 - 0.03, 3.4, Z, i * 0.85 + 0.03, 5.6 - Math.abs(i) * 0.42, Z + 0.06, GOLD, { top: null });
      // the board
      k.box(-4.9, 7.3, G, 4.9, 9.45, G + 0.12, GOLD);
      k.sign(0, 8.38, G + 0.135, 0, 1, 9.5, 1.9, k.paint.rect('saroy:' + def.id, 640, 128, (g, w, h) => {
        const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, T.sign); q.addColorStop(1, '#24060f'); g.fillStyle = q; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#e9c465'; g.lineWidth = 4; g.strokeRect(7, 7, w - 14, h - 14);
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe9b0';
        let px = 76; const font = (n: number): string => `italic 700 ${n}px Georgia, "Times New Roman", serif`;
        g.font = font(px); while (g.measureText(def.board).width > w - 150 && px > 30) { px -= 2; g.font = font(px); }
        g.fillText(def.board, w / 2, h * 0.44); g.font = '700 21px "Montserrat Variable", Montserrat, Arial, sans-serif'; g.fillText('T O ‘ Y X O N A', w / 2, h * 0.82);
        for (const x of [46, w - 46]) for (const d of [-11, 11]) { g.strokeStyle = '#e9c465'; g.lineWidth = 5; g.beginPath(); g.arc(x + d, h / 2, 20, 0, 7); g.stroke(); }
      }));
      // the crown of the house
      if (def.tone === 2) for (const x of [-15.4, 15.4]) { k.cyl(x, H, -5, 2.0, 2.0, 1.5, T.wall, 14, false); k.cyl(x, H + 1.5, -5, 2.2, 2.2, 0.2, T.band, 14); k.dome(x, H + 1.7, -5, 2.05, 2.5, T.dome, 16, 5, 0.3); k.cyl(x, H + 4.1, -5, 0.07, 0.02, 1.2, GOLD, 5, false); }
      const D = def.tone === 1 ? 3.6 : 2.9;
      k.cyl(0, 10.1, -5.4, D, D, 1.6, T.wall, 20, false);
      if (def.tone === 1) k.tcyl(0, -5.4, D + 0.04, 10.7, [[k.s.tile, 1.0, true]], 0xffffff, 20); else k.cyl(0, 11.5, -5.4, D + 0.2, D + 0.2, 0.24, T.band, 20);
      k.dome(0, 11.7, -5.4, D * 1.03, def.tone === 1 ? 4.3 : 3.0, T.dome, 20, 6, 0.25);
      k.cyl(0, def.tone === 1 ? 15.7 : 14.5, -5.4, 0.1, 0.03, 1.7, GOLD, 6, false); k.ball(0, def.tone === 1 ? 16.4 : 15.2, -5.4, 0.22, GOLD, 8, 5);
      // fountains, and lamps along the carpet with a string of lights between them
      for (const s of [-1, 1]) {
        k.fountain(s * 6.7, 10, 1.6, 2.1);
        const xs = s * 2.5; let was: [number, number] | null = [5.0, G + 0.3];
        for (const z of [4.6, 8.4, 12.2, 16.2]) {
          k.cyl(xs, 0, z, 0.17, 0.13, 0.22, 0x3a3630, 8); k.cyl(xs, 0.2, z, 0.05, 0.04, 2.6, 0x3a3630, 6, false);
          k.ball(xs, 2.98, z, 0.19, 0xfff3d6, 10, 6); k.lamp(xs, 2.98, z, 0.42, T.lamp);
          if (was) { const [y0, z0] = was; for (let i = 0; i < 6; i++) { const u = i / 6, v = (i + 1) / 6, sag = (q: number): number => Math.sin(q * PI) * 0.42; k.beam(xs, y0 + (3.1 - y0) * u - sag(u), z0 + (z - z0) * u, xs, y0 + (3.1 - y0) * v - sag(v), z0 + (z - z0) * v, 0.012, 0.012, 0x2a2622, 3); if (i) { const y = y0 + (3.1 - y0) * u - sag(u) - 0.07, q = z0 + (z - z0) * u; k.ball(xs, y, q, 0.055, [0xffe7a8, 0xff9db0, 0xa8e0ff][i % 3], 5, 3); k.lamp(xs, y, q, 0.11, T.lamp); } } }
          was = [3.1, z];
        }
      }
      // a post by the street, read from both sides
      k.box(-21.85, 0, 16.35, -21.55, 6.2, 16.65, 0x4a4038);
      k.sign(-21.5, 5.2, 16.5, 1, 0, 4.2, 1.4, k.paint.sign({ text: 'TO‘YXONA', bg: T.sign, fg: '#ffe9b0', accent: '#e9c465' }, 384, 128), true);
      k.lamp(-21.7, 6.4, 16.5, 0.5, T.lamp);
      for (const x of [-17, -11, -5, 5, 11, 17]) k.lamp(x, 7.7, 0.5, 0.3, T.lamp);
      k.shade.box(-18, -17, 18, -2, H + 0.9); k.shade.box(-P, F, P, G, 10); k.shade.box(-18.4, F, -5.4, 0.4, 7.5, 7); k.shade.box(5.4, F, 18.4, 0.4, 7.5, 7);
    },
  };
}
