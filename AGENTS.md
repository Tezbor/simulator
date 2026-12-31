# Working in this repo

A static site with a start page and three browser games (Fargo Kuryer, Depo+, Tezride). Fargo Kuryer is
played with others in a shared city (`#/kuryer`) or alone in a story (`#/story`).
Read `README.md` first for what it is and how it runs.

## Rules

- **The games work alone.** Progress lives in `localStorage` through `src/shared/store.ts`, never on a server. A new
  saved field goes into the game's section there, with a default, so old saves still load. The one server is
  `server/`: it counts players. Its address comes from `VITE_LIVE`; without it, or when it does not answer, every
  game must play exactly as before. No game waits for it, and nothing about a person is sent: a random
  number of the device and the name the player chose, no phone number, no e-mail, and no address is kept.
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
- **Fingers are not mice:** the round pads act on `pointerdown`, and the click of the same finger follows when it goes
  up, on whatever has opened under it by then (`noClick` in `src/engine/input.ts` takes it away). The HUD lets touches
  through (`pointer-events: none`), so every button in it needs `pointer-events: auto`. Try new phone buttons with
  real touches (Playwright `hasTouch`, `touchscreen.tap`), not with `.click()` or keys, also at 320 px width.
- **The way on is always in sight.** `sheet()` keeps the buttons at its end at the lower edge (`.sheet-actions`, up to three; four and more scroll), so put them last. A page of its own that can be longer than the screen needs the same (`.sum-next`, `.life-next`).
- **One game, one folder, one stylesheet.** A game touches only its own folder and stylesheet,
  plus an additive section in `store.ts`. Shared code changes need a reason that holds for
  every game. Nobody real is in the games unless they agreed: no names, faces or voices of well-known
  people. The story loads the courier's and the shop's stylesheets together: class names must
  not mean two things.
- **Games load lazily** from `src/main.ts`. Keep the start page free of Three.js.
- **Only our own art in this repository.** Draw in code (Three.js shapes, canvas, inline SVG).
  Brand logos come from the product repos. No car makers' badges and no other firm's logo.
- **The Fargo logo is one colour**: all white on dark or red, red and graphite on white (`lf-ink`, `lf-red`).
- **What a game loads first** is kept small: `src/engine/preload.ts` and `src/courier/need.ts` name what must be
  there before play, everything else follows while the player is already driving. Do not import a scene, a voice or a car
  into the first load without need.
- **Recorded music** (`src/shared/recorded.ts`) comes from OHANG.UZ, is not in this repository and is credited in the
  settings. Without the files the games play their own tunes, which `tools/video` always uses (`TAPES=1`: the recordings).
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
  a way to go on, down to a neighbour with sticky tape.
- `src/life/plates.ts` are the number plates, `src/shared/donate.ts` the donation card.
- Dents (`dentBody` in `src/engine/packcar.ts`) follow the damage: depth and scratches have a limit.
- **Never switch `castShadow` or change the number of lights while somebody plays**: Three.js then builds every
  shader again and the picture stands still for seconds. `dropShadows` in `src/engine/pace.ts` is the way.

### At the door, on the phone, in the evening

- `doorstep.ts` is who opens and what goes wrong: every story (`TALES`) is a few lines of script with answers to choose
  from, and ends in stars (counted in `jobs.ts`) that move the pay, the tips and `manner`, how the courier is known at the next doors.
  `throwing.ts` flies a parcel to whoever waits. Every box is made by `src/engine/box.ts`, with the mark of its company.
- `flats.ts` is the way up to a flat (more than half of the addresses are blocks of three storeys and more): stairs or lift, the
  right bell, thanks and a tip that grows with the storey, or the entry phone and the recipient comes down. `src/life/podyezd.ts`
  builds the house anew for every visit. Floors above each other need `ground(x, z, y)`, `view`, `steer` and `hold` of `Layout`.
- `tales.ts` lists the other doors (`k01`…) and the long tales in chapters (`ya`…`ye`); their words are in
  `src/talk/lines.tales.ts`, always `id.1`, `id.a`, `id.a2`, `id.b`, `id.b2`. A new one is a line in each. `lv` is the level it needs.
- `levels.ts` are the ten levels and their badges, `parts.ts` everything the tuning shop (`shop.ts`) sells, `src/engine/tuning.ts`
  what it looks like. What somebody wears travels to the others as `Look.kit`, his level as `Look.lv`.
- `skits.ts` lists the small scenes at the police station and by the road (lines in `src/talk/lines.scenes.ts`). A new one is
  a few lines there; `draw` deals them from a shuffled deck in the save, so none comes back before all were seen.
- `law.ts` is the talk with an inspector (four characters, one of whom has his camera switched off).
- `bigmap.ts` is the map on the full screen; a place chosen there is a `Target` like any other, and `nav.ts` finds the way
  by car (`planRoute`) or on foot (`walkRoute`).
- `biz.ts` are the player's own Depo+ points, bought and run from the phone; numbers in `BIZ` in `config.ts`.
- `saroy.ts` has the four wedding houses (`HALLS`), `wedding.ts` the plov in the morning, `bazm.ts` the party in the evening,
  `stars.ts` the famous guests. **They are all invented**: no name, face or life of a real person.
- `src/shared/emotes.ts` lists dances, songs and gestures, `src/engine/moves.ts` moves the bodies, `wheel.ts` is the wheel to
  choose from and `party.ts` what happens when somebody dances in the street. Music and songs are written as notes in
  `src/shared/song.ts` and `songs.json`: our own melodies only.
- For all games: `name.ts` (what the player is called; twenty names can be said aloud), `setup.ts` (the sheet behind the gear:
  name, switches, secret words, starting from zero), `cheats.ts` (the secret words).

## Counting players

- `src/shared/count.ts` tells the server which game is open (`playing`) and how far the player got (`reached`), once a
  minute. `server/src/steps.ts` lists the steps of every game: **a new step goes at the end of its list**, because the
  numbers of old days are kept by place. A step is reached once per game and device and day.
- `server/` is plain TypeScript that Node 24 runs as it is, with one table in DynamoDB and all of today in memory,
  so there is **exactly one** copy of it running. `count.ts` counts, `store.ts` keeps, `stats.ts` and `page/` are the
  page with the numbers (`/stats`, behind a password), `names.ts` cleans a player's name.
- Try it: in `server/`, `npm ci`, then `STATS_PASSWORD=sinov ORIGINS='*' PORT=5290 npm run dev` (without `TABLE` it forgets
  everything when it stops), and `VITE_LIVE=http://localhost:5290` in `.env.local` of the game. `npm run check`, `npm test`.

## The shared city

Fargo Kuryer can be driven together: up to 20 players in one city, the next city opens when it is full. Everybody has
their own parcels, money, traffic and police; shared are only the players themselves (car, name, horn, greeting, dance),
the traffic lights, the race and what they do to each other with their fists. The story and the other games stay alone.

- `server/src/wire.ts` is what the two sides say to each other and is used by both. **Any change that an open page would
  not understand needs a new number in `WIRE`**: old pages are then told to load again. `server/src/rooms.ts` keeps the
  cities, in memory only; after a restart the pages come back by themselves with the name of their city.
- `src/courier/line.ts` is the connection (it comes back by itself, with growing waits), `mates.ts` the others (where they
  are now, worked out from where they were; their cars, people and names), `online.ts` everything the player sees and does.
- What the others send can be wrong or made up. Nothing of it may touch the player's money, damage or saved progress, and
  a bump between players costs nothing. The list of the race is for fun: never tie a prize to it.
- **The race** (`circuit.ts` the closed track south of the town, `derby.ts` the driving, rules in `rooms.ts`): somebody
  calls, two are enough, two laps, then everybody is put back exactly where he was, in the car or on foot. While `g.derby`
  is there, traffic, people, orders and the clock stand still.
- **Fights on foot** (`duel.ts`): the server passes a blow on only to whoever stands within reach; what it does is decided on
  the phone of the one who is hit. Health comes back by itself, nobody loses money, whoever is just up cannot be touched, and
  whoever carries a parcel is left alone.
- Names come cleaned by the server.
- Secret words do not work together (`cheats.ts`), and whoever wants to can play alone (`courier.alone`).
- `Game.step` must run without the server: `g.online` is null in the story and in a build without `VITE_LIVE`.
- **Talking** (`talkie.ts`, `talkie.worklet.js`): the round microphone beside the telephone is always on screen in the shared
  city; never move it into the action buttons, where an order card hides it. One tap: he is heard by the nearest three who
  take part as well, within 30 m (`SPEECH.reach`). The next: muted (`still`), but he goes on hearing them. Nothing is sent
  while the button is not on screen (scenes). It goes over the server, so that nobody learns another player's address, and
  nothing of it is kept. A hidden page mutes, the end of the shift or leaving the city ends it. `TALK=off` at the
  server takes the button away from everybody. Test it without a device: put a made-up stream in place of `getUserMedia`.
  `server/src/speech.ts` packs the voice for both sides. The ear waits as long as the last seconds were uneven; whoever has a
  weak line sends and gets lighter pieces (`THIN`), everybody else the full ones.
- Test it with two browser windows and `CITY=2`; `server/test/load.ts` fills a city with made-up players.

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
on top of it `door.ts` (a delivery at the door), `flat.ts` (a block of flats: `gate`, `up`), `ride.ts` (passengers), `doors.ts` (all the stories at the door and the throws), `law.ts` (talks with an inspector), `party.ts` (halls and dances),
`songs.ts` (measures the music), `rest.ts` (map, horn, codes, points, end of the day), `chasebot.ts`,
`arrest.ts`, `crashbot.ts`, `dents.ts` and `filmtest.ts` (the film) each play one thing.

- `scenes('police'|'ambulance'|'queue'|'charge'|'petrol', n, seed)` in the same file plays those scenes at many places and lists what goes wrong where. Run it after changing the map or `services.ts`.

## Scenes, homes and the story

- What people say is in `src/talk/lines.ts`: one line, one key, three languages, one voice. A scene is
  written as a script with `Talk` (`say`, `pick`, `walk`) in `src/courier/street.ts` and `lunch.ts`;
  phone calls on a split screen are in `src/talk/call.ts`.
- Uzbek speech is everyday Tashkent speech with humour, never rude about a group of people.
- `src/life/` holds the money ladder: homes, rent, cars, the month report. One played day stands for a
  month of work. Prices are real ones of Tashkent; change them in `data.ts` only.
- **Playing pays.** The purse only ever goes up from month to month: no debts, a month brings at least what
  it costs (`closeMonth`, `leastOf`), cars are a present for parcels (`CAR_LADDER.at`), punctual runs and round
  numbers of parcels bring bonuses (`runShare`, `MILES`), a knock costs one or two percent (`knockCost`) and the
  police take a joke three times a day (`RULES.mercies`). A clumsy driver must still end a month 10 million up:
  drive a few shifts with `src/lab/bot.ts` (`shift`) after changing any of these numbers.
- **Every scene can be left out.** `Game.watch` shows one button whenever the player only watches; `skipScene` then hurries:
  waits last no time, lines are not said, `pick` takes an answer by itself. So a scene waits with `g.wait`/`s.wait` only,
  a loop that waits for something also ends when `g.hasty`, and nobody pays more, or gets less, because he skipped.
- Orders can be paused (`jobs.calm`, `settings.calm`: real time, survives a reload). Whatever rings or calls asks it first.
- `src/story/director.ts` runs the story step by step and lends the courier's and the
  shop's games. A step (`StorySave.at`) must be able to start again after the page was closed.
- **Fargo has one person.** The city and the story both play `Save.story` (`useSlot('story')`, so `save().courier` is
  his in either): money, cars, home, months, medals. `Save.courier` only keeps what the city had before the two were
  joined (`join` in `store.ts`, once per player). Months pass in the city too, so the story counts its own chapters
  in `StorySave.day`. The start page and everything in `src/shared` read `save().story.courier`, never `save().courier`.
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
screen and play the part you touched. After a change in `server/`, also `npm run check` and `npm test` there.

## The walk-in Depo+ shop

`src/depo/market.ts` (the game), `marketScene.ts` (room, racks, where people may walk), `marketData.ts`
(goods, prices, the fee) and `marketVoice.ts`. The older counter game is still `shift.ts`.
`src/lab/shopbot.ts` plays it by itself.

## Filming the games

`node tools/video/record.mjs <out dir> <scene…>` films scenes of the games in a hidden Chrome, picture by
picture with the game's own sound, so a slow computer films as smoothly as a fast one. The scenes are in
`tools/video/scenes.mjs`; the same scene with the same `SEED` comes out the same. Do not change the code
while it films: every scene loads the page from the dev server anew.

## Saved games, friends and the chat (`server/src`)

- `saves.ts` + `src/shared/cloud.ts`: the game is kept under a word and four digits. Whoever has the code has the game.
- `friends.ts` + `src/shared/friends.ts`: everybody's link carries his mark (`?d=`), `?m=ig` and the like name a place.
- `chat.ts` + `src/shared/chat.ts`: votes hide a message, a vote of somebody at 100 parcels counts three times. There is one admin:
  he signs in at `#/admin`, and only the salted hash of his password is in the table (`admin | key`, read when the server starts).
- No telephone numbers, mail or addresses are ever kept, and the chat refuses them.
- Money and cars come with parcels only: no secret word may give them.

## Missions, the tank and other jobs

- `src/courier/missions.ts` is the engine (a mission is an `async` script of steps: go, fetch, flee, follow, race), the thirty
  missions are in `missions.data.ts`, loaded when a shift starts. `works.ts` joins them to the game: whatever has the player's
  attention asks `g.works.on` first. Progress is `CourierSave.ms`; it is the same alone and in the city.
- Cars on credit and those who come for the money: `CourierSave.ms.loan`. A car goes away only after warnings.
- The tank shoots at traffic and police only. Players shoot at players in `arena.ts` alone, where nobody loses anything.
- The main job is `CourierSave.work` (`work.ts` has the list and the sheet). Taxi fares and tow truck calls are short scripts in
  `trades.ts`, told with the engine of the missions. In another job a Fargo parcel rings between two fares. The yellow
  tow truck (`evak`) is lent, never owned.
- `src/truck/` is the long road (`#/fura`): it drives on the roads of `src/tezride/`, with `src/engine/lorry.ts`. It is the only
  place where fuel counts.
- The counting page (`server/page/`) has the players, the steps where they stop, and the chat for its admin.
