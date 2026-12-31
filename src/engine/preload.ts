// Brings in cars, people and trees before a 3D game opens, with the bar on the loading screen: only what the first minute
// cannot do without. Whatever makes it prettier follows while the game is already being played.
import { bootScreen } from '../shared/boot';
import { loadFolk, restOfFolk, setFolkQuality } from './folk';
import { packReady } from './pack';
import { loadCars, setTrafficLod } from './packcar';
import { fineSkies, loadSkies } from './sky';
import { fineSurfaces, loadSurfaces } from './surface';
import { fineTrees, loadTrees } from './trees';
import { pickQuality, roomy } from './world';

export interface Need {
  /** bodies that have to be there at the start */
  cars?: string[];
  /** further ones, the commonest first */
  later?: string[];
  /** the player's own car: the finest body, before anything else that follows */
  own?: string;
  people?: boolean; trees?: boolean; tip?: string;
  /** something else that has to be there first, such as the map of the city */
  also?: () => Promise<unknown>;
}

const few = (): boolean => pickQuality() === 'low';

/** The least a game can open with. Asked for twice, everything is still fetched once. */
function least(need: Need, step: (part: number, k: number) => void): Promise<unknown> {
  setTrafficLod(few() ? 'lo' : 'mid');
  setFolkQuality(pickQuality());
  return Promise.all([
    need.cars?.length ? loadCars(need.cars, 'lo', (k) => step(0, k)) : step(0, 1),
    need.people ? loadFolk(few(), (k) => step(1, k)) : step(1, 1),
    need.trees ? loadTrees().then(() => step(2, 1)) : step(2, 1),
    Promise.all([loadSurfaces(few()), loadSkies()]).then(() => step(3, 1)),
  ]);
}

/** One thing after the other, so that voices and sounds still get through. */
async function follow(need: Need, over: () => boolean): Promise<void> {
  const weak = few(), big = roomy(), street = [...new Set([...(need.cars ?? []), ...(need.later ?? [])])];
  if (need.own) await loadCars([need.own], 'hi');
  if (need.people) await restOfFolk(weak, big);
  if (over()) return;
  if (weak) { await loadCars((need.later ?? []).slice(0, 6), 'lo'); return; }
  await fineSkies();
  if (over()) return;
  // on a phone the small pictures of streets and leaves look the same, and only the commonest cars are worth a finer body.
  // Every megabyte counts here twice: the player pays for his mobile data and we for sending it
  if (!big) { await loadCars((need.later ?? []).slice(0, 9), 'lo'); if (!over()) await loadCars(street.filter((m) => m !== 'bus' && m !== 'ambulance').slice(0, 3), 'mid'); return; }
  await fineSurfaces();
  if (need.trees) await fineTrees();
  if (!over()) await loadCars(street, 'mid');
}

/** Begins to fetch what a game is going to need while the player is still making up his mind on another page. */
export async function early(need: Need): Promise<void> {
  if (!(await packReady())) return;
  await least(need, () => undefined);
  if (need.own) await loadCars([need.own], 'hi');
  if (need.people) await restOfFolk(few(), roomy());
}

/** Loads what a game needs, then calls `ready` (and waits a little for what it returns); the returned function gives up. */
export function preload(root: HTMLElement, need: Need, ready: () => void | Promise<unknown>): () => void {
  const boot = bootScreen(root, need.tip), part = [0, 0, 0, 0];
  let gone = false;
  void (async () => {
    const pack = await packReady();
    if (pack) await least(need, (i, k) => { part[i] = k; boot.set((part[0] * 0.24 + part[1] * 0.46 + part[2] * 0.1 + part[3] * 0.2) * 0.96); });
    await need.also?.();
    if (gone) return;
    boot.set(0.98);
    // let the bar be painted before the world is built
    await new Promise((r) => setTimeout(r, 30));
    if (gone) return;
    // the shaders are built behind the loading screen, not in the first seconds of driving
    await Promise.race([ready(), new Promise((r) => setTimeout(r, 6000))]);
    boot.done();
    if (pack && !gone) await follow(need, () => gone);
  })();
  return () => { gone = true; };
}
