# Home profiles

A profile describes one home: its rooms, devices, floor plan and wishes. Each build is for one Home Assistant
installation.

**What belongs here:** what is only true in this home. What a brand's status words mean belongs in the code, because it
is the same in every home with that device. See [the rule](../AGENTS.md#1-decide-where-it-belongs).

- [Setup](#setup)
- [Files](#files)
- [Devices](#devices)
- [Floor plan](#floor-plan)
- [Navigation](#navigation)
- [What lives in Home Assistant only](#what-lives-in-home-assistant-only)

## Setup

| Start from | Includes |
|---|---|
| [Studio](studio/) | One light, a thermostat, temperature and humidity sensors, and a reading script |
| [Example](example/) | Nine fictional rooms and the full set of integrations |

1. Copy the chosen directory to `config/local/`. Git ignores private profiles, so back up your copy separately.
2. Edit the [profile files](#files). Keep room IDs consistent across files.
3. Run `npm test` from the repository root, then follow the [installation guide](../README.md#first-installation).
   For updates, see [deployment](../docs/development.md#deployment).

The build selects `config/local/` when it contains `home.json`. Otherwise it uses the example.
To select another directory such as `config/cabin/`, set `CARDS_HOME=cabin`
(PowerShell `$env:CARDS_HOME = 'cabin'`). Rebuild after switching or editing profiles.
A card's own settings on a dashboard win over the profile.

**Privacy.** Your settings and the drawing end up in files that anyone who can reach your Home Assistant can open
without logging in. Keep secrets out. Store the deployment token only in the `HA_TOKEN` environment
variable. The snapshot tests use fictional data.

## Files

The build refuses unknown fields in fixed objects, including rooms and devices.
Dictionaries such as room IDs and labels accept custom keys.

- [home.json](example/home.json) defines version 1, `time_zone`, `mainRoom` for the room panel, the optional
  `outside` room, and `roomOrder` for room tiles, light groups and thermostat dials.
  Each room in this order needs a light. `history` references room IDs, so replacing the
  sensor in one place also changes the chart. `split` lists light names to leave ungrouped.
  `actions` contains the single-tap script buttons for Overview. The Home Map shows the ones with the IDs
  `goodnight` and `downstairs`.
  Optional `plex` sets the player on the room panel's music page when the first configured TV is playing Plex.
  `scenes`, `hvac_modes` and `cleanup_area` customize the room panel. Home Map also lists
  matching `scenes` first for each room, followed by the remaining scenes in entity ID order.
  Leave `cleanup_area` out, and the room panel starts the robot directly. It is not the room to clean: the panel starts
  the vacuums that belong to that area in Home Assistant.
  `vacuum_path` is the link to the robot page.
  `labels` supplies button and sensor labels. `hotTubWatts` is the heating threshold.
- [rooms.json](example/rooms.json) maps stable IDs to a name, icon and HA entities. Use `light` for the light
  or group, `extra` for additional lights, `scenes` for the scene prefix without `scene.`,
  `temp` and `humidity` for sensors, `climate` for a thermostat and `presence` for a list
  of occupancy sensors. Room order is independent of dashboard order.
- [devices.json](example/devices.json) maps shared roles to entity IDs, [described below](#devices). Remove optional
  devices you do not use. The `features` object in `home.json` overrides the defaults inferred from the devices.
  When starting from the full example, remove its explicit flags or set unused features to
  false. Skip dedicated pages and standalone cards for hardware you don't have.
- [floorplan.json](example/floorplan.json) sets the drawing coordinates and interactive layers, [described
  below](#floor-plan).
- [floorplan.svg](example/floorplan.svg) contains trusted inline vector artwork. Use a plain SVG for furniture
  or named groups like the example for dynamic layers. Use the same coordinates as the plan.

## Devices

[docs/devices.md](../docs/devices.md) says which devices work and what to do about others. The settings:

- **Music.** Set `music_library` to `music_assistant` to browse the library and move the music. Otherwise the library
  button opens the player's details in Home Assistant. Optional `speakers` gives players short names for the buttons that
  move the music: `{ "media_player.kitchen": "Kitchen" }`.
- **Washer.** Its entities follow Home Connect: an operation code, selects for the program, temperature and spin, and
  buttons. `powerSwitch`, `program`, `start`, `pause` and `abort` are required. `entry` is the integration's config entry,
  which is reloaded to refresh the options.
- **Robot vacuum.** Start, pause and return work with any robot. The settings, dock jobs, parts and status words are
  Xiaomi's. `roomCommand` is an action that cleans a room, with `{room}` in its data where the robot's room number goes.
  The room numbers are in `floorplan.json`. Leave both out if the robot can't clean single rooms.
- **`wall_switch`.** One switch on the room panel. It is drawn as a scooter.

For other appliances, Home Assistant's template entities and scripts can present the same states and commands. The
project doesn't install integrations, helpers, automations or dashboards.

## Floor plan

`view` gives the origin and dimensions. `north` is clockwise degrees from the top of the plan
to true north. `unitsPerMetre` scales daylight reach. `cell` sets the lighting grid resolution.
Use `M x y`, `H x` and `V y` in the wall paths. `outer` and `inner` block light, `windows`
admit daylight and `rail` describes an outdoor edge. Leave openings at doors.

### Rooms and fixtures

Each entry in `rooms` needs a polygon `poly` and label position `chip`. Optional `chipP`
moves the label in portrait. `radiator` is a line `[x1, y1, x2, y2]`. Use `outdoor` for
open sky and `no_daylight` for windowless rooms. `open` joins clipping regions.
Set `climateColorFrom` to another room ID to borrow its Temperature and Humidity
colours. The room keeps its own readings and occupancy.
`fixtures` have a name, icon, entity IDs, x, y and glow radius `r`. `string` draws an optional
light string. Set `r` to zero to omit the glow. The card matches multi-bulb groups by membership.

### Devices and overlays

`roles` attaches entry, curtains, shower, laundry, precipitation and hot tub behavior to rooms.
`badges` places icons. `doors` describes leaf and arc paths, `frontDoor` identifies the contact.
Each curtain is `[x, y, dx, dy]` in device order. `precipitation` is `[left, top, width, height]`.
The optional vacuum transform `[a,b,c,d,e,f]` maps `(x, y)` to `(ax + by + c, dx + ey + f)`.
`dock` is in plan coordinates and `dockRadius` is in robot coordinates.

Set `devices.json`'s `vacuum.position` to a position sensor. Home Map accepts
`x` and `y` attributes, a JSON state with those fields, or Xiaomi MIoT's
`{"position":{"x":250,"y":-400,"yaw":1571}}` format. The optional `yaw` is in
milliradians. Use the same coordinate system for the charger and the robot.
The card follows Home Assistant updates immediately. To get faster local
readings, expose `vacuum_position` as a separate sensor in the integration
and set its polling interval there. The Vacuum panel's map image is independent.

### SVG layers

For layered SVG, start each outer `<g data-layer="…">` on a separate line. Available layers are
`defs`, `furniture`, `tv`, `tub` and `shower`. The map toggles `path.tv`, `#tvl`, `#tub`,
`#steam` and `#shsteam .steam`. Do not include executable content or external references.

## Navigation

The room panel links to `home` and `music` on the same dashboard by default. Its Lights and
Movie night pages open inside the card and need no view.
For custom paths, add a `wallPaths` entry to `home.json`.

```json
{
  "wallPaths": {
    "home": "/wall/main",
    "music": "/wall/audio"
  }
}
```

## What lives in Home Assistant only

A profile isn't the whole story yet. These parts have to be made by hand in Home Assistant, and changed there too when
the home changes.

| What | Needed for | What it has to do |
|---|---|---|
| Settings of a card on a dashboard: `movie`, `movie_pos`, `movie_room`, `heating`, `health_path`, `page` | Movie night, Heating by room, the link to Home health, the room panel's two pages | See [the cards](../docs/cards.md). Every dashboard has its own copy, so change them all |
| The script, helpers and automation for Movie night | Movie night | See [Movie night](../docs/cards.md#movie-night). The script names the same lamps as the card's settings: change both |
| An `input_boolean` for waiting laundry (`laundry` in `devices.json`), and an automation | "Laundry waiting" and "Mark emptied" | Turns on when the washer finishes, and off when its door opens or a new wash starts. The cards only turn it off |
| An `input_boolean` for mopping (`mopPhase` of the vacuum), and an automation | "Mopping" during a job that vacuums first | Turns on at the first mop wash in the middle of a job, and off when the robot is back at the dock |
| Sensors for the robot's position, its room and its dock | The robot on the Home Map | Come from the robot's integration, or from one that reads its map |
| The scripts in `actions` | The buttons | Anything. The cards only start them |
