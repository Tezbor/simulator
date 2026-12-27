// The tank: the great prize of the missions (courier/missions.ts). Drawn in code like everything else, red with the white
// Fargo mark. It is a CarMesh, so whoever draws, parks or shares cars need not know that it is none.
import * as THREE from 'three';
import { Builder, mat } from './geo';
import { RATIO, paintMark } from './brand';
import type { CarDims, CarMesh } from './cars';

export const TANK_DIMS: CarDims = { body: 'truck', len: 5.7, wid: 2.9, hgt: 2.35, wheelR: 0.36, model: 'tank' };
const RED = 0xc4161f, DARK = 0x8f0f17, STEEL = 0x34383e, TRACK = 0x1b1d20, GREY = 0x5a6068;

let parts: { hull: THREE.BufferGeometry; turret: THREE.BufferGeometry; gun: THREE.BufferGeometry; wheel: THREE.BufferGeometry; lamp: THREE.BufferGeometry; paint: THREE.Material; mark: THREE.Material; amber: THREE.Material; red: THREE.Material } | null = null;
function shapes(): NonNullable<typeof parts> {
  if (parts) return parts;
  const box = new THREE.BoxGeometry(1, 1, 1), tube = new THREE.CylinderGeometry(1, 1, 1, 14), b = new Builder(), PI = Math.PI;
  // hull: a low tub, a sloping bow and stern, mudguards over the tracks
  b.add(box, mat(0, 0.78, 0, 0, 0, 0, 1.9, 0.62, 5.0), DARK);
  b.add(box, mat(0, 1.12, -0.25, 0, 0, 0, 2.86, 0.2, 4.6), RED);
  b.add(box, mat(0, 0.98, 2.32, 0.62, 0, 0, 2.7, 0.14, 1.0), RED);
  b.add(box, mat(0, 0.98, -2.5, -0.5, 0, 0, 2.7, 0.14, 0.7), DARK);
  b.add(box, mat(0, 1.24, -1.75, 0, 0, 0, 1.7, 0.12, 1.2), STEEL);
  for (let i = 0; i < 5; i++) b.add(box, mat(0, 1.31, -2.2 + i * 0.22, 0, 0, 0, 1.5, 0.05, 0.08), TRACK);
  for (const s of [-1, 1]) {
    const x = s * 1.18;
    // the track: top run, bottom run, both round ends, and its teeth
    b.add(box, mat(x, 0.92, 0, 0, 0, 0, 0.5, 0.09, 4.4), TRACK);
    b.add(box, mat(x, 0.05, 0, 0, 0, 0, 0.5, 0.1, 3.7), TRACK);
    b.add(box, mat(x, 0.44, 2.36, -0.75, 0, 0, 0.5, 0.1, 1.0), TRACK);
    b.add(box, mat(x, 0.44, -2.36, 0.75, 0, 0, 0.5, 0.1, 1.0), TRACK);
    for (let i = 0; i < 15; i++) b.add(box, mat(x, 0.02, -1.8 + i * 0.257, 0, 0, 0, 0.54, 0.06, 0.09), STEEL);
    b.add(box, mat(s * 1.45, 0.82, 0, 0, 0, 0, 0.05, 0.34, 4.3), RED);
    b.add(tube, mat(s * 0.95, 1.3, 1.9, PI / 2, 0, 0, 0.11, 0.12, 0.11), 0xfff3c8);
    b.add(box, mat(s * 1.05, 1.34, -0.9, 0, 0, 0, 0.42, 0.24, 0.9), GREY);
  }
  const hull = b.build(), u = new Builder();
  u.add(tube, mat(0, 0.03, 0, 0, 0, 0, 1.0, 0.1, 1.0), STEEL);
  u.add(new THREE.CylinderGeometry(0.8, 1.08, 0.62, 8), mat(0, 0.38, -0.05, 0, PI / 8, 0, 1, 1, 1.18), RED);
  u.add(box, mat(0, 0.4, -1.12, 0, 0, 0, 1.3, 0.42, 0.62), DARK);
  u.add(tube, mat(-0.34, 0.76, -0.25, 0, 0, 0, 0.3, 0.16, 0.3), STEEL);
  u.add(tube, mat(-0.34, 0.86, -0.25, 0, 0, 0, 0.26, 0.05, 0.26), DARK);
  u.add(tube, mat(0.62, 1.25, -1.05, 0, 0, 0, 0.012, 1.3, 0.012), TRACK);
  u.add(box, mat(0.62, 1.78, -1.25, 0, 0, 0, 0.012, 0.26, 0.42), 0xffffff);
  u.add(box, mat(0, 0.36, 1.0, 0, 0, 0, 0.6, 0.42, 0.42), DARK);
  const turret = u.build(), q = new Builder();
  q.add(tube, mat(0, 0, 1.35, PI / 2, 0, 0, 0.1, 2.7, 0.1), RED);
  q.add(tube, mat(0, 0, 1.5, PI / 2, 0, 0, 0.14, 0.55, 0.14), DARK);
  q.add(tube, mat(0, 0, 2.62, PI / 2, 0, 0, 0.15, 0.34, 0.15), STEEL);
  const gun = q.build(), w = new Builder();
  w.add(tube, mat(0, 0, 0, 0, 0, PI / 2, 0.34, 0.36, 0.34), STEEL);
  w.add(tube, mat(0, 0, 0, 0, 0, PI / 2, 0.2, 0.42, 0.2), RED);
  for (let i = 0; i < 5; i++) w.add(box, mat(0, Math.cos((i * PI * 2) / 5) * 0.26, Math.sin((i * PI * 2) / 5) * 0.26, 0, 0, 0, 0.4, 0.06, 0.06), GREY);
  const wheel = w.build();
  box.dispose(); tube.dispose();
  const cv = document.createElement('canvas'), W = 512, H = Math.round((W / RATIO.fargo) * 1.3);
  cv.width = W; cv.height = H;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  paintMark(cv.getContext('2d')!, 'fargo', true, 14, H * 0.13, W - 28, () => { tex.needsUpdate = true; });
  parts = {
    hull, turret, gun, wheel, lamp: new THREE.BoxGeometry(0.2, 0.1, 0.05),
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.28 }),
    mark: new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    amber: new THREE.MeshBasicMaterial({ color: 0xffa21a }), red: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
  };
  return parts;
}

export function buildTank(shadow: () => THREE.Mesh): CarMesh {
  const s = shapes(), group = new THREE.Group(), chassis = new THREE.Group(), turret = new THREE.Group(), barrel = new THREE.Group(), d = TANK_DIMS;
  const blob = shadow();
  blob.scale.set(d.wid * 1.5, 1, d.len * 1.25);
  group.add(chassis, blob);
  const hull = new THREE.Mesh(s.hull, s.paint), top = new THREE.Mesh(s.turret, s.paint), gun = new THREE.Mesh(s.gun, s.paint);
  hull.castShadow = top.castShadow = gun.castShadow = true;
  chassis.add(hull, turret);
  turret.position.set(0, 1.24, 0.1);
  turret.add(top, barrel);
  barrel.position.set(0, 0.38, 1.1);
  barrel.add(gun);
  const face = new THREE.PlaneGeometry(1, 1), wide = 1.9, high = (wide / RATIO.fargo) * 1.3;
  for (const x of [-1, 1]) {
    const m = new THREE.Mesh(face, s.mark);
    m.scale.set(wide, high, 1);
    m.rotation.y = (x * Math.PI) / 2;
    m.position.set(x * 1.481, 0.84, 0);
    chassis.add(m);
  }
  const back = new THREE.Mesh(face, s.mark);
  back.scale.set(1.15, (1.15 / RATIO.fargo) * 1.3, 1);
  back.rotation.y = Math.PI; back.position.set(0, 0.42, -1.44);
  turret.add(back);
  const wheels: THREE.Object3D[] = [];
  for (const x of [-1, 1]) for (let i = 0; i < 5; i++) { const w = new THREE.Mesh(s.wheel, s.paint); w.position.set(x * 1.18, 0.44, -1.7 + i * 0.85); wheels.push(w); group.add(w); }
  const lamp = (x: number, z: number, m: THREE.Material): THREE.Mesh => { const l = new THREE.Mesh(s.lamp, m); l.position.set(x, 1.14, z); l.visible = false; chassis.add(l); return l; };
  const indL = lamp(1.2, 2.06, s.amber), indR = lamp(-1.2, 2.06, s.amber), brake = lamp(0.9, -2.57, s.red);
  for (const [l, x] of [[indL, 0], [indR, 0], [brake, -1.8]] as const) { const m = l.clone(); m.visible = true; m.position.set(x, 0, l === brake ? 0 : -4.62); l.add(m); }
  return {
    group, chassis, wheels: [], indL, indR, brake, dims: d, wheelbase: 3.4, gun: { turret, barrel },
    pose: (_, front) => { for (const w of wheels) w.rotation.x = front; barrel.position.z += (1.1 - barrel.position.z) * 0.14; },
  };
}

let green: THREE.Material | null = null;
/** Somebody else's tank in the arena: the same one in army green, so that nobody shoots at the wrong one. */
export function rival(m: CarMesh): void {
  const s = shapes();
  if (!green) {
    const g = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.15 });
    g.onBeforeCompile = (x) => { x.fragmentShader = x.fragmentShader.replace('#include <color_fragment>', 'float rd = max(0.0, vColor.r - max(vColor.g, vColor.b));\ndiffuseColor.rgb *= mix(vColor.rgb, vec3(vColor.r * 0.34, vColor.r * 0.5, vColor.r * 0.16), smoothstep(0.05, 0.12, rd));'); };
    green = g;
  }
  m.group.traverse((o) => { const q = o as THREE.Mesh; if (q.material === s.paint) q.material = green!; });
}
