// One place for all controls: on-screen pedals and arrows on a phone, keys on a computer,
// and a thumb stick for walking. The games read `drive` and `move` each frame.
import { h } from '../shared/dom';
import type { DriveInput } from './vehicle';

export type InputMode = 'drive' | 'foot' | 'none';

const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';

/** the sign of a handbrake: a P in a ring with an arc on either side */
const HAND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="6.4"/><path d="M10.6 15.2V8.9h1.9a1.95 1.95 0 0 1 0 3.9h-1.9M4.4 6.2a9.6 9.6 0 0 0 0 11.6M19.6 6.2a9.6 9.6 0 0 1 0 11.6"/></svg>';

/** The key by where it sits on the keyboard, so W A S D and the letter keys work in a Russian layout too. */
function keyOf(e: KeyboardEvent): string {
  const c = e.code || '';
  if (c.startsWith('Key') && c.length === 4) return c.slice(3).toLowerCase();
  if (c === 'Comma') return ',';
  if (c === 'Period') return '.';
  return e.key.toLowerCase();
}

export interface InputOpts {
  /** a key that is not a driving key was pressed (lower case: 'e', 'enter', 'p', 'h', 'escape' …) */
  onKey?: (key: string) => void;
  labels?: { gas: string; brake: string };
  /** the name of the handbrake: shows a small pad for it above the brake */
  hand?: string;
}

/** Is this a computer with a mouse and keys rather than a touch screen? */
export const hasKeys = (): boolean => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

export class Input {
  drive: DriveInput = { steer: 0, throttle: 0, brake: 0, handbrake: false };
  /** walking: x to the right of the screen, y up the screen, length 0–1 */
  move = { x: 0, y: 0 };
  /** true while the player is touching or pressing anything: used to hide hints */
  active = false;
  mode: InputMode = 'none';
  tilt = false;
  el: HTMLElement;
  private keys = new Set<string>();
  private held = { left: false, right: false, gas: false, brake: false, hand: false };
  private steerSmooth = 0;
  private tiltSteer = 0;
  private stick: HTMLElement;
  private knob: HTMLElement;
  private stickId = -1;
  private stickO = { x: 0, y: 0 };
  private stickV = { x: 0, y: 0 };
  private off: (() => void)[] = [];
  private pads: HTMLElement;
  private gasEl: HTMLElement;
  private brakeEl: HTMLElement;

  constructor(host: HTMLElement, private opts: InputOpts = {}) {
    const pedal = (cls: string, key: 'left' | 'right' | 'gas' | 'brake' | 'hand', content: Node | string) => {
      const b = h('div', { class: 'ctl ' + cls, role: 'button', 'aria-label': key }, content);
      const down = (e: PointerEvent) => {
        e.preventDefault();
        this.held[key] = true;
        b.classList.add('on');
        try { b.setPointerCapture(e.pointerId); } catch { /* old browsers */ }
      };
      const up = () => {
        this.held[key] = false;
        b.classList.remove('on');
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      return b;
    };
    const left = pedal('ctl-left', 'left', h('span', { class: 'ctl-ico', html: ARROW }));
    const right = pedal('ctl-right', 'right', h('span', { class: 'ctl-ico flip', html: ARROW }));
    this.gasEl = pedal('ctl-gas', 'gas', h('span', null, opts.labels?.gas ?? 'GAZ'));
    this.brakeEl = pedal('ctl-brake', 'brake', h('span', null, opts.labels?.brake ?? 'TORMOZ'));
    this.pads = h('div', { class: 'ctl-pads' }, h('div', { class: 'ctl-group ctl-steer' }, left, right), h('div', { class: 'ctl-group ctl-pedals' }, opts.hand ? h('div', { class: 'ctl-stack' }, pedal('ctl-hand', 'hand', h('span', { class: 'ctl-ico', title: opts.hand, html: HAND })), this.brakeEl) : this.brakeEl, this.gasEl));
    if (opts.hand) this.pads.classList.add('with-hand');

    this.knob = h('div', { class: 'stick-knob' });
    this.stick = h('div', { class: 'stick' }, h('div', { class: 'stick-base' }, this.knob));
    const zone = h('div', { class: 'stick-zone' }, this.stick);
    const sdown = (e: PointerEvent) => {
      if (this.stickId >= 0) return;
      e.preventDefault();
      this.stickId = e.pointerId;
      const r = zone.getBoundingClientRect();
      this.stickO.x = e.clientX;
      this.stickO.y = e.clientY;
      this.stick.style.left = e.clientX - r.left + 'px';
      this.stick.style.top = e.clientY - r.top + 'px';
      this.stick.classList.add('on');
      try { zone.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    };
    const smove = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      const R = 46;
      let dx = (e.clientX - this.stickO.x) / R;
      let dy = (e.clientY - this.stickO.y) / R;
      const l = Math.hypot(dx, dy);
      if (l > 1) { dx /= l; dy /= l; }
      this.stickV.x = dx;
      this.stickV.y = -dy;
      this.knob.style.transform = `translate(${dx * R}px, ${dy * R}px)`;
    };
    const sup = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = -1;
      this.stickV.x = 0;
      this.stickV.y = 0;
      this.knob.style.transform = '';
      this.stick.classList.remove('on');
      this.stick.style.left = '';
      this.stick.style.top = '';
    };
    zone.addEventListener('pointerdown', sdown);
    zone.addEventListener('pointermove', smove);
    zone.addEventListener('pointerup', sup);
    zone.addEventListener('pointercancel', sup);

    this.el = h('div', { class: 'controls' }, this.pads, zone);
    host.appendChild(this.el);

    const kd = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = keyOf(e);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k);
      if (!['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', ' '].includes(k)) this.opts.onKey?.(k);
    };
    const ku = (e: KeyboardEvent) => { this.keys.delete(keyOf(e)); this.keys.delete(e.key.toLowerCase()); };
    const blur = () => {
      this.keys.clear();
      this.held.left = this.held.right = this.held.gas = this.held.brake = this.held.hand = false;
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur);
    const ori = (e: DeviceOrientationEvent) => {
      if (!this.tilt) return;
      const landscape = window.innerWidth > window.innerHeight;
      const raw = landscape ? (e.beta ?? 0) * (window.orientation === -90 ? -1 : 1) : e.gamma ?? 0;
      this.tiltSteer = Math.max(-1, Math.min(1, raw / 24));
    };
    window.addEventListener('deviceorientation', ori);
    this.off.push(() => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
      window.removeEventListener('deviceorientation', ori);
    });
    this.setMode('none');
  }

  /** Tilt needs the player's permission on iPhones: call this from a tap. */
  async enableTilt(on: boolean): Promise<boolean> {
    if (!on) { this.tilt = false; this.el.classList.remove('tilt'); return false; }
    try {
      const D = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
      if (D?.requestPermission) {
        const r = await D.requestPermission();
        if (r !== 'granted') return false;
      }
      if (!('DeviceOrientationEvent' in window)) return false;
      this.tilt = true;
      this.el.classList.add('tilt');
      return true;
    } catch {
      return false;
    }
  }

  setMode(mode: InputMode): void {
    this.mode = mode;
    this.el.dataset.mode = mode;
    if (mode !== 'drive') {
      this.held.left = this.held.right = this.held.gas = this.held.brake = this.held.hand = false;
      this.el.querySelectorAll('.ctl.on').forEach((e) => e.classList.remove('on'));
      this.drive.steer = this.drive.throttle = this.drive.brake = 0;
      this.drive.handbrake = false;
      this.steerSmooth = 0;
    }
    if (mode !== 'foot') {
      this.stickV.x = this.stickV.y = 0;
      this.move.x = this.move.y = 0;
    }
  }

  private key(...names: string[]): boolean {
    for (const n of names) if (this.keys.has(n)) return true;
    return false;
  }

  update(dt: number): void {
    const k = this.keys;
    this.active = k.size > 0 || this.held.left || this.held.right || this.held.gas || this.held.brake || this.held.hand || this.stickId >= 0;
    if (this.mode === 'drive') {
      const l = this.held.left || this.key('arrowleft', 'a');
      const r = this.held.right || this.key('arrowright', 'd');
      const want = (r ? 1 : 0) - (l ? 1 : 0);
      // turn in gently, come back to straight quickly
      const rate = want === 0 ? 5.5 : Math.sign(want) !== Math.sign(this.steerSmooth) && this.steerSmooth !== 0 ? 7 : 3.1;
      const d = want - this.steerSmooth;
      this.steerSmooth += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
      this.drive.steer = this.tilt && want === 0 ? this.tiltSteer : this.steerSmooth;
      this.drive.throttle = this.held.gas || this.key('arrowup', 'w') ? 1 : 0;
      this.drive.brake = this.held.brake || this.key('arrowdown', 's') ? 1 : 0;
      this.drive.handbrake = this.held.hand || this.key(' ');
    } else if (this.mode === 'foot') {
      let x = this.stickV.x;
      let y = this.stickV.y;
      if (this.key('arrowleft', 'a')) x -= 1;
      if (this.key('arrowright', 'd')) x += 1;
      if (this.key('arrowup', 'w')) y += 1;
      if (this.key('arrowdown', 's')) y -= 1;
      const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      this.move.x = x;
      this.move.y = y;
    }
  }

  dispose(): void {
    for (const f of this.off) f();
    this.el.remove();
  }
}
