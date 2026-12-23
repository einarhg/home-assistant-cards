# How the code is organised

The code as it is today, how to add to it, and [what is still in the wrong place](#known-exceptions). The rules are in
[AGENTS.md](../AGENTS.md). The structure all this is moving to is in the [plan](any-home-plan.md#target-structure).

## From settings to screen

1. A home is described by the files in `config/<home>/`, its *profile*. See [config/README.md](../config/README.md).
2. `npm run build` checks the profile (`config/load.mts`) and builds it into the cards, in place of
   `src/shared/profile.ts`. Every home has its own build.
3. The files in `dist/` go to Home Assistant's `www/cards/`. A dashboard names a card by its element, such as
   `custom:floorplan-panel-card`.
4. A dashboard can override a card's settings. A few settings
   [exist only there](../config/README.md#what-lives-in-home-assistant-only).
5. The cards read Home Assistant's live states and call its actions. Some features also need a helper, script or
   automation in Home Assistant.

## Folders and imports

| Folder | Holds |
|---|---|
| `src/core/` | Reading Home Assistant's states and calling its actions, numbers, text, time. Knows no home and no brand |
| `src/home/` | The profile: what it may contain, and looking things up in it |
| `src/ui/` | The base card and what is drawn everywhere: dial, level bar, buttons, colours. Knows no device |
| `src/devices/<kind>/` | How a kind of device, a brand or an integration behaves |
| `src/features/<feature>/` | What people use in any home: lights, climate, cleaning, laundry, music, films, weather, health, the floor plan |
| `src/cards/<card>/` | The Lovelace cards: layout, taps, and which features are on the screen |
| `config/` | Profiles, and the code that checks them |
| `test/` | Fixtures, snapshots, and behaviour and unit tests |
| `*.mts` in the root | Building, checking and deploying |

A folder may import the ones above it in this table, never the ones below. Two kinds of device don't import each other,
two features don't, and two cards don't: a card puts them together. `test/structure.mts` checks this on every test run,
along with brand names in general code and files over 400 lines.

`src/home/profile.ts` is the only way to the profile. Code that needs a setting gets it from its caller, or from the
card's `config.ts`.

## Inside a card

| File | Does | Doesn't |
|---|---|---|
| `index.ts` | Registers the element with `defineCard`, ties the rest together | |
| `config.ts` | Turns the profile into the card's default settings. A dashboard's own settings win | Read states |
| `model.ts` | Turns states into what the card shows | Make HTML |
| `view.ts` | Turns the model into HTML | Call Home Assistant |
| `actions.ts` | Decides what a tap does | Draw |
| `styles.ts` | CSS | |
| `*-part.ts` (Home Map) | One part of the screen, with its own state, taps and drawing | Change another part's state. It asks that part, through `card` |

Cards extend `SectionCard` (parts that redraw on their own: Overview, Lights) or `BaseCard` (one signature, one
drawing), both in `src/ui/base-card.ts`. The Fancy cards are small: one file each. In the Home Map, start at
`model.ts` for what the map shows and when it redraws, and at `actions.ts` for where a tap goes.

What goes wrong most often:

- **The signature** must include every entity the card shows, with its attributes. A changed attribute counts even when
  the state stays the same. An entity that isn't in the signature freezes on the screen.
- **Missing isn't zero.** Use `isMissing` and `numberOf`, and show "–" or nothing.
- **Names from Home Assistant go through `esc`** before they go into HTML.
- **Say that something worked only when Home Assistant accepted it:** `card.report(card.call(…), 'Done')`.
- **Late answers.** Use one `HistoryRequest` per history stream and a `ForecastFeed` for weather. Cancel requests and
  close subscriptions when the settings change or the card leaves the page. An answer for the old settings must never
  reach the new view.
- **Overview sections** redraw when their HTML changes. If a section uses its own key, cover everything it shows with a
  behaviour test.
- **Unlocking** opens Home Assistant's own dialog (`canLock` in `ha.ts`). No card unlocks a door with a tap.
- **Music:** hosts import `features/music/music.ts`. Files inside `features/music/` import each other directly, to avoid circles.
- **The map and Overview share the laundry** controller and view in `features/laundry/`. The map's laundry pop-up needs no
  other card's file.

## It probably exists already

| You need to | Use |
|---|---|
| Read a state, number or attribute | `stateOf`, `numberOf`, `attrOf`, `isMissing` in `ha.ts` |
| Call an action and say how it went | `card.call`, `card.report`, `card.toast` in `base-card.ts` |
| Show the new value until Home Assistant confirms it | `Pending` |
| Ask for a second tap | `ConfirmTap` |
| React to a long press | `bindHold` |
| Set brightness, warmth or colour | `level-bar.ts` |
| Show and set a thermostat | `dial.ts`, `ThermostatTargets` |
| Know what a light can do, count or switch a room's lamps | `lights.ts` |
| Read a room's temperature and humidity | `roomReadings` in `house.ts` |
| Load history or a forecast | `HistoryRequest`, `ForecastFeed` |
| Show the time and date | `clock` in `time.ts` |
| Turn a code into words, or make text safe | `humanize`, `esc` in `text.ts` |
| Style a page, card, toast or button | `styles.ts`, `panel.ts`, `colors.ts` |

## How to add something

### A setting

1. Check that it is one: [rule 1](../AGENTS.md#1-decide-where-it-belongs).
2. Add it to `src/home/profile-schema.ts` as optional, and to `config/load.mts` any check it needs, such as a room
   that has to exist.
3. Read it in the card's `config.ts`. Without the setting, the card looks as it did before.
4. Set it in `config/example/`. Leave it out of `config/studio/`, which proves that it is optional.
5. Describe it in [config/README.md](../config/README.md), and test a right and a wrong value in
   `test/unit/profile.test.mts`.

### A button, section or tab

- **A script as a button:** `actions` in `home.json`. Overview shows them all, no code needed. The map only shows the
  ones with the IDs `goodnight` and `downstairs` today.
- **A section on Overview:** its place in `layout.ts`, what it depends on in `sections.ts`, its HTML in `view.ts`.
- **A tab on the Home Map:** `tabs-part.ts`, and a part for its screen.

Hide it when its device or setting is missing. Add a scenario with it and one without.

### A card

1. `src/cards/<name>/index.ts`, with `defineCard`.
2. Its name in the list in `build.mts`.
3. `test/fixtures/<name>.mts`, the smallest number of scenarios in `test/coverage.mts`, and its element in
   `test/profile.mts`.
4. The table in [README.md](../README.md#cards), and a section in [cards.md](cards.md).
5. After the first deployment, its resource in Home Assistant. `npm run deploy` only updates resources that exist.

### Something two cards need

Move it to `src/core/`, `src/ui/`, `src/devices/` and `src/features/` in a commit of its own, use it in both cards, and delete the copies. If a card's snapshot
changes because the shared version is slightly different, that is fine: say what changed.

## Known exceptions

These break the rules today. **The list only gets shorter.** Don't add to it, and don't build on what is in it. When you
fix one, remove it here in the same commit. "Phase" is the part of the [plan](any-home-plan.md#the-phases) that takes
care of it.

**Knowledge about a brand in general code** (phase 3)

| Where | What |
|---|---|
| `devices/vacuum/vacuum.ts`: `jobName`, `vacuumBusy`, `isReturning`, `MOP_PHASE` | Status words of one Xiaomi integration, and the helper that follows its mopping |
| `devices/vacuum/robot.ts`: `cleanMode`, `describeStatus`, `readRobot` | Xiaomi's clean mode setting, dock and cleaning progress, and device name |
| `features/cleaning/panel.ts`: `_resetPart`, the do-not-disturb switch | A Xiaomi action, and a switch found by its entity ID |
| `floorplan-panel/`: `vacuum.ts`, `robot-part.ts`, `map-part.ts`, `clean-part.ts` | Xiaomi's position format and angles, its status words again, and several rooms in one command |
| `devices/appliance/washer.ts`, `features/laundry/`, `config/load.mts` | Home Connect's codes, Siemens rules for temperature and spin, and five entities that every washer must have |
| `devices/light/scenes.ts` | Hue's scene names, order and icons. Scenes found by the start of their entity ID |
| `features/films/plex.ts`, `features/films/movie-card.ts` | Plex, on a TV that reports "Plex" as its source |
| `features/music/browser.ts`, `features/music/model.ts`, `floorplan-panel/music-part.ts` | Music Assistant |
| `floorplan-panel/summary.ts`: `alerts` | Versatile Thermostat's attributes |
| `features/health/health.ts`: `pairedDevices`, `findings` | Which integrations show the same device twice, and which ones are media |

**One home in the code** (settings in phase 1, features in phase 4)

| Where | What |
|---|---|
| `features/films/movie-card.ts`, `features/films/cinema.ts` | Six fixed lamp groups, "Living room", mode names that end in " · Plex", and a drawing of one room |
| `home/entities.ts`, `floorplan-panel/rail.ts`, `floorplan-panel/actions.ts`, `config/load.mts` | Fixed places and labels for "Goodnight" and "Downstairs" |
| `living-room-panel/` | Named after a room and always shows `mainRoom`. A switch that is called and drawn as a scooter |
| `home/profile-schema.ts`: `devicesConfig`, and `roles` in `planConfig` | One lock, door, smoke sensor, person, washer, robot and hot tub, and one room for each role |
| `floorplan-panel/sheet.ts` | The hot tub under the heading "Outside" |
| `features/cleaning/view.ts`, `floorplan-panel/index.ts` | "Apartment" in a title and a description |

`test/structure-exceptions.json` lists the files that break a rule the tests can check.

**Structure** (phase 2)

| Where | What |
|---|---|
| `home/`: `entities`, `house`, `plan-rooms`. `devices/`: `vacuum/`, `appliance/washer`. `features/`: `music/model`, `floorplan/`, `lights/config`. `floorplan-panel/`: `config`, `map-part`, `styles`, `vacuum`. `overview-panel/config`, `living-room-panel/`: `config`, `model` | Read the profile while loading |
| `floorplan-panel/`: `header-part`, `media-part`, `popup-part`, `screens-part`. `living-room-panel/index.ts` | Show another file's card, which then has to be registered too |
| `fancy-cards/hero.ts`, `floorplan-panel/summary.ts`, `overview-panel/view.ts` | A copy each of the greeting |
| `fancy-cards/hero.ts`, `living-room-panel/model.ts`, `overview-panel/view.ts`, `floorplan-panel/clean-part.ts` | Their own words for the washer |
| `features/music/browser.ts`, `features/floorplan/lightmap.ts` | Longer than 400 lines |
| The washer's, robot's and humidity settings | [Several names for the same thing](any-home-plan.md#where-todays-files-and-settings-go) |

**Limits** (phases 5 and 6)

| Where | What |
|---|---|
| `ui/dial.ts`, `core/time.ts`, `devices/appliance/washer.ts`, `floorplan-panel/`: `header-part`, `layers`, `rail`, `summary`. `overview-panel/view.ts` | °C and a 24-hour clock |
| `config/load.mts`, `planConfig` | Walls are only horizontal or vertical, doors are hand-written paths, and there is one floor |
