// Pictures of cars for cards, drawn once in a small studio and kept.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MODEL_DIMS, buildCar, type CarDims } from '../engine/cars';
import { anyBody } from '../engine/packcar';
import { animatePerson, buildPerson, type PersonLook } from '../engine/people';
import { roomy } from '../engine/world';

const COLOR: Record<string, number> = { spark: 0xf2f2ee, nexia: 0xb9bec4, damas: 0xf5f5f5, cobalt: 0xfafafa, lacetti: 0x2b2f36, song: 0x8fa0a8, han: 0x7a1420, li: 0x2c3a36, m5: 0x1c3f8c, g63: 0x141517, tank: 0xd4212b };
const W = 480, H = 264;

interface Studio { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; env: THREE.WebGLRenderTarget }
let studio: Studio | null = null, idle = 0;
function open(): Studio {
  if (studio) return studio;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(W, H, false);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(r), room = new RoomEnvironment(), env = pm.fromScene(room, 0.03);
  pm.dispose(); room.dispose();
  scene.environment = env.texture;
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-4, 8, 5);
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xb0a898, 0.5));
  return (studio = { r, scene, cam: new THREE.PerspectiveCamera(24, W / H, 0.1, 60), env });
}
/** A graphics context is dear on a phone: let it go when nobody asks for pictures. */
function close(): void {
  if (!studio) return;
  studio.env.dispose(); studio.r.dispose(); studio.r.forceContextLoss();
  studio = null;
}

const kept = new Map<string, Promise<string>>();
let line: Promise<unknown> = Promise.resolve();
/** A picture of the car on a clear ground, as a data URL. */
export function carPicture(id: string): Promise<string> {
  let p = kept.get(id);
  if (p) return p;
  const d = id === 'tank' ? { body: 'suv' as const, len: 5.7, wid: 2.9, hgt: 2.35, wheelR: 0.4, model: 'tank' } : (MODEL_DIMS as Record<string, CarDims>)[id] ?? MODEL_DIMS.cobalt;
  p = line.then(async () => {
    await anyBody(id, roomy() ? 'mid' : 'lo');
    window.clearTimeout(idle);
    const s = open(), car = buildCar(d, { color: COLOR[id] ?? 0xffffff });
    s.scene.add(car.group);
    car.group.rotation.y = 0.72;
    car.pose?.(0.28, 0, 0);
    const far = Math.max(d.len * 1.7, d.hgt * 3.7);
    s.cam.position.set(0, d.hgt * 0.95, far);
    s.cam.lookAt(0, d.hgt * 0.42, 0);
    s.r.render(s.scene, s.cam);
    const url = s.r.domElement.toDataURL('image/webp', 0.86);
    s.scene.remove(car.group);
    car.free?.();
    idle = window.setTimeout(close, 2500);
    return url;
  });
  line = p.catch(() => undefined);
  kept.set(id, p);
  return p;
}

const faces = new Map<string, Promise<string>>();
/** Head and shoulders of somebody, as a data URL. */
export function facePicture(id: string, look: PersonLook): Promise<string> {
  let p = faces.get(id);
  if (p) return p;
  p = line.then(async () => {
    window.clearTimeout(idle);
    const m = buildPerson(look), s = open();
    s.scene.add(m.group);
    // clothes and hair of his own may still be on their way
    await new Promise((r) => window.setTimeout(r, 700));
    animatePerson(m, 0.016, 0);
    m.group.updateMatrixWorld(true);
    const top = (look.height ?? 1.75) * 1.0, cam = s.cam;
    s.r.setSize(200, 200, false); cam.aspect = 1; cam.updateProjectionMatrix();
    m.group.rotation.y = 0.3;
    cam.position.set(0, top - 0.1, 1.12); cam.lookAt(0, top - 0.15, 0);
    s.r.render(s.scene, cam);
    const url = s.r.domElement.toDataURL('image/webp', 0.86);
    s.scene.remove(m.group);
    s.r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
    idle = window.setTimeout(close, 2500);
    return url;
  });
  line = p.catch(() => undefined);
  faces.set(id, p);
  return p;
}
