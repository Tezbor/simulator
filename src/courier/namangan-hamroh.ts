// Hamroh × Amir Temur pilot. © OpenStreetMap contributors, ODbL 1.0.
import type { City, Placed, Pose, Segment } from './city';
import type { Kit } from './kit';
import type { BuildingFacade } from './place';
import type { SightDef } from './sights';

type Point = readonly [number, number];

/** Match the Namangan origin in tools/map/build.py. Input is [longitude, latitude]. */
function project([lon, lat]: Point): Point {
  return [(lon - 71.6726) * Math.cos(40.9983 * Math.PI / 180) * 111320, (40.9983 - lat) * 110540];
}

const paths: readonly (readonly Point[])[] = [
  // Kichkintoylar Bog‘i footways, OSM ways 832869860 and 832869861.
  [[71.6567809, 41.0018014], [71.6575737, 41.0016909], [71.6584925, 41.0018137], [71.659956, 41.0016173], [71.6599845, 41.0015836]],
  [[71.6567779, 41.0017346], [71.6575765, 41.0016218], [71.6584871, 41.0017381], [71.6599214, 41.0015578], [71.6599845, 41.0015836]],
];

function pathPiece([ax, az]: Point, [bx, bz]: Point): Placed {
  const dx = bx - ax, dz = bz - az;
  const half = Math.hypot(dx, dz) / 2;
  return {
    x: (ax + bx) / 2, z: (az + bz) / 2, rot: Math.atan2(-dz, dx),
    def: {
      w: half * 2, d: 2, solids: [],
      // Visual paving width only. The footways and the road graph are independent.
      build(k) { k.ground(-half - 0.12, -1, half + 0.12, 1, 0xb6b0a0); },
    },
  };
}

export const hamrohPaths = paths.flatMap((path) => {
  const points = path.map(project);
  return points.slice(1).map((end, i) => pathPiece(points[i], end));
});

// OSM POI 6774604338 identifies the courthouse, rather than the position of its entrance.
const [x, z] = project([71.6583301, 41.0025789]);
export const hamrohCourt: SightDef = {
  id: 'hamroh-regional-court', name: ['Viloyat jinoyat ishlari sudi', 'Областной суд по уголовным делам', 'Regional Criminal Court'], x, z, rot: 0,
};

function panel(k: Kit, left: number, bottom: number, right: number, top: number, depth: number, color: number): void {
  k.flat.quad(left, bottom, depth, right, bottom, depth, right, top, depth, left, top, depth, color);
}

const STONE = 0xbeb192, TRIM = 0xe6e6dd, BRONZE = 0x4e4640;
const courtHeight = 14.2;

/** Existing court outline, OSM way 1527529595. Heights and finishes are visual estimates. */
const courtFacade: BuildingFacade = {
  x, z, height: courtHeight, roof: 0x626660,
  wall(k, width, nx, nz) {
    const half = width / 2;
    const street = nz > 0.35 || nx > 0.65;
    const portal = nz > 0.8 && width > 15;
    panel(k, -half, -0.05, half, courtHeight, 0, STONE);
    panel(k, -half, 0, half, 0.85, 0.02, 0x897b67);
    k.box(-half, courtHeight - 0.4, 0, half, courtHeight, 0.22, 0x666b5e);
    const bays = Math.max(1, Math.round(width / 4));
    for (let i = 0; i < bays; i++) {
      const mid = (i + 0.5) * width / bays - half;
      const tallBay = street && (i === 0 || i === bays - 1) && width > 9;
      if (tallBay) {
        const bay = width / bays * 0.78;
        panel(k, mid - bay / 2, 3.5, mid + bay / 2, 13.6, 0.07, TRIM);
        panel(k, mid - bay * 0.36, 4.0, mid + bay * 0.36, 13.2, 0.09, BRONZE);
        for (let j = 0; j < 9; j++) panel(k, mid - bay * 0.36, 4.2 + j, mid + bay * 0.36, 4.25 + j, 0.11, 0xb1a287);
        panel(k, mid - 0.035, 4.0, mid + 0.035, 13.2, 0.115, 0xb1a287);
      } else {
        for (const y of [4.9, 8.0, 11.1]) {
          const w = Math.min(1.25, width / bays * 0.34);
          panel(k, mid - w - 0.1, y - 0.12, mid + w + 0.1, y + 1.9, 0.02, 0xd4c9ad);
          panel(k, mid - w, y, mid + w, y + 1.76, 0.03, 0x656b64);
        }
      }
      if (!portal || Math.abs(mid) > 4.2) continue;
      const r = 1.48;
      panel(k, mid - r, 0.88, mid + r, 2.85, 0.04, BRONZE);
      for (let a = 0; a < 10; a++) {
        const p = a * Math.PI / 10, q = (a + 1) * Math.PI / 10;
        k.flat.quad(mid + r * Math.cos(q), 2.85, 0.04, mid + r * Math.cos(p), 2.85, 0.04,
          mid + r * Math.cos(p), 2.85 + r * Math.sin(p), 0.04, mid + r * Math.cos(q), 2.85 + r * Math.sin(q), 0.04, BRONZE);
      }
      panel(k, mid - 0.035, 0.88, mid + 0.035, 4.25, 0.06, 0xaaa089);
    }
    if (portal) for (let step = 0; step < 5; step++) {
      k.box(-4.1, step * 0.16, 0, 4.1, (step + 1) * 0.16, 2.05 - step * 0.35, 0xcfc5af);
    }
  },
};

// The blue-glazed IT Park frontage seen across Amir Temur, on OSM way 171354705.
const [itX, itZ] = project([71.65907, 41.00192]);
const itHeight = 13.6;
const glasses = [0x305276, 0x35577e, 0x426486, 0x294a6a];
const itParkFacade: BuildingFacade = {
  x: itX, z: itZ, height: itHeight, roof: 0x7c858c,
  wall(k, width, _nx, nz) {
    const half = width / 2;
    const entrance = nz < -0.85 && width > 20;
    panel(k, -half, -0.05, half, itHeight, 0, 0xd4dce0);
    const left = -half + (entrance ? width * 0.22 : 0.48);
    const end = half - 0.48;
    if (end - left < 0.6) return;
    const n = Math.max(1, Math.round((end - left) / 1.12));
    for (let i = 0; i < n; i++) {
      const a = left + (end - left) * i / n, b = left + (end - left) * (i + 1) / n;
      for (let j = 0; j < 7; j++) {
        const y = 0.65 + j * 1.77;
        panel(k, a + 0.025, y, b - 0.025, y + 1.73, 0.04, glasses[(i * 7 + j * 3) % glasses.length]);
      }
    }
    if (entrance) {
      panel(k, -half + 0.4, 0.7, left - 0.38, itHeight - 0.55, 0.04, 0x474340);
      for (let a = -half + 0.5; a < left - 0.5; a += 0.22) panel(k, a, 3.0, a + 0.04, itHeight - 0.55, 0.065, 0x736762);
      k.box(-half + 0.25, 3.1, 0, left - 0.15, 3.42, 1.75, 0x535b61, { bottom: true });
    }
    k.box(-half, itHeight - 0.45, 0, half, itHeight, 0.19, 0xb8c3cb);
  },
};

interface BlockFront {
  x: number;
  z: number;
  floors: number;
  height: number;
  wall: number;
  trim: number;
  glass: number;
  roof: number;
  shops?: boolean;
  tallBay?: boolean;
  balconies?: boolean;
}

/** Street-facing proportions from the daylight views. Rear façades are simplified. */
function blockFacade(b: BlockFront): BuildingFacade {
  return {
    x: b.x, z: b.z, height: b.height, roof: b.roof,
    wall(k, width, nx, nz) {
      const half = width / 2, bays = Math.max(1, Math.round(width / 3.2));
      const floor = (b.height - 1) / b.floors;
      const street = Math.abs(nx) > 0.48 || nz > 0.45;
      panel(k, -half, -0.05, half, b.height, 0, b.wall);
      panel(k, -half, 0, half, 0.65, 0.022, 0x847f74);
      panel(k, -half, b.height - 0.46, half, b.height, 0.055, b.trim);
      for (let i = 0; i < bays; i++) {
        const pitch = width / bays, mid = (i + 0.5) * pitch - half;
        const towerBay = b.tallBay && street && i === Math.floor(bays / 2);
        const window = pitch * (towerBay ? 0.35 : b.tallBay ? 0.19 : 0.33);
        if (pitch < 0.65) continue;
        if (towerBay) panel(k, mid - pitch * 0.43, 0.74, mid + pitch * 0.43, b.height - 0.55, 0.018, 0x858680);
        for (let level = 0; level < b.floors; level++) {
          const groundShop = level === 0 && street && b.shops;
          const y = 0.77 + level * floor;
          const top = y + floor * (groundShop ? 0.81 : towerBay ? 0.85 : 0.58);
          panel(k, mid - window - 0.065, y - 0.065, mid + window + 0.065, top + 0.065, 0.035, b.trim);
          panel(k, mid - window, y, mid + window, top, 0.057, b.glass);
          if (groundShop || towerBay) panel(k, mid - 0.035, y, mid + 0.035, top, 0.069, b.trim);
          if (towerBay && level > 0) k.box(mid - window, y - 0.14, 0.03, mid + window, y, 0.42, b.trim);
          if (street && b.balconies && level > 0 && i % 3 !== 1 && pitch > 1.7) {
            k.box(mid - window - 0.2, y - 0.21, 0, mid + window + 0.2, y - 0.035, 0.85, b.trim, { bottom: true });
            k.box(mid - window - 0.2, y - 0.035, 0.78, mid + window + 0.2, y + 0.48, 0.85, b.trim);
          }
        }
      }
      if (street && b.shops && width > 5) {
        panel(k, -half + 0.08, 0.73 + floor * 0.86, half - 0.08, 0.91 + floor, 0.065, b.trim);
      }
    },
  };
}

// Anchors are inside the retained OSM polygons. Way 171354739 has five mapped
// floors. Other dimensions are approximate facade treatments for this block.
const blockFronts: BlockFront[] = [
  { x: -1162, z: -581, floors: 5, height: 17, wall: 0xa4adb0, trim: 0xd8dddb, glass: 0x476178, roof: 0x5b6264, shops: true },
  { x: -1254, z: -473, floors: 3, height: 10.5, wall: 0xb9b6aa, trim: 0xd3d0c7, glass: 0x5c6d76, roof: 0x77776f, shops: true },
  { x: -1200, z: -507, floors: 3, height: 10, wall: 0xc8c4b6, trim: 0xe2ddd0, glass: 0x586368, roof: 0x79796e },
  { x: -1227, z: -521, floors: 2, height: 7, wall: 0xbebcaf, trim: 0xd5d3c9, glass: 0x505c60, roof: 0x777b76 },
  { x: -1072, z: -544, floors: 4, height: 14.4, wall: 0xb9c1bd, trim: 0xd5d9d5, glass: 0x426579, roof: 0x797e77, shops: true },
  { x: -1057, z: -562, floors: 7, height: 23.4, wall: 0xe0e0d9, trim: 0xd7d8d3, glass: 0x474e56, roof: 0x4f5655, tallBay: true },
  { x: -1046, z: -580, floors: 6, height: 20, wall: 0xdedfd9, trim: 0xd8dbd6, glass: 0x464f54, roof: 0x606461, tallBay: true },
  { x: -1034, z: -597, floors: 4, height: 13.5, wall: 0xc5c3b8, trim: 0xe2e0d8, glass: 0x446277, roof: 0x666d69, shops: true },
];

// Corridor palette after the daylight survey: cream and grey apartment fronts
// in the middle, simpler masonry and shop fronts towards the canal. These are
// anchors in the existing polygons; elevations and rear walls are estimates.
const corridorFronts: BlockFront[] = [
  { x: -1038, z: -690, floors: 3, height: 11, wall: 0xcec7b4, trim: 0xe1dcce, glass: 0x4b5e69, roof: 0x78766b, shops: true },
  { x: -958, z: -773, floors: 5, height: 17.9, wall: 0xd6d0be, trim: 0xe6e2d5, glass: 0x575f65, roof: 0x666965, shops: true, balconies: true },
  { x: -909, z: -825, floors: 4, height: 15, wall: 0xc9c3b5, trim: 0xe3dfd2, glass: 0x4b6573, roof: 0x6b6c64, shops: true },
  { x: -840, z: -795, floors: 5, height: 17.6, wall: 0xae9b7e, trim: 0xaaa59a, glass: 0x4c453c, roof: 0x837666 },
  { x: -815, z: -821, floors: 7, height: 24.4, wall: 0xd2cbbb, trim: 0xe8e3d6, glass: 0x484f54, roof: 0x5f5d54, shops: true, balconies: true },
  { x: -740, z: -892, floors: 8, height: 27, wall: 0xd4cdb8, trim: 0xe3dccb, glass: 0x535f6a, roof: 0x65645d, shops: true, balconies: true },
  { x: -689, z: -942, floors: 8, height: 27.5, wall: 0xe0dcca, trim: 0xeae6d8, glass: 0x50585e, roof: 0x605f55, shops: true, balconies: true },
  { x: -787, z: -955, floors: 6, height: 21, wall: 0xbfbfb5, trim: 0xd6d6cc, glass: 0x454f5a, roof: 0x5a5b55, shops: true, balconies: true },
  { x: -756, z: -976, floors: 3, height: 11.5, wall: 0xb6b7ab, trim: 0xcdd1c8, glass: 0x475964, roof: 0x636863, shops: true },
  { x: -697, z: -903, floors: 3, height: 10.5, wall: 0xd0c7ad, trim: 0xdfd8c7, glass: 0x556470, roof: 0x716d5b, shops: true },
  { x: -680, z: -1052, floors: 6, height: 22, wall: 0xcccbc2, trim: 0xe4e2d7, glass: 0x4d555c, roof: 0x626568, shops: true, balconies: true },
  { x: -635, z: -1090, floors: 3, height: 10.3, wall: 0xc8baa1, trim: 0xdcd2bc, glass: 0x51626c, roof: 0x786f61, shops: true },
  { x: -228, z: -1253, floors: 2, height: 8.3, wall: 0xdbd8cd, trim: 0xc3bcac, glass: 0x6b6e68, roof: 0x696151 },
  { x: -269, z: -1296, floors: 2, height: 7.9, wall: 0xc0b297, trim: 0xd0c1a6, glass: 0x525d60, roof: 0x776950 },
  { x: -188, z: -1325, floors: 8, height: 26.5, wall: 0xc8c6b9, trim: 0xaba99d, glass: 0x4a5055, roof: 0x555752, tallBay: true, balconies: true },
  { x: -125, z: -1270, floors: 3, height: 10.7, wall: 0xd8d0b6, trim: 0xe1d9c4, glass: 0x676b63, roof: 0x75634f, shops: true },
  { x: -44, z: -1384, floors: 1, height: 4.4, wall: 0xc4ac83, trim: 0xd1c1a3, glass: 0x545e5e, roof: 0x7a6c58, shops: true },
  { x: 15, z: -1369, floors: 3, height: 10.8, wall: 0xc8bda7, trim: 0xdad0bd, glass: 0x5f6d71, roof: 0x736b60, shops: true },
  { x: 99, z: -1318, floors: 2, height: 7.5, wall: 0xcec0a5, trim: 0xdad0be, glass: 0x566269, roof: 0x777164, shops: true },
  { x: 182, z: -1334, floors: 4, height: 13.9, wall: 0xd0c9b4, trim: 0xe1d7bf, glass: 0x556168, roof: 0x6a675c, balconies: true },
  { x: 250, z: -1348, floors: 3, height: 10.6, wall: 0xd4c5a8, trim: 0xe4d6b9, glass: 0x596266, roof: 0x726453, shops: true },
  { x: 289, z: -1286, floors: 3, height: 10.4, wall: 0xcabc9b, trim: 0xe4d7b8, glass: 0x5c6667, roof: 0x75624e },
];

export const hamrohFacades = [courtFacade, itParkFacade, ...[...blockFronts, ...corridorFronts].map(blockFacade)];

// Appearance and height are approximate. The centres below are sampled from
// the gap between the paired OSM-derived game centre lines. Breaks at the
// junction and N. Namongoniy keep the crossings and turning area unobstructed.
const dividers: { width: number; paving?: number; points: Point[] }[] = [
  { width: 2.1, paving: 5.5, points: [[-1158.8, -466], [-1153.6, -475], [-1149.6, -482]] },
  { width: 2.3, paving: 5.5, points: [[-1129.1, -516], [-1113.7, -540], [-1094.6, -570], [-1076.6, -598], [-1068.3, -611]] },
  { width: 0.46, points: [[-1345, -427.37], [-1300, -429.41], [-1260, -431.23], [-1220, -433.04], [-1209, -433.54]] },
  { width: 0.85, points: [[-1140, -436.34], [-1120, -437.08], [-1100, -437.64], [-1082, -437.83]] },
];

function dividerPiece(a: Point, b: Point, width: number, paving: number, first: boolean, last: boolean, lamp = false): Placed {
  const base = pathPiece(a, b);
  const half = base.def.w / 2;
  const edge = width / 2;
  const start = first ? edge * 0.5 : edge, end = last ? edge * 0.5 : edge;
  return {
    ...base,
    def: {
      w: half * 2, d: paving, solids: [],
      build(k) {
        const y = 0.15;
        if (paving > width) k.ground(-half, -paving / 2, half, paving / 2, 0x888579, 0.014);
        k.flat.quad(-half, y, start, half, y, end, half, y, -end, -half, y, -start, 0xa9a393);
        k.flat.quad(-half, 0, start, half, 0, end, half, y, end, -half, y, start, 0xc0b8a6);
        k.flat.quad(half, 0, -end, -half, 0, -start, -half, y, -start, half, y, -end, 0xbcb4a3);
        if (first) k.flat.quad(-half, 0, -start, -half, 0, start, -half, y, start, -half, y, -start, 0xbcb4a3);
        if (last) k.flat.quad(half, 0, end, half, 0, -end, half, y, -end, half, y, end, 0xbcb4a3);
        if (lamp) boulevardLamp(k);
      },
    },
  };
}

export const hamrohMedians = dividers.flatMap(({ width, paving = width, points }) =>
  points.slice(1).map((b, i) => dividerPiece(points[i], b, width, paving, i === 0, i === points.length - 2)));

function boulevardLamp(k: Kit): void {
  const metal = 0xb4b9b8;
  k.cyl(0, 0.15, 0, 0.19, 0.17, 1.75, 0x3479a4, 8);
  k.beam(0, 1.85, 0, 0, 8.4, 0, 0.086, 0.052, metal, 6);
  for (const side of [-1, 1]) {
    for (const [y, span] of [[7.2, 1.6], [7.65, 2.1], [8.1, 2.7]]) {
      k.beam(0, y, 0, 0, y + 0.15, side * span, 0.026, 0.021, metal, 5);
      k.beam(0, y + 0.15, side * span, 0, y + 0.53, side * (span + 0.58), 0.021, 0.016, metal, 5);
    }
    k.lamp(0, 8.59, 3.1 * side, 0.19, 0xffedcb);
  }
}

const outbound = [717, 718, 719, 720, 721, 722, 723, 724, 725, 726];
const inbound = [14, 15, 16, 17, 18, 19];

/** Project onto a paired one-way centreline, with an opposing tangent. */
function opposite(p: Pose, incoming: readonly Segment[]): { x: number; z: number; half: number; distance: number } | undefined {
  let nearest;
  let best = 28;
  for (const seg of incoming) for (let i = 2; i < seg.pts.length; i += 2) {
    const ax = seg.pts[i - 2], az = seg.pts[i - 1];
    const dx = seg.pts[i] - ax, dz = seg.pts[i + 1] - az;
    const length = Math.hypot(dx, dz);
    if (length < 0.1 || (p.tx * dx + p.tz * dz) / length > -0.88) continue;
    const t = ((p.x - ax) * dx + (p.z - az) * dz) / (length * length);
    if (t < 0 || t > 1) continue;
    const x = ax + t * dx, z = az + t * dz;
    const d = Math.hypot(x - p.x, z - p.z);
    if ((x - p.x) * -p.tz + (z - p.z) * p.tx >= 0 || d >= best) continue;
    nearest = { x, z, half: seg.road.half, distance: d };
    best = d;
  }
  return nearest;
}

function corridorMedians(city: City): Placed[] {
  const valid = (id: number) => {
    const s = city.segs[id];
    return s && s.r === 0 && s.road.name === 'Xamrox ko‘chasi';
  };
  const incoming = inbound.filter(valid).map(id => city.segs[id]);
  const out: Placed[] = [];
  let lastLamp: Point | null = null;
  for (const id of outbound.filter(valid)) {
    const seg = city.segs[id];
    const from = seg.s0 + (seg.a.arms.length > 2 ? 10 : 1);
    const to = seg.s1 - (seg.b.arms.length > 2 ? 10 : 1);
    if (to <= from + 2) continue;
    const count = Math.ceil((to - from) / 10), pose: Pose = { x: 0, z: 0, tx: 0, tz: 0 };
    const samples = Array.from({ length: count + 1 }, (_, i) => {
      const p = city.pose(seg, from + (to - from) * i / count, pose);
      if (p.z > -625) return;
      const q = opposite(p, incoming);
      if (!q) return;
      const gap = q.distance - q.half - seg.road.half;
      if (gap < 0.75) return;
      const t = (seg.road.half + gap / 2) / q.distance;
      return { point: [p.x + t * (q.x - p.x), p.z + t * (q.z - p.z)] as Point, gap };
    });
    const spans = samples.slice(1).map((b, i) => {
      const a = samples[i];
      if (!a || !b) return;
      const gap = Math.min(a.gap, b.gap);
      const width = Math.min(1.65, gap - 0.4), paving = Math.min(4.2, gap - 0.34);
      const length = Math.hypot(b.point[0] - a.point[0], b.point[1] - a.point[1]);
      if (length < 1 || length > 17) return;
      const nx = (b.point[1] - a.point[1]) / length, nz = (a.point[0] - b.point[0]) / length;
      for (const f of [0, 0.25, 0.5, 0.75, 1]) for (const offset of [-paving / 2, 0, paving / 2]) {
        const loc = city.locate(a.point[0] * (1 - f) + b.point[0] * f + nx * offset,
          a.point[1] * (1 - f) + b.point[1] * f + nz * offset);
        if (loc.seg || loc.node) return;
      }
      return { a: a.point, b: b.point, width, paving };
    });
    for (let i = 0; i < spans.length; i++) {
      const span = spans[i];
      if (!span) continue;
      const { a, b, width, paving } = span;
      const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const lamp = width > 0.85 && (!lastLamp || Math.hypot(mid[0] - lastLamp[0], mid[1] - lastLamp[1]) >= 48);
      if (lamp) lastLamp = mid;
      out.push(dividerPiece(a, b, width, paving, !spans[i - 1], !spans[i + 1], lamp));
    }
  }
  return out;
}

export function hamrohScenery(city: City): Placed[] {
  return [...hamrohPaths, ...hamrohMedians, ...corridorMedians(city)];
}

// Compact-map indices from the existing Namangan layout. No road insertion.
export const hamrohStreetFinish = {
  x: -1168, z: -446, radius: 188,
  segments: [...inbound, ...outbound, 178, 184, 185, 186, 252],
  through: [...inbound, ...outbound],
  crossings: [23, 210, 267, 20, 106],
  medianLighting: [...inbound.filter(id => id !== 19), ...outbound.filter(id => id !== 717)],
};
