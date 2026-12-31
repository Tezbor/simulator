# Tezbor simulator

Browser games that let people try what Tezbor's products feel like, before they sign up.
One static site with a start page and three games. Fargo Kuryer first asks how to play: with others in a
shared city, or alone in a story. It is the same person either way: one purse, the same cars, one home.

| Game | Address | What you do |
|---|---|---|
| **Fargo Kuryer**, with others | `/#/kuryer` | Drive round Tashkent in 3D as a Fargo courier: express offers and a same-day route, traffic rules, parcels handed over at the door or carried up the stairs of a block of flats, a police check or a police chase, passengers on the way, a wedding in the morning, lunch at the choyxona. Get out and walk, run, jump and argue. Earn your way from a shared room to an own home, and from a small Chevrolet to something better. |
| **Fargo Kuryer**, alone | `/#/story` | From a room shared with four others to an own flat and a chain of shops: a chance meeting, the Fargo office, parcels, a first Depo+ point. Uses all the games, about an hour. |
| **Depo+** | `/#/depo` | Walk round your own shop with a Depo+ pickup point in it, hire people, open more shops, or be the customer who comes to collect a parcel. |
| **Tezride** | `/#/tezride` | Post an intercity trip as a driver, agree prices with passengers, skip the taxi-stand chaos and drive the road; plus a short passenger story. |

**Play: https://simulator.tezbor.uz**

No login. The games run in the browser and progress is kept on the device (`localStorage`, key
`tezbor.simulator.v1`). Uzbek by default, Russian and English too. Made for phones first; works with a
keyboard on a computer. A small server counts how many people play: it is told a random number of the device,
the chosen name, the game and how far the player got, and nothing else about a person.

Fargo Kuryer can be played together: up to 20 players share one city, see each other's names, honk, greet,
race on a closed track and bring a friend with a link. No sign-up and no typed chat, only the name.
The microphone button at the top lets players right beside each other talk; a second tap mutes.

## Run it

Node 22.12 or newer.

```bash
npm install
```

```bash
npm run dev
```

Opens on http://localhost:5183. Other commands:

| Command | What it does |
|---|---|
| `npm run typecheck` | TypeScript in strict mode, no output |
| `npm run build` | Type-check, then build the site into `dist/` |
| `npm run preview` | Serve the built `dist/` |

Two optional settings in `.env.local`: `VITE_DONATE_CARD=<16 digits>` shows a donation card in the games (without
it there is no such button), and `VITE_LIVE=<address>` is the server that counts players and carries the shared
city (without it nothing is sent and everybody plays alone; how to run one is in `AGENTS.md`).

## How it is built

Vite, TypeScript and Three.js. No UI framework: plain DOM and CSS. Each game is loaded only when
it is opened, so the start page stays small.

```
index.html            the one page
src/main.ts           picks the screen from the URL hash and loads the game
src/hub/              the start page
src/shared/           used by every game: texts (i18n), saved progress, sound, sheets and toasts
src/engine/           3D helpers shared by the games: scene, sky, cars, people, car physics, controls, billboards
src/courier/          Fargo Kuryer
src/depo/             Depo+
src/tezride/          Tezride
src/life/             homes, money, the months: what the earnings buy, in every game
src/talk/             what people say in the scenes, and phone calls on a split screen
src/story/            the story that runs through all the games
src/lab/              development only: robots that play the games, pages that show the models
src/styles/           one stylesheet per game, plus base.css (colours, buttons, sheets)
server/               the small server that counts players and carries the shared city, and the page with the numbers
public/               files copied as they are (logos, icon, manifest)
```

All drawings in this repository are made in code (Three.js shapes, canvas textures, inline SVG), so it
holds no bought or borrowed art. Sounds are made with the Web Audio API.

### The picture pack

The published game looks richer than what you see after a clone. It adds a pack of detailed cars,
people, trees and road surfaces made by the studio of [Tashkent Drive](https://tashkentdrive.com),
who kindly let us use them in this game only. The files are not ours to give away, so they are not
here. Every place that uses one has a stand-in drawn in code: the games play the same without them.
The recorded voices are kept out for the same reason; a line without a recording is shown as text.

## Contributing

Ideas, fixes and new features are welcome.

1. Fork the repository and make a branch.
2. Run the game with `npm run dev` and play the part you changed on a phone-sized screen.
3. Run `npm run build`: it checks the types and builds the site.
4. Open a pull request that says what changed and why, with a screenshot if it can be seen.

A maintainer reviews and merges every pull request, and releases the game. Nothing is released
automatically from this repository.

Please send only work you made yourself: no art, sounds or code copied from other games.

## Changing things

- **Texts**: every game has a `strings.ts` with `[o‘zbekcha, русский, English]` for each key.
  The Fargo driver wording follows the real driver app.
- **Prices, fines, pay, car list** of Fargo Kuryer: `src/courier/config.ts`. Homes and living costs:
  `src/life/data.ts`. Goods and fees of the shop: `src/depo/marketData.ts`.
- **Billboards**: the posters are a list in `src/engine/ads.ts`.
- **Where the buttons lead** (Become a courier, Open a point): `src/shared/links.ts`.

`AGENTS.md` has the rules for working in this repo.

## Credits and names

Map data: © OpenStreetMap contributors, under the
[Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). It covers
`src/courier/data/tashkent.json`.

Fargo, Depo+, Tezride and Tezbor names and logos belong to their owners. They are here so that the
game can be built, not for use elsewhere.
