# Home Assistant custom cards

Custom dashboard cards for the flat, set up as a small code project.

## Where things are

| Where | What |
|---|---|
| GitHub `einarhg/home-assistant-cards` (private) | **The home of the project.** Work is committed and pushed here. |
| `C:\Users\User\OneDrive\Documents\programming\home-assistant-cards` | **The working copy** on the PC: a clone of the repo. Work happens here. |
| `C:\Users\User\Documents\Home Assistant cards` | The old folder: an outdated clone (don't work in it) that holds the old `backup\`, `readable\`, `source\` and `_to_delete\` folders, not in git, and kept test screenshots in `test\out\`. |
| `src/` | **The source.** Readable code, one folder per card, shared code in `src/shared/`. |
| `dist/` | Build output, one file per card. Made by `npm run build`; not kept in git. |
| `H:\www\cards` (HA `/config/www/cards`) | **What HA runs.** Built files are copied here. HA serves them at `/local/cards/<file>.js`. |
| `test/` | Snapshot tests: fake HA data (`test/states.mjs` holds the flat's real states), every button, list, slider and dial used, results compared with `test/snapshots/`. Fixture options are listed at the top of `test/run.mjs`. |

Anything in `www` can be downloaded without logging in to HA. Keep passwords and tokens out of card files.

## Workflow

1. Change the source in the working copy (`src/`). Never edit `H:\www\cards` directly: the next deploy
   overwrites it.
2. `npm test`. When a change is meant to change the output, `npm run test:update` and check the
   snapshot changes in `git diff`.
3. Commit and push to `main`.
4. The push deploys by itself: GitHub runs test, build and deploy on the runner on the PC (see
   Automatic deploys). Watch it in the repo's Actions tab. Without the runner, `npm run build` and
   `npm run deploy` do the same by hand.
5. Hard refresh the dashboard to see it (the phone app: pull down or restart).

Every card is built from `src/`: nothing in `H:\www\cards` is edited by hand.

## Cards

All cards were moved from the old hand-edited files into `src/` in December 2026 (the old copies are in
the old folder's `_to_delete\` and `backup\`).

| Card | File in `www/cards` | Source | Resource ID |
|---|---|---|---|
| Vacuum panel (dashboard vacuum-map) | `vacuum-panel.js` | `src/cards/vacuum-panel/` | f9378433af9a4960b954608253e6537b |
| Fancy cards (hero, washer, climate, rooms, vacuum, music; on no dashboard) | `fancy-cards.js` | `src/cards/fancy-cards/` | c37122f228324cca9f3ec522e6d9b04a |
| Overview (system-overview) | `overview-panel.js` | `src/cards/overview-panel/` | fa3ac629412d4a0c92a2b820e74d100c |
| Home Map core (home-map) | `floorplan-panel.js` | `src/cards/floorplan-panel/` | c7d7db40f9d74c70a985d11115db5729 |
| Home Map UI (home-map) | `floorplan-panel-ui.js` | `src/cards/floorplan-panel-ui/` | b1e01748b5f9496f82c560aa5077fee9 |
| Living Room panel (dashboard living-room) | `living-room-panel.js` | `src/cards/living-room-panel/` | ac16f39a6e9644d0ab4643b963112cb5 |
| Lights panel (dashboard-test) | `lights-panel.js` | `src/cards/lights-panel/` | dd880b966d374dedb59e5adfa37fb96a |

## How a card is built

Each card folder has the same parts:

| File | Job |
|---|---|
| `index.js` | The card element: when to redraw, and what each button does. |
| `model.js` | Reads HA states into plain data. No HTML. |
| `view.js` | Turns that data into HTML. No HA access. |
| `styles.js` | The card's own CSS, joined with the shared house style. |
| `config.js` | Default entities. Any key can be overridden in the card's YAML. |

A card may add files for a big part (the overview's `laundry.js`). `fancy-cards` is six small cards
instead: one file per card (`hero.js`, `washer.js`, `climate.js`, `rooms.js`, `vacuum.js`, `music.js`),
`base.js` for their base class and look, and `index.js` registers them.

The Home Map is one card in two files, both loaded as resources. `floorplan-panel` is the map: its
class draws the floor plan from HA state and is handed over as `window.FloorplanPanelBase`.
`floorplan-panel-ui` adds the summary header, side panel and music popup on top of it and registers
`floorplan-panel-card`. Each folder's index.js lists its files. The UI imports Home Map helpers
(rooms, plan geometry, when the vacuum counts as busy) from `../floorplan-panel/`.

Shared code (`src/shared/`), used instead of copies in each card:

| File | What |
|---|---|
| `base-card.js` | Base class: config, redraw only when shown data changes, clicks on `data-a` buttons, service calls, toast. |
| `ha.js` | Reading states and attributes safely, a state as words; opening HA's more-info dialog; going to another dashboard page. |
| `time.js` | The clock: time and date in the house's time zone. |
| `styles.js` | House style CSS (Living Room look): page, box sizing, button reset, glass cards, header chips, buttons, segmented choice, toast. Blocks take options where cards differ (page width, title gap, icon size). |
| `sky.js` | Background colours that follow the sun. |
| `colors.js` | State colours, and green/amber/red for levels. |
| `text.js` | Escaping text for HTML, capitals. |
| `num.js` | Keeping a number in range; one-decimal text. |
| `pending.js` | Shows a picked option at once, until HA confirms it (a few seconds at most). |
| `confirm-tap.js` | Two-tap confirm (only washer abort and part resets use it). |
| `house.js` | The flat's entities that several cards use: rooms, thermostats, person, weather, lock, speaker. Reading a room. |
| `dial.js` | Thermostat dials: reading a thermostat, temperature colours, ring drawing. |
| `music.js` | The music player: now playing, cover art, button icons, track times, volume, mute, the Music Assistant players and library lists, and opening the music library window. |
| `lights.js` | Lights: dimmable or not, colour modes, brightness, colour, finding a light group. |
| `music-library.js` | The music library window (`<lr-music-browser>`): browse, search, play or queue. Defined by the Living Room panel. |
| `washer.js` | The washer: entities, program and option names, its state, time left. |
| `vacuum.js` | The robot vacuum: entities, cleaning or not, what it is doing in words, the robot drawing and its movement. |
| `weather.js` | Weather condition icons. |

Rules:
- Something used by two cards goes in `src/shared/`. No copying between cards.
- HA holds the state. Cards keep nothing in the browser beyond a few seconds of "just pressed" feedback.
- `npm test` must pass before deploying. If a change is meant to change the output, run
  `npm run test:update` and check the snapshot changes in git before committing.

## Commands

Needs Node 18 or newer. Claude runs these; you don't have to.

```
npm install            once: gets esbuild and Playwright
npm run build          builds every card into dist/ and prints each resource address
npm run build -- vacuum-panel      builds one card
npm test               renders every card with fake data and compares with the snapshots
npm run test:update    accepts the current output as the new snapshots
node test/run.mjs --shots          also saves screenshots to test/out/
node test/run.mjs fancy-cards --update --shots --file fancy-cards=H:/www/cards/fancy-cards.js
                       records snapshots from another copy (e.g. the live file before a move)
node test/compare-shots.mjs test/out/fancy-cards.live test/out/fancy-cards
                       compares two sets of screenshots pixel by pixel
npm run deploy         puts changed cards into HA (see below); -- --dry-run only shows what would change
```

The tests need Chromium for Playwright once: `npx playwright install chromium`.

## Deploying a card

Pushing to `main` deploys by itself (see Automatic deploys). By hand:

1. `npm test` and `npm run build`.
2. `npm run deploy` with `HA_TOKEN` set (PowerShell: `$env:HA_TOKEN = '...'`). It copies each card whose
   file changed to `H:\www\cards\`, points its resource at the new `/local/cards/<card>.js?v=<version>`
   (the version changes with the file, so browsers fetch the new one), and checks that HA serves it.
   Cards that didn't change are left alone. `npm run deploy -- overview-panel` deploys one card.
3. Hard refresh the dashboard (Ctrl+Shift+R; in the phone app pull down or restart the app).
4. Commit in git and push to GitHub.

Without the script: copy `dist/<card>.js` to `H:\www\cards\` and set the card's resource address
(Settings > Dashboards > ⋮ > Resources) to the one the build printed.

### Automatic deploys

`.github/workflows/deploy.yml` runs on every push to `main` that touches the cards, tests or build:
`npm test`, `npm run build`, `npm run deploy`. If a test fails, nothing is deployed. It runs on a
self-hosted GitHub runner on the PC, because GitHub's own runners can't reach HA. The PC has to be on:
a push made while it is off waits for it up to a day (after that, use "Run workflow"). The Actions tab on GitHub shows each run, and
"Run workflow" there deploys by hand.

Setup, once:
1. In HA: your profile > Security > Long-lived access tokens > Create token.
2. On GitHub, repo Settings > Secrets and variables > Actions: add the secret `HA_TOKEN` with that
   token. Add the variable `HA_WWW` = `\\10.0.0.11\config\www\cards` (a Windows service can't see the
   `H:` drive).
3. Repo Settings > Actions > Runners > New self-hosted runner > Windows: run the commands it shows
   in `C:\actions-runner` (PowerShell as administrator) and say yes to running it as a service.
4. The service must log on as your own Windows account, not Network Service (which can't run npm,
   use the Playwright browser in your profile or log in to the Samba share): `services.msc` > GitHub
   Actions Runner > Log On > This account > `.\User` and your password, then restart it. Don't also
   start `run.cmd`: two copies of the runner block each other.

The token can do anything in HA, and so can any code the runner runs: keep the repo private and the
runner on this repo only.

## History and undo

The project is a git repository: every change is a commit, so any version can be compared or restored.
Old folders from before the project setup are kept on disk but not in git:
`backup\` (dated snapshots, including each card's last hand-edited file), `readable\` and `source\`
(now empty) and `_to_delete\` (safe to delete).

To undo a deployed change: put the previous build (or the file from `backup\`) in `H:\www\cards`
and point the resource at it with a new `?v=`.
