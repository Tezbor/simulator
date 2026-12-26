// Development only: the player's car at growing damage, from behind and from the front, and after many light knocks.
/* eslint-disable @typescript-eslint/no-explicit-any */
import * as f from './film';
import { save } from '../shared/store';

export async function dents(name: string, list = [12, 30, 50, 75, 97]): Promise<unknown> {
  const g = (window as any).__g, c = g.car, w = g.world, ms: string[] = [];
  f.wide(420);
  const look = (what: string, back: number, side: number): void => f.snap(what, () => {
    const cam = w.camera;
    cam.position.set(c.x - c.fx * back + c.fz * side, c.y + 1.7, c.z - c.fz * back - c.fx * side);
    cam.lookAt(c.x, c.y + 0.75, c.z); cam.fov = 42; cam.updateProjectionMatrix(); w.focus.set(c.x, 0, c.z); w.render();
  });
  for (const d of list) {
    save().courier.damage = g.damage = d;
    const t = performance.now(); g.wear(); ms.push((performance.now() - t).toFixed(1));
    look(d + '% behind', 4.6, 1.6); look(d + '% front', -4.6, -2);
  }
  // a police car taps his bumper forty times
  save().courier.damage = g.damage = 18; g.carMesh.mend?.();
  for (let i = 0; i < 40; i++) g.carMesh.dent((i % 5) * 0.3 - 0.6, 0.5, -c.spec.len / 2, 0, 1, 0.35 + (i % 3) * 0.1, g.ruin());
  look('40 taps at 18%', 4.6, 1.6); look('the same, side', 3, 3.4);
  await f.send(name, 4);
  return ms;
}
