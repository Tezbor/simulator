// The shop itself: the room, the counter, three parcel shelves, the racks, the street outside,
// where people may walk and where they stand. Metres; the door is in the front wall, +z is the street.
import * as THREE from 'three';
import { t } from '../shared/i18n';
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
  [-5.3, -4.3, -4.9, 4.2], [4.9, -4.3, 5.3, 4.2], [-5, 3.85, 2.15, 4.15], [3.85, 3.85, 5, 4.15], [-5, -4.3, 5, -3.9],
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
  // at the counter: step aside, so as not to walk through the queue
  return [p, { x: -1.2, z: p.z + 0.1 }, { x: -1.2, z: 2.75 }, HUB];
}

export function wayBetween(a: Pt, b: Pt): Pt[] {
  if (Math.hypot(a.x - b.x, a.z - b.z) < 0.05) return [b];
  // moving up in the queue
  if (a.x < -0.9 && b.x < -0.9 && a.z < 3.5 && b.z < 3.5) return [b];
  const back = b.x < -0.9 && b.z < 3.5 ? [HUB, { x: b.x < -3 ? -3.9 : -2.2, z: 2.85 }, b] : toHub(b).reverse();
  return [...toHub(a).slice(1), ...back.slice(1)].map((p) => ({ x: p.x, z: p.z }));
}

export function slotPos(shelf: number, slot: number): { x: number; y: number; z: number } {
  return { x: SHELVES[shelf] + (slot % 2 ? 0.28 : -0.28), y: 0.62 + Math.floor(slot / 2) * 0.55, z: -3.6 };
}

export interface ShopScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  parcelMesh(out: boolean): THREE.Mesh;
  addParcels(m: THREE.Mesh[]): void;
  setStock(good: number, n: number): void;
  mark(at: Pt | null): void;
  view(p: Pt): void;
  dispose(): void;
}

function canvasTex(w: number, hh: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = hh;
  draw(cv.getContext('2d')!);
  const x = new THREE.CanvasTexture(cv);
  x.colorSpace = THREE.SRGBColorSpace;
  x.anisotropy = 4;
  return x;
}

export function buildShop(host: HTMLElement): ShopScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbcd6ea);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight(0xfff6e8, 0x8a7a68, 2));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2);
  sun.position.set(4, 11, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const mats = new Map<number, THREE.MeshStandardMaterial>();
  const mat = (c: number) => { let m = mats.get(c); if (!m) { m = new THREE.MeshStandardMaterial({ roughness: 0.88, color: c }); mats.set(c, m); } return m; };
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: THREE.Material | THREE.Material[] | number, to: THREE.Object3D = scene) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), typeof m === 'number' ? mat(m) : m);
    o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    o.castShadow = o.receiveShadow = true;
    to.add(o);
    return o;
  };
  const plate = (w: number, hh: number, x: number, y: number, z: number, tex: THREE.Texture, ry = 0, to: THREE.Object3D = scene) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ map: tex }));
    o.position.set(x, y, z);
    o.rotation.y = ry;
    to.add(o);
  };

  // ---- floor and street
  const tiles = canvasTex(256, 256, (c) => {
    c.fillStyle = '#e6dccb'; c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#dccfba'; c.fillRect(0, 0, 128, 128); c.fillRect(128, 128, 128, 128);
    c.strokeStyle = '#c9bba3'; c.lineWidth = 3; c.strokeRect(0, 0, 128, 128); c.strokeRect(128, 128, 128, 128);
  });
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
  tiles.repeat.set(8, 6.4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.88, map: tiles }));
  floor.position.y = 0.005;
  floor.receiveShadow = true;
  scene.add(floor);
  box(-30, -0.2, -14, 30, 0, 7.9, 0xb9b2a6);
  box(-30, -0.3, 7.9, 30, -0.1, 20, 0x4b4e54);
  box(-30, -0.15, 7.8, 30, 0.02, 8, 0xd8d4cc);

  // ---- walls
  const wall = 0xf3e9d8, trim = 0xff6501;
  box(-5.2, 0, -4.2, 5.2, 2.9, -4, wall);
  box(-5.2, 0, -4.2, -5, 2.9, 4.1, wall);
  box(5, 0, -4.2, 5.2, 2.9, 4.1, wall);
  box(-5, 2.5, -4, 5, 2.62, -3.98, trim);
  box(-5, 0, 3.9, 2.2, 0.45, 4.1, 0xd9cdb8);
  box(3.8, 0, 3.9, 5, 0.45, 4.1, 0xd9cdb8);
  const front = new THREE.Group();
  scene.add(front);
  const glass = new THREE.MeshStandardMaterial({ roughness: 0.88, color: 0xa8cbdc, transparent: true, opacity: 0.45 });
  for (const [a, b] of [[-5, 2.2], [3.8, 5]]) { box(a, 0.45, 3.98, b, 2.2, 4.02, glass, front).castShadow = false; box(a, 0.45, 3.93, a + 0.1, 2.2, 4.07, 0x6b5a48, front); box(b - 0.1, 0.45, 3.93, b, 2.2, 4.07, 0x6b5a48, front); }
  box(-5.2, 2.2, 3.85, 5.2, 3, 4.15, trim, front);
  plate(6.4, 0.8, 0, 2.6, 4.16, canvasTex(1024, 128, (c) => {
    c.fillStyle = '#ff6501'; c.fillRect(0, 0, 1024, 128);
    c.fillStyle = '#fff'; c.font = '800 88px Montserrat Variable, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('Depo+  ·  Do‘kon', 512, 68);
  }), 0, front);
  // an open door against the wall
  box(3.8, 0, 4.1, 3.86, 2.15, 5.2, 0x7a4a26);
  // trees and an ariq at the kerb
  for (const x of [-4.6, 5.9]) { box(x - 0.09, 0, 7, x + 0.09, 1.7, 7.18, 0x6b4a30); const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), mat(0x4f8a3c)); c.position.set(x, 2.4, 7.1); c.castShadow = true; scene.add(c); }

  // ---- counter
  box(-4.7, 0, -1.4, -0.9, 0.86, -0.8, 0xffffff);
  box(-4.72, 0.1, -0.8, -0.88, 0.5, -0.77, trim);
  box(-4.75, 0.86, -1.47, -0.85, 0.93, -0.73, 0x8a5a34);
  box(-1.75, 0.93, -1.3, -1.35, 1.1, -0.95, 0x2b2d33);
  box(-1.72, 1.1, -1.05, -1.38, 1.36, -1.01, 0x1d3a5a);
  // scales for the parcels
  box(-3, 0.93, -1.3, -2.55, 0.99, -0.95, 0xb9bdc2);

  // ---- parcel shelves
  const letter = (s: string) => canvasTex(128, 128, (c) => { c.fillStyle = '#ff6501'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#fff'; c.font = '800 96px Montserrat Variable, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 64, 70); });
  SHELVES.forEach((x, i) => {
    for (const s of [-0.6, 0.6]) for (const z of [-3.92, -3.36]) box(x + s - 0.025, 0, z, x + s + 0.025, 2.05, z + 0.05, 0x5f6670);
    for (let k = 0; k < 3; k++) box(x - 0.6, 0.44 + k * 0.55, -3.92, x + 0.6, 0.48 + k * 0.55, -3.32, 0x9aa2ac);
    plate(0.4, 0.4, x, 2.28, -3.9, letter('ABC'[i]));
  });

  // ---- racks: three shelves of six products, three units deep. All units of one shape are drawn at once
  const cells: { x: number; y: number; z: number; ax: number; az: number }[][] = [];
  for (const z of [1.3, -0.7]) {
    box(4.85, 0, z - 0.85, 5, 1.85, z + 0.85, 0x9a6a40);
    for (const y of [0.25, 0.75, 1.25]) box(4.22, y, z - 0.85, 4.9, y + 0.04, z + 0.85, 0xb98a58);
    for (const s of [-0.88, 0.83]) box(4.22, 0, z + s, 5, 1.7, z + s + 0.05, 0x9a6a40);
    cells.push(Array.from({ length: 18 }, (_, i) => ({ x: 4.36, y: 0.29 + Math.floor(i / 6) * 0.5, z: z - 0.68 + (i % 6) * 0.272, ax: 0.19, az: 0 })));
  }
  for (const x of [3.3, 1.5]) {
    box(x - 0.85, 0, -3.95, x + 0.85, 2.1, -3.85, 0xe8edf0);
    for (const s of [-0.88, 0.82]) box(x + s, 0, -3.95, x + s + 0.06, 2.1, -3.3, 0x2f6fae);
    box(x - 0.88, 1.85, -3.95, x + 0.88, 2.15, -3.3, 0x2f6fae);
    for (const y of [0.2, 0.75, 1.3]) box(x - 0.82, y, -3.9, x + 0.82, y + 0.04, -3.32, 0xcfd8dd);
    cells.push(Array.from({ length: 18 }, (_, i) => ({ x: x - 0.67 + (i % 6) * 0.268, y: 0.24 + Math.floor(i / 6) * 0.55, z: -3.42, ax: 0, az: -0.17 })));
  }
  box(1.57, 0, -0.75, 1.63, 1.45, 1.55, 0x9a6a40);
  for (const y of [0.1, 0.52, 0.94]) box(1.05, y, -0.75, 2.15, y + 0.04, 1.55, 0xb98a58);
  for (const s of [-1, 1]) cells.push(Array.from({ length: 18 }, (_, i) => ({ x: 1.6 + s * 0.46, y: 0.14 + Math.floor(i / 6) * 0.42, z: -0.52 + (i % 6) * 0.37, ax: -s * 0.155, az: 0 })));

  const bag = new THREE.CylinderGeometry(0.075, 0.095, 0.25, 6, 1);
  bag.scale(1, 1, 0.75);
  const lathe = (p: number[][], n: number) => new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(q[0], q[1])), n);
  const shapes: Record<Shape, THREE.BufferGeometry> = {
    box: new THREE.BoxGeometry(0.15, 0.25, 0.13).translate(0, 0.125, 0),
    bottle: lathe([[0, 0], [0.06, 0], [0.06, 0.2], [0.025, 0.27], [0.025, 0.32], [0, 0.32]], 9),
    bag: bag.translate(0, 0.125, 0),
    jar: lathe([[0, 0], [0.07, 0], [0.07, 0.14], [0.055, 0.16], [0.06, 0.19], [0, 0.19]], 10),
    round: lathe([[0, 0], [0.09, 0], [0.105, 0.05], [0.07, 0.085], [0, 0.05]], 12),
  };
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0), white = new THREE.MeshStandardMaterial();
  const units: { mesh: THREE.InstancedMesh; first: number; at: THREE.Matrix4[] }[] = [];
  for (const shape of Object.keys(shapes) as Shape[]) {
    const list = GOODS.flatMap((g, i) => (g.shape === shape ? [i] : []));
    const mesh = new THREE.InstancedMesh(shapes[shape], white, list.length * DEPTH);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    list.forEach((g, k) => {
      const c = cells[GOODS[g].rack][ON_RACK[GOODS[g].rack].indexOf(g)];
      const at = Array.from({ length: DEPTH }, (_, d) => { const back = DEPTH - 1 - d; return new THREE.Matrix4().makeTranslation(c.x + c.ax * back, c.y, c.z + c.az * back); });
      at.forEach((m, d) => { mesh.setMatrixAt(k * DEPTH + d, m); mesh.setColorAt(k * DEPTH + d, new THREE.Color(GOODS[g].color)); });
      units[g] = { mesh, first: k * DEPTH, at };
    });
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
    s.scale.set(1.6, 0.4, 1);
    s.position.set(...at);
    scene.add(s);
  });

  // ---- parcels and the marker on the floor
  const pGeo = new THREE.BoxGeometry(0.38, 0.26, 0.32);
  const label = (out: boolean) => new THREE.MeshStandardMaterial({ roughness: 0.88, map: canvasTex(96, 64, (c) => {
    c.fillStyle = out ? '#b98a50' : '#c99a5b'; c.fillRect(0, 0, 96, 64);
    c.fillStyle = out ? '#2f6fff' : '#ed1f2b'; c.fillRect(0, 26, 96, 12);
    c.fillStyle = '#fff'; c.fillRect(56, 6, 32, 22); c.fillStyle = '#222'; for (let i = 0; i < 6; i++) c.fillRect(60 + i * 4, 10, 2, 12);
  }) });
  const pMat = [label(false), label(true)];
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff6501, transparent: true, opacity: 0.9, depthWrite: false }));
  ring.position.y = 0.03;
  scene.add(ring);

  let vw = 0, vh = 0;
  const cam = new THREE.Vector3(3, 6, 15), look = new THREE.Vector3(3, 1, 4);
  let first = true;
  return {
    scene, camera,
    parcelMesh: (out) => { const m = new THREE.Mesh(pGeo, pMat[out ? 1 : 0]); m.castShadow = true; m.visible = false; return m; },
    addParcels: (l) => l.forEach((m) => scene.add(m)),
    setStock: (g, n) => { const u = units[g]; u.at.forEach((m, i) => u.mesh.setMatrixAt(u.first + i, i < n ? m : hidden)); u.mesh.instanceMatrix.needsUpdate = true; },
    mark: (at) => { ring.visible = !!at; if (at) { ring.position.x = at.x; ring.position.z = at.z; } },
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
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
