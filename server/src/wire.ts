// What goes over the line between a game and the shared city. The game (src/courier/online.ts) and the server read this
// one file, so it imports nothing and knows nothing that only one of them has.

/** Goes up when an old game could no longer follow. An older one is told to load the page again. */
export const WIRE = 1;

/** One moment of one player: 14 bytes, some fifteen times a second while he moves. */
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
export const SIZE = 14, STATE = 1, STATES = 2;

const TURN = Math.PI * 2, within = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
/** Metres in sixteenths, half metres a second, a full turn in 65,536 steps. */
export function write(d: DataView, at: number, m: Moment): void {
  d.setUint8(at, m.id);
  d.setUint8(at + 1, (m.where & 3) | (m.brake ? 4 : 0) | (m.left ? 8 : 0) | (m.right ? 16 : 0) | (m.full ? 32 : 0));
  d.setUint16(at + 2, m.t & 0xffff);
  d.setInt16(at + 4, within(Math.round(m.x * 16), -32768, 32767));
  d.setInt16(at + 6, within(Math.round(m.z * 16), -32768, 32767));
  d.setUint16(at + 8, Math.round((((m.heading % TURN) + TURN) % TURN) / TURN * 65536) & 0xffff);
  d.setInt8(at + 10, within(Math.round(m.vx * 2), -127, 127));
  d.setInt8(at + 11, within(Math.round(m.vz * 2), -127, 127));
  d.setUint8(at + 12, m.pose & 255);
  d.setInt8(at + 13, within(Math.round(m.steer * 100), -127, 127));
}
export function read(d: DataView, at: number): Moment {
  const f = d.getUint8(at + 1);
  return {
    id: d.getUint8(at), where: f & 3, brake: !!(f & 4), left: !!(f & 8), right: !!(f & 16), full: !!(f & 32), t: d.getUint16(at + 2),
    x: d.getInt16(at + 4) / 16, z: d.getInt16(at + 6) / 16, heading: d.getUint16(at + 8) / 65536 * TURN, vx: d.getInt8(at + 10) / 2, vz: d.getInt8(at + 11) / 2, pose: d.getUint8(at + 12), steer: d.getInt8(at + 13) / 100,
  };
}

// ---- speech ---------------------------------------------------------------------------------------------

/** A piece of what somebody says into his microphone: VOICE, who, its number, the state of the packer (two bytes and its
 *  step), then two samples in every byte (src/courier/talkie.ts packs and unpacks them). Only somebody who has switched
 *  talking on sends any, and only the few right beside him who have done the same get it. Nobody keeps it. */
export const VOICE = 3;
export const SPEECH = { rate: 12_000, samples: 720, head: 6, size: 6 + 360, /** metres it carries */ reach: 30 };

// ---- everything else is rare and goes as text (JSON) --------------------------------------------------

/** Where a car was left: x, z, heading. */
export type Parked = [number, number, number];
export interface Look { name: string; car: string; logo: string; plate: string }
/** A player as the others know him; `n` parcels and `m` so‘m since he came into the city. */
export interface Who extends Look { id: number; n: number; m: number; park: Parked | null; /** talks with those beside him; `still`: only listens for now */ mic?: boolean; still?: boolean }
/** Number, parcels, so‘m. */
export type Score = [number, number, number];

export type Up =
  /** the first word: `room` from a friend's link or from before the line broke, `key` made up by this page */
  | ({ t: 'hi'; v: number; key: string; room: string } & Look)
  | ({ t: 'me' } & Look)
  | { t: 'park'; at: Parked | null }
  /** something to be seen or heard by those near by: a horn, a greeting */
  | { t: 'do'; k: string }
  | { t: 'sum'; n: number; m: number }
  | { t: 'race' }
  | { t: 'join' }
  /** talking with those beside him, on or off; `still`: he hears them but has silenced himself */
  | { t: 'mic'; on: boolean; still?: boolean }
  | { t: 'echo'; c: number };

export type Down =
  /** `full`: the city asked for had no room left, this is another one */
  | { t: 'in'; id: number; room: string; max: number; full: boolean; who: Who[]; race: Race | null; now: number; /** players may talk with each other */ talk?: boolean }
  | { t: 'new'; who: Who; back: boolean }
  | { t: 'bye'; id: number }
  | ({ t: 'me'; id: number } & Look)
  | { t: 'park'; id: number; at: Parked | null }
  | { t: 'do'; id: number; k: string }
  | { t: 'sum'; list: Score[] }
  | { t: 'race'; race: Race | null }
  | { t: 'mic'; id: number; on: boolean; still?: boolean }
  /** `now`: the server's clock, by which the traffic lights of a city go */
  | { t: 'echo'; c: number; now: number }
  | { t: 'old' };

/** Five minutes: who earns the most? `left` in ms until it starts (call) or ends (run). */
export interface Race { s: 'call' | 'run' | 'end' | 'off'; by: number; left: number; in: number[]; list: Score[]; names?: Record<number, string> }
export const RACE = { call: 25_000, run: 300_000, rest: 8_000 };
/** A room's name: no vowels, so that no word comes of it, and nothing that looks like something else. */
export const CODE = /^[BCDFGHJKMNPQRTVXZ2346789]{5}$/, LETTERS = 'BCDFGHJKMNPQRTVXZ2346789';
/** How the line was closed: moved to another page, too much noise, the server starts anew. */
export const SHUT = { taken: 4000, noise: 4001, again: 1012 };
