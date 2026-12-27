// Bukhara: the Kalyan minaret in the middle, the citadel and Bolo Hauz to the west, the tomb of the Samanids in its park, and
// Chor Minor to the east. Positions from OpenStreetMap.
import { college, cube, fortress, four, tower, veranda } from '../old';
import { PLACE_NAME, type PlaceDef } from '../place';

const E = Math.PI / 2, N = Math.PI;
export const PLACE: PlaceDef = {
  id: 'buxoro', name: PLACE_NAME.buxoro, core: [-1500, 1450, -1050, 1250], street: 'Eski shahar ko‘chasi',
  district(x, z) {
    if (x < -900) return 'Somoniylar bog‘i';
    if (z > 700) return z > 1300 ? 'G‘ijduvon ko‘chasi' : 'Salloxxona';
    if (z < -600) return 'Sitorabonu';
    if (x > 650) return 'Chor Minor';
    return x < -200 ? 'Ark' : z > 200 ? 'Labi Hovuz' : 'Poyi Kalon';
  },
  models: {
    masjid: college({ w: 88, d: 122, wing: 10, gate: [12, 30], minaret: 0, domes: [], hall: { r: 10, col: 0x3fb7c9 } }),
    kalon: tower(4.6, 42),
    miri: college({ w: 62, d: 72, wing: 11, gate: [10, 27], minaret: 0, domes: [[-19, 6.6, 0x3fb7c9], [19, 6.6, 0x3fb7c9]] }),
    ulugbek: college({ w: 46, d: 50, wing: 9, gate: [8, 20], minaret: 0, domes: [] }),
    ark: fortress(150, 150, 16),
    bolo: veranda({ w: 46, d: 64, h: 12, minaret: 17, pool: true }),
    chor: four(),
    somoniy: cube(),
    abdulla: college({ w: 66, d: 80, wing: 9, gate: [9, 23], minaret: 0, domes: [[0, 6, 0x3fb7c9]] }),
  },
  sights: [
    { id: 'kalon', model: 'kalon', name: ['Minorai Kalon', 'Минарет Калян', 'Kalyan Minaret'], x: 3, z: 16, vz: 110, rot: 0 },
    { id: 'masjid', model: 'masjid', name: ['Masjidi Kalon', 'Мечеть Калян', 'Kalyan Mosque'], x: -76, z: -12, vx: 120, rot: E },
    { id: 'miri', model: 'miri', name: ['Mir Arab madrasasi', 'Медресе Мири-Араб', 'Mir-i-Arab Madrasa'], x: 66, z: -26, vx: -110, rot: -E },
    { id: 'ulugbek', model: 'ulugbek', name: ['Ulug‘bek madrasasi', 'Медресе Улугбека', 'Ulugh Beg Madrasa'], x: 214, z: -101, vz: 90, rot: 0 },
    { id: 'ark', model: 'ark', name: ['Buxoro arki', 'Крепость Арк', 'The Ark of Bukhara'], x: -400, z: -205, vx: -140, rot: -E },
    { id: 'bolo', model: 'bolo', name: ['Bolo Hovuz masjidi', 'Мечеть Боло-Хауз', 'Bolo Hauz Mosque'], x: -640, z: -212, vx: 110, rot: E },
    { id: 'labi', name: ['Labi Hovuz', 'Ляби-Хауз', 'Lyabi Hauz'], x: 449, z: 297, rot: 0 },
    { id: 'chor', model: 'chor', name: ['Chor Minor', 'Чор-Минор', 'Chor Minor'], x: 1059, z: 105, vz: 70, rot: 0 },
    { id: 'somoniy', model: 'somoniy', name: ['Somoniylar maqbarasi', 'Мавзолей Саманидов', 'Samanid Mausoleum'], x: -1232, z: -132, vx: 90, rot: E },
    { id: 'abdulla', model: 'abdulla', name: ['Abdullaxon madrasasi', 'Медресе Абдуллахана', 'Abdullakhan Madrasa'], x: -865, z: 111, vz: -100, rot: N },
    { id: 'bozor', name: ['Markaziy bozor', 'Центральный базар', 'The central bazaar'], x: -1150, z: -439, rot: 0 },
  ],
};
