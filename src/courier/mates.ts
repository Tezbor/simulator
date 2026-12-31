// The other players of the shared city, as this one sees them. News of them is always a little old, so everybody is drawn
// where he must be by now: his last place, carried on at his speed and round his bend. What the next news corrects fades in.
import { isCraft, type CraftMesh } from '../engine/craft';
import * as THREE from 'three';
import { COLOURS, FOOT, GARAGE, WHEEL, type Moment, type Parked, type Tag, type Who } from '../../server/src/wire';
import { h } from '../shared/dom';
import { t } from '../shared/i18n';
import { tidy } from '../shared/tidy';
import { isPal } from '../shared/club';
import { EMOTES } from '../shared/emotes';
import { buildCar, type CarMesh } from '../engine/cars';
import { anyBody } from '../engine/packcar';
import type { LitCar } from '../engine/nightlights';
import type { Brand } from '../engine/brand';
import type { Bang, Loose } from '../engine/dynamics';
import { COURIER_LOOK, VEST, animatePerson, buildPerson, speak, type Person, type Pose as Stance } from '../engine/people';
import { CURB_H } from './citymesh';
import { PATROL, carById, type CarSpec } from './config';
import { moveOf } from './party';
import { flames } from './nitro';
import type { Game } from './game';
import { badge } from './levels';
import { dress, parse, tuneOf } from './parts';
import type { AiCar, Obstacle } from './traffic';

/** What a courier on foot may be seen doing. The number of a move is DANCE + its place in EMOTES. New ones go at the end. */
const STANCES: Stance[] = ['idle', 'walk', 'carry', 'wave', 'angry', 'punch', 'fallen', 'hips', 'phone', 'ask', 'cheer', 'shake', 'give', 'flex', 'fold', 'fright', 'jab', 'kick', 'aim', 'throw', 'pick', 'reel', 'rise', 'ache', 'sit', 'dine', 'heart'];
const JUMP = 60;
export const DANCE = 64;
/** how many cars and couriers are drawn, within how many metres */
const DRAWN = { low: 6, medium: 11, high: 20 }, FAR = 240, KEEP = 300;
const angle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** The number for what this courier is doing now. */
export function stanceOf(p: Person): number {
  if (p.air) return JUMP;
  if (p.pose === 'dance') { const i = EMOTES.findIndex((e) => moveOf(e) === p.move); return i < 0 ? 0 : DANCE + i; }
  return Math.max(0, STANCES.indexOf(p.pose));
}

/** A place that follows the news: where it is shown, and by how much that still differs from what is known. */
interface Shown { x: number; z: number; y: number; heading: number; ex: number; ez: number; eh: number; on: boolean }
const nowhere = (): Shown => ({ x: 0, z: 0, y: 0, heading: 0, ex: 0, ez: 0, eh: 0, on: false });

export class Mate {
  id: number; name = ''; n: number; m: number; plate = ''; logo = '';
  /** his level, and what he has on */
  lv = 0; kit: string[] = [];
  /** his mark among friends, his group's letters, his place among last week's best */
  ref = ''; g: Tag | null = null; w = 0;
  spec!: CarSpec;
  park: Parked | null;
  /** the latest news, and the moment on this phone's clock that it speaks of */
  last: Moment | null = null;
  at = 0;
  car = nowhere();
  man = nowhere();
  mesh: CarMesh | null = null;
  person: Person | null = null;
  tag: HTMLElement | null = null;
  /** metres to the player */
  far = 1e9;
  /** not solid yet: at the start of a shift several stand in one place, until they have driven apart */
  ghost = true;
  /** until when (performance.now) he is being heard: his name lights up */
  said = 0;
  /** has his microphone on; this player would rather not hear him */
  mic = false;
  /** he only listens for now */
  still = false;
  deaf = false;
  /** what fights have left of his health, until when it is shown, and until when nobody can touch him (performance.now) */
  hp = 100;
  hurtT = 0;
  safe = 0;
  /** seconds the two cars have been leaning on each other */
  lean = 0;
  /** until when flames come out of his car */
  boost = 0;
  /** until when (performance.now) he cannot push this player's car again */
  struck = 0;
  /** where he is in the song he dances to */
  beat = 0;
  /** for the other cars: something to give way to, and to be pushed by */
  body: AiCar & Loose;
  private off = -1;
  private turn = 0;
  private spin = 0;
  private steer = 0;
  private skin = '';
  private clothes = '';
  /** what stands before his name: drawn anew when it changes */
  face = '';

  constructor(w: Who) {
    this.ref = w.r ?? ''; this.g = w.g ?? null; this.w = w.w ?? 0;
    this.id = w.id; this.n = w.n; this.m = w.m; this.park = w.park; this.mic = !!w.mic; this.still = !!w.still;
    this.body = { x: 0, z: 0, heading: 0, len: 4, wid: 1.7, mass: 1500, vx: 0, vz: 0, w: 0, v: 0, loose: false, mesh: undefined } as unknown as AiCar & Loose;
    this.be(w);
  }
  /** Name, car and mark. */
  be(w: { name: string; car: string; logo: string; plate: string; lv?: number; kit?: string }): void {
    this.lv = w.lv ?? 0; this.kit = parse(w.kit ?? '');
    this.name = w.name || t('c.tg.noname', this.id);
    this.spec = carById(w.car); this.logo = w.logo; this.plate = w.plate;
    this.body.len = this.spec.len; this.body.wid = this.spec.wid;
  }
  get where(): number { return this.last?.where ?? GARAGE; }
  /** Where to look for him: himself on foot, otherwise his car. */
  get x(): number { return this.where === FOOT ? this.man.x : this.car.x; }
  get z(): number { return this.where === FOOT ? this.man.z : this.car.z; }
  get y(): number { return this.where === FOOT ? this.man.y : this.car.y; }
  get p(): Person | null { return this.where === FOOT ? this.person : null; }
  /** A word of his has just arrived. */
  talks(): void { this.said = performance.now() + 380; if (this.person) speak(this.person, 0.4); }
  get speed(): number { const m = this.last; return m && m.where === WHEEL ? m.vx * Math.sin(m.heading) + m.vz * Math.cos(m.heading) : 0; }

  /** `rtt`: how long this phone's news takes there and back; his takes about as long to get here. */
  news(m: Moment, now: number, rtt: number): void {
    // his clock against mine, by the quickest news so far: whatever comes later than that was held up on the way
    const d = (((Math.floor(now) & 0xffff) - m.t) % 65536 + 65536) % 65536;
    let late = this.off < 0 ? 0 : ((d - this.off + 98304) % 65536) - 32768;
    if (this.off < 0 || late < 0 || late > 3000) { this.off = d; late = 0; } else this.off = (this.off + Math.min(late, 0.4)) % 65536;
    const s = m.where === FOOT ? this.man : this.car, was = this.last, moved = !was || was.where !== m.where;
    // where the old news would have him at this very moment: from there the correction fades, not from the last picture
    const old = !moved && s.on ? this.guess(now) : null, dt = was ? (((m.t - was.t) % 65536 + 65536) % 65536) / 1000 : 0;
    // faster than the message can say: by the way he has made since the last one
    if (was && isCraft(this.spec.model) && was.where === m.where && dt > 0.02 && dt < 0.5) { m.vx = (m.x - was.x) / dt; m.vz = (m.z - was.z) / dt; }
    const w = was && was.where === m.where && dt > 0.02 && dt < 0.5 ? angle(m.heading - was.heading) / dt : 0;
    this.turn = Math.abs(w) > 3.5 ? 0 : this.turn * 0.4 + w * 0.6;
    this.last = m;
    this.at = now - late - Math.min(260, rtt);
    if (m.where === FOOT && moved) this.man.on = false;
    if (m.where !== WHEEL && m.where !== FOOT) return;
    const p = this.guess(now);
    if (old) { s.ex += old.x - p.x; s.ez += old.z - p.z; s.eh = angle(s.eh + old.heading - p.heading); }
    if (!s.on || Math.hypot(s.x - p.x, s.z - p.z) > 16) { s.on = true; s.ex = s.ez = s.eh = 0; s.x = p.x; s.z = p.z; s.heading = p.heading; if (m.where === WHEEL && !was) this.ghost = true; }
    else if (!old) { s.ex = s.x - p.x; s.ez = s.z - p.z; s.eh = angle(s.heading - p.heading); }
  }
  /** Where he must be by now. */
  private guess(now: number): { x: number; z: number; heading: number } {
    const m = this.last!, a = Math.max(0, now - this.at) / 1000, go = a < 0.6 ? a : 0.6 + 0.3 * (1 - Math.exp((0.6 - a) / 0.3));
    const w = this.turn * Math.min(go, 0.45), s = Math.sin(w / 2), c = Math.cos(w / 2);
    return { x: m.x + (m.vx * c + m.vz * s) * go, z: m.z + (m.vz * c - m.vx * s) * go, heading: m.heading + w };
  }

  step(g: Game, dt: number, now: number): void {
    const m = this.last;
    if (!m) return;
    const s = this.where === FOOT ? this.man : this.car;
    if (this.where === WHEEL || this.where === FOOT) {
      const p = this.guess(now), k = Math.exp(-dt * 6.5);
      s.ex *= k; s.ez *= k; s.eh *= k;
      s.x = p.x + s.ex; s.z = p.z + s.ez; s.heading = p.heading + s.eh;
    }
    if (this.where !== WHEEL && this.park) { const c = this.car; [c.x, c.z, c.heading] = this.park; c.on = true; c.ex = c.ez = c.eh = 0; }
    // the race track lies far outside the town, on level ground
    if (this.where === WHEEL && isCraft(this.spec.model)) s.y += (g.city.heightAt(s.x, s.z, CURB_H) + m.pose * 2 - s.y) * Math.min(1, dt * 3);
    else s.y += ((s.z > g.city.bounds.z1 + 60 ? g.derby?.level ?? 0 : g.city.heightAt(s.x, s.z, CURB_H)) - s.y) * Math.min(1, dt * 16);
    const b = this.body, v = this.speed;
    b.x = this.car.x; b.z = this.car.z; b.heading = this.car.heading; b.v = v; b.w = 0;
    b.vx = this.where === WHEEL ? m.vx : 0; b.vz = this.where === WHEEL ? m.vz : 0;
    if (this.mesh) this.pose(dt, now, v);
    if (this.person) this.act(dt, m);
  }
  private pose(dt: number, now: number, v: number): void {
    const c = this.car, q = this.mesh!, m = this.last!, wheel = this.where === WHEEL;
    q.group.position.set(c.x, c.y, c.z);
    q.group.rotation.y = c.heading;
    this.spin += (v * dt) / this.spec.wheelR;
    this.steer += ((wheel ? m.steer : 0) - this.steer) * Math.min(1, dt * 9);
    // for a moment he may still have the picture of the car he came in
    if (isCraft(this.spec.model) && 'run' in q) { const k = q as CraftMesh; k.run(dt, wheel ? 1 : 0); k.gear(c.y > 12 ? 0 : 1); k.blob.visible = c.y < 40; k.blob.position.y = 0.05 - c.y; q.chassis.rotation.z += (Math.max(-0.9, Math.min(0.9, -this.turn * (this.spec.model === 'heli' ? 0.3 : 1.1))) - q.chassis.rotation.z) * Math.min(1, dt * 3); return; }
    q.pose?.(this.steer, this.spin, this.spin);
    const lean = q.chassis.rotation, roll = wheel ? Math.max(-0.06, Math.min(0.06, this.turn * v * 0.006)) : 0;
    lean.z += (roll - lean.z) * Math.min(1, dt * 6);
    const blink = (now / 700) % 1 < 0.5;
    if (q.barA && q.barB) { q.barA.visible = now % 360 < 180; q.barB.visible = !q.barA.visible; }
    q.indL.visible = blink && (m.left || !wheel); q.indR.visible = blink && (m.right || !wheel); q.brake.visible = wheel && m.brake;
  }
  private act(dt: number, m: Moment): void {
    const p = this.person!, s = this.man, v = Math.hypot(m.vx, m.vz), move = m.pose >= DANCE ? EMOTES[m.pose - DANCE] : null, up = m.pose === JUMP;
    p.pose = move ? 'dance' : STANCES[m.pose] ?? 'idle';
    if (p.pose === 'idle' && v > 0.3) p.pose = 'walk';
    if (m.full) p.pose = 'carry';
    if (move) { this.beat += (dt * 104) / 60; p.move = moveOf(move); p.beat = this.beat; }
    p.air = up ? 0.6 : 0;
    p.group.position.set(s.x, s.y + (up ? 0.35 : 0), s.z);
    p.group.rotation.y = s.heading;
    animatePerson(p, dt, v);
  }

  /** Has what is to be seen of him ready, or puts it away. */
  show(g: Game, on: boolean): void {
    const skin = [this.spec.id, this.logo, this.plate, this.kit].join();
    if (this.mesh && (!on || this.skin !== skin || this.mesh.better?.())) { g.world.scene.remove(this.mesh.group); this.mesh.free?.(); this.mesh = null; }
    if (on && !this.mesh) {
      const c = this.spec;
      if (c.model) void anyBody(c.model);
      this.mesh = buildCar({ body: c.body, model: c.model, len: c.len, wid: c.wid, hgt: c.hgt, wheelR: c.wheelR }, { ...tuneOf(this.kit, c.color), ...(c.id === PATROL.id ? { lightbar: 'police' as const, stripe: 0x1d53c9 } : {}), brand: (['fargo', 'tezbor', 'tezride'] as string[]).includes(this.logo) ? this.logo as Brand : undefined, number: this.plate || undefined });
      this.skin = skin;
      g.world.scene.add(this.mesh.group);
    }
    if (this.mesh) this.mesh.group.visible = this.where !== GARAGE && this.car.on;
    this.body.mesh = this.mesh as CarMesh;
    const foot = on && this.where === FOOT;
    if (this.person && (!foot || this.clothes !== this.kit.join() + this.logo)) { this.person.group.removeFromParent(); this.person = null; }
    if (foot && !this.person) { this.clothes = this.kit.join() + this.logo; this.person = buildPerson(this.kit.length ? dress(VEST[this.logo as 'fargo'] ?? COURIER_LOOK, this.kit) : VEST[this.logo as 'fargo'] ?? COURIER_LOOK); g.world.scene.add(this.person.group); }
  }
  gone(g: Game): void { this.show(g, false); this.tag?.remove(); this.tag = null; }
}

export class Mates {
  list = new Map<number, Mate>();
  private sorted: Mate[] = [];
  private lookT = 0;
  private built = 0;
  private host = h('div', { class: 'mates' });
  private v = new THREE.Vector3();
  /** where the names of this picture stand */
  private placed: { x: number; y: number; half: number }[] = [];

  constructor(private g: Game) { g.hud.el.prepend(this.host); }

  put(w: Who): Mate { this.drop(w.id); const m = new Mate(w); this.list.set(w.id, m); this.lookT = 0; return m; }
  drop(id: number): void { const m = this.list.get(id); if (!m) return; m.gone(this.g); this.list.delete(id); this.sorted = this.sorted.filter((q) => q !== m); }
  clear(): void { for (const id of [...this.list.keys()]) this.drop(id); }

  /** in a hall: its camera, and where it lies on the map of the others */
  view: { cam: THREE.Camera; ox: number; oz: number } | null = null;
  /** somebody has tapped a name */
  tapped: (m: Mate) => void = () => {};
  byRef(ref: string): Mate | null { for (const m of this.list.values()) if (m.ref === ref) return m; return null; }
  /** Everybody in the streets, the nearest first. */
  get near(): Mate[] { return this.sorted; }

  update(dt: number, px: number, pz: number): void {
    const now = performance.now(), g = this.g;
    for (const m of this.list.values()) { if (m.boost > now && m.mesh && m.far < 90 && m.car.on) flames(g, m.car.x, m.car.z, m.car.heading, m.car.y, m.spec.len, m.spec.wid); m.step(g, dt, now); m.far = m.where === GARAGE || (g.derby && !g.derby.has(m.id)) ? 1e9 : Math.hypot(m.x - px, m.z - pz); }
    this.lookT -= dt; this.built -= dt;
    if (this.lookT <= 0) {
      this.lookT = 0.25;
      this.sorted = [...this.list.values()].filter((m) => m.far < 1e8).sort((a, b) => a.far - b.far);
      const max = g.mode === 'menu' ? 0 : DRAWN[g.quality];
      for (const m of this.list.values()) {
        const i = this.sorted.indexOf(m), had = !!m.mesh, on = i >= 0 && i < max && m.far < (had ? KEEP : FAR);
        // one new car at a time, so that a full street does not stop the picture
        if (on && !had && this.built > 0) continue;
        m.show(g, on);
        if (on && !had) this.built = 0.12;
      }
    }
    // whoever sits right behind him would fill the whole picture
    const eye = g.world.camera.position, near = (g.mode === 'drive' || g.mode === 'race') && g.camView < 2;
    for (const m of this.sorted) { if (m.far > 16) break; if (m.mesh && m.car.on) m.mesh.group.visible = !near || Math.hypot(m.car.x - eye.x, m.car.z - eye.z) > m.spec.len / 2 + 1.3; }
    this.names(px, pz);
  }

  /** Names over cars and heads: few on a phone, and none for somebody behind the camera. */
  private names(px: number, pz: number): void {
    const small = tidy(), hall = this.view, cam = hall?.cam ?? this.g.world.camera, [w, hgt] = this.g.hud.room(), most = this.g.derby ? 9 : small ? 4 : 9, reach = this.g.derby ? 220 : small ? 75 : 120;
    const now = performance.now(), play = this.g.mode === 'drive' || this.g.mode === 'foot' || this.g.mode === 'scene' || this.g.mode === 'race' || !!hall, race = this.g.derby;
    let n = 0;
    this.placed.length = 0;
    for (const m of this.sorted) {
      // a car too close to the eye is not drawn, and then its name would hang on his own car
      let vis = play && n < most && m.far < (hall ? 26 : reach) && (m.car.on || !!hall) && (m.where !== WHEEL || !m.mesh || m.mesh.group.visible);
      if (vis) {
        const foot = m.where === FOOT;
        if (hall) this.v.set(m.x - hall.ox, (m.person?.group.position.y ?? 0) + 2.05, m.z - hall.oz).project(cam); else this.v.set(m.x, m.y + (foot ? 2.05 : m.spec.hgt + 0.55), m.z).project(cam);
        vis = this.v.z < 1 && Math.abs(this.v.x) < 1.05 && Math.abs(this.v.y) < 1.05;
      }
      if (!vis) { if (m.tag) m.tag.hidden = true; continue; }
      n++;
      if (!m.tag) { this.host.appendChild((m.tag = h('div', { class: 'mate', onclick: () => this.tapped(m) }, h('i', { class: 'mate-lv' }), h('span')))); m.face = ''; }
      const face = m.lv + (m.g?.join('') ?? '') + m.w + (m.ref && isPal(m.ref) ? 'p' : '');
      if (m.face !== face) {
        m.face = face;
        const lv = m.tag.firstElementChild!;
        lv.innerHTML = m.lv ? badge(m.lv) : '';
        while (lv.nextElementSibling !== m.tag.lastElementChild) lv.nextElementSibling!.remove();
        if (m.g) lv.after(h('i', { class: 'mate-g', style: { background: COLOURS[m.g[1]] ?? COLOURS[0] } }, m.g[0]));
        if (m.w) lv.after(h('i', { class: 'mate-w' }, (m.w % 10 ? ['👑', '🥈', '🥉'][(m.w % 10) - 1] : '') + (m.w >= 10 ? '🔥' : '')));
        m.tag.classList.toggle('pal', face.endsWith('p'));
      }
      const at = race?.placeOf(m.id) ?? 0, text = (at ? at + ' · ' : '') + m.name + (m.where === WHEEL || m.where === FOOT ? '' : ' · ' + t('c.tg.inside'));
      const word = m.tag.lastElementChild!;
      if (word.textContent !== text) word.textContent = text;
      m.tag.hidden = false;
      m.tag.classList.toggle('first', at === 1);
      m.tag.classList.toggle('says', m.said > now);
      m.tag.classList.toggle('hurt', m.hurtT > now && m.hp < 100);
      m.tag.classList.toggle('safe', m.safe > now);
      if (m.hurtT > now) m.tag.style.setProperty('--hp', m.hp + '%');
      m.tag.classList.toggle('mic', m.mic && !m.still);
      m.tag.style.opacity = String(Math.min(1, 1.25 - m.far / reach));
      // the nearest keeps his place, and whoever stands behind him in the picture has his name above
      const size = Math.max(0.78, 1.05 - m.far / 260), x = ((this.v.x + 1) / 2) * w, half = (text.length * 7 + (m.mic ? 32 : 18) + (m.g ? 34 : 0) + (m.w ? 18 : 0)) * size / 2;
      let y = ((1 - this.v.y) / 2) * hgt;
      for (const o of this.placed) if (Math.abs(o.x - x) < o.half + half && Math.abs(o.y - y) < 23) y = o.y - 23;
      this.placed.push({ x, y, half });
      m.tag.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px) scale(${size})`;
    }
  }

  // ---- what they are to the rest of the town -------------------------------------------------------

  obstacles(out: Obstacle[]): void {
    for (const m of this.sorted) {
      if (m.far > 170) break;
      if (m.car.on) out.push({ x: m.car.x, z: m.car.z, r: m.spec.len * 0.42, still: Math.abs(m.speed) < 0.4 });
      if (m.where === FOOT) out.push({ x: m.man.x, z: m.man.z, r: 0.5 });
    }
  }
  /** Those who drive push the cars aside that are only in this phone's streets. */
  push(): void {
    for (const m of this.sorted) { if (m.far > 120) break; if (m.where === WHEEL && Math.abs(m.speed) > 2 && m.mesh) this.g.traffic.brushed(m.body); }
  }
  /** The player's car meets one of theirs. Only his own car gives way here; what happened to the other is seen on the other's phone. */
  meet(dt: number): { hit: Bang; mate: Mate } | null {
    const c = this.g.car, now = performance.now();
    let best: { hit: Bang; mate: Mate } | null = null;
    for (const m of this.sorted) {
      if (m.far > 60) break;
      if (!m.mesh || !m.car.on || this.g.derby?.air(m.id) || m.car.y > 2.5) continue;
      const b = m.body, d = Math.hypot(b.x - c.x, b.z - c.z), reach = (b.len + c.spec.len) / 2 + 0.6;
      if (d > reach) { m.ghost = false; m.lean = 0; continue; }
      if (m.ghost) continue;
      b.x = m.car.x; b.z = m.car.z; b.heading = m.car.heading;
      // whoever runs into somebody stops; whoever is run into gets one nudge, so that ramming others is no sport
      const mild = Math.hypot(b.vx, b.vz) > Math.abs(c.v) + 1;
      b.mass = mild ? 330 : 6000;
      if (now < m.struck) { b.vx = c.wx; b.vz = c.wz; }
      const hit = c.hitCar(b);
      if (hit && mild && now >= m.struck) m.struck = now + 700;
      // nobody gets boxed in at a busy door: whoever keeps pushing for a second drives through
      m.lean = hit ? m.lean + dt : Math.max(0, m.lean - dt);
      if (m.lean > 0.9) m.ghost = true;
      if (hit && (!best || hit.impact > best.hit.impact)) best = { hit: { ...hit }, mate: m };
    }
    return best;
  }
  /** Several come out of the same door: until they have driven apart they are air to each other. */
  haze(): void { for (const m of this.list.values()) m.ghost = true; }
  /** Those who drive past, for the ear; the list may hold four. */
  heard(x: number, z: number, vx: number, vz: number, out: { id: object; s: { dx: number; dz: number; vx: number; vz: number; v: number; big: boolean } }[]): void {
    for (const m of this.sorted) {
      if (out.length >= 4 || m.far > 48) break;
      if (m.where === WHEEL) out.push({ id: m, s: { dx: m.car.x - x, dz: m.car.z - z, vx: m.last!.vx - vx, vz: m.last!.vz - vz, v: m.speed, big: false } });
    }
  }
  /** Things to walk round and to jump on. */
  bodies(put: (m: Mate) => void): void { for (const m of this.sorted) { if (m.far > 40) break; if (m.mesh && m.car.on && !m.ghost) put(m); } }
  /** The cars among them, for their lamps at night. */
  lit(out: LitCar[]): void { for (const m of this.sorted) if (m.mesh && m.car.on) out.push(m.body); }

  dispose(): void { this.clear(); this.host.remove(); }
}
