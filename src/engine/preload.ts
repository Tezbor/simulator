// Brings in cars, people and trees before a 3D game opens, with the bar on the loading screen.
import { bootScreen } from '../shared/boot';
import { loadFolk, setFolkQuality } from './folk';
import { packReady } from './pack';
import { loadCars, setTrafficLod } from './packcar';
import { loadTrees } from './trees';
import { pickQuality } from './world';

export interface Need { cars?: string[]; /** finer bodies and further cars that may arrive while playing */ later?: string[]; people?: boolean; trees?: boolean; tip?: string }

/** Loads what a game needs, then calls `ready`; the returned function gives up. */
export function preload(root: HTMLElement, need: Need, ready: () => void): () => void {
  const boot = bootScreen(root, need.tip), q = pickQuality(), few = q === 'low', part = [0, 0, 0];
  let gone = false;
  const show = (): void => boot.set((part[0] * 0.45 + part[1] * 0.45 + part[2] * 0.1) * 0.96);
  setTrafficLod(few ? 'lo' : 'mid');
  setFolkQuality(q);
  void (async () => {
    const pack = await packReady();
    if (pack) await Promise.all([
      need.cars?.length ? loadCars(need.cars, 'lo', (k) => { part[0] = k; show(); }) : (part[0] = 1),
      need.people ? loadFolk(few, (k) => { part[1] = k; show(); }) : (part[1] = 1),
      need.trees ? loadTrees(few).then(() => { part[2] = 1; show(); }) : (part[2] = 1),
    ]);
    if (gone) return;
    boot.set(0.98);
    // let the bar be painted before the world is built
    await new Promise((r) => setTimeout(r, 30));
    if (gone) return;
    ready();
    boot.done();
    if (!pack) return;
    if (few) await loadCars((need.later ?? []).slice(0, 6), 'lo');
    else { await loadCars(need.cars ?? [], 'mid'); if (!gone) await loadCars(need.later ?? [], 'mid'); }
  })();
  return () => { gone = true; };
}
