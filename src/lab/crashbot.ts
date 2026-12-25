/* eslint-disable @typescript-eslint/no-explicit-any */
// Development only: many short trips with the robot at the wheel, and a note of every hard contact with
// another car: how fast both were, how they stood to each other, and on which street or crossing.
//   const c = await import('/src/lab/crashbot.ts'); await c.crashes(30)
import { pilot } from './bot';
import { ready } from './streetbot';

/** Plays for `sec` seconds of real time. `from` picks other destinations. */
export async function crashes(sec = 30, from = 0): Promise<unknown> {
  await ready();
  const g = (window as any).__sim.g, city = g.city, hits: any[] = [], before: [number, number][] = [];
  g.frame = () => {};
  g.services.pullOver = () => {};
  g.gameOver = () => {};
  const where = (x: number, z: number, h: number): string => {
    const l = city.locate(x, z);
    if (l.node) return 'crossing ' + l.node.id + (l.node.signal ? ' with lights' : '');
    if (!l.seg) return 'off the road';
    const p = { x: 0, z: 0, tx: 0, tz: 0 };
    city.pose(l.seg, l.s, p);
    return `street ${l.seg.id} ${p.tx * Math.sin(h) + p.tz * Math.cos(h) > 0 ? 'a→b' : 'b→a'}${l.seg.r === 0 ? ' one way' : ''}, ${(l.lateral ?? 0).toFixed(1)} m from the middle`;
  };
  let km = 0, t = 0;
  g.crash = function (b: any, o: any) {
    const c = this.car;
    if (o && b.impact > 4) {
      const turn = Math.atan2(Math.sin(o.heading - c.heading), Math.cos(o.heading - c.heading));
      hits.push({
        t: Math.round(t), impact: +b.impact.toFixed(1), me: before[Math.max(0, before.length - 8)]?.[0], brake: before[Math.max(0, before.length - 8)]?.[1], him: Math.round(Math.hypot(o.vx, o.vz) * 3.6), angle: Math.round(turn * 57.3),
        ahead: +((o.x - c.x) * c.fx + (o.z - c.z) * c.fz).toFixed(1), left: +(-(o.x - c.x) * c.fz + (o.z - c.z) * c.fx).toFixed(1), mine: where(c.x, c.z, c.heading), his: where(o.x, o.z, o.heading), turning: o.turn?.move.kind,
      });
    }
    this.damage = 0;
  };
  const to = city.pois.filter((p: any) => p.type === 'depo' || p.type === 'shop'), start = performance.now(), late = () => performance.now() - start > sec * 1000;
  let trips = 0, arrived = 0;
  while (!late()) {
    const p = to[(trips * 7 + 3 + from) % to.length];
    trips++;
    g.jobs.setDetour({ x: p.x, z: p.z, front: p.front, label: 'test', r: 9 });
    pilot(g, 1);
    for (let i = 0; i < 30 * 150 && !late(); i++) {
      g.clock = 700; g.energy = 100; g.fuel = 1;
      before.push([Math.round(g.car.kmh), g.input.drive.brake]);
      if (before.length > 40) before.shift();
      km += (g.car.kmh / 3600) * (1 / 30); t += 1 / 30;
      g.step(1 / 30);
      if (i % 40 === 0) await new Promise((r) => setTimeout(r, 0));
      if (g.route && g.route.total < 14) { arrived++; break; }
    }
  }
  return { trips, arrived, km: +km.toFixed(1), minutes: Math.round(t / 60), kmh: +((km / t) * 3600).toFixed(1), n: hits.length, hits };
}
