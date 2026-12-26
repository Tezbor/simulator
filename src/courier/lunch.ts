// Noon at the teahouse: nobody stands in the queue because there is none. Get to the cook, then eat alone
// or call the room-mates, who are quick to come and slow to pay.
import { mulberry32 } from '../shared/dom';
import { som, t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { save } from '../shared/store';
import { toast } from '../shared/ui';
import { holdIn, randomLook } from '../engine/people';
import type { Actor } from '../life/actors';
import { LOOKS } from '../life/cast';
import { held } from '../life/held';
import type { Stage } from '../life/stage';
import { LUNCH } from './config';
import type { Game } from './game';
import { timing } from './minigames';

const PI = Math.PI;
/** how high one sits on the platform */
const UP = 0.54;

/** The cooks, the guests who already eat, and the crowd round the counter. */
function fill(s: Stage): { cook: Actor; crowd: Actor[] } {
  const cook = s.add('oshpaz', LOOKS.oshpaz, 0.05, -3.62, 0, 'stir');
  holdIn(cook.p, 'R', held('ladle'));
  cook.shot = [0.55, 1.98, -1.15, 0, 1.3, -3.62, 1.3];
  const plov = s.add('', { ...LOOKS.oshpaz, shirt: 0xe9e4d8, real: { years: 55, face: 23, wear: 'shirt', cut: 'bald', gear: ['doppi'] } }, -4.15, -4.15, 0.12, 'stir');
  holdIn(plov.p, 'R', held('ladle'));
  const grill = s.add('', { ...LOOKS.pm1, shirt: 0x7a2a2a, real: { years: 27, face: 5, wear: 'polo', cut: 'crop' } }, 4.2, -3.85, -0.2, 'stir');
  holdIn(grill.p, 'R', held('skewer'));
  const rnd = mulberry32(31);
  for (const [x, z, a] of [[3.05, -0.05, PI / 2], [4.85, 0.1, -PI / 2], [3.95, -0.72, 0]]) { const g = s.add('', randomLook(rnd), x, z, a, 'eat', UP); holdIn(g.p, 'R', held('spoon')); g.eye = { x: 3.95, z: 0.2, h: 1.0 }; }
  const at: [string, number, number, Actor['pose']][] = [['pm1', -0.95, -2.02, 'ask'], ['pm2', 0.02, -1.78, 'angry'], ['pf2', 0.92, -2.0, 'hips'], ['ota', 1.62, -2.75, 'ask'], ['aka', -1.62, -2.72, 'wave'], ['', -0.45, -1.32, 'idle'], ['', 0.55, -1.25, 'wave'], ['', 1.5, -1.62, 'ask'], ['', -1.5, -1.62, 'idle']];
  const crowd = at.map(([who, x, z, pose]) => {
    const a = s.add(who, who ? LOOKS[who] : randomLook(rnd), x, z, Math.atan2(-x, -3.6 - z), pose);
    // seen from behind the counter, as the cook sees them
    a.shot = [x * 0.25, 1.72, -3.75, x, 1.45, z, 1.25];
    a.eye = { x: 0, z: -3.6 };
    return a;
  });
  return { cook, crowd };
}

export async function lunch(g: Game): Promise<void> {
  const t0 = g.time;
  g.curtain(1.5);
  await g.wait(0.6);
  const s = g.openStage('choyxona'), { cook, crowd } = fill(s), look = g.me;
  let noise = 0;
  s.kit.moving.push((_t, dt) => { noise -= dt; if (noise <= 0) { noise = 1.1 + Math.random() * 1.6; if (Math.random() < 0.7) sfx.plates(); else sfx.sizzle(1.6); } });
  const me = s.add('me', look, 1.9, 3.1, PI);
  me.eye = { x: 0, z: -3 };
  void me.walk({ x: 0.5, z: 0.35 }, 1.3);
  await s.wait(1.1);
  await s.hold('l.1');
  if (s.gone) return;
  s.cut(-2.6, 2.5, 0.9, 0.2, 1.05, -2.7, 1.05);
  await s.hold('l.c1');
  await s.say('l.k1', 'l.k2', 'l.k3', 'l.k4', 'l.k5');
  me.shot = [-0.35, 1.72, -1.05, me.x, 1.55, me.z, 1.2];
  await s.say('l.2', 'l.c2');
  const r = await s.pick('l.a1', 'l.b1', 'l.d1');
  if (r === 2) {
    // everybody runs for the grill
    s.cut(-1.2, 2.6, 2.4, 1.6, 0.9, -2.4, 1);
    crowd.forEach((a, i) => { a.pose = 'idle'; a.eye = { x: 4.35, z: -3.2 }; void s.wait(0.1 + i * 0.09).then(() => a.walk({ x: 3.3 + (i % 5) * 0.52, z: -2.35 + Math.floor(i / 5) * 0.6 }, 3.4)).then(() => { a.face(4.35, -3.2); a.pose = i % 2 ? 'ask' : 'wave'; }); });
    await s.wait(1.7);
  }
  s.talk.hide();
  s.whole();
  const q = r === 2 ? 1 : await timing(g, t('c.lu.push.title'), t('c.lu.push'), t('c.lu.push.btn'), 'push');
  if (s.gone) return;
  const near = { x: 0.32, z: -2.32 };
  if (r !== 2) for (const a of crowd) if (Math.hypot(a.x - near.x, a.z - near.z) < 0.75) void a.walk({ x: a.x + Math.sign(a.x - 0.3 || 1) * 0.5, z: a.z + 0.1 }, 1.4).then(() => a.face(0, -3.6));
  await me.walk(near, 1.8);
  me.shot = null;
  me.face(cook.x, cook.z);
  cook.pose = 'give'; holdIn(cook.p, 'R', held('bowl'));
  await s.say(['l.a2', 'l.b2', 'l.d2'][r]);
  cook.pose = 'stir'; holdIn(cook.p, 'R', held('ladle'));
  holdIn(me.p, 'R', held('bowl')); me.pose = 'give';
  sfx.ok();
  // a polite word and a good elbow both make the bowl bigger
  const big = r === 0 || q > 0.75;
  if (big) toast(t('c.lu.big'), 'good', 3000);
  s.two('me', 'oshpaz', -1, 0.8);
  await s.wait(0.9);
  await me.walk([{ x: -0.6, z: -0.9 }, { x: -1.9, z: 0.7 }], 1.6, 'give');
  if (s.gone) return;
  s.cut(-0.2, 1.75, 2.1, me.x, 1.35, me.z, 1.15);
  me.face(-0.2, 2.1);
  const friends = !g.hasty && (await s.talk.choose([t('c.lu.friends'), t('c.lu.alone')])) === 0 && !g.hasty;
  if (friends) {
    me.pose = 'phone'; holdIn(me.p, 'R', held('call'));
    me.shot = [-0.2, 1.7, 1.9, me.x, 1.5, me.z, 1.5];
    s.talk.hide();
    sfx.ring();
    await s.wait(1.3);
    await s.say('l.f1', 'l.f2', 'l.f3', 'l.f4');
    s.talk.hide();
    g.curtain(1.9);
    await s.wait(0.8);
  } else { g.curtain(1.5); await s.wait(0.6); }
  if (s.gone) return;
  holdIn(me.p, 'R', held('spoon'));
  // on the platform on the left, round the dish
  const seat = (a: Actor, x: number, z: number, h: number): void => { a.x = x; a.z = z; a.heading = h; a.lift = UP; a.pose = 'eat'; a.face(-3.75, 0.2, true); a.eye = null; void h; };
  const mates: Actor[] = [];
  seat(me, -4.62, 0.12, PI / 2);
  me.shot = [-2.9, 1.75, 1.35, -4.62, 1.3, 0.12, 1.2];
  if (friends) {
    for (const [who, x, z, shot] of [['bek', -2.9, 0.12, [-4.75, 1.72, 1.35, -2.9, 1.3, 0.12, 1.2]], ['doston', -4.15, -0.72, [-3.75, 1.7, 1.7, -4.15, 1.3, -0.72, 1.3]], ['otash', -3.3, -0.72, [-3.75, 1.7, 1.7, -3.3, 1.3, -0.72, 1.3]]] as [string, number, number, Actor['shot']][]) {
      const a = s.add(who, LOOKS[who], x, z, 0);
      seat(a, x, z, 0); a.shot = shot; holdIn(a.p, 'R', held('spoon')); mates.push(a);
    }
    s.cut(-3.7, 2.35, 3.3, -3.75, 0.95, -0.2, 1.1);
    await s.wait(1.6);
    await s.say('l.e1', 'l.e2', 'l.e3', 'l.e4');
    s.talk.hide();
    s.cut(-1.6, 2.3, 2.6, -3.75, 0.95, -0.1, 1.05);
    await s.wait(2.2);
    // the bill: everybody reaches for it, nobody is quick enough
    void cook.walk([{ x: -1.6, z: -3.5 }, { x: -1.75, z: -0.4 }, { x: -2.05, z: 1.0 }], 2.4).then(() => cook.face(-3.75, 0.1));
    cook.pose = 'hips'; holdIn(cook.p, 'R', null);
    cook.shot = [-4.0, 1.95, -0.3, -2.05, 1.5, 1.0, 1.15];
    await s.wait(1.4);
    for (const a of mates) a.pose = 'floor';
    me.pose = 'floor';
    await s.say('l.p1', 'l.p2', 'l.p3', 'l.p4', 'l.p5');
  } else {
    s.cut(-3.5, 2.0, 2.6, -4.3, 1.1, 0, 1.2);
    await s.wait(3.4);
  }
  if (s.gone) return;
  s.talk.hide();
  let guest = 0;
  if (g.calls.table) {
    g.calls.table = false;
    if ((await g.calls.line.call('s5')).ok && !s.gone) {
      // "Which one? I'm coming!" — and here he is
      const so = s.add('sodiq', LOOKS.sodiq, 1.6, 4.6, PI);
      me.pose = 'eat'; holdIn(me.p, 'R', held('spoon'));
      s.cut(-4.9, 2.1, -1.6, -2.4, 1.25, 1.9, 0.95);
      toast(t('c.lu.sodiq'), 'info', 4200);
      await so.walk([{ x: 0.2, z: 2.6 }, { x: -2.35, z: 1.45 }], 3.1);
      if (s.gone) return;
      so.face(-3.75, 0.2); so.pose = 'cheer'; sfx.plates();
      await s.wait(1.6);
      guest = LUNCH.lagmon;
    }
    if (s.gone) return;
  }
  g.curtain(1.5);
  await s.wait(0.6);
  g.closeStage();
  const cost = (friends ? LUNCH.plov : LUNCH.lagmon) + guest;
  g.pay(-cost, 'food');
  g.rest(big ? 100 : 80);
  if (friends) g.kind();
  g.addTime(35);
  g.jobs.give(g.time - t0);
  g.refreshHud();
  toast(`${t('c.lu.done')} · ${som(cost)}`, 'good', 3200);
}
