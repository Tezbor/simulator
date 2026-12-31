// What the city needs before it opens, and what may follow. The page where the player chooses how to play asks for it as well.
import { FIRST_CARS, MORE_CARS } from '../engine/cars';
import type { Need } from '../engine/preload';
import type { Place } from '../../server/src/wire';
import { carById } from './config';
import { loadPlace } from './place';

/** `car` is the one he drives, by its id in the garage. */
export function cityNeed(car: string, at: Place = 'toshkent'): Need & { own: string } {
  const own = carById(car).model ?? 'spark';
  return { own, cars: [...new Set([own, ...FIRST_CARS])], later: MORE_CARS, people: true, trees: true, also: () => loadPlace(at) };
}
