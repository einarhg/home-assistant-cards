# Home Assistant custom cards

The Home Map is the screen for a computer, a wall tablet or a phone: your floor plan, with tabs for Lights, Climate,
Media and Chores. The living room panel is for a small landscape touch screen in the room itself, without tabs.
Five dashboard panels and eight standalone cards share one profile for your floor plan,
rooms and devices.

## Quick start

Use Node.js 24. From the repository root, install dependencies and test the fictional example.

```sh
npm ci
npx playwright install chromium
npm test
```

[Create your home profile](config/README.md), then run `npm test` again to build your cards
in `dist/`. Tests send no commands to Home Assistant.

**Privacy** — Home Assistant serves files in `www/` without authentication. Compiled cards
include entity IDs and floor plan artwork. Keep secrets out of profiles.

## First installation

1. Copy `dist/chunks/` and the six `dist/*.js` files into a dedicated `www/cards/` directory.
2. Register each entry in `dist/versions.json` as a JavaScript module in Home Assistant.
   Use the full URL including `?v=`. The modules import shared chunks automatically.
3. Add cards to your dashboard by type. For example, use `type: custom:floorplan-panel-card`
   for the map.

## Cards

| Card | Module | Lovelace type |
|---|---|---|
| Home Map | `floorplan-panel.js` | `custom:floorplan-panel-card` |
| Overview | `overview-panel.js` | `custom:overview-panel-card` |
| Home health | `overview-panel.js` | `custom:home-health-card` |
| Room panel | `living-room-panel.js` | `custom:living-room-panel-card` |
| Lights | `lights-panel.js` | `custom:lights-panel-card` |
| Vacuum | `vacuum-panel.js` | `custom:vacuum-panel-card` |
| Fancy cards | `fancy-cards.js` | `custom:fancy-hero-card`, `custom:fancy-washer-card`, `custom:fancy-climate-card`, `custom:fancy-rooms-card`, `custom:fancy-vacuum-card`, `custom:fancy-music-card` |
| Heating by room and Movie night | `fancy-cards.js` | `custom:heating-history-card`, `custom:movie-night-card` |

The room panel supports `page: home` and `page: music`, each in its own view. See
[navigation](config/README.md#navigation) to customize the view paths.

### Controls

**Room panel** is laid out for a 667 × 375 landscape screen and scales with the space it gets. Nothing scrolls.
Hide Home Assistant's own header on the panel, or everything shrinks to make room for it.
Drag anywhere on the light tile to dim the room, or press the bulb to switch it. The row of lamps
opens the Lights page, with a bar for each lamp, the warmth of the lit ones, and every scene. The lamps
are the floor plan's fixtures in the room, plus any elsewhere whose lights are all in the room's light group.
The low tile shows humidity, or a one-row player while the speaker has something loaded. Put the Movie
night configuration under `movie` on the `page: home` card to add its button, and keep `fancy-cards.js`
registered. The washer appears in the header only while it runs or needs attention.

**Home health** groups unavailable entities by device. Add the card in a panel
view, then set `health_path` on Home Map and Overview to that view's path
(for example `/system-overview/health`). The map's existing warning button
shows the first four findings below any immediate alerts. Overview links to
the full list. Expand a row for troubleshooting and entity history.

Complete outages lasting 15 minutes, low batteries (20% or a low flag),
room temperature or humidity readings without a visible update for six hours,
and the latest completed automation runs with errors need attention. The
seven-day history check covers currently unavailable entities. Trace access
depends on permissions and Home Assistant's retained runs. Partial outages,
media integrations and disabled automations appear under Review. Washer
controls are listed under Power off only with an explicit off reading.
No check changes devices or enables automations.

Right-click any control that supports a long press to run the same action immediately.

**Heating by room** shows 24 hours of time-weighted hourly readings and the current
thermostat target. Tap a room to open its thermostat. The optional `rooms` array uses
`name`, `climate`, `temp`, `humidity` and `valve` (a valve opening sensor in percent).
History refreshes every five minutes. The target line uses the current setpoint for comparison.

**Movie night** displays live brightness for four to six groups. Configure `lights` with arrays of
entity IDs under `tv`, `floor`, `globe`, `lava` and optionally `hallway` and `kitchen`, plus a `script` entity and a `snapshot`
scene ID. Set `settings` to a persistent input_text helper (255 characters, no initial value)
to enable Edit presets. Save both writes one JSON object with `film` and `intermission`
maps of group names to percentages. The script reads these when a preset runs.
The script accepts a `preset` field. The default presets use 32/0/0/18/10/0 percent
for `film` and 18/58/34/22/35/50 for `intermission`, in the group order above. The first preset
captures the lights using `scene.create`. The `restore` preset applies and deletes that
temporary scene. Restarting HA or reloading scenes clears the snapshot. The script
and dashboard configuration live in Home Assistant and are separate from card deployment.

Set `movie.plex` to the TV's Plex media player and `movie.mode` to the session
input_select. Film starts Follow Plex. After three seconds paused, the automation
selects Intermission and resumes Film on playback. Manual Intermission or disabling
Follow Plex suspends the playback triggers. TV off restores the saved scene even
when following is disabled. An existing scene is required for automatic changes.
The Home Assistant script handles `follow` and `manual` for the switch and
`pause`, `resume` and `shutdown` for the automation. Playback controls only
send media commands. Opening the popup never activates lighting.
Home Map checks the first configured TV (or an explicit `movie.tv`) for active
Plex playback before showing the transport controls, progress and TV glow.
While Plex is playing or paused, its controls replace music on the map. Hold
the speaker to access music separately. Stopping or leaving Plex restores music.

**Home Map** has tabs in its top bar, or along the bottom edge on phones: Home, Lights, Climate, Media and Chores.
A tab shows when the profile has something for it. Tap **Home** to clear the selection. The open tab is in the
address (`#lights`), so Back returns to Home. Lights and Climate open on the room picked last.

- **Lights** is `lights-panel-card`. Tap a room to open it beside the list, drag its bar sideways to dim it, tap its
  icon to switch it. The small buttons switch one lamp each. It counts the same lamps as the plan.
- **Climate** is `heating-history-card` with the map's `heating` configuration. Select a room to inspect hourly
  averages and adjust the target. Tap the selected room again for thermostat details.
- **Media** has the music card and Movie night, which shows Plex and its controls while the configured TV plays it.
  The music card is the player, a button per speaker to move the music there, and the Music Assistant library.
  **Recent** lists playlists and albums in Music Assistant's order: played last, then added last. Tap a cover to
  play it, its name to see the songs. Radio shows once the library has stations. On narrow screens the library is
  one row to swipe, and on a phone Movie night comes first while a film plays.

Keep `lights-panel.js` and `fancy-cards.js` registered for these. Both cards also work on a dashboard of their own.

Home opens in Lighting. Use the layers icon at the bottom left of the plan to switch views.
With no room selected, the side panel shows media, weather, vacuum, Goodnight, All off and Downstairs.
Goodnight and Downstairs run the `goodnight` and `downstairs` scripts from the profile's `actions`.
Tap a room to see its controls, including **Vacuum this room** for mapped rooms. The first
two scenes are directly accessible. Tap the count to show more. The room power button
controls the mapped lights, and each dimmable fixture has its own brightness bar.
Put the Heating by room configuration under `heating` to open its popup from a room's climate card. Put the Movie night configuration under `movie`
and set `movie_pos: [x, y]` in plan coordinates to open the popup from the TV.
Keep `fancy-cards.js` registered. Set `movie_room` to the room ID to open the popup
from its label and room sheet too. Tap the floor to open the room controls.
Climate cards open Heating by room, with temperature and mode buttons still active.
A fixture at the TV coordinates retains a separate button. Neither shortcut changes the lights.
Temperature and Humidity tint rooms by their readings. Occupancy shows **Occupied**
when any sensor detects someone and **Clear** when all report clear. Rooms without a
sensor show just their name. **Unknown** means a reading is missing.
Switching views leaves devices alone. Tap rooms for controls in any view.

**Chores** uses the same plan to pick rooms for the vacuum. Tap rooms, choose how to clean and start: one command
takes all of them, and with nothing picked it cleans everywhere. Map rooms that share a robot room ID in
`floorplan.json` are picked together. The picks stay on the screen where they were made, and clear when the clean
ends. Settings, Dock and Upkeep open the matching part of `vacuum-panel-card`, so keep `vacuum-panel.js`
registered. The laundry room opens the washer. The vacuum's marker on Home opens Chores.

In Lighting, the vacuum marker follows the latest position. Its arrow shows
the reported heading or the direction of travel when no heading is available.
The dotted trail breaks at walls, dock stops and gaps of 30 seconds or more.
During a job, **Last seen** marks a position unchanged for at least 30 seconds.
The room highlight clears until a fresh reading arrives.

On compact phones, tap a room to adjust its lights.
Lighting keeps showing the light glow. Individual fixture buttons remain available below the plan.
Unfolded screens (600–939 CSS pixels wide, at least 560 high and at most 1.5 times as tall as wide)
keep the fixture buttons on the plan. Landscape puts the controls beside it when at least
750 pixels are available. Portrait keeps the header visible while the plan and controls scroll together.
Tall screens rotate the plan. Short and near-square screens keep it horizontal.
Lock the front door from the Entry room. To unlock it, tap the lock on the plan, or **More** in the Entry room, and
use Home Assistant's own dialog.

For consistent light controls, include the same fixtures in the plan and room groups.

- **Home Map** turns off mapped fixtures that report being on, with **All off** as well as from a room.
- **Lights** turns off groups and extra lights in `roomOrder`.
- **Overview** counts the plan's lamps and runs your configured scripts.

## Deployment

Keep `HA_TOKEN` in the environment. Set `HA_URL` and `HA_WWW` there too, or save the target
in your private profile’s `deploy.json`. Environment variables take precedence.

```json
{
  "url": "http://homeassistant.local:8123",
  "www": "/mnt/ha/www/cards"
}
```

| Command | Purpose |
|---|---|
| `npm run doctor` | Check the current build and profile against live entities, light coverage, dashboard paths and resource versions. Read-only. |
| `npm run deploy -- --dry-run` | Build and preview changes without publishing. |
| `npm run deploy` | Check Git status, run the full suite, verify served files and update existing resource URLs. |

Commit and push to `main` before deploying: the script refuses anything but GitHub's `main`. It also rejects
bundled demos.
`-- --force` bypasses only Git checks. Deployment removes obsolete chunks.
Keep the cards directory dedicated to this project and never edit deployed files by hand.

To omit Fancy cards, add `"fancy": false` to `deploy.json` and skip or remove its resource.
Existing registrations still receive updates. Tests cover all six modules.

Hard-refresh the dashboard or restart the app. Check the new `?v=` URLs, card rendering
and browser console. If deployment stops midway, check connectivity and rerun it to repair
incomplete updates. To roll back, revert the commit, push and deploy again.

## Development

`npm run build` compiles [card sources](src/cards/) into minified modules and shared,
content-hashed chunks. Use `npm run typecheck` to check browser and Node.js code independently.

### Tests

Run `npm test` before pushing. It checks types, runs unit, behavior and snapshot tests,
and mounts both the studio and selected profiles.

- `node --test 'test/unit/*.test.mts'` runs unit tests.
- `npm run test:behavior` builds fixtures and checks interactions in Chromium.
- After that build, `node test/run.mts overview-panel` checks one panel and its snapshots.

[Fixtures](test/fixtures/) define scenarios. The [runner](test/run.mts) records HTML,
service calls, notifications and changes after taps. Review **every** proposed snapshot
with `git diff --no-index -- <file> <file>.new` before running `npm run test:update`.
Confirm intentional updates with `git diff` and rerun `npm test`. When retiring a scenario,
remove its baseline and check [coverage minimums](test/coverage.mts).

GitHub runs the suite on pull requests and pushes to `main`. Failed comparisons remain
available for seven days. Deployment is manual.

### Code guide

Each card's `index` module registers its custom element. Most separate Home Assistant state in
`model`, HTML in `view`, CSS in `styles` and default entities in `config`. Code used by more than one
card belongs in `src/shared/`.

- Change household data in your private profile. See [config/README.md](config/README.md).
  The build validates it in `config/load.mts` and supplies it to the cards through `src/shared/profile.ts`.
  Use stable room IDs to join the plan and devices.
- For map state and redraw dependencies, start in `floorplan-panel/model.ts`. The renderer takes
  a model and returns the active lamps. Route taps in `actions.ts` and keep gestures with their controls.
- Add Overview sections in `overview-panel/layout.ts` and `sections.ts`. Small sections compare
  rendered HTML. If a section uses a custom key, cover each display dependency in a behavior test.
- Music hosts import `shared/music.ts`. Inside `shared/music/`, import individual modules directly
  to avoid circular dependencies. The map and Overview use the same `shared/laundry/` controller and
  view. The map's popup can run with the map bundle alone and its imported chunks.
- Use one `HistoryRequest` per independent history stream and a `ForecastFeed` for weather.
  Cancel requests and close subscriptions on reconfiguration and disconnect. A late response from
  a previous configuration must never update the new view.
