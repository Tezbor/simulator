// Dances and gestures, our own: how the body stands at a moment of the music. `b` counts beats, so a move is always in
// time with whatever is played. Each one writes the angles of people.ts and returns how far the whole body is turned.
//
// What the angles mean: arms forward −X, out to the side +Z on the left and −Z on the right; a forearm bends with −X,
// and with ±Z it stands up when the arm is out; a thigh goes forward with −X, a knee bends with +X; the chest leans
// forward with +X.
export const BONE = {
  BY: 1, HRY: 2, HRZ: 3, CRX: 4, CRY: 5, CRZ: 6, NRX: 7, NRY: 8,
  ALX: 9, ALY: 10, ALZ: 11, FLX: 12, FLZ: 13, ARX: 14, ARY: 15, ARZ: 16, FRX: 17, FRZ: 18,
  LLX: 19, LLZ: 20, SLX: 21, LRX: 22, LRZ: 23, SRX: 24,
} as const;
const { BY, HRY, HRZ, CRX, CRY, CRZ, NRX, NRY, ALX, ALY, ALZ, FLX, FLZ, ARX, ARY, ARZ, FRX, FRZ, LLX, LLZ, SLX, LRX, LRZ, SRX } = BONE;

type T = Float32Array;
type Move = (t: T, b: number) => number | void;

const PI = Math.PI, TAU = PI * 2;
const sin = Math.sin, cos = Math.cos, abs = Math.abs, max = Math.max;
const ease = (x: number): number => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
/** Goes from one thing to the next within a third of a beat and then stands still: the way a robot moves. */
const jerk = (b: number): number => Math.floor(b) + ease((b % 1) * 3.2);
/** 0 → 1 → 0 round the middle of a stretch */
const hump = (x: number): number => sin(PI * Math.max(0, Math.min(1, x)));

/** From foot to foot: the weight goes over, the free foot comes up. `s` −1 … 1, right to left. */
function step(t: T, s: number, high = 0.5): void {
  const l = max(0, s), r = max(0, -s);
  t[LLX] = -high * l; t[SLX] = high * 1.9 * l + 0.1; t[LRX] = -high * r; t[SRX] = high * 1.9 * r + 0.1;
  t[HRZ] = -0.07 * s; t[CRZ] = 0.09 * s; t[HRY] = 0.12 * s;
}

export const MOVES: Record<string, Move> = {
  /** The circle at every wedding: arms wide, hands rolling, from foot to foot. */
  davra(t, b) {
    const s = sin(PI * b), q = sin(TAU * b), r = cos(TAU * b);
    step(t, s, 0.42);
    t[ALX] = t[ARX] = -0.32; t[ALZ] = 1.38 + 0.2 * s; t[ARZ] = -1.38 + 0.2 * s;
    t[FLZ] = 0.75 + 0.42 * q; t[FRZ] = -0.75 + 0.42 * q; t[FLX] = -0.55 + 0.3 * r; t[FRX] = -0.55 - 0.3 * r;
    t[NRY] = 0.24 * s; t[NRX] = -0.07; t[BY] = 0.05 * abs(q) * 0.7; t[CRX] = -0.03;
    return (b * TAU) / 32;
  },
  /** Only the shoulders, and the smile that goes with them. */
  yelka(t, b) {
    const w = sin(TAU * 2 * b), s = sin((PI * b) / 2), down = ease(((b % 8) - 5) * 1.2) * (1 - ease(((b % 8) - 7.2) * 2));
    t[CRY] = 0.2 * w; t[CRZ] = 0.06 * sin(TAU * b); t[CRX] = -0.1 + 0.42 * down; t[NRX] = 0.06 - 0.3 * down; t[NRY] = -0.16 * w + 0.12 * s;
    t[ALZ] = 0.62 + 0.09 * w; t[ARZ] = -0.62 + 0.09 * w; t[ALX] = -0.35 - 0.2 * w; t[ARX] = -0.35 + 0.2 * w; t[FLX] = -1.0; t[FRX] = -1.0; t[FLZ] = 0.55; t[FRZ] = -0.55;
    // knees soft, the heel of one foot keeps time
    const k = 0.16 + 0.05 * abs(w) + 0.34 * down;
    t[LLX] = -k; t[SLX] = k * 1.9; t[LRX] = -k - 0.16; t[SRX] = k * 1.7; t[HRY] = -0.1 * w;
  },
  /** Khorezm fire: the hands tremble like flames, then the whole body catches it. */
  lazgi(t, b) {
    const f = sin(TAU * 4 * b) * 0.1, side = sin((PI * b) / 2) > 0 ? 1 : -1, c = ease(((b % 2) / 2) * 5), n = side * (c * 2 - 1), up = (n + 1) / 2;
    t[ALZ] = 0.55 + 1.75 * up + f; t[ALX] = -0.95 + 0.7 * up; t[FLX] = -1.15 + 0.7 * up + f; t[FLZ] = 0.2 + 0.7 * up;
    t[ARZ] = -(0.55 + 1.75 * (1 - up)) + f; t[ARX] = -0.95 + 0.7 * (1 - up); t[FRX] = -1.15 + 0.7 * (1 - up) - f; t[FRZ] = -0.2 - 0.7 * (1 - up);
    t[NRY] = 0.42 * sin(TAU * b); t[CRZ] = -0.13 * n; t[CRY] = 0.14 * n + f * 0.6; t[CRX] = -0.06; t[HRZ] = 0.08 * n; t[HRY] = f * 0.8;
    const q = 0.3 + 0.07 * sin(TAU * 2 * b);
    t[LLX] = -q - 0.34 * max(0, n); t[SLX] = q * 1.9 + 0.3 * max(0, n); t[LRX] = -q - 0.34 * max(0, -n); t[SRX] = q * 1.9 + 0.3 * max(0, -n);
    // the last two beats of eight: once round
    return TAU * (Math.floor(b / 8) + ease(((b % 8) - 6) / 1.9));
  },
  /** He dances the way he drives: bends, a look into the mirror, the horn on four. */
  shopir(t, b) {
    const w = sin((PI * b) / 2), hoot = hump(((b % 4) - 3) / 0.8), gear = hump(((b % 8) - 4.1) / 1.5);
    t[ALX] = -1.02 - 0.26 * w; t[ARX] = -1.02 + 0.26 * w - 0.4 * hoot + 0.6 * gear; t[ALZ] = 0.2 - 0.2 * w; t[ARZ] = -0.2 - 0.2 * w - 0.2 * gear;
    t[FLX] = -0.72; t[FRX] = -0.72 + 0.5 * hoot + 0.3 * gear; t[FLZ] = -0.32; t[FRZ] = 0.32;
    t[CRZ] = -0.24 * w; t[CRY] = -0.16 * w; t[CRX] = -0.04 + 0.12 * hoot; t[NRY] = 0.26 * w - 0.5 * hump(((b % 8) - 6) / 1.4); t[NRX] = -0.06; t[HRZ] = 0.08 * w;
    const k = 0.62 + 0.09 * sin(TAU * b);
    t[LLX] = -k; t[SLX] = k * 1.8; t[LRX] = -k - 0.2 * max(0, sin(TAU * b)); t[SRX] = k * 1.8; t[LLZ] = 0.16; t[LRZ] = -0.16;
  },
  /** Dough from hand to hand, filling, and into the oven with it. */
  somsa(t, b) {
    const q = b % 4, slap = sin(TAU * b), inn = hump((q - 2.6) / 1.3), s = sin(PI * b);
    step(t, s, 0.24);
    t[ALX] = -1.0 + 0.16 * slap; t[ARX] = -1.0 - 0.16 * slap; t[FLX] = t[FRX] = -1.02; t[FLZ] = -0.42 - 0.2 * slap; t[FRZ] = 0.42 - 0.2 * slap; t[ALZ] = 0.1; t[ARZ] = -0.1;
    t[ARX] += -0.95 * inn; t[FRX] += 0.92 * inn; t[FRZ] += -0.3 * inn; t[ALX] += 0.9 * inn; t[ALZ] += 0.5 * inn;
    t[CRX] = 0.06 + 0.62 * inn; t[CRY] = 0.34 * inn + 0.06 * slap; t[NRX] = 0.12 - 0.36 * inn; t[LLX] -= 0.42 * inn; t[SLX] += 0.5 * inn; t[LRX] += 0.24 * inn;
    return 0.5 * sin((PI * b) / 8);
  },
  /** The polka of the valley: a hop on every beat, one hand at the temple, the other far out. */
  polka(t, b) {
    const s = sin(PI * b), hop = abs(sin(PI * b)), k = ease(((b % 8) - 3.7) * 2) - ease(((b % 8) - 7.7) * 3.3), q = sin(TAU * b);
    step(t, s, 0.62);
    t[BY] = 0.08 * hop;
    const L = k, R = 1 - k;
    t[ALZ] = 1.42 + 0.2 * L; t[FLZ] = 0.14 + 1.75 * L + 0.1 * q; t[ALX] = -0.3; t[FLX] = -0.12;
    t[ARZ] = -1.42 - 0.2 * R; t[FRZ] = -0.14 - 1.75 * R + 0.1 * q; t[ARX] = -0.3; t[FRX] = -0.12;
    t[CRZ] = 0.12 * (R - L) + 0.05 * s; t[NRY] = 0.4 * (L - R); t[NRX] = -0.08; t[HRY] = 0.2 * s; t[CRX] = 0.03;
    return -(b * TAU) / 16;
  },
  /** The courier of the future: a box in his arms, everything at right angles. */
  robot(t, b) {
    const j = jerk(b), p = ((Math.floor(b) % 8) + 8) % 8, next = (p + 1) % 8, k = j - Math.floor(b);
    const look = [0, 0.8, 0.8, 0, -0.8, -0.8, 0, 0], lift = [0, 0, 1, 1, 1, 0, 0, 0], give = [0, 0, 0, 0, 0, 0, 1, 1], at = (r: number[]): number => r[p] + (r[next] - r[p]) * k;
    const y = at(look), u = at(lift), g = at(give);
    t[ALX] = t[ARX] = -0.24 - 0.85 * u - 0.75 * g; t[FLX] = t[FRX] = -1.52 + 0.6 * u + 1.15 * g; t[ALZ] = 0.05; t[ARZ] = -0.05; t[FLZ] = -0.05; t[FRZ] = 0.05;
    t[NRY] = y; t[CRY] = y * 0.5; t[CRX] = 0.16 * g; t[NRX] = 0.1 * u;
    const st = (j % 2) * 2 - 1, m = 0.4 * hump((b % 1) * 2);
    t[LLX] = st > 0 ? -m : 0; t[SLX] = st > 0 ? m * 1.9 : 0; t[LRX] = st > 0 ? 0 : -m; t[SRX] = st > 0 ? 0 : m * 1.9;
    return (Math.floor(b / 4) + ease(((b % 4) - 3.4) * 2)) * (PI / 2);
  },
  /** On the beat, with the knees in it. */
  qarsak(t, b) {
    const open = 0.5 - 0.5 * cos(TAU * b), s = sin(PI * b), k = 0.12 + 0.12 * (1 - open);
    t[ALX] = t[ARX] = -0.98; t[ALZ] = 0.06 + 0.34 * open; t[ARZ] = -0.06 - 0.34 * open; t[FLX] = t[FRX] = -1.08; t[FLZ] = -0.62 + 0.36 * open; t[FRZ] = 0.62 - 0.36 * open;
    t[LLX] = -k; t[SLX] = k * 1.9; t[LRX] = -k; t[SRX] = k * 1.9; t[CRZ] = 0.06 * s; t[NRY] = 0.2 * sin((PI * b) / 4); t[HRZ] = -0.05 * s;
  },
  /** A pack of notes in the left hand, and the right one sends them off. */
  pul(t, b) {
    const f = (b * 2) % 1, out = ease(f * 1.8) * (1 - ease((f - 0.62) * 2.6)), s = sin(PI * b);
    t[ALX] = -0.98; t[FLX] = -1.0; t[FLZ] = -0.3; t[ALZ] = 0.12;
    t[ARX] = -1.12 - 0.16 * out; t[FRX] = -1.16 + 0.55 * out; t[FRZ] = 0.5 - 0.72 * out; t[ARZ] = -0.06 - 0.3 * out;
    step(t, s, 0.2); t[CRX] = -0.09; t[NRX] = -0.1; t[NRY] = 0.18 * s; t[CRZ] = 0.06 * s;
  },
  /** At the microphone: the song in one hand, the feeling in the other. */
  sing(t, b) {
    const s = sin((PI * b) / 2), wide = 0.5 + 0.5 * sin((PI * b) / 4 - 0.6), k = 0.12 + 0.06 * abs(sin(PI * b));
    t[ARX] = -1.02; t[ARZ] = -0.12; t[ARY] = 0.2; t[FRX] = -2.02; t[FRZ] = 0.42;
    t[ALX] = -0.3 - 0.7 * wide; t[ALZ] = 0.36 + 0.5 * wide; t[FLX] = -0.95 + 0.4 * wide; t[FLZ] = 0.1;
    t[CRZ] = 0.08 * s; t[HRZ] = -0.07 * s; t[HRY] = 0.08 * s; t[NRX] = -0.12 - 0.1 * wide; t[NRY] = 0.14 * s; t[CRX] = -0.05 * wide;
    t[LLX] = -k * max(0, s) * 1.6 - 0.05; t[SLX] = k * 3 * max(0, s) + 0.1; t[LRX] = -k * max(0, -s) * 1.6 - 0.05; t[SRX] = k * 3 * max(0, -s) + 0.1;
  },
  /** The hand on the heart and a bow, then a wave. */
  salom(t, b) {
    const k = hump(b / 2.4), w = ease((b - 2.6) * 2);
    t[ARX] = 0.1 - 0.35 * w; t[ARY] = 0.26 * (1 - w); t[ARZ] = -0.14 - 1.86 * w; t[FRX] = -2.2 + 2.1 * w; t[FRZ] = 0.86 - 1.6 * w + (w ? 0.36 * sin(TAU * 1.1 * b) : 0);
    t[CRX] = 0.05 + 0.34 * k; t[NRX] = 0.16 * k; t[ALX] = -0.05; t[NRY] = -0.1 * w;
  },
  /** Thumbs up. */
  zor(t, b) {
    const k = ease(b * 2.4), p = 0.09 * sin(TAU * b) * k;
    t[ARX] = -1.24 * k + p; t[ARZ] = -0.16; t[FRX] = -0.62 * k - p; t[NRX] = 0.1 * abs(sin(PI * b)); t[CRX] = 0.04; t[CRZ] = -0.04; t[ALZ] = 0.34; t[FLX] = -0.95; t[FLZ] = -0.85; t[ALX] = 0.15;
  },
  /** "Let's go!" */
  ketdik(t, b) {
    const f = b % 2, back = hump(f / 0.9), on = ease((f - 0.5) * 3);
    t[ARX] = -0.3 - 1.15 * on + 0.5 * back * (1 - on); t[FRX] = -1.9 * back * (1 - on) - 0.1; t[ARZ] = -0.2; t[CRX] = 0.12 * on; t[LLX] = -0.44 * on; t[SLX] = 0.36 * on; t[LRX] = 0.22 * on; t[SRX] = 0.16;
    t[ALX] = 0.3 * on; t[FLX] = -0.9; t[ALZ] = 0.26; t[NRX] = -0.04;
  },
  /** Uf-f: hands on the knees, then the sweat off the forehead. */
  uf(t, b) {
    const k = ease(b * 1.6) * (1 - ease((b - 3.4) * 1.3)), w = hump((b - 4) / 2.6), br = 0.05 * sin(PI * b);
    t[CRX] = 0.72 * k + br; t[NRX] = 0.16 * k; t[ALX] = t[ARX] = -1.0 * k; t[FLX] = t[FRX] = -0.12; t[ALZ] = 0.12; t[ARZ] = -0.12;
    t[LLX] = t[LRX] = -0.4 * k; t[SLX] = t[SRX] = 0.62 * k;
    t[ARX] += -1.15 * w; t[FRX] += -2.0 * w; t[FRZ] = 0.5 * w + 0.3 * w * sin(TAU * b); t[NRX] += 0.14 * w;
  },
  /** No hard feelings: open arms, then the hand on the heart. */
  xafa(t, b) {
    const k = ease(b * 1.8) * (1 - ease((b - 2.6) * 1.6)), q = ease((b - 2.8) * 1.6);
    t[ALX] = -0.75 * k; t[ARX] = -0.75 * k + 0.1 * q; t[ALZ] = 0.1 + 0.72 * k; t[ARZ] = -0.1 - 0.72 * k - 0.04 * q; t[FLX] = -0.75 * k - 0.1; t[FRX] = -0.75 * k - 2.2 * q; t[FLZ] = 0.2 * k; t[FRZ] = -0.2 * k + 0.86 * q; t[ARY] = 0.26 * q;
    t[CRX] = 0.04 + 0.2 * hump((b - 3) / 2); t[NRX] = 0.12 * q; t[NRY] = 0.12 * sin((PI * b) / 2);
  },
};
/** How far the hands are closed, left and right, where it is not the usual half open. */
export const MOVE_HANDS: Record<string, [number, number]> = { sing: [0.16, 0.95], zor: [0.4, 0.92], shopir: [0.9, 0.9], pul: [0.55, 0.2], ketdik: [0.4, 0.5], robot: [0, 0], lazgi: [0.06, 0.06], davra: [0.1, 0.1] };
