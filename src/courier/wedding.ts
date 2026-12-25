// A wedding in the morning. The karnay is heard two streets away, men in do‘ppi stand by the arch with the hand on the
// heart and call everybody in, and a long line of cars has two wheels on the pavement. Whoever has a quarter of an hour
// goes in with the next group: osh, good wishes, a little money for the couple if he likes, and back to work.
import * as THREE from 'three';
import { mulberry32, pick } from '../shared/dom';
import { Band } from '../shared/band';
import { som, t } from '../shared/i18n';
import { sfx } from '../shared/audio';
import { save } from '../shared/store';
import { toast } from '../shared/ui';
import { MODEL_DIMS, TRAFFIC_COLORS, buildCar, type CarMesh } from '../engine/cars';
import { Builder, mat } from '../engine/geo';
import { handAt, holdIn, randomLook, type Person, type PersonLook, type Pose } from '../engine/people';
import { insideSolid, polyOf, type Solid } from '../engine/solid';
import { Actor, SEAT } from '../life/actors';
import { LOOKS } from '../life/cast';
import { HALL, weddingGate } from '../life/hall';
import { held } from '../life/held';
import { Kit } from '../life/kit';
import { heard, lineOf, voice } from '../talk/talk';
import type { Pose as Along } from './city';
import { TOY } from './config';
import type { Game } from './game';
import type { Kerb, Street } from './street';
import type { AiCar } from './traffic';

const PI = Math.PI;
/** metres from the kerb to the drapes, and the gap in the line of cars */
const DEEP = 3.05, GAP = 8.6;
const CARS: (keyof typeof MODEL_DIMS)[] = ['cobalt', 'gentra', 'nexia', 'malibu', 'cobalt', 'tracker', 'lacetti', 'onix', 'monjaro', 'spark', 'nexia', 'chazor'];
/** in a do‘ppi, whatever else he wears */
export const inDoppi = (l: PersonLook): PersonLook => ({ ...l, hat: 'doppi', hatColor: undefined, real: { ...l.real, gear: [...(l.real?.gear ?? []).filter((q) => q !== 'cap' && q !== 'doppi'), 'doppi'] } });

const player = (pattern: number, years: number, face: number): PersonLook => inDoppi({ ...LOOKS.usta, outfit: 'chopon', pattern, beard: 'moustache', real: { years, face, wear: 'chapan', cut: 'short' } });

interface Parked { mesh: CarMesh; x: number; z: number; heading: number; len: number; wid: number }
interface Folk { a: Actor; x: number; z: number; h: number; pose: Pose; away: number }

/** Two metres of brass, the mouthpiece at the origin, along +z. */
function brass(): THREE.Mesh {
  const b = new Builder(), tube = new THREE.CylinderGeometry(0.021, 0.011, 1.62, 10).rotateX(PI / 2), bell = new THREE.LatheGeometry([[0.021, 0], [0.026, 0.1], [0.04, 0.22], [0.07, 0.32], [0.125, 0.4], [0.12, 0.4], [0.03, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 18).rotateX(PI / 2), ring = new THREE.TorusGeometry(0.024, 0.008, 6, 14);
  b.add(tube, mat(0, 0, 0.81), 0xe0b24a); b.add(bell, mat(0, 0, 1.6), 0xe0b24a);
  for (const z of [0.5, 1.05, 1.58]) b.add(ring, mat(0, 0, z), 0xf3d27a);
  for (const g of [tube, bell, ring]) g.dispose();
  const m = new THREE.Mesh(b.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.75, side: THREE.DoubleSide }));
  m.castShadow = true;
  return m;
}
/** A frame drum with rings inside, its skin towards +z. */
function doira(): THREE.Mesh {
  const b = new Builder(), rim = new THREE.CylinderGeometry(0.21, 0.21, 0.07, 30, 1, true).rotateX(PI / 2), skin = new THREE.CircleGeometry(0.21, 30), ring = new THREE.TorusGeometry(0.011, 0.0025, 5, 10);
  b.add(rim, mat(0, 0, 0), 0x8a4a22); b.add(skin, mat(0, 0, 0.034), 0xf1e4c6);
  for (let i = 0; i < 18; i++) { const a = (i / 18) * PI * 2; b.add(ring, mat(Math.cos(a) * 0.192, Math.sin(a) * 0.192, -0.012), 0xd9d9d6); }
  for (const g of [rim, skin, ring]) g.dispose();
  const m = new THREE.Mesh(b.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
  m.castShadow = true;
  return m;
}

export class Wedding {
  /** eaten already, or driven past */
  past = false;
  readonly gate: { x: number; z: number };
  private kit: Kit;
  private cars: Parked[] = [];
  private folk: Folk[] = [];
  private cast: Record<string, Actor> = {};
  private horns: { m: THREE.Mesh; p: Person }[] = [];
  private toys: THREE.Mesh[] = [];
  private band = new Band();
  private wall: Solid;
  private jobs: (() => void)[] = [];
  private jobT = 0.2;
  private inside = false;
  private callT = 0;
  private calls = 0;
  private parked = false;
  private gone = false;
  private hinted = false;
  private near = 1e9;

  constructor(private g: Game, private s: Street, readonly at: Kerb, room: number) {
    const city = g.city, few = g.quality === 'low';
    this.gate = this.spot(0, DEEP);
    const c = (u: number, v: number): number[] => { const q = this.spot(u, v); return [q.x, q.z]; };
    this.wall = polyOf([...c(-3.2, DEEP - 0.1), ...c(3.2, DEEP - 0.1), ...c(3.2, DEEP + 0.5), ...c(-3.2, DEEP + 0.5)]);
    city.loose.push(this.wall);
    g.peds.shut = { seg: at.seg, side: at.dir, s: at.s, r: 9.5 };
    this.kit = new Kit(few);
    const jobs = this.jobs;
    jobs.push(() => {
      weddingGate(this.kit, DEEP);
      this.kit.done();
      const r = this.kit.root;
      r.position.set(this.gate.x, city.heightAt(this.gate.x, this.gate.z, 0.14), this.gate.z);
      r.rotation.y = Math.atan2(-at.nx, -at.nz);
      const w = g.world, show = (): void => { if (!this.gone) w.scene.add(r); };
      void w.renderer.compileAsync(r, w.camera, w.scene).then(show, show);
    });
    // the hosts, in two rows with the way in between them
    const host = (who: string, u: number, v: number, look = LOOKS[who]): void => { jobs.push(() => { const a = this.man(inDoppi(look), u, v, u < 0 ? 0.62 : -0.62, 'heart'); if (who) this.cast[who] = a; }); };
    host('mezbon', -1.62, 0.75); host('ota', 1.66, 0.8); host('mehmon', -1.66, 1.95, { ...LOOKS.mehmon, shirt: 0xd9c8a4, build: undefined, beard: 'short', real: { years: 29, face: 14, wear: 'shirt', cut: 'side', smile: 1.35 } }); host('pm1', 1.7, 2.0);
    // the band
    jobs.push(() => { const a = this.man(player(1, 33, 21), 4.15, 0.95, 0.15, 'horn'), m = brass(); this.toys.push(m); a.p.group.add(m); holdIn(a.p, 'L', new THREE.Object3D()); this.horns.push({ m, p: a.p }); });
    jobs.push(() => { const a = this.man(player(0, 48, 13), 5.25, 1.5, -0.2, 'drum'), m = doira(); this.toys.push(m); m.position.set(0.1, 1.24, 0.33); m.rotation.set(-0.12, 0.22, 0); a.p.group.add(m); });
    if (!few) jobs.push(() => { const a = this.man(player(2, 39, 6), 3.55, 1.95, 0.3, 'horn'), m = brass(); this.toys.push(m); a.p.group.add(m); holdIn(a.p, 'L', new THREE.Object3D()); this.horns.push({ m, p: a.p }); });
    // whoever has eaten, or is about to
    const rnd = mulberry32(Math.round(at.x * 7 + at.z)), groups: [number, number, number][] = few ? [[-5.4, 1.7, 3]] : [[-5.2, 1.6, 4], [8.4, 1.75, 3], [-9.3, 1.9, 3]];
    for (const [u, v, n] of groups) for (let i = 0; i < n; i++) jobs.push(() => {
      const a = (i / n) * PI * 2 + 0.4, l = randomLook(rnd, { female: false, age: i === 0 ? 'elder' : 'adult' });
      this.man(rnd() < 0.85 ? inDoppi(l) : l, u + Math.cos(a) * 0.66, v + Math.sin(a) * 0.62, null, pick<Pose>(['idle', 'ask', 'fold', 'idle', 'phone']), { u, v });
    });
    jobs.push(() => { this.cast.xizmatchi = this.man(LOOKS.xizmatchi, -GAP + 1.4, -0.35, null, 'halt', { u: -30, v: -2 }); });
    // half on the pavement, bumper to bumper, wherever no tree stands in the way
    const post: Solid[] = [], along: Along = { x: 0, z: 0, tx: 0, tz: 1 }, max = few ? 5 : 11;
    let made = 0;
    for (const side of [1, -1]) for (let u = GAP; u < room && made < max; ) {
      const model = CARS[(made * 5 + 3) % CARS.length], d = MODEL_DIMS[model], mid = side * (u + d.len / 2);
      const p = city.pose(at.seg, at.s + at.dir * mid, along), off = at.seg.road.half + 0.42, tx = p.tx * at.dir, tz = p.tz * at.dir, x = p.x - tz * off, z = p.z + tx * off;
      const taken = Array.from({ length: 15 }, (_, i) => ({ f: (Math.floor(i / 3) / 4 - 0.5) * d.len, r: ((i % 3) - 1) * d.wid * 0.5 })).some(({ f, r }) => { const qx = x + tx * f - tz * r, qz = z + tz * f + tx * r; return g.mesh.posts(qx, qz, city.collidersNear(qx, qz, post)).some((b) => insideSolid(b, qx, qz, 0.12)); });
      if (taken) { u += 0.5; continue; }
      u += d.len + 0.75 + rnd() * 0.5;
      made++;
      const color = pick(TRAFFIC_COLORS);
      jobs.push(() => {
        const mesh = buildCar(d, { color }), h = Math.atan2(tx, tz) + (Math.random() - 0.5) * 0.05;
        mesh.group.position.set(x, 0.065, z);
        mesh.group.rotation.set(0, h, -0.085, 'YXZ');
        g.world.scene.add(mesh.group);
        this.cars.push({ mesh, x, z, heading: h, len: d.len, wid: d.wid });
      });
    }
  }

  /** A place by the kerb: metres along the traffic, and from the kerb onto the pavement. */
  spot(u: number, v: number): { x: number; z: number } { const k = this.at; return { x: k.x + k.tx * u + k.nx * (1.4 + v), z: k.z + k.tz * u + k.nz * (1.4 + v) }; }
  /** `turn`: from looking at the road, to the left; or towards a point of the pavement. */
  private man(look: PersonLook, u: number, v: number, turn: number | null, pose: Pose, to?: { u: number; v: number }): Actor {
    const p = this.spot(u, v), q = to && this.spot(to.u, to.v), h = q ? Math.atan2(q.x - p.x, q.z - p.z) : Math.atan2(-this.at.nx, -this.at.nz) + (turn ?? 0);
    const a = new Actor(this.g.place, look, p.x, p.z, h);
    a.pose = pose;
    if (pose === 'phone') holdIn(a.p, 'R', held('call'));
    this.folk.push({ a, x: p.x, z: p.z, h, pose, away: 0 });
    return a;
  }

  bodies(out: AiCar[]): void { for (const c of this.cars) out.push(c as unknown as AiCar); }

  update(dt: number): void {
    const g = this.g, foot = g.mode === 'foot', px = foot ? g.foot.x : g.car.x, pz = foot ? g.foot.z : g.car.z, d = (this.near = Math.hypot(px - this.gate.x, pz - this.gate.z));
    // one thing at a time, so that nobody sees it being put up
    this.jobT -= dt;
    if (this.jobT <= 0 && this.jobs.length) { this.jobT = 0.05; this.jobs.shift()!(); }
    if (d < 130 || this.inside) for (const q of this.folk) q.a.update(dt);
    for (const h of this.horns) {
      const s = h.p.body.scale.y;
      handAt(h.p, 'L', _v); h.p.group.worldToLocal(_v);
      h.m.position.set(0, 1.52 * s, 0.13);
      h.m.rotation.set(-Math.atan2(_v.y - 1.52 * s, Math.hypot(_v.x, _v.z - 0.13)), Math.atan2(_v.x, _v.z - 0.13), 0, 'YXZ');
    }
    if (this.inside) return;
    const cam = g.world.camera.position, dx = this.gate.x - cam.x, dz = this.gate.z - cam.z, l = Math.hypot(dx, dz) || 1, e = g.world.camera.matrixWorld.elements;
    this.band.set(g.blocking > 0 || g.mode === 'menu' || g.mode === 'stage' ? 0 : (0.5 / (1 + (l / 21) ** 2)) * (this.s.talks ? 0.4 : 1), Math.max(-0.8, Math.min(0.8, ((dx * e[0] + dz * e[2]) / l) * 0.8)), Math.min(0.75, l / 130));
    this.step(dt);
    if (g.mode !== 'drive' && !foot) return;
    const k = this.at, ahead = (this.gate.x - px) * k.tx + (this.gate.z - pz) * k.tz;
    if (!this.past && d < 105) g.mouth.once('ty.0', foot ? g.foot : g.car, 'b-me', 900);
    if (!this.hinted && !this.past && d < 72 && ahead > 8) { this.hinted = true; g.hud.setHint(t('c.ty.hint')); }
    if (this.hinted && (ahead < -6 || d > 90)) { this.hinted = false; g.hud.setHint(null); }
    if (!this.past && ahead < -60) this.past = true;
    if (!this.parked && d < 40 && ahead > 0 && g.car.kmh < 45 && this.cast.xizmatchi) { this.parked = true; this.call('xizmatchi', 'ty.p1'); }
    this.callT -= dt;
    if (d < 34 && this.callT <= 0 && !this.jobs.length && !g.street.talks) {
      const [who, id] = ([['ota', 'ty.k1'], ['mezbon', 'ty.k2'], ['pm1', 'ty.k3'], ['mehmon', 'ty.k4']] as const)[this.calls++ % 4];
      this.call(who, id);
      // they do not wait for each other
      this.callT = this.calls % 4 ? 0.75 + Math.random() * 0.7 : 6 + Math.random() * 3;
    }
  }
  private call(who: string, id: string): void {
    const a = this.cast[who], g = this.g;
    if (!a) return;
    const cam = g.world.camera.position, d = Math.hypot(a.x - cam.x, a.z - cam.z);
    void voice(id, { volume: Math.max(0.2, 1 - d / 46), p: a.p });
    if (!heard(id)) g.hud.bubble(a.x, 2.25, a.z, lineOf(id), 2100, '', a);
  }

  /** A car that comes at them: everybody out of the way, and back again when it has gone. */
  private step(dt: number): void {
    const c = this.g.car, v = Math.abs(c.v), on = this.g.mode === 'drive' && v > 2 && this.near < 26, sg = Math.sign(c.v);
    for (const q of this.folk) {
      const dx = q.a.x - c.x, dz = q.a.z - c.z, ahead = (dx * c.fx + dz * c.fz) * sg, side = dz * c.fx - dx * c.fz;
      if (on && ahead > -1 && ahead < 4 + v * 0.75 && Math.abs(side) < 1.9 && !q.a.walking) {
        const k = side >= 0 ? 1 : -1, far = 2.5 - Math.abs(side) + 0.8;
        q.away = 4 + Math.random() * 2; q.a.pose = 'idle';
        void q.a.walk({ x: q.a.x - c.fz * k * far, z: q.a.z + c.fx * k * far }, 4.6).then(() => { if (q.away > 0) { q.a.pose = 'angry'; q.a.face(c.x, c.z); } });
      } else if (q.away > 0 && (q.away -= dt) <= 0) {
        q.a.pose = 'idle';
        void q.a.walk({ x: q.x, z: q.z }, 1.5).then(() => { q.a.pose = q.pose; q.a.face(q.x + Math.sin(q.h), q.z + Math.cos(q.h)); });
      }
    }
  }

  /** Close enough to go in, and slow enough. */
  get open(): boolean { const g = this.g; return !this.past && !this.inside && !this.jobs.length && this.near < 25 && !!this.cast.mezbon && (g.mode === 'foot' ? !g.foot.loaded && Math.hypot(g.car.x - this.gate.x, g.car.z - this.gate.z) < 80 : g.car.kmh < 7); }

  /** In with the next group, and out again a quarter of an hour later. */
  async enter(): Promise<void> {
    const g = this.g, t0 = g.time, c = g.car, k = this.at, S = (u: number, v: number) => this.spot(u, v);
    this.inside = true; this.past = true;
    g.hud.setHint(null);
    sfx.ok();
    g.curtain(1.4);
    await g.wait(0.6);
    if (this.gone) return;
    if (g.mode === 'foot') g.foot.leave();
    // the boy finds room for the car, too
    const slot = S(-GAP + 3.1, -1.25);
    if (Math.hypot(c.x - slot.x, c.z - slot.z) > 1.5) { c.place(slot.x, slot.z, Math.atan2(k.tx, k.tz)); g.refreshCar(); }
    const doppi = inDoppi(g.me), others = [inDoppi(LOOKS.pm2), inDoppi(LOOKS.aka), inDoppi(randomLook(mulberry32(5), { female: false, age: 'adult' }))];
    const { mezbon, ota, mehmon, pm1 } = this.cast;
    await this.s.among({ mezbon, ota, mehmon, pm1 }, 'mezbon', async (s, on) => {
      const me = on.out(doppi), from = S(-4.3, 0.7);
      me.x = from.x; me.z = from.z; me.face(this.gate.x, this.gate.z, true);
      const [a, b, x] = others.map((l, i) => { const p = S(-6.4 - i * 0.8, 0.45 + (i % 2) * 0.75); return on.add(['pm2', 'aka', 'w3'][i], l, p.x, p.z, Math.atan2(k.tx, k.tz)); });
      const eye = S(2.6, -4.4), to = S(-1.6, 1.2);
      on.shots.from(eye.x, 1.95, eye.z, to.x, 1.35, to.z, 1.02);
      toast(t('c.ty.doppi'), 'info', 3400);
      this.band.set(0.2, 0, 0);
      // they do not wait for each other here either
      this.call('mezbon', 'ty.k2'); void s.wait(0.8).then(() => this.call('pm1', 'ty.k3'), () => undefined); void s.wait(1.7).then(() => this.call('ota', 'ty.k1'), () => undefined);
      const go = (q: Actor, u: number, v: number, sp = 1.55): Promise<void> => q.walk([S(u - 1.1, v * 0.35 + 0.1), S(u, v)], sp).then(() => { q.face(this.gate.x, this.gate.z); q.pose = 'heart'; });
      void go(a, 0.62, 0.78, 1.95); void go(b, -0.95, 0.42, 1.75); void go(x, 0.25, 0.1, 1.7);
      // the host comes to meet them, and is filmed from among the guests; the guests are filmed from the door
      const front = S(-0.35, 2.15), door = S(0.4, 2.85), guest = S(-0.12, 0.8), among = S(0.5, 1.2), film = (y: number, zoom: number): [number, number, number, number, number, number, number] => [door.x, 1.78, door.z, guest.x, y, guest.z, zoom];
      mezbon.pose = 'idle'; void mezbon.walk(front, 1.2).then(() => { mezbon.face(guest.x, guest.z); mezbon.pose = 'heart'; });
      me.shot = film(1.42, 1.16); a.shot = b.shot = film(1.45, 1.05); mezbon.shot = [among.x, 1.68, among.z, front.x, 1.5, front.z, 1.12];
      await s.walk(me, [S(-1.4, -0.05), S(-0.22, 1.1)], 1.6);
      me.face(front.x, front.z); me.pose = 'heart';
      await s.say('ty.m1');
      await s.say('ty.m2', 'ty.m3');
      mezbon.pose = 'shake'; me.pose = 'shake';
      await s.say('ty.h1');
      mezbon.pose = me.pose = 'idle'; mezbon.shot = null;
      void mezbon.walk(S(-1.45, 1.35), 1.4).then(() => { mezbon.face(this.gate.x, this.gate.z); mezbon.pose = 'heart'; });
      const back = S(0.5, -3.3);
      on.shots.from(back.x, 1.8, back.z, this.gate.x, 1.35, this.gate.z, 1.08);
      for (const [q, u] of [[a, -0.4], [b, 0.42], [x, -0.1]] as const) { q.pose = 'idle'; void q.walk([S(u, 1.9), S(u * 0.8, DEEP + 0.9)], 1.35); }
      me.pose = 'idle';
      void me.walk([S(0.05, 1.7), S(0, DEEP + 0.9)], 1.05);
      await s.wait(1.5);
      g.curtain(1.5);
      await s.wait(0.6);
      for (const q of [a, b, x]) { q.x = S(0, 40).x; q.arrive(); }
    });
    if (this.gone) return;
    const good = await this.hall(doppi);
    if (this.gone || !good) return;
    await this.s.among({ mezbon }, 'mezbon', async (s, on) => {
      const me = on.out(doppi), p = S(0.05, 1.85), q = S(-0.75, 0.95);
      const was = this.folk.find((f) => f.a === mezbon)!;
      me.x = p.x; me.z = p.z; mezbon.x = q.x; mezbon.z = q.z;
      me.face(q.x, q.z, true); mezbon.face(p.x, p.z, true); mezbon.pose = 'shake'; me.pose = 'shake';
      this.band.set(0.2, 0, 0);
      await s.say('ty.6');
      mezbon.pose = 'idle'; me.pose = 'idle';
      const list = ['ty.d1', 'ty.e1', 'ty.f1'].filter((_, i) => i === 2 || g.repair.can(TOY.gift[i])), id = list[await s.pick(...list)];
      const gift = id === 'ty.d1' ? TOY.gift[0] : id === 'ty.e1' ? TOY.gift[1] : 0;
      if (gift) { me.pose = 'give'; holdIn(me.p, 'R', held('cash')); await s.wait(0.7); holdIn(me.p, 'R', null); me.pose = 'idle'; g.pay(-gift, 'other'); toast(`${t('c.ty.gift')} · ${som(gift)}`, 'money', 3000); sfx.paper(); }
      if (id === 'ty.e1') { mezbon.pose = 'give'; holdIn(mezbon.p, 'R', held('bag')); }
      await s.say(id === 'ty.d1' ? 'ty.d2' : id === 'ty.e1' ? 'ty.e2' : 'ty.f2');
      if (id === 'ty.e1') { holdIn(mezbon.p, 'R', null); holdIn(me.p, 'R', held('bag')); g.rest(TOY.home); }
      mezbon.pose = 'heart';
      await s.say('ty.7', 'ty.8');
      const eye = S(3.1, -4.2), to = S(-2.6, 0.8);
      on.shots.from(eye.x, 1.9, eye.z, to.x, 1.2, to.z, 1);
      void mezbon.walk({ x: was.x, z: was.z }, 1.2).then(() => { mezbon.pose = 'heart'; mezbon.eye = null; mezbon.face(was.x + Math.sin(was.h), was.z + Math.cos(was.h)); });
      await s.walk(me, [S(-1.3, 0.2), on.at(c.spec.wid / 2 + 0.7, 0.4)], 2.3);
      sfx.door();
    });
    if (this.gone) return;
    this.inside = false;
    this.callT = 3;
    save().courier.weddings++;
    g.rest(TOY.rest);
    g.addTime(TOY.min);
    g.jobs.give(g.time - t0);
    g.kind();
    g.refreshHud();
    toast(t('c.ty.done'), 'good', 3600);
  }

  /** Ten minutes at the long table. False when the shift ended meanwhile. */
  private async hall(me0: PersonLook): Promise<boolean> {
    const g = this.g, s = g.openStage('toyxona'), few = g.quality === 'low', rnd = mulberry32(12), men = (): PersonLook => inDoppi(randomLook(rnd, { female: false, age: rnd() < 0.3 ? 'elder' : 'adult' }));
    this.band.set(0.085, 0, 0.62);
    let noise = 0.5;
    s.kit.moving.push((_t, dt) => { noise -= dt; if (noise <= 0) { noise = 0.9 + Math.random() * 1.3; sfx.plates(); } });
    const eat = (look: PersonLook, x: number, z: number, h: number, who = ''): Actor => { const a = s.add(who, look, x, z, h, 'dine', SEAT); holdIn(a.p, 'R', held('spoon')); return a; };
    const me = eat(me0, HALL.far[3], HALL.z, 0, 'me'), he = eat(inDoppi(LOOKS.mehmon), HALL.far[2], HALL.z, 0, 'mehmon'), ota = eat(LOOKS.ota, -5.42, 0.2, PI / 2, 'ota');
    const rest: Actor[] = [eat(men(), HALL.far[1], HALL.z, 0), eat(men(), HALL.far[0], HALL.z, 0)];
    for (const x of HALL.right.slice(0, few ? 2 : 4)) rest.push(eat(men(), x, HALL.z, 0));
    if (!few) { rest.push(eat(men(), HALL.near[0], HALL.back, PI)); for (const x of HALL.rightNear) rest.push(eat(men(), x, HALL.back, PI)); for (const x of HALL.rear) rest.push(eat(men(), x, HALL.rearZ, 0)); }
    const boy = s.add('xizmatchi', LOOKS.xizmatchi, 5.9, 1.9, -PI / 2);
    holdIn(boy.p, 'R', held('bowl'));
    he.shot = [-1.78, 1.52, 1.3, -2.65, 1.14, HALL.z, 1.12];
    me.shot = [-2.7, 1.52, 1.3, -1.75, 1.14, HALL.z, 1.12];
    ota.shot = [-3.75, 1.6, 1.35, -5.42, 1.16, 0.2, 1.1];
    s.settle();
    s.whole();
    void boy.walk([{ x: 0.3, z: 1.9 }, { x: 0.2, z: -1.0 }], 1.6, 'give');
    await s.wait(1.9);
    await s.say('ty.1', 'ty.2');
    const r = await s.pick('ty.a1', 'ty.b1', 'ty.c1');
    await s.say(['ty.a2', 'ty.b2', 'ty.c2'][r]);
    s.talk.hide();
    if (s.gone) return false;
    s.cut(-0.6, 1.95, 2.1, -2.6, 0.95, -0.3, 1.05);
    void boy.walk([{ x: 0.1, z: 0.2 }, { x: -0.62, z: 0.15 }], 2.1, 'give').then(() => boy.face(me.x, me.z));
    await s.wait(2.3);
    boy.shot = [-2.15, 1.62, 0.95, boy.x, 1.5, boy.z, 1.15]; boy.pose = 'ask';
    await s.say('ty.3');
    void boy.walk({ x: 5.6, z: 1.9 }, 2.2);
    await s.say('ty.4');
    // the eldest says the last word, and everybody holds out his hands
    for (const a of [me, he, ota, ...rest]) { a.pose = 'bless'; holdIn(a.p, 'R', null); }
    await s.say('ty.5');
    s.talk.hide();
    s.cut(0.2, 2.3, 4.6, -1.9, 1.0, -0.6, 1);
    await s.wait(1.3);
    if (s.gone) return false;
    g.curtain(1.5);
    await s.wait(0.6);
    if (s.gone) return false;
    g.closeStage();
    return true;
  }

  dispose(): void {
    if (this.gone) return;
    this.gone = true;
    const g = this.g;
    if (this.hinted) g.hud.setHint(null);
    this.band.stop();
    this.jobs.length = 0;
    for (const q of this.folk) q.a.remove();
    for (const c of this.cars) { g.world.scene.remove(c.mesh.group); c.mesh.free?.(); }
    for (const m of this.toys) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    g.world.scene.remove(this.kit.root);
    this.kit.dispose();
    g.city.loose.splice(g.city.loose.indexOf(this.wall), 1);
    g.peds.shut = null;
  }
  get away(): number { return this.near; }
}
const _v = new THREE.Vector3();
