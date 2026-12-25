// The shop itself: the room, the counter, three parcel shelves, the racks, the street outside,
// where people may walk and where they stand. Metres; the door is in the front wall, +z is the street.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mulberry32 } from '../shared/dom';
import { t } from '../shared/i18n';
import { MODEL_DIMS, buildCar } from '../engine/cars';
import { Builder } from '../engine/geo';
import { Pace } from '../engine/pace';
import { KIND, groundMaterial, kinds, loadSurfaces } from '../engine/surface';
import { hasTrees, treeDepth, treeGeometry, treeMaterial } from '../engine/trees';
import { pickQuality } from '../engine/world';
import { cellOf, goodMaterial, goodShapes, goodsPicture, ticketStrip } from './goodsArt';
import { DEPTH, GOODS, ON_RACK, type Shape } from './marketData';

export interface Pt { x: number; z: number }

/** the middle of each parcel shelf, A to C, along the back wall */
export const SHELVES = [-4.1, -2.75, -1.4];
/** where a person stands at each rack, in the order of the racks in marketData */
export const STANDS: (Pt & { face: number })[] = [
  { x: 3.55, z: 1.3, face: Math.PI / 2 }, { x: 3.55, z: -0.7, face: Math.PI / 2 }, { x: 3.3, z: -2.6, face: Math.PI },
  { x: 1.5, z: -2.6, face: Math.PI }, { x: 0.45, z: 0.4, face: Math.PI / 2 }, { x: 2.75, z: 0.4, face: -Math.PI / 2 },
];

// x0, z0, x1, z1
const SOLID = [
  [-4.7, -1.45, -0.9, -0.75], [-5, -4, -0.6, -3.3], [0.6, -4, 4.4, -3.3], [4.2, -1.7, 5, 2.2], [1.05, -0.8, 2.15, 1.6],
  [-5.3, -4.3, -4.9, 4.2], [4.9, -4.3, 5.3, 4.2], [-5, 3.85, 2.15, 4.15], [3.85, 3.85, 5, 4.15], [-5, -4.3, 5, -3.9], [-4.8, 4.1, -0.3, 5.1],
];

export function blocked(x: number, z: number): boolean {
  const r = 0.26;
  if (x < -6.5 || x > 6.5 || z > 7.6) return true;
  if ((x < -5 || x > 5) && z < 4.2) return true;
  return SOLID.some((b) => x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r);
}

const HUB: Pt = { x: 3, z: 2.75 };

/** From a place to the open floor behind the door, round the furniture. */
function toHub(p: Pt): Pt[] {
  if (p.z > 3.5) return [p, { x: 3, z: 5 }, HUB];
  if (p.x > 2.4) return p.z < -2 ? [p, { x: 3, z: -2.6 }, HUB] : [p, { x: 3, z: p.z }, HUB];
  if (p.z < -2 && p.x > 0) return [p, { x: 3, z: -2.6 }, HUB];
  if (p.x > 0) return [p, { x: p.x, z: 2.75 }, HUB];
  // the second till: out between its queue and the parcels
  if (p.x < -2.7 && p.x > -3.4) return [p, { x: -3.55, z: p.z + 0.1 }, { x: -3.55, z: 2.95 }, HUB];
  // at the counter: step aside, so as not to walk through the queue
  return [p, { x: -1.2, z: p.z + 0.1 }, { x: -1.2, z: 2.75 }, HUB];
}

export function wayBetween(a: Pt, b: Pt): Pt[] {
  if (Math.hypot(a.x - b.x, a.z - b.z) < 0.05) return [b];
  // moving up in the queue
  if (a.x < -0.9 && b.x < -0.9 && a.z < 3.5 && b.z < 3.5) return [b];
  const back = b.x < -0.9 && b.z < 3.5 ? [HUB, { x: b.x < -3.4 ? -3.9 : b.x < -2.7 ? -3.05 : -2.2, z: 2.85 }, b] : toHub(b).reverse();
  return [...toHub(a).slice(1), ...back.slice(1)].map((p) => ({ x: p.x, z: p.z }));
}

export function slotPos(shelf: number, slot: number): { x: number; y: number; z: number } {
  return { x: SHELVES[shelf] + (slot % 2 ? 0.28 : -0.28), y: 0.62 + Math.floor(slot / 2) * 0.55, z: -3.6 };
}

export interface ShopScene {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  pace: Pace;
  camera: THREE.PerspectiveCamera;
  parcelMesh(out: boolean): THREE.Mesh;
  addParcels(m: THREE.Mesh[]): void;
  setStock(good: number, n: number): void;
  mark(at: Pt | null): void;
  view(p: Pt): void;
  /** 0 in the morning, 1 when the shop closes: the light follows */
  daylight(k: number): void;
  dispose(): void;
}

function canvasTex(w: number, hh: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = hh;
  draw(cv.getContext('2d')!);
  const x = new THREE.CanvasTexture(cv);
  x.colorSpace = THREE.SRGBColorSpace;
  x.anisotropy = 8;
  return x;
}

const PAVE = 0xb9b2a6, ROAD = 0x4b4e54, KERB = 0xd8d4cc;

export function buildShop(host: HTMLElement): ShopScene {
  const q = pickQuality(), few = q === 'low';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb7d2e8);
  const renderer = new THREE.WebGLRenderer({ antialias: !few, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(few ? 1.25 : 2, window.devicePixelRatio || 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.appendChild(renderer.domElement);
  // light from everywhere: a bright room thrown on every surface
  const pm = new THREE.PMREMGenerator(renderer), box0 = new RoomEnvironment(), env = pm.fromScene(box0, 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.42;
  pm.dispose(); box0.dispose();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 90);
  scene.add(new THREE.HemisphereLight(0xfff4e4, 0x9a8870, 0.35));
  const sun = new THREE.DirectionalLight(0xffecd0, 3.1);
  sun.position.set(5, 12, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(few ? 1024 : 2048, few ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  scene.add(sun);
  void loadSurfaces(few);

  // ---- everything that never moves, one mesh for each stuff
  const front = new THREE.Group();
  scene.add(front);
  const kits: [Builder, THREE.Material, THREE.Object3D, boolean][] = [];
  const kit = (m: THREE.Material, to: THREE.Object3D = scene, casts = true): Builder => { const k = new Builder(); kits.push([k, m, to, casts]); return k; };
  const grain = canvasTex(256, 256, (c) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) { const y = (i * 37) % 256; c.strokeStyle = `rgba(70,35,10,${0.05 + ((i * 7) % 10) / 70})`; c.lineWidth = 1 + (i % 3); c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(80, y + (i % 7) - 3, 170, y - (i % 9) + 4, 256, y); c.stroke(); }
  });
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  const plaster = canvasTex(256, 256, (c) => { const im = c.createImageData(256, 256), rnd = mulberry32(5); for (let i = 0; i < 65536; i++) { const v = 236 + rnd() * 19; im.data.set([v, v, v - 2, 255], i * 4); } c.putImageData(im, 0, 0); });
  plaster.wrapS = plaster.wrapT = THREE.RepeatWrapping;
  const wood = kit(new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.5 }));
  const wall = kit(new THREE.MeshStandardMaterial({ vertexColors: true, map: plaster, roughness: 0.92 }));
  const plain = kit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
  const metal = kit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.75 }));
  const lit = kit(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), scene, false);
  const shell = kit(new THREE.MeshStandardMaterial({ vertexColors: true, map: plaster, roughness: 0.9 }), front);
  const frame = kit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3 }), front);
  const T = { tileU: 1.4 };
  const plate = (w: number, hh: number, x: number, y: number, z: number, tex: THREE.Texture, ry = 0, to: THREE.Object3D = scene, glow = false) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), glow ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
    o.position.set(x, y, z);
    o.rotation.y = ry;
    o.receiveShadow = !glow;
    to.add(o);
  };

  // ---- floor and street
  const tiles = canvasTex(512, 512, (c) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const k = (i * 7 + j * 11) % 5;
      c.fillStyle = ['#e9e1d3', '#e5dccd', '#ebe4d8', '#e2d8c8', '#e8dfd0'][k]; c.fillRect(i * 128, j * 128, 128, 128);
      c.strokeStyle = 'rgba(160,135,100,.16)'; c.lineWidth = 2;
      for (let v = 0; v < 3; v++) { c.beginPath(); c.moveTo(i * 128 + ((v * 53 + k * 20) % 128), j * 128); c.quadraticCurveTo(i * 128 + 64 + k * 9 - v * 20, j * 128 + 60, i * 128 + ((v * 31 + k * 40) % 128), j * 128 + 128); c.stroke(); }
    }
    c.strokeStyle = '#bfb29c'; c.lineWidth = 2.5;
    for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 128, 0); c.lineTo(i * 128, 512); c.moveTo(0, i * 128); c.lineTo(512, i * 128); c.stroke(); }
  });
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
  tiles.repeat.set(4.2, 3.4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.24, map: tiles }));
  floor.position.y = 0.006;
  floor.receiveShadow = true;
  scene.add(floor);
  const land = new Builder();
  land.floor(-40, -16, 40, 7.9, 0, PAVE); land.box(-40, -0.15, 7.8, 40, 0.02, 8.05, KERB); land.floor(-40, 8.05, 40, 24, -0.1, ROAD);
  const ground = new THREE.Mesh(kinds(land.build(), new Map([[PAVE, KIND.paving], [ROAD, KIND.asphalt], [KERB, KIND.curb]])), groundMaterial());
  ground.receiveShadow = true;
  scene.add(ground);
  for (let x = -36; x < 40; x += 7) plain.floor(x, 15.4, x + 3, 15.55, -0.085, 0xe8e8e2);

  // ---- walls
  const cream = 0xf4ecdd, trim = 0xff6501, dark = 0x3a332c;
  wall.box(-5.2, 0, -4.2, 5.2, 2.9, -4, cream, T); wall.box(-5.2, 0, -4, -5, 2.9, 4.1, cream, T); wall.box(5, 0, -4, 5.2, 2.9, 4.1, cream, T);
  plain.box(-5, 2.46, -4, 5, 2.62, -3.97, trim); plain.box(-5, 2.46, -4, -4.97, 2.62, 3.9, trim); plain.box(4.97, 2.46, -4, 5, 2.62, 3.9, trim);
  plain.box(-5, 0, -4, 5, 0.1, -3.975, 0x8b6f52); plain.box(-5, 0, -4, -4.975, 0.1, 3.9, 0x8b6f52); plain.box(4.975, 0, -4, 5, 0.1, 3.9, 0x8b6f52);
  wall.box(-5, 0, 3.9, 2.2, 0.45, 4.1, 0xd9cdb8, T); wall.box(3.8, 0, 3.9, 5, 0.45, 4.1, 0xd9cdb8, T);
  const glass = new THREE.MeshStandardMaterial({ roughness: 0.05, metalness: 0.1, color: 0xbfd8e6, transparent: true, opacity: 0.26, depthWrite: false });
  const pane = (w: number, hh: number, x: number, y: number, z: number, to: THREE.Object3D) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), glass); o.position.set(x, y, z); to.add(o); };
  for (const [a, b] of [[-5, 2.2], [3.8, 5]]) {
    pane(b - a, 1.75, (a + b) / 2, 1.33, 4, front);
    for (let x = a; x <= b + 0.01; x += (b - a) / (b - a > 3 ? 4 : 1)) frame.box(x - 0.035, 0.45, 3.95, x + 0.035, 2.2, 4.05, dark);
  }
  frame.box(-5.2, 2.2, 3.85, 5.2, 3.05, 4.15, trim);
  plate(6.6, 0.82, 0, 2.63, 4.17, canvasTex(1024, 128, (c) => {
    c.fillStyle = '#ff6501'; c.fillRect(0, 0, 1024, 128);
    c.fillStyle = '#fff'; c.font = '800 88px Montserrat Variable, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('Depo+  ·  Do‘kon', 512, 68);
  }), 0, front);
  // the flats above, seen from the street only
  shell.box(-14, 3.05, -4.2, 14, 9.6, 3.95, 0xd8c6a6, { tileU: 2.4 }); frame.box(-14.1, 9.6, -4.3, 14.1, 9.85, 4.2, 0xa89878);
  for (const y of [4, 6.9]) for (let x = -12; x <= 12; x += 3) {
    frame.box(x - 0.8, y, 3.94, x + 0.8, y + 1.6, 3.99, 0xf6f4ee); frame.box(x - 0.7, y + 0.1, 3.99, x - 0.04, y + 1.5, 4.0, 0x52697c); frame.box(x + 0.04, y + 0.1, 3.99, x + 0.7, y + 1.5, 4.0, 0x52697c);
    if ((x + y * 10) % 2 === 0) frame.box(x + 0.95, y + 0.1, 3.95, x + 1.55, y + 0.55, 4.25, 0xe9ebec);
  }
  // the neighbours: a chemist and a barber
  const next = (x0: number, x1: number, c: number, sign: string, hue: string) => {
    wall.box(x0, 0, -4.2, x1, 3.05, 3.9, 0xe6dac2, T); plain.box(x0 + 0.3, 2.2, 3.9, x1 - 0.3, 2.95, 4.02, c);
    metal.box(x0 + 0.5, 0.45, 3.9, (x0 + x1) / 2 - 0.2, 2.1, 3.94, 0x4a6172); metal.box((x0 + x1) / 2 + 0.2, 0, 3.9, x1 - 0.6, 2.1, 3.94, 0x5a4636);
    plate(4.4, 0.6, (x0 + x1) / 2, 2.57, 4.04, canvasTex(640, 88, (g) => { g.fillStyle = hue; g.fillRect(0, 0, 640, 88); g.fillStyle = '#fff'; g.font = '800 56px Montserrat Variable, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sign, 320, 47, 600); }));
  };
  next(-14, -5.2, 0x1f8a4c, t('mk.next.0'), '#1f8a4c'); next(5.2, 14, 0x26364a, t('mk.next.1'), '#26364a');
  // the door stands open against the wall
  frame.box(3.8, 0, 4.1, 3.86, 2.15, 5.1, 0x5b4634);
  // fruit in crates under the window
  const fruit: [number, number, number][] = [[-4.2, 0xc8281e, 0.045], [-3.1, 0xe8a51c, 0.045], [-2, 0x6fa92f, 0.045], [-0.9, 0xd93a24, 0.04]];
  const balls: [THREE.Matrix4, THREE.Color][] = [];
  for (const [x, c, r] of fruit) {
    wood.box(x - 0.5, 0, 4.3, x + 0.5, 0.42, 5, 0xc99a5e, { tileU: 0.8 });
    for (let i = 0; i < 11; i++) for (let j = 0; j < 7; j++) balls.push([new THREE.Matrix4().makeScale(r / 0.045, r / 0.045, r / 0.045).setPosition(x - 0.44 + i * 0.088, 0.45 + ((i * 5 + j * 3) % 4) * 0.012, 4.37 + j * 0.092), new THREE.Color(c).offsetHSL((((i * 7 + j * 5) % 9) - 4) * 0.004, 0, (((i * 3 + j * 11) % 7) - 3) * 0.018)]);
  }
  const heap = new THREE.InstancedMesh(new THREE.SphereGeometry(0.048, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.35 }), balls.length);
  balls.forEach(([m, c], i) => { heap.setMatrixAt(i, m); heap.setColorAt(i, c); });
  heap.castShadow = heap.receiveShadow = true;
  scene.add(heap);
  // planes along the kerb and cars that wait for their owners
  if (hasTrees()) {
    const at = [-8.6, 9.4, -17, 18], tr = new THREE.InstancedMesh(treeGeometry(0, few), treeMaterial(!few), at.length);
    at.forEach((x, i) => { tr.setMatrixAt(i, new THREE.Matrix4().makeRotationY(i * 2.1).setPosition(x, 0, 7.1)); tr.setColorAt(i, new THREE.Color().setScalar(0.92 + (i % 3) * 0.06)); });
    tr.castShadow = true; tr.customDepthMaterial = treeDepth();
    scene.add(tr);
  }
  for (const [m, x, c] of [['cobalt', -5.4, 0xf5f5f2], ['damas', 9.6, 0xf5f5f2]] as const) { const car = buildCar(MODEL_DIMS[m], { color: c }); car.group.position.set(x, -0.1, 9.3); car.group.rotation.y = Math.PI / 2; scene.add(car.group); }

  // ---- counter with two tills
  plain.box(-4.7, 0, -1.4, -0.9, 0.86, -0.8, 0xf7f5f1); plain.box(-4.72, 0.08, -0.8, -0.88, 0.5, -0.775, trim); lit.box(-4.7, 0.52, -0.8, -0.9, 0.545, -0.77, 0xffd9b0);
  wood.box(-4.76, 0.86, -1.48, -0.84, 0.925, -0.72, 0xa8703e, { tileU: 0.7 });
  plate(1.5, 0.3, -2.8, 0.29, -0.772, canvasTex(512, 102, (c) => { c.fillStyle = '#ff6501'; c.fillRect(0, 0, 512, 102); c.fillStyle = '#fff'; c.font = '800 74px Montserrat Variable, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Depo+', 256, 54); }));
  [-1.52, -3.32].forEach((x, i) => {
    plain.box(x - 0.2, 0.925, -1.3, x + 0.2, 1.02, -0.95, 0x24262b); plain.box(x - 0.17, 1.02, -1.02, x + 0.17, 1.33, -0.985, 0x15171b);
    plate(0.3, 0.25, x, 1.175, -1.025, canvasTex(192, 160, (c) => { c.fillStyle = '#0f2a44'; c.fillRect(0, 0, 192, 160); c.fillStyle = '#ff6501'; c.fillRect(0, 0, 192, 30); c.fillStyle = '#fff'; c.font = '700 20px Inter Variable, sans-serif'; c.fillText(t('mk.till') + ' ' + (i + 1), 10, 22); for (let k = 0; k < 5; k++) { c.fillStyle = '#cfe0f0'; c.fillRect(10, 44 + k * 18, 70 + ((k * 31) % 50), 7); c.fillRect(150, 44 + k * 18, 32, 7); } }), Math.PI, scene, true);
    plain.box(x + 0.26, 0.925, -1.05, x + 0.36, 0.985, -0.86, 0x2f6fae); lit.box(x + 0.275, 0.986, -1.04, x + 0.345, 0.988, -0.96, 0xcfe8ff);
  });
  metal.box(-2.62, 0.925, -1.3, -2.18, 0.98, -0.95, 0xd3d7db);
  for (const [x, c] of [[-1.12, 0xe0483a], [-1.0, 0xf2b31c]] as const) plain.box(x - 0.05, 0.925, -0.98, x + 0.05, 1.09, -0.84, c);

  // ---- parcel shelves
  const letter = (s: string) => canvasTex(128, 128, (c) => { c.fillStyle = '#ff6501'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#fff'; c.font = '800 96px Montserrat Variable, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 64, 70); });
  SHELVES.forEach((x, i) => {
    for (const s of [-0.6, 0.6]) for (const z of [-3.92, -3.36]) metal.box(x + s - 0.02, 0, z, x + s + 0.02, 2.05, z + 0.04, 0x8d949c);
    for (let k = 0; k < 3; k++) metal.box(x - 0.6, 0.445 + k * 0.55, -3.92, x + 0.6, 0.48 + k * 0.55, -3.32, 0xb8bec4);
    plate(0.36, 0.36, x, 2.24, -3.955, letter('ABC'[i]));
  });
  // posters
  const poster = (w: number, hh: number, x: number, y: number, z: number, ry: number, a: string, b: string, bg: string, sign: string) => plate(w, hh, x, y, z, canvasTex(360, Math.round((360 * hh) / w), (c) => {
    const H = c.canvas.height, gr = c.createLinearGradient(0, 0, 360, H);
    gr.addColorStop(0, bg); gr.addColorStop(1, '#1c1c1c'); c.fillStyle = gr; c.fillRect(0, 0, 360, H);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '110px sans-serif'; c.fillText(sign, 180, H * 0.44);
    c.fillStyle = '#fff'; c.font = '900 36px Montserrat Variable, sans-serif';
    const put = (s: string, y0: number, px: number) => { c.font = `${px > 30 ? 900 : 600} ${px}px Montserrat Variable, sans-serif`; let line = '', yy = y0; for (const wd of s.split(' ')) { const n = line ? line + ' ' + wd : wd; if (c.measureText(n).width > 326) { c.fillText(line, 180, yy); line = wd; yy += px * 1.12; } else line = n; } c.fillText(line, 180, yy); };
    put(a, H * 0.13, 38); put(b, H * 0.72, 24);
  }), ry);
  poster(0.95, 1.25, -4.985, 1.55, 0.4, Math.PI / 2, t('mk.post.0'), t('mk.post.0b'), '#ff6501', '📦'); poster(0.95, 1.25, -4.985, 1.55, 1.7, Math.PI / 2, t('mk.post.1'), t('mk.post.1b'), '#c21420', '🛵'); poster(0.95, 1.25, -4.985, 1.55, 3, Math.PI / 2, t('mk.post.2'), t('mk.post.2b'), '#1f7a35', '🥐');

  // ---- racks: three shelves of six products, three units deep
  const cells: { x: number; y: number; z: number; ry: number; ax: number; az: number }[][] = [];
  const tickets = (r: number, k: number, w: number, x: number, y: number, z: number, ry: number) => plate(w, 0.055, x, y, z, ticketStrip(ON_RACK[r].slice(k * 6, k * 6 + 6)), ry);
  [1.3, -0.7].forEach((z, r) => {
    wood.box(4.86, 0, z - 0.85, 5, 1.85, z + 0.85, 0xb07a48, T);
    [0.25, 0.75, 1.25].forEach((y, k) => { wood.box(4.22, y, z - 0.85, 4.9, y + 0.04, z + 0.85, 0xc79a66, T); tickets(r, k, 1.64, 4.212, y + 0.012, z + 0.01, -Math.PI / 2); });
    for (const s of [-0.88, 0.83]) wood.box(4.22, 0, z + s, 5, 1.72, z + s + 0.05, 0xa56f3e, T);
    cells.push(Array.from({ length: 18 }, (_, i) => ({ x: 4.36, y: 0.29 + Math.floor(i / 6) * 0.5, z: z - 0.68 + (i % 6) * 0.272, ry: -Math.PI / 2, ax: 0.19, az: 0 })));
  });
  [3.3, 1.5].forEach((x, j) => {
    metal.box(x - 0.85, 0, -3.95, x + 0.85, 2.1, -3.9, 0xf2f5f7); lit.box(x - 0.8, 1.78, -3.4, x + 0.8, 1.82, -3.34, 0xffffff);
    for (const s of [-0.88, 0.82]) plain.box(x + s, 0, -3.95, x + s + 0.06, 2.1, -3.26, 0x26364a);
    plain.box(x - 0.88, 1.85, -3.95, x + 0.88, 2.15, -3.26, 0x26364a); plain.box(x - 0.88, 0, -3.95, x + 0.88, 0.18, -3.26, 0x26364a);
    [0.2, 0.75, 1.3].forEach((y, k) => { metal.box(x - 0.82, y, -3.9, x + 0.82, y + 0.03, -3.32, 0xdfe6ea); tickets(2 + j, k, 1.62, x, y + 0.012, -3.312, 0); });
    pane(1.68, 1.68, x, 1.02, -3.265, scene); metal.box(x - 0.02, 0.2, -3.27, x + 0.02, 1.84, -3.25, 0x9aa4ac);
    const glow = new THREE.PointLight(0xe8f6ff, 0.9, 2.4, 1.6); glow.position.set(x, 1.7, -3.2); if (!few) scene.add(glow);
    cells.push(Array.from({ length: 18 }, (_, i) => ({ x: x - 0.67 + (i % 6) * 0.268, y: 0.235 + Math.floor(i / 6) * 0.55, z: -3.42, ry: 0, ax: 0, az: -0.17 })));
  });
  wood.box(1.57, 0, -0.75, 1.63, 1.42, 1.55, 0xa56f3e, T);
  [0.1, 0.52, 0.94].forEach((y, k) => { wood.box(1.05, y, -0.75, 2.15, y + 0.04, 1.55, 0xc79a66, T); tickets(4, k, 2.22, 1.042, y + 0.012, 0.4, -Math.PI / 2); tickets(5, k, 2.22, 2.158, y + 0.012, 0.4, Math.PI / 2); });
  for (const s of [-1, 1]) cells.push(Array.from({ length: 18 }, (_, i) => ({ x: 1.6 + s * 0.46, y: 0.14 + Math.floor(i / 6) * 0.42, z: -0.52 + (i % 6) * 0.37, ry: (s * Math.PI) / 2, ax: -s * 0.155, az: 0 })));

  for (const [b, m, to, casts] of kits) { if (!b.vertexCount) continue; const o = new THREE.Mesh(b.build(), m); o.castShadow = casts; o.receiveShadow = casts; to.add(o); }

  const shapes = goodShapes(), print = goodsPicture(few);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const units: { mesh: THREE.InstancedMesh; first: number; at: THREE.Matrix4[] }[] = [];
  for (const shape of Object.keys(shapes) as Shape[]) {
    const list = GOODS.flatMap((g, i) => (g.shape === shape ? [i] : []));
    const mesh = new THREE.InstancedMesh(shapes[shape], goodMaterial(shape, print), list.length * DEPTH), cell = new Float32Array(list.length * DEPTH * 2);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    list.forEach((g, k) => {
      const c = cells[GOODS[g].rack][ON_RACK[GOODS[g].rack].indexOf(g)];
      const at = Array.from({ length: DEPTH }, (_, d) => { const back = DEPTH - 1 - d; return new THREE.Matrix4().makeRotationY(c.ry + (((g * 7 + d * 3) % 5) - 2) * 0.035).setPosition(c.x + c.ax * back, c.y, c.z + c.az * back); });
      at.forEach((m, d) => { mesh.setMatrixAt(k * DEPTH + d, m); cell.set(cellOf(g), (k * DEPTH + d) * 2); });
      units[g] = { mesh, first: k * DEPTH, at };
    });
    mesh.geometry.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 2));
    scene.add(mesh);
  }

  // price tags that face the camera
  const tags: [number, number, number][] = [[4.6, 2.15, 1.3], [4.6, 2.15, -0.7], [3.3, 2.4, -3.4], [1.5, 2.4, -3.4], [1.1, 1.8, 1.3], [2.2, 1.8, -0.3]];
  tags.forEach((at, i) => {
    const tex = canvasTex(384, 96, (c) => {
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(4, 4, 376, 88, 22); c.fill();
      c.fillStyle = '#1c1c1c'; c.font = '700 40px Inter Variable, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(t('mk.r.' + i), 192, 50, 356);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    s.scale.set(1.12, 0.28, 1);
    s.position.set(...at);
    scene.add(s);
  });

  // ---- parcels and the marker on the floor
  const pGeo = new THREE.BoxGeometry(0.38, 0.26, 0.32);
  const label = (out: boolean) => new THREE.MeshStandardMaterial({ roughness: 0.75, map: canvasTex(192, 128, (c) => {
    c.fillStyle = out ? '#b88b55' : '#c69a63'; c.fillRect(0, 0, 192, 128);
    for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(90,55,20,.06)'; c.fillRect(0, (i * 29) % 128, 192, 1 + (i % 2)); }
    c.fillStyle = out ? 'rgba(47,111,255,.9)' : 'rgba(237,31,43,.9)'; c.fillRect(0, 54, 192, 20);
    c.fillStyle = 'rgba(255,255,255,.8)'; c.font = '800 13px Montserrat Variable, sans-serif'; for (let x = 6; x < 190; x += 62) c.fillText(out ? 'Depo+' : 'FARGO', x, 69);
    c.fillStyle = '#fbfaf6'; c.fillRect(104, 8, 80, 42); c.fillStyle = '#1c1c1c'; c.font = '700 11px sans-serif'; c.fillText('A-' + (out ? 27 : 14), 109, 20);
    for (let i = 0; i < 24; i++) if ((i * 7) % 5 < 3) c.fillRect(110 + i * 3, 26, 1 + (i % 2), 18);
  }) });
  const pMat = [label(false), label(true)];
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff6501, transparent: true, opacity: 0.9, depthWrite: false }));
  ring.position.y = 0.03;
  scene.add(ring);

  let vw = 0, vh = 0;
  const cam = new THREE.Vector3(3, 6, 15), look = new THREE.Vector3(3, 1, 4);
  let first = true;
  return {
    renderer,
    pace: new Pace(renderer, () => { const s = renderer.getSize(new THREE.Vector2()); renderer.setSize(s.x, s.y, false); }, () => { sun.castShadow = false; }),
    scene, camera,
    parcelMesh: (out) => { const m = new THREE.Mesh(pGeo, pMat[out ? 1 : 0]); m.castShadow = true; m.visible = false; return m; },
    addParcels: (l) => l.forEach((m) => scene.add(m)),
    setStock: (g, n) => { const u = units[g]; u.at.forEach((m, i) => u.mesh.setMatrixAt(u.first + i, i < n ? m : hidden)); u.mesh.instanceMatrix.needsUpdate = true; },
    mark: (at) => { ring.visible = !!at; if (at) { ring.position.x = at.x; ring.position.z = at.z; } },
    daylight: (k) => {
      // the sun goes round to the evening side, gets warm and goes out; the lamps of the shop stay on
      const e = Math.max(0, (k - 0.62) / 0.38);
      sun.position.set(5 - k * 9, 12 - e * 7, 8);
      sun.intensity = 3.1 * (1 - e * 0.86);
      sun.color.setHSL(0.1 - e * 0.035, 1, 0.9 - e * 0.18);
      scene.environmentIntensity = 0.42 - e * 0.04;
      (scene.background as THREE.Color).setRGB(0.47 - e * 0.44, 0.64 - e * 0.59, 0.81 - e * 0.68);
    },
    view: (p) => {
      const w = host.clientWidth, hh = host.clientHeight;
      if (!w || !hh) return;
      if (w !== vw || hh !== vh) { vw = w; vh = hh; renderer.setSize(w, hh); camera.aspect = w / hh; camera.updateProjectionMatrix(); }
      const tall = camera.aspect < 1;
      const out = p.z > 4.1;
      front.visible = out;
      const k = tall ? 0.86 : 0.5;
      const tx = p.x * k, tz = out ? p.z - 2.2 : p.z * 0.62 - 0.5;
      const wantLook = new THREE.Vector3(tx, out ? 1.3 : 0.7, tz);
      const want = out ? new THREE.Vector3(tx * 0.8, 3.9, p.z + 8.4) : new THREE.Vector3(tx, tall ? 7.4 : 6.4, tz + (tall ? 7 : 6.6));
      const s = first ? 1 : 0.07;
      first = false;
      cam.lerp(want, s); look.lerp(wantLook, s);
      camera.position.copy(cam);
      camera.lookAt(look);
      const e = 1 + Math.sin(performance.now() / 220) * 0.1;
      ring.scale.set(e, 1, e);
      renderer.render(scene, camera);
    },
    dispose: () => {
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if ((o as THREE.SkinnedMesh).isSkinnedMesh || !m.isMesh && !(o as THREE.Sprite).isSprite) return;
        for (const x of [m.material].flat()) { (x as THREE.MeshBasicMaterial).map?.dispose(); x.dispose(); }
        if (m.isMesh) m.geometry.dispose();
      });
      env.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
