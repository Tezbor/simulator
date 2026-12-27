// The cities one can play in. Each has a map of its own from OpenStreetMap (tools/map/build.py), loaded only when somebody
// goes there. 0,0 is the best known spot: the statue of Amir Temur in Tashkent, the Registan in Samarkand.
import type { Place } from '../../server/src/wire';
import type { ModelDef } from './landmarks';
import type { SightDef } from './sights';

export interface PlaceDef {
  id: Place;
  name: [string, string, string];
  /** the part where work begins: everything else is laid out round it */
  core: [number, number, number, number];
  /** roughly which district a point is in: straight lines, not the official boundaries */
  district(x: number, z: number): string;
  sights: SightDef[];
  models: Record<string, ModelDef>;
  /** the street without a name */
  street: string;
}
export const PLACE_NAME: Record<Place, [string, string, string]> = { toshkent: ['Toshkent', 'Ташкент', 'Tashkent'], samarqand: ['Samarqand', 'Самарканд', 'Samarkand'] };

/** What is loaded now. */
export let HERE: PlaceDef, MAPFILE = '';
/** The middle of the race track and the fields: south of the last street of every town (z, metres). */
export const OUT = 2800;

let last: Place | null = null;
export async function loadPlace(id: Place): Promise<void> {
  if (last === id) return;
  const [def, raw] = await (id === 'samarqand'
    ? Promise.all([import('./places/samarqand').then((m) => m.PLACE), import('./data/samarqand.json?raw').then((m) => m.default)])
    : Promise.all([import('./places/toshkent').then((m) => m.PLACE), import('./data/toshkent.json?raw').then((m) => m.default)]));
  HERE = def; MAPFILE = raw; last = id;
}
