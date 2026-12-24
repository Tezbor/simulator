// Out of the car: walking to a door, and the people met on the way. A courier is judged by
// how he treats people, so greeting, a handshake, an apology and keeping the peace all count.
import { pick } from '../shared/dom';
import { t } from '../shared/i18n';
import { save } from '../shared/store';
import { sfx } from '../shared/audio';
import { toast } from '../shared/ui';
import { COURIER_FARGO_LOOK, COURIER_LOOK, animatePerson, buildPerson, type Person, type Pose } from '../engine/people';
import { insideSolid, pushOut, type Push, type Solid } from '../engine/solid';
import { CURB_H } from './citymesh';
import type { Game } from './game';
import type { Action } from './hud';
import type { Ped } from './peds';

export class Foot {
  active = false;
  x = 0;
  z = 0;
  y = 0;
  heading = 0;
  private person: Person | null = null;
  private fargo = false;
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

  constructor(private g: Game) {}

  /** Step out on the kerb side. */
  enter(): void {
    const g = this.g;
    if (this.active) return;
    const c = g.car;
    const fargo = save().courier.sticker;
    if (!this.person || fargo !== this.fargo) {
      if (this.person) g.world.scene.remove(this.person.group);
      this.person = buildPerson(fargo ? COURIER_FARGO_LOOK : COURIER_LOOK);
      this.fargo = fargo;
    }
    c.v = 0;
    const rx = -c.fz, rz = c.fx; // the car's right
    this.x = c.x + rx * (c.spec.wid / 2 + 0.9);
    this.z = c.z + rz * (c.spec.wid / 2 + 0.9);
    this.heading = Math.atan2(rx, rz);
    this.yaw = this.heading;
    this.active = true;
    this.forced = null;
    g.world.scene.add(this.person.group);
    sfx.door();
    g.setMode('foot');
    this.place(0);
  }

  /** Back behind the wheel. */
  leave(silent = false): void {
    if (!this.active) return;
    const g = this.g;
    this.active = false;
    this.carrying = false;
    this.forced = null;
    if (this.person) g.world.scene.remove(this.person.group);
    if (silent) return;
    sfx.door();
    g.camYaw = g.car.heading;
    g.setMode('drive');
    g.jobs.onEnterCar();
  }

  carry(on: boolean): void { this.carrying = on; }
  pose(p: Pose): void { this.forced = p === 'idle' ? null : p; }

  private place(dt: number): void {
    const p = this.person;
    if (!p) return;
    p.group.position.set(this.x, this.y, this.z);
    p.group.rotation.y = this.heading;
    p.pose = this.forced ?? (this.carrying ? 'carry' : 'idle');
    animatePerson(p, dt, this.speed);
  }

  update(dt: number): void {
    const g = this.g;
    const m = g.input.move;
    const l = Math.hypot(m.x, m.y);
    this.speed = 0;
    if (l > 0.12 && !this.talking) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const dx = fx * m.y + -fz * m.x;
      const dz = fz * m.y + fx * m.x;
      const sp = 3.5 * Math.min(1, l) * (this.carrying ? 0.88 : 1);
      this.x += dx * sp * dt;
      this.z += dz * sp * dt;
      this.heading = Math.atan2(dx, dz);
      this.speed = sp;
      // walls
      const bs = g.city.collidersNear(this.x, this.z, this.boxes);
      for (const b of bs) {
        if (pushOut(b, this.x, this.z, 0.38, this.wall)) { this.x += this.wall.nx * this.wall.pen; this.z += this.wall.nz * this.wall.pen; }
      }
      // the car
      const c = g.car;
      const cdx = this.x - c.x, cdz = this.z - c.z;
      const cd = Math.hypot(cdx, cdz);
      const cr = c.spec.wid / 2 + 0.45;
      if (cd < cr && cd > 1e-3) { this.x = c.x + (cdx / cd) * cr; this.z = c.z + (cdz / cd) * cr; }
      const bd = g.city.bounds;
      this.x = Math.max(bd.x0, Math.min(bd.x1, this.x));
      this.z = Math.max(bd.z0, Math.min(bd.z1, this.z));
      this.stepT -= dt;
      if (this.stepT <= 0) { this.stepT = 0.34; sfx.step(); }
      // the view swings round behind, unless the courier is walking towards it
      let dy = this.heading - this.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      if (Math.abs(dy) < 2.2) this.yaw += dy * Math.min(1, dt * 1.3);
    }
    this.y += (g.city.heightAt(this.x, this.z, CURB_H) - this.y) * Math.min(1, dt * 12);
    this.place(dt);

    // a grumbler close by starts it himself
    if (!this.talking && g.blocking === 0) {
      const r = g.peds.nearest(this.x, this.z, 2.1, 'rude');
      if (r && !r.done && r !== this.rudeSeen) { this.rudeSeen = r; void this.rude(r); }
    }
  }

  camera(dt: number): void {
    const g = this.g;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let back = g.world.camera.aspect < 1 ? 6.4 : 5.4;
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
    g.world.camera.position.set(this.x - fx * back, this.y + 3.5 + 2.6 * k, this.z - fz * back);
    g.world.camera.lookAt(this.x + fx * 1.5, this.y + 1.25 - 0.4 * k, this.z + fz * 1.5);
  }

  // ---- buttons -----------------------------------------------------------------------------------

  actions(out: Action[]): void {
    const g = this.g;
    if (g.mode === 'drive') {
      if (g.car.kmh < 1.5 && !g.services.busy() && !g.jobs.busy()) out.push({ id: 'out', label: t('c.act.out'), cls: 'btn-dark', run: () => this.enter() });
      return;
    }
    if (g.mode !== 'foot' || this.talking) return;
    const ped = g.peds.nearest(this.x, this.z, 2.7);
    if (ped && !ped.done && !out.length) {
      if (ped.role === 'fight') out.push({ id: 'calm', label: t('c.act.calm'), run: () => void this.fight(ped) });
      else if (ped.role === 'friend') out.push({ id: 'friend', label: t('c.act.hello'), run: () => void this.friend(ped) });
      else if (ped.role === 'none' && (ped.state === 'walk' || ped.state === 'idle')) out.push({ id: 'hi', label: t('c.act.hello'), cls: 'btn-dark', run: () => this.greet(ped) });
    }
    const c = g.car;
    if (Math.hypot(this.x - c.x, this.z - c.z) < c.spec.len / 2 + 1.6) out.push({ id: 'in', label: t('c.act.in'), cls: out.length ? 'btn-dark' : 'btn-go', run: () => this.leave() });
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

  private async hit(ped: Ped): Promise<void> {
    const g = this.g;
    this.face(ped);
    this.pose('punch');
    sfx.punch();
    g.flash('hit');
    g.peds.knock(ped, 5);
    await g.wait(1);
    this.pose('idle');
    if (ped.partner) g.peds.clearRole(ped.partner);
    g.peds.clearRole(ped);
    ped.state = 'down';
    g.services.assault();
  }

  dispose(): void {
    if (this.person) this.g.world.scene.remove(this.person.group);
    this.person = null;
    this.active = false;
  }
}
