// What driving leaves in the air and on the road: tyre smoke, dust, sparks, broken glass and plastic, skid marks.
import * as THREE from 'three';

const PUFFS = 200, BITS = 90, MARKS = 1400;

interface Puff { t: number; life: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; s0: number; s1: number; a: number; r: number; g: number; b: number; rot: number; glow: number }
interface Bit { t: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; wx: number; wy: number; sx: number; sy: number; sz: number; hot: number; floor: number }
interface Track { on: boolean; lx: number; lz: number; rx: number; rz: number; a: number }

function puffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  // a cloud of soft blots reads as smoke, a single round gradient reads as a ball
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4, r = 6 + Math.sqrt(i) * 5.6, x = 64 + Math.cos(a) * r * 0.86, y = 64 + Math.sin(a) * r * 0.86, s = 25 - i * 0.28;
    const q = g.createRadialGradient(x, y, 0, x, y, s);
    q.addColorStop(0, 'rgba(255,255,255,.17)'); q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  return new THREE.CanvasTexture(c);
}

export class Fx {
  private puffs: Puff[] = [];
  private bits: Bit[] = [];
  private pm: THREE.Mesh;
  private pg: THREE.InstancedBufferGeometry;
  private at: THREE.InstancedBufferAttribute;
  private col: THREE.InstancedBufferAttribute;
  private mat: THREE.ShaderMaterial;
  private bm: THREE.InstancedMesh;
  private bcol = new THREE.Color();
  private marks: THREE.Mesh;
  private mp: THREE.BufferAttribute;
  private ma: THREE.BufferAttribute;
  private head = 0;
  private used = 0;
  private tracks = new Map<number, Track>();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private few: boolean) {
    const quad = new THREE.PlaneGeometry(1, 1);
    this.pg = new THREE.InstancedBufferGeometry();
    this.pg.index = quad.index;
    this.pg.setAttribute('position', quad.getAttribute('position'));
    this.pg.setAttribute('uv', quad.getAttribute('uv'));
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    const spin = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 2), 2).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.pg.setAttribute('at', this.at);
    this.pg.setAttribute('tint', this.col);
    this.pg.setAttribute('spin', spin);
    this.pg.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { map: { value: puffTexture() }, light: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `attribute vec4 at;attribute vec4 tint;attribute vec2 spin;varying vec2 vUv;varying vec4 vC;varying float vG;
void main(){vUv=uv;vC=tint;vG=spin.y;float c=cos(spin.x),s=sin(spin.x);vec2 p=mat2(c,s,-s,c)*position.xy*at.w;vec4 m=viewMatrix*vec4(at.xyz,1.);
// a cloud right in front of the lens covers the whole picture
vC.a*=smoothstep(1.2,1.2+at.w*1.3,-m.z);m.xy+=p;gl_Position=vC.a<.004?vec4(0.,0.,9.,1.):projectionMatrix*m;}`,
      fragmentShader: `uniform sampler2D map;uniform vec3 light;varying vec2 vUv;varying vec4 vC;varying float vG;
void main(){float a=texture2D(map,vUv).a*vC.a;if(a<.004)discard;gl_FragColor=vec4(vC.rgb*mix(light,vec3(1.),vG),a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
    this.pm = new THREE.Mesh(this.pg, this.mat);
    this.pm.frustumCulled = false;
    this.pm.renderOrder = 6;
    // ---- bits of glass, lamp and bumper; sparks are the hot ones ----
    this.bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.1 }), BITS);
    this.bm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bm.frustumCulled = false;
    this.bm.count = 0;
    this.bm.setColorAt(0, this.bcol);
    // ---- rubber on the road ----
    const g = new THREE.BufferGeometry();
    this.mp = new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    this.ma = new THREE.BufferAttribute(new Float32Array(MARKS * 16), 4).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    const idx = new Uint16Array(MARKS * 6);
    for (let i = 0; i < MARKS; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
    g.setAttribute('position', this.mp);
    g.setAttribute('color', this.ma);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    this.marks = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide, forceSinglePass: true }));
    this.marks.frustumCulled = false;
    this.marks.renderOrder = 2;
    scene.add(this.pm, this.bm, this.marks);
    quad.dispose();
  }

  /** 0.25–1: smoke is mostly see-through layers, the dearest thing to draw. A slow device gets fewer of them. */
  room = 1;

  private puff(p: Partial<Puff> & { x: number; y: number; z: number }): void {
    const cap = Math.round((this.few ? PUFFS / 2 : PUFFS) * this.room);
    while (this.puffs.length >= cap) this.puffs.shift();
    this.puffs.push({ t: 0, life: 1.4, vx: 0, vy: 0.6, vz: 0, s0: 0.5, s1: 2.6, a: 0.35, r: 0.86, g: 0.86, b: 0.87, rot: Math.random() * 6.28, glow: 0, ...p });
  }

  /** Burnt rubber from a sliding tyre. */
  tyre(x: number, y: number, z: number, vx: number, vz: number, k: number): void {
    const j = () => (Math.random() - 0.5) * 0.5;
    this.puff({ x: x + j() * 0.5, y: y + 0.12, z: z + j() * 0.5, vx: vx * 0.22 + j(), vz: vz * 0.22 + j(), vy: 0.45 + Math.random() * 0.5, life: 1 + Math.random() * 0.9 * (0.5 + k), s0: 0.35, s1: 1.8 + k * 2.6, a: 0.12 + k * 0.4 });
  }

  /** Soil and dust thrown up off the asphalt. */
  dust(x: number, y: number, z: number, vx: number, vz: number, k: number): void {
    const j = () => (Math.random() - 0.5) * 0.7;
    this.puff({ x, y: y + 0.1, z, vx: vx * 0.3 + j(), vz: vz * 0.3 + j(), vy: 0.5, life: 1.1 + Math.random() * 0.7, s0: 0.4, s1: 2.2 + k * 1.6, a: 0.1 + k * 0.24, r: 0.72, g: 0.63, b: 0.5 });
  }

  /** From under the bonnet of a car that has had enough, `dark` 0 steam … 1 oil. */
  engine(x: number, y: number, z: number, vx: number, vz: number, dark: number): void {
    const c = 0.82 - dark * 0.66;
    this.puff({ x, y, z, vx: vx * 0.5 + (Math.random() - 0.5) * 0.4, vz: vz * 0.5 + (Math.random() - 0.5) * 0.4, vy: 1.1, life: 1.5 + Math.random(), s0: 0.25, s1: 1.9 + dark, a: 0.26 + dark * 0.2, r: c, g: c, b: c });
  }

  steam(x: number, y: number, z: number, s = 1): void {
    this.puff({ x: x + (Math.random() - 0.5) * 0.3 * s, y, z: z + (Math.random() - 0.5) * 0.3 * s, vy: 0.55, life: 1.8, s0: 0.2 * s, s1: 1.1 * s, a: 0.16, r: 0.95, g: 0.95, b: 0.96 });
  }

  /** A cloud of any colour that stays for a while. */
  smoke(x: number, y: number, z: number, r: number, g: number, b: number, size: number, vx = 0, vz = 0): void {
    this.puff({ x, y, z, vx, vz, vy: 0.5, life: 2 + Math.random() * 1.2, s0: size * 0.35, s1: size * 1.5, a: 0.62, r, g, b });
  }

  /** A ball of fire that turns into smoke. */
  fire(x: number, y: number, z: number, size: number): void {
    const j = (): number => (Math.random() - 0.5) * size * 0.5;
    this.puff({ x: x + j(), y: y + j() * 0.5, z: z + j(), vx: j(), vz: j(), vy: 1.6, life: 0.55 + Math.random() * 0.5, s0: size * 0.5, s1: size * 1.5, a: 0.95, r: 2.6, g: 0.95, b: 0.22, glow: 1 });
  }

  flash(x: number, y: number, z: number, size: number): void {
    this.puff({ x, y, z, vy: 0, life: 0.13, s0: size, s1: size * 1.5, a: 0.9, r: 3.2, g: 1.9, b: 0.8, glow: 1 });
  }

  private bit(b: Partial<Bit> & { x: number; y: number; z: number }, color: number): void {
    const cap = this.few ? BITS / 2 : BITS;
    if (this.bits.length >= cap) { this.bits.shift(); }
    const w = () => (Math.random() - 0.5) * 22;
    this.bits.push({ t: 0, vx: 0, vy: 0, vz: 0, rx: Math.random() * 6, ry: Math.random() * 6, wx: w(), wy: w(), sx: 0.05, sy: 0.012, sz: 0.05, hot: 0, floor: 0, ...b });
    (this.bits[this.bits.length - 1] as Bit & { c: number }).c = color;
  }

  sparks(x: number, y: number, z: number, nx: number, nz: number, vx: number, vz: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const s = 1.5 + Math.random() * 4;
      this.bit({ x, y, z, vx: vx * 0.5 + nx * s + (Math.random() - 0.5) * 4, vz: vz * 0.5 + nz * s + (Math.random() - 0.5) * 4, vy: 0.6 + Math.random() * 3.4, sx: 0.012, sy: 0.012, sz: 0.09 + Math.random() * 0.1, hot: 0.35 + Math.random() * 0.4 }, 0xffb14a);
    }
  }

  /** Broken lamps, glass and bumper after a hard hit. */
  shards(x: number, y: number, z: number, nx: number, nz: number, vx: number, vz: number, k: number, paint: number): void {
    const n = Math.round(6 + k * 26), kinds = [0xdfeef4, 0xcfe4ee, 0xd42027, 0xff9a1f, 0x17181b, 0x202226, paint];
    for (let i = 0; i < n; i++) {
      const c = kinds[Math.floor(Math.random() * kinds.length)], big = c === 0x17181b || c === paint, s = 1 + Math.random() * (2 + k * 5);
      this.bit({ x: x + (Math.random() - 0.5) * 0.7, y: y + Math.random() * 0.4, z: z + (Math.random() - 0.5) * 0.7, vx: vx * 0.45 + nx * s + (Math.random() - 0.5) * 5, vz: vz * 0.45 + nz * s + (Math.random() - 0.5) * 5, vy: 1 + Math.random() * 3.4, sx: (big ? 0.12 : 0.04) * (0.5 + Math.random()), sy: big ? 0.02 : 0.008, sz: (big ? 0.09 : 0.035) * (0.5 + Math.random()) }, c);
    }
  }

  /** Something soft bursts: bits of it in these colours fly in every direction. */
  splash(x: number, y: number, z: number, vx: number, vz: number, n: number, size: number, colors: number[]): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, v = 0.8 + Math.random() * 3.2, s = size * (0.5 + Math.random());
      this.bit({ x: x + Math.cos(a) * 0.06, y: y + Math.random() * 0.12, z: z + Math.sin(a) * 0.06, vx: vx * 0.3 + Math.cos(a) * v, vz: vz * 0.3 + Math.sin(a) * v, vy: 1 + Math.random() * 3.2, sx: s, sy: s * 0.6, sz: s * (0.7 + Math.random() * 0.8) }, colors[Math.floor(Math.random() * colors.length)]);
    }
  }

  /** Rubber left by wheel `id`: call it every frame, with `a` 0 when the wheel rolls cleanly. */
  skid(id: number, x: number, y: number, z: number, vx: number, vz: number, wide: number, a: number): void {
    let t = this.tracks.get(id);
    if (!t) { t = { on: false, lx: 0, lz: 0, rx: 0, rz: 0, a: 0 }; this.tracks.set(id, t); }
    const v = Math.hypot(vx, vz);
    if (a < 0.04 || v < 0.5) { t.on = false; return; }
    const nx = (-vz / v) * wide / 2, nz = (vx / v) * wide / 2;
    const lx = x + nx, lz = z + nz, rx = x - nx, rz = z - nz;
    if (!t.on) { t.on = true; t.lx = lx; t.lz = lz; t.rx = rx; t.rz = rz; t.a = 0; return; }
    if (Math.hypot((lx + rx) / 2 - (t.lx + t.rx) / 2, (lz + rz) / 2 - (t.lz + t.rz) / 2) < 0.22) return;
    const i = this.head, p = this.mp.array as Float32Array, c = this.ma.array as Float32Array, h = y + 0.014;
    p.set([t.lx, h, t.lz, t.rx, h, t.rz, lx, h, lz, rx, h, rz], i * 12);
    const a0 = t.a * 0.62, a1 = Math.min(1, a) * 0.62;
    c.set([0.012, 0.012, 0.013, a0, 0.012, 0.012, 0.013, a0, 0.012, 0.012, 0.013, a1, 0.012, 0.012, 0.013, a1], i * 16);
    this.mp.addUpdateRange(i * 12, 12); this.ma.addUpdateRange(i * 16, 16);
    this.mp.needsUpdate = this.ma.needsUpdate = true;
    this.head = (i + 1) % MARKS; this.used = Math.min(MARKS, this.used + 1);
    this.marks.geometry.setDrawRange(0, this.used * 6);
    t.lx = lx; t.lz = lz; t.rx = rx; t.rz = rz; t.a = Math.min(1, a);
  }

  /** `day` 0 night … 1 noon: smoke does not shine in the dark. */
  update(dt: number, sky: THREE.Color, sun: THREE.Color): void {
    const L = this.mat.uniforms.light.value as THREE.Color;
    L.setRGB(sky.r + sun.r * 0.5, sky.g + sun.g * 0.5, sky.b + sun.b * 0.5);
    const at = this.at.array as Float32Array, col = this.col.array as Float32Array, spin = this.pg.getAttribute('spin') as THREE.InstancedBufferAttribute, sp = spin.array as Float32Array;
    let n = 0;
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      p.t += dt;
      if (p.t >= p.life) { this.puffs.splice(i--, 1); continue; }
      const k = p.t / p.life, d = Math.exp(-dt * 1.6);
      p.vx *= d; p.vz *= d; p.vy *= Math.exp(-dt * 0.7);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      at[n * 4] = p.x; at[n * 4 + 1] = p.y + 0.15 * k; at[n * 4 + 2] = p.z; at[n * 4 + 3] = p.s0 + (p.s1 - p.s0) * Math.sqrt(k);
      col[n * 4] = p.r; col[n * 4 + 1] = p.g; col[n * 4 + 2] = p.b; col[n * 4 + 3] = p.a * Math.min(1, k * 9) * (1 - k) * (1 - k * 0.4);
      sp[n * 2] = p.rot + k * 0.7; sp[n * 2 + 1] = p.glow;
      n++;
    }
    this.pg.instanceCount = n;
    this.pm.visible = n > 0;
    if (n) { this.at.needsUpdate = this.col.needsUpdate = spin.needsUpdate = true; }
    let b = 0;
    for (let i = 0; i < this.bits.length; i++) {
      const q = this.bits[i] as Bit & { c: number };
      q.t += dt;
      if (q.hot ? q.t > q.hot : q.t > 14) { this.bits.splice(i--, 1); continue; }
      const still = q.y <= q.floor + 0.02 && Math.abs(q.vy) < 0.5 && !q.hot;
      if (!still) {
        q.vy -= 9.81 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        if (q.y < q.floor + 0.015) { q.y = q.floor + 0.015; q.vy = -q.vy * 0.34; q.vx *= 0.62; q.vz *= 0.62; q.wx *= 0.5; q.wy *= 0.6; }
        q.rx += q.wx * dt; q.ry += q.wy * dt;
        if (q.hot) this.e.set(0, Math.atan2(q.vx, q.vz), 0); else this.e.set(q.rx, q.ry, 0);
      } else this.e.set(0, q.ry, 0);
      const fade = q.t > 12 ? (14 - q.t) / 2 : 1;
      this.m4.compose(this.v.set(q.x, q.y, q.z), this.q.setFromEuler(this.e), this.s.set(q.sx * fade, q.sy * fade, q.sz * fade));
      this.bm.setMatrixAt(b, this.m4);
      this.bcol.set(q.c);
      if (q.hot) this.bcol.multiplyScalar(9 * (1 - q.t / q.hot) + 1);
      this.bm.setColorAt(b, this.bcol);
      b++;
    }
    this.bm.count = b;
    this.bm.visible = b > 0;
    if (b) { this.bm.instanceMatrix.needsUpdate = true; this.bm.instanceColor!.needsUpdate = true; }
  }

  dispose(): void {
    this.scene.remove(this.pm, this.bm, this.marks);
    (this.mat.uniforms.map.value as THREE.Texture).dispose();
    this.mat.dispose(); this.pg.dispose();
    this.bm.geometry.dispose(); (this.bm.material as THREE.Material).dispose(); this.bm.dispose();
    this.marks.geometry.dispose(); (this.marks.material as THREE.Material).dispose();
  }
}
