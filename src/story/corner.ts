// A scene in the open street: people with lines to say, a camera that follows whoever speaks, a car or two.
import type { Game } from '../courier/game';
import type { Person, PersonLook } from '../engine/people';
import { buildCar, type CarLook, type CarMesh, MODEL_DIMS } from '../engine/cars';
import { Actor, Shots } from '../life/actors';
import { Talk } from '../talk/talk';

export interface Spot { x: number; z: number }

export class Corner {
  cast: Record<string, Actor> = {};
  shots: Shots;
  talk: Talk;
  side = 1;
  /** pictures that belong to certain lines, instead of the speaker's face */
  view: Record<string, () => void> = {};
  gone = false;
  private hasty = false;
  private last = '';
  private cars: { mesh: CarMesh; x: number; z: number; heading: number; v: number; go: number; roll: number }[] = [];
  private waits: (() => void)[] = [];

  constructor(private g: Game) {
    g.setMode('scene');
    g.hushCar();
    g.hud.show('scene');
    this.shots = new Shots(g.place);
    this.talk = new Talk(g.el, { wait: (s) => this.wait(s), with: (who, id) => this.film(who, id) });
    g.camScene = (dt) => this.update(dt);
  }

  private update(dt: number): void {
    for (const k in this.cast) this.cast[k].update(dt);
    for (const c of this.cars) {
      if (c.go) { c.v = Math.min(c.go, c.v + dt * 4.2); c.x += Math.sin(c.heading) * c.v * dt; c.z += Math.cos(c.heading) * c.v * dt; c.roll += (c.v * dt) / 0.36; c.mesh.pose?.(0, c.roll, c.roll); }
      c.mesh.group.position.set(c.x, this.g.city.heightAt(c.x, c.z, 0), c.z);
    }
    // nobody else drives through the picture
    const c0 = this.cars[0];
    if (c0) this.g.traffic.hideNear(c0.x, c0.z, this.g.world.camera.position.distanceTo(c0.mesh.group.position) + 9);
    this.shots.update(dt);
  }

  add(who: string, look: PersonLook, p: Spot, to?: Spot): Actor {
    const a = new Actor(this.g.place, look, p.x, p.z, to ? Math.atan2(to.x - p.x, to.z - p.z) : 0);
    this.cast[who] = a;
    return a;
  }
  drop(who: string): void { this.cast[who]?.remove(); delete this.cast[who]; }

  car(model: keyof typeof MODEL_DIMS, look: CarLook, p: Spot, heading: number): { v: number; go: number } {
    const mesh = buildCar(MODEL_DIMS[model], { ...look, liveWheels: true });
    mesh.group.rotation.y = heading;
    this.g.world.scene.add(mesh.group);
    const c = { mesh, x: p.x, z: p.z, heading, v: 0, go: 0, roll: 0 };
    this.cars.push(c);
    return c;
  }

  private film(who: string, id: string): Person | null {
    const a = this.cast[who];
    if (this.view[id]) { this.view[id](); this.last = ''; return a?.p ?? null; }
    if (!a) return null;
    const other = this.cast[this.last !== who && this.last ? this.last : who === 'me' ? '' : 'me'] ?? Object.values(this.cast).find((q) => q !== a);
    if (other) { a.eye = { x: other.x, z: other.z }; other.eye = { x: a.x, z: a.z }; this.shots.over(a, other, who === 'me' ? -this.side : this.side); }
    this.last = who;
    return a.p;
  }

  /** Seconds, or until the player skips the rest. */
  wait(sec: number): Promise<void> {
    if (this.hasty || this.gone) return Promise.resolve();
    return new Promise((r) => { this.waits.push(r); void this.g.wait(sec).then(r); });
  }
  say(...ids: string[]): Promise<void> { return this.hasty ? Promise.resolve() : this.talk.say(...ids); }
  rush(): void {
    this.hasty = true;
    this.talk.close();
    for (const r of this.waits) r();
    this.waits.length = 0;
    for (const k in this.cast) this.cast[k].arrive();
  }

  close(): void {
    if (this.gone) return;
    this.gone = true;
    this.rush();
    for (const k in this.cast) this.cast[k].remove();
    for (const c of this.cars) { this.g.world.scene.remove(c.mesh.group); c.mesh.free?.(); }
    this.g.traffic.hideNear(0, 0, 0);
    this.g.camScene = null;
    this.g.world.zoom(1);
  }
}

/** Where things stand along the kerb: `ahead` metres in front of the parked car, `off` metres to its right. */
export function kerbSide(p: { front: { cx: number; cz: number; dx: number; dz: number } }): (ahead: number, off: number) => Spot {
  const f = p.front, l = Math.hypot(f.dx, f.dz) || 1, dx = f.dx / l, dz = f.dz / l;
  return (ahead, off) => ({ x: f.cx + dx * ahead - dz * off, z: f.cz + dz * ahead + dx * off });
}
