// Express delivery through the air. The one who gets the parcel comes out and holds up his hands; the throw swings
// between too short and too far, with the path drawn in the air. Then it flies like any other thing in the street:
// it is caught, slips through the fingers, lands on a nose or in the neighbours' yard, and the stars say how it was.
import * as THREE from 'three';
import { vibrate } from '../shared/dom';
import { som, t } from '../shared/i18n';
import { save } from '../shared/store';
import { sfx } from '../shared/audio';
import { toast } from '../shared/ui';
import type { Role } from './doorstep';
import type { Game } from './game';
import type { Action } from './hud';
import type { Thing } from './things';

/** the pull of things.ts, metres a second squared */
const G = 15;
const HAND = 1.45, CATCH = 1.12, ANGLE = 0.76, DOTS = 18;
/** how far a catcher gets to the side, and how sure the hands are */
const SKILL: Record<Role, [reach: number, sure: number]> = { dy: [1.35, 0.96], dq: [1.1, 0.9], da: [0.85, 0.84], dx: [0.7, 0.78] };

export class Throwing {
  on = false;
  private dots: THREE.InstancedMesh;
  private ring: THREE.Mesh;
  private phase = 0;
  private far = 6;
  private off = 0;
  /** he aims, or it is in the air, or it has only just come down */
  private rest = 0;
  /** the parcel on its way, and where it can be caught */
  private box: Thing | null = null;
  private at = { x: 0, z: 0, t: 0 };
  private flew = 0;
  private from = 0;
  private m4 = new THREE.Matrix4();

  constructor(private g: Game) {
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.062, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), DOTS);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, fog: false }));
    this.dots.frustumCulled = false;
    this.dots.visible = this.ring.visible = false;
    this.ring.renderOrder = 5;
    g.world.scene.add(this.dots, this.ring);
  }

  get busy(): boolean { return this.on || !!this.box; }
  /** The one to be looked at while it goes on. */
  get view(): { x: number; z: number } | null { return this.busy || this.rest > 0 ? this.g.jobs.home : null; }

  /** From here it can be thrown. */
  get can(): boolean {
    const g = this.g, to = g.jobs.catcher(), f = g.foot;
    if (this.on || this.box || !to || !f.loaded || !f.free) return false;
    const d = Math.hypot(to.x - f.x, to.z - f.z);
    return d > 3.2 && d < 15;
  }

  begin(): void {
    const g = this.g, to = g.jobs.comeOut();
    if (!to) { toast(t('c.d.nobody'), 'info', 2600); return; }
    this.on = true;
    g.el.classList.add('aiming');
    this.phase = -1.2; this.off = 0;
    g.foot.aimAt = to;
    g.foot.pose('heave');
    g.mouth.say('dl.catch', g.foot.at, 'b-me', true);
    g.jobs.answer('th.go', 1.5);
    g.hud.setHint(t('c.t.hint'));
  }

  cancel(): void {
    if (!this.on) return;
    this.on = false;
    this.g.el.classList.remove('aiming');
    this.dots.visible = this.ring.visible = false;
    this.g.foot.aimAt = null;
    this.g.foot.pose('idle');
    this.g.hud.setHint(null);
    if (this.g.jobs.npc) this.g.jobs.npc.pose = 'idle';
  }

  actions(out: Action[]): void {
    if (this.on) out.push({ id: 'throw', label: t('c.t.now'), cls: 'btn-go btn-throw', run: () => this.release() }, { id: 'throwNot', label: t('ui.cancel'), cls: 'btn-dark', run: () => { sfx.tap(); this.cancel(); } });
    else if (this.can) out.push({ id: 'throwIt', label: t('c.t.act'), cls: 'btn-dark', run: () => this.begin() });
  }

  /** How fast it must leave the hand to come down `d` metres away at the height of a chest. */
  private speed(d: number): number { const c = Math.cos(ANGLE), h = HAND - CATCH; return Math.sqrt((G * d * d) / (2 * c * c * (d * Math.tan(ANGLE) + h))); }

  release(): void {
    const g = this.g, f = g.foot;
    if (!this.on || !f.loaded) return;
    this.on = false;
    g.el.classList.remove('aiming');
    this.dots.visible = this.ring.visible = false;
    const a = f.heading + this.off, v = this.speed(this.far), vh = v * Math.cos(ANGLE), vy = v * Math.sin(ANGLE), sx = f.x + Math.sin(a) * 0.35, sz = f.z + Math.cos(a) * 0.35;
    f.carry(false);
    f.pose('throw');
    g.foot.aimAt = null;
    this.g.later(0.5, () => f.pose('idle'));
    const o = g.brawl.things.add('parcel', sx, f.y + HAND, sz);
    g.brawl.things.launch(o, sx, f.y + HAND, sz, Math.sin(a) * vh, vy, Math.cos(a) * vh);
    o.live = false;
    this.box = o;
    this.flew = 0;
    this.at = { x: sx + Math.sin(a) * this.far, z: sz + Math.cos(a) * this.far, t: this.far / vh };
    const to = g.jobs.npc?.group.position;
    this.from = to ? Math.hypot(to.x - f.x, to.z - f.z) : this.far;
    g.hud.setHint(null);
    sfx.swing(); vibrate(20);
  }

  update(dt: number): void {
    const g = this.g, npc = g.jobs.npc, f = g.foot;
    if (this.on) {
      if (!f.active || !f.loaded || !npc || g.jobs.job?.phase !== 'walkDrop') { this.cancel(); return; }
      const to = npc.group.position, d = Math.hypot(to.x - f.x, to.z - f.z);
      // slowly at the turning points, so that a thumb can hit it
      this.phase += dt * 2.1;
      this.far = Math.max(1.4, d + Math.sin(this.phase) * Math.min(4.2, 1.6 + d * 0.34));
      this.off = Math.max(-0.28, Math.min(0.28, this.off - g.input.move.x * dt * 0.5));
      const a = f.heading + this.off, v = this.speed(this.far), vh = v * Math.cos(ANGLE), vy = v * Math.sin(ANGLE), time = this.far / vh;
      for (let i = 0; i < DOTS; i++) {
        const q = ((i + 0.6) / DOTS) * time, s = 0.7 + (i / DOTS) * 0.7;
        this.m4.makeScale(s, s, s).setPosition(f.x + Math.sin(a) * (0.35 + vh * q), f.y + HAND + vy * q - 0.5 * G * q * q, f.z + Math.cos(a) * (0.35 + vh * q));
        this.dots.setMatrixAt(i, this.m4);
      }
      this.dots.instanceMatrix.needsUpdate = true;
      const x = f.x + Math.sin(a) * (0.35 + this.far), z = f.z + Math.cos(a) * (0.35 + this.far), near = Math.hypot(x - to.x, z - to.z) < SKILL[g.jobs.role][0] * 0.72;
      this.ring.position.set(x, g.place.ground(x, z) + 0.05, z);
      const col = near ? 0x2fd65f : 0xffb300;
      (this.ring.material as THREE.MeshBasicMaterial).color.setHex(col); (this.dots.material as THREE.MeshBasicMaterial).color.setHex(col);
      this.dots.visible = this.ring.visible = true;
      npc.pose = 'catch';
      return;
    }
    const o = this.box;
    if (!o) { if (this.rest > 0) this.rest -= dt; return; }
    this.flew += dt;
    if (!npc || !g.brawl.things.list.includes(o)) { this.box = null; return; }
    // a step or two towards it
    const P = npc.group.position, [reach, sure] = SKILL[g.jobs.role], hx = g.jobs.home.x, hz = g.jobs.home.z;
    let tx = this.at.x - hx, tz = this.at.z - hz;
    const l = Math.hypot(tx, tz);
    if (l < reach * 2.4) {
      if (l > reach) { tx *= reach / l; tz *= reach / l; }
      const dx = hx + tx - P.x, dz = hz + tz - P.z, q = Math.hypot(dx, dz), step = Math.min(q, dt * (reach > 1.2 ? 3.1 : 2.1));
      if (q > 0.02) { P.x += (dx / q) * step; P.z += (dz / q) * step; }
    }
    const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz), y = o.y - P.y, v = Math.hypot(o.vx, o.vy, o.vz);
    npc.group.rotation.y = Math.atan2(f.x - P.x, f.z - P.z);
    if (o.state === 'fly' && d < 0.62 && y > 0.25 && y < 1.95 && this.flew > 0.15) {
      if (y > 1.62 && v > 7 && Math.random() < 0.75) this.land('hit');
      else this.land(Math.random() < sure - Math.max(0, d - 0.35) * 0.8 - Math.max(0, v - 13) * 0.05 ? 'caught' : 'fell');
      return;
    }
    if (o.state === 'lie' || (this.flew > 0.2 && o.y < P.y + 0.3 && Math.hypot(o.vx, o.vz) < 2)) this.land(d < 3.4 ? 'fell' : 'far');
    else if (this.flew > 6) this.land('far');
  }

  /** It has come down, one way or another. */
  private land(how: 'caught' | 'fell' | 'hit' | 'far'): void {
    const g = this.g, o = this.box!, npc = g.jobs.npc!, s = save().courier;
    this.box = null;
    this.rest = how === 'far' ? 0.7 : how === 'caught' ? 1.5 : 2.6;
    if (how === 'caught') {
      g.brawl.things.remove(o);
      npc.empty = false; npc.pose = 'carry';
      s.caught++;
      sfx.fanfare(); vibrate([20, 40, 20]);
      toast(t('c.t.caught', Math.round(this.from)), 'good', 3000);
      g.jobs.answer('th.ok', 0.1);
      g.jobs.thrown(5, 5_000 + Math.round(Math.max(0, this.from - 5)) * 2_000);
      return;
    }
    if (how === 'far') { g.brawl.keep(o); g.jobs.shaken(); g.mouth.say('dl.over', g.foot.at, 'b-me', true); toast(t('c.t.far'), 'bad', 3600); npc.pose = 'hips'; return; }
    if (how === 'hit') {
      sfx.slap(); g.jar(0.4);
      npc.pose = 'fallen';
      o.vx *= -0.2; o.vz *= -0.2; o.vy = 1.5;
      g.later(1.5, () => { npc.pose = 'angry'; });
      g.jobs.answer('th.hit', 0.3, 'b-angry');
      g.reliability(-4);
      toast(t('c.t.hit'), 'bad', 3400);
      g.later(2.4, () => { g.brawl.things.remove(o); g.jobs.thrown(1, 0); });
      return;
    }
    const broke = Math.random() < 0.38;
    npc.pose = 'angry';
    sfx.bump(); if (broke) { sfx.plates(); g.reliability(-2); g.pay(-30_000, 'repair', true); }
    g.jobs.answer('th.no', 0.2, 'b-angry');
    toast(broke ? t('c.t.broke', som(30_000)) : t('c.t.fell'), broke ? 'bad' : 'info', 3200);
    g.later(1.9, () => { npc.pose = 'pick'; });
    g.later(2.4, () => { g.brawl.things.remove(o); npc.empty = false; npc.pose = 'carry'; g.jobs.thrown(broke ? 1.8 : 3.4, 0); });
  }

  clear(): void { this.cancel(); this.box = null; this.rest = 0; }
  dispose(): void { this.g.world.scene.remove(this.dots, this.ring); this.dots.geometry.dispose(); this.ring.geometry.dispose(); (this.dots.material as THREE.Material).dispose(); (this.ring.material as THREE.Material).dispose(); }
}
