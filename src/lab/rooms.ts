// Development only: looks at the rooms. ?set=shared … choyxona, cam=x,y,z,tx,ty,tz, who=1 puts people in, t=seconds
import '../styles/base.css';
import { loadFolk } from '../engine/folk';
import { packReady } from '../engine/pack';
import { loadTrees } from '../engine/trees';
import { World } from '../engine/world';
import { COURIER_LOOK, randomLook } from '../engine/people';
import { mulberry32 } from '../shared/dom';
import { ROOMS, type SetId } from '../life/rooms';
import { Stage } from '../life/stage';

const q = new URLSearchParams(location.search), app = document.getElementById('app')!;
await packReady();
await Promise.all([loadFolk(false), loadTrees(false)]);
const w = new World(app, 'high');
w.setTime(12 * 60 + 30);
await new Promise((r) => setTimeout(r, 1200));
const open = (id: SetId): Stage => {
  const t0 = performance.now(), s = new Stage({ renderer: w.renderer, few: false, el: app, sky: w.real }, ROOMS[id]);
  if (q.get('who')) { s.add('me', COURIER_LOOK, 0, 0.7, Math.PI); const r = mulberry32(4); s.add('a', randomLook(r), 0.9, 0.2, -1); }
  (window as unknown as Record<string, unknown>).__stage = s;
  const step = Number(q.get('t') ?? 1);
  for (let i = 0; i < step * 30; i++) s.update(1 / 30);
  const cam = q.get('cam')?.split(',').map(Number);
  if (cam) { s.cut(cam[0], cam[1], cam[2], cam[3], cam[4], cam[5], cam[6] ?? 1); s.update(1 / 30); }
  w.render(); s.render(); s.render();
  document.title = `${id} ${Math.round(performance.now() - t0)} ms, ${w.renderer.info.render.calls} calls, ${w.renderer.info.render.triangles} tris`;
  return s;
};
let now = open((q.get('set') ?? 'shared') as SetId);
(window as unknown as Record<string, unknown>).__open = (id: SetId, cam?: string) => { now.close(w.scene); if (cam) q.set('cam', cam); else q.delete('cam'); now = open(id); return document.title; };
