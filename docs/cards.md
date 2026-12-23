# The cards

What each card shows, how to use it, and the settings it takes on a dashboard. The home itself is described in the
[profile](../config/README.md), and what works with which device in [devices.md](devices.md).

- [Home Map](#home-map)
- [Overview](#overview)
- [Room panel](#room-panel)
- [Heating by room](#heating-by-room)
- [Movie night](#movie-night)
- [Home health](#home-health)
- [Small cards](#small-cards)

On every card, right-click a control that has a long press to run the same action at once.

## Home Map

`custom:floorplan-panel-card`

The tabs are in the top bar, or along the bottom edge on phones: Home, Lights, Climate, Media and Chores. A tab shows
when the profile has something for it. Tap **Home** to clear the selection. The open tab is in the address (`#lights`),
so Back returns to Home. Lights and Climate open on the room picked last.

| Setting on the dashboard | What it does |
|---|---|
| `heating` | The settings of [Heating by room](#heating-by-room), for the Climate tab and the climate pop-up |
| `movie` | The settings of [Movie night](#movie-night), for the Media tab and its pop-up |
| `movie_pos: [x, y]` | Where the TV is, in the plan's coordinates. Tap it to open Movie night. A lamp in the same place keeps its own button |
| `movie_room` | A room's ID. Its label and its sheet open Movie night too. Tap the floor for the room's controls |
| `health_path` | The page with [Home health](#home-health) |

Keep `lights-panel.js`, `fancy-cards.js` and `vacuum-panel.js` registered: the tabs and pop-ups use their cards. Those
cards also work on a dashboard of their own.

### Home

The plan opens in Lighting. The layers icon at the bottom left switches to Temperature, Humidity or Occupancy, which
changes no device.

With no room selected, the side panel shows media, weather, the vacuum, Goodnight, All off and Downstairs. Goodnight and
Downstairs run the scripts with the IDs `goodnight` and `downstairs` from the profile's `actions`.

Tap a room for its controls, in any view, including **Vacuum this room** for rooms the robot knows. The first two scenes
are there directly. Tap the count for the rest. The power button switches the room's lamps on the plan, and each lamp
that can be dimmed has its own bar. The climate card opens Heating by room, and its temperature and mode buttons still
work.

Temperature and Humidity colour the rooms by their readings. Occupancy shows **Occupied** when any sensor detects
someone and **Clear** when all of them report clear. A room without a sensor shows just its name. **Unknown** means that
a reading is missing.

Lock the front door from the room with the role `entry`. To unlock it, tap the lock on the plan or **More** in that room,
and use Home Assistant's own dialog.

While Plex plays or is paused on the first configured TV (or `movie.tv`), its controls and progress replace the music on
the map, and the TV glows. Hold the speaker to reach the music. Stopping or leaving Plex brings the music back.

### Lights, Climate and Media

- **Lights** is `lights-panel-card`. Tap a room to open it beside the list, drag its bar sideways to dim it, tap its
  icon to switch it. The small buttons switch one lamp each. It counts the same lamps as the plan.
- **Climate** is `heating-history-card`. Select a room to see its hourly averages and set the target. Tap the selected
  room again for the thermostat's details.
- **Media** has the music card and Movie night, which shows Plex and its controls while the TV plays it. The music card
  is the player, a button for each speaker to move the music there, and the Music Assistant library. **Recent** lists
  playlists and albums in Music Assistant's order: played last, then added last. Tap a cover to play it, its name to see
  the songs. Radio shows once the library has stations. On narrow screens the library is one row to swipe, and on a
  phone Movie night comes first while a film plays.

### Chores

The same plan picks rooms for the vacuum. Tap rooms, choose how to clean, and start: one command takes them all. With
nothing picked it cleans everywhere. Rooms that share a robot room number in `floorplan.json` are picked together. The
picks stay on the screen where they were made and clear when the clean ends. Settings, Dock and Upkeep open that part of
`vacuum-panel-card`. The laundry room opens the washer. The robot's marker on Home opens Chores.

### The robot on the plan

In Lighting, the marker follows the latest position. Its arrow shows the reported heading, or the direction of travel
when there is none. The dotted trail breaks at walls, stops at the dock, and gaps of 30 seconds or more. During a job,
**Last seen** marks a position that hasn't changed for at least 30 seconds, and the room's highlight clears until a new
reading arrives.

### Phones, folding screens and tablets

- On compact phones, tap a room to set its lights. The plan keeps showing the light, and buttons for the lamps are below
  it.
- Unfolded screens (600–939 CSS pixels wide, at least 560 high, at most 1.5 times as tall as wide) keep the lamp buttons
  on the plan. Landscape puts the controls beside it from 750 pixels. Portrait keeps the header visible while the plan
  and the controls scroll together.
- Tall screens turn the plan. Short and nearly square screens keep it lying down.

### Which lamps count

For consistent light controls, include the same lamps in the plan and in the rooms' groups.

- **Home Map** turns off the plan's lamps that are on, with **All off** as well as from a room.
- **Lights** turns off the groups and extra lights of the rooms in `roomOrder`.
- **Overview** counts the plan's lamps and runs your own scripts.

## Overview

`custom:overview-panel-card`

The home on one page, in sections: your scripts as buttons, thermostat dials, rooms, laundry, lock and doors, a chart of
temperatures, the vacuum, music, weather, and counts from Home health. A section shows when the profile has something for
it. The lock button locks the door with one tap. To unlock it, it opens Home Assistant's own dialog.

Set `health_path` to the page with [Home health](#home-health) to link to it.

## Room panel

`custom:living-room-panel-card`, for a small landscape touch screen in the room itself

It is laid out for 667 × 375 and scales with the space it gets. Nothing scrolls. Hide Home Assistant's own header on the
panel, or everything shrinks to make room for it. `page: home` and `page: music` each go in a view of their own. To
change where they are, see [navigation](../config/README.md#navigation).

Drag anywhere on the light tile to dim the room, or press the bulb to switch it. The row of lamps opens the Lights page,
with a bar for each lamp, the warmth of the lit ones, and every scene. The lamps are the plan's lamps in the room, plus
any elsewhere whose lights are all in the room's light group. The low tile shows humidity, or a one-row player while the
speaker has something loaded. The washer appears in the header only while it runs or needs attention. The robot's button
cleans this room, or everywhere when the robot can't clean a single room.

Put the [Movie night](#movie-night) settings under `movie` on the `page: home` card for its button, and keep
`fancy-cards.js` registered.

## Heating by room

`custom:heating-history-card`

24 hours of time-weighted hourly readings and the thermostat's current target, which is drawn for comparison. Tap a room
to open its thermostat. The history refreshes every five minutes.

`rooms` is optional: a list with `name`, `climate`, `temp`, `humidity` and `valve` (a sensor with the valve's opening in
percent).

## Movie night

`custom:movie-night-card`

Live brightness of four to six groups of lamps, buttons for the levels, and Plex. Opening it never changes the lights.

| Setting | What it is |
|---|---|
| `lights` | Lists of lights under `tv`, `floor`, `globe` and `lava`, and optionally `hallway` and `kitchen` |
| `script` | The script that sets the lights |
| `snapshot` | The ID of the temporary scene that remembers the lights as they were |
| `settings` | An `input_text` helper (255 characters, no initial value) that keeps your own levels. Turns on **Edit presets** |
| `plex` | The TV's Plex player |
| `mode` | An `input_select` helper with the state of the session: `Inactive`, `Film`, `Film · Plex`, `Intermission` or `Intermission · Plex` |
| `tv` | The TV, if it isn't the first one in the profile |

**What the script has to do.** It has one field, `preset`:

- `film` and `intermission` set the lights. The first of them saves the lights with `scene.create`. The levels come from
  the `settings` helper, one JSON object with `film` and `intermission`, each a list of group names and percentages.
  Without it they are 32/0/0/18/10/0 percent for `film` and 18/58/34/22/35/50 for `intermission`, in the order above.
- `restore` applies and deletes the saved scene. Restarting Home Assistant or reloading scenes clears it.
- `follow` and `manual` belong to the **Follow Plex** switch. `pause`, `resume` and `shutdown` come from the automation.

**Following Plex.** Film starts it. After three seconds of pause the automation selects Intermission, and goes back to
Film on playback. Choosing Intermission by hand, or turning Follow Plex off, stops that. Turning the TV off restores the
saved scene either way. The automation changes nothing unless a scene is saved. The playback buttons only send media
commands.

The script, helpers and automation live in Home Assistant and aren't deployed with the cards.

## Home health

`custom:home-health-card`

Lists what is offline, low on battery or silent, by device. Add the card in a panel view, then set `health_path` on Home
Map and Overview to that view's address, for example `/system-overview/health`. The map's warning button shows the first
four findings below any immediate alerts, and Overview links to the whole list. Expand a row for help and the entity's
history.

- **Needs attention:** complete outages of 15 minutes or more, low batteries (20% or a low flag), room temperature or
  humidity without a visible update for six hours, and automations whose latest completed run had an error. The history
  check covers seven days of the entities that are unavailable now. Traces depend on permissions and on how many runs
  Home Assistant keeps.
- **Review:** partial outages, media integrations and automations that are turned off.
- **Power off:** the washer's controls, only while its power is reported as off.

No check changes a device or turns on an automation.

## Small cards

All in `fancy-cards.js`, for use on any dashboard. They take their devices from the profile.

| Card | Shows |
|---|---|
| `custom:fancy-hero-card` | The sky, weather and a greeting, with lights, lock, washer and who is home. Tap the lock to lock the door |
| `custom:fancy-washer-card` | The washer, with its controls |
| `custom:fancy-climate-card` | Thermostat dials |
| `custom:fancy-rooms-card` | Room tiles with their lights |
| `custom:fancy-vacuum-card` | The robot vacuum: start, or stop and go home |
| `custom:fancy-music-card` | The player, with the music library |
