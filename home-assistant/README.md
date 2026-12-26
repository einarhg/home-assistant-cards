# What lives in Home Assistant

The cards show and command. What has to happen when no card is open is an automation, and those are Home Assistant's.
These blueprints make them. An LLM creates them through ha-mcp and fills them in from the home's
[settings](../docs/settings.md). By hand: **Settings → Automations → Blueprints → Import**, with the address of the
file.

| Blueprint | Makes | For |
|---|---|---|
| [film-lights.yaml](film-lights.yaml) | A script | The menu for films: `films.script` |
| [film-follow.yaml](film-follow.yaml) | An automation | Lights that follow the film: up in a pause, down when it goes on, restored when the TV goes off |
| [appliance-waiting.yaml](appliance-waiting.yaml) | An automation | "Laundry waiting" for an appliance that says what it does: `waiting` |
| [appliance-waiting-power.yaml](appliance-waiting-power.yaml) | An automation | The same for an appliance on a plug that measures power |
| [wake-up.yaml](wake-up.yaml) | An automation | The wake-up alarm of a room: `alarm` |

All of them were played through on Home Assistant 2026.12, with made-up helpers in place of lamps, player, TV and appliance: every step
of a film and of a wash, a short pause, levels changed on screen, a lamp and an appliance that go offline, a morning on a weekday and at the weekend, with
somebody who turns a lamp off or up while it gets lighter. Do that again after
changing one, because no test in this project runs them.

## Films

1. Two helpers: a text (`input_text`, 255 characters at most, no first value) for `films.levels`, and a drop-down
   (`input_select`) for `films.mode` with the options `Inactive`, `Film`, `Intermission`, `Film · Plex` and
   `Intermission · Plex`. Another player has its own name in place of Plex.
2. The script from `film-lights.yaml`. Its `lamps` are the list `films.lamps` from the settings, unchanged. **When the
   lamps change, change both:** the script has to know them while no card is open.
3. The automation from `film-follow.yaml`, if the lights should follow the player.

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

## Other things a home may need

| What | For | How |
|---|---|---|
| A toggle for mopping, and an automation | "Mopping" while a robot vacuums first and then mops: `entities.mopping` of a Xiaomi robot | On at the first wash of the mop in the middle of a job, off when the robot is back in the dock |
| Scripts, scenes, switches | The buttons in `actions` | Anything. The cards only start them |
| Areas matched to the robot's rooms | Cleaning rooms with a robot without a module | In the settings of the robot's entity in Home Assistant |
