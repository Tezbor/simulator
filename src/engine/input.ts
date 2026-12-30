// One place for all controls: on-screen pedals and arrows on a phone, keys on a computer,
// and a thumb stick for walking. The games read `drive` and `move` each frame.
import { h } from '../shared/dom';
import type { DriveInput } from './vehicle';

export type InputMode = 'drive' | 'foot' | 'fly' | 'none';
/** what a walker does at the press of a button */
export type Tap = 'jump' | 'hit' | 'grab' | 'shout' | 'dance';

const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';

/** the sign of a handbrake: a P in a ring with an arc on either side */
const HAND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="6.4"/><path d="M10.6 15.2V8.9h1.9a1.95 1.95 0 0 1 0 3.9h-1.9M4.4 6.2a9.6 9.6 0 0 0 0 11.6M19.6 6.2a9.6 9.6 0 0 1 0 11.6"/></svg>';

const line = (d: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS: Record<Tap | 'throw' | 'run', string> = {
  jump: line('<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>'),
  hit: line('<path d="M7 11V7.6a1.6 1.6 0 0 1 3.2 0V10M10.2 9V6.4a1.6 1.6 0 0 1 3.2 0V9M13.4 9V6.8a1.6 1.6 0 0 1 3.2 0V10M16.6 10V8.6a1.6 1.6 0 0 1 3.2 0V14a6 6 0 0 1-6 6h-2.4a6 6 0 0 1-4.9-2.5L4.3 14a1.8 1.8 0 0 1 2.9-2.2l2 2.2h3.2"/>'),
  grab: line('<path d="M8 12V5.6a1.5 1.5 0 0 1 3 0V11M11 10.5V4.2a1.5 1.5 0 0 1 3 0v6.3M14 11V5.6a1.5 1.5 0 0 1 3 0V14a6.5 6.5 0 0 1-6.5 6.5 6 6 0 0 1-5-2.7L3 13.5a1.6 1.6 0 0 1 2.6-1.8L8 14.5"/>'),
  throw: line('<circle cx="17" cy="7" r="3.2"/><path d="M3 20c1.5-6 5-9.6 9.6-11M3.5 12.5 7 10M8 20l2.4-3"/>'),
  shout: line('<path d="M4 10v4h3l6 4V6l-6 4zM16.5 9.2a4 4 0 0 1 0 5.6M19 6.6a7.6 7.6 0 0 1 0 10.8"/>'),
  dance: line('<circle cx="12.600" cy="4" r="1.900"/><path d="M4.500 5.500 8 9.400l4.400-.8 3.600-3.800M12.200 8.800 11 14l3.600 2.600.4 4M11 14l-3.400 2.400L8.800 20.500"/>'),
  run: line('<circle cx="14.6" cy="4.4" r="1.9"/><path d="M6 10.6 10 8l3.4 1.6-2 5 3.4 2.6-1 4.4M11.4 14.6 9.6 18 5 18.4M13.4 9.6 15.6 12l3.4-.6"/>'),
};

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
  /** on foot: a button on the screen or its key was pressed */
  onTap?: (t: Tap) => void;
  /** what the buttons on foot are called; without them there are none */
  taps?: Record<Tap | 'throw', string>;
}
/** the same on a keyboard */
const TAP_KEYS: Record<string, Tap> = { ' ': 'jump', f: 'hit', g: 'grab', q: 'shout', b: 'dance' };
/** how far the thumb has to leave the rim of the stick to run, and how near it has to come back to walk again */
const RUN_ON = 1.42, RUN_OFF = 1.12;

/** Is this a computer with a mouse and keys rather than a touch screen? */
export const hasKeys = (): boolean => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/** These buttons act when the finger comes down; its click follows when it goes up. What has opened under it by then
 *  must not get that click: the wheel of dances closed at once on every phone. */
function noClick(): void {
  const off = (): void => { window.removeEventListener('click', stop, true); window.removeEventListener('pointerdown', off, true); };
  const stop = (e: MouseEvent): void => { off(); if (e.detail) { e.stopPropagation(); e.preventDefault(); } };
  window.addEventListener('click', stop, true);
  window.addEventListener('pointerdown', off, true);
}

export class Input {
  drive: DriveInput = { steer: 0, throttle: 0, brake: 0, handbrake: false };
  /** walking: x to the right of the screen, y up the screen, length 0–1 */
  move = { x: 0, y: 0 };
  /** in a hurry: Shift, or the thumb well past the rim of the stick */
  run = false;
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
  private past = false;
  private grabEl: HTMLElement | null = null;
  private grabNow = '';
  private off: (() => void)[] = [];
  private pads: HTMLElement;
  /** in the air: up or gas is 1, down or brake is −1 */
  lifts = 0;
  private liftEl: HTMLElement[] = [];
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
    this.stick = h('div', { class: 'stick' }, h('div', { class: 'stick-base' }, this.knob), h('span', { class: 'stick-run', html: ICONS.run }));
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
      this.past = l > (this.past ? RUN_OFF : RUN_ON);
      this.stick.classList.toggle('run', this.past);
      this.stickV.x = dx;
      this.stickV.y = -dy;
      this.knob.style.transform = `translate(${dx * R}px, ${dy * R}px)`;
    };
    const sup = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = -1;
      this.stickV.x = 0;
      this.stickV.y = 0;
      this.past = false;
      this.knob.style.transform = '';
      this.stick.classList.remove('on', 'run');
      this.stick.style.left = '';
      this.stick.style.top = '';
    };
    zone.addEventListener('pointerdown', sdown);
    zone.addEventListener('pointermove', smove);
    zone.addEventListener('pointerup', sup);
    zone.addEventListener('pointercancel', sup);

    this.liftEl = [pedal('ctl-down', 'brake', h('span', null, '')), pedal('ctl-up', 'gas', h('span', null, ''))];
    this.el = h('div', { class: 'controls' }, this.pads, zone, h('div', { class: 'lift-pads' }, ...this.liftEl));
    const names = opts.taps;
    if (names) {
      const tap = (t: Tap): HTMLElement => {
        const b = h('div', { class: 'ctl tap tap-' + t, role: 'button', 'aria-label': names[t] }, h('span', { class: 'ctl-ico', html: ICONS[t] }), h('small', null, names[t]));
        const up = () => b.classList.remove('on');
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); if (e.isTrusted) noClick(); if (this.mode === 'foot') this.opts.onTap?.(t); });
        for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, up);
        b.addEventListener('contextmenu', (e) => e.preventDefault());
        return b;
      };
      this.grabEl = tap('grab');
      this.el.append(h('div', { class: 'tap-pads' }, tap('shout'), tap('dance'), this.grabEl, tap('hit'), tap('jump')));
      this.setGrab('');
    }
    host.appendChild(this.el);

    const kd = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = keyOf(e);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k);
      if (this.mode === 'foot' && this.opts.onTap && TAP_KEYS[k]) { this.opts.onTap(TAP_KEYS[k]); return; }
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
    if (mode !== 'fly') this.lifts = 0;
    if (mode !== 'foot' && mode !== 'fly') {
      this.stickV.x = this.stickV.y = 0;
      this.move.x = this.move.y = 0;
      this.run = this.past = false;
      this.stick.classList.remove('run');
    }
  }

  /** What the two buttons for the right thumb are called; none under a parachute. `wide`: gas and brake of a jet. */
  lift(up: string, down: string, wide: boolean): void {
    const [d, u] = this.liftEl;
    u.parentElement!.classList.toggle('hidden', !up);
    u.parentElement!.classList.toggle('jet', wide);
    d.firstElementChild!.innerHTML = wide ? this.opts.labels?.brake ?? '−' : '▼'; u.firstElementChild!.innerHTML = wide ? this.opts.labels?.gas ?? '+' : '▲';
    u.setAttribute('aria-label', up); d.setAttribute('aria-label', down);
  }

  /** The hand button: something to pick up is near, something is in the hand, or neither. */
  setGrab(what: 'grab' | 'throw' | ''): void {
    const b = this.grabEl;
    if (!b || (what === this.grabNow && b.dataset.ready)) return;
    this.grabNow = what;
    b.dataset.ready = '1';
    b.classList.toggle('off', !what);
    b.classList.toggle('armed', what === 'throw');
    const k = what || 'grab', name = this.opts.taps![k];
    b.setAttribute('aria-label', name);
    b.firstElementChild!.innerHTML = ICONS[k];
    b.lastElementChild!.textContent = name;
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
    } else if (this.mode === 'foot' || this.mode === 'fly') {
      this.lifts = this.mode === 'fly' ? (this.held.gas || this.key(' ') ? 1 : 0) - (this.held.brake || this.key('shift') ? 1 : 0) : 0;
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
      this.run = l > 0.12 && (this.past || this.key('shift'));
    }
  }

  dispose(): void {
    for (const f of this.off) f();
    this.el.remove();
  }
}
