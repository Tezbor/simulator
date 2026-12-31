// The old address of the long-distance driver (#/fura): the work begins at the depot in the town now (courier/freight.ts).
import { carry } from './loads';

export function mount(): () => void {
  carry.start = true;
  location.replace('#/kuryer');
  return () => undefined;
}
