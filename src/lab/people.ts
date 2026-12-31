// A viewer for the people, for development only (the build uses index.html alone).
// lab-people.html?set=lineup|poses|crowd&yaw=0&pitch=8&dist=9&x=0&y=0.9&from=0&n=99&turn=0&pose=idle&speed=0&t=1
//   set    lineup: every outfit and age, three rows (front, side, back); poses: one look in each pose;
//          crowd: forty random pedestrians
//   yaw, pitch, dist, x, y   the camera: degrees round and above the target, metres away, the target
//   from, n                  a slice of the line-up;  rows=1 for a single row turned by `turn` degrees
//   pose, speed, t           the pose and walking speed of everybody, and how long they have been at it
import * as THREE from 'three';
import { mulberry32 } from '../shared/dom';
import { restOfFolk, wantFolk } from '../engine/folk';
import { packReady } from '../engine/pack';
import { RealSky } from '../engine/sky';
import { holdIn, COURIER_FARGO_LOOK, COURIER_LOOK, FIREMAN_LOOK, MEDIC_LOOK, POLICE_LOOK, animatePerson, buildPerson, personStats, randomLook, type Person, type PersonLook, type Pose } from '../engine/people';
import { held, type Held } from '../life/held';
import { LOOKS as CAST } from '../life/cast';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number): number => (q.has(k) ? Number(q.get(k)) : d);
const set = q.get('set') ?? 'lineup';

// real=1: the people of the picture pack; look=n&rows=1&dist=1&y=1.6: one face from close by
if (q.get('real') === '1') { await packReady(); await restOfFolk(q.get('few') === '1'); await wantFolk('m', { wear: ['ypxl', 'ypxv', 'ppx', 'iiv', 'mxs', 'staff', 'desk', 'patrol'], hair: ['bald'], gear: ['peaked', 'beanie', 'cook'] }); await wantFolk('f', { hair: ['layered', 'fringe', 'pixie', 'lowbun'], wear: ['hoodie', 'staff', 'desk', 'med'], gear: ['doppi', 'glasses'] }); }
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfe3f2);
// the same light as the games at midday
const hemi = new THREE.HemisphereLight(new THREE.Color(0x2f86e6).lerp(new THREE.Color(0xffffff), 0.6), 0x8a8470, 1.3);
const sun = new THREE.DirectionalLight(0xffffff, 2.6);
sun.position.set(0.35, 0.9, 0.42).multiplyScalar(100);
scene.add(hemi, sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.88, color: 0x9a9890 }));
scene.add(ground);
const camera = new THREE.PerspectiveCamera(num('fov', 30), 1, 0.1, 5000);
if (q.get('real') === '1') {
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true;
  const sky = new RealSky(renderer, false); sky.bind(scene); sky.setTime(num('time', 10.5 * 60)); scene.add(sky.mesh);
  scene.environmentIntensity = sky.envI; hemi.intensity = 0.15; sun.color.copy(sky.sunCol); sun.intensity = sky.sunI; sun.position.copy(sky.sunDir).multiplyScalar(60);
  sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 150 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.02; scene.background = null;
}

const base = { skin: 0xd6a47a, hair: 0x17120f };
const LOOKS: [string, PersonLook][] = q.get('cast') === '1' ? Object.entries(CAST) : [
  ['shirt', { ...base, shirt: 0xf2f2ee, pants: 0x23262b, outfit: 'shirt', sleeves: 'short', hat: 'doppi', beard: 'moustache' }],
  ['shirt long checks', { ...base, shirt: 0x8fa9c4, pants: 0x4a4036, outfit: 'shirt', pattern: 1 }],
  ['tshirt', { ...base, shirt: 0x2f5fa8, pants: 0x3b5a82, outfit: 'tshirt', hat: 'cap', shoes: 0xe9e7e0 }],
  ['jacket', { ...base, shirt: 0x3a4a3a, pants: 0x2c4468, outfit: 'jacket', build: 'heavy' }],
  ['suit', { ...base, shirt: 0x1f2a44, pants: 0x1f2a44, outfit: 'suit', beard: 'short' }],
  ['chopon elder', { ...base, shirt: 0xf2f2ee, pants: 0x23262b, hair: 0xc9c9c5, outfit: 'chopon', pattern: 0, hat: 'doppi', beard: 'full', beardColor: 0xf0f0ec, age: 'elder' }],
  ['chopon green', { ...base, shirt: 0xf2f2ee, pants: 0x1b1c1f, outfit: 'chopon', pattern: 1, hat: 'doppi', beard: 'short' }],
  ['elder shirt', { ...base, shirt: 0xd9dcdf, pants: 0x4a4036, hair: 0x9a9a98, outfit: 'shirt', hat: 'doppi', beard: 'short', beardColor: 0xe2e2de, age: 'elder', hairStyle: 'balding', build: 'heavy' }],
  ['atlas + scarf', { ...base, skin: 0xe2b48c, shirt: 0, pants: 0, female: true, outfit: 'atlas', pattern: 0, hat: 'scarf', hatColor: 0xf2ede4, hairStyle: 'bun' }],
  ['atlas red', { ...base, skin: 0xe6bd98, shirt: 0, pants: 0, female: true, outfit: 'atlas', pattern: 1, hairStyle: 'long' }],
  ['adras blue', { ...base, shirt: 0, pants: 0, female: true, outfit: 'atlas', pattern: 2, hat: 'scarf', hatColor: 0x9db4c9, hairStyle: 'bun' }],
  ['atlas green elder', { ...base, hair: 0x9a9a98, shirt: 0, pants: 0, female: true, age: 'elder', outfit: 'atlas', pattern: 3, hat: 'hijab', hatColor: 0xf2ede4 }],
  ['floral dress', { ...base, shirt: 0, pants: 0, female: true, outfit: 'dress', pattern: 1, hat: 'scarf', hatColor: 0xc8303a, hairStyle: 'bun' }],
  ['dress + hijab', { ...base, skin: 0xe6bd98, shirt: 0x4a5a78, pants: 0x4a5a78, female: true, outfit: 'dress', hat: 'hijab', hatColor: 0xd8c7a8 }],
  ['blouse + skirt', { ...base, shirt: 0xf2ede4, pants: 0x2c3a52, female: true, outfit: 'skirt', hairStyle: 'long' }],
  ['tshirt + jeans (f)', { ...base, skin: 0xe9c6a2, shirt: 0xc23b3b, pants: 0x3b5a82, female: true, outfit: 'tshirt', hairStyle: 'long', shoes: 0xe9e7e0 }],
  ['suit (f)', { ...base, shirt: 0x2b2d33, pants: 0x2b2d33, female: true, outfit: 'suit', hairStyle: 'bun' }],
  ['schoolboy', { ...base, shirt: 0xf4f4f0, pants: 0x1f2a44, outfit: 'school', age: 'child' }],
  ['schoolgirl', { ...base, shirt: 0xf4f4f0, pants: 0x1f2a44, female: true, outfit: 'skirt', age: 'child', shoes: 0xe9e7e0 }],
  ['girl atlas', { ...base, shirt: 0, pants: 0, female: true, outfit: 'atlas', pattern: 4, age: 'child', hat: 'doppi' }],
  ['boy tshirt', { ...base, shirt: 0xd9a441, pants: 0x2c3a52, outfit: 'tshirt', age: 'child', hat: 'cap', hatColor: 0xc7201f }],
  ['courier', COURIER_LOOK],
  ['courier Fargo', COURIER_FARGO_LOOK],
  ['police', POLICE_LOOK],
  ['medic', MEDIC_LOOK],
  ['fireman', FIREMAN_LOOK],
  ['police vest', { ...POLICE_LOOK, real: { wear: 'ypxv', camera: 'off' } }],
  ['police long', { ...POLICE_LOOK, real: { wear: 'ypxl', camera: 'on', gear: ['peaked'] } }],
  ['ppx', { ...POLICE_LOOK, real: { wear: 'ppx', gear: ['kepi'] } }],
  ['iiv', { ...POLICE_LOOK, real: { wear: 'iiv', gear: ['kepi'] } }],
  ['mxs', { ...POLICE_LOOK, real: { wear: 'mxs' } }],
  ['staff', { ...base, shirt: 0xed1f2b, pants: 0x23262b, real: { wear: 'staff' } }],
  ['desk', { ...base, shirt: 0xf2f2ee, pants: 0x23262b, real: { wear: 'desk' } }],
  ['patrol', { ...base, shirt: 0x2a3550, pants: 0x23262b, real: { wear: 'patrol' } }],
  ['hoodie red', { ...base, shirt: 0xc0161f, pants: 0x3b5a82, build: 'slim', real: { wear: 'hoodie', years: 22, cut: 'wavy' } }],
  ['old style look', { shirt: 0x5a5f66, pants: 0x4a4036, skin: 0xc9956a, hair: 0x8a8a8a, hat: 'doppi', hatColor: 0x1b1c1f }],
  ['old style (f)', { shirt: 0xb23a48, pants: 0x8a2f5c, skin: 0xe2b48c, hair: 0x1c1512, hat: 'scarf', hatColor: 0xf2ede4, female: true }],
];
const POSES: Pose[] = ['idle', 'walk', 'wave', 'shake', 'give', 'carry', 'punch', 'angry', 'phone', 'sit', 'fallen'];

const ACTS: [Pose, Held?][] = [['salute'], ['halt', 'baton'], ['ask'], ['fold'], ['hips'], ['cheer'], ['hurry'], ['stir', 'ladle'], ['drive'], ['floor'], ['eat', 'spoon'], ['play', 'phone'], ['lie']];

const people: { p: Person; speed: number; name: string }[] = [];
const add = (name: string, look: PersonLook, x: number, z: number, turn: number, pose: Pose, speed: number): void => {
  const p = buildPerson(look);
  p.group.position.set(x, 0, z);
  p.group.rotation.y = (turn * Math.PI) / 180;
  p.pose = pose;
  p.phase = 0;
  if (q.get('talk') === '1' && p.folk) p.folk.talk = 999;
  scene.add(p.group);
  people.push({ p, speed, name });
};

const pose = (q.get('pose') ?? 'idle') as Pose;
const speed = num('speed', pose === 'walk' ? 1.4 : 0);
if (set === 'poses') {
  const look = LOOKS[num('look', 0)][1];
  POSES.forEach((po, i) => add(po, look, (i - (POSES.length - 1) / 2) * 1.25, 0, num('turn', 0), po, po === 'walk' ? 1.4 : po === 'carry' ? num('speed', 0) : 0));
} else if (set === 'acts') {
  const look = LOOKS[num('look', 0)][1];
  ACTS.slice(num('from', 0), num('from', 0) + num('n', 99)).forEach(([po, thing], i, all) => {
    add(po, look, (i - (all.length - 1) / 2) * 1.35, 0, num('turn', 0), po, po === 'hurry' ? num('speed', 0) : 0);
    const p = people[people.length - 1].p;
    if (thing) holdIn(p, 'R', held(thing));
    if (po === 'drive') p.group.position.y = -0.4;
  });
} else if (set === 'hair') {
  // every haircut of a woman (or sex=m), on faces one after another
  const f = q.get('sex') !== 'm', cuts = f ? ['ponytail', 'bun', 'lowbun', 'bob', 'long', 'wavy', 'layered', 'fringe', 'braids', 'pixie'] : ['short', 'side', 'wavy', 'crop', 'receding', 'bald'];
  await wantFolk(f ? 'f' : 'm', { hair: cuts });
  cuts.forEach((cut, i) => add(cut, { ...base, shirt: 0x6a4a5a, pants: 0x2c3a52, female: f, outfit: f ? 'dress' : 'shirt', real: { years: num('years', 32), face: num('face', i), cut } }, (i - (cuts.length - 1) / 2) * 0.62, 0, num('turn', 0), pose, speed));
} else if (set === 'faces') {
  const f = q.get('sex') !== 'm';
  for (let i = 0; i < 12; i++) add('', { ...base, shirt: 0x6a4a5a, pants: 0x2c3a52, female: f, outfit: f ? 'dress' : 'shirt', real: { years: num('years', 32), face: num('from', 0) + i, cut: q.get('cut') ?? (f ? 'long' : 'short') } }, (i - 5.5) * 0.52, 0, num('turn', 0), pose, speed);
} else if (set === 'crowd') {
  const rnd = mulberry32(num('seed', 7));
  for (let i = 0; i < num('n', 40); i++) add('', randomLook(rnd), (i % 10 - 4.5) * 0.9, -Math.floor(i / 10) * 1.6, num('turn', 0), pose, speed);
} else {
  const list = LOOKS.slice(num('from', 0), num('from', 0) + num('n', 99));
  const rows = num('rows', 3);
  list.forEach(([name, look], i) => {
    const x = (i - (list.length - 1) / 2) * 0.85;
    if (rows === 1) add(name, look, x, 0, num('turn', 0), pose, speed);
    else [0, 90, 180].forEach((turn, r) => add(name, look, x, -r * 2.2, turn, pose, speed));
  });
}

function frame(dt: number): void {
  for (const e of people) animatePerson(e.p, dt, e.speed);
}
function draw(): void {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const yaw = (num('yaw', 0) * Math.PI) / 180, pitch = (num('pitch', 8) * Math.PI) / 180, dist = num('dist', set === 'poses' ? 16 : 14);
  const tx = num('x', 0), ty = num('y', 0.9), tz = num('z', set === 'lineup' && num('rows', 3) === 3 ? -2.2 : set === 'crowd' ? -2.4 : 0);
  camera.position.set(tx + Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, tz + Math.cos(yaw) * Math.cos(pitch) * dist);
  camera.lookAt(tx, ty, tz);
  renderer.render(scene, camera);
  const st = people.map((e) => personStats(e.p).triangles);
  document.getElementById('info')!.textContent = `${people.length} people · triangles ${Math.min(...st)}–${Math.max(...st)} · draw calls ${renderer.info.render.calls} · scene triangles ${renderer.info.render.triangles}`;
}

// settle into the pose, then hold at time t
const t0 = num('t', 1);
for (let k = 0; k < Math.round(t0 * 60); k++) frame(1 / 60);
frame(0);
draw();
let last = performance.now();
const live = q.get('live') === '1';
function loop(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (live) frame(dt);
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
window.addEventListener('resize', draw);
(window as unknown as { __lab: unknown }).__lab = { people, frame, draw, scene, camera, renderer, LOOKS, stats: () => people.map((e) => ({ name: e.name, ...personStats(e.p) })) };
