// What goes over the line between a game and the shared city. The game (src/courier/online.ts) and the server read this
// one file, so it imports nothing and knows nothing that only one of them has.

/** Goes up when an old game could no longer follow. For a while the one before still finds a city, together with others
 *  of its kind (its moments are a byte shorter and reach only 2 km from the middle); still older ones are told to load
 *  the page again. */
export const WIRE = 2, BEFORE = 1;
/** The cities one can play in: the name of the map file in src/courier/data. */
export const PLACES = ['toshkent', 'samarqand', 'buxoro', 'namangan', 'andijon', 'fargona'] as const;
export type Place = (typeof PLACES)[number];
export const isPlace = (x: unknown): x is Place => (PLACES as readonly unknown[]).includes(x);

/** One moment of one player: 15 bytes, some fifteen times a second while he moves. */
export interface Moment {
  /** his number in the city; on the way to the server STATE stands here */
  id: number;
  /** where he is: WHEEL, FOOT, INSIDE (a house, a scene, a telephone call) or GARAGE (nobody sees him) */
  where: number;
  brake: boolean;
  /** indicators, both for the hazard lights */
  left: boolean;
  right: boolean;
  /** a parcel in his arms */
  full: boolean;
  /** his own clock in ms, two bytes of it: the others work out how old the news is */
  t: number;
  x: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
  /** on foot: what he is doing, a number the games agree on */
  pose: number;
  steer: number;
}
export const WHEEL = 0, FOOT = 1, INSIDE = 2, GARAGE = 3;
export const SIZE = 15, SIZE_BEFORE = 14, STATE = 1, STATES = 2;

const TURN = Math.PI * 2, within = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
/** Metres in sixteenths (two bytes each, and the last byte holds what is left of both), half metres a second, a full turn in 65,536 steps. */
export function write(d: DataView, at: number, m: Moment): void {
  d.setUint8(at, m.id);
  d.setUint8(at + 1, (m.where & 3) | (m.brake ? 4 : 0) | (m.left ? 8 : 0) | (m.right ? 16 : 0) | (m.full ? 32 : 0));
  d.setUint16(at + 2, m.t & 0xffff);
  const x = within(Math.round(m.x * 16), -524288, 524287), z = within(Math.round(m.z * 16), -524288, 524287);
  d.setUint16(at + 4, x & 0xffff);
  d.setUint16(at + 6, z & 0xffff);
  d.setUint8(at + 14, ((x >> 16) & 15) | (((z >> 16) & 15) << 4));
  d.setUint16(at + 8, Math.round((((m.heading % TURN) + TURN) % TURN) / TURN * 65536) & 0xffff);
  d.setInt8(at + 10, within(Math.round(m.vx * 2), -127, 127));
  d.setInt8(at + 11, within(Math.round(m.vz * 2), -127, 127));
  d.setUint8(at + 12, m.pose & 255);
  d.setInt8(at + 13, within(Math.round(m.steer * 100), -127, 127));
}
/** One coordinate of a moment that begins at `at`: `k` 0 for x, 1 for z. */
export const metres = (d: DataView, at: number, k: 0 | 1): number => ((((d.getUint8(at + 14) >> (k * 4)) & 15) << 28 >> 12) | d.getUint16(at + 4 + k * 2)) / 16;
export function read(d: DataView, at: number): Moment {
  const f = d.getUint8(at + 1);
  return {
    id: d.getUint8(at), where: f & 3, brake: !!(f & 4), left: !!(f & 8), right: !!(f & 16), full: !!(f & 32), t: d.getUint16(at + 2),
    x: metres(d, at, 0), z: metres(d, at, 1), heading: d.getUint16(at + 8) / 65536 * TURN, vx: d.getInt8(at + 10) / 2, vz: d.getInt8(at + 11) / 2, pose: d.getUint8(at + 12), steer: d.getInt8(at + 13) / 100,
  };
}

// ---- speech ---------------------------------------------------------------------------------------------

/** A piece of what somebody says into his microphone: VOICE, who, its number, the state of the packer (two bytes and its
 *  step), then two samples in every byte (speech.ts packs and unpacks them). Only somebody who has switched
 *  talking on sends any, and only the few right beside him who have done the same get it. Nobody keeps it. */
export const VOICE = 3;
export const SPEECH = { rate: 12_000, samples: 720, head: 6, size: 6 + 360, /** metres it carries */ reach: 30 };
/** The same 60 ms for somebody whose line is weak: duller, and a third less to carry. Its length tells the two apart. */
export const THIN = { rate: 8_000, samples: 480, size: 6 + 240 };

// ---- everything else is rare and goes as text (JSON) --------------------------------------------------

/** Where a car was left: x, z, heading. */
export type Parked = [number, number, number];
export interface Look { name: string; car: string; logo: string; plate: string; /** his level by parcels (courier/levels.ts), and what he has put on the car and on himself (courier/parts.ts) */ lv?: number; kit?: string }
/** A player as the others know him; `n` parcels and `m` so‘m since he came into the city. */
export interface Who extends Look { /** his mark, by which he can be made a friend (friends.ts), his group's letters and colour, and his place among last week's best */ r?: string; g?: Tag | null; w?: number; id: number; n: number; m: number; park: Parked | null; /** talks with those beside him; `still`: only listens for now */ mic?: boolean; still?: boolean }
/** A group as the others see it: its few letters and the number of its colour. */
export type Tag = [string, number];
/** Number, parcels, so‘m. */
export type Score = [number, number, number];

export type Up =
  /** the first word: `room` from a friend's link or from before the line broke, `key` made up by this page */
  | ({ t: 'hi'; v: number; key: string; room: string; /** what this page knows: 1 the tank arena, 2 also groups and contests in the street, 3 the games of the field */ tk?: number; /** the city he is in */ at?: Place; /** the number of the device, so that friends find each other */ i?: string } & Look)
  | ({ t: 'me' } & Look)
  | { t: 'park'; at: Parked | null }
  /** something to be seen or heard by those near by: a horn, a greeting */
  | { t: 'do'; k: string }
  | { t: 'sum'; n: number; m: number }
  /** on foot: he has hit player `id`, so hard (1: a good blow) */
  | { t: 'hit'; id: number; k: number }
  /** what a fight has left of his health; `safe`: just up again, nobody can touch him */
  | { t: 'hp'; hp: number; safe?: boolean }
  /** calls everybody to the start, or comes along when somebody has called */
  | { t: 'heat'; k?: Kind; /** for his own group only */ g?: 1 }
  /** a place where everybody should come: for all in the city, or for his group */
  | { t: 'meet'; x: number; z: number; g?: 1 }
  /** in the arena: a shot in the direction `a`, or with `id` whom it has struck */
  | { t: 'gun'; a?: number; id?: number }
  /** in the other games of the field: what he does (`Do`), and with what */
  | ({ t: 'act' } & Act)
  /** does not come after all, or gives up */
  | { t: 'quit' }
  /** metres he has driven since the lights went out, once a second */
  | { t: 'lap'; d: number }
  /** over the line: ms since the lights went out */
  | { t: 'done'; ms: number }
  /** talking with those beside him, on or off; `still`: he hears them but has silenced himself */
  /** `low`: his line is weak, he wants the lighter pieces */
  | { t: 'mic'; on: boolean; still?: boolean; low?: boolean }
  | { t: 'echo'; c: number };

export type Down =
  /** `full`: the city asked for had no room left, this is another one */
  | { t: 'in'; id: number; room: string; max: number; full: boolean; who: Who[]; heat?: Heat | null; now: number; /** players may talk with each other */ talk?: boolean }
  | { t: 'new'; who: Who; back: boolean }
  | { t: 'bye'; id: number }
  | ({ t: 'me'; id: number } & Look)
  | { t: 'park'; id: number; at: Parked | null }
  | { t: 'do'; id: number; k: string }
  | { t: 'sum'; list: Score[] }
  | { t: 'hit'; id: number; k: number }
  | { t: 'hp'; id: number; hp: number; safe?: boolean }
  | { t: 'heat'; heat: Heat }
  /** in the arena: `by` has fired in the direction `a`, or has struck `id`, who has `hp` left (0: blown up, back in a moment) */
  | { t: 'gun'; by: number; a?: number; id?: number; hp?: number }
  | ({ t: 'act'; by: number; hp?: number } & Act)
  /** somebody calls people to a place; `g`: only his group hears it */
  | { t: 'meet'; by: string; x: number; z: number; g?: 1 }
  /** something from his friends or his group, wherever they are (groups.ts) */
  | { t: 'club'; k: 'ask' | 'yes' | 'say' | 'in' | 'out' | 'role' | 'call' | 'come'; name: string; text?: string; /** the city to come to, and what is played there */ room?: string; what?: Kind }
  | { t: 'tag'; id: number; g: Tag | null }
  /** his place among the best has changed */
  | { t: 'star'; id: number; w: number }
  /** somebody has sent him money */
  | { t: 'gift' }
  /** his group's own place and happy hour (ms left), told when he comes and whenever it changes */
  | { t: 'own'; base: [number, number] | null; hour: number; rank: number; name: string; g: Tag }
  | { t: 'mic'; id: number; on: boolean; still?: boolean }
  /** `now`: the server's clock, by which the traffic lights of a city go */
  | { t: 'echo'; c: number; now: number }
  /** the friend whose link he has opened is in another city */
  | { t: 'place'; at: Place; room: string }
  | { t: 'old' };

/** A race on the closed track (src/courier/circuit.ts). `in`: who drives, in the order of the grid. `left` in ms: until
 *  everybody goes to the track (call), until the lights go out (grid), until it is called off (run). */
export interface Heat { s: 'call' | 'grid' | 'run' | 'end' | 'off'; by: number; left: number; in: number[]; list: Placed[]; names?: Record<number, string>; /** something else than a race: the third number of `list` is points */ k?: Exclude<Kind, 'race'>; /** on whose side each one is: red 0, blue 1; thieves 0, police 1 */ tm?: Record<number, 0 | 1>; /** goals or hits of each side */ sc?: [number, number]; /** only for his group */ g?: 1 }
/** What can be played together. `away`: on a field of its own outside the town; the others are played right in the street. `most`: how many. */
export type Kind = 'race' | 'tank' | 'drift' | 'show' | 'drag' | Field;
/** The games of the field (src/courier/field.ts): the car battle, car football, police against thieves, the last car on the platform, paintball. */
export type Field = 'war' | 'ball' | 'cops' | 'sumo' | 'paint';
export const FIELDS: readonly Field[] = ['war', 'ball', 'cops', 'sumo', 'paint'];
export const isField = (k: Kind | undefined): k is Field => FIELDS.includes(k as Field);
/** The contests held right in the street, wherever everybody is. */
export const spot = (k: Kind | undefined): boolean => k === 'drift' || k === 'show' || k === 'drag';
export const PLAY: Record<Kind, { away: boolean; grid: number; run: number; most: number; knows: number }> = {
  race: { away: true, grid: 11_000, run: 300_000, most: 10, knows: 0 }, tank: { away: true, grid: 11_000, run: 150_000, most: 10, knows: 1 },
  drift: { away: false, grid: 4_000, run: 60_000, most: 20, knows: 2 }, show: { away: false, grid: 3_000, run: 25_000, most: 20, knows: 2 },
  /** who gets farthest in a straight line from a standing start, in metres */
  drag: { away: false, grid: 5_000, run: 15_000, most: 20, knows: 2 },
  war: { away: true, grid: 11_000, run: 150_000, most: 10, knows: 3 }, ball: { away: true, grid: 11_000, run: 180_000, most: 10, knows: 3 }, cops: { away: true, grid: 11_000, run: 120_000, most: 10, knows: 3 },
  sumo: { away: true, grid: 11_000, run: 150_000, most: 10, knows: 3 }, paint: { away: true, grid: 11_000, run: 180_000, most: 10, knows: 3 },
};
/** Number, ms (0: did not finish), metres. */
export type Placed = [number, number, number];
/** `wait`: how long the others may still drive when the first is home; `least`: nobody can be faster than that. */
export const HEAT = { call: 25_000, /** a group's call: they may have to come from another city */ group: 45_000, hurry: 4_000, grid: 11_000, run: 300_000, wait: 45_000, rest: 8_000, least: 40_000, most: 10 };
/** The arena (src/courier/arena.ts): `run` ms it lasts, `hp` hits a tank takes, `rest` ms until a new one stands there, `load` ms between two shots at the least; points for a hit and for the last one. */
export const TANK = { run: 150_000, hp: 3, rest: 3_500, load: 1_000, hit: 1, last: 3 };
/** What somebody does on the field. `fire`: with `w`, from (x, z), in the direction `a`; `hit`: has struck `id` with `w`;
 *  `take`: the thing at spot `id` (the server says who got it and what it was, `w`); `kick`: the ball goes on from (x, z)
 *  with (a, b) metres a second; `goal`: for side `id`, told by the server only; `out`: he is off the platform. */
export interface Act { k: 'fire' | 'hit' | 'take' | 'kick' | 'goal' | 'out'; w?: number; id?: number; x?: number; z?: number; a?: number; b?: number }
/** The weapons of the car battle and of paintball: tomatoes without end, and what lies about: fireworks, a melon to drive over, a shield, tools. */
export const ARM = { tomato: 0, rocket: 1, melon: 2, shield: 3, fix: 4, ram: 5, paint: 6 };
/** Car battle: health, what each weapon takes, ms between two shots, ms until a new car stands there, ms a shield holds, spots with things and ms until the next one lies there. */
export const WAR = { hp: 100, hurt: [7, 34, 45, 0, 0, 14, 34], load: [330, 600, 600, 0, 0, 900, 300], rest: 3_500, shield: 6_000, fix: 50, spots: 9, again: 9_000, hit: 1, last: 5 };
/** Police against thieves: seconds the thieves get for hiding, points a second for a thief on the run, for a catch. */
export const COPS = { hide: 5, run: 1, take: 15 };
/** The platform: metres from the middle to its edge at the start and at the end, and seconds it takes. */
export const SUMO = { from: 34, to: 9, sec: 110, start: 8 };
export const sumoR = (sec: number): number => SUMO.from - (SUMO.from - SUMO.to) * Math.max(0, Math.min(1, (sec - SUMO.start) / (SUMO.sec - SUMO.start)));
/** The football field: half its length and width, half a goal, the ball. Everybody rolls the ball by this one rule, so it is in the same place for all. */
export const PITCH = { x: 40, z: 26, goal: 8, r: 1.5, after: 3_000 };
export interface Ball { x: number; z: number; vx: number; vz: number }
/** `dt` seconds on. Returns the side that has scored, or -1. */
export function roll(b: Ball, dt: number): -1 | 0 | 1 {
  for (let left = dt; left > 0; left -= 0.02) {
    const s = Math.min(0.02, left), k = Math.exp(-0.42 * s);
    b.vx *= k; b.vz *= k;
    // the ground rises towards the walls, so that no ball stays in a corner
    if (Math.abs(b.x) > PITCH.x - 5 && Math.abs(b.z) > PITCH.goal) b.vx -= Math.sign(b.x) * 7 * s;
    if (Math.abs(b.z) > PITCH.z - 5) b.vz -= Math.sign(b.z) * 7 * s;
    b.x += b.vx * s; b.z += b.vz * s;
    const Z = PITCH.z - PITCH.r, X = PITCH.x - PITCH.r;
    if (Math.abs(b.z) > Z) { b.z = Math.sign(b.z) * Z; b.vz *= -0.78; }
    if (Math.abs(b.x) > X) {
      if (Math.abs(b.z) < PITCH.goal - PITCH.r * 0.4) { if (Math.abs(b.x) > PITCH.x + PITCH.r) return b.x > 0 ? 0 : 1; }
      else { b.x = Math.sign(b.x) * X; b.vx *= -0.78; }
    }
  }
  return -1;
}
/** A room's name: no vowels, so that no word comes of it, and nothing that looks like something else. */
export const CODE = /^[BCDFGHJKMNPQRTVXZ2346789]{5}$/, LETTERS = 'BCDFGHJKMNPQRTVXZ2346789';
/** How the line was closed: moved to another page, too much noise, the server starts anew. */
export const SHUT = { taken: 4000, noise: 4001, again: 1012 };

/** A message of the chat, as one reader sees it. */
export interface Shown { /** the city it was written in; none: for everybody */ at?: string; id: number; t: number; by: string; name: string; n: number; text: string; /** votes for it minus votes against */ up: number; /** what this reader voted: 1, -1 or 0 */ my: number; faces: number[]; face: number; hid?: true; re?: number; adm?: true; pin?: true }

// ---- friends and groups (groups.ts, asked for at /club) --------------------------------------------------

/** member, admin, owner */
export type Role = 0 | 1 | 2;
export interface Pal { r: string; name: string; n: number; /** plays at this moment; in which city */ on: boolean; room?: string }
export interface Member extends Pal { role: Role; /** parcels for the group: all together, and this week */ xp: number; wk: number }
/** Everybody's groups grow by the parcels of their members. `most`: how many may be in it. */
export const GROUP = [{ xp: 0, most: 10 }, { xp: 100, most: 15 }, { xp: 500, most: 20 }, { xp: 2_000, most: 30 }, { xp: 10_000, most: 40 }, { xp: 50_000, most: 50 }];
export const COLOURS = ['#ec1f2d', '#2f7bff', '#17a34a', '#f59e0b', '#a855f7', '#0ea5b7', '#ec4899', '#111827', '#d4a017'];
/** what a group may do from which level on */
export const MAY = { colour: 1, horn: 2, base: 3, hour: 4 };
export const rank = (xp: number): number => { let r = 0; GROUP.forEach((g, i) => { if (xp >= g.xp) r = i; }); return r; };
export interface GroupCard { id: string; name: string; tag: string; col: number; open: boolean; n: number; xp: number; wk: number; on: number }
export interface Said { id: number; r: string; name: string; text: string; t: number }
export interface Club {
  did: string; me: string; friends: Pal[]; asks: Pal[];
  group: (GroupCard & { list: Member[]; asks: Pal[]; say: Said[]; role: Role; meet?: { x: number; z: number; by: string }; /** its own place in the city */ base?: [number, number]; /** ms its happy hour still lasts; whether there was one today */ hour: number; had: boolean }) | null;
  /** groups one can join, the best of the week first; only when asked for */
  best?: GroupCard[];
  /** what a friend's link has led to */
  found?: Pal; card?: GroupCard;
  /** Telegram: the bot's name (none: there is no bot), and whether he is known there */
  bot: string; tg: boolean; code?: string;
}
/** One line of the board: his mark, name, parcels of that time and of all time. */
export interface Best { r: string; name: string; n: number; a: number }
export interface Board { week: Best[]; last: Best[]; all: Best[]; groups: GroupCard[]; /** his own places, 0: none yet */ me: { week: [number, number]; last: [number, number]; monday: string }; ends: number }
