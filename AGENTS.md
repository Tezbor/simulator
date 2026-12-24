# Working in this repo

A static site with a start page and three browser games (Fargo Kuryer, Depo+, Tezride).
Read `README.md` first for what it is and how it runs.

## Rules

- **No back end.** Nothing here calls an API. Progress lives in `localStorage` through
  `src/shared/store.ts`. A new saved field goes into the game's section there, with a default,
  so old saves still load.
- **No UI framework.** Plain DOM through `h()` in `src/shared/dom.ts`, CSS in `src/styles/`.
  Reuse the shared pieces before writing new ones: `sheet`, `ask`, `toast`, `langButton`,
  `soundButton` in `src/shared/ui.ts`; buttons and sheet styles in `base.css`.
- **Every text is a key.** No literal user-facing text in code. Add `[uz, ru, en]` to the
  game's `strings.ts` and read it with `t('key', ...args)`; placeholders are `{0}`, `{1}`.
  Uzbek is the default language and uses `‘` (o‘, g‘). The dev server warns in the console about
  a key with no text. Format money, numbers and distances with `som`, `num`, `km`, `dist` from
  `src/shared/i18n.ts`.
- **Phone first.** Design for 375 × 812 in portrait, respect the safe-area insets
  (`--safe-t` and friends), keep tap targets at 44 px or more. Then check a wide screen and the
  keyboard.
- **One game, one folder, one stylesheet.** A game touches only its own folder and stylesheet,
  plus an additive section in `store.ts`. Shared code changes need a reason that holds for
  every game.
- **Games load lazily** from `src/main.ts`. Keep the start page free of Three.js.
- **Original art only.** Draw in code (Three.js shapes, canvas, inline SVG). Brand logos come
  from the product repos. Do not copy another game's look, levels or names.
- **Real things stay real.** Product wording follows the real apps (the Fargo driver app, the
  Depo+ agent app, Tezride). Phone numbers are never shown: calls go through the call centre,
  as in the products.

## Fargo Kuryer in short

- `game.ts` owns the loop. `step(dt)` advances the game and is separate from the frame, so it
  can be driven without a visible tab. Blocking dialogs pause the simulation; use `g.wait(sec)`
  for delays inside flows, never `setTimeout`, so waits respect the pause.
- Axes: x east, z south, y up. A heading θ faces `(sin θ, cos θ)`. Traffic drives on the right.
- Tuning lives in `config.ts` (pay, fines, fuel, cars, shift length).
- In the dev server, `window.__sim` helps testing: `run(sec)`, `poi(type)`, `toTarget()`,
  `set({ fuel, damage, energy, clock, health })`, and `g` for the game itself.

## The map of Tashkent

`src/courier/data/tashkent.json` is made from OpenStreetMap (streets, junctions, lights, buildings,
parks). To renew it: run `tools/map/query.overpassql` on an Overpass server, save the answer as
`tools/map/raw/central.json` (not committed) and run `python3 tools/map/build.py`. The data is under
the ODbL: the credit "© OpenStreetMap contributors" must stay on screen under the small map.

`src/lab/bot.ts` (development only) drives the navigator's route by itself or does whole jobs. Run it
after any change to the map, traffic or navigation, from the console of the courier game:
`(await import('/src/lab/bot.ts')).drive(20)` and `.work('makeExpress', 4)`. `lab-cars.html` and
`lab-people.html` show the car and people models; none of these are in the production build.

- `scenes('police'|'ambulance'|'queue'|'charge'|'petrol', n, seed)` in the same file plays those scenes at many places and lists what goes wrong where. Run it after changing the map or `services.ts`.

## Voices

The words are in `tools/voice/lines.json`. `python3 -I tools/voice/record.py` makes the missing mp3
files in `src/courier/voice/` with Azure Speech (key and region in `~/.azure-speech/`, never in the
repository). The same Uzbek words are in `strings.ts` as `c.vo.*` and `c.vp.*`: change both together.

The recordings are not in this repository. A line without a file is shown as text.

## Before you push

```bash
npm run build
```

It type-checks in strict mode and builds. Then open the game you changed on a phone-sized
screen and play the part you touched.

## The walk-in Depo+ shop

`src/depo/market.ts` (the game), `marketScene.ts` (room, racks, where people may walk), `marketData.ts`
(goods, prices, the fee) and `marketVoice.ts`. The older counter game is still `shift.ts`.
`src/lab/shopbot.ts` plays it by itself. `tools/video/record.mjs` records demo videos with the robots.
