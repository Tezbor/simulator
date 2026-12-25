# Working in this repo

A static site with a start page, three browser games (Fargo Kuryer, Depo+, Tezride) and a story that
runs through them.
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
  keyboard. On a phone the screen stays empty: `src/shared/tidy.ts` puts `tidy` on `<html>`, the rules are
  in "in the hand" of `courier.css`. One message at a time, and what is recorded is heard, not written
  (`heardOnly()`; the button "Matni bilan" brings the words). A wide screen shows everything.
- **One game, one folder, one stylesheet.** A game touches only its own folder and stylesheet,
  plus an additive section in `store.ts`. Shared code changes need a reason that holds for
  every game. Nobody real is in the games unless they agreed: no names, faces or voices of well-known
  people. The story loads the courier's and the shop's stylesheets together: class names must
  not mean two things.
- **Games load lazily** from `src/main.ts`. Keep the start page free of Three.js.
- **Only our own art in this repository.** Draw in code (Three.js shapes, canvas, inline SVG).
  Brand logos come from the product repos. No car makers' badges and no other firm's logo.
- **The picture pack is optional.** Detailed cars, people and surfaces are read from `public/td/`
  (ignored by git, not ours to publish) through `src/engine/pack.ts` and `asset()` in
  `src/shared/asset.ts`. Never commit a file from it, and give every use of it a stand-in drawn in
  code: test with and without the folder (`/?bare=1#/kuryer` hides it). Restart the dev server after adding files to it.
- **Real things stay real.** Product wording follows the real apps (the Fargo driver app, the
  Depo+ agent app, Tezride). A customer's phone number is never shown: calls go through the call
  centre, as in the products. Billboards show the companies' own public numbers (`CONTACT` in
  `src/engine/ads.ts`).

## Fargo Kuryer in short

- `game.ts` owns the loop. `step(dt)` advances the game and is separate from the frame, so it
  can be driven without a visible tab. Blocking dialogs pause the simulation; use `g.wait(sec)`
  for delays inside flows, never `setTimeout`, so waits respect the pause.
- Axes: x east, z south, y up. A heading θ faces `(sin θ, cos θ)`. Traffic drives on the right.
- Tuning lives in `config.ts` (pay, fines, fuel, cars, shift length).
- In the dev server, `window.__sim` helps testing: `run(sec)`, `poi(type)`, `toTarget()`,
  `set({ fuel, damage, energy, clock, health })`, and `g` for the game itself.

### On foot and in trouble

- `onfoot.ts` walks, runs, jumps and holds the camera; `brawl.ts` hits, grabs and throws (`things.ts`: what lies
  about); `temper.ts` decides when he tells somebody off and `mouth.ts` says it. Children are never touched.
- `chase.ts` is the police: one star at first, then more cars, blocks and nails; `station.ts` what follows an
  arrest, `wreck.ts` going on without a car, `repair.ts` getting it back. Nothing ends the game: there is always
  a way to go on, down to `DEBT` in the red and a neighbour with sticky tape.
- `wedding.ts` is the morning plov, `src/life/plates.ts` the number plates, `src/shared/donate.ts` the donation card.
- Dents (`dentBody` in `src/engine/packcar.ts`) follow the damage: depth and scratches have a limit.
- **Never switch `castShadow` or change the number of lights while somebody plays**: Three.js then builds every
  shader again and the picture stands still for seconds. `dropShadows` in `src/engine/pace.ts` is the way.

## The map of Tashkent

`src/courier/data/tashkent.json` is made from OpenStreetMap (streets, junctions, lights, buildings,
parks). To renew it: run `tools/map/query.overpassql` on an Overpass server, save the answer as
`tools/map/raw/central.json` (not committed) and run `python3 tools/map/build.py`. The data is under
the ODbL: the credit "© OpenStreetMap contributors" must stay on screen under the small map.

`src/lab/bot.ts` (development only) drives the navigator's route by itself or does whole jobs. Run it
after any change to the map, traffic or navigation, from the console of the courier game:
`(await import('/src/lab/bot.ts')).drive(20)` and `.work('makeExpress', 4)`. `lab-cars.html` and
`lab-people.html` show the car and people models, `lab-rooms.html` the homes and offices, `lab-ads.html`
all posters, `lab-cutouts.html` makes the people on them; none of these are in the production build.
`src/lab/streetbot.ts` plays the scenes in the street (police, passenger, toilet, car wash, lunch) and
`src/lab/storybot.ts` the story. `quick.ts` starts a shift and steps it by hand (`go`, `run`, `press`, `see`);
on top of it `door.ts` (a delivery at the door), `ride.ts` (passengers), `toy.ts` (the wedding), `chasebot.ts`,
`arrest.ts`, `crashbot.ts`, `dents.ts` and `filmtest.ts` (the film) each play one thing.

- `scenes('police'|'ambulance'|'queue'|'charge'|'petrol', n, seed)` in the same file plays those scenes at many places and lists what goes wrong where. Run it after changing the map or `services.ts`.

## Scenes, homes and the story

- What people say is in `src/talk/lines.ts`: one line, one key, three languages, one voice. A scene is
  written as a script with `Talk` (`say`, `pick`, `walk`) in `src/courier/street.ts` and `lunch.ts`;
  phone calls on a split screen are in `src/talk/call.ts`.
- Uzbek speech is everyday Tashkent speech with humour, never rude about a group of people.
- `src/life/` holds the money ladder: homes, rent, cars, the month report. One played day stands for a
  month of work. Prices are real ones of Tashkent; change them in `data.ts` only.
- `src/story/director.ts` runs the story step by step and lends the courier's and the
  shop's games. A step (`StorySave.at`) must be able to start again after the page was closed.
- The film before the story is `film.ts` with its own music in `score.ts`; it can be skipped and seen again.

## Voices

Everything that is said is recorded with ElevenLabs (model `eleven_v4`). `python3 -I tools/voice/eleven.py`
makes the missing mp3 files (`--dry` shows what it would do, a key such as `b.1` or `d.pul` only those lines,
`--all` everything, `--hear` lets a speech recogniser write down what a listener hears and lists the unclear
ones, `--old` lists files that belong to no line). The key is read from `~/.elevenlabs/key`, never from the
repository.

- The words: `src/talk/lines*.ts` (scenes, calls, doors, weddings) and `tools/voice/lines.json` (the loudspeaker
  of the police, the counter of the shop; the same words are in the strings `c.vp.*` and `d.*`: change both).
- Who speaks with which voice, and in what tone a line is said (`angry`, `whispering`, `laughing`…):
  `tools/voice/cast.json`. A new role needs a voice there, a new line may have a tone.
- `[beep]` in the spoken text is the tone over a word nobody should hear. `{n}` at the start or the end of a line
  is the player's name: the names are recorded apart for each voice that says them (`nm.<who>.<0–19>.mp3`).
- The two songs of the wheel (`src/shared/songs.json`, our own words and tunes) are sung by
  `node tools/voice/sing.mjs`: the voice sings freely, then every syllable is put on its beat and every note on
  its pitch. The music around it is made in the browser (`src/shared/song.ts`).
- Passers-by answer in a voice that fits how they look: `src/talk/who.ts` and `src/courier/mouth.ts`.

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
`src/lab/shopbot.ts` plays it by itself.

## Filming the games

`node tools/video/record.mjs <out dir> <scene…>` films scenes of the games in a hidden Chrome, picture by
picture with the game's own sound, so a slow computer films as smoothly as a fast one. The scenes are in
`tools/video/scenes.mjs`; the same scene with the same `SEED` comes out the same. Do not change the code
while it films: every scene loads the page from the dev server anew.
