// The badge of the driver's level over his own car: seen in the garage and whenever he stands still; at speed the road is
// what he has to see.
import * as THREE from 'three';
import { badge } from './levels';

const kept = new Map<number, THREE.Texture>();
function picture(i: number): THREE.Texture {
  let t = kept.get(i);
  if (t) return t;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  kept.set(i, t);
  const img = new Image(), tex = t;
  img.onload = () => { c.getContext('2d')!.drawImage(img, 0, 0, 128, 128); tex.needsUpdate = true; };
  img.src = 'data:image/svg+xml,' + encodeURIComponent(badge(i));
  return t;
}
export class LevelSign {
  private s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  private k = 0; private lv = -1; private t = 0;
  constructor(scene: THREE.Scene) { this.s.renderOrder = 6; this.s.visible = false; scene.add(this.s); }
  update(dt: number, lv: number, x: number, y: number, z: number, on: boolean, size: number): void {
    this.t += dt;
    this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 5);
    this.s.visible = this.k > 0.03;
    if (!this.s.visible) return;
    if (lv !== this.lv) { this.lv = lv; this.s.material.map = picture(lv); this.s.material.needsUpdate = true; }
    this.s.material.opacity = this.k;
    this.s.position.set(x, y + size * 0.62 + Math.sin(this.t * 2.1) * 0.04, z);
    this.s.scale.setScalar(size * (0.7 + 0.3 * this.k));
  }
}
