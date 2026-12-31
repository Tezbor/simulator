// A viewer for the car models: a development tool, not part of the site (the build only takes
// index.html). Open /lab-cars.html. Everything is set from the address, so a picture can be
// taken again exactly:
//   m=cobalt,spark   which models (default: all; also police, ambulance, fire, bus, truck, tractor, taxi)
//   az=30 el=18 dist=9   camera: degrees round the car (0 is from behind, 90 from its left, 180 from the front),
//                        degrees up, metres away
//   focus=2          look at the third car of the row (default: the middle of the row)
//   chase=1          the game's chase camera behind the focused car
//   col=f5f5f2       paint for every car     lamps=1  indicators and brake lamps lit
//   ortho=1          no perspective (to compare side views)     live=1  the player's turning wheels
//   brand=fargo      the company's mark (tezbor, tezride)     no=01 777 UZZ  a number of its own     night=1  dusk light
//   real=1           the detailed bodies, a real sky and shadows; t=13 is the hour; lod=hi|mid|lo; dent=1 has them crashed
import * as THREE from 'three';
import { MODEL_DIMS, SERVICE, buildCar, type CarDims, type CarLook, type CarMesh } from '../engine/cars';
import { loadCars, setCarLamps, setTrafficLod } from '../engine/packcar';
import { RealSky } from '../engine/sky';
import { packTexture } from '../engine/pack';
import { CRAFT_DIMS } from '../engine/craft';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number): number => (q.has(k) ? Number(q.get(k)) : d);
const names = (q.get('m') ?? 'cobalt,nexia,lacetti,spark,matiz,damas,labo,malibu,onix,tracker,song,han,chazor').split(',');
const col = q.has('col') ? parseInt(q.get('col')!, 16) : null;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(q.has('night') ? 0x394a86 : 0x9fc4e8);
// the game's light at late morning
const night = q.has('night');
const sun = new THREE.DirectionalLight(night ? 0xff9a4a : 0xfff4e0, night ? 1.3 : 2.5);
sun.position.set(0.55, 0.8, 0.42).multiplyScalar(100);
const hemi = new THREE.HemisphereLight(0xcfe0f5, night ? 0x4a4a50 : 0x8a8470, night ? 0.85 : 1.28);
scene.add(sun, hemi);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.88, color: 0x6d7076 }));
scene.add(ground);

const defs: Record<string, { dims: CarDims; look: CarLook }> = {
  police: SERVICE.police, ambulance: SERVICE.ambulance, fire: SERVICE.fire, bus: SERVICE.bus,
  truck: { dims: { body: 'truck', len: 7.4, wid: 2.4, hgt: 2.9, wheelR: 0.5 }, look: { color: 0x2d4a7a } },
  tractor: { dims: { body: 'truck', len: 3.9, wid: 1.9, hgt: 2.5, wheelR: 0.62, model: 'tractor' }, look: { color: 0x2f6fb0 } },
  taxi: { dims: MODEL_DIMS.cobalt, look: { color: 0xf2c318, taxi: true } },
  ...Object.fromEntries(Object.entries(CRAFT_DIMS).map(([k, dims]) => [k, { dims, look: { color: 0xffffff } }])),
};
const real = q.has('real');
let sky: RealSky | null = null;
if (real) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  sky = new RealSky(renderer, false);
  sky.bind(scene);
  scene.add(sky.mesh);
  scene.remove(hemi);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 220 });
  sun.shadow.normalBias = 0.03;
  setTrafficLod((q.get('lod') ?? 'mid') as 'hi');
  await loadCars(names.map((n) => ({ police: 'cobalt', taxi: 'cobalt', li: 'song' })[n] ?? n), (q.get('lod') ?? (q.has('live') ? 'hi' : 'mid')) as 'hi');
  const road = await packTexture('surfaces/road.webp', { srgb: true, repeat: true });
  if (road) { road.repeat.set(80, 80); ground.material = new THREE.MeshStandardMaterial({ map: road, roughness: 0.92 }) as unknown as THREE.MeshStandardMaterial; }
  ground.receiveShadow = true;
  await new Promise((r) => setTimeout(r, 1200));
  const hour = num('t', 13);
  sky.setTime(hour * 60);
  sun.color.copy(sky.sunCol); sun.intensity = sky.sunI; sun.position.copy(sky.sunDir).multiplyScalar(100);
  scene.environmentIntensity = sky.envI;
  setCarLamps(hour > 19 || hour < 6 ? 1 : 0);
}
const cars: CarMesh[] = [];
const info: string[] = [];
let x = 0;
const gap = num('gap', 0.9);
const line = q.has('line');
const stats: Record<string, number> = {};
for (const n of names) {
  const def = defs[n] as { dims: CarDims; look: CarLook } | undefined;
  const d: CarDims = def ? def.dims : (MODEL_DIMS as Record<string, CarDims>)[n] ?? { body: n as CarDims['body'], len: num('len', 4.4), wid: num('wid', 1.72), hgt: num('hgt', 1.5), wheelR: num('wr', 0.31) };
  const look: CarLook = { ...(def ? def.look : { color: 0xf5f5f2 }) };
  if (col !== null && !def) look.color = col;
  if (q.has('live')) look.liveWheels = true;
  if (q.has('brand')) look.brand = q.get('brand') as CarLook['brand'];
  if (q.has('no')) look.number = q.get('no')!;
  const t0 = performance.now();
  const car = buildCar(d, look);
  const ms = performance.now() - t0;
  // side by side, or nose to tail with line=1 (to compare side views)
  const step = line ? d.len : d.wid;
  x -= step / 2;
  if (line) car.group.position.set(0, 0, x); else car.group.position.set(x, 0, 0);
  x -= step / 2 + gap;
  if (q.has('lamps')) { car.indL.visible = car.indR.visible = car.brake.visible = true; }
  if (q.has('steer')) car.pose?.(Number(q.get('steer')), 0.4, 0.4);
  if (q.has('dent')) { car.dent?.(0.45, 0.6, d.len / 2, 0, -1, 0.8); car.dent?.(d.wid / 2, 0.7, 0.2, -1, 0, 0.6); car.dent?.(-0.4, 0.6, -d.len / 2, 0, 1, 0.5); }
  if (q.has('steer')) for (let i = 0; i < 2 && i < car.wheels.length; i++) car.wheels[i].rotation.y = Number(q.get('steer'));
  scene.add(car.group);
  cars.push(car);
  let tris = 0;
  car.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.visible && m.geometry.index && m.geometry.getAttribute('color')) tris += m.geometry.index.count / 3;
  });
  stats[n] = tris;
  info.push(`${n} ${tris} tris ${ms.toFixed(0)} ms`);
}
document.getElementById('info')!.textContent = q.has('quiet') ? '' : info.join('   ');

const along = (c: CarMesh): number => (line ? c.group.position.z : c.group.position.x);
const focus = q.has('focus') ? along(cars[Math.min(cars.length - 1, Number(q.get('focus')))]) : (along(cars[0]) + along(cars[cars.length - 1])) / 2;
const ortho = q.has('ortho');
const cam: THREE.PerspectiveCamera | THREE.OrthographicCamera = ortho ? new THREE.OrthographicCamera() : new THREE.PerspectiveCamera(num('fov', 40), 1, 0.2, 5000);

function render(): void {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  const az = (num('az', 35) * Math.PI) / 180, el = (num('el', 16) * Math.PI) / 180;
  let dist = num('dist', 9), ty = num('ty', 0.7);
  const target = line ? new THREE.Vector3(0, ty, focus) : new THREE.Vector3(focus, ty, num('tz', 0));
  const fx = line ? 0 : focus, fz = line ? focus : 0;
  if (q.has('chase')) {
    // as in the game: about 8 m behind and 3.5 m up, looking a little ahead of the car
    cam.position.set(fx, num('up', 3.5), fz - num('back', 8.2));
    target.set(fx, 1.2, fz + 5);
    (cam as THREE.PerspectiveCamera).fov = 56;
  } else {
    cam.position.set(fx + Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, fz - Math.cos(az) * Math.cos(el) * dist);
  }
  if (ortho) {
    const c = cam as THREE.OrthographicCamera;
    const span = num('span', Math.abs(x) + 2);
    c.left = -span / 2; c.right = span / 2; c.top = (span / 2) * (h / w); c.bottom = -(span / 2) * (h / w); c.near = 0.1; c.far = 500;
    dist = 60;
    cam.position.set(fx + Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, fz - Math.cos(az) * Math.cos(el) * dist);
  } else (cam as THREE.PerspectiveCamera).aspect = w / h;
  if (sky) sky.mesh.position.copy(cam.position);
  cam.lookAt(target);
  cam.updateProjectionMatrix();
  renderer.render(scene, cam);
}
render();
// the marks of two of the companies are files that arrive a moment later
for (const ms of [400, 1500]) window.setTimeout(render, ms);
window.addEventListener('resize', render);
(window as unknown as { __lab: unknown }).__lab = { render, stats, cars, scene, renderer };
