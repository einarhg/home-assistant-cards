# Set up a home

Use Node 24. Each home has its own directory. A fresh checkout builds [example](example/),
a fictional nine-room plan with a full set of integrations. [studio](studio/) is a smaller
starting point with one light, a thermostat, temperature, humidity and a reading script.

The build rejects unknown fields on fixed configuration objects, including nested devices and
rooms. Dictionaries such as room IDs and labels still accept custom keys. Keep notes and secrets
outside the profile data. Dictionary values, service payloads and SVG artwork can appear in the
public browser bundle.

1. Copy either directory to `config/local/`. Keep the copy private. All profile directories
   except `example` and `studio` are ignored by Git. Back up the files separately.
2. Edit the files below, then run `npm test`. The command runs the example snapshots and
   browser checks, mounts the studio, and finally builds and mounts the selected home.
   Only this last build goes into `dist/`. No test sends commands to Home Assistant.
3. Install the resources as described in the [README](../README.md). Add cards to your
   Lovelace views by type. The room panel has two views, with `page: home` and `page: music`.
   Navigation defaults to `home` and `music` under the same dashboard. To override them,
   set `wallPaths` to `{"home":"/wall/main","music":"/wall/audio"}` in `home.json`.
4. For subsequent deployments, set `HA_TOKEN` in the environment. Set `HA_URL` and `HA_WWW`
   or add a private `deploy.json` with `{"url":"http://homeassistant.local:8123","www":"/mnt/ha/www/cards"}`.
   Environment variables take precedence. Use `npm run deploy -- --dry-run` to check the
   target and `npm run deploy` to publish. The script refuses to publish the bundled demos.

By default `config/local/home.json` selects the local profile. To switch to another directory
such as `config/cabin`, set `CARDS_HOME=cabin` in the shell. In PowerShell use
`$env:CARDS_HOME = 'cabin'`. Run the build again after editing or switching. One build serves
one HA installation. Lovelace overrides on individual cards still take precedence.

**Privacy.** Treat the JSON and SVG as trusted, public-facing data. The build embeds them in
the browser modules, which Home Assistant can serve without authentication. Never add secrets.
`deploy.json` is read only by the deployment script. Never put the token in that file.
The tests use a separate fictional profile so snapshot updates do not capture your home.

## Files

- **home.json** defines version 1, `time_zone`, `mainRoom` for the wall panel, the optional
  `outside` room, and `roomOrder` for room tiles, light groups and thermostat dials.
  Each room in this order needs a light. `history` references room IDs, so replacing the
  sensor in one place also changes the chart. `split` lists light names to leave ungrouped.
  `actions` contains single-tap script buttons. Give an action the stable ID `goodnight` or
  `downstairs` to put it on the map. Omit it to remove the button. `scenes`, `hvac_modes`
  and `cleanup_area` customize the wall panel. `vacuum_path` is the link to the robot page.
  `labels` supplies button and sensor labels. `hotTubWatts` is the heating threshold.
- **rooms.json** maps stable IDs to a name, icon and HA entities. Use `light` for the light
  or group, `extra` for additional lights, `scenes` for the scene prefix without `scene.`,
  `temp` and `humidity` for sensors, `climate` for a thermostat and `presence` for a list
  of occupancy sensors. Room map order is independent of the dashboard order.
- **devices.json** maps shared roles to entity IDs. Remove optional devices you do not use.
  The `features` object in `home.json` overrides the defaults inferred from the devices.
  When starting from the full example, remove its explicit flags or set unused features to
  false. Skip dedicated pages and standalone cards for hardware you don't have.
- **floorplan.json** sets the drawing coordinates and interactive layers described below.
- **floorplan.svg** contains trusted inline vector artwork. Use a plain SVG for furniture
  or named groups like the example for dynamic layers. Use the same coordinates as the plan.

## Floor plan

`view` gives the origin and dimensions. `north` is clockwise degrees from the top of the plan
to true north. `unitsPerMetre` scales daylight reach. `cell` sets the lighting grid resolution.
Use `M x y`, `H x` and `V y` in the wall paths. `outer` and `inner` block light, `windows`
admit daylight and `rail` describes an outdoor edge. Leave openings at doors.

Each entry in `rooms` needs a polygon `poly` and label position `chip`. Optional `chipP`
moves the label in portrait. `radiator` is a line [x1, y1, x2, y2]. Use `outdoor` for
open sky and `no_daylight` for windowless rooms. `open` joins clipping regions.
`fixtures` have a name, icon, entity IDs, x, y and glow radius `r`. `string` draws an optional
light string. Set `r` to zero to omit the glow. The card matches multi-bulb groups by membership.

`roles` attaches entry, curtains, shower, laundry, precipitation and hot tub behavior to rooms.
`badges` places icons. `doors` describes leaf and arc paths, `frontDoor` identifies the contact.
Each curtain is [x, y, dx, dy] in device order. `precipitation` is [left, top, width, height].
The optional vacuum transform [a,b,c,d,e,f] maps (x,y) to (ax+by+c, dx+ey+f).
`dock` is in plan coordinates and `dockRadius` is in robot coordinates.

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
