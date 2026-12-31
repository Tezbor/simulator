// Rings of light in the sky: the next one gold and turning, those after it pale, those behind him gone.
import * as THREE from 'three';

export class Rings {
  private all: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[];
  private geo: THREE.TorusGeometry;
  private t = 0;
  constructor(private scene: THREE.Scene, at: { x: number; y: number; z: number; h: number }[], r: number) {
    this.geo = new THREE.TorusGeometry(r, r * 0.07, 10, 48);
    this.all = at.map((q) => { const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, fog: false })); m.position.set(q.x, q.y, q.z); m.rotation.y = q.h; scene.add(m); return m; });
  }
  update(dt: number, next: number): void {
    this.t += dt;
    this.all.forEach((m, i) => { m.visible = i >= next && i < next + 4; const now = i === next; m.material.color.setHex(now ? 0xffc21f : 0xffffff); m.material.opacity = now ? 0.95 : 0.4; m.scale.setScalar(now ? 1 + Math.sin(this.t * 4) * 0.05 : 0.92); });
  }
  dispose(): void { for (const m of this.all) { this.scene.remove(m); m.material.dispose(); } this.geo.dispose(); }
}
