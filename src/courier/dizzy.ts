// Stars that go round the head of whoever lies in the street after a blow.
import * as THREE from 'three';
import type { Person } from '../engine/people';

const MOST = 5, STARS = 4, at = new THREE.Vector3();
export class Dizzy {
  private sets: THREE.Group[] = [];
  private mat: THREE.SpriteMaterial;
  private n = 0;
  constructor(private scene: THREE.Scene) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!;
    g.translate(32, 33); g.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 12 : 28, a = (i / 10) * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fillStyle = '#ffd62e'; g.strokeStyle = '#b36b00'; g.lineWidth = 4; g.lineJoin = 'round'; g.fill(); g.stroke();
    this.mat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false, fog: false });
  }
  begin(): void { this.n = 0; }
  over(p: Person): void {
    if (this.n >= MOST || !p.group.visible) return;
    let s = this.sets[this.n];
    if (!s) { s = new THREE.Group(); for (let i = 0; i < STARS; i++) { const q = new THREE.Sprite(this.mat); q.scale.setScalar(0.17); s.add(q); } this.sets.push(s); this.scene.add(s); }
    this.n++;
    p.bones[2].getWorldPosition(at);
    const t = performance.now() / 260;
    s.visible = true;
    s.position.set(at.x, at.y + 0.42, at.z);
    s.children.forEach((q, i) => { const a = t + (i / STARS) * Math.PI * 2; q.position.set(Math.cos(a) * 0.34, Math.sin(a * 2) * 0.04, Math.sin(a) * 0.34); });
  }
  end(): void { for (let i = this.n; i < this.sets.length; i++) this.sets[i].visible = false; }
  dispose(): void { for (const s of this.sets) this.scene.remove(s); this.mat.map?.dispose(); this.mat.dispose(); }
}
