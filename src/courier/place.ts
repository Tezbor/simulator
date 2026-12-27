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
export const PLACE_NAME: Record<Place, [string, string, string]> = { toshkent: ['Toshkent', 'Ташкент', 'Tashkent'], samarqand: ['Samarqand', 'Самарканд', 'Samarkand'],
  buxoro: ['Buxoro', 'Бухара', 'Bukhara'], namangan: ['Namangan', 'Наманган', 'Namangan'], andijon: ['Andijon', 'Андижан', 'Andijan'], fargona: ['Farg‘ona', 'Фергана', 'Fergana'] };

/** What is loaded now. */
export let HERE: PlaceDef, MAPFILE = '';
/** The middle of the race track and the fields: south of the last street of every town (z, metres). */
export const OUT = 2800;

type Files = () => [Promise<PlaceDef>, Promise<string>];
const FILES: Record<Place, Files> = {
  toshkent: () => [import('./places/toshkent').then((m) => m.PLACE), import('./data/toshkent.json?raw').then((m) => m.default)],
  samarqand: () => [import('./places/samarqand').then((m) => m.PLACE), import('./data/samarqand.json?raw').then((m) => m.default)],
  buxoro: () => [import('./places/buxoro').then((m) => m.PLACE), import('./data/buxoro.json?raw').then((m) => m.default)],
  namangan: () => [import('./places/namangan').then((m) => m.PLACE), import('./data/namangan.json?raw').then((m) => m.default)],
  andijon: () => [import('./places/andijon').then((m) => m.PLACE), import('./data/andijon.json?raw').then((m) => m.default)],
  fargona: () => [import('./places/fargona').then((m) => m.PLACE), import('./data/fargona.json?raw').then((m) => m.default)],
};
let last: Place | null = null;
export async function loadPlace(id: Place): Promise<void> {
  if (last === id) return;
  const [def, raw] = await Promise.all(FILES[id]());
  HERE = def; MAPFILE = raw; last = id;
}
