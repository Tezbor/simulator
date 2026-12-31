// What to do when a device cannot keep up with the picture.
import type * as THREE from 'three';
import { persist, save } from '../shared/store';

/**
 * Takes the shadows off a light. Setting `castShadow` would do it too, but then every material in the
 * scene is built anew and the picture stands still for seconds. This way nothing is rebuilt: the map is
 * not drawn any more, and every point lies outside it, so the card does not even look into it.
 */
export function dropShadows(sun: THREE.DirectionalLight): void {
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = false;
  sun.shadow.matrix.set(0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 1);
}

/**
 * Below 45 frames a second the picture loses a few of its pixels, if that helps at all.
 * When about 27 frames a second cannot be kept, the picture is drawn with fewer pixels (down to 60%
 * of the screen's), which is the cheapest thing to give up. It never goes back up: a hot phone only
 * gets slower. A device that is still slow at the end of that gives up its shadows and starts one
 * level lower next time. None of these steps may stop the picture: they come while somebody is driving.
 */
export class Pace {
  private avg = 1 / 60;
  private t = 0;
  private hitches = 0;
  private stillSlow = 0;
  private gaveUp = false;
  /** before 27 is reached: windows below 45 in a row, what the last small step came from, and whether such steps are of any use here */
  private tepid = 0;
  private from: { pr: number; avg: number } | null = null;
  private helps = true;

  constructor(private renderer: THREE.WebGLRenderer, private resize: () => void, private sun: THREE.DirectionalLight) {}

  /** 1 with 60 frames a second, 0.5 with 30: how much of what is only decoration to draw. */
  get room(): number { return Math.max(0.25, Math.min(1, 1 / 60 / this.avg + 0.08)); }

  /** Once a frame, with the real time it took. */
  tick(dt: number): void {
    if (document.hidden) return;
    // a page behind another one gets a frame a second, whatever the device can do
    if (dt > 0.2 && !document.hasFocus()) return;
    // a hitch (tab switch, a dialog) is not the frame rate; several in a row are
    if (dt > 0.2) { if (++this.hitches < 6) return; dt = 0.2; } else this.hitches = 0;
    this.avg += (dt - this.avg) * 0.04;
    this.t += dt;
    if (this.t < 3) return;
    this.t = 0;
    const pr = this.renderer.getPixelRatio(), floor = Math.max(0.6, (window.devicePixelRatio || 1) * 0.3);
    if (this.avg > 1 / 27 && pr > floor) {
      this.renderer.setPixelRatio(Math.max(floor, pr * (this.avg > 1 / 15 ? 0.6 : 0.8)));
      this.resize();
      this.avg = 1 / 40;
      this.from = null;
    } else if (this.from) {
      // no quicker with fewer pixels: the phone saves its battery, or something else holds it up. The fine picture comes back.
      if (this.avg > this.from.avg * 0.93) { this.helps = false; this.renderer.setPixelRatio(this.from.pr); this.resize(); }
      this.from = null; this.tepid = 0;
    } else if (this.helps && this.avg > 1 / 45 && pr > Math.max(1, floor) && ++this.tepid > 1) {
      this.from = { pr, avg: this.avg };
      this.renderer.setPixelRatio(Math.max(1, floor, pr * 0.84));
      this.resize();
    } else if (this.avg > 1 / 22 && !this.gaveUp && ++this.stillSlow > 2) {
      this.gaveUp = true;
      dropShadows(this.sun);
      const s = save().settings;
      if (s.quality === 'auto' && s.slow < 2) { s.slow++; persist(); }
    }
  }
}
