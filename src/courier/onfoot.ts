// Out of the car: walking, running and jumping, over kerbs and over cars, to a door or wherever he likes,
// and the people met on the way. A courier is judged by how he treats people, so greeting, a handshake,
// an apology and keeping the peace all count.
import * as THREE from 'three';
import { pick } from '../shared/dom';
import { num, t } from '../shared/i18n';
import { save } from '../shared/store';
import { sfx } from '../shared/audio';
import { toast } from '../shared/ui';
import { vibrate } from '../shared/dom';
import { RISE, animatePerson, buildPerson, type Person, type PersonLook, type Pose } from '../engine/people';
import { insideSolid, pushOut, type Push, type Solid } from '../engine/solid';
import { bodiesNear, topAt, type Body } from './bodies';
import { CURB_H } from './citymesh';
import { WALK } from './config';
import type { Game } from './game';
import type { Action } from './hud';
import type { Ped } from './peds';

function angle(a: number): number { return Math.atan2(Math.sin(a), Math.cos(a)); }

const _eye = new THREE.Vector3(), _look = new THREE.Vector3();

export class Foot {
  active = false;
  x = 0;
  z = 0;
  y = 0;
  heading = 0;
  person: Person | null = null;
  private look: PersonLook | null = null;
  private carrying = false;
  private forced: Pose | null = null;
  private yaw = 0;
  private wall: Push = { nx: 0, nz: 0, pen: 0 };
  private boxes: Solid[] = [];
  private camBoxes: Solid[] = [];
  private speed = 0;
  private stepT = 0;
  private talking = false;
  private camLift = 0;
  private rudeSeen: Ped | null = null;
  // how he moves, metres a second; off the ground while `air`
  vx = 0;
  vz = 0;
  private vy = 0;
  private air = false;
  private wantJump = 0;
  private edge = 0;
  /** seconds he still lies on the ground */
  down = 0;
  /** seconds he still staggers from a blow; seconds he still holds his side */
  reel = 0;
  private ache = 0;
  /** a sore knee slows him for a moment */
  private sore = 0;
  private around: Body[] = [];
  /** the car he stands on, and where it was a moment ago */
  private on: { ref: object; x: number; z: number; heading: number; t: number } | null = null;
  private camY = 0;
  private camFar = 0;
  private camSide = 0;

  constructor(private g: Game) {}

  /** Step out on the kerb side. */
  enter(): void {
    const g = this.g;
    if (this.active) return;
    const c = g.car;
    const look = g.me;
    if (!this.person || look !== this.look) {
      if (this.person) g.world.scene.remove(this.person.group);
      this.person = buildPerson(look);
      this.look = look;
    }
    c.v = 0;
    const rx = -c.fz, rz = c.fx; // the car's right
    this.x = c.x + rx * (c.spec.wid / 2 + 0.9);
    this.z = c.z + rz * (c.spec.wid / 2 + 0.9);
    this.heading = Math.atan2(rx, rz);
    this.yaw = this.heading;
    this.active = true;
    this.forced = null;
    this.vx = this.vz = this.vy = 0;
    this.air = false;
    this.down = this.sore = this.wantJump = 0;
    this.on = null;
    this.y = this.camY = g.city.heightAt(this.x, this.z, CURB_H);
    g.world.scene.add(this.person.group);
    sfx.door();
    g.setMode('foot');
    g.brawl.begin();
    this.place(0);
  }

  /** Back behind the wheel. */
  leave(silent = false): void {
    if (!this.active) return;
    const g = this.g;
    g.brawl.empty();
    this.active = false;
    this.carrying = false;
    this.forced = null;
    this.aimAt = null;
    if (this.person) { this.person.air = 0; g.world.scene.remove(this.person.group); }
    if (silent) return;
    sfx.door();
    g.camYaw = g.car.heading;
    g.setMode('drive');
    g.jobs.onEnterCar();
  }

  /** `n`: how high the pile is. */
  carry(on: boolean, n = 1): void { this.carrying = on; if (on) { this.g.brawl.empty(); this.pile(n); } }
  private pile(n: number): void {
    const box = this.person?.parcel;
    if (!box) return;
    if (n > 1 && !box.children.length) for (let i = 1; i < 3; i++) {
      const m = new THREE.Mesh(box.geometry, box.material);
      m.position.set(i % 2 ? 0.03 : -0.02, 0.285 * i, i % 2 ? 0.02 : -0.01); m.rotation.y = i % 2 ? 0.22 : -0.14; m.scale.setScalar(1 - i * 0.07);
      m.castShadow = box.castShadow;
      box.add(m);
    }
    box.children.forEach((m, i) => { m.visible = i < n - 1; });
  }
  /** A parcel in both arms. */
  get loaded(): boolean { return this.carrying; }
  pose(p: Pose): void { this.forced = p === 'idle' ? null : p; }
  /** Nothing keeps him from doing as he likes. */
  /** somebody talks to him, or he is busy with something */
  get held(): boolean { return this.active && this.talking; }
  get free(): boolean { return this.active && !this.talking && this.down <= 0 && this.g.mode === 'foot'; }
  get flying(): boolean { return this.air; }
  get pace(): number { return this.speed; }

  jump(): void { this.wantJump = 0.16; }
  /** Somebody has a word with him. */
  hold(on: boolean): void { this.talking = on; if (on) { this.vx = this.vz = 0; this.wantJump = 0; } }

  /** Whom he aims at with a parcel: he stands and looks there, and the stick only turns the throw. */
  aimAt: { x: number; z: number } | null = null;

  /** Put down somewhere else, while nobody is looking. */
  put(x: number, z: number, heading: number): void {
    this.x = x; this.z = z; this.heading = this.yaw = heading; this.vx = this.vz = 0;
    this.y = this.camY = this.g.city.heightAt(x, z, CURB_H);
  }

  /** Turn to a point, and a step towards it. */
  turnTo(x: number, z: number, step = 0): void {
    this.heading = Math.atan2(x - this.x, z - this.z);
    if (step) { this.vx += Math.sin(this.heading) * step; this.vz += Math.cos(this.heading) * step; }
  }

  /** Off his feet, thrown along (vx, vz). */
  fall(sec: number, vx = 0, vz = 0, up = 0): void {
    this.down = Math.max(this.down, sec + RISE * 0.8);
    this.vx = vx; this.vz = vz;
    if (up > 0) { this.vy = up; this.air = true; }
    this.on = null;
    this.g.brawl.dropped();
  }

  /** What he stands on at a point: the ground, or a car that is not too high to step on to. */
  private floor(x: number, z: number, y: number): { h: number; b: Body | null } {
    let h = this.g.city.heightAt(x, z, CURB_H), on: Body | null = null;
    for (const b of this.around) {
      const fx = Math.sin(b.heading), fz = Math.cos(b.heading), dx = x - b.x, dz = z - b.z, al = dx * fx + dz * fz, si = dx * fz - dz * fx;
      if (Math.abs(al) > b.len / 2 + 0.08 || Math.abs(si) > b.wid / 2 + 0.05) continue;
      const top = topAt(b, al);
      if (top <= y + WALK.stepUp && top > h) { h = top; on = b; }
    }
    return { h, b: on };
  }

  /** Cars are walls, unless he is high enough; one that comes fast throws him off his feet. */
  private bump(): void {
    const g = this.g, r = 0.3;
    for (const b of this.around) {
      const fx = Math.sin(b.heading), fz = Math.cos(b.heading), dx = this.x - b.x, dz = this.z - b.z, al = dx * fx + dz * fz, si = dx * fz - dz * fx, hl = b.len / 2 + r, hw = b.wid / 2 + r;
      if (Math.abs(al) > hl || Math.abs(si) > hw || topAt(b, al) <= this.y + WALK.stepUp) continue;
      if (b.v > WALK.struck && al > b.len * 0.2 && this.down <= 0) { g.brawl.runOver(b, fx, fz); return; }
      const pl = hl - Math.abs(al), ps = hw - Math.abs(si), nl = pl < ps ? Math.sign(al) || 1 : 0, ns = pl < ps ? 0 : Math.sign(si) || 1, k = Math.min(pl, ps, 0.5);
      this.x += (fx * nl + fz * ns) * k; this.z += (fz * nl - fx * ns) * k;
    }
  }

  private land(v: number, b: Body | null): void {
    const g = this.g;
    this.air = false;
    this.vy = 0;
    if (v > 1.5) { sfx.land(Math.min(1, v / 9)); if (!b) g.fume.dust(this.x, this.y, this.z, 0, 0, Math.min(0.5, v / 18)); }
    if (b && v > 2) g.brawl.stoodOn(b, v);
    if (v > WALK.knee && this.down <= 0) { this.sore = 0.9; if (g.mouth.say('x.m4', this.at, 'b-me')) g.hurt(3); }
  }
  /** where words over his head belong */
  readonly at = ((f: Foot) => ({ get x() { return f.x; }, get y() { return f.y; }, get z() { return f.z; }, get p() { return f.person; } }))(this);

  /** Lights out, and awake again next to the car. */
  async faint(): Promise<void> {
    const g = this.g;
    if (this.talking) return;
    this.talking = true;
    this.down = 99;
    sfx.faint();
    vibrate([90, 60, 200]);
    await g.wait(0.7);
    g.curtain(2.6);
    await g.wait(1.2);
    const c = g.car;
    this.x = c.x - c.fz * (c.spec.wid / 2 + 0.9); this.z = c.z + c.fx * (c.spec.wid / 2 + 0.9);
    this.heading = this.yaw = Math.atan2(-c.fz, c.fx);
    this.vx = this.vz = this.vy = 0; this.air = false; this.on = null;
    this.y = this.camY = g.city.heightAt(this.x, this.z, CURB_H);
    g.health = 60;
    g.addTime(20);
    g.peds.calm();
    const gone = Math.min(50_000, Math.max(0, Math.round(save().courier.money / 20_000) * 1000));
    await g.wait(0.9);
    this.down = 0;
    this.talking = false;
    if (gone > 0) g.pay(-gone, 'other', true);
    toast(gone > 0 ? t('c.fr.faintPaid', num(gone)) : t('c.fr.faint'), 'bad', 5200);
  }

  private place(dt: number): void {
    const p = this.person;
    if (!p) return;
    p.group.position.set(this.x, this.y, this.z);
    p.group.rotation.y = this.heading;
    p.pose = this.down > 0 ? (this.down > RISE ? 'fallen' : 'rise') : this.reel > 0 && !this.loaded ? 'reel' : this.forced ?? (this.carrying ? 'carry' : this.ache > 0 && this.speed < 0.5 ? 'ache' : 'idle');
    const up = this.air && this.down <= 0 ? 1 : 0;
    p.air = up ? Math.min(1, (p.air ?? 0) + dt * 9) : Math.max(0, (p.air ?? 0) - dt * 12);
    animatePerson(p, dt, this.air ? 0 : this.speed);
  }

  update(dt: number): void {
    const g = this.g, m = g.input.move, l = Math.hypot(m.x, m.y);
    bodiesNear(g, this.x, this.z, 3, this.around);
    this.sore -= dt;
    this.wantJump -= dt;
    if (this.down > 0 && this.down <= dt) this.ache = 1.8;
    this.down -= dt; this.reel -= dt; this.ache -= dt;
    const host = g.jobs.guest, aim = this.aimAt, free = !this.talking && this.down <= 0 && !host && !aim && !g.party.on;
    if (host || aim) { const q = (host ?? aim)!; this.heading += angle(Math.atan2(q.x - this.x, q.z - this.z) - this.heading) * Math.min(1, dt * 9); }
    if (aim) this.yaw += angle(this.heading - this.yaw) * Math.min(1, dt * 3.4);
    // two people talk at a door: the thumbs have nothing to do
    if (g.mode === 'foot' && g.blocking === 0 && (g.input.mode === 'none') !== !!host) g.input.setMode(host ? 'none' : 'foot');

    // a car that drives on with him on its roof takes him along
    const on = this.on;
    if (on) {
      const b = this.around.find((q) => q.ref === on.ref);
      if (b) {
        const da = b.heading - on.heading, dx = this.x - on.x, dz = this.z - on.z, c = Math.cos(da), k = Math.sin(da);
        this.x = b.x + dx * c + dz * k; this.z = b.z - dx * k + dz * c;
        this.heading += da; this.yaw += da;
        on.x = b.x; on.z = b.z; on.heading = b.heading; on.t += dt;
        if (Math.abs(b.v) > WALK.slip && this.down <= 0) { const v = Math.abs(b.v); this.fall(1.7, Math.sin(b.heading) * v * 0.7 + Math.cos(b.heading) * 2.5, Math.cos(b.heading) * v * 0.7 - Math.sin(b.heading) * 2.5, 2.2); g.hurt(14); g.mouth.say('x.m4', this.at, 'b-me'); }
        else if (b.car && on.t > 0.4) g.brawl.riding(b);
      } else this.on = null;
    }

    // which way, and how fast
    let wx = 0, wz = 0;
    if (free && l > 0.12) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), dx = fx * m.y - fz * m.x, dz = fz * m.y + fx * m.x;
      let sp = g.input.run ? WALK.run : WALK.walk * Math.min(1, l);
      if (this.carrying) sp *= g.input.run ? WALK.loadedRun : 0.88;
      if (g.brawl.heavy) sp *= 0.88;
      if (this.sore > 0) sp *= 0.45;
      if (g.energy < 12) sp *= 0.75;
      wx = (dx / l) * sp; wz = (dz / l) * sp;
      const want = Math.atan2(dx, dz);
      if (!g.brawl.striking) this.heading += angle(want - this.heading) * Math.min(1, dt * 15);
      // the view swings round behind, unless the courier is walking towards it
      const dy = angle(want - this.yaw);
      if (Math.abs(dy) < 2.2) this.yaw += dy * Math.min(1, dt * (g.input.run ? 1.8 : 1.3));
    }
    const grip = this.air ? 2.2 : this.down > 0 ? 2.6 : 13;
    const k = 1 - Math.exp(-dt * grip);
    this.vx += (wx - this.vx) * k; this.vz += (wz - this.vz) * k;
    this.speed = Math.hypot(this.vx, this.vz);
    if (this.speed < 0.05) { this.vx = this.vz = this.speed = 0; }

    this.edge -= dt;
    if (!this.air) this.edge = 0.1;
    if (this.wantJump > 0 && free && this.edge > 0) {
      this.wantJump = 0; this.edge = 0;
      this.vy = this.sore > 0 ? WALK.jump * 0.6 : WALK.jump;
      this.air = true; this.on = null;
      sfx.jump();
    }

    this.x += this.vx * dt; this.z += this.vz * dt;
    if (this.speed > 0 || this.around.length) {
      const bs = g.mesh.posts(this.x, this.z, g.city.collidersNear(this.x, this.z, this.boxes));
      for (const b of bs) if (pushOut(b, this.x, this.z, 0.38, this.wall)) { this.x += this.wall.nx * this.wall.pen; this.z += this.wall.nz * this.wall.pen; }
      this.bump();
      const bd = g.city.bounds;
      this.x = Math.max(bd.x0, Math.min(bd.x1, this.x));
      this.z = Math.max(bd.z0, Math.min(bd.z1, this.z));
    }

    const { h, b } = this.floor(this.x, this.z, this.y);
    if (this.air) {
      this.vy -= WALK.gravity * dt;
      this.y += this.vy * dt;
      if (this.y <= h && this.vy <= 0) { const v = -this.vy; this.y = h; this.land(v, b); }
    } else if (this.y - h > 0.42) { this.air = true; this.vy = 0; this.on = null; }
    else this.y += (h - this.y) * Math.min(1, dt * 16);
    if (!this.air) { if (!b) this.on = null; else if (this.on?.ref !== b.ref) this.on = { ref: b.ref, x: b.x, z: b.z, heading: b.heading, t: 0 }; }

    if (!this.air && this.speed > 0.6 && this.down <= 0) {
      this.stepT -= dt;
      if (this.stepT <= 0) { this.stepT = this.speed > 4.4 ? 0.235 : 0.34; if (this.on) sfx.tin(0.35); else sfx.step(this.speed > 4.4 ? 1.8 : 1); }
    }
    this.place(dt);

    // a grumbler close by starts it himself
    if (free && this.speed < 4.4 && g.blocking === 0 && !g.services.busy() && !g.peds.after) {
      const r = g.peds.nearest(this.x, this.z, 2.1, 'rude');
      if (r && !r.done && r !== this.rudeSeen) { this.rudeSeen = r; void this.rude(r); }
    }
  }

  camera(dt: number): void {
    const g = this.g;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    // a little further back when he runs; and the eye does not hop along with every jump
    this.camFar += ((this.speed > 4.4 ? 1 : 0) - this.camFar) * Math.min(1, dt * 2.4);
    this.camY += (this.y - this.camY) * Math.min(1, dt * (this.air ? 3.2 : 7));
    g.world.zoom(1 - this.camFar * 0.07);
    let back = (g.world.camera.aspect < 1 ? 6.4 : 5.4) + this.camFar * 0.7;
    for (let i = 0; i < 4; i++) {
      const cx = this.x - fx * back, cz = this.z - fz * back;
      const bs = g.city.collidersNear(cx, cz, this.camBoxes);
      if (!bs.some((b) => insideSolid(b, cx, cz, 0.6))) break;
      back *= 0.7;
    }
    // the parked car must not fill the view: look over its roof instead
    const c = g.car;
    const near = Math.hypot(this.x - fx * back - c.x, this.z - fz * back - c.z) < c.spec.len / 2 + 1.1;
    this.camLift += ((near ? 1 : 0) - this.camLift) * Math.min(1, dt * 5);
    const k = this.camLift;
    back *= 1 - 0.45 * k;
    // a lamp post or a trunk between the eye and him: the eye steps to the side
    let side = 0;
    this.camBoxes.length = 0;
    for (const b of g.mesh.posts(this.x - fx * back * 0.7, this.z - fz * back * 0.7, this.camBoxes)) {
      const dx = (b.x0 + b.x1) / 2 - this.x, dz = (b.z0 + b.z1) / 2 - this.z, al = -(dx * fx + dz * fz) / back, off = -dx * fz + dz * fx, clear = (b.x1 - b.x0) / 2 + 0.42;
      if (al < 0.3 || al > 1.25 || Math.abs(off - this.camSide * al) > clear + 0.12) continue;
      const s = (off - (Math.sign(off - this.camSide * al) || 1) * clear) / al;
      if (Math.abs(s) < 2.4 && Math.abs(s) > Math.abs(side)) side = s;
    }
    this.camSide += (side - this.camSide) * Math.min(1, dt * (side ? 9 : 1.6));
    const q = g.jolt(dt), sx = -fz * this.camSide, sz = fx * this.camSide;
    g.world.camera.position.set(this.x - fx * back + sx + q.x, this.camY + 3.5 + 2.6 * k + q.y, this.z - fz * back + sz);
    _look.set(this.x + fx * 1.5, this.camY + 1.25 - 0.4 * k, this.z + fz * 1.5);
    this.atDoor(dt);
    this.atThrow(dt);
    this.atShow(dt);
    g.world.camera.lookAt(_look);
  }

  /** He dances: the eye comes round to the front and goes slowly on round him. */
  private atShow(dt: number): void {
    const g = this.g, k0 = g.party.k;
    if (k0 <= 0) { this.showA = 0; return; }
    this.showA += dt * 0.2;
    const k = k0 * k0 * (3 - 2 * k0), a = this.heading + 0.42 + Math.sin(this.showA) * 0.5;
    let r = g.world.camera.aspect < 1 ? 4.3 : 3.7;
    for (let i = 0; i < 4; i++) { const cx = this.x + Math.sin(a) * r, cz = this.z + Math.cos(a) * r; if (!g.city.collidersNear(cx, cz, this.camBoxes).some((b) => insideSolid(b, cx, cz, 0.35))) break; r *= 0.75; }
    // goes round, not through him
    const y = this.camY + 1.65, x = this.x + Math.sin(a) * r, z = this.z + Math.cos(a) * r, side = Math.sin(Math.PI * k) * 2.4;
    g.world.camera.position.lerp(_eye.set(x, y, z), k);
    g.world.camera.position.x += Math.cos(a) * side; g.world.camera.position.z -= Math.sin(a) * side;
    _look.lerp(_eye.set(this.x, this.camY + 1.0, this.z), k);
  }
  private showA = 0;

  /** He takes aim: the eye goes round to his side, so that he, the way through the air and the one who waits are all in view. */
  private atThrow(dt: number): void {
    const g = this.g, to = g.throwing.view, d = this.goal;
    if (to) { d.x = to.x; d.z = to.z; }
    this.goalK += ((to ? 1 : 0) - this.goalK) * Math.min(1, dt * 3);
    if (this.goalK < 0.01) return;
    const l = Math.max(1, Math.hypot(d.x - this.x, d.z - this.z)), fx = (d.x - this.x) / l, fz = (d.z - this.z) / l, tall = g.world.camera.aspect < 1;
    let back = 2.5 + l * 0.16, side = tall ? 1.35 : 2.1;
    for (let i = 0; i < 3; i++) {
      const cx = this.x - fx * back - fz * side, cz = this.z - fz * back + fx * side;
      if (!g.city.collidersNear(cx, cz, this.camBoxes).some((b) => insideSolid(b, cx, cz, 0.3))) break;
      back *= 0.7; side *= 0.7;
    }
    const k = this.goalK * this.goalK * (3 - 2 * this.goalK), m = l * 0.62;
    g.world.camera.position.lerp(_eye.set(this.x - fx * back - fz * side, this.camY + 2.05, this.z - fz * back + fx * side), k);
    _look.lerp(_eye.set(this.x + fx * m - fz * side * 0.12, this.camY + 1.5, this.z + fz * m + fx * side * 0.12), k);
  }
  private goalK = 0;
  private goal = { x: 0, z: 0 };

  /** He knocks: the eye comes closer and looks over his shoulder at the door and at whoever opens it. */
  private atDoor(dt: number): void {
    const g = this.g, who = g.jobs.guest, d = this.hostAt;
    if (who) { d.x = who.x; d.z = who.z; d.h = who.h; }
    this.hostK += ((who ? 1 : 0) - this.hostK) * Math.min(1, dt * 3.2);
    if (this.hostK < 0.01) return;
    let fx = d.x - this.x, fz = d.z - this.z;
    const l = Math.hypot(fx, fz);
    if (l < 0.9) { fx = -Math.sin(d.h); fz = -Math.cos(d.h); } else { fx /= l; fz /= l; }
    let back = 1.75;
    for (let i = 0; i < 3; i++) {
      const cx = this.x - fx * back, cz = this.z - fz * back;
      if (!g.city.collidersNear(cx, cz, this.camBoxes).some((b) => insideSolid(b, cx, cz, 0.3))) break;
      back *= 0.7;
    }
    const k = this.hostK * this.hostK * (3 - 2 * this.hostK);
    g.world.camera.position.lerp(_eye.set(this.x - fx * back - fz * 0.82, this.camY + 1.92, this.z - fz * back + fx * 0.82), k);
    _look.lerp(_eye.set(d.x + fz * 0.12, this.camY + 1.34, d.z - fx * 0.12), k);
  }
  private hostK = 0;
  private hostAt = { x: 0, z: 0, h: 0 };

  // ---- buttons -----------------------------------------------------------------------------------

  actions(out: Action[]): void {
    const g = this.g;
    if (g.mode === 'drive') {
      if (g.car.kmh < 1.5 && !g.jobs.busy()) out.push({ id: 'out', label: t('c.act.out'), cls: 'btn-dark', run: () => this.enter() });
      return;
    }
    if (g.mode !== 'foot' || !this.free || g.party.on) return;
    const ped = g.peds.nearest(this.x, this.z, 2.7);
    if (ped && !ped.done && !out.length && this.speed < 4.4) {
      if (ped.role === 'fight') out.push({ id: 'calm', label: t('c.act.calm'), run: () => void this.fight(ped) });
      else if (ped.role === 'friend') out.push({ id: 'friend', label: t('c.act.hello'), run: () => void this.friend(ped) });
      else if (ped.role === 'none' && (ped.state === 'walk' || ped.state === 'idle')) out.push({ id: 'hi', label: t('c.act.hello'), cls: 'btn-dark', run: () => this.greet(ped) });
    }
    const c = g.car;
    if (!g.wreck.dead && Math.hypot(this.x - c.x, this.z - c.z) < c.spec.len / 2 + 1.6) out.push({ id: 'in', label: t('c.act.in'), cls: out.length ? 'btn-dark' : 'btn-go', run: () => { if (g.brawl.lost) toast(t('c.fr.left'), 'bad', 3200); else this.leave(); } });
  }

  private face(ped: Ped): void {
    ped.heading = Math.atan2(this.x - ped.x, this.z - ped.z);
    this.heading = Math.atan2(ped.x - this.x, ped.z - this.z);
  }

  private say(ped: Ped, key: string, cls = ''): void {
    this.g.hud.bubble(ped.x, 2.25, ped.z, t(key), 2800, cls);
  }

  private me(key: string): void {
    this.g.hud.bubble(this.x, 2.3, this.z, t(key), 2400, 'b-me');
  }

  private greet(ped: Ped): void {
    const g = this.g;
    this.face(ped);
    this.pose('wave');
    this.me('c.say.salomShort');
    ped.state = 'idle';
    ped.t = 2.4;
    ped.p.pose = 'wave';
    ped.done = true;
    sfx.ok();
    window.setTimeout(() => { this.say(ped, pick(['c.ped.reply0', 'c.ped.reply1', 'c.ped.reply2'])); this.pose('idle'); }, 700);
    g.kind();
  }

  private async friend(ped: Ped): Promise<void> {
    const g = this.g;
    this.talking = true;
    this.face(ped);
    ped.state = 'busy';
    this.say(ped, 'c.friend.line');
    const r = await g.choose(t('c.friend.title'), t('c.friend.text'), [
      { label: t('c.say.shake'), cls: 'btn btn-go' },
      { label: t('c.friend.wave'), cls: 'btn' },
    ]);
    if (r === 0) {
      this.pose('shake');
      ped.p.pose = 'shake';
      sfx.ok();
      await g.wait(1.3);
      this.say(ped, 'c.friend.bye');
      g.rest(8);
      g.kind();
      toast(t('c.friend.done'), 'good');
    } else { this.pose('wave'); await g.wait(0.8); }
    this.pose('idle');
    ped.done = true;
    g.peds.clearRole(ped);
    this.talking = false;
  }

  private async fight(ped: Ped): Promise<void> {
    const g = this.g;
    const other = ped.partner;
    this.talking = true;
    this.say(ped, 'c.fight.a', 'b-angry');
    if (other) window.setTimeout(() => this.say(other, 'c.fight.b', 'b-angry'), 500);
    const r = await g.choose(t('c.fight.title'), t('c.fight.text'), [
      { label: t('c.fight.calm'), cls: 'btn btn-go' },
      { label: t('c.fight.pass'), cls: 'btn' },
      { label: t('c.say.hit'), cls: 'btn btn-danger' },
    ]);
    if (r === 0) {
      this.pose('wave');
      this.me('c.fight.calmLine');
      await g.wait(1.2);
      if (Math.random() < 0.8) {
        ped.p.pose = 'shake';
        if (other) other.p.pose = 'shake';
        sfx.fanfare();
        await g.wait(1.3);
        this.say(ped, 'c.fight.thanks');
        g.kind();
        g.kind();
        save().courier.life.calmed++;
        g.prog.check();
        g.rest(6);
        toast(t('c.fight.done'), 'good', 3400);
        ped.done = true;
        if (other) { other.done = true; g.peds.clearRole(other); }
        g.peds.clearRole(ped);
      } else {
        this.say(ped, 'c.fight.no', 'b-angry');
        g.energy = Math.max(0, g.energy - 4);
        toast(t('c.fight.fail'), 'info', 3200);
      }
      this.pose('idle');
    } else if (r === 2) await this.hit(ped);
    this.talking = false;
  }

  private async rude(ped: Ped): Promise<void> {
    const g = this.g;
    this.talking = true;
    ped.state = 'busy';
    this.face(ped);
    ped.p.pose = 'angry';
    this.say(ped, 'c.rudeped.line', 'b-angry');
    const r = await g.choose(t('c.rudeped.title'), t('c.rudeped.text'), [
      { label: t('c.say.sorry'), cls: 'btn btn-go' },
      { label: t('c.rudeped.ignore'), cls: 'btn' },
      { label: t('c.say.hit'), cls: 'btn btn-danger' },
    ]);
    if (r === 0) {
      this.me('c.say.sorryShort');
      await g.wait(0.9);
      this.say(ped, 'c.rudeped.ok');
      g.kind();
      toast(t('c.rudeped.done'), 'good', 3000);
    } else if (r === 2) { await this.hit(ped); this.talking = false; return; }
    ped.done = true;
    g.peds.clearRole(ped);
    this.talking = false;
  }

  /** The answer to a quarrel that is not recommended. */
  private async hit(ped: Ped): Promise<void> {
    const other = ped.partner;
    if (other) this.g.peds.clearRole(other);
    this.g.peds.clearRole(ped);
    this.talking = false;
    this.g.brawl.blow(ped);
    await this.g.wait(0.6);
  }

  dispose(): void {
    if (this.person) this.g.world.scene.remove(this.person.group);
    this.person = null;
    this.active = false;
  }
}
