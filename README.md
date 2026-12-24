# Tezbor simulator

Browser games that let people try what Tezbor's products feel like, before they sign up.
One static site with a start page and three games:

| Game | Address | What you do |
|---|---|---|
| **Fargo Kuryer** | `/#/kuryer` | Drive round Tashkent in 3D as a Fargo courier: take express offers and a same-day route, follow the traffic rules, hand parcels over at the door, keep the car fuelled and the family fed. |
| **Depo+** | `/#/depo` | Run a Depo+ pickup point (take parcels in, shelve them, hand them out), or be the customer who comes to collect one. |
| **Tezride** | `/#/tezride` | Post an intercity trip as a driver, agree prices with passengers, skip the taxi-stand chaos and drive the road; plus a short passenger story. |

**Play: https://simulator.tezbor.uz**

No login, no server, no database. Everything runs in the browser and progress is kept on the
device (`localStorage`, key `tezbor.simulator.v1`). Uzbek by default, Russian and English too.
Made for phones first; works with a keyboard on a computer.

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

## How it is built

Vite, TypeScript and Three.js. No UI framework: plain DOM and CSS. Each game is loaded only when
it is opened, so the start page stays small.

```
index.html            the one page
src/main.ts           picks the screen from the URL hash and loads the game
src/hub/              the start page
src/shared/           used by every game: texts (i18n), saved progress, sound, sheets and toasts
src/engine/           3D helpers shared by the driving games: scene, cars, people, car physics, controls
src/courier/          Fargo Kuryer
src/depo/             Depo+
src/tezride/          Tezride
src/styles/           one stylesheet per game, plus base.css (colours, buttons, sheets)
public/               files copied as they are (logos, icon, manifest)
```

All drawings are made in code (Three.js shapes, canvas textures, inline SVG), so the repo holds
no bought or borrowed art. Sounds are made with the Web Audio API.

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
- **Prices, fines, pay, car list** of Fargo Kuryer: `src/courier/config.ts`.
- **Where the buttons lead** (Become a courier, Open a point): `src/shared/links.ts`.

`AGENTS.md` has the rules for working in this repo.

## Credits and names

Map data: © OpenStreetMap contributors, under the
[Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). It covers
`src/courier/data/tashkent.json`.

Fargo, Depo+, Tezride and Tezbor names and logos belong to their owners. They are here so that the
game can be built, not for use elsewhere.
