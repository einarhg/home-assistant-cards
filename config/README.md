# Home profiles

Each build targets one Home Assistant installation. Choose a starting profile.

| Profile | Includes |
|---|---|
| [Studio](studio/) | One light, a thermostat, temperature and humidity sensors, and a reading script |
| [Example](example/) | Nine fictional rooms and the full set of integrations |

## Setup

1. Copy the chosen directory to `config/local/`. Git ignores private profiles, so back up your copy separately.
2. Edit the [profile files](#files). Keep room IDs consistent across files.
3. Run `npm test` from the repository root, then follow the [installation guide](../README.md#first-installation).
   For updates, see [deployment](../README.md#deployment).

The build selects `config/local/` when it contains `home.json`. Otherwise it uses the example.
To select another directory such as `config/cabin/`, set `CARDS_HOME=cabin`
(PowerShell `$env:CARDS_HOME = 'cabin'`). Rebuild after switching or editing profiles.
Individual Lovelace settings override profile defaults.

**Privacy** — Profile data and SVG artwork appear in public browser modules. Keep secrets
out of these files. Store the deployment token only in the `HA_TOKEN` environment variable.
Snapshot tests use fictional data.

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

## Files

The build rejects unknown fields in fixed objects, including rooms and devices.
Dictionaries such as room IDs and labels accept custom keys.

- [home.json](example/home.json) defines version 1, `time_zone`, `mainRoom` for the wall panel, the optional
  `outside` room, and `roomOrder` for room tiles, light groups and thermostat dials.
  Each room in this order needs a light. `history` references room IDs, so replacing the
  sensor in one place also changes the chart. `split` lists light names to leave ungrouped.
  `actions` contains the single-tap script buttons for Overview.
  `panelPaths` sets the navigation links across the dashboards. Use the keys `map`, `overview`, `lights`, `climate`,
  `media` and `wall` with dashboard paths such as `/demo-home/lights`. Omit unused links
  or override the set on Home Map using its `panel_paths` card option.
  Optional `plex` sets the Media page player when the first configured TV is playing Plex.
  `scenes`, `hvac_modes` and `cleanup_area` customize the wall panel. Home Map also lists
  matching `scenes` first for each room, followed by the remaining scenes in entity ID order.
  `vacuum_path` is the link to the robot page.
  `labels` supplies button and sensor labels. `hotTubWatts` is the heating threshold.
- [rooms.json](example/rooms.json) maps stable IDs to a name, icon and HA entities. Use `light` for the light
  or group, `extra` for additional lights, `scenes` for the scene prefix without `scene.`,
  `temp` and `humidity` for sensors, `climate` for a thermostat and `presence` for a list
  of occupancy sensors. Room order is independent of dashboard order.
- [devices.json](example/devices.json) maps shared roles to entity IDs. Remove optional devices you do not use.
  The `features` object in `home.json` overrides the defaults inferred from the devices.
  When starting from the full example, remove its explicit flags or set unused features to
  false. Skip dedicated pages and standalone cards for hardware you don't have.
- [floorplan.json](example/floorplan.json) sets the drawing coordinates and interactive layers described below.
- [floorplan.svg](example/floorplan.svg) contains trusted inline vector artwork. Use a plain SVG for furniture
  or named groups like the example for dynamic layers. Use the same coordinates as the plan.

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

## Integration support

Standard HA entities handle light, climate, weather and media transport. Set `music_library`
to `music_assistant` for library browsing and queue transfer. Otherwise the library action
opens HA's player details. The washer uses Home Connect operation codes, selects, buttons
and optional entry reload. The vacuum supports HA start, pause and return, optional Xiaomi
settings and maintenance, and an optional `roomCommand` service with a `{room}` value in its
data. Its map room numbers live in `floorplan.json`. Omit room mappings when unsupported.
For other appliances, use HA template entities and scripts to present equivalent states and
commands. The project does not install integrations, helpers, automations or dashboards.
