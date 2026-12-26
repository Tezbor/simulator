// Photographs people and cars out of the picture pack on a clear ground, for the billboards. A development
// tool: open /lab-cutouts.html, look, then `await __cut.send()` hands the pictures to the receiver on this machine.
import * as THREE from 'three';
import { MODEL_DIMS, buildCar } from '../engine/cars';
import { restOfFolk, wantFolk } from '../engine/folk';
import { packReady } from '../engine/pack';
import { loadCars, setTrafficLod } from '../engine/packcar';
import { COURIER_FARGO_LOOK, animatePerson, buildPerson, holdIn, type PersonLook, type Pose } from '../engine/people';
import { RealSky, fineSkies } from '../engine/sky';
import { LOOKS } from '../life/cast';
import { held, type Held } from '../life/held';

const BUVI: PersonLook = { skin: 0xd6a47a, hair: 0x9a9a98, shirt: 0, pants: 0, female: true, age: 'elder', outfit: 'atlas', pattern: 3, hat: 'hijab', hatColor: 0xf2ede4 };
/** the same courier in Tezbor's green */
const GREEN: PersonLook = { ...COURIER_FARGO_LOOK, hatColor: 0x2f9a1d, vest: 0x2f9a1d, skin: 0xc8946a, real: { ...COURIER_FARGO_LOOK.real, face: 7, years: 26 } };
/** Who, how he stands, what he holds, how far he is turned (degrees), from which height to which he is shown, seconds into the pose. */
const PEOPLE: Record<string, { look: PersonLook; pose: Pose; hold?: Held; turn?: number; lo?: number; hi?: number; t?: number; speed?: number; w?: number; talk?: boolean; /** another colour for the tape on the parcel */ tape?: number }> = {
  courier: { look: COURIER_FARGO_LOOK, pose: 'carry', turn: 24, lo: 0.82, hi: 1.86 },
  runner: { look: COURIER_FARGO_LOOK, pose: 'carry', turn: 62, lo: 0, hi: 1.86, speed: 3.4, t: 1.32, w: 1.5 },
  tcourier: { look: GREEN, tape: 0x2f9a1d, pose: 'carry', turn: -22, lo: 0.82, hi: 1.86 },
  trunner: { look: GREEN, tape: 0x2f9a1d, pose: 'carry', turn: 62, lo: 0, hi: 1.86, speed: 3.4, t: 1.32, w: 1.5 },
  wave: { look: COURIER_FARGO_LOOK, pose: 'wave', turn: -12, lo: 0.82, hi: 2.06, t: 0.62, w: 1.25 },
  stop: { look: COURIER_FARGO_LOOK, pose: 'halt', turn: -8, lo: 0.82, hi: 1.92, w: 1.3 },
  sodiq: { look: LOOKS.sodiq, pose: 'phone', hold: 'call', turn: 20, lo: 0.9, hi: 1.96, talk: true },
  flex: { look: LOOKS.sodiq, pose: 'flex', turn: 4, lo: 0.92, hi: 2.02, w: 1.45 },
  dev: { look: LOOKS.shukurillo, pose: 'fold', turn: 18, lo: 0.84, hi: 1.88 },
  buvi: { look: BUVI, pose: 'ask', turn: 14, lo: 0.7, hi: 1.7, w: 1.25 },
  ota: { look: LOOKS.ota, pose: 'cheer', turn: 6, lo: 0.8, hi: 2.02, w: 1.5 },
  aka: { look: LOOKS.aka, pose: 'phone', hold: 'call', turn: -22, lo: 0.86, hi: 1.88 },
  qiz: { look: LOOKS.qiz, tape: 0x8a6a3c, pose: 'carry', turn: -24, lo: 0.78, hi: 1.76 },
  seller: { look: LOOKS.shopkeeper, pose: 'fold', turn: -14, lo: 0.84, hi: 1.88 },
  seller2: { look: LOOKS.shopkeeper, pose: 'ask', turn: 16, lo: 0.8, hi: 1.88, w: 1.3 },
  rich: { look: LOOKS.rich, pose: 'fold', turn: 16, lo: 0.84, hi: 1.9 },
  ramil: { look: LOOKS.ramil, pose: 'phone', hold: 'call', turn: 18, lo: 0.86, hi: 1.88, talk: true },
  oshpaz: { look: LOOKS.oshpaz, pose: 'ask', turn: 14, lo: 0.8, hi: 1.92, w: 1.3 },
  phone: { look: LOOKS.qiz, pose: 'play', hold: 'phone', turn: 20, lo: 0, hi: 1.4, w: 1.3 },
  xola: { look: LOOKS.xola, pose: 'hips', turn: -10, lo: 0.78, hi: 1.74, w: 1.2 },
};
/** Which car, its paint, the angle round it (180 is from the front), and how high the camera stands. */
const CARS: Record<string, { m: string; color: number; brand?: 'fargo'; az: number; el: number }> = {
  spark: { m: 'spark', color: 0xf4f4f1, brand: 'fargo', az: 142, el: 7 },
  damas: { m: 'damas', color: 0xf4f4f1, brand: 'fargo', az: 218, el: 7 },
  gspark: { m: 'spark', color: 0x2f9a1d, az: 142, el: 7 },
  labo: { m: 'labo', color: 0xf4f4f1, brand: 'fargo', az: 140, el: 8 },
};

const H = 560, renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setClearColor(0, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 0.1, 200);
await packReady();
await restOfFolk(false);
await wantFolk('m', { hair: ['bald'] });
setTrafficLod('mid');
await loadCars(Object.values(CARS).map((c) => c.m), 'mid');
await fineSkies();
const sky = new RealSky(renderer, false);
sky.bind(scene);
await new Promise((r) => setTimeout(r, 1200));
sky.setTime(11 * 60);
scene.background = null;
scene.environmentIntensity = sky.envI * 1.15;
const key = new THREE.DirectionalLight(0xfff3e2, 3.2), rim = new THREE.DirectionalLight(0xdfeaff, 2.1), fill = new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 0.55);
key.position.set(2.2, 3.2, 4); rim.position.set(-3, 2.6, -3.4);
scene.add(key, rim, fill);

const out: Record<string, HTMLCanvasElement> = {};
/** Cuts the empty border away. */
function trimmed(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(src, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) if (d[(j * c.width + i) * 4 + 3] > 12) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
  const r = document.createElement('canvas');
  r.width = x1 - x0 + 1; r.height = y1 - y0 + 1;
  r.getContext('2d')!.drawImage(c, x0, y0, r.width, r.height, 0, 0, r.width, r.height);
  return r;
}
function keep(name: string): void {
  const c = trimmed(renderer.domElement);
  c.title = name;
  out[name] = c;
  document.body.append(c);
}

/** The parcel with tape of another colour. */
function retape(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const q = g.clone(), c = q.getAttribute('color') as THREE.BufferAttribute, to = new THREE.Color(color);
  for (let i = 0; i < c.count; i++) if (c.getX(i) > c.getY(i) * 3) c.setXYZ(i, to.r, to.g, to.b);
  return q;
}
for (const [name, o] of Object.entries(PEOPLE)) {
  const p = buildPerson(o.look), lo = o.lo ?? 0, hi = o.hi ?? 1.9, tall = hi - lo;
  p.pose = o.pose; p.phase = 0;
  p.group.rotation.y = ((o.turn ?? 0) * Math.PI) / 180;
  if (o.hold) holdIn(p, 'R', held(o.hold));
  if (o.talk && p.folk) p.folk.talk = 999;
  if (o.tape !== undefined) p.parcel.geometry = retape(p.parcel.geometry, o.tape);
  scene.add(p.group);
  for (let k = 0; k < Math.round((o.t ?? 1.4) * 60); k++) animatePerson(p, 1 / 60, o.speed ?? 0);
  const wide = (o.w ?? 1) * 1.02;
  renderer.setSize(Math.round((H * wide) / tall), H, false);
  cam.fov = 20; cam.aspect = wide / tall;
  const dist = tall / 2 / Math.tan((10 * Math.PI) / 180);
  cam.position.set(0, (lo + hi) / 2 + 0.05, dist); cam.lookAt(0, (lo + hi) / 2, 0); cam.updateProjectionMatrix();
  renderer.render(scene, cam);
  keep(name);
  scene.remove(p.group);
}
for (const [name, o] of Object.entries(CARS)) {
  const d = (MODEL_DIMS as Record<string, Parameters<typeof buildCar>[0]>)[o.m], car = buildCar(d, { color: o.color, brand: o.brand });
  // no shadow under it: the poster draws its own
  car.group.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).transparent && (m.material as THREE.MeshBasicMaterial).isMeshBasicMaterial) m.visible = false; });
  scene.add(car.group);
  const az = (o.az * Math.PI) / 180, el = (o.el * Math.PI) / 180, dist = 15;
  renderer.setSize(980, 560, false);
  cam.aspect = 980 / 560; cam.fov = 17.5;
  cam.position.set(Math.sin(az) * Math.cos(el) * dist, d.hgt / 2 + Math.sin(el) * dist, -Math.cos(az) * Math.cos(el) * dist); cam.lookAt(0, d.hgt / 2, 0); cam.updateProjectionMatrix();
  renderer.render(scene, cam);
  keep(name);
  scene.remove(car.group);
}
{
  // a heap of parcels: the ones the couriers carry
  const heap = new THREE.Group(), box = buildPerson(COURIER_FARGO_LOOK).parcel, plain = retape(box.geometry, 0x8a6a3c);
  for (const [x, y, z, s, r] of [[-0.36, 0, 0, 1.25, 0.14], [0.36, 0, 0.05, 1.1, -0.2], [0.02, 0, 0.42, 0.85, 0.5], [-0.3, 0.42, 0, 0.95, -0.3], [0.32, 0.37, 0.02, 0.8, 0.35], [0.02, 0.74, 0, 0.8, 0.1]]) {
    const m = new THREE.Mesh(plain, box.material);
    m.geometry.computeBoundingBox();
    const b = m.geometry.boundingBox!;
    m.scale.setScalar(s); m.rotation.y = r; m.position.set(x, y - b.min.y * s, z);
    heap.add(m);
  }
  scene.add(heap);
  renderer.setSize(720, 560, false);
  cam.aspect = 720 / 560; cam.fov = 20;
  cam.position.set(0.9, 1.2, 4.6); cam.lookAt(0, 0.52, 0); cam.updateProjectionMatrix();
  renderer.render(scene, cam);
  keep('boxes');
}
document.getElementById('info')!.textContent = Object.entries(out).map(([n, c]) => `${n} ${c.width}×${c.height}`).join('  ');
async function post(file: string, c: HTMLCanvasElement, tall = c.height): Promise<number> {
  const s = document.createElement('canvas'), k = Math.min(1, tall / c.height);
  s.width = Math.round(c.width * k); s.height = Math.round(c.height * k);
  const x = s.getContext('2d')!;
  x.imageSmoothingQuality = 'high';
  x.drawImage(c, 0, 0, s.width, s.height);
  const b = (await new Promise<Blob | null>((r) => s.toBlob(r, 'image/webp', 0.86)))!;
  await fetch('http://127.0.0.1:5999/' + file, { method: 'POST', mode: 'no-cors', body: new Blob([b], { type: 'text/plain' }) });
  return b.size;
}
(window as unknown as { __cut: unknown }).__cut = {
  out,
  /** width of the whole contact sheet */
  sheet(per = 10, h = 200): HTMLCanvasElement {
    const l = Object.entries(out), c = document.createElement('canvas'), W = 190;
    c.width = W * per; c.height = Math.ceil(l.length / per) * h;
    const x = c.getContext('2d')!;
    x.fillStyle = '#7f93a5'; x.fillRect(0, 0, c.width, c.height);
    l.forEach(([n, q], i) => { const k = Math.min((W - 8) / q.width, (h - 20) / q.height); x.drawImage(q, (i % per) * W + 4, Math.floor(i / per) * h + 16, q.width * k, q.height * k); x.fillStyle = '#ff0'; x.font = '13px sans-serif'; x.fillText(n, (i % per) * W + 5, Math.floor(i / per) * h + 13); });
    return c;
  },
  post,
  async send(): Promise<Record<string, number>> { const r: Record<string, number> = {}; for (const [n, c] of Object.entries(out)) r[n] = await post(`ad-${n}.webp`, c, 500); return r; },
};
