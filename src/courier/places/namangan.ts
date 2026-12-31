// Namangan, the town of flowers: the Bobur park in the middle, the Chorsu bazaar and the old college to the north-east.
// Positions from OpenStreetMap.
import { bazaar, college, statue, tomb, veranda } from '../old';
import { PLACE_NAME, type PlaceDef } from '../place';

const N = Math.PI, E = N / 2;
export const PLACE: PlaceDef = {
  id: 'namangan', name: PLACE_NAME.namangan, core: [-1350, 1400, -1100, 1050], street: 'Gullar ko‘chasi',
  district(x, z) {
    if (z < -900) return 'Oxunboboyev';
    if (x > 380) return z < 0 ? 'Chorsu' : 'Labbaytog‘a';
    if (x < -800) return 'Davlatobod';
    return z > 560 ? 'Sardoba' : 'Bobur bog‘i';
  },
  models: {
    qirgiz: college({ w: 50, d: 52, wing: 8, gate: [9, 21], minaret: 15, domes: [[-14, 4.6, 0x3fb7c9], [14, 4.6, 0x3fb7c9]] }),
    chorsu: bazaar(120, 84, 15), sardoba: bazaar(110, 78, 12), bobur: statue(),
    oxund: veranda({ w: 58, d: 56, h: 9, domes: 3, minaret: 24 }), amin: tomb({ w: 34, d: 42, r: 6, h: 9, dome: 8, gate: 9 }),
  },
  sights: [
    { id: 'bobur', model: 'bobur', name: ['Bobur bog‘i', 'Парк Бабура', 'Babur Park'], x: -52, z: 166, vz: 90, rot: 0 },
    { id: 'chorsu', model: 'chorsu', name: ['Chorsu bozori', 'Базар Чорсу', 'Chorsu Bazaar'], x: 583, z: -312, vx: 120, rot: 0 },
    { id: 'qirgiz', model: 'qirgiz', name: ['Mulla Qirg‘iz madrasasi', 'Медресе Муллы Киргиза', 'Mulla Kyrgyz Madrasa'], x: 716, z: -472, vz: 90, rot: 0 },
    { id: 'navoiy', name: ['Alisher Navoiy teatri', 'Театр имени Навои', 'Navoi Theatre'], x: 318, z: -274, rot: 0 },
    { id: 'oxund', model: 'oxund', name: ['Mulla Bozor Oxund masjidi', 'Мечеть Муллы Базара Ахунда', 'Mulla Bozor Okhund Mosque'], x: 186, z: -1435, vx: 80, rot: 0 },
    { id: 'amin', model: 'amin', name: ['Xo‘ja Amin maqbarasi', 'Мавзолей Ходжи Амина', 'Khoja Amin Mausoleum'], x: 990, z: -91, vx: -80, rot: -E },
    { id: 'sardoba', model: 'sardoba', name: ['Sardoba bozori', 'Базар Сардоба', 'Sardoba Bazaar'], x: -513, z: 713, vz: -100, rot: N },
    { id: 'bolalar', name: ['Kichkintoylar bog‘i', 'Детский парк', 'The children’s park'], x: -1283, z: -280, rot: 0 },
  ],
};
