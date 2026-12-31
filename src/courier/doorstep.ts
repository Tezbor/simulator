// A parcel meets its owner. Every door is a little different: somebody has no money, somebody forgot the code,
// somebody only wants to talk. What the courier says and does decides the stars he gets, what he earns, and how
// he is greeted the next time. The words are in talk/lines.door.ts.
import { pick, randInt } from '../shared/dom';
import { held } from '../life/held';
import { seeded } from './progress';
import { som, t } from '../shared/i18n';
import { nameIndex } from '../shared/name';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { toast } from '../shared/ui';
import { holdIn, randomLook, type Person, type PersonLook } from '../engine/people';
import { Talk } from '../talk/talk';
import { PAY, RELIABILITY } from './config';
import type { Game } from './game';
import type { Job, Jobs, Parcel } from './jobs';
import { chapterOf, drawDoor, due, sceneOf, turned, type Scene } from './tales';
import { changeOptions, codeOptions, pickOne, timing } from './minigames';

/** a young man, an older man, a young woman, an older woman */
export type Role = 'dy' | 'da' | 'dq' | 'dx';
/** the older stories, told here one by one; all others are lists in tales.ts */
type Old = 'pul' | 'rad' | 'kod' | 'niz' | 'uy' | 'key' | 'ada' | 'ez' | 'du' | 'yo' | 'it' | 'tug' | 'kiy' | 'tan' | 'sav' | 'tel' | 'ja';
export type Tale = Old | (string & {});
export type Kind = 'plain' | 'cod' | 'code';
export interface Guest { role: Role; tale: Tale | null; kind: Kind; name: string; female: boolean }

const ALL: Role[] = ['dy', 'da', 'dq', 'dx'];
/** who can be in which story, and what kind of parcel it needs */
const TALES: Record<Old, { who: Role[]; kind?: Kind }> = {
  pul: { who: ['dy', 'dx'], kind: 'cod' }, rad: { who: ['da'], kind: 'plain' }, kod: { who: ['dx'], kind: 'code' }, niz: { who: ['dq'], kind: 'plain' }, uy: { who: ['da'], kind: 'plain' },
  key: { who: ['dq'], kind: 'plain' }, ada: { who: ['da'], kind: 'plain' }, ez: { who: ['dy', 'dq'], kind: 'plain' }, du: { who: ['dq'], kind: 'plain' }, yo: { who: ['dx'], kind: 'plain' }, it: { who: ['da'], kind: 'plain' },
  tug: { who: ['dq'], kind: 'plain' }, kiy: { who: ['dy'], kind: 'plain' }, tan: { who: ['dy', 'da', 'dx'] }, sav: { who: ['da'], kind: 'cod' }, tel: { who: ['dy'] }, ja: { who: ALL },
};
const NAMES: Record<Role, string[]> = {
  dy: ['Aziz', 'Jasur', 'Sardor', 'Bobur', 'Otabek', 'Farrux', 'Sherzod', 'Ulug‘bek', 'Sanjar', 'Doniyor'], da: ['Rustam aka', 'Akmal aka', 'Toxir aka', 'Baxtiyor aka', 'Ergash aka', 'Hamid aka'],
  dq: ['Dilnoza', 'Malika', 'Shahlo', 'Madina', 'Sevara', 'Zilola', 'Kamola', 'Nilufar'], dx: ['Gulnora opa', 'Nodira opa', 'Feruza opa', 'Nigora opa', 'Karomat xola', 'Saodat xola'],
};


/** Who gets the next parcel. The very first delivery is a plain one, and nobody knows him from the start. */
/** in a block of flats it is an old lady more often than not, and she has fewer stories to tell */
const UPSTAIRS: Role[] = ['dx', 'dx', 'dx', 'da', 'dy', 'dq'];
export function deal(plain: boolean, high = false, taken: (id: string) => boolean = () => false): Guest {
  const part = plain ? null : due(taken);
  if (part) return { role: part.who, tale: part.id, kind: 'plain', name: chapterOf(part.id)!.tale.people[part.who]!, female: part.who === 'dq' || part.who === 'dx' };
  // most have a story to tell, some just want their parcel
  const drawn = plain || Math.random() < (high ? 0.5 : 0.22) ? null : drawDoor(Object.keys(TALES)), scene = sceneOf(drawn);
  if (scene) return { role: scene.who, tale: scene.id, kind: 'plain', name: pick(NAMES[scene.who]), female: scene.who === 'dq' || scene.who === 'dx' };
  const tale = drawn === 'tan' && save().courier.rated < 5 ? null : drawn, T = tale ? TALES[tale as Old] : null, role = pick(T ? T.who : high ? UPSTAIRS : ALL), r = Math.random();
  return { role, tale, kind: T?.kind ?? (r < 0.55 ? 'plain' : r < 0.78 ? 'cod' : 'code'), name: pick(NAMES[role]), female: role === 'dq' || role === 'dx' };
}

/** Whoever comes back in a long tale looks the same every time. */
export const lookOf = (role: Role, name?: string): PersonLook => randomLook(name ? seeded(name) : Math.random, { female: role === 'dq' || role === 'dx', age: role === 'da' || role === 'dx' ? 'elder' : 'adult' });

/** What this visit is worth so far. */
interface Mark { star: number; tip: number; greeted: boolean; quick: boolean; told: boolean }
/** how it goes on: the parcel is handed over; it is handed over already; it goes back, to a point, to another house, comes again, flies */
type Turn = 'go' | 'done' | 'back' | 'lost' | 'depo' | 'moved' | 'later' | 'throw';

/** Where the first answer is not the one that costs nothing. */
const SAFE: Record<string, number> = { 'c.d.it.a': 1, 'c.d.key.a': 1, 'c.d.ez.a': 1, 'c.d.tug.a': 1 };

export class Doorstep {
  private talk!: Talk;
  private j!: Job;
  private p!: Parcel;
  private kid: Person | null = null;

  constructor(private g: Game, private jobs: Jobs) {}

  // ---- small things every story needs --------------------------------------------------------------------

  private say(...ids: string[]): Promise<void> { return this.talk.say(...ids); }
  /** The one at the door says his version of a line. */
  private them(line: string): Promise<void> { return this.say(`d.${line}.${this.p.role}`); }
  private one(...ids: string[]): string { return this.g.mouth.next(...ids); }
  /** Skipped, he gives the answer that costs nothing. */
  private async ask(...keys: string[]): Promise<number> { const n = await this.talk.choose(keys.map((k) => t(k))); return this.g.hasty ? SAFE[keys[0]] ?? 0 : n; }
  /** So many minutes later. */
  private async pass(min: number, title?: string): Promise<void> {
    const g = this.g;
    g.curtain(1.9, title ?? t('c.d.later', min));
    await g.wait(0.95);
    g.addTime(min);
    this.j.deadline += 30;
    await g.wait(0.95);
  }
  private manner(n: number): void { const c = save().courier; c.manner = Math.max(-6, Math.min(8, c.manner + n)); }
  private cost(sum: number, key = 'c.d.ez.cost'): void { this.g.pay(-sum, 'repair', true); toast(t(key, som(sum)), 'bad', 3400); }

  /** Opens the door. */
  private open(): void {
    const n = this.jobs.npc;
    if (n && !n.group.visible) { sfx.door(); n.group.visible = true; }
  }

  private child(on: boolean): void {
    const g = this.g, n = this.jobs.npc;
    if (this.kid) { this.jobs.unstand(); this.kid = null; }
    if (!on || !n) return;
    this.kid = this.jobs.stand(randomLook(Math.random, { female: false, age: 'child' }), n.group.position.x, n.group.position.z, n.group.rotation.y);
  }

  // ---- the whole visit --------------------------------------------------------------------------------------

  async serve(j: Job, p: Parcel): Promise<void> {
    const g = this.g, jobs = this.jobs, late = g.time > j.deadline;
    this.j = j; this.p = p;
    this.talk = new Talk(g.el, {
      wait: (s) => g.wait(s), label: (who) => (who === 'dy' || who === 'da' || who === 'dq' || who === 'dx' ? p.name : undefined),
      with: (who) => (who === 'me' ? g.foot.person : who === 'db' ? this.kid : jobs.npc), muffled: (who) => who !== 'me' && !this.kid && !!jobs.npc && !jobs.npc.group.visible, phone: (who) => who === this.wire,
    });
    g.el.classList.add('at-door');
    const m: Mark = { star: 4.5, tip: 0, greeted: false, quick: false, told: false };
    try {
      let turn: Turn = await this.welcome(p, m, late);
      if (turn === 'go') turn = await this.hand(p, m);
      if (jobs.job !== j) return;
      await this.close(j, p, m, turn, late);
    } finally {
      this.child(false);
      this.wire = '';
      this.talk.close();
      g.el.classList.remove('at-door');
    }
  }
  /** who is on the telephone just now */
  private wire = '';

  /** From the knock to the moment the parcel can change hands. */
  private async welcome(p: Parcel, m: Mark, late: boolean): Promise<Turn> {
    const g = this.g, n = this.jobs.npc, tale = p.again ? null : p.hurt && Math.random() < 0.85 ? 'ez' : p.tale;
    if (n && !n.group.visible) {
      sfx.knock();
      await g.wait(0.7);
      if (tale === 'du') return this.bath(m);
      if (tale === 'uy') return this.boy(m);
      await this.them('who');
      this.open();
    }
    if (p.again) { this.pose('cheer'); await this.say('d.key.5'); this.pose('idle'); g.rest(22); m.star = 5; m.greeted = true; return 'go'; }
    if (tale === 'ja' || (late && tale !== 'tan' && Math.random() < 0.7)) return this.rage(p, m);
    if (tale === 'tan') return this.known(p, m);
    if (tale === 'tel') return this.busyLine(m);

    // hello, in one of three ways
    this.pose('wave');
    const how = Math.random() < 0.22 ? 0 : await this.ask('c.d.gr.a', 'c.d.gr.b', 'c.d.gr.c');
    this.pose('idle');
    const old = p.role === 'da' || p.role === 'dx';
    await this.say(how === 0 ? this.one('dl.s1', 'dl.s2', 'dl.s3', ...(nameIndex() < 0 ? [] : ['dl.n'])) : how === 1 ? this.one('dl.c1', 'dl.c2') : this.one('dl.b1', 'dl.b2'));
    if (how === 2) this.pose('hips');
    await this.them(how === 0 ? 'p' : how === 1 ? 'c' : 'b');
    this.pose('idle');
    if (how < 2) { m.greeted = true; g.kind(); }
    m.star += how === 0 ? 0.5 : how === 1 ? (old ? -0.1 : 0.4) : -1;
    this.manner(how === 0 ? 1 : how === 1 ? 0 : -2);
    if (how === 0 && !p.female && Math.random() < 0.4) { g.foot.pose('shake'); this.pose('shake'); sfx.ok(); await g.wait(1.1); g.foot.pose('carry'); this.pose('idle'); g.rest(3); }
    return tale ? this.tell(tale, p, m) : 'go';
  }

  private pose(p: Person['pose']): void { const n = this.jobs.npc; if (n) n.pose = p; }

  /** The stories. */
  private async tell(tale: Tale, p: Parcel, m: Mark): Promise<Turn> {
    const g = this.g, r = p.role, chance = (k: number): boolean => Math.random() < k;
    const scene = sceneOf(tale);
    if (scene) return this.scene(scene, m);
    if (g.hasty) return 'go';
    switch (tale) {
      case 'pul': {
        this.pose('ask'); await this.say(`d.pul.${r}1`); this.pose('idle');
        const n = await this.ask('c.d.pul.a', 'c.d.pul.b', 'c.d.pul.c');
        if (n === 0) { await this.say('dl.wait'); this.pose('phone'); await this.pass(6); this.pose('cheer'); sfx.coin(); await this.say(`d.pul.${r}2`); m.star += 0.4; p.kind = 'plain'; }
        else if (n === 1) { await this.say('dl.trust'); this.pose('cheer'); await this.say(`d.pul.${r}3`); m.star = 5; this.manner(1); this.jobs.owe(p, chance(0.78)); p.kind = 'plain'; }
        else {
          await this.say('dl.rule', `d.pul.${r}4`);
          await this.pass(4);
          m.star -= 0.4;
          if (chance(0.4)) { this.pose('ask'); m.star -= 0.4; await this.say('dl.back'); return 'back'; }
        }
        return 'go';
      }
      case 'rad': {
        this.pose('hips'); await this.say('d.rad.1');
        const n = await this.ask('c.d.rad.a', 'c.d.rad.b', 'c.d.rad.c');
        this.pose('idle');
        if (n === 0) { await this.say('dl.rad', 'd.rad.2'); m.star += 0.3; m.tip = 5_000; return 'go'; }
        if (n === 1) { await this.say('dl.call'); sfx.ring(); this.pose('phone'); await g.wait(1.5); await this.say('d.rad.3'); this.pose('idle'); g.addTime(3); return 'go'; }
        await this.say('dl.back', 'd.rad.4'); m.star = 4;
        return 'back';
      }
      case 'kod': {
        p.code = '4721';
        this.pose('ask'); await this.say('d.kod.1'); this.pose('idle');
        const n = await this.ask('c.d.kod.a', 'c.d.kod.b', 'c.d.kod.c');
        if (n === 0) { await this.say('dl.sms'); await this.pass(2); sfx.nav(); await this.say('d.kod.2'); m.told = true; m.star += 0.3; }
        else if (n === 1) { await this.say('dl.trust', 'd.kod.3'); m.star = 5; p.kind = 'plain'; if (chance(0.45)) this.jobs.soonAfter(20, () => { g.reliability(-2); this.cost(15_000, 'c.d.kod.fine'); }); }
        else { await this.say('dl.rule', 'd.kod.4'); await this.pass(5); m.star -= 0.4; }
        return 'go';
      }
      case 'niz': {
        this.pose('angry'); await this.say('d.niz.1'); this.pose('idle');
        const n = await this.ask('c.d.niz.a', 'c.d.niz.b', 'c.d.niz.c');
        if (n === 0) { await this.say('dl.app'); await g.wait(0.6); await this.say('d.niz.2'); m.star += 0.4; return 'go'; }
        if (n === 1) { await this.say('dl.back', 'd.niz.3'); m.star = 5; return 'back'; }
        await this.say('dl.paint'); this.pose('angry'); await this.say('d.niz.4'); m.star = 1; this.manner(-2);
        return 'go';
      }
      case 'key': {
        await this.say('d.key.1');
        const n = await this.ask('c.d.key.a', 'c.d.key.b', 'c.d.key.c');
        if (n === 0) {
          await this.say('dl.later', 'd.key.2');
          if (this.j.offer.type === 'route' && this.j.idx < this.j.offer.parcels.length - 1) return 'later';
          await this.pass(30, t('c.d.hour')); this.pose('cheer'); await this.say('d.key.5'); this.pose('idle'); g.rest(22); m.star = 5;
          return 'go';
        }
        if (n === 1) { await this.say('dl.quick', 'd.key.3'); m.quick = true; return 'go'; }
        await this.say('dl.depo', 'd.key.4'); m.star = 5;
        return 'depo';
      }
      case 'ada': {
        this.pose('hips'); await this.say('d.ada.1');
        const n = await this.ask('c.d.ada.a', 'c.d.ada.b');
        this.pose('idle');
        if (n === 0) { await this.say('dl.call'); sfx.ring(); await g.wait(1.4); this.wire = 'dq'; await this.say('d.ada.3'); this.wire = ''; m.star = 4.7; return 'moved'; }
        await this.say('dl.leave');
        if (this.jobs.npc) { g.foot.carry(false); this.pose('carry'); }
        await this.say('d.ada.2');
        m.star = 3.2;
        if (chance(0.5)) this.jobs.soonAfter(30, () => { g.reliability(-3); toast(t('c.d.ada.lost'), 'bad', 3600); });
        return 'done';
      }
      case 'ez': {
        const w = r === 'dq' || r === 'dx' ? 'dq' : 'dy', say = (k: number): Promise<void> => this.say(`d.ez.${w}${k}`);
        this.pose('hips'); await say(1);
        const n = await this.ask('c.d.ez.a', 'c.d.ez.b', 'c.d.ez.c');
        this.pose('idle');
        if (n === 0) { await this.say('dl.pay'); await say(2); this.cost(randInt(3, 6) * 5_000); m.star = 4.2; this.manner(1); }
        else if (n === 1) {
          await this.say('dl.open'); sfx.tape(); this.pose('pick'); await g.wait(1); this.pose('idle');
          if (chance(p.hurt ? 0.5 : 0.78)) { this.pose('cheer'); await say(3); this.pose('idle'); m.star = 4.8; } else { await say(4); this.cost(45_000); g.reliability(-1); m.star = 2.4; }
        } else { await this.say('dl.notme'); this.pose('angry'); await say(5); g.reliability(-1); m.star = 1.8; this.manner(-1); }
        return 'go';
      }
      case 'yo': {
        await this.say('d.yo.1');
        const n = await this.ask('c.d.yo.a', 'c.d.yo.b');
        if (n === 0) { await this.say('dl.sure'); await this.pass(3); await this.say('d.yo.2'); g.rest(14); g.kind(); this.manner(2); m.star = 5; } else { await this.say('dl.busy', 'd.yo.3'); m.star -= 1.3; this.manner(-1); }
        return 'go';
      }
      case 'it': {
        sfx.bark(); await g.wait(0.5); await this.say('d.it.1'); sfx.bark();
        const n = await this.ask('c.d.it.a', 'c.d.it.b', 'c.d.it.c');
        if (n === 2) return 'throw';
        if (n === 1) { await this.say('dl.tie', 'd.it.4'); await this.pass(2); return 'go'; }
        await this.say('dl.in'); sfx.bark();
        if (chance(0.7)) { this.pose('cheer'); await this.say('d.it.2'); this.pose('idle'); m.star = 5; } else { g.flash('hit'); g.hurt(6); await this.say('x.m4', 'd.it.3'); g.pay(25_000, 'tips', true); toast(t('c.d.it.pay', som(25_000)), 'money', 3000); m.star = 4.6; }
        return 'go';
      }
      case 'tug': {
        this.pose('cheer'); await this.say('d.tug.1'); this.pose('idle');
        const n = await this.ask('c.d.tug.a', 'c.d.tug.b', 'c.d.tug.c');
        if (n === 0) { await this.say('dl.bday'); g.foot.carry(false); this.pose('film'); await g.party.show('davra', 6); g.foot.carry(true); this.pose('cheer'); await this.say('d.tug.2'); this.pose('idle'); m.star = 5; m.tip = randInt(4, 8) * 5_000; g.kind(); this.manner(2); }
        else if (n === 1) { await this.say('dl.bday', 'd.tug.3'); g.rest(10); m.star = 5; } else { await this.say('dl.busy', 'd.tug.4'); m.star -= 1.4; }
        return 'go';
      }
      case 'kiy': {
        await this.say('d.kiy.1');
        const n = await this.ask('c.d.kiy.a', 'c.d.kiy.b');
        if (n === 1) { await this.say('dl.first', 'd.kiy.4'); m.star -= 1; return 'go'; }
        await this.say('dl.wait'); await this.pass(5);
        if (chance(0.6)) { this.pose('flex'); await this.say('d.kiy.2'); this.pose('idle'); m.star = 5; m.tip = 10_000; return 'go'; }
        await this.say('d.kiy.3', 'dl.back'); m.star = 5;
        return 'back';
      }
      case 'sav': {
        this.pose('ask'); await this.say('d.sav.1'); this.pose('idle');
        const n = await this.ask('c.d.sav.a', 'c.d.sav.b', 'c.d.sav.c');
        if (n === 0) await this.say('dl.price', 'd.sav.2');
        else if (n === 1) { await this.say('dl.five', 'd.sav.3'); g.pay(-5_000, 'tips', true); m.star = 5; }
        else { await this.say('dl.chorsu'); if (chance(0.65)) { await this.say('d.sav.4'); m.star = 5; m.tip = 5_000; } else { this.pose('angry'); await this.them('no'); this.pose('idle'); m.star = 2.3; } }
        return 'go';
      }
      default: return 'go';
    }
  }

  /** One of the many in tales.ts: what is said to him, his answer, and what that brings. */
  private async scene(s: Scene, m: Mark): Promise<Turn> {
    const g = this.g, n = this.jobs.npc, part = chapterOf(s.id);
    const act = (p: Scene['ask']): void => { if (n) { const [pose, thing] = Array.isArray(p) ? p : [p, null]; n.pose = pose; holdIn(n, 'R', thing && held(thing)); } };
    if (part) { sfx.nav(); g.banner('', t('ta.part', t('ta.' + part.tale.id), part.n + 1)); }
    if (s.first) (sfx[s.first] as () => void)();
    act(s.ask);
    await this.say(s.id + '.1');
    const k = g.hasty ? 0 : await this.talk.pick(s.id + '.a', s.id + '.b'), mine = s.me?.[k], snd = s.snd?.[k];
    if (snd) (sfx[snd] as () => void)();
    act(k ? s.b : s.a);
    if (mine) { g.foot.pose(mine); if (!g.hasty) await g.wait(0.9); }
    await this.say(s.id + (k ? '.b2' : '.a2'));
    if (mine) g.foot.pose('carry');
    act('idle');
    m.star = 5; m.greeted = true;
    if (s.tip?.[k]) m.tip = s.tip[k] * 1000;
    if (s.rest) g.rest(s.rest);
    g.kind(); this.manner(1);
    if (part) {
      const end = turned(s.id);
      if (end) g.later(3.4, () => { sfx.fanfare(); g.pay(end, 'bonus', true); toast(t('ta.end', som(end)), 'money', 5200); });
      else g.later(2.6, () => toast(t('ta.more'), 'info', 2600));
    }
    return 'go';
  }

  /** Somebody who washes her hair just now. */
  private async bath(m: Mark): Promise<Turn> {
    const g = this.g;
    await this.say('d.du.1');
    const n = await this.ask('c.d.du.a', 'c.d.du.b', 'c.d.du.c');
    if (n === 0) { await this.say('dl.wait'); await this.pass(5); this.open(); await this.say('d.du.2'); m.star = 5; m.tip = 10_000; return 'go'; }
    if (n === 1) {
      await this.say('dl.floor'); m.star = 4.1;
      this.jobs.leaveBox();
      if (Math.random() < 0.35) this.jobs.soonAfter(25, () => { g.reliability(-3); this.jobs.star(this.p, 1); toast(t('c.d.du.lost'), 'bad', 3600); });
      return 'done';
    }
    await this.say('dl.hurry', 'd.du.3'); this.open(); this.pose('angry'); await g.wait(0.6); this.pose('idle'); m.star -= 1.2;
    return 'go';
  }

  /** "Dad says he is not at home." */
  private async boy(m: Mark): Promise<Turn> {
    const g = this.g, n = this.jobs.npc!;
    this.child(true); sfx.door();
    await this.say('d.uy.1');
    const a = await this.ask('c.d.uy.a', 'c.d.uy.b', 'c.d.uy.c');
    if (a === 2) {
      this.kid!.pose = 'carry'; g.foot.carry(false);
      await this.say('d.uy.4'); m.star = 4;
      if (Math.random() < 0.55) { m.star = 2; g.reliability(-1); toast(t('c.d.uy.open'), 'bad', 3400); }
      return 'done';
    }
    if (a === 0) { await this.say('dl.dad', 'd.uy.2'); m.star = 5; } else { await this.say('dl.wait'); await this.pass(7); }
    const k = this.kid!;
    k.group.position.x += Math.cos(k.group.rotation.y) * 0.7; k.group.position.z -= Math.sin(k.group.rotation.y) * 0.7;
    n.group.visible = true; sfx.door();
    await this.say('d.uy.3');
    return 'go';
  }

  /** Somebody who has been waiting, and says so. */
  private async rage(p: Parcel, m: Mark): Promise<Turn> {
    const g = this.g;
    this.pose('angry'); await this.them('late');
    const n = await this.talk.choose([t('c.d.ja.a'), t('c.d.ja.b'), t('c.say.hit')]);
    if (n === 0) { await this.say(this.one('dl.l1', 'dl.l2')); this.pose('idle'); await this.them('ok'); g.kind(); m.greeted = true; m.star = 4.1; this.manner(1); return 'go'; }
    if (n === 1) { await this.say(this.one('dl.a1', 'dl.a2')); await this.them('no'); this.pose('idle'); g.reliability(RELIABILITY.rude); toast(t('c.rude.cost'), 'bad', 3000); m.star = 1.4; this.manner(-3); return 'go'; }
    g.foot.pose('punch'); sfx.punch(); g.flash('hit'); this.pose('fallen');
    await g.wait(1.1);
    g.foot.pose('idle');
    g.services.report('c.v.assault', 'assault');
    g.reliability(RELIABILITY.failed);
    m.star = 1; this.manner(-6);
    return 'lost';
  }

  /** They have met before, and it is not forgotten how that went. */
  private async known(p: Parcel, m: Mark): Promise<Turn> {
    if (save().courier.manner >= 0) {
      this.pose('cheer'); await this.say(`d.tan.${p.role}`); this.pose('idle');
      m.star = 5; m.greeted = true; m.tip = 10_000; this.g.kind();
      return 'go';
    }
    const w = p.role === 'dx' || p.role === 'dq' ? 'b1' : 'b2';
    this.pose('hips'); await this.say('d.tan.' + w);
    const n = await this.ask('c.d.ja.a', 'c.d.ja.b');
    this.pose('idle');
    if (n === 0) { await this.say(this.one('dl.l1', 'dl.l2')); await this.them('ok'); m.star = 4.2; m.greeted = true; this.manner(3); } else { await this.say(this.one('dl.a1', 'dl.a2')); await this.them('no'); m.star = 1.3; this.manner(-2); }
    return 'go';
  }

  /** He talks to somebody else all the time. */
  private async busyLine(m: Mark): Promise<Turn> {
    this.pose('phone'); await this.say('d.tel.1');
    const n = await this.ask('c.d.tel.a', 'c.d.tel.b', 'c.d.tel.c');
    if (n === 0) { await this.g.wait(1.2); this.pose('idle'); await this.say('d.tel.3'); m.star = 4.8; m.greeted = true; }
    else if (n === 1) { await this.say('dl.love', 'd.tel.2'); this.pose('idle'); m.star = 5; m.tip = 15_000; }
    else { await this.say('dl.hang', 'd.tel.4'); this.pose('idle'); m.star = 2.2; this.manner(-1); }
    return 'go';
  }

  // ---- the parcel changes hands ------------------------------------------------------------------------------

  private async hand(p: Parcel, m: Mark): Promise<Turn> {
    const g = this.g;
    if (p.kind === 'cod') {
      await this.them('cash');
      const given = Math.ceil((p.cod + 1) / 50_000) * 50_000, c = changeOptions(given - p.cod);
      if (await pickOne(g, t('c.cod.title'), t('c.cod.text', som(p.cod), som(given)), c.opts, c.right)) sfx.coin(); else { g.reliability(-1); m.star -= 0.5; toast(t('c.cod.wrong'), 'bad', 2800); }
    } else if (p.kind === 'code') {
      if (!m.told) await this.them('code');
      this.jobs.words(t('c.npc.code', p.code.split('').join(' ')));
      await g.wait(2.1);
      const c = codeOptions(p.code);
      if (!(await pickOne(g, t('c.code.title'), t('c.code.text'), c.opts, c.right))) { m.star -= 0.2; toast(t('c.code.wrong'), 'info', 2600); }
    }
    const n = this.jobs.npc;
    g.foot.pose('give');
    if (n) { n.empty = true; n.pose = 'give'; }
    await g.wait(0.7);
    g.foot.carry(false); g.foot.pose('idle');
    if (n) n.pose = 'carry';
    await g.wait(0.35);
    // now and then he has to hold the camera still himself
    if (m.quick || Math.random() > 0.24) sfx.shutter();
    else if ((await timing(g, t('c.photo.title'), t('c.photo.hint'), t('c.photo.btn'), 'photo')) < 0.3) { m.star -= 0.3; toast(t('c.photo.blur'), 'info', 2600); }
    return 'done';
  }

  /** What it was worth, and who goes where. */
  private async close(j: Job, p: Parcel, m: Mark, turn: Turn, late: boolean): Promise<void> {
    const g = this.g, jobs = this.jobs;
    if (late && turn === 'done') m.star -= 0.5;
    if (turn === 'throw') { p.tale = null; jobs.throwIt(); return; }
    if (turn === 'later') { p.again = true; toast(t('c.d.key.last'), 'info', 3000); j.offer.parcels.splice(j.idx, 1); j.offer.parcels.push(p); j.idx--; jobs.afterStop(j, false); return; }
    if (turn === 'moved') { jobs.star(p, m.star); jobs.move(j, p); return; }
    if (turn === 'depo') { jobs.star(p, m.star); jobs.toPoint(j, p); return; }
    if (turn === 'back' || turn === 'lost') { jobs.star(p, m.star); jobs.refused(j, p, turn === 'back'); return; }
    g.foot.carry(false);
    if (!m.tip && m.star > 3.9 && Math.random() < (m.greeted ? 0.45 : 0.15) + (late ? -0.2 : 0)) m.tip = randInt(PAY.tip[0] / 1000, PAY.tip[1] / 1000) * 1000;
    jobs.star(p, m.star);
    jobs.finishParcel(j, p, 'ok', m.greeted, late, m.tip);
    persist();
    const n = jobs.npc;
    if (!n || !n.group.visible || m.star < 2.6 || p.tale === 'du') return;
    if (m.star > 4.4 && Math.random() < 0.3) {
      await this.them('tea');
      const r = await this.ask('c.tea.yes', 'c.tea.no');
      if (r === 0) { g.rest(14); g.addTime(6); g.kind(); sfx.ok(); toast(t('c.tea.done'), 'good'); }
    } else await this.them('thx');
  }
}

