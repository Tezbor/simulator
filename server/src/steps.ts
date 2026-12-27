// The games the counter knows, and the steps on the way into each of them. A device reaches every step once; between which
// two of them most people leave is the most useful thing the counter can tell. The games report the number of the step
// (src/shared/count.ts), so new ones go at the end of a list.
export const GAMES = ['hub', 'courier', 'depo', 'tezride', 'story', 'missions'] as const;
export type GameId = (typeof GAMES)[number];

export const GAME_NAMES: Record<GameId, string> = { hub: 'Start page', courier: 'Fargo with others', depo: 'Depo+', tezride: 'Tezride', story: 'Fargo alone', missions: 'Missions' };

export const STEPS: Record<GameId, readonly string[]> = {
  hub: [],
  courier: ['Opened the game', 'Started a shift', 'Took an order', 'Picked parcels up', 'Delivered a parcel', 'Finished a shift', 'Finished 3 shifts', 'Delivered 100 parcels'],
  depo: ['Opened the game', 'Opened the shop', 'Served a customer', 'Finished a day', 'Finished 5 days'],
  tezride: ['Opened the game', 'Published a trip', 'Set off', 'Finished a trip', 'Finished 5 trips'],
  story: ['Opened the story', 'Saw the film', 'Finished a working day', 'Finished a month', 'Finished 3 months'],
  missions: ['Was phoned', ...Array.from({ length: 30 }, (_, i) => `Mission ${i + 1} done`)],
};

export const LANGS = ['uz', 'ru', 'en'] as const;
