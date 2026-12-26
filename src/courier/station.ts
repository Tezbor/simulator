// The police station. Nobody is locked up here for long: there is a captain with tea and without sugar, a courier with
// an explanation, and somebody's mother-in-law who is waiting for a parcel.
import { som, t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { persist, save } from '../shared/store';
import { toast } from '../shared/ui';
import { holdIn, randomLook } from '../engine/people';
import { SEAT } from '../life/actors';
import { LOOKS } from '../life/cast';
import { held } from '../life/held';
import type { Stage } from '../life/stage';
import { FINES, RELIABILITY } from './config';
import type { Game } from './game';
import { draw, play, SAYYOH, STATION } from './skits';

const PI = Math.PI;
const ELDER = randomLook(() => 0.3, { female: true, age: 'elder' });
const round1k = (n: number): number => Math.round(n / 1000) * 1000;

export class Station {
  /** seconds until they come for him: three reports in one day are enough */
  due = 0;

  constructor(private g: Game) {}

  update(dt: number): void {
    const g = this.g;
    if (this.due <= 0 || g.blocking || (g.mode !== 'drive' && g.mode !== 'foot') || g.services.busy() || g.jobs.busy()) return;
    this.due -= dt;
    if (this.due <= 0) void this.take(Station.examFee, true);
  }
  clear(): void { this.due = 0; }

  /** After a chase that got out of hand, or (`exam`) after the third report of the day. */
  async take(fine: number, exam = false): Promise<void> {
    const g = this.g, w = g.wreck;
    if (w.away) return;
    w.away = true;
    const ok = w.guard(), s = save().courier, been = s.station++;
    persist();
    if (g.foot.active) g.foot.hold(true); else { g.car.v = 0; g.setMode('scene'); }
    g.hud.show('scene');
    g.hud.setAlert(null); g.hud.setHint(null); g.hud.setStars(0, false);
    sfx.whistle();
    await g.wait(0.7);
    if (!ok()) return;
    g.curtain(4.2, t('c.st.title'), t(exam ? 'c.st.laterExam' : 'c.st.later'));
    await g.wait(1.25);
    if (!ok()) return;
    g.services.clear(); g.brawl.clear(); g.mouth.clear();
    g.foot.hold(false); g.foot.leave(true);
    const st = g.openStage('police'), k = exam ? await this.exam(st, been) : await this.talk(st, been);
    if (!ok() || st.gone) return;
    st.talk.hide();
    g.curtain(3.4);
    await st.wait(0.95);
    if (!ok()) return;
    w.settle(exam ? (k < 1 ? 45 : 110) : 90, 55);
    g.rest(18);
    g.strikes = 0;
    const sum = round1k(fine * k);
    if (sum) g.pay(-sum, 'fines', true);
    g.reliability(RELIABILITY.violation);
    g.refreshHud();
    await g.wait(1.2);
    if (!ok()) return;
    toast(t(exam && k !== 1 ? (k < 1 ? 'c.st.passed' : 'c.st.failed') : 'c.st.out', som(sum)), k < 1 ? 'good' : 'bad', 5200);
    void g.calls.flood('y1');
  }

  /** The people of the station, and the one on the hard chair. */
  private fill(st: Stage, been: number): void {
    const cap = st.add('kapitan', LOOKS.kapitan, 0, -1.68, 0, 'sit', SEAT), ser = st.add('mirshab', LOOKS.mirshab, -2.3, -0.75, 0.75, 'idle'), cop = st.add('police', LOOKS.ypx, 2.75, 0.5, -1.9, 'hips'), me = st.add('me', this.g.me, 0.05, 0.62, PI, 'sit', SEAT);
    holdIn(ser.p, 'R', held('bowl'));
    for (const a of [ser, cop, cap]) a.eye = { x: me.x, z: me.z, h: 1.25 };
    me.eye = { x: cap.x, z: cap.z, h: 1.3 };
    cap.shot = [0.62, 1.52, 0.98, 0, 1.2, -1.68, 1.25];
    me.shot = [-0.75, 1.5, -1.95, 0.05, 1.12, 0.62, 1.2];
    cop.shot = [0.9, 1.6, -0.6, 2.75, 1.5, 0.5, 1.1];
    ser.shot = [-0.5, 1.6, 0.6, -2.3, 1.5, -0.75, 1.1];
    // on the second visit there is a mug with his name on it
    st.kit.root.getObjectByName('mug')!.visible = been > 0;
    st.settle();
  }

  /** Round one: why. Round two: what now. Then the telephone. Returns by how much the fine is multiplied. */
  private async talk(st: Stage, been: number): Promise<number> {
    this.fill(st, been);
    // the first visit is always the same one; after that a different story every time
    const id = been ? draw('station', ['a', 'b', ...STATION.map((x) => x.id)]) : 'a', skit = STATION.find((x) => x.id === id);
    if (skit) {
      const q = skit.guest;
      if (q) {
        const a = st.add(q.who, q.who === 'sayyoh' ? SAYYOH : LOOKS[q.who] ?? ELDER, 1.55, 0.35, PI * 0.82, q.pose ?? 'idle');
        if (q.hold) holdIn(a.p, 'R', held(q.hold));
        a.eye = { x: 0, z: -1.68, h: 1.25 };
        a.shot = [-0.15, 1.6, -1.15, 1.55, 1.4, 0.35, 1.1];
      }
      await st.wait(1.7);
      const got = await play(skit.bits, {
        say: (x) => st.say(x), pick: (...x) => st.pick(...x), wait: (s) => st.wait(s), gone: () => st.gone,
        act: (who, pose, hold) => { const a = st.cast[who]; if (!a) return; if (pose) a.pose = pose; if (hold !== undefined) holdIn(a.p, 'R', hold && held(hold)); },
      });
      if (got.rest) this.g.rest(got.rest);
      if (got.kind) this.g.kind();
      return got.k ?? 0.8;
    }
    let k = 1;
    await st.wait(2.1);
    await st.say(been === 0 ? 'b.o1' : been % 2 ? 'b.o2' : 'b.o3');
    const a = await st.pick('b.a1', 'b.b1', 'b.c1');
    k *= [1, 0.85, 1.15][a];
    await st.say(['b.a2', 'b.b2', 'b.c2'][a]);
    if (a === 0) { this.laugh(st); await st.wait(0.7); }
    await st.say('b.q2');
    const b = await st.pick('b.d1', 'b.e1', 'b.f1');
    k *= [0.95, 0.8, 1][b];
    if (b === 2) await st.say('b.f2', 'b.f3', 'b.f4'); else await st.say(b ? 'b.e2' : 'b.d2');
    if (st.gone) return k;
    if (id === 'a') await this.mother(st); else await this.crowd(st);
    return k * 0.85;
  }

  private laugh(st: Stage): void { for (const w of ['mirshab', 'police']) { const a = st.cast[w]; if (a) a.pose = 'cheer'; } sfx.plates(); void st.wait(1.6).then(() => { for (const w of ['mirshab', 'police']) { const a = st.cast[w]; if (a) a.pose = w === 'police' ? 'hips' : 'idle'; } }); }

  /** It is his mother-in-law, and she has been waiting for her teapot. */
  private async mother(st: Stage): Promise<void> {
    const cap = st.cast.kapitan;
    st.talk.hide();
    st.whole();
    sfx.ring();
    await st.wait(1.7);
    if (st.gone) return;
    cap.pose = 'phone'; holdIn(cap.p, 'R', held('call'));
    st.wire = 'qaynona';
    await st.say('b.t1', 'b.t2', 'b.t3', 'b.t4');
    if (st.gone) return;
    holdIn(cap.p, 'R', null); cap.pose = 'sit';
    await st.say('b.t5', 'b.t6');
  }

  /** Twenty people stand outside, and every one of them wants his parcel. */
  private async crowd(st: Stage): Promise<void> {
    const cop = st.cast.police;
    st.talk.hide();
    sfx.knock();
    await st.wait(0.7);
    if (st.gone) return;
    cop.pose = 'hurry';
    await st.say('b.u1');
    cop.pose = 'hips';
    await st.say('b.u2', 'b.u3');
  }

  /** Two questions every learner knows, and one answer of a real driver. */
  private async exam(st: Stage, been: number): Promise<number> {
    this.fill(st, been);
    await st.wait(2.1);
    await st.say('b.l1', 'b.l2', 'b.x1');
    const a = await st.pick('b.x1a', 'b.x1b', 'b.x1c');
    // whoever skips the exam pays what it costs, neither less nor more
    if (this.g.hasty) return 1;
    if (a === 1) sfx.ok(); else { sfx.bad(); this.laugh(st); await st.wait(0.6); }
    await st.say('b.x2');
    const b = await st.pick('b.x2a', 'b.x2b', 'b.x2c');
    if (this.g.hasty) return 1;
    const good = a === 1 && b === 1;
    if (b === 1) sfx.ok(); else sfx.bad();
    await st.say(good ? 'b.y1' : 'b.y2');
    return good ? 0.5 : 1.25;
  }

  /** What the exam costs before the answers. */
  static readonly examFee = FINES.noStop * 2;
}
