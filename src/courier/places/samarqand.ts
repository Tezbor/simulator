// Samarkand: the Registan in the middle, the tomb of Amir Temur to the south-west, Bibi-Khanym, the bazaar and Shahi Zinda to
// the north-east, and the streets of the Russian town to the west. Positions from OpenStreetMap.
import { college, square, street, tomb } from '../old';
import { PLACE_NAME, type PlaceDef } from '../place';

const E = Math.PI / 2, N = Math.PI;
export const PLACE: PlaceDef = {
  id: 'samarqand', name: PLACE_NAME.samarqand, core: [-1500, 1300, -1000, 1050], street: 'Eski shahar ko‘chasi',
  district(x, z) {
    if (z < -560 && x > -100) return 'Siyob';
    if (x < -1250) return 'Universitet xiyoboni';
    if (x < -300 && z > 330) return 'Go‘ri Amir';
    if (z > 620) return 'Xo‘ja Ahror';
    return x < -650 ? 'Bog‘ishamol' : 'Registon';
  },
  models: {
    ulugbek: college({ w: 62, d: 78, wing: 11, gate: [12, 34], minaret: 33, domes: [] }),
    sherdor: college({ w: 66, d: 70, wing: 12, gate: [12, 33], minaret: 31, domes: [[-19, 6.4, 0x3fb7c9], [19, 6.4, 0x3fb7c9]] }),
    tilla: college({ w: 104, d: 70, wing: 12, gate: [11, 30], minaret: 0, domes: [[-36, 8.4, 0x3fb7c9]] }),
    registon: square(74, 116),
    guri: tomb({ w: 52, d: 66, r: 9, h: 14, dome: 14, gate: 12, minarets: 26 }),
    bibi: college({ w: 92, d: 126, wing: 10, gate: [16, 38], minaret: 44, domes: [], hall: { r: 13, col: 0x3fb7c9 } }),
    shoh: street(44, 124, 9),
    ruhobod: tomb({ w: 30, d: 38, r: 6, h: 9, dome: 7, gate: 7 }),
  },
  sights: [
    { id: 'ulugbek', model: 'ulugbek', name: ['Ulug‘bek madrasasi (Registon)', 'Медресе Улугбека (Регистан)', 'Ulugh Beg Madrasa (Registan)'], x: -82, z: 4, vz: 130, rot: E },
    { id: 'sherdor', model: 'sherdor', name: ['Sherdor madrasasi (Registon)', 'Медресе Шердор (Регистан)', 'Sher-Dor Madrasa (Registan)'], x: 66, z: -20, vz: 130, rot: -E },
    { id: 'tilla', model: 'tilla', name: ['Tillakori madrasasi (Registon)', 'Медресе Тилля-Кари (Регистан)', 'Tilya-Kori Madrasa (Registan)'], x: -8, z: -84, vz: 230, rot: 0 },
    { id: 'registon', model: 'registon', name: ['Registon maydoni', 'Площадь Регистан', 'Registan Square'], x: -6, z: 10, vz: 130, rot: 0 },
    { id: 'guri', model: 'guri', name: ['Go‘ri Amir maqbarasi', 'Мавзолей Гур-Эмир', 'Gur-e-Amir Mausoleum'], x: -573, z: 674, vz: -120, rot: N },
    { id: 'bibi', model: 'bibi', name: ['Bibixonim masjidi', 'Мечеть Биби-Ханым', 'Bibi-Khanym Mosque'], x: 352, z: -664, vx: 130, vz: 20, rot: E },
    { id: 'shoh', model: 'shoh', name: ['Shohi Zinda', 'Шахи-Зинда', 'Shah-i-Zinda'], x: 1046, z: -850, vz: 90, rot: 0 },
    { id: 'ruhobod', model: 'ruhobod', name: ['Ruhobod maqbarasi', 'Мавзолей Рухабад', 'Ruhabad Mausoleum'], x: -652, z: 430, rot: N },
    { id: 'theatre', name: ['Samarqand teatri', 'Самаркандский театр', 'Samarkand Theatre'], x: -766, z: 221, rot: 0 },
    { id: 'siyob', name: ['Siyob bozori', 'Сиабский базар', 'Siyob Bazaar'], x: 405, z: -894, rot: 0 },
  ],
};
