// What to do when a device cannot keep up with the picture.
import type * as THREE from 'three';
import { persist, save } from '../shared/store';

/**
 * When about 27 frames a second cannot be kept, the picture is drawn with fewer pixels (down to 60%
 * of the screen's), which is the cheapest thing to give up. It never goes back up: a hot phone only
 * gets slower. A device that is still slow at the end of that gives up its shadows and starts one
 * level lower next time.
 */
export class Pace {
  private avg = 1 / 60;
  private t = 0;
  private hitches = 0;
  private stillSlow = 0;
  private gaveUp = false;

  constructor(private renderer: THREE.WebGLRenderer, private resize: () => void, private noShadows: () => void) {}

  /** Once a frame, with the real time it took. */
  tick(dt: number): void {
    if (document.hidden) return;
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
    } else if (this.avg > 1 / 22 && !this.gaveUp && ++this.stillSlow > 2) {
      this.gaveUp = true;
      this.noShadows();
      const s = save().settings;
      if (s.quality === 'auto' && s.slow < 2) { s.slow++; persist(); }
    }
  }
}
