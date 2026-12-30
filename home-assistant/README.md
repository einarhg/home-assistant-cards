# What lives in Home Assistant

Install only the blueprints needed for the features you choose. Scripts and automations run in Home Assistant
even when every dashboard is closed. Keep helper IDs and blueprint inputs consistent with [the settings](../docs/settings.md).

Use **Settings → Automations → Blueprints → Import** with the file URL from the installed release, or follow the
[LLM setup workflow](../docs/setup.md#6-install). Importing a blueprint gives you a template.
Create the corresponding script or automation, fill in its inputs and verify it on `/home-cards`.

| Blueprint | Makes | For |
|---|---|---|
| [film-lights.yaml](film-lights.yaml) | A script | The menu for films: `films.script` |
| [film-start.yaml](film-start.yaml) | A script | Starts what is picked from the menu, also when the screen goes dark: `films.start_script` |
| [film-follow.yaml](film-follow.yaml) | An automation | Lights that follow the film: up in a pause, down when it goes on, restored when the TV goes off |
| [appliance-waiting.yaml](appliance-waiting.yaml) | An automation | "Laundry waiting" for an appliance that says what it does: `waiting` |
| [appliance-waiting-power.yaml](appliance-waiting-power.yaml) | An automation | The same for an appliance on a plug that measures power |
| [settings-lock.yaml](settings-lock.yaml) | A script | Coordinate settings saves from several browsers and the CLI |
| [wake-up.yaml](wake-up.yaml) | An automation | The wake-up alarm of a room: `alarm` |
| [hot-tub-record.yaml](hot-tub-record.yaml) | An automation | [What a hot tub is doing](#what-a-hot-tub-is-doing), and what it was doing, for good: `record` of a heater |

Under **What automations do for the cards**, administrators can check missing helpers, disabled automations
and mismatched inputs for laundry, wake-up alarms, films and hot tubs. A question mark means the page cannot
verify the setup, for example with a custom script. Check the automation directly in Home Assistant.

[The Core integration test](../docs/development.md#home-assistant-core) exercises these blueprints with
temporary helpers and a simulated light.

## Coordinating settings saves

For several editors, add a dedicated text helper with room for at least 32 characters. Set its current value to
`ready`. Leave the initial value unset so a restart restores the last holder. Create a single script from
[settings-lock.yaml](settings-lock.yaml), select the helper, and leave the script in queued mode.
Add its script entity ID to [home.settings_lock](../docs/settings.md#home). Set it up while nobody else is editing.
After the first save, every current card and CLI uses the lock from the previous settings, even when removing it.

Each writer asks for exclusive use, reads back the dashboard, saves, verifies the result and releases its own
claim. Other writers keep their drafts. If the helper is unavailable or the script returns no grant, saving stops.
The script only coordinates participating writers. Raw dashboard edits, older clients and direct API writes bypass it.
It does not grant dashboard permissions.

After an interrupted save, first verify that **every** writer has finished or closed, including any CLI and
disconnected tabs. Check the saved settings and keep a copy of any unsaved draft. Only then set the helper back
to `ready` and reload before editing. There is no automatic timeout that could let a second writer in during a slow save.
If the script itself is broken, repair it in Home Assistant before retrying.

## Films

1. Two helpers: a text (`input_text`, 255 characters at most, no first value) for `films.levels`, and a drop-down
   (`input_select`) for `films.mode` with the options `Inactive`, `Film`, `Intermission`, `Film · Plex` and
   `Intermission · Plex`. Another player has its own name in place of Plex.
2. The script from `film-lights.yaml`. Its `lamps` are the list `films.lamps` from the settings, unchanged. **When the
   lamps change, change both:** the script has to know them while no card is open.
3. The automation from `film-follow.yaml`, if the lights should follow the player.
4. A toggle (`input_boolean`) for `films.start_lights`, if the menu should have a switch for
   [automatic film lights](../docs/cards.md#new-to-watch). The cards read it themselves: it needs no automation.
5. The script from `film-start.yaml` for `films.start_script`, if films should start from a wall panel. Its screen goes dark
   some seconds after the tap, and the page stops with it. Until then the page can only start a film whose TV is ready at once.
   There is nothing to fill in: the cards say what to start, on which TV, in which app, and which script sets the lights. It
   needs `films.player` and a TV that Home Assistant can switch to the app, and no lights or lamps at all. While the app starts
   up it refuses the film, and each time Home Assistant writes that into its log.

For the suggested inputs, draft `films` with the planned entity IDs. Use `blueprints` from the
[settings inspection](../config/README.md#inspect-before-saving) before installation or **Filled in from the settings**
on `/home-cards` after saving. Planned entities may show as missing until you create them.

The lights are only changed or restored while every lamp of the list is there. One that is offline stops it, and the lights stay
as they are. Once it is back, **Restore** in the menu brings them back.

`films.saved` is the scene in which the script keeps the lights as they were: `scene.before_film` unless you change it.
It exists only while a film is on. Restarting Home Assistant or reloading scenes clears it.
Only choosing a preset deliberately can start a new session. If a follow or restore request arrives after the
scene disappears, the script resets the mode to `Inactive` and leaves the lights alone.

A script of your own works too, if it takes the field `preset`: `film` and `intermission` set the lights and save them
the first time, `restore` puts them back and deletes the scene, `follow` and `manual` switch following on and off.

## A finished load that is still inside

A toggle (`input_boolean`) for `waiting` of the appliance, and one of the two automations. The cards say so until it is
opened, started again, or marked as emptied on a card. For the power blueprint, use a sensor in W or kW.
Both thresholds use watts, matching `running_watts`. Unknown readings cannot finish a cycle.

## A wake-up alarm

1. Two helpers: a time without a date (`input_datetime`) for `alarm.time`, and a toggle (`input_boolean`) for `alarm.active` of [the
   room](../docs/settings.md#roomsroomalarm).
2. For whatever should be changed on the panel too, a helper more. Without one, what the automation says counts.

   | For | Helper | In `alarm` |
   |---|---|---|
   | Another time on Saturday and Sunday | A time and a toggle, like the first two | `weekend` |
   | Whether it opens the curtains, and whether it raises the lights | A toggle each | `covers`, `lights` |
   | How bright the lights get | A number (`input_number`) from 5 to 100 in steps of 5 | `brightness` |
   | How many minutes that takes | A number from 1 to 60 | `minutes` |

3. The automation from `wake-up.yaml`, one for each room: the same helpers, which curtains it opens, which lights it raises, and anything else,
   such as music.

Turning off the alarm or the lights stops them from getting brighter. A light that is on already stays as it is, so turn off another alarm for the
same lights, such as one in the Hue app.

## What a hot tub is doing

This automation works out [what a hot tub is doing](../docs/devices.md#what-a-hot-tub-is-doing) from its power, and the cards show what it says. It writes
each phase in a calendar, with when it really began and ended: Home Assistant forgets states after some days, and never forgets a calendar.

1. A drop-down (`input_select`) with the options `Unknown`, `Heating up`, `Ready`, `In use`, `Cooling down`, `Standby` and `Keeping warm`. It is
   what the tub is doing now, also for automations such as a message once it is `Ready`.
2. A date and time (`input_datetime`). Set it to a day some weeks ago: a new one says today, and nothing before that is written down. The cards say
   since when from it, which is right once the tub has done something else.
3. A **Local calendar** for only this.
4. The automation from `hot-tub-record.yaml`. Its power, both temperatures, "It is heating above" and "No draw up to" are also in [the
   settings](../docs/settings.md#kind-heater) of the heater. **When one of those changes, change both.** A tub with one temperature gets the same twice.
5. Run the automation once by hand. It writes down what Home Assistant still knows, usually ten days.
6. The two helpers and the calendar go into `record` of the heater.

The drop-down is behind: "In use" shows about 25 minutes after somebody gets in. The calendar has the right times, but gets an entry only when
the phase is over. The automation publishes the current phase and start time before writing calendar entries. A failed entry leaves a gap
that you can fill in by hand. The automation skips it on later runs. You can also change or delete a wrong guess.
Reimport `hot-tub-record.yaml` to apply this change to an existing automation.

## Other things a home may need

| What | For | How |
|---|---|---|
| A toggle for mopping, and an automation | "Mopping" while a robot vacuums first and then mops: `entities.mopping` of a Xiaomi robot | On at the first wash of the mop in the middle of a job, off when the robot is back in the dock |
| Scripts, scenes, switches | The buttons in `actions` | Anything. See [button settings](../docs/settings.md#actions) for placement and confirmation |
| Areas matched to the robot's rooms | Cleaning rooms with a robot without a module | In the settings of the robot's entity in Home Assistant |
