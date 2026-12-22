# Plan: any home, set up by an LLM

**Status: proposed. Nothing here is built.** Written on 22 December 2026 for commit `7032c2c` and Home Assistant
2026.12. A phase starts when the owner asks for it. Mark a step as done here, in the commit that finishes it.

**The goal.** Someone gives an LLM a map of their home, a connection to their Home Assistant (HA) through
[ha-mcp](https://github.com/homeassistant-ai/ha-mcp), and answers to a standard list of questions. They end up with
working dashboards. Nobody changes `src/` on the way, with one exception: when the home has a device the project
doesn't know, the LLM says so and offers to write a module for it.

Two words used throughout. A home's *profile* is its settings: rooms, devices, floor plan and wishes. A *device
module* is the one place that knows how a brand or integration behaves.

- [Is the project ready for this?](#is-the-project-ready-for-this)
- [What a setup should look like](#what-a-setup-should-look-like)
- [Decisions for the owner](#decisions-for-the-owner)
- [Target structure](#target-structure)
- [The phases](#the-phases)
- [Questions to ask a new home](#questions-to-ask-a-new-home)
- [Risks](#risks)
- [Left out on purpose](#left-out-on-purpose)
- [Where today's files and settings go](#where-todays-files-and-settings-go)

## Is the project ready for this?

Not yet. The drawing is general: rooms, walls, windows, lamps and daylight are all data, parts of the screen disappear
when their device is missing, and a one-room home with none of the usual integrations works. Four things stand in the
way:

1. **Knowledge about brands is mixed into general code.** The robot vacuum code knows one Xiaomi integration, and the
   washer code knows Home Connect. Another brand would need changes in many files.
2. **Some features describe one home.** Movie night has six fixed lamp groups and a drawing of one living room. The map
   has fixed places for "Goodnight" and "Downstairs".
3. **A home's facts are spread out.** They sit in the profile, in dashboard settings, and in HA scripts and automations.
   The Movie night lamps are listed on every dashboard that shows them, and again in its script.
4. **Nothing helps with a setup.** There is no discovery, no guide from a map to a floor plan, no question list, no
   first install, and a mistake in the profile only gives "Invalid home profile field devices".

The tests can't show any of this. The full example home has exactly the rooms and brands that the code expects, so
everything passes.

It doesn't need writing again from scratch. The files that mix in a brand or one home's facts add up to about 5,100 of
13,400 lines and have to be split. The rest only needs to be handed the home instead of reading it itself. The snapshot
tests protect every step.

| Area | Works in any home today | Tied to one home or brand |
|---|---|---|
| Floor plan | Rooms, walls, windows, lamps, daylight and labels are data | One floor. Walls are only horizontal or vertical. Doors and furniture are hand-written SVG |
| Lights | Any light, by what it can do. Groups by their members | Scene names and icons are Hue's. Scenes are found by the start of their entity ID |
| Climate | Any thermostat | °C only, with a fixed colour scale. Warnings read Versatile Thermostat's attributes |
| Robot vacuum | Start, pause and return | Status words, dock jobs, part resets, map position and room numbers |
| Washer | – | Needs Home Connect's codes and buttons. Siemens rules for temperature and spin |
| Music | Any player: play, volume, seek | The library needs Music Assistant |
| Films | – | Six lamp groups, one drawing, and Plex on a TV that reports "Plex" as its source |
| Buttons | Any script, on Overview | Two fixed places on the map, and one switch with a scooter icon on the room panel |
| Several of one kind | – | One lock, door, smoke sensor, person, washer, robot and hot tub |
| Structure | Cards share most of their code | 18 files read the profile while loading. Cards borrow from each other. The same words are written up to four times |

[Known exceptions](architecture.md#known-exceptions) names every place.

## What a setup should look like

1. **The owner provides** a picture of the home with one known measurement, this repository on a computer with Node.js,
   ha-mcp connected to the home, and HA's `www` folder opened as a network share.
2. **The LLM reads HA**: areas, devices, entities, units, time zone. It changes nothing.
3. **It writes a draft profile and a device report.** For each device the report says: fully supported, the basics
   work, or no module.
4. **It asks the [questions](#questions-to-ask-a-new-home)** that HA couldn't answer, together, each with a suggested
   answer.
5. **It draws the floor plan** from the picture and shows it on top of the picture. The owner corrects it.
6. **It offers modules** for devices without one. The owner picks what to build now, later or not at all.
7. **It checks everything on the computer** and lists what it wants to create in HA: helpers, scripts, dashboards. It
   waits for a yes.
8. **It installs, checks the result in a browser,** and saves a list of everything it created, so it can be undone.

## Decisions for the owner

### 1. Where a home's settings live

Today they are built into the card files. The alternative is to keep them in HA, for example in a hidden dashboard's
configuration, and give every home the same card files.

| | A. Built into the files, copied to the share | B. Kept in Home Assistant |
|---|---|---|
| A setup needs | A computer with Node.js, this repository and the share | ha-mcp, and installing the card files once |
| Changing a setting | Edit, build, test, copy | Edit through ha-mcp, reload the page |
| Who can see the floor plan and entity IDs | Anyone who can reach HA's address, without logging in | Only people who can log in |
| Updating the cards | Every home builds for itself | Every home gets the same release |
| Work | None, it exists | Phase 9 |

**Recommended: A for the first other homes, B before strangers use the project.** Opening the share is acceptable when a
deployment needs it (decided on 22 December 2026), so A blocks nothing and phases 0 to 8 don't depend on B. Phase 2 hands
the home to the cards in one place, which makes the later switch small. The reason to switch at all is the third row: the
project is public and the file names are the same in every home, so the address of someone's floor plan can be guessed.

### 2. Who it is for

The repository is public but has no licence, so others may read it but not use it. **Recommended:** choose a licence
when you want others to use it (MIT is the usual choice), and until then aim at your own homes. The phases are the same
either way.

### 3. Where new device modules go

**Recommended:** into this repository, with made-up device names, after the owner says yes. A module kept in one home
has to be maintained there, and helps nobody else.

## Target structure

```
src/
  core/       Talking to Home Assistant, numbers, units, time. Knows no home and no brand.
  ui/         The base card and drawing parts: dial, level bar, pop-up, colours. Knows no device.
  home/       The profile: what it may contain, its checks, and looking things up in it.
  devices/    A folder per kind of device: what every module must offer, a general one, and one file per brand.
  features/   What people use in any home: lights, climate, cleaning, laundry, music, films, warnings, floor plan.
  cards/      The Lovelace cards: layout, taps, and which features are on the screen.
home-assistant/   Blueprints and helpers that features need on the HA side.
config/           Example homes, and the owner's private one.
docs/             How to change it, how to set it up, how to add a device.
```

Imports go one way, up the list: a folder may use the ones above it, never the ones below. Two features don't import
each other, a card puts them together. Two kinds of device don't import each other, and cards don't either.

**What a device module offers.** The robot vacuum is the first one:

```ts
// src/devices/vacuum/types.ts
export interface VacuumModule {
  id: string;                                              // 'xiaomi-miot'
  fits(device: DeviceFacts): 0 | 1 | 2 | 3;                // no, any vacuum, this integration, this very model
  find(device: DeviceFacts): Found<VacuumEntities>;        // which entity does what, and which are left over
  read(states: HassStates, robot: Robot): VacuumState;     // what it is doing, in the project's words
  can(states: HassStates, robot: Robot): VacuumAbility[];  // only these get a button
  act(ability: VacuumAbility, robot: Robot, rooms?: string[]): ServiceCall;
}

export interface VacuumState {
  activity: 'cleaning' | 'paused' | 'returning' | 'docked' | 'idle' | 'error' | 'offline';
  job?: 'vacuum' | 'mop' | 'both' | 'vacuum-then-mop' | 'mapping';
  dock?: 'charging' | 'washing' | 'drying' | 'emptying';
  battery?: number; squareMetres?: number; minutes?: number; progress?: number;
  position?: { x: number; y: number; heading?: number };   // heading in radians
  unknown?: string;                                        // a status word the module doesn't know, shown as it is
}
```

Cards see only the state and the abilities. The words on the screen come from the state, in one place, so every robot
reads the same. The general module uses Home Assistant's
[standard vacuum actions](https://contributors.home-assistant.io/core/entities/vacuum/), so any robot has the basics on
day one.

**What a profile looks like in version 2.** A made-up townhouse:

```jsonc
// rooms.json: name and sensors come from the HA area unless the profile says otherwise
{
  "kitchen": { "area": "kitchen", "icon": "mdi:stove", "light": "light.kitchen_all", "climate": "climate.kitchen" },
  "study": { "area": "study", "light": "light.study", "temperature": "sensor.study_desk_temperature" }
}
// devices.json: a list, so a home can have two of anything. The module finds the other entities,
// and the setup writes down what it found.
[
  { "id": "robot-down", "kind": "vacuum", "room": "kitchen", "entity": "vacuum.downstairs" },
  { "id": "robot-up", "kind": "vacuum", "room": "landing", "entity": "vacuum.upstairs" },
  { "id": "dishwasher", "kind": "appliance", "room": "kitchen", "entity": "sensor.dishwasher_state" }
]
// home.json, a part: any script can be a button on any screen
{
  "version": 2,
  "actions": [
    { "name": "Garage", "icon": "mdi:garage", "script": "script.garage_door",
      "confirm": true, "show": ["map", "room-panel"] }
  ]
}
```

## The phases

Every step is one or more commits on `main` that could be deployed as they are. There is no long-lived branch. Card
names and the file names in `www` stay, so today's dashboards keep working throughout.

| Phase | What it gives | Size | Needs |
|---|---|---|---|
| [0 Guard rails](#phase-0-guard-rails) | The structure can't slip while the rest happens | S | – |
| [1 One complete profile](#phase-1-one-complete-profile) | Every fact written once, errors that say what is wrong | M | 0 |
| [2 Layers](#phase-2-layers) | Features and cards that change on their own | L | 1 |
| [3 Device modules](#phase-3-device-modules) | A new brand is one new file | L | 2 |
| [4 Features for any home](#phase-4-features-for-any-home) | Films, buttons, room panels, and several of each device | M | 3 |
| [5 Units and time](#phase-5-units-and-time) | °F and 12-hour homes | S | 2 |
| [6 From a map to a floor plan](#phase-6-from-a-map-to-a-floor-plan) | Plans from a picture, and several floors | L | 2 |
| [7 The setup kit](#phase-7-the-setup-kit) | An LLM can do a setup | M | 4, 6 |
| [8 Proof](#phase-8-proof) | It has been shown to work | M | 5, 7 |
| [9 Settings inside Home Assistant](#phase-9-settings-inside-home-assistant) | A private floor plan, changes without building, installing from HA | M | 8, optional |

Sizes are estimates of changed lines: S up to 500, M up to 2,000, L more. Phases 5 and 6 fit anywhere after phase 2.
Good places to pause: after 3 (brands are easy to add), after 4 (nothing in the code describes one home) and after 8 (the
goal is met).

### Phase 0: Guard rails

The next phases move a lot of code. This makes mistakes visible and keeps the structure from slipping back.

1. **A structure test,** run first by `npm test`. It reads the imports of every file in `src/`, and fails when a card
   imports another card, shared code imports a card, or a brand's or a home's word turns up in a file that isn't on the
   exceptions list. The list is made from the [known exceptions](architecture.md#known-exceptions). An entry that is no
   longer needed also fails, so the list can only get shorter.
2. **A before-and-after check for the real home.** `npm run test:home` draws every card with the private profile and
   saved states, and compares with the last accepted drawing. Everything it saves stays in `config/local/`.
3. **An example home that is really different:** `config/townhouse`. Two floors, °F and a 12-hour clock, a robot with
   only the standard actions, a dishwasher and no washer, two thermostats, two TVs, lamps without Hue scenes, a garage
   door. What it can't do yet is written down as expected failures, and the later phases remove them.
4. **Tidying.** Remove the settings that nothing reads (`rippleOpen`, `devices.scooter`, `labels.doorAction`), the
   product name used as a device name in `test/fixtures/floorplan-panel.mts`, and comments in `lights-panel/index.ts`
   that mention old file and dashboard names.

**Done when** the structure test is itself tested with one example of each mistake, the check for the real home passes
twice without changes, and the townhouse's expected failures are listed.

### Phase 1: One complete profile

1. **Errors that name the field,** what it got and what it expected, all at once. For example:
   `rooms.kitchen.temp: expected an entity ID like sensor.kitchen_temperature, got "kitchen"`.
2. **A JSON Schema and a settings reference made from `profile-schema.ts`.** An LLM or an editor can check a file
   against it, and `npm test` fails when they are out of date.
3. **Bring in the settings that only exist in dashboards:** `movie`, `movie_pos`, `movie_room`, `heating` with `valve`,
   and the page links. A dashboard's own setting still wins.
4. **One name for each thing,** as [listed below](#where-todays-files-and-settings-go).
5. **Rooms point to HA areas.** Name, temperature and humidity come from the area unless the profile says otherwise.
6. **Devices become a list,** each with an ID, a kind, a room and a main entity. This replaces the single slots and
   `roles`.
7. **Any script can be a button on any screen.** This replaces the Goodnight, Downstairs and scooter places.
8. **Version 2, with a converter** (`npm run convert`) that keeps a copy of the old files.

**Done when** the private profile is converted and the check for the real home shows no difference, no fact is written
twice in the profile, and a mistake in any field gives an error that names it.

### Phase 2: Layers

1. **Move the files into the new folders,** one layer per commit, without changing what they do. Every snapshot stays
   the same.
2. **Hand the home to the code.** `src/home/` offers one object with the rooms, the devices of a kind, the buttons of a
   screen and the plan. A card gets it when it is created, and passes each part what it needs. Nothing reads the profile
   while loading any more.
3. **Turn what cards borrow from each other into features:** Movie night, heating history, the robot page, Home health.
   A pop-up then needs no other card's file.
4. **One copy of each piece of logic:** the greeting (three today), the washer's words (four), whether the robot is out
   (two).
5. **Split files that do several jobs,** starting with `music-library.ts`.

**Done when** only brand and one-home entries are left on the exceptions list, and one test page draws two different
homes side by side.

### Phase 3: Device modules

1. **The robot vacuum.** Write the contract above. Then a general module: start, pause, stop, return, find, suction, and
   rooms through [`vacuum.clean_area`](https://www.home-assistant.io/actions/vacuum.clean_area/) when the robot supports
   it. Move everything Xiaomi into its own module, with no change for the home that uses it.
2. **One test that every module must pass,** fed with recorded states of a real model with made-up names.
3. **Appliances:** washer, dryer, dishwasher. The general module gets running, finished, time left and "still full" from
   the sensors there are, or only from a power meter. Home Connect becomes a module, with its program and spin rules.
4. **The rest:** thermostat warnings, music library, film players, scenes (found by area, with Hue's order and icons as
   the default), and the duplicate devices that Home health groups.
5. **A device report:** `npm run devices` lists each device with its module, what works, what is missing, and which of
   its entities nothing uses.
6. **An empty module to copy,** and the final version of [devices.md](devices.md).

**Done when** the townhouse robot starts, pauses, returns and cleans chosen rooms with the general module, brand words
appear only in `src/devices/`, and adding a made-up brand touches only its own file, its recorded states and one line in
the list of modules.

### Phase 4: Features for any home

1. **Films:** any number of lamp groups, each with a name, an icon and its levels, and any player. Today's drawing
   becomes optional artwork in this home's profile. Other homes see level bars.
2. **A room panel for any room,** with a `room:` setting. The card keeps its name.
3. **Tabs, sections and their order from the profile.** A kind of device can bring its own section.
4. **Several of everything:** people, locks, doors, smoke sensors, curtains, robots, appliances.
5. **The robot button on the room panel** starts the robot by its entity, or cleans the panel's room if it can. This
   replaces `cleanup_area`, which sounds like the room to clean but picks the vacuums that *belong* to that area in HA. A
   home that puts the room to clean there gets a button that does nothing.
6. **One rule for risky taps** on every card: unlocking, opening a garage, stopping a wash. Today the map unlocks through
   HA's own dialog, while Overview and the greeting card unlock with one tap.
7. **The hot tub** becomes a heated device with a room and a power meter, instead of a fixed "Outside" block.

**Done when** the townhouse shows two of each, and nothing in `src/` names a room, script or habit of one home.

### Phase 5: Units and time

1. Temperatures, areas and times follow HA's own settings: °C or °F, m² or ft², 24 or 12 hours. Colours and limits are
   kept in one unit inside.
2. Each feature keeps its texts in one file. English only for now.

**Done when** the townhouse shows the right numbers in °F with the same colours, and `en-GB` is gone from `src/`.

### Phase 6: From a map to a floor plan

1. **Walls at any angle. Doors and windows as data:** place, width, hinge and side, instead of hand-written paths.
2. **Floors.** Rooms, walls and robot belong to a floor, and the map gets a switch.
3. **Furniture from a set of symbols** (bed, sofa, table, counter, toilet, shower, stairs…), placed by position, size and
   turn. An LLM places symbols far more reliably than it draws. Own artwork stays possible.
4. **A checker:** `npm run check-plan` reports rooms that overlap or leave gaps, doors that aren't in a wall, lamps and
   labels outside their room, and areas that differ from the numbers on the map.
5. **A preview without HA:** `npm run preview` draws the plan over the picture of the map, with a grid, and saves an
   image for the LLM and the owner to compare.
6. **Lining up the robot's map** from its dock and two known spots, instead of six hand-made numbers.
7. **`docs/floor-plan.md`:** the steps from a picture to a plan.

**Done when** a new LLM session gets only the picture of the townhouse and makes a plan the checker accepts, with every
room's area within 5% of the number on the map.

### Phase 7: The setup kit

1. **`docs/setup.md`:** the [setup above](#what-a-setup-should-look-like) as steps for an LLM, with a stop for the
   owner's yes before anything is written to HA.
2. **`npm run discover`** reads areas, devices, entities and units, over the same read-only connection as the doctor. It
   writes a draft profile, the device report and what it found, all private. Without a token, the LLM collects the same
   through ha-mcp.
3. **The questions below as a file,** with suggestions filled in from what was found.
4. **The HA side in `home-assistant/`:** blueprints and helpers for the features that need them (laundry waiting, light
   levels for films, following the player). They are created through ha-mcp and filled in from the profile, never by
   hand, so the lamps are listed once.
5. **A first install.** It creates `www/cards` on the share, copies the files and registers the resources. If HA had no
   `www` folder, it has to be restarted once. The LLM then makes the dashboards through ha-mcp, and saves the list of
   what it created.
6. **The doctor covers all of it:** missing helpers and entities, scripts that don't match the profile, devices without
   a module.

**Done when** the one-room example goes from nothing to a working dashboard on an empty test HA by following the guide.

### Phase 8: Proof

1. A test HA with made-up devices that match the townhouse, and a picture of its map.
2. A new LLM session gets the repository, the picture, ha-mcp and a person who answers questions. Every place where it
   gets stuck or changes `src/` is fixed in the guide, the checks or the code.
3. The same for the real home: build its profile again from its map, and compare with the hand-made one.

**Done when** two setups in a row work without changes to `src/`, apart from an offered device module.

### Phase 9: Settings inside Home Assistant

Do this before people you don't know use the project ([decision 1](#1-where-a-homes-settings-live)).

1. **Prove it first** on a test HA: a user who isn't an administrator can read the profile, HA's own editor keeps it
   intact, and the wall tablet shows the first drawing as fast as today.
2. **Cards read the profile from HA** and follow changes. The files stay, for tests and for building.
3. **One release for every home.** HA's Marketplace registers
   [one file per repository](https://contributors.home-assistant.io/marketplace/guides/dashboard/), so one file has to
   load the rest. Since HA 2026.12 a release can be
   [a ZIP that keeps its folders](https://contributors.home-assistant.io/blog/2026/11/24/dashboard-cards-zip-files/). It
   also needs a licence, `hacs.json` and pictures in the README.
4. **Move the real home over.**

**Done when** a home is set up and changed with ha-mcp alone, and its floor plan can't be opened without logging in.

## Questions to ask a new home

Read these from HA and only ask to confirm: rooms and floors (areas), sensors of a room, lights and their groups,
thermostats, devices with make, model and integration, scenes, people, time zone, units and language.

| | Question | Suggest |
|---|---|---|
| | **Home and screens** | |
| 1 | What are the rooms called? Is one missing, or not worth showing? | HA's areas |
| 2 | Which length on the map do you know in metres, and which way is north? | The map's scale |
| 3 | Where will you use it: phone, computer, a tablet on a wall? In which room, and what size? | Phone and computer |
| 4 | Which tabs and sections do you want, and what comes first? | Everything there are devices for |
| 5 | Which buttons should be one tap away, such as Goodnight or a garage door? | The scripts in HA |
| | **Rooms** | |
| 6 | Which light or group is "the light" of each room? | The area's group, else all its lights |
| 7 | Which lights should "All off" leave alone? | None |
| 8 | Which sensor counts where a room has several? | The area's own |
| 9 | Which temperature and humidity are normal for you? | 19–23 °C, 30–60% |
| | **Safety and warnings** | |
| 10 | What needs a second tap, or shouldn't be possible at all: unlocking, garage, heating? | Unlocking opens HA's own dialog |
| 11 | What should warn you, and after how long: open door, low battery, silent sensor? | Today's limits: 20%, 6 hours |
| 12 | Whose presence counts, and is there a guest mode? | Everyone in HA |
| | **Devices** | |
| 13 | Which rooms may the robot clean, and how does it usually clean? | All mapped rooms, vacuum only |
| 14 | Do you want "finished" and "still full" for washer, dryer, dishwasher? What shows it was emptied? | Yes, the door sensor |
| 15 | Which speaker belongs to each room, and which is the main one? | The area's player |
| 16 | Should lights change for films? Which ones, how bright, and in the break? | No |
| | **Permission** | |
| 17 | May I create helpers, scripts, automations and dashboards in HA? | Yes, after showing the list |
| 18 | These devices have no module: build one now, later, or keep the basics? May it go into the public project? | Basics now |

## Risks

| Risk | What keeps it small |
|---|---|
| The dashboards in use break | The before-and-after check for the real home, small commits, and going back one commit |
| Much moving, little to show | Every phase ends in something useful, and can be the last one |
| Settings for everything | A setting needs two real values ([rule 1](../AGENTS.md#1-decide-where-it-belongs)) |
| The LLM reads the map wrong | The checker, the preview on top of the picture, and the owner's eyes |
| A module written without the device at hand | Recorded states, reading before acting, and trying each command once with the owner's yes |
| Several sessions change the same files | One session per phase on the files it moves |

## Left out on purpose

- Translations. The texts are gathered in phase 5, so they can be added.
- Several homes in one dashboard, and a visual editor for the profile.
- An HA integration in Python that keeps the settings and does the work of the helpers. It would be a second language and
  a second thing to install. Think again if the HA side outgrows blueprints.
- Installing with ha-mcp's file tools. They are an
  [opt-in beta](https://github.com/homeassistant-ai/ha-mcp/blob/master/docs/beta.md), and the card files are too large to
  pass through an LLM.

## Where today's files and settings go

| Files today | Go to |
|---|---|
| `shared/`: `ha`, `history`, `pending`, `num`, `text`, `time` | `core/` |
| `shared/`: `base-card`, `press`, `hold`, `confirm-tap`, `colors`, `styles`, `panel`, `sky`, and the drawing in `dial` and `level-bar` | `ui/` |
| `shared/`: `profile*`, `house`, `entities`, `plan-rooms`, and the checks in `config/load.mts` | `home/` |
| `shared/vacuum`, `shared/robot`, `floorplan-panel/vacuum` | `devices/vacuum/`, the drawing to `features/cleaning/` |
| `shared/washer`, `shared/laundry/` | `devices/appliance/` and `features/laundry/` |
| `shared/plex`, `shared/music-library`, `shared/music/` | `devices/player/`, `features/music/` and `features/films/` |
| `shared/lights`, `shared/scenes`, and what `level-bar` knows about lights | `devices/light/`, with Hue's scenes in its own module, and `features/lights/` |
| `shared/weather`, `shared/outside` | `features/weather/` |
| `shared/health`, `overview-panel/health-card` | `features/health/` |
| `fancy-cards/movie`, `fancy-cards/cinema` | `features/films/`, the drawing to the home's profile |
| `fancy-cards/heating`, and what `dial` knows about thermostats | `features/climate/` and `devices/climate/` |
| `floorplan-panel/`: `lightmap`, `geometry`, `plan`, `layers`, `moon`, `shower`, `glow-part` | `features/floorplan/` |
| `floorplan-panel/summary` | `features/warnings/`, the thermostat part to `devices/climate/` |

| Settings today | In version 2 |
|---|---|
| `devices.washer`, `devices.laundry`, `roles.laundry` | A device of kind `appliance` with a room |
| `devices.vacuum`, `floorplan.vacuum` | A device of kind `vacuum`. Its place on the map is stored under its ID |
| `lock`, `door`, `smoke`, `person`, `tv`, `curtains`, `hot_tub`, and `roles` | Devices with a kind and a room |
| `actions` with the IDs `goodnight` and `downstairs`, their `labels`, `wall_switch` | `actions` with `show`, `confirm` and `message` |
| A room's `scenes` prefix, `home.scenes`, `split` | Scenes found by area, with favourites per room |
| Dashboard: `movie`, `movie_pos`, `movie_room` | Light levels for films, with a room and a TV |
| Dashboard: `heating` | The rooms, which get `valve` |
| Dashboard: `health_path`, and `wallPaths`, `vacuum_path` | `screens` |
| `hotTubWatts`, `cleanup_area` | Settings of that device |
| Washer power: `powerSwitch`, `power`, `power_switch`, `power_state`, `power_sensor` | `power_switch` and `power_sensor` |
| Time left: `remaining`, `washer_left`, `washer_remaining` | `time_left` |
| Robot status: `status`, `vacuum_status` | `status` |
| Readings of a room: `temp`, `humidity`, `hum` | `temperature` and `humidity` |
