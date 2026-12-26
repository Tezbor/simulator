// A parcel for somebody who lives higher up: in at the entrance, up the stairs, the right bell, a thank-you, and
// down again. Or a word over the entry phone, and he comes down himself. The house is in life/podyezd.ts.
import { h, pick, randInt } from '../shared/dom';
import { t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { persist, save } from '../shared/store';
import { toast } from '../shared/ui';
import { holdIn, randomLook } from '../engine/people';
import type { Actor } from '../life/actors';
import { doorsOf, numberOf, perStorey, podyezd, STAIR, standAt, wayUp, type Hall } from '../life/podyezd';
import type { Hot, Stage } from '../life/stage';
import { heard, lineOf, Talk, voice } from '../talk/talk';
import type { Address } from './city';
import { FLAT } from './config';
import { lookOf, type Doorstep } from './doorstep';
import type { Game } from './game';
import type { Job, Jobs, Parcel } from './jobs';
import { changeOptions, codeOptions, pickOne, timing } from './minigames';
import { som } from '../shared/i18n';

export interface Flat { entrance: number; floor: number; no: number; door: number; first: number; /** none, one that works, one that does not */ lift: 0 | 1 | 2; floors: number }

const { H, left: L, land: A, turn: T } = STAIR, PI = Math.PI;

/** Somebody in this house, if people live above each other in it. */
export function flatIn(b: Address): Flat | null {
  if (b.kind !== 'apart' || b.floors < 3) return null;
  const floors = Math.min(9, b.floors), lift = floors < 7 ? 0 : Math.random() < 0.6 ? 1 : 2, per = perStorey(lift > 0), highest = lift === 1 ? floors : Math.min(5, floors);
  // three in four live no higher than the third floor of a house without a lift
  const floor = lift === 1 ? randInt(3, highest) : Math.min(highest, 2 + Math.floor(Math.random() ** 1.5 * (highest - 1)));
  const entrance = randInt(1, Math.max(1, Math.min(6, Math.round(b.area / 260)))), first = (entrance - 1) * (1 + (floors - 1) * per) + 1, door = lift ? 1 : pick([1, 2]);
  return { entrance, floor, door, first, lift, floors, no: numberOf({ first, lift: lift > 0 }, floor - 1, door) };
}
export const flatText = (f: Flat): string => t('c.fl.addr', f.entrance, f.floor, f.no);

export class Flats {
  constructor(private g: Game, private jobs: Jobs, private step: Doorstep) {}

  /** `up`: he carries it to the door; otherwise he asks over the entry phone. */
  async go(j: Job, p: Parcel, up: boolean): Promise<void> {
    const g = this.g, late = g.time > j.deadline;
    let asked = false;
    if (!up) {
      if (await this.call(p)) {
        const min = randInt(2, 4);
        g.curtain(1.9, t('c.fl.back', min));
        await g.wait(0.95);
        g.addTime(min);
        j.deadline += 20;
        if (this.jobs.npc) this.jobs.npc.group.visible = true;
        await g.wait(0.8);
        p.flat = null;
        await this.step.serve(j, p);
        return;
      }
      asked = true;
    }
    await this.climb(j, p, late, asked);
  }

  /** The entry phone. An old lady with a bad leg cannot always come down. */
  private async call(p: Parcel): Promise<boolean> {
    const g = this.g, talk = new Talk(g.el, { wait: (s) => g.wait(s), label: (who) => (who === 'me' ? undefined : p.name), with: (who) => (who === 'me' ? g.foot.person : null), phone: (who) => who !== 'me' });
    const comes = p.role !== 'dx' || Math.random() < 0.55;
    g.el.classList.add('at-door');
    sfx.bell();
    await g.wait(1.1);
    await talk.say('f.me.down', comes ? `f.${p.role}.yes` : 'f.dx.no');
    talk.close();
    g.el.classList.remove('at-door');
    return comes;
  }

  private async climb(j: Job, p: Parcel, late: boolean, asked: boolean): Promise<void> {
    const g = this.g, f = p.flat!, t0 = g.time, c = save().courier, at = f.floor - 1, y = at * H, night = g.clock > 19 * 60 || g.clock < 6 * 60 + 30 ? 1 : 0;
    let hall!: Hall, near = -1, done = false;
    g.curtain(1.5);
    await g.wait(0.55);
    const house = { storeys: Math.min(f.floors, f.floor + 1), at, door: f.door, first: f.first, lift: f.lift > 0, night, seed: f.first * 7 + f.floors };
    const s = g.openStage(podyezd(house, (q) => { hall = q; }));
    const me = s.add('me', g.me, L + 0.5, 0.35, PI / 2);
    me.pose = 'carry';
    const goal = h('div', { class: 'flat-goal' }, t('c.fl.goal', f.floor, f.no));
    g.el.appendChild(goal);

    const storey = (): number => Math.floor((me.p.group.position.y + 0.2) / H), last = house.storeys - 1;
    const extra = this.neighbour(s, at, f.lift > 0);
    const aside = (id: string, a?: Actor): void => { const show = (): void => toast(lineOf(id), 'info', 3400); if (!heard(id)) show(); void voice(id, { p: a?.p ?? null }, heard(id) ? show : undefined); };

    let skip = (): void => undefined;
    const ring = new Promise<void>((go) => {
      skip = () => { done = true; go(); };
      const list = (n: number): Hot[] => {
        const out: Hot[] = [], ly = n * H + 1.62;
        if (n < at) out.push({ x: A + 0.1, z: 0.7, y: n * H + 1.5, at: { x: A - 0.1, z: 0.62 }, label: '▲ ' + t('c.fl.up', n + 2), main: true, run: () => me.walk(wayUp(), 3.3) });
        if (n === 0 && f.lift) out.push({ x: -1.46, z: -1.2, y: 1.6, at: { x: -1.4, z: -0.4 }, label: t('c.fl.lift'), main: f.lift === 1, run: () => lift() });
        if (n === at) for (const d of doorsOf(n, f.lift > 0)) {
          const q = standAt(d), mine = d === f.door;
          out.push({ x: d ? q.inX : L + 0.05, z: d ? -1.2 : q.z, y: d ? ly : ly - 0.25, at: q, label: t('c.fl.door', numberOf(house, n, d)), run: () => { if (mine) { done = true; go(); return; } return wrong(); } });
        }
        return out;
      };
      const lift = async (): Promise<void> => {
        if (f.lift === 2) { sfx.tap(); await s.wait(0.5); aside('f.me.lift', me); return; }
        sfx.door();
        g.curtain(1.7);
        await s.wait(0.75);
        me.x = -1.4; me.z = -0.3; me.level(y); me.face(-1.4, 2, true); s.whole(); sfx.bell();
        await s.wait(0.5);
      };
      const wrong = async (): Promise<void> => {
        sfx.bell();
        await s.wait(0.9);
        aside(pick(['f.wrong.1', 'f.wrong.2']));
        await s.wait(2.6);
        aside('f.me.oops', me);
        await s.wait(0.8);
      };
      // what is offered goes with the storey he is on, and whoever stands about has something to say
      s.kit.moving.push(() => {
        if (done || s.gone) return;
        const n = storey();
        if (n !== near) { near = n; s.offer(list(n)); goal.classList.toggle('there', n === at); if (n === 1 && at > 1 && Math.random() < 0.16) aside('f.me.osh', me); }
        if (extra && !extra.said && Math.abs(extra.a.p.group.position.y - me.p.group.position.y) < 1 && Math.hypot(extra.a.x - me.x, extra.a.z - me.z) < 1.9) { extra.said = true; extra.a.eye = me; aside(extra.line, extra.a); }
      });
    });
    s.roam(list0(), true, skip);
    near = -1;
    if (c.life.floors < 6) { toast(t('c.fl.how'), 'info', 3600); aside('f.me.up', me); } else if (f.lift === 2 && Math.random() < 0.5) aside('f.me.lift', me);
    await Promise.race([ring, gone(s)]);
    if (s.gone) { goal.remove(); return; }

    // ---- at the right door ----
    s.free = false; s.offer([]);
    goal.remove();
    const q = standAt(f.door), who = s.add(p.role, lookOf(p.role), q.inX + 0.05, STAIR.back - 0.7, 0).level(y);
    me.arrive(); me.x = q.x; me.z = q.z; me.level(y); me.face(q.inX, -2, true);
    s.cut(q.x + 1.35, y + 1.72, q.z + 1.75, q.inX + 0.15, y + 1.28, -0.95, 1.05);
    sfx.bell();
    await s.wait(1.0);
    await s.hold(`d.who.${p.role}`);
    if (f.floor >= 4 && f.lift !== 1 && Math.random() < 0.7) await s.hold('f.me.puff'); else await s.hold(this.g.mouth.next('dl.s1', 'dl.s2', 'dl.s3'));
    if (s.gone) return;
    hall.open(true); sfx.door();
    await who.walk({ x: q.inX, z: STAIR.back + 0.08 }, 1.2);
    who.face(me.x, me.z); who.pose = 'wave';
    const old = p.role === 'dx', way = old ? g.mouth.next('f.dx.1', 'f.dx.3', 'f.dx.5') : `f.${p.role}.1`;
    await s.say(way);
    who.pose = 'idle';
    if (s.gone) return;
    let star = 5;
    if (p.kind === 'cod') {
      await s.say(`d.cash.${p.role}`);
      const given = Math.ceil((p.cod + 1) / 50_000) * 50_000, o = changeOptions(given - p.cod);
      if (await pickOne(g, t('c.cod.title'), t('c.cod.text', som(p.cod), som(given)), o.opts, o.right)) sfx.coin(); else { g.reliability(-1); star -= 0.5; toast(t('c.cod.wrong'), 'bad', 2800); }
    } else if (p.kind === 'code') {
      await s.say(`d.code.${p.role}`);
      toast(t('c.npc.code', p.code.split('').join(' ')), 'info', 2600);
      await s.wait(2.1);
      const o = codeOptions(p.code);
      if (!(await pickOne(g, t('c.code.title'), t('c.code.text'), o.opts, o.right))) { star -= 0.2; toast(t('c.code.wrong'), 'info', 2600); }
    }
    if (s.gone) return;
    s.talk.hide();
    s.two('me', p.role, f.door === 2 ? -1 : 1, 0.2);
    who.p.empty = true; me.pose = 'give'; who.pose = 'give';
    await s.wait(0.75);
    me.pose = 'idle'; who.pose = 'carry';
    await s.wait(0.4);
    if (Math.random() < 0.82) sfx.shutter(); else if ((await timing(g, t('c.photo.title'), t('c.photo.hint'), t('c.photo.btn'), 'photo')) < 0.3) { star -= 0.3; toast(t('c.photo.blur'), 'info', 2600); }
    if (s.gone) return;
    // every storey is worth something; whoever could not come down is twice as grateful
    const high = f.lift === 1 ? 2 : f.floor, tip = Math.round((FLAT.tip + FLAT.perFloor * high) * (asked ? FLAT.asked : 1) * (0.85 + Math.random() * 0.3) / 1000) * 1000, food = old && way !== 'f.dx.3' && Math.random() < 0.34;
    await s.say(food ? 'f.dx.4' : old ? (way === 'f.dx.3' ? 'f.dx.5' : g.mouth.next('f.dx.2', 'f.dx.3')) : `d.thx.${p.role}`);
    if (food) { who.p.empty = false; holdIn(me.p, 'R', null); g.rest(18); sfx.paper(); }
    await s.say('f.me.ok');
    if (s.gone) return;
    s.talk.hide();
    c.life.floors += f.lift === 1 ? 0 : at;
    persist();
    g.addTime(3);

    // ---- and down again ----
    void me.walk({ x: Math.min(A - 0.3, q.x + 0.85), z: 0.42 }, 1.7).then(() => me.face(q.inX, -1.4));
    who.pose = 'wave'; void s.wait(1.6).then(() => { who.p.empty = false; void who.walk({ x: q.inX, z: STAIR.back - 0.8 }, 1.1).then(() => { hall.open(false); sfx.door(); }); });
    const slide = await new Promise<boolean>((r) => {
      s.roam([
        { x: -1.5, z: 0.75, y: y + 0.75, at: { x: A - 0.5, z: -0.5 }, label: '▼ ' + t('c.fl.down'), main: true, run: () => r(false) },
        { x: A + 0.75, z: -0.4, y: y + 0.95, at: { x: A - 0.32, z: -0.42 }, label: t('c.fl.slide'), run: () => r(true) },
      ], true, () => r(false));
      void gone(s).then(() => r(false));
    });
    if (s.gone) return;
    s.free = false; s.offer([]);
    if (slide) await this.slide(s, me, aside); else void me.walk([{ x: A + 0.1, z: -0.62 }, { x: T, z: -0.62 }], 2.6);
    if (s.gone) return;
    g.curtain(1.4);
    await s.wait(0.55);
    if (s.gone) return;
    g.closeStage('foot');
    g.foot.carry(false);
    this.jobs.give(g.time - t0);
    this.jobs.star(p, star);
    this.jobs.finishParcel(j, p, 'ok', true, late, tip);
    g.kind();
    g.prog.check();
    persist();

    function list0(): Hot[] { return []; }
  }

  /** Down the rail, as at school. */
  private async slide(s: Stage, me: Actor, aside: (id: string, a?: Actor) => void): Promise<void> {
    sfx.jump();
    me.x = A + 0.02; me.z = -0.1; me.face(T, -0.1, true);
    me.pose = 'sit'; me.lift = 0.42;
    sfx.whoosh();
    aside('f.me.slide', me);
    await me.walk({ x: T - 0.05, z: -0.1 }, 3.1, 'sit');
    if (s.gone) return;
    me.lift = 0; me.pose = 'cheer'; me.x = T + 0.35; me.z = -0.45; sfx.land();
    this.g.rest(3);
    await s.wait(0.9);
    if (Math.random() < 0.5) { aside('f.slide'); await s.wait(1.7); }
  }

  /** One in two times somebody is on the stairs: a smoker at the window, or a child with a question. */
  private neighbour(s: Stage, at: number, lift: boolean): { a: Actor; line: string; said: boolean } | null {
    if (at < 1 || Math.random() < 0.45) return null;
    const n = randInt(0, at - 1), kid = Math.random() < 0.5;
    const a = kid ? s.add('', randomLook(Math.random, { female: false, age: 'child' }), T + 1.0, -0.75, -2.2, 'play') : s.add('', randomLook(Math.random, { female: false, age: 'adult' }), T + 1.02, -0.72, -2.0, 'idle');
    a.level(n * H + H / 2);
    return { a, line: kid ? (lift && Math.random() < 0.6 ? 'f.db.1' : 'f.db.2') : 'f.pm1', said: false };
  }
}

/** The page was closed, or the game was left. */
const gone = (s: Stage): Promise<void> => new Promise((r) => { s.kit.moving.push(() => { if (s.gone) r(); }); const c = s.close.bind(s); s.close = (home) => { c(home); r(); }; });
