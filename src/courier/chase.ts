// The traffic police (102) and a driver who stops, or does not. He keeps the wheel all the time: the officer gets
// out and walks to the window, and until the two of them talk the courier can put it into reverse and go.
// Then there are stars, sirens and more patrols, until they have lost sight of him, or he stands still.
import * as THREE from 'three';
import { h, pick } from '../shared/dom';
import { som, t } from '../shared/i18n';
import { sfx, stopSiren } from '../shared/audio';
import { save } from '../shared/store';
import { toast } from '../shared/ui';
import { Builder, mat } from '../engine/geo';
import { insideSolid, type Solid } from '../engine/solid';
import { CHASE, FINES, RELIABILITY, RULES } from './config';
import type { Game } from './game';
import { plateFame } from '../life/plates';
import { Talk } from '../talk/talk';
import { COPS, lawAsk } from './law';
import type { Role } from './patrol';
import type { Services, Unit, Walker } from './services';
import { draw } from './skits';
import { hush, police, type PoliceLine } from './voice';

interface Item { key: string; fine: number; n: number }
/** What no joke makes good. */
const GRAVE = ['c.v.ped', 'c.v.cop', 'c.v.assault', 'c.v.ram', 'c.v.car', 'c.v.flee', 'c.v.steal'];

interface Wanted {
  items: Item[];
  strike: boolean;
  /** 1 a word with the driver … 5 the whole district */
  stars: number;
  phase: 'follow' | 'window' | 'talk' | 'hunt';
  /** seconds left to stop like a decent person, or for the officer to get to the window */
  t: number;
  still: number;
  /** seconds since anybody saw him, and seconds the hunt has lasted */
  unseen: number;
  hunted: number;
  /** where it began, and where he stood when the officer got out */
  sx: number;
  sz: number;
  ax: number;
  az: number;
  lead: Unit;
  said: 'stop1' | 'stop2' | 'stop3' | null;
  moreT: number;
  starT: number;
}

/** A chain of nails across part of the road. */
interface Strip { x: number; z: number; tx: number; tz: number; /** from here to here, metres to the left of the middle */ l0: number; l1: number; mesh: THREE.Mesh; side: number; hit: boolean }
/** Something laid across the road ahead of him. */
interface Block { units: Unit[]; strip: Strip | null; x: number; z: number; tx: number; tz: number; told: boolean }

let nails: THREE.MeshStandardMaterial | null = null;
/** One chain, `len` metres long, along x. */
export function nailStrip(len: number): THREE.Mesh {
  const b = new Builder(), plank = new THREE.BoxGeometry(1, 1, 1), spike = new THREE.ConeGeometry(0.022, 0.085, 4);
  const n = Math.max(2, Math.round(len / 0.5)), w = len / n;
  for (let i = 0; i < n; i++) {
    b.add(plank, mat((i + 0.5) * w - len / 2, 0.022, 0, 0, 0, 0, w * 0.94, 0.03, 0.36), i % 2 ? 0xf2c21a : 0x1c1d20);
    for (let k = 0; k < 6; k++) b.add(spike, mat((i + 0.18 + (k % 3) * 0.32) * w - len / 2, 0.075, k < 3 ? -0.09 : 0.09), 0xc9ced6);
  }
  plank.dispose(); spike.dispose();
  const m = new THREE.Mesh(b.build(), (nails ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 })));
  m.castShadow = false;
  return m;
}

export class Chase {
  private w: Wanted | null = null;
  private block: Block | null = null;
  private blockT = 8;
  private roleT = 0;
  private was = { x: 0, z: 0 };
  /** somebody rang 102: a patrol is on its way to a place */
  private call: { t: number; items: Item[]; x: number; z: number; wait: number } | null = null;
  /** he got away, but the number was written down */
  private letters: { t: number; fine: number }[] = [];
  private lookT = 0;
  private boxes: Solid[] = [];
  private held = 0;
  /** seconds until somebody shouts again, and whose turn it is */
  private shoutT = 5;
  private mine = false;
  /** he has saved the parcels: even an officer has a heart */
  mercy = false;

  constructor(private g: Game, private s: Services) {}

  get on(): boolean { return !!this.w; }
  /** Somebody is after him, or on the way. */
  get busy(): boolean { return !!this.w || !!this.call; }
  /** Sirens, stars, no time for anything else. */
  get hunted(): boolean { return this.w?.phase === 'hunt'; }
  get stars(): number { return this.w?.stars ?? 0; }

  private add(key: string, fine: number): void {
    const l = (this.w ?? this.call)!.items, known = l.find((i) => i.key === key);
    if (known) { if (known.n < 3) { known.n++; known.fine += fine; } } else l.push({ key, fine, n: 1 });
  }

  private begin(items: Item[], strike: boolean, lead: Unit, sec: number): void {
    const me = this.s.me;
    this.w = { items, strike, stars: 1, phase: 'follow', t: sec, still: 0, unseen: 0, hunted: 0, sx: me.x, sz: me.z, ax: me.x, az: me.z, lead, said: null, moreT: 0, starT: 0 };
  }

  /** A patrol saw it: pull over, papers, protocol. */
  pullOver(key: string, fine: number, strike: boolean, crash = false): void {
    const g = this.g, w = this.w;
    // with the siren on, after a thief, the rules of the road wait
    if (g.mode === 'menu' || g.lucky.friend || g.works.on || g.immune || g.taken.ride?.cop) return;
    if (w) { this.add(key, fine); w.strike = w.strike || strike; if (w.phase === 'hunt') this.star(); return; }
    const c = g.car, tr = g.trail, i0 = Math.max(0, tr.length - 26), from = tr.length > 6 ? tr[i0] : { x: c.x - c.fx * 40, z: c.z - c.fz * 40 };
    const u = this.s.spawn('police', from.x, from.z, c.heading, null, 8.5);
    u.pi = i0 + 1;
    this.begin([{ key, fine, n: 1 }], strike, u, crash ? 30 : 24);
    toast(t('c.police.seen'), 'bad', 3000);
  }

  /** Somebody complains about him. `now`: the police saw it with their own eyes. */
  report(key: string, kind: keyof typeof FINES, now = false): void {
    const g = this.g, me = this.s.me;
    if (g.mode === 'menu' || g.wreck.away || g.lucky.friend || g.works.on || g.immune || (g.taken.ride?.cop && kind !== 'ped' && kind !== 'assault')) return;
    if (this.w) { this.add(key, FINES[kind]); if (this.w.phase === 'hunt') this.star(); return; }
    if (this.call) { this.add(key, FINES[kind]); this.call.t = Math.min(this.call.t, now ? 1 : 4); return; }
    this.call = { t: now ? 1 : CHASE.callSec[0] + Math.random() * (CHASE.callSec[1] - CHASE.callSec[0]), items: [{ key, fine: FINES[kind], n: 1 }], x: me.x, z: me.z, wait: 0 };
    if (!now) toast(t('c.po.called'), 'bad', 4200);
  }

  /** He sits in somebody else's car: no talking first, they come with sirens. `again`: they have found it once more. */
  stolen(news = '', again = false, stars = 2): void {
    const g = this.g;
    if (g.mode === 'menu' || g.wreck.away || g.works.on || g.immune) return;
    if (this.w) { this.add('c.v.steal', FINES.steal); if (this.w.phase === 'hunt') this.star(1, stars); else { this.flee(); this.w.stars = Math.max(this.w.stars, stars); } return; }
    const old = this.call?.items ?? [];
    this.call = null;
    const c = g.car, from = [Math.PI, 2.4, -2.4][Math.floor(Math.random() * 3)];
    this.begin([...old, { key: 'c.v.steal', fine: FINES.steal, n: 1 }], true, this.s.dispatch('police', from, 8.5), 26);
    const w = this.w!;
    w.phase = 'hunt'; w.starT = 6; w.moreT = 4; w.stars = Math.max(stars, again ? 2 + (Math.random() < 0.35 ? 1 : 0) : 2);
    w.sx = c.x; w.sz = c.z;
    // they need a moment to get here
    w.unseen = -14;
    sfx.raise();
    police('stop3');
    if (news) toast(t(news), 'bad', 4200);
  }

  /** The owner himself has caught up with him, in a patrol car. */
  nab(): boolean {
    const g = this.g;
    if (g.blocking || (g.mode !== 'drive' && g.mode !== 'foot') || g.works.on || g.wreck.away) return false;
    this.call = null;
    const w = this.w;
    if (w?.phase === 'talk') return true;
    if (!w) this.begin([{ key: 'c.v.steal', fine: FINES.steal, n: 1 }], true, this.s.dispatch('police', Math.PI, 8.5), 26);
    this.dropBlock(false);
    this.w!.stars = Math.min(this.w!.stars, 2);
    void this.talk(true, true);
    return true;
  }

  /** One star more, but not at every bump. */
  private star(n = 1, least = 0): void {
    const w = this.w!;
    if (w.starT > 0 && w.stars >= least) return;
    const was = w.stars;
    w.stars = Math.min(5, Math.max(least, w.stars + n));
    w.starT = 6;
    if (w.stars > was) { sfx.raise(); this.g.hud.setStars(w.stars, false); }
  }

  // ---- off ------------------------------------------------------------------------------------------------

  /** The courier has decided against it. */
  private flee(head = 0): void {
    const g = this.g, w = this.w!;
    const first = w.phase !== 'hunt';
    w.phase = 'hunt';
    w.unseen = 0; w.still = 0; w.moreT = 1.5;
    if (first) {
      this.add('c.v.flee', FINES.fleeing);
      w.stars = Math.min(5, Math.max(w.items.some((i) => i.key === 'c.v.ped') ? 3 : 2, w.stars + 1));
      w.starT = 6;
      sfx.raise();
      police('stop3');
      toast(t('c.po.flee'), 'bad', 3600);
      g.reliability(-1);
    }
    for (const u of this.s.units) if (u.kind === 'police') { if (u.crew.length) this.s.board(u, 3.2 + head); u.path ??= null; }
  }

  /** The car hit a patrol car. */
  rammed(u: Unit, impact: number): void {
    if (impact < 2.4) return;
    u.stun = Math.max(u.stun, Math.min(2.6, impact * 0.22));
    if (!this.w) { if (impact > 5) this.report('c.v.ram', 'police', true); return; }
    if (this.w.starT > 0 && this.w.stars > 1) return;
    this.add('c.v.ram', FINES.police);
    if (this.w.phase === 'hunt') this.star(); else this.flee();
  }

  /** An officer got a fist, or a tomato. */
  cuffed(o: Walker, hard: number): void {
    const g = this.g;
    if (hard > 0.3) { o.down = 1.6 + hard; o.p.pose = 'fallen'; }
    if (!this.w) { this.report('c.v.cop', 'cop', true); return; }
    this.add('c.v.cop', FINES.cop);
    if (this.w.phase !== 'hunt') this.flee();
    this.star(1, 3);
    g.mouth.text('c.po.ouch', o, 'b-angry');
  }

  // ---- every frame --------------------------------------------------------------------------------------------

  /** Is there nothing but air between a point and him? */
  private sees(x: number, z: number): boolean {
    // from above there is no corner to hide behind
    if (this.g.sky?.hawkEye) return true;
    const me = this.s.me, dx = me.x - x, dz = me.z - z, d = Math.hypot(dx, dz);
    if (d > (me.foot ? CHASE.seesFoot : CHASE.seesCar)) return false;
    if (d < 13) return true;
    for (let k = 7; k < d - 2; k += 7) { const qx = x + (dx * k) / d, qz = z + (dz * k) / d; if (this.g.city.collidersNear(qx, qz, this.boxes).some((b) => insideSolid(b, qx, qz))) return false; }
    return true;
  }

  /** Where the officer stands to talk: at the driver's window, or an arm's length from a man on foot. */
  private beside(o: { x: number; z: number }): { x: number; z: number } {
    const g = this.g, c = g.car, f = g.foot;
    if (!f.active) return { x: c.x + c.fz * (c.spec.wid / 2 + 0.65), z: c.z - c.fx * (c.spec.wid / 2 + 0.65) };
    const d = Math.hypot(o.x - f.x, o.z - f.z) || 1;
    return { x: f.x + ((o.x - f.x) / d) * 0.95, z: f.z + ((o.z - f.z) / d) * 0.95 };
  }

  update(dt: number): void {
    const g = this.g;
    for (let i = this.letters.length - 1; i >= 0; i--) {
      const l = this.letters[i];
      l.t -= dt;
      if (l.t > 0 || this.w || g.blocking) continue;
      this.letters.splice(i, 1);
      sfx.nav();
      g.pay(-l.fine, 'fines', true);
      toast(t(plateFame() > 0 ? 'c.po.letterVip' : 'c.po.letter', som(l.fine)), 'bad', 6200);
    }
    if (g.wreck.away) return;
    const q = this.call;
    if (q && !this.w && (g.mode === 'drive' || g.mode === 'foot')) {
      q.t -= dt;
      if (q.t <= 0) {
        const me = this.s.me;
        this.call = null;
        if (Math.hypot(me.x - q.x, me.z - q.z) > CHASE.gone) toast(t('c.po.gone'), 'good', 4600);
        else { this.begin(q.items, false, this.s.dispatch('police', 2.6, 8.5), 26); toast(t('c.po.comes'), 'bad', 3400); }
      }
    }
    const w = this.w;
    if (!w) return;
    w.starT -= dt;
    if (w.phase === 'follow') this.follow(dt, w); else if (w.phase === 'window') this.window(dt, w); else if (w.phase === 'hunt') this.hunt(dt, w);
    if (this.w) g.hud.setStars(this.w.stars, this.w.phase === 'hunt' && this.w.unseen > 0.6);
  }

  private follow(dt: number, w: Wanted): void {
    const g = this.g, me = this.s.me, u = w.lead, d = Math.hypot(me.x - u.x, me.z - u.z);
    const stands = me.foot ? me.v < 4.4 : g.mode === 'scene' || g.car.kmh < 3;
    // a driver who has stopped is obeying: the clock runs only while the car moves
    if (stands) w.still += dt; else { w.still = 0; w.t -= dt; }
    const order = w.t < 8 ? 'stop3' : w.t < 16 ? 'stop2' : 'stop1';
    if (d < 70 && order !== w.said && (w.still <= 0 || !w.said)) { w.said = order; police(order); }
    g.hud.setAlert(w.said ? t('c.police.pull', Math.max(0, Math.ceil(w.t)), t('c.vp.' + w.said)) : t('c.po.comes'), 'police');
    // the patrol is normally right behind; if it is held up, it still finds a stopped car
    if (w.still > 0.9 && (d < (me.foot ? 24 : 45) || (w.still > (u.path ? 14 : 2.5)))) {
      w.phase = 'window';
      w.t = 7; w.ax = me.x; w.az = me.z;
      return;
    }
    if (w.t <= 0 || Math.hypot(me.x - w.sx, me.z - w.sz) > 340) this.flee();
  }

  /** The officer is on his way to the window. The engine is still running… */
  private window(dt: number, w: Wanted): void {
    const g = this.g, me = this.s.me, u = w.lead, gone = Math.hypot(me.x - w.ax, me.z - w.az);
    if (g.mode === 'scene') { w.ax = me.x; w.az = me.z; }
    if (me.foot ? me.v > 4.4 && gone > 7 : g.car.kmh > 9 || gone > 5) { this.flee(); return; }
    g.hud.setAlert(t(me.foot ? 'c.po.waitFoot' : 'c.po.wait'), 'police');
    w.t -= dt;
    if (!u.crew.length) {
      if (!u.arrived && w.t > 0) return;
      if (!u.arrived) this.s.bring(u, 9);
      this.s.crew(u, 1, me.x, me.z);
      const o = u.crew[0];
      o.after = () => this.beside(o);
      w.t = 11;
      return;
    }
    const o = u.crew[0], q = this.beside(o);
    if (o.down <= 0 && (Math.hypot(o.x - q.x, o.z - q.z) < 0.5 || w.t <= 0) && g.blocking === 0) void this.talk(false);
  }

  /** Who does what: one behind, one on each side, one in front, the rest hold back. */
  private roles(units: Unit[], w: Wanted): void {
    const me = this.s.me, plan: Role[] = w.stars < 3 ? ['tail', 'back'] : w.stars < 4 ? ['tail', 'left', 'back'] : ['tail', 'left', 'right', 'box'], f = Math.sin(me.heading), c = Math.cos(me.heading);
    const near = [...units].sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - (a.run.role === 'tail' ? 5 : 0) - Math.hypot(b.x - me.x, b.z - me.z) + (b.run.role === 'tail' ? 5 : 0));
    near.forEach((u, i) => {
      let r: Role = plan[i] ?? 'back';
      // on whichever side it already is
      if (r === 'left' && !plan.includes('right')) r = (u.x - me.x) * c - (u.z - me.z) * f >= 0 ? 'left' : 'right';
      if (r !== u.run.role) { u.run.role = r; u.run.rest = Math.max(u.run.rest, 0.4); }
    });
  }

  /** A place on the road he will probably take, `far` metres on: straight ahead over every crossing. */
  private onward(far: number): { x: number; z: number; tx: number; tz: number; half: number } | null {
    const g = this.g, c = g.car, city = g.city, loc = city.locate(c.x, c.z), at = loc.seg ? { seg: loc.seg, s: loc.s ?? 0 } : city.nearestSeg(c.x, c.z), p = { x: 0, z: 0, tx: 0, tz: 0 };
    let seg = at.seg, s = at.s, left = far;
    city.pose(seg, s, p);
    let dir: 1 | -1 = p.tx * c.wx + p.tz * c.wz >= 0 ? 1 : -1;
    for (let i = 0; ; i++) {
      const room = dir > 0 ? seg.len - s : s;
      if (left <= room) { s += dir * left; break; }
      left -= room;
      const e = city.exits(seg, dir).filter((q) => q.seg.open && q.kind !== 'uturn').sort((a, b) => Math.abs(a.angle) - Math.abs(b.angle))[0];
      if (!e || i > 9) return null;
      seg = e.seg; dir = e.dir;
      s = dir > 0 ? 0 : seg.len;
    }
    if (seg.s1 - seg.s0 < 44) return null;
    city.pose(seg, Math.max(seg.s0 + 16, Math.min(seg.s1 - 16, s)), p);
    return Math.hypot(p.x - c.x, p.z - c.z) < 75 ? null : { x: p.x, z: p.z, tx: p.tx * dir, tz: p.tz * dir, half: seg.road.half };
  }

  /** Cars across the road, with a gap a good driver can take; later a chain of nails as well. */
  private setBlock(w: Wanted): boolean {
    const g = this.g, q = this.onward(120 + Math.random() * 45);
    if (!q) return false;
    const wide = q.half * 2, gap = CHASE.gap[w.stars], lx = q.tz, lz = -q.tx, hd = Math.atan2(q.tx, q.tz), units: Unit[] = [];
    const onlyNails = w.stars === 4 && Math.random() < 0.45, both = w.stars > 4;
    let hole = 0;
    if (!onlyNails) {
      const n = Math.max(1, Math.min(g.quality === 'low' ? 2 : 3, Math.floor((wide - gap + 1.4) / 4.4))), len = (wide - gap) / n, slot = Math.floor(Math.random() * (n + 1));
      let at = q.half;
      for (let i = 0; i <= n; i++) {
        if (i === slot) { hole = at - gap / 2; at -= gap; }
        if (i === n) break;
        const mid = at - len / 2, tilt = Math.acos(Math.min(1, (len - 0.3) / 4.5));
        at -= len;
        const u = this.s.spawn('police', q.x + lx * mid, q.z + lz * mid, hd + Math.PI / 2 + (i % 2 ? tilt : -tilt), [], 9);
        u.run.post = true; u.arrived = true;
        units.push(u);
      }
      // somebody on the pavement waves his baton
      const o = units[0], side = hole > 0 ? -1 : 1;
      this.s.crew(o, 1, q.x + lx * side * (q.half + 1.1) - q.tx * 4, q.z + lz * side * (q.half + 1.1) - q.tz * 4);
      o.crew[0].x = o.crew[0].tx; o.crew[0].z = o.crew[0].tz; o.crew[0].p.pose = 'halt'; o.crew[0].p.group.rotation.y = hd + Math.PI;
    }
    let strip: Strip | null = null;
    if (onlyNails || both) {
      // the free side is not the one that leads through the cars: he has to swing across
      const free = onlyNails ? (Math.random() < 0.5 ? 1 : -1) : hole > 0.5 ? -1 : 1, room = Math.max(3.3, gap - 0.1), l0 = free > 0 ? -q.half - 0.6 : -q.half + room, l1 = free > 0 ? q.half - room : q.half + 0.6, off = onlyNails ? 0 : 24, mesh = nailStrip(l1 - l0);
      const x = q.x - q.tx * off, z = q.z - q.tz * off, m = (l0 + l1) / 2;
      mesh.position.set(x + lx * m, 0.012, z + lz * m);
      mesh.rotation.y = hd;
      g.world.scene.add(mesh);
      strip = { x, z, tx: q.tx, tz: q.tz, l0, l1, mesh, side: free, hit: false };
    }
    this.block = { units, strip, x: q.x, z: q.z, tx: q.tx, tz: q.tz, told: false };
    return true;
  }

  private dropBlock(join: boolean): void {
    const b = this.block, g = this.g, me = this.s.me;
    if (!b) return;
    this.block = null;
    if (b.strip) g.world.scene.remove(b.strip.mesh);
    b.units.sort((p, q) => Math.hypot(p.x - me.x, p.z - me.z) - Math.hypot(q.x - me.x, q.z - me.z)).forEach((u, i) => {
      if (u.run.out) return;
      if (join && i === 0) { u.run.post = false; u.path = null; u.pi = g.trail.length - 1; if (u.crew.length) this.s.board(u, 1.4); }
      else this.s.remove(u);
    });
  }

  /** The road block ahead: a warning, the nails under his wheels, and gone again once he is through. */
  private blocks(dt: number, w: Wanted): void {
    const g = this.g, me = this.s.me, c = g.car, b = this.block;
    if (!b) {
      this.blockT -= dt;
      if (w.stars < 3 || me.foot || w.unseen > 3 || me.v < 6 || this.blockT > 0) return;
      this.blockT = this.setBlock(w) ? CHASE.blockSec : 2.5;
      return;
    }
    const al = (me.x - b.x) * b.tx + (me.z - b.z) * b.tz, d = Math.hypot(me.x - b.x, me.z - b.z);
    if (!b.told && d < 100 && al < 0 && this.sees(b.x, b.z)) { b.told = true; sfx.nav(); if (b.units[0]) g.mouth.say('cq.6', b.units[0].crew[0] ?? b.units[0], 'b-angry', true); toast(t(b.strip ? (b.units.length ? 'c.po.both' : 'c.po.nails') : 'c.po.block'), 'bad', 3600); }
    if (d > 210 || (al > 34 && d > 40)) this.dropBlock(d < 90 && this.pack().length < CHASE.cars[w.stars]);
  }
  private nailed(): void {
    const s = this.block?.strip, c = this.g.car, x = c.x + c.fx * 1.3, z = c.z + c.fz * 1.3, was = this.was;
    if (s && !s.hit && !this.g.foot.active) {
      const a0 = (was.x - s.x) * s.tx + (was.z - s.z) * s.tz, a1 = (x - s.x) * s.tx + (z - s.z) * s.tz, l = (x - s.x) * s.tz - (z - s.z) * s.tx, w = c.spec.wid * 0.42;
      if (a0 * a1 <= 0 && Math.abs(a1 - a0) < 6 && l > s.l0 - w && l < s.l1 + w) { s.hit = true; this.g.burst(); }
    }
    was.x = x; was.z = z;
  }

  /** Whoever is after him and can still drive. */
  private pack(): Unit[] { return this.s.units.filter((u) => u.kind === 'police' && !u.leaving && !u.run.out && !u.run.post); }

  /** One patrol car less. */
  wrecked(u: Unit): void {
    const g = this.g;
    if (Math.hypot(u.x - this.s.me.x, u.z - this.s.me.z) < 60) { g.hud.bubble(u.x, 2.3, u.z, t('c.po.wreck' + (1 + Math.floor(Math.random() * 3))), 3400, 'b-angry'); sfx.tin(1); }
    if (this.w?.phase === 'hunt') this.w.moreT = Math.min(this.w.moreT, 3);
  }

  /** The patrols at a road block, for the small map. */
  marks(out: { x: number; z: number; col: string }[]): void { const s = this.block?.strip; if (s) for (const k of [s.l0 * 0.7, (s.l0 + s.l1) / 2, s.l1 * 0.7]) out.push({ x: s.x + s.tz * k, z: s.z - s.tx * k, col: '#ffd23f' }); }

  private hunt(dt: number, w: Wanted): void {
    const g = this.g, me = this.s.me, units = this.pack();
    w.hunted += dt;
    this.lookT -= dt;
    this.nailed();
    this.blocks(dt, w);
    if (this.lookT <= 0) {
      this.lookT = 0.22;
      let seen = !!this.block && Math.hypot(this.block.x - me.x, this.block.z - me.z) < 45;
      for (const u of units) {
        u.run.sees = this.sees(u.x, u.z);
        seen ||= u.run.sees || u.crew.some((o) => this.sees(o.x, o.z));
      }
      w.unseen = seen ? 0 : w.unseen + 0.22;
      for (const u of units) {
        u.search = w.unseen > 2;
        // hopelessly behind, or stuck in a yard where he cannot see it: somebody else has to go on
        const d = Math.hypot(u.x - me.x, u.z - me.z);
        if (d > 280 || (u.run.tries > 3 && d > 60)) this.s.remove(u);
      }
      for (const u of [...this.s.units]) if (u.run.out && !u.leaving && Math.hypot(u.x - me.x, u.z - me.z) > 120) this.s.remove(u);
    }
    this.roleT -= dt;
    if (this.roleT <= 0) { this.roleT = 0.8; this.roles(units, w); }
    const left = CHASE.lose[w.stars] - w.unseen;
    if (left <= 0) { this.away(w); return; }
    g.hud.setAlert(w.unseen > 0.6 ? t('c.po.hide', Math.ceil(left)) : t('c.po.hunt'), 'police');
    if (w.hunted > CHASE.angrier && w.stars < 5 && w.unseen < 1.5) { w.hunted = 0; w.starT = 0; this.star(); if (w.stars > 3) toast(t('c.po.more'), 'bad', 3200); }
    w.moreT -= dt;
    if (w.moreT <= 0 && units.length < Math.min(g.quality === 'low' ? 3 : g.quality === 'medium' ? 4 : 5, CHASE.cars[w.stars])) { w.moreT = CHASE.more; this.s.dispatch('police', [0.3, 2.7, -1.3, 1.4][units.length % 4], 8.5); }

    // stand still, and they are at the door
    const stands = me.foot || g.car.kmh < 5;
    w.still = stands ? w.still + dt : 0;
    for (const u of units) {
      const d = Math.hypot(u.x - me.x, u.z - me.z);
      if (!u.crew.length && !u.boarding && w.still > 0.8 && d < (me.foot ? 28 : 17) && u.v < 3) {
        this.s.crew(u, me.foot && w.stars > 2 && g.quality !== 'low' ? 2 : 1, me.x, me.z);
        u.crew.forEach((o, i) => {
          // the second one comes round the other side
          o.after = () => (g.foot.active ? { x: g.foot.x + (i ? 0.7 : 0), z: g.foot.z + (i ? 0.7 : 0) } : this.beside(o));
          o.speed = CHASE.copRun - i * 0.35;
        });
      } else if (u.crew.length && !u.boarding && !me.foot && (g.car.kmh > 9 || d > 26)) this.s.board(u, 2.6);
      else if (u.crew.length && me.foot && Math.hypot(u.crew[0].x - me.x, u.crew[0].z - me.z) > 44) this.s.board(u, 2.6);
    }
    let near = false;
    for (const u of units) for (const o of u.crew) {
      if (o.down > 0 || u.boarding) continue;
      const q = this.beside(o), d = me.foot ? Math.hypot(o.x - me.x, o.z - me.z) : Math.hypot(o.x - q.x, o.z - q.z);
      // on the roof of a car nobody can reach him
      if (d < (me.foot ? 1.25 : 0.8) && (!me.foot || g.foot.y < 0.55)) near = true;
    }
    this.held = near ? this.held + dt : 0;
    this.shout(dt, w);
    if (this.held > (me.foot ? 0.28 : 0.5) && g.blocking === 0 && (g.mode === 'drive' || g.mode === 'foot')) { this.held = 0; void this.talk(true); }
  }

  /** Words fly to and fro: from the loudspeaker to a car, and out of breath between two runners. */
  private shout(dt: number, w: Wanted): void {
    const g = this.g, me = this.s.me, near = <T extends { x: number; z: number }>(l: T[]): T | undefined => l.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
    this.shoutT -= dt;
    if (this.shoutT > 0 || w.unseen > 1.2 || g.mouth.busy) return;
    const rnd = Math.random();
    if (me.foot) {
      const o = near(this.s.crewSpots().filter((q) => q.puff <= 0)), far = o ? Math.hypot(o.x - me.x, o.z - me.z) : 99;
      this.mine = !this.mine || far > 32;
      if (this.mine) g.mouth.say(g.foot.loaded ? g.mouth.next('q.1', 'q.2', 'q.3', 'q.4', 'q.5') : g.mouth.next('q.3', 'q.4'), g.foot.at, 'b-me');
      else if (o) g.mouth.say(g.foot.loaded ? g.mouth.next('cq.1', 'cq.2', 'cq.5') : g.mouth.next('cq.2', 'cq.5'), o, 'b-angry');
      this.shoutT = 3.6 + rnd * 2.6;
      return;
    }
    const u = near(this.pack());
    if (u && Math.hypot(u.x - me.x, u.z - me.z) < 42) { g.mouth.say(g.mouth.next('cq.4', 'cq.7'), u, 'b-angry'); this.shoutT = 11 + rnd * 7; } else this.shoutT = 2;
  }
  /** That was the plov. */
  panting(o: Walker): void { this.g.mouth.once('cq.3', o, 'b-angry', 25); this.shoutT = Math.max(this.shoutT, 3.4); }

  /** The car is dead: for a moment nobody believes it. */
  gape(sec: number): void {
    for (const u of this.pack()) u.stun = Math.max(u.stun, sec * (0.8 + Math.random() * 0.4));
    if (this.w) this.w.still = -sec;
    this.held = -sec * 0.6;
  }

  // ---- how it ends -------------------------------------------------------------------------------------------------

  private leave(): void {
    this.dropBlock(false);
    this.mercy = false;
    for (const u of [...this.s.units]) if (u.kind === 'police' && !u.leaving) { if (u.run.out) u.leaving = 25; else { u.run.post = false; this.s.sendOff(u); } }
    this.w = null;
    this.held = 0;
    this.blockT = 8;
    this.g.hud.setAlert(null);
    this.g.hud.setStars(0, false);
    this.s.quiet();
  }

  /** What he owes for all of it; the chase is over. */
  bill(): number { const n = this.w?.items.reduce((a, b) => a + b.fine, 0) ?? 0; if (this.w) this.leave(); return n; }
  /** Gone in somebody else's car. Returns what they would still like to have. */
  slip(): number { const n = this.w?.items.filter((i) => i.key !== 'c.v.flee').reduce((a, i) => a + i.fine, 0) ?? 0; if (this.w) this.leave(); sfx.fanfare(); return n; }
  /** Perhaps a letter comes after all. */
  post(fine: number): void { if (fine && Math.random() < CHASE.letter + plateFame() * 0.5) this.letters.push({ t: 45 + Math.random() * 60, fine }); }

  /** Nobody has seen him for long enough. */
  private away(w: Wanted): void {
    const g = this.g;
    const fine = w.items.filter((i) => i.key !== 'c.v.flee').reduce((a, i) => a + i.fine, 0);
    this.leave();
    sfx.fanfare();
    // the number on somebody else's car says nothing about him, but the car itself is still looked for
    if (g.taken.hot) { g.taken.escaped(); return; }
    toast(t('c.po.away'), 'good', 4600);
    // a number like 777 UZZ is not forgotten so easily
    this.post(fine);
  }

  private async talk(caught: boolean, final = false): Promise<void> {
    const w = this.w!, g = this.g, foot = g.foot.active, o = this.s.units.filter((u) => u.kind === 'police').flatMap((u) => u.crew).sort((a, b) => Math.hypot(a.x - this.s.me.x, a.z - this.s.me.z) - Math.hypot(b.x - this.s.me.x, b.z - this.s.me.z))[0];
    w.phase = 'talk';
    // the papers are in somebody else's name
    if (g.taken.hot && !w.items.some((i) => i.key === 'c.v.steal')) this.add('c.v.steal', FINES.steal);
    const kind = this.mercy, all = w.items.reduce((a, b) => a + b.fine, 0), total = kind ? Math.round(all / 2000) * 1000 : all;
    // the first few times of a day a joke is enough, unless somebody was hurt
    const joke = !caught && !kind && g.st.mercies < RULES.mercies && !w.items.some((it) => GRAVE.includes(it.key)), strike = (w.strike || caught) && !kind && !joke;
    // this one has a story to tell, and not at the roadside
    if (caught && w.stars >= CHASE.station && !kind) { this.leave(); void g.station.take(all); return; }
    if (foot) g.foot.hold(true); else { g.car.v = 0; g.setMode('scene'); }
    const words: PoliceLine[] = caught ? ['papers'] : ['hello', 'papers'];
    if (w.items.some((it) => it.key === 'c.v.red')) words.push('red');
    if (kind && o) { o.puff = 0; g.mouth.say('m.1', o, '', true); } else police(...words);
    if (o) { o.after = null; o.p.pose = caught ? 'hips' : 'wave'; o.p.group.rotation.y = Math.atan2(this.s.me.x - o.x, this.s.me.z - o.z); }
    let owed = total, asked = false, forgiven = false;
    const list = () => h('div', { class: 'proto' },
      h('p', { class: 'proto-say' }, kind ? t('v.m.1') : words.map((l) => t('c.vp.' + l)).join(' ')),
      h('p', { class: 'sheet-text' }, t(kind ? 'c.po.kind' : caught ? 'c.po.caught' : joke ? 'c.po.joke' : plateFame() > 0.4 ? 'c.po.introVip' : 'c.police.intro')),
      h('ul', { class: 'proto-list' }, w.items.map((it) => h('li', null, h('span', null, t(it.key), it.n > 1 ? ' ×' + it.n : ''), h('b', null, som(it.fine))))),
      h('div', { class: 'proto-total' }, h('span', null, t(kind ? 'c.po.half' : 'c.police.total')), h('b', null, som(owed))),
      strike ? h('p', { class: 'proto-strike' }, t('c.police.strike')) : null,
    );
    let r: number;
    const gone = (): boolean => this.w !== w || g.mode === 'menu';
    for (;;) {
      const runs = w.stars < 4 && !final, n = await g.choose(t('c.police.title'), list(), [
        { label: t(joke ? 'c.police.joke' : 'c.police.sorry'), cls: 'btn btn-primary' },
        { label: t('c.police.argue'), cls: 'btn' },
        ...(runs ? [{ label: t(foot ? 'c.po.run' : 'c.po.gas'), cls: 'btn btn-danger' }] : []),
        ...(asked || kind ? [] : [{ label: t('c.law.ask'), cls: 'btn' }]),
      ]);
      if (gone()) return;
      hush();
      r = n;
      const asks = !asked && !kind && n === (runs ? 3 : 2), sorry = n === 0 && !kind && !caught;
      if (!asks && !sorry) break;
      const talk = new Talk(g.el, { wait: (s) => g.wait(s), with: (q) => (q === 'me' ? (foot ? g.foot.person : null) : (o?.p ?? null)), label: (q) => (q === 'me' ? undefined : t('who.police')) });
      if (sorry) {
        // another excuse every time; from the fourth on he has heard them all
        const k = joke ? draw('pm', ['1', '2', '3', '5', '6', '7', '8']) : '4';
        if (joke) await talk.say('pm.' + k);
        if (o && joke) o.p.pose = 'cheer';
        if (!gone() && (joke || g.st.mercies >= RULES.mercies)) await talk.say('po.' + k);
        talk.close();
        if (gone()) return;
        if (joke) forgiven = true;
        break;
      }
      // two questions of his own before he pays
      asked = true;
      const less = await lawAsk(talk, pick([...COPS]));
      talk.close();
      if (gone()) return;
      if (less) owed = Math.round(total / 2000) * 1000;
      toast(t(less ? 'c.law.half' : 'c.law.same'), less ? 'good' : 'info', 3400);
    }
    if (foot) g.foot.hold(false); else if (g.mode === 'scene') g.setMode('drive');
    if (r === 2) {
      // the officer steps back: he did not expect that
      if (o) { o.p.pose = 'fright'; o.down = 1.1; o.dodge = true; }
      if (caught) { w.phase = 'hunt'; w.starT = 0; this.star(); w.still = -1.2; this.held = 0; for (const u of this.s.units) if (u.kind === 'police' && u.crew.length && !foot) this.s.board(u, 3.6); } else this.flee(1);
      return;
    }
    if (o) o.p.pose = 'idle';
    if (forgiven) {
      const left = RULES.mercies - ++g.st.mercies;
      sfx.ok();
      toast(t(left ? 'c.police.let' : 'c.police.last', left), 'good', 4200);
      this.leave();
      return;
    }
    g.pay(-owed, 'fines', true);
    toast(t('c.fine', som(owed)), 'bad', 3200);
    g.reliability(RELIABILITY.violation);
    if (r === 1) { g.addTime(25); toast(t('c.police.argued'), 'info', 4200); } else if (o) { g.hud.bubble(o.x, 2.3, o.z, t('c.vp.bye'), 2600); police('bye'); }
    this.leave();
    g.taken.seized();
    if (strike) g.strike();
  }

  clear(): void {
    this.dropBlock(false);
    this.w = null; this.call = null; this.held = 0; this.blockT = 8; this.mercy = false; this.shoutT = 5;
    this.letters.length = 0;
    this.g.hud.setStars(0, false);
    stopSiren();
  }
}
