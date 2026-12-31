// Fergana, the green town: plane trees, the park of al-Farghani with the old fortress, the bazaar to the north-east.
// Positions from OpenStreetMap.
import { bazaar, statue } from '../old';
import { PLACE_NAME, type PlaceDef } from '../place';

export const PLACE: PlaceDef = {
  id: 'fargona', name: PLACE_NAME.fargona, core: [-1400, 1350, -1100, 1100], street: 'Chinorlar ko‘chasi',
  district(x, z) {
    if (z < -950) return 'Yangi Chek';
    if (x > 230 && z < -380) return 'Markaziy bozor';
    if (x < -950) return 'Yormozor';
    if (z > 700) return 'Kirgili';
    return x > 550 ? 'Mustaqillik' : 'Al-Farg‘oniy bog‘i';
  },
  models: { fargoniy: statue(), bozor: bazaar(130, 92, 15) },
  sights: [
    { id: 'fargoniy', model: 'fargoniy', name: ['Al-Farg‘oniy haykali', 'Памятник аль-Фергани', 'Al-Farghani Monument'], x: -65, z: -613, vz: 90, rot: 0 },
    { id: 'hokim', name: ['General-gubernator uyi', 'Дом губернатора', 'The Governor’s House'], x: -256, z: -238, rot: 0 },
    { id: 'amfi', name: ['Amfiteatr', 'Амфитеатр', 'The amphitheatre'], x: -83, z: -164, rot: 0 },
    { id: 'bozor', model: 'bozor', name: ['Markaziy bozor', 'Центральный базар', 'The central bazaar'], x: 336, z: -720, vz: 110, rot: 0 },
    { id: 'muzey', name: ['O‘lkashunoslik muzeyi', 'Краеведческий музей', 'Museum of Local History'], x: -93, z: -759, rot: 0 },
    { id: 'stadion', name: ['Universitet stadioni', 'Стадион университета', 'University Stadium'], x: -511, z: -257, rot: 0 },
    { id: 'samolyot', name: ['Samolyot yodgorligi', 'Памятник-самолёт', 'The aeroplane monument'], x: -1265, z: 307, rot: 0 },
  ],
};
