// The tuning shop's goods: what goes on the car and what the driver wears. Everything is worn on whichever car he drives,
// and the other players see it: a kit is one short word, "t2.s1.n3", with the letter of the shelf and the number of the piece.
import type { PersonLook } from '../engine/people';
import type { Tune } from '../engine/cars';

export type Shelf = 'nitro' | 'turbo' | 'wing' | 'neon' | 'paint' | 'rims' | 'art' | 'strobe' | 'roof' | 'wear' | 'hat';
type Names = [string, string, string];
export interface Piece { id: string; shelf: Shelf; name: Names; price: number; /** the level it takes (levels.ts) */ lv: number; /** a dot of this colour stands for it in the shop */ hue?: number }

const M = 1_000_000;
export const PIECES: readonly Piece[] = [
  { id: 't1', shelf: 'turbo', name: ['Turbo 1', 'Турбо 1', 'Turbo 1'], price: 2 * M, lv: 1 },
  { id: 't2', shelf: 'turbo', name: ['Turbo 2', 'Турбо 2', 'Turbo 2'], price: 8 * M, lv: 3 },
  { id: 't3', shelf: 'turbo', name: ['Turbo 3', 'Турбо 3', 'Turbo 3'], price: 20 * M, lv: 5 },
  { id: 'b1', shelf: 'nitro', name: ['Nitro 1', 'Нитро 1', 'Nitro 1'], price: 3 * M, lv: 1 },
  { id: 'b2', shelf: 'nitro', name: ['Nitro 2', 'Нитро 2', 'Nitro 2'], price: 12 * M, lv: 3 },
  { id: 'b3', shelf: 'nitro', name: ['Nitro 3', 'Нитро 3', 'Nitro 3'], price: 35 * M, lv: 5 },
  { id: 's1', shelf: 'wing', name: ['Kichik spoyler', 'Малый спойлер', 'Lip spoiler'], price: 1.5 * M, lv: 1 },
  { id: 's2', shelf: 'wing', name: ['Sport qanot', 'Спортивное крыло', 'Sport wing'], price: 5 * M, lv: 2 },
  { id: 's3', shelf: 'wing', name: ['Poyga qanoti', 'Гоночное крыло', 'Race wing'], price: 12 * M, lv: 4 },
  { id: 'n1', shelf: 'neon', name: ['Moviy', 'Голубой', 'Ice blue'], price: 2 * M, lv: 1, hue: 0x22b8ff },
  { id: 'n2', shelf: 'neon', name: ['Yashil', 'Зелёный', 'Green'], price: 2 * M, lv: 1, hue: 0x2cff6a },
  { id: 'n3', shelf: 'neon', name: ['Binafsha', 'Фиолетовый', 'Purple'], price: 3 * M, lv: 2, hue: 0xa04cff },
  { id: 'n4', shelf: 'neon', name: ['Qizil', 'Красный', 'Red'], price: 3 * M, lv: 3, hue: 0xff2a2a },
  { id: 'n5', shelf: 'neon', name: ['Oltin', 'Золотой', 'Gold'], price: 8 * M, lv: 6, hue: 0xffb21c },
  { id: 'p1', shelf: 'paint', name: ['Oq', 'Белый', 'White'], price: 0.5 * M, lv: 0, hue: 0xf4f4f0 },
  { id: 'p2', shelf: 'paint', name: ['Qora', 'Чёрный', 'Black'], price: 0.5 * M, lv: 0, hue: 0x111214 },
  { id: 'p3', shelf: 'paint', name: ['Fargo qizili', 'Красный Fargo', 'Fargo red'], price: 0.8 * M, lv: 0, hue: 0xc4141f },
  { id: 'p4', shelf: 'paint', name: ['Ko‘k', 'Синий', 'Blue'], price: 0.8 * M, lv: 1, hue: 0x123fae },
  { id: 'p5', shelf: 'paint', name: ['Apelsin', 'Апельсин', 'Orange'], price: 1 * M, lv: 1, hue: 0xf05a0a },
  { id: 'p6', shelf: 'paint', name: ['Zumrad', 'Изумруд', 'Emerald'], price: 1 * M, lv: 2, hue: 0x0b6b48 },
  { id: 'p7', shelf: 'paint', name: ['Pushti', 'Розовый', 'Pink'], price: 1.5 * M, lv: 2, hue: 0xe84a94 },
  { id: 'p8', shelf: 'paint', name: ['Limon', 'Лимон', 'Lemon'], price: 1.5 * M, lv: 3, hue: 0xf2d411 },
  { id: 'p9', shelf: 'paint', name: ['Binafsha', 'Фиолетовый', 'Purple'], price: 2 * M, lv: 4, hue: 0x4b1f8f },
  { id: 'p10', shelf: 'paint', name: ['Oltin', 'Золото', 'Gold'], price: 25 * M, lv: 7, hue: 0xc8921e },
  { id: 'w1', shelf: 'rims', name: ['Qora disk', 'Чёрные диски', 'Black rims'], price: 1 * M, lv: 1, hue: 0x2a2c30 },
  { id: 'w2', shelf: 'rims', name: ['Qizil disk', 'Красные диски', 'Red rims'], price: 1.5 * M, lv: 2, hue: 0xe01b26 },
  { id: 'w3', shelf: 'rims', name: ['Ko‘k disk', 'Синие диски', 'Blue rims'], price: 1.5 * M, lv: 2, hue: 0x1a7bff },
  { id: 'w4', shelf: 'rims', name: ['Oltin disk', 'Золотые диски', 'Gold rims'], price: 6 * M, lv: 4, hue: 0xffb52e },
  { id: 'k1', shelf: 'art', name: ['Poyga chizig‘i', 'Гоночные полосы', 'Race stripes'], price: 0.8 * M, lv: 0 },
  { id: 'k2', shelf: 'art', name: ['Olov', 'Пламя', 'Flames'], price: 1.5 * M, lv: 1 },
  { id: 'k3', shelf: 'art', name: ['Atlas', 'Атлас', 'Atlas silk'], price: 2 * M, lv: 2 },
  { id: 'k4', shelf: 'art', name: ['Shaxmat', 'Шашечки', 'Chequers'], price: 1 * M, lv: 1 },
  { id: 'k5', shelf: 'art', name: ['Yulduzlar', 'Звёзды', 'Stars'], price: 1.5 * M, lv: 3 },
  { id: 'k6', shelf: 'art', name: ['Chaqmoq', 'Молния', 'Lightning'], price: 3 * M, lv: 4 },
  { id: 'g1', shelf: 'strobe', name: ['Ko‘k megalka', 'Синяя мигалка', 'Blue flashers'], price: 6 * M, lv: 2, hue: 0x2a6bff },
  { id: 'g2', shelf: 'strobe', name: ['Qizil-ko‘k', 'Красно-синяя', 'Red and blue'], price: 12 * M, lv: 3, hue: 0xd42a5c },
  { id: 'g3', shelf: 'strobe', name: ['Oq strob', 'Белый строб', 'White strobe'], price: 9 * M, lv: 3, hue: 0xf2f6ff },
  { id: 'r1', shelf: 'roof', name: ['Choynak', 'Чайник', 'Teapot'], price: 4 * M, lv: 1 },
  { id: 'r2', shelf: 'roof', name: ['Archa', 'Ёлка', 'Christmas tree'], price: 5 * M, lv: 1 },
  { id: 'r3', shelf: 'roof', name: ['Akula suzgichi', 'Плавник акулы', 'Shark fin'], price: 3 * M, lv: 0 },
  { id: 'r4', shelf: 'roof', name: ['Disko shar', 'Диско-шар', 'Disco ball'], price: 10 * M, lv: 3 },
  { id: 'r5', shelf: 'roof', name: ['Karnaylar', 'Карнаи', 'Karnay horns'], price: 7 * M, lv: 2 },
  { id: 'r6', shelf: 'roof', name: ['Oltin toj', 'Золотая корона', 'Gold crown'], price: 60 * M, lv: 6 },
  { id: 'n6', shelf: 'neon', name: ['Kamalak', 'Радуга', 'Rainbow'], price: 25 * M, lv: 5, hue: 0xff49c8 },
  { id: 'c1', shelf: 'wear', name: ['Qora hudi', 'Чёрное худи', 'Black hoodie'], price: 0.6 * M, lv: 0, hue: 0x1b1d21 },
  { id: 'c2', shelf: 'wear', name: ['Qizil hudi', 'Красное худи', 'Red hoodie'], price: 0.6 * M, lv: 1, hue: 0xb3202b },
  { id: 'c3', shelf: 'wear', name: ['Poygachi kurtkasi', 'Куртка гонщика', 'Racer’s jacket'], price: 2 * M, lv: 2, hue: 0xe8e6df },
  { id: 'c4', shelf: 'wear', name: ['Chopon', 'Чапан', 'Chapan'], price: 3 * M, lv: 3, hue: 0x1f3f74 },
  { id: 'c5', shelf: 'wear', name: ['Kostyum', 'Костюм', 'Suit'], price: 6 * M, lv: 4, hue: 0x1c2230 },
  { id: 'c6', shelf: 'wear', name: ['Oq kostyum', 'Белый костюм', 'White suit'], price: 15 * M, lv: 6, hue: 0xefebe2 },
  { id: 'h1', shelf: 'hat', name: ['Do‘ppi', 'Тюбетейка', 'Do‘ppi'], price: 0.4 * M, lv: 0, hue: 0x16171c },
  { id: 'h2', shelf: 'hat', name: ['Qora kepka', 'Чёрная кепка', 'Black cap'], price: 0.4 * M, lv: 0, hue: 0x1b1d21 },
  { id: 'h3', shelf: 'hat', name: ['Oltin kepka', 'Золотая кепка', 'Gold cap'], price: 4 * M, lv: 4, hue: 0xd9a21c },
  { id: 'h4', shelf: 'hat', name: ['Qora ko‘zoynak', 'Чёрные очки', 'Dark glasses'], price: 1 * M, lv: 2, hue: 0x0d0e10 },
  { id: 'h5', shelf: 'hat', name: ['Do‘ppi va ko‘zoynak', 'Тюбетейка и очки', 'Do‘ppi and glasses'], price: 2 * M, lv: 3, hue: 0x3a2a18 },
];
const BY = new Map(PIECES.map((p) => [p.id, p]));
export const piece = (id: string): Piece | undefined => BY.get(id);
export const SHELVES: readonly Shelf[] = ['nitro', 'turbo', 'wing', 'paint', 'neon', 'rims', 'art', 'strobe', 'roof', 'wear', 'hat'];
/** "t2.s1" as pieces; whatever is not known here is left out. */
export const parse = (kit: string): string[] => kit.split('.').filter((x) => BY.has(x));
const of = (on: readonly string[], s: Shelf): Piece | undefined => { for (const id of on) { const p = BY.get(id); if (p?.shelf === s) return p; } return undefined; };
/** Puts a piece on, in place of the one from the same shelf; takes it off if it was on. */
export function swap(on: readonly string[], id: string): string[] { const p = BY.get(id)!, rest = on.filter((x) => BY.get(x)?.shelf !== p.shelf); return on.includes(id) ? rest : [...rest, id]; }

/** What the engine and the tyres gain. */
export function gain(on: readonly string[]): { power: number; grip: number } {
  const t = Number(of(on, 'turbo')?.id[1] ?? 0), s = Number(of(on, 'wing')?.id[1] ?? 0);
  return { power: [1, 1.15, 1.32, 1.55][t], grip: [1, 1.03, 1.06, 1.1][s] };
}
/** Seconds of nitro in a full bottle; 0 without one. */
export const nitroOf = (on: readonly string[]): number => [0, 2.2, 3.4, 5][Number(of(on, 'nitro')?.id[1] ?? 0)];
const ART = { k1: 'stripes', k2: 'flames', k3: 'atlas', k4: 'chequers', k5: 'stars', k6: 'bolt' } as const;
const ROOF = { r1: 'choynak', r2: 'archa', r3: 'fin', r4: 'disco', r5: 'karnay', r6: 'crown' } as const;
/** How the car is changed; `color` is what the factory gave it. */
export function tuneOf(on: readonly string[], color: number): { color: number; tune: Tune } {
  const wing = Number(of(on, 'wing')?.id[1] ?? 0) as 0 | 1 | 2 | 3;
  return { color: of(on, 'paint')?.hue ?? color, tune: { wing, neon: of(on, 'neon')?.hue, rims: of(on, 'rims')?.hue, art: ART[of(on, 'art')?.id as keyof typeof ART], strobe: (Number(of(on, 'strobe')?.id[1] ?? 0) || undefined) as Tune['strobe'], roof: ROOF[of(on, 'roof')?.id as keyof typeof ROOF], rainbow: of(on, 'neon')?.id === 'n6' } };
}
/** The driver in what he has bought, over the clothes of his company. */
export function dress(look: PersonLook, on: readonly string[]): PersonLook {
  const c = of(on, 'wear')?.id, a = of(on, 'hat')?.id, l: PersonLook = { ...look };
  if (c) { delete l.vest; delete l.vestStripe; l.sleeves = 'long'; }
  if (c === 'c1' || c === 'c2') { l.outfit = 'jacket'; l.shirt = c === 'c1' ? 0x1b1d21 : 0xb3202b; l.pants = 0x23262b; l.shoes = 0xeceae4; l.real = { ...l.real, wear: 'hoodie' }; }
  if (c === 'c3') { l.outfit = 'jacket'; l.shirt = 0xe8e6df; l.pants = 0x17181b; l.real = { ...l.real, wear: 'jacket', dye: { accent: 0xed1f2b, trim: 0xed1f2b, under: 0x17181b } }; }
  if (c === 'c4') { l.outfit = 'chopon'; l.shirt = 0xe9e4d8; l.pants = 0x23262b; l.pattern = 1; }
  if (c === 'c5' || c === 'c6') { l.outfit = 'suit'; l.shirt = l.pants = c === 'c5' ? 0x1c2230 : 0xefebe2; l.shoes = c === 'c5' ? 0x111214 : 0x6b4a2a; }
  if (a) { l.hat = a === 'h1' || a === 'h5' ? 'doppi' : a === 'h4' ? 'none' : 'cap'; l.hatColor = a === 'h3' ? 0xd9a21c : 0x1b1d21; l.real = { ...l.real, gear: { h1: ['doppi'], h2: ['cap'], h3: ['cap'], h4: ['glasses'], h5: ['doppi', 'glasses'] }[a] ?? [], gearColor: l.hatColor }; }
  // the same man, whatever he puts on
  l.real = { face: 7, ...l.real };
  return l;
}
