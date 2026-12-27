// The wedding hall is one place for everybody in the city: whoever is inside at the same time sees the others walk, dance,
// sing, eat and swing their fists. To the server they simply stand far outside the town, each hall on ground of its own, so
// names, voices and blows go the same way as in the street; this file puts them into the room and takes blows for him there.
import { OUT } from './place';
import { FOOT } from '../../server/src/wire';
import { pushOut, type Push } from '../engine/solid';
import { RISE, type Person, type Pose } from '../engine/people';
import { addTable, t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { toast } from '../shared/ui';
import { SEAT, type Actor } from '../life/actors';
import { BAZM } from '../life/bazm';
import type { Stage } from '../life/stage';
import type { Mate } from './mates';
import type { Game } from './game';

addTable({
  'ho.in': ['To‘yda {0} o‘yinchi bor', 'На свадьбе игроков: {0}', '{0} players are at the wedding'],
  'ho.calm': ['Uyat-ku! To‘yda mushtlashmang!', 'Стыдно! На свадьбе не дерутся!', 'Shame on you! No fighting at a wedding!'],
  'ho.came': ['{0} to‘yga keldi!', '{0} на свадьбе!', '{0} has come to the wedding!'],
});
/** The ground of hall `i`, as the line between the games knows it. */
const ground = (i: number): { ox: number; oz: number } => ({ ox: -1500 + i * 80, oz: OUT + 160 });
const inside = (i: number, m: Mate): boolean => { const { ox, oz } = ground(i); return m.where === FOOT && Math.abs(m.man.x - ox) < 20 && Math.abs(m.man.z - oz) < 20; };
/** How many other players are in hall `i` right now. */
export const guests = (g: Game, i: number): number => { let n = 0; if (g.online) for (const m of g.online.mates.list.values()) if (inside(i, m)) n++; return n; };

/** What a fight needs to know of somebody on his feet: the courier in the street (onfoot.ts) or the guest in the hall. */
export interface Fighter { active: boolean; x: number; z: number; y: number; heading: number; pace: number; vx: number; vz: number; down: number; reel: number; held: unknown; loaded: boolean; person: Person | null; turnTo(x: number, z: number, step?: number): void; fall(sec: number, vx?: number, vz?: number, up?: number): void }

/** Somebody on his feet elsewhere than in the street; `hit`: the button with the fist. */
export type Guest = Fighter & { hit(): void };

export class Hall implements Guest {
  readonly active = true; readonly held = null; readonly loaded = false; readonly y = 0;
  vx = 0; vz = 0; down = 0; reel = 0; pace = 0;
  readonly ox: number; readonly oz: number;
  private o: Push = { nx: 0, nz: 0, pen: 0 };
  private was: { x: number; z: number };
  private strikeT = 0; private coolT = 0; private landT = 0; private n = 0; private acheT = 0;
  /** what he did before the blow */
  private before: Pose | null = null; private wasFree = false; private lay = false;
  private hurt = new Map<Actor, { t: number; back: Pose; vx: number; vz: number }>();
  private known = new Set<number>();
  private seen = new Set<Mate>();
  private toldT = 0;

  /** `fair`: the guests of the game itself whom one may strike */
  constructor(private g: Game, private s: Stage, private me: Actor, private i: number, private fair: () => Actor[]) {
    ({ ox: this.ox, oz: this.oz } = ground(i));
    this.was = { x: me.x, z: me.z };
    g.el.classList.add('in-hall');
    if (g.online) { g.online.mates.view = { cam: s.camera, ox: this.ox, oz: this.oz }; for (const m of g.online.mates.list.values()) if (inside(i, m)) this.known.add(m.id); }
    const n = this.known.size;
    if (n) toast(t('ho.in', n), 'info', 3600);
    s.kit.moving.push(this.tick);
  }
  get x(): number { return this.ox + this.me.x; }
  get z(): number { return this.oz + this.me.z; }
  get heading(): number { return this.me.heading; }
  get person(): Person { return this.me.p; }
  turnTo(x: number, z: number): void { this.me.face(x - this.ox, z - this.oz, true); }
  fall(sec: number, vx = 0, vz = 0): void { this.down = Math.max(this.down, sec + RISE * 0.8); this.vx = vx; this.vz = vz; this.reel = 0; }

  /** The button with the fist. */
  hit(): void {
    if (this.coolT > 0 || this.down > 0 || this.reel > 0 || !this.s.free || this.s.talk.on || this.g.blocking) return;
    const pose = (['punch', 'jab', 'kick'] as const)[this.n++ % 3], foe = this.g.online?.duel.mark(2.6, 1.6), man = foe ? null : this.near(2.3);
    // a step towards him: the one he has struck before stands a little farther away now
    if (foe) { this.turnTo(foe.x, foe.z); const dx = foe.x - this.x, dz = foe.z - this.z, d = Math.hypot(dx, dz); if (d > 1.1) { const k = Math.min(1.1, d - 1) / d * 7; this.vx += dx * k; this.vz += dz * k; } } else if (man) this.me.face(man.x, man.z, true);
    this.before ??= this.me.pose; this.me.pose = pose;
    this.strikeT = 0.32; this.landT = 0.1; this.coolT = 0.42 + (foe ? this.g.online!.duel.puff() : 0);
  }
  private near(reach: number): Actor | null {
    const m = this.me, fx = Math.sin(m.heading), fz = Math.cos(m.heading);
    let best: Actor | null = null, bd = reach;
    for (const a of this.fair()) { if (a.lift || this.hurt.has(a)) continue; const dx = a.x - m.x, dz = a.z - m.z, d = Math.hypot(dx, dz); if (d < bd && (d < 0.9 || (dx * fx + dz * fz) / d > 0.1)) { bd = d; best = a; } }
    return best;
  }
  private land(): void {
    const g = this.g, foe = g.online?.duel.mark(2, 1.4);
    if (foe) { g.online!.duel.blow(foe, 0.8); return; }
    const a = this.near(1.8), m = this.me;
    if (!a) { sfx.swing(); return; }
    const d = Math.hypot(a.x - m.x, a.z - m.z) || 1, light = Math.random() < 0.5, k = light ? 2.4 : 4.2;
    sfx.punch(); g.jar(0.4); sfx.plates();
    this.hurt.set(a, { t: light ? 0.6 : 2.1, back: a.pose, vx: ((a.x - m.x) / d) * k, vz: ((a.z - m.z) / d) * k });
    a.arrive(); a.face(m.x, m.z, true); a.pose = light ? 'reel' : 'fallen';
    if (g.cool('hallcalm', 14)) toast(t('ho.calm'), 'bad', 3200);
  }

  private slide(p: { x: number; z: number }, vx: number, vz: number, dt: number): void {
    p.x += vx * dt; p.z += vz * dt;
    for (const s of this.s.kit.solids) if (pushOut(s, p.x, p.z, 0.24, this.o)) { p.x += this.o.nx * this.o.pen; p.z += this.o.nz * this.o.pen; }
    const f = this.s.layout.floor;
    p.x = Math.max(f[0] + 0.25, Math.min(f[2] - 0.25, p.x)); p.z = Math.max(f[1] + 0.25, Math.min(f[3] - 0.25, p.z));
  }

  private tick = (_t: number, dt: number): void => {
    const g = this.g, m = this.me, s = this.s;
    g.online?.duel.update(dt);
    // his own blow
    this.coolT -= dt;
    if (this.landT > 0 && (this.landT -= dt) <= 0) this.land();
    if (this.strikeT > 0) this.strikeT -= dt;
    // a blow he has taken
    this.reel -= dt; this.acheT -= dt;
    if (this.down > 0) {
      if (!this.lay) { this.lay = true; this.wasFree = s.free; s.free = false; this.before ??= m.pose; m.arrive(); }
      this.down -= dt;
      m.pose = this.down > RISE ? 'fallen' : 'rise';
      if (this.down <= 0) { this.lay = false; s.free = this.wasFree; this.acheT = 1.4; }
    } else if (this.reel > 0) { this.before ??= m.pose; m.pose = 'reel'; } else if (this.strikeT <= 0 && this.before) {
      if (this.acheT > 0 && this.before === 'idle') m.pose = 'ache'; else { m.pose = this.before; this.before = null; }
    }
    if (Math.abs(this.vx) + Math.abs(this.vz) > 0.1 && !m.lift) { this.slide(m, this.vx, this.vz, dt); const k = Math.exp(-dt * 5); this.vx *= k; this.vz *= k; }
    for (const [a, h] of this.hurt) {
      h.t -= dt;
      this.slide(a, h.vx, h.vz, dt); const k = Math.exp(-dt * 5); h.vx *= k; h.vz *= k;
      if (a.pose === 'fallen' && h.t < RISE) a.pose = 'rise';
      if (h.t <= 0 && a.pose !== 'angry') { a.pose = 'angry'; a.face(m.x, m.z); }
      if (h.t < -1.8) { a.pose = h.back; this.hurt.delete(a); }
    }
    // two who came in at the same place do not stand inside each other
    if (s.free) for (const q of this.seen) { const dx = m.x - (q.man.x - this.ox), dz = m.z - (q.man.z - this.oz), d = Math.hypot(dx, dz); if (d < 0.55) this.slide(m, d > 0.01 ? (dx / d) * 1.4 : 1.4, d > 0.01 ? (dz / d) * 1.4 : 0, dt); }
    this.pace = dt ? Math.min(6, Math.hypot(m.x - this.was.x, m.z - this.was.z) / dt) : 0;
    this.was.x = m.x; this.was.z = m.z;
    this.show();
    this.toldT -= dt;
  };

  /** The others who are here: their bodies are taken out of the street and put into the room. */
  private show(): void {
    const mates = this.g.online?.mates;
    for (const m of this.seen) if (!mates?.list.has(m.id) || !m.person || !inside(this.i, m)) { m.person?.group.removeFromParent(); if (m.person && m.where === FOOT) this.g.world.scene.add(m.person.group); this.seen.delete(m); }
    if (!mates) return;
    for (const m of mates.list.values()) {
      if (!inside(this.i, m)) { this.known.delete(m.id); continue; }
      if (!this.known.has(m.id)) { this.known.add(m.id); if (this.toldT <= 0) { this.toldT = 4; toast(t('ho.came', m.name), 'info', 2600); sfx.nav(); } }
      const p = m.person;
      if (!p) continue;
      this.seen.add(m);
      if (p.group.parent !== this.s.scene) this.s.scene.add(p.group);
      const z = m.man.z - this.oz;
      p.group.position.set(m.man.x - this.ox, (p.pose === 'dine' || p.pose === 'sit' ? SEAT : 0) + (z < -5.75 ? BAZM.up : 0) + (p.air ? 0.35 : 0), z);
      p.group.visible = true;
    }
  }
  dispose(): void {
    const g = this.g;
    g.el.classList.remove('in-hall');
    if (g.online) { g.online.mates.view = null; g.online.duel.clear(); }
    for (const m of this.seen) m.person?.group.removeFromParent();
    for (const m of this.seen) if (m.person) g.world.scene.add(m.person.group);
    this.seen.clear();
  }
}
