import type { ModelDef } from '../landmarks';
import type { SightDef } from '../sights';

// Standalone assets and placement from the supplied station-square manifest.
// Collision outlines are the ground projections of the supplied collider GLBs.
const urls = import.meta.glob<string>('../assets/station-square/*.glb', { eager: true, query: '?url', import: 'default' });
const metresEast = Math.cos(40.9983 * Math.PI / 180) * 111320;

const assets: {
  id: string;
  name: SightDef['name'];
  lat: number;
  lon: number;
  bearing: number;
  size: readonly [width: number, depth: number, height: number];
  footprint: readonly number[];
}[] = [
  { id: 'namangan_fountain', name: ["Vokzal favvorasi", "Вокзальный фонтан", "Station fountain"],
    lat: 40.999167, lon: 71.645507, bearing: 180, size: [32.2, 32.2, 22.56],
    footprint: [-15.45, -0.0, -14.924, -3.999, -13.38, -7.725, -10.925, -10.925, -7.725, -13.38, -3.999, -14.924, 0.0, -15.45, 3.999, -14.924, 7.725, -13.38, 10.925, -10.925, 13.38, -7.725, 14.924, -3.999, 15.45, -0.0, 14.924, 3.999, 13.38, 7.725, 10.925, 10.925, 7.725, 13.38, 3.999, 14.924, -0.0, 15.45, -3.999, 14.924, -7.725, 13.38, -10.925, 10.925, -13.38, 7.725, -14.924, 3.999] },
  { id: 'namangan_vokzal', name: ["Namangan vokzali", "Вокзал Намангана", "Namangan railway station"],
    lat: 40.99932, lon: 71.6441, bearing: 155, size: [82.6, 29.91, 15.35],
    footprint: [-41.0, -11.8, 41.0, -11.8, 41.0, 11.7, 33.2, 15.6, -33.2, 15.6, -41.0, 11.7] },
  { id: 'namangan_uzpost', name: ["UzPost bo‘limi", "Отделение UzPost", "UzPost branch"],
    lat: 40.999882, lon: 71.64527, bearing: 155, size: [40.2, 26.18, 17.18],
    footprint: [-19.8, -10.3, 19.8, -10.3, 19.8, 10.5, 4.45, 13.3, -4.45, 13.3, -19.8, 10.5] },
  { id: 'oydin_plaza_hotel', name: ["Oydin Plaza mehmonxonasi", "Отель Oydin Plaza", "Oydin Plaza Hotel"],
    lat: 40.99867, lon: 71.644474, bearing: 335, size: [44.54, 37.25, 21.92],
    footprint: [-22.0, -12.7, 22.0, -12.7, 22.0, 13.6, 13.0, 18.45, -0.8, 18.45, -22.0, 13.6] },
  { id: 'grand_sherdor_hotel', name: ["Grand Sherdor mehmonxonasi", "Отель Grand Sherdor", "Grand Sherdor Hotel"],
    lat: 40.9996, lon: 71.64749, bearing: 335, size: [64.5, 35.16, 18.7],
    footprint: [-32.0, -14.2, 32.0, -14.2, 32.0, 17.3, 13.4, 17.3, -32.0, 16.1] },
];
const assetUrl = (name: string): string => urls[`../assets/station-square/${name}.glb`];

export const stationSquareModels: Record<string, ModelDef> = Object.fromEntries(assets.map(({ id, size: [w, d, height], footprint }) => [
  id, { w, d, solids: [], solidFootprints: [footprint], build() {},
    glb: { url: assetUrl(id), height, lod: [assetUrl(id + '_LOD1'), assetUrl(id + '_LOD2')] } } satisfies ModelDef,
]));

export const stationSquareSights: SightDef[] = assets.map(({ id, name, lat, lon, bearing }) => ({
  id, model: id, name,
  x: (lon - 71.6726) * metresEast,
  z: (40.9983 - lat) * 110540,
  rot: Math.PI - bearing * Math.PI / 180,
}));
