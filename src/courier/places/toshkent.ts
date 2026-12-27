import { LANDMARKS } from '../landmarks';
import { SIGHTS } from '../sights';
import { PLACE_NAME, type PlaceDef } from '../place';

export const PLACE: PlaceDef = {
  id: 'toshkent', name: PLACE_NAME.toshkent, core: [-1700, 1340, -1100, 1270], sights: SIGHTS, models: LANDMARKS, street: 'Markaziy ko‘cha',
  district(x, z) {
    if (x < -2350) return z < -900 ? 'Chorsu' : z < 420 ? 'Shayxontohur' : 'Chilonzor';
    if (x < -600) return z < 330 ? 'Shayxontohur' : 'Yakkasaroy';
    if (z < -90) return x < 420 ? 'Yunusobod' : 'Mirzo Ulug‘bek';
    if (x > 520 && z < 330) return 'Mirzo Ulug‘bek';
    return x > 760 && z > 640 ? 'Yashnobod' : 'Mirobod';
  },
};
