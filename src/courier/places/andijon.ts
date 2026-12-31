// Andijan, the town of Babur and of the car factory: the Jome complex and the bazaar to the north, the theatre and the park of
// Navoi in the middle. Positions from OpenStreetMap.
import { bazaar, college, statue, tower, veranda } from '../old';
import { PLACE_NAME, type PlaceDef } from '../place';

const E = Math.PI / 2;
export const PLACE: PlaceDef = {
  id: 'andijon', name: PLACE_NAME.andijon, core: [-1350, 1400, -1100, 1050], street: 'Bobur shoh ko‘chasi',
  district(x, z) {
    if (z < -420) return x > 700 ? 'Bog‘ishamol' : 'Eski shahar';
    if (x < -850) return 'Texnika instituti';
    if (x > 600) return 'Navoiy bog‘i';
    return z > 560 ? 'Yangi bozor' : 'Bobur maydoni';
  },
  models: {
    jome: college({ w: 118, d: 44, wing: 10, gate: [9, 24], minaret: 18, domes: [[-38, 5.6, 0x3fb7c9], [38, 5.6, 0x3fb7c9]] }),
    masjid: veranda({ w: 76, d: 40, h: 10, domes: 1 }), minora: tower(3, 29), bozor: bazaar(126, 96, 15), bobur: statue(),
    devona: veranda({ w: 66, d: 62, h: 9, domes: 3, minaret: 26 }),
  },
  sights: [
    { id: 'bobur', model: 'bobur', name: ['Bobur haykali', 'Памятник Бабуру', 'Babur Monument'], x: 0, z: 0, vz: 90, rot: 0 },
    { id: 'jome', model: 'jome', name: ['Jome madrasasi', 'Медресе Джами', 'Jome Madrasa'], x: 158, z: -668, vx: -90, rot: -E },
    { id: 'masjid', model: 'masjid', name: ['Jome masjidi', 'Мечеть Джами', 'Jome Mosque'], x: -4, z: -700, vx: 90, rot: E },
    { id: 'minora', model: 'minora', name: ['Jome minorasi', 'Минарет Джами', 'Jome Minaret'], x: 52, z: -650, vz: 90, rot: 0 },
    { id: 'bozor', model: 'bozor', name: ['Eski shahar bozori', 'Базар старого города', 'The old town bazaar'], x: 44, z: -476, vx: -110, rot: 0 },
    { id: 'devona', model: 'devona', name: ['Devonaboy masjidi', 'Мечеть Девонабой', 'Devonaboy Mosque'], x: -302, z: -666, vz: 100, rot: 0 },
    { id: 'teatr', name: ['Drama teatri', 'Театр драмы', 'Drama Theatre'], x: 313, z: -75, rot: 0 },
    { id: 'navoiy', name: ['Navoiy bog‘i', 'Парк Навои', 'Navoi Park'], x: 893, z: -310, rot: 0 },
  ],
};
