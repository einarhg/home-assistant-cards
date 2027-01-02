<!-- Made by npm run reference from src/home/settings.ts and the device modules. Change it there. -->

# Settings

Use this reference for the `home_cards` object in the [settings dashboard](../config/README.md#where-it-lives).
For `settings.json`, keep artwork and modules in [separate files](../config/README.md#folders).
Keep `version` at `2`. It identifies the settings format, independent of the card release. An asterisk marks a required field.

[Home](#home) · [Collections](#homecollections) · [Photos](#homephotos) · [Rooms](#roomsroom) · [Devices](#devices) ·
[Buttons](#actions) · [Floor plan](#plan) · [Films](#films) · [Texts](#texts)

[Entity roles](#entities-of-a-device-by-module) · [Diagnostics](#diagnostics) · [Furniture](#symbols-for-furniture) ·
[JSON Schema](../config/settings.schema.json) · [Worked example](../config/README.md#example)

| Field | Value | Description |
|---|---|---|
| `version` * | `2` |  |
| `home` | fields below |  |
| `rooms` * | by name: fields below | The rooms, in the order they are shown |
| `devices` | list of one of the kinds below | Everything that isn't a light, a thermostat or a sensor of a room |
| `actions` | list of fields below | Buttons, in the order they are shown |
| `plan` | fields below |  |
| `films` | fields below |  |
| `texts` | fields below | Your own words in place of the cards' own, by language and then by the English text. The page /home-cards has a list of all of them to change |
| `modules` | by name: text | Private device modules: their code, by the ID that a device has as its `module`. docs/devices.md says when and how |

## `home`

| Field | Value | Description |
|---|---|---|
| `adapters` | list of fields below | Optional private module contracts. See docs/devices.md |
| `collections` | list of fields below | Named lists for the map or a device card. Sections refer to device and button IDs. See docs/tabs.md |
| `language` | `en`, `is`, `fr`, `de` | The language of the cards, on every screen. What somebody has chosen in their Home Assistant profile unless set, and English when the cards don't speak that |
| `time_zone` | text | Like Europe/Paris. Home Assistant's own unless set |
| `clock` | `12`, `24` | 12 or 24 hours. As in the Home Assistant profile unless set |
| `background_style` | `classic`, `abstract`, `subtle`, `ribbons` | The sky on the Home Map, room panel, Lights page and greeting. `classic` unless set. Choose `abstract` for simplified weather, `subtle` for soft light and gentle motion, or `ribbons` for still bands of colour. New in 2.17.0 |
| `weather` | `weather.…` |  |
| `weather_warnings` | `sensor.…`, `binary_sensor.…` | Official weather warnings for where the home is: an entity that has them the way docs/cards.md says. The Home Map shows them among its warnings |
| `outside` | ID | The room whose sensors are the outside reading |
| `flows_complete` | `true` or `false` | The `flows` of the devices have every way in which power gets into the home and out of it: the grid, all solar panels and all batteries. Only then do the cards work out what the home uses. New in 3.6.0 |
| `main_room` | ID | The room that opens first, and the one of a room panel without its own. The first room with a light unless set |
| `settings_lock` | `script.…` | Script from the [settings lock blueprint](../home-assistant/README.md#coordinating-settings-saves). Optional for homes where several browsers or the CLI save settings. New in 2.13.0 |
| `guest_mode` | `input_boolean.…` | The switch for having guests. The Home Map says when it is on. For a button, put it in `actions` |
| `photos` | fields below | Photos over a whole screen once nobody has touched it for a while: every room panel that doesn't `hide` them, and the Home Map on each screen where somebody has switched them on, behind the heart. A tap takes them away. So do music, a film and a warning. There are none while `guest_mode` is on. New in 3.3.0 |
| `climate_modes` | list of text | Which thermostat modes get a button. All of Home Assistant's own that the thermostat has unless set |
| `separate_lights` | list of text | Lights that are no lamp on the plan count as one when they are named like "Bed 1" and "Bed 2". Names in this list, like "Bed", stay apart |
| `thermostat_low_battery` | whole number, 0–100 | From how many percent down Home health calls the battery of a thermostat or a radiator's valve low. 20 unless set, as for all other batteries |
| `tabs` | list of `home`, `lights`, `climate`, `chores`, `security`, `energy` | Which tabs the Home Map has, in order. Each can be left out. Unless set, `home` and what there is something for of `lights`, `climate` and `chores`. `security` and `energy` are only there for a home that lists them. `energy` is new in 2.27.0 |
| `ignored_findings` | list of text | Home health ignores an entity for one kind of issue, e.g. `sensor.cell#battery`. The kinds are `battery`, `offline`, `stale`, `disabled` and `failed`. An outage covers the device. Older IDs without a suffix cover every kind |
| `pages` | fields below | Where the cards link to |

### `home.adapters[]`

| Field | Value | Description |
|---|---|---|
| `id` * | ID |  |
| `kind` * | `vacuum`, `appliance`, `other`, `player`, `film` |  |
| `base` | ID |  |
| `roles` | list of fields below |  |
| `parameters` | list of fields below |  |

#### `home.adapters[].roles[]`

| Field | Value | Description |
|---|---|---|
| `id` * | ID |  |
| `domain` * | text |  |
| `required` | `true` or `false` |  |

#### `home.adapters[].parameters[]`

| Field | Value | Description |
|---|---|---|
| `id` * | ID |  |
| `min` | number |  |
| `max` | number |  |

### `home.collections[]`

| Field | Value | Description |
|---|---|---|
| `id` * | ID |  |
| `name` * | text |  |
| `icon` | icon, like `mdi:sofa` |  |
| `map` | `true` or `false` | Add a tab after the built-in tabs of the Home Map |
| `sections` * | list of fields below |  |

#### `home.collections[].sections[]`

| Field | Value | Description |
|---|---|---|
| `name` * | text |  |
| `devices` | list of ID |  |
| `actions` | list of ID |  |
| `links` | list of fields below |  |

#### `home.collections[].sections[].links[]`

| Field | Value | Description |
|---|---|---|
| `name` * | text |  |
| `page` * | page, like `/home-map/home` |  |

### `home.photos`

| Field | Value | Description |
|---|---|---|
| `folder` * | text | Where they are: the address of an album, or of another folder in Home Assistant's media browser. Folders in it don't count |
| `minutes` | number above 0 | How long nobody has touched the screen. 5 unless set |
| `off` | `true` or `false` | No photos for now, on any screen. The rest stays as it is set |

### `home.pages`

| Field | Value | Description |
|---|---|---|
| `panel_home` | page, like `/home-map/home` |  |
| `panel_music` | page, like `/home-map/home` |  |

## `rooms.<room>`

| Field | Value | Description |
|---|---|---|
| `area` | ID | The ID of its area in Home Assistant. Name, icon, temperature and humidity come from the area unless they are set here |
| `name` | text | What the room is called on screen. Needed without an area. A soft hyphen (U+00AD) in a long word says where a narrow room may split it |
| `icon` | icon, like `mdi:sofa` |  |
| `light` | `light.…`, `switch.…` | The light, or the group of lights, that stands for the room |
| `more_lights` | list of `light.…`, `switch.…` | Lights in the room that are not in that group |
| `lights_apart` | list of `light.…`, `switch.…` | Lights that the room's power button leaves alone, such as an aquarium or a Christmas tree. All others in the room go with it. These keep a button of their own. New in 2.15.0 |
| `temperature` | `sensor.…` |  |
| `humidity` | `sensor.…` |  |
| `climate` | `climate.…` | Its thermostat. Also used for the readings when there is no sensor |
| `valve` | `sensor.…` | How far the radiator is open, in percent |
| `presence` | list of `binary_sensor.…` | Sensors that notice people. The room is occupied when any of them is on |
| `scenes` | text | The start of the IDs of its scenes, without `scene.`. Usually the same as the light, and then not needed |
| `favourite_scenes` | list of fields below | Scenes to show first |
| `alarm` | fields below | A wake-up alarm, shown and set on the room's own panel. home-assistant/README.md says how it is made. New in 2.6.0 |
| `outdoor` | `true` or `false` | A balcony, terrace or garden. Its sensors are the outside reading if `home.outside` names it |
| `roofed` | `true` or `false` | An outdoor room with a roof or another balcony above it, out to its open sides. A high sun gets in only below its edge |
| `railing_height` | number above 0 | How high the railing of an outdoor room keeps the sun out, in metres. Leave it out for one of glass or bars |
| `shower` | `true` or `false` | Draws steam while somebody showers, from the humidity |

### `rooms.<room>.favourite_scenes[]`

| Field | Value | Description |
|---|---|---|
| `entity` * | `scene.…` |  |
| `name` * | text | What the button says |
| `icon` | icon, like `mdi:sofa` |  |

### `rooms.<room>.alarm`

| Field | Value | Description |
|---|---|---|
| `time` * | `input_datetime.…` | A helper that keeps the time, without a date |
| `active` * | `input_boolean.…` | A helper that is on while the alarm is set |
| `weekend` | fields below | Another time for Saturday and Sunday. The one above is for Monday to Friday then. New in 2.7.0, like all below |
| `covers` | `input_boolean.…` | A helper that is on while the alarm opens the curtains |
| `lights` | `input_boolean.…` | A helper that is on while it raises the lights |
| `brightness` | `input_number.…` | A helper with how bright they get, in percent |
| `minutes` | `input_number.…` | A helper with how many minutes that takes |

#### `rooms.<room>.alarm.weekend`

| Field | Value | Description |
|---|---|---|
| `time` * | `input_datetime.…` | A helper that keeps the time, without a date |
| `active` * | `input_boolean.…` | A helper that is on while the alarm is set |

## `devices[]`

Use the shared fields below and the fields for the chosen `kind`. Each kind specifies its own `entity` domain.

| Field | Value | Description |
|---|---|---|
| `id` * | ID |  |
| `name` | text | What it is called on screen. A short name fits best |
| `icon` | icon, like `mdi:sofa` |  |
| `room` | ID | Where it is. Its controls are in that room's sheet |
| `at` | 2 numbers | Where it is on the plan. For a robot: its dock |
| `at_portrait` | 2 numbers | Another place when the plan is turned a quarter |
| `tab` | `security`, `energy` | The tab of the Home Map it is on besides its room, once the home has that tab. Locks, doors, detectors and cameras are on `security` unless set. docs/tabs.md says how to build on these tabs. New in 2.27.0 |

### Kind `vacuum`

| Field | Value | Description |
|---|---|---|
| `entity` * | `vacuum.…` |  |
| `module` | ID | The device module that knows this brand or integration. Without it the basics work |
| `parameters` | list of fields below | Numeric settings for this instance of a private module |
| `entities` | by name: any entity | The device's other entities, by what they are for. The names are at the end of docs/settings.md |
| `rooms` | by name: number | Which room has which number on the robot's own map. Rooms it knows as one have the same number. A robot that cleans areas of Home Assistant takes only these rooms, whatever their number |
| `map_id` | text | Which of the robot's own maps `rooms` and `map` were made for, when it says. The cards warn once it has another one. The page /home-cards says the ID it has now |
| `map` | fields below | For a robot that says where it is: how its own map lies on the plan. `npm run plan -- robot` works it out |

#### `devices[].parameters[]`

| Field | Value | Description |
|---|---|---|
| `id` * | ID |  |
| `value` * | number |  |

#### `devices[].map`

| Field | Value | Description |
|---|---|---|
| `matrix` * | 6 numbers | Turns the robot's x, y into plan coordinates: `x' = a·x + b·y + c`, `y' = d·x + e·y + f` |
| `dock_radius` | number above 0 | How close to the dock counts as being there, in the robot's units. 300 unless set |

### Kind `appliance`

| Field | Value | Description |
|---|---|---|
| `type` * | `washer`, `dryer`, `dishwasher` |  |
| `entity` * | `sensor.…`, `binary_sensor.…`, `switch.…` | What it is doing: its state, or its power in watts |
| `module` | ID | The device module that knows this brand or integration. Without it the basics work |
| `parameters` | list of fields below | Numeric settings for this instance of a private module |
| `entities` | by name: any entity | The device's other entities, by what they are for. The names are at the end of docs/settings.md |
| `problems` | list of `binary_sensor.…` | Sensors that are on when something is wrong |
| `waiting` | `input_boolean.…` | A helper that is on while the finished load is still inside |
| `running_watts` | number above 0 | For a power sensor: it runs above this. 5 unless set |
| `config_entry` | text | The integration's config entry, reloaded when its lists of options are out of date |

#### `devices[].parameters[]`

| Field | Value | Description |
|---|---|---|
| `id` * | ID |  |
| `value` * | number |  |

### Kind `player`

| Field | Value | Description |
|---|---|---|
| `entity` * | `media_player.…` |  |
| `module` | ID | The device module that knows this brand or integration. Without it the basics work |
| `main` | `true` or `false` | The player on the map and the room panel. The first one unless set |

### Kind `tv`

| Field | Value | Description |
|---|---|---|
| `entity` * | `media_player.…` |  |
| `also` | list of `media_player.…` | Other players that are the same TV. It is on when any of them is |
| `turn` | number | Draws it at `at`, with its light on the floor while it is on. Which way the screen faces, in degrees clockwise: 0 is down the plan, 90 to the left |
| `width` | number above 0 | How wide that screen is, in plan units. 1.3 metres unless set |

### Kind `camera`

| Field | Value | Description |
|---|---|---|
| `entity` * | `camera.…` | Tap its badge for live video. New in 3.6.0 |
| `motion` | `binary_sensor.…` | On while motion is detected |
| `person` | `binary_sensor.…` | On while a person is detected. Takes priority over motion |
| `direction` | number | Which way it looks, which draws a cone on Security: 0 is up the plan, 90 to the right. New in 3.6.0 |
| `angle` | number above 0 | How wide it sees, in degrees. 90 unless set. Only with `direction` |
| `range` | number above 0 | How far the cone reaches on the plan, in metres. 4 unless set. Only with `direction` |

### Kind `lock`

| Field | Value | Description |
|---|---|---|
| `entity` * | `lock.…` |  |

### Kind `door`

| Field | Value | Description |
|---|---|---|
| `entity` * | `binary_sensor.…` | On while the door is open |
| `opening` | ID | Which door on the plan it is, by the opening's ID |
| `inside` | `true` or `false` | A door between rooms or of a closet: that it is open is no warning |

### Kind `smoke`

| Field | Value | Description |
|---|---|---|
| `entity` * | `binary_sensor.…` | On in danger |

### Kind `carbon-monoxide`

| Field | Value | Description |
|---|---|---|
| `entity` * | `binary_sensor.…` | On in danger |

### Kind `gas`

| Field | Value | Description |
|---|---|---|
| `entity` * | `binary_sensor.…` | On in danger |

### Kind `leak`

| Field | Value | Description |
|---|---|---|
| `entity` * | `binary_sensor.…` | On in danger |

### Kind `cover`

| Field | Value | Description |
|---|---|---|
| `entity` * | `cover.…` |  |
| `line` | 4 numbers | Where it hangs on the plan: [x, y, dx, dy], from its fixed end to where it ends when closed |
| `colour` | colour, like `#fb923c` | The colour of its cloth on the plan. Linen unless set. New in 2.8.0 |
| `travel_seconds` | number above 0 | How many seconds it takes from closed to open, for one that doesn't say where it is on the way. Then the plan shows it moving. New in 2.8.0 |

### Kind `heater`

| Field | Value | Description |
|---|---|---|
| `entity` * | `switch.…`, `climate.…`, `water_heater.…` | A hot tub or another heater |
| `power` | `sensor.…` | Its power in watts |
| `manual_reset` | `true` or `false` | It needs a reset by hand after a power cut. Then the cards only show readings, and never switch it |
| `no_load_watts` | number above 0 | Up to this many watts it draws nothing. Ten minutes of that ask for a look at the device. No reminder unless set |
| `report_minutes` | number above 0 | Minutes without a new number before a draw counts as lost contact. 5 unless set |
| `energy_today` | `sensor.…` | Energy today |
| `energy_yesterday` | `sensor.…` | Energy yesterday |
| `energy_month` | `sensor.…` | Energy this month |
| `current` | `sensor.…` | Current |
| `voltage` | `sensor.…` | Voltage |
| `heating_watts` | number above 0 | It is heating above this. 200 unless set |
| `record` | fields below | What the automation that works out what it is doing keeps: heating up, staying warm, cooling down or likely in use. The blueprint home-assistant/hot-tub-record.yaml makes it. New in 3.0.0 |
| `use_temperature` | number | How warm it is kept for use, in Home Assistant's unit. The cards say it while the automation says that it is ready. New in 2.30.0 |
| `standby_temperature` | number | How warm it is kept while nobody needs it, if that is another temperature. New in 2.30.0 |

#### `devices[].record`

| Field | Value | Description |
|---|---|---|
| `state` * | `input_select.…` | The drop-down that says what it is doing now |
| `since` * | `input_datetime.…` | Since when, with a date and a time |
| `calendar` | `calendar.…` | The calendar with what it was doing before |

### Kind `person`

| Field | Value | Description |
|---|---|---|
| `entity` * | `person.…` |  |

### Kind `other`

| Field | Value | Description |
|---|---|---|
| `module` | ID | The device module that knows this brand or integration. Without it the basics work |
| `parameters` | list of fields below | Numeric settings for this instance of a private module |
| `entity` * | any entity | Any device that is none of these kinds, such as a mower or a charger: the entity that says what it is doing. A tap opens its details |
| `entities` | by name: any entity | More of the device, by names you choose. `"battery"` shows as "Battery 62%", and a button, script or scene becomes a button with that name |
| `controls` | by name: `switch.…`, `input_boolean.…`, `number.…`, `input_number.…`, `select.…`, `input_select.…` | What can be set where the device is listed, by names you choose: a switch, a number within its bounds, or one of its choices. A switch waits for a second tap. New in 2.29.0 |
| `report_minutes` | number above 0 | For how many minutes a reading of `entity` counts. Without news for longer it is no reading, and the cards say since when. Home Assistant tells the cards only about changes, so allow for how long the value may stand still. It counts for good unless set. New in 3.1.0 |
| `flows` | list of fields below | The power that the device measures, and what each sensor stands for. The tab Energy shows how power flows from these, and never guesses one. docs/tabs.md says how to find out which way a sensor counts. New in 3.6.0 |

#### `devices[].parameters[]`

| Field | Value | Description |
|---|---|---|
| `id` * | ID |  |
| `value` * | number |  |

#### `devices[].flows[]`

| Field | Value | Description |
|---|---|---|
| `is` * | `grid`, `solar`, `battery`, `home`, `load` | `grid`: what the home takes from it. `solar`: what the panels make. `battery`: what a battery of the home takes. `home`: all that the home uses, from a meter of its own. `load`: what one thing uses, such as a charger |
| `entity` * | `sensor.…` | A sensor of power, in W or kW. One in kWh counts energy and can't say what flows now |
| `above_zero` | `takes`, `gives` | For the grid and a battery: what a reading above 0 means. `takes`: the home takes power from the grid, or the battery charges. `gives`: the home gives some back, or the battery feeds the home. `takes` unless set |
| `other_way` | `sensor.…` | For the grid and a battery with a sensor for each direction: the one that measures the other way than `entity` |
| `name` | text | What it is called beside others of its kind. The device's name unless set |
| `apart` | `true` or `false` | A load that the home's own meter doesn't see, such as a charger with a meter of its own. Any other load is a part of what the home uses |

## `actions[]`

| Field | Value | Description |
|---|---|---|
| `id` | ID | Stable ID for referring to this button in collections |
| `name` * | text | What the button says |
| `short` | text | A shorter name for the map |
| `icon` | icon, like `mdi:sofa` |  |
| `colour` | colour, like `#fb923c` |  |
| `run` * | text | A script, scene, button or switch. |
| `message` | text | Shown once Home Assistant has accepted it. The name unless set |
| `confirm` | `true` or `false` | Needs a second tap |
| `show` | list of `map`, `room-panel` | On which screens. All unless set |
| `rooms` | list of ID | On the room panels of which rooms. All unless set. It changes nothing on the map |

## `plan`

| Field | Value | Description |
|---|---|---|
| `north` | number | Degrees clockwise from the top of the plan to north |
| `units_per_metre` | number above 0 | How long a metre is on the plan. 85 unless set |
| `cell` | number above 0 | Size of a square in the light calculation. 8 unless set. Smaller is finer and slower |
| `floors` * | list of fields below | From the lowest to the highest |

### `plan.floors[]`

| Field | Value | Description |
|---|---|---|
| `id` * | ID |  |
| `name` | text |  |
| `short` | text | A symbol for its button on the map, such as 1 or G. Strongly recommended with several floors: narrow buttons leave the plan more room. The name unless set |
| `view` * | 4 numbers | The part of the plan that is drawn: [x, y, width, height] |
| `walls` * | fields below |  |
| `openings` | list of fields below | Doors, windows and gaps. Each cuts the wall it is on |
| `rooms` * | by name: fields below |  |
| `flooring` | fields below | What the floors indoors are like. Plain unless set |
| `furniture` | list of fields below | Drawn from the project's own symbols |
| `artwork` | text | Your own SVG drawing, in plan coordinates. docs/floor-plan.md says which layers and names it may use |

#### `plan.floors[].walls`

| Field | Value | Description |
|---|---|---|
| `outer` * | list of list of 2 numbers | Outer walls, each a list of corners |
| `inner` | list of list of 2 numbers | Walls between rooms |
| `railing` | list of list of 2 numbers | The open side of a balcony. It blocks no light |

#### `plan.floors[].openings[]`

| Field | Value | Description |
|---|---|---|
| `id` | ID |  |
| `type` * | `door`, `window`, `gap` |  |
| `from` * | 2 numbers |  |
| `to` * | 2 numbers |  |
| `hinge` | `from`, `to` | Which end a door turns on. `from` unless set |
| `swing` | `left`, `right` | To which side it opens, seen from `from` to `to`. `left` unless set |
| `leaf` | `open`, `closed` | Whether the door is drawn open or closed. Closed unless set |
| `posts` | list of 2 numbers | Where a window has posts between its panes, each a point on it. The sun draws them on the floor |

#### `plan.floors[].rooms.<room>`

| Field | Value | Description |
|---|---|---|
| `outline` * | list of 2 numbers | Its corners, in order |
| `label` * | 2 numbers | Where its name goes |
| `label_portrait` | 2 numbers | Another place when the plan is turned a quarter |
| `lamps` | list of fields below |  |
| `radiator` | 4 numbers |  |
| `windowless` | `true` or `false` | No sunlight gets in |
| `tiles` | colour, like `#fb923c` | Draws its floor as tiles, of this colour in good daylight |
| `plain` | `true` or `false` | Keeps a plain floor where the others have a colour |
| `joined` | `true` or `false` | Part of the open plan: the glow of a radiator crosses into the other joined rooms |
| `colours_from` | ID | Takes its temperature and humidity colours from another room |

#### `plan.floors[].rooms.<room>.lamps[]`

| Field | Value | Description |
|---|---|---|
| `name` * | text |  |
| `icon` | icon, like `mdi:sofa` |  |
| `lights` * | list of `light.…`, `switch.…` | The light, or the bulbs, of this lamp |
| `at` * | 2 numbers |  |
| `glow` | number | How far it shines, in plan units. 0 draws no light on the floor |
| `string` | text | Draws a string of lights along this SVG path. `glow` is how far all of it shines |
| `strip` | list of 2 numbers | A light strip, by the corners it runs through. It is drawn as a line, and `glow` is how far all of it shines. `at` is only its button |
| `spots` | list of 2 numbers | Where its bulbs hang, for a lamp in several places. Each is drawn, and `glow` is how far each shines. `at` is only their button |
| `beams` | list of fields below | For spotlights, one for each bulb. It shines in a cone, from where it hangs (`at`) in the direction of what it points at (`to`), and `glow` is how far. With as many of them as `lights`, each goes by its own light, in the same order. Else all of them go by the whole lamp. The `at` of the lamp is only their button. New in 2.20.0 |
| `colours` | list of colour, like `#fb923c` | The colours of its bulbs, for a lamp that can't say them itself, such as one on a plug. `spots` take turns in them, and anything else has the first |
| `twinkle` | `true` or `false` | Its `spots` are small bulbs that twinkle, as on a Christmas tree |
| `hide_offline` | `true` or `false` | Leaves it out while it is unavailable, such as Christmas lights |
| `hide_bulbs` | `true` or `false` | Draws no bulbs, strip or string for it, only its light on the floor. For `beams`, `spots`, `strip` and `string`. New in 2.20.0 |

#### `plan.floors[].rooms.<room>.lamps[].beams[]`

| Field | Value | Description |
|---|---|---|
| `at` * | 2 numbers |  |
| `to` * | 2 numbers |  |

#### `plan.floors[].flooring`

| Field | Value | Description |
|---|---|---|
| `colour` * | colour, like `#fb923c` | In good daylight, such as #c4a27a for light oak |
| `boards` | `across`, `down` | Draws wooden boards on them, and says which way they run on the plan. Only the colour unless set |

#### `plan.floors[].furniture[]`

| Field | Value | Description |
|---|---|---|
| `symbol` * | text |  |
| `at` * | 2 numbers | Its middle |
| `size` | 2 numbers | Its own width and depth, in plan units. It is drawn for that size |
| `turn` | number | Degrees clockwise |
| `mirror` | `true` or `false` | Swaps its left and its right, for a sofa whose chaise longue is on the left, seen from the front. New in 2.3.0 |

## `films`

| Field | Value | Description |
|---|---|---|
| `name` | text | What the menu is called. "Movie night" unless set |
| `room` | ID | A room, by its ID in `rooms` |
| `tv` | ID | The TV, by its device ID. Without it the only one, or the only one in `room`. Of several any may show the film |
| `player` | `media_player.…` | What plays the film: a player with its own progress, or the TV itself |
| `module` | ID | The device module that knows this brand or integration. Without it the basics work |
| `lamps` | list of fields below | The groups of lamps, in the order they are shown. With them go `script` and `saved`. Without any of the three the menu only shows the film. New in 2.29.0 |
| `script` | `script.…` | Sets the lights. home-assistant/README.md says how it is made |
| `saved` | `scene.…` | The scene in which the script keeps the lights as they were |
| `levels` | `input_text.…` | A text helper that keeps levels changed on screen |
| `mode` | `input_select.…` | A drop-down helper with what is going on |
| `start_lights` | `input_boolean.…` | A toggle helper: whether what is started from the menu gets the lights for a film. The menu has a switch for it. It needs `script`. New in 3.4.0 |
| `start_script` | `script.…` | A script that starts what was picked from the menu in the app of the TV, also when the screen goes dark after the tap. home-assistant/README.md says how it is made. It needs `player`, the player of that app. New in 3.5.0 |
| `artwork` | text | Your own SVG drawing of the room. Without it the menu shows level bars |

### `films.lamps[]`

| Field | Value | Description |
|---|---|---|
| `id` * | ID |  |
| `name` * | text |  |
| `icon` | icon, like `mdi:sofa` |  |
| `lights` * | list of `light.…` |  |
| `film` * | whole number, 0–100 | Brightness during the film, in percent. 0 is off |
| `intermission` * | whole number, 0–100 | Brightness in the break |

## `texts`

| Field | Value | Description |
|---|---|---|
| `en` | by name: text |  |
| `is` | by name: text |  |
| `fr` | by name: text |  |
| `de` | by name: text |  |

## Entities of a device, by module

Use these names as keys in `entities`. Verify the suggested matches against the device in Home Assistant.

**`xiaomi-miot`: Xiaomi through Xiaomi Miot**

| Name | Domain | What for |
|---|---|---|
| `status` | `sensor` | What it is doing, in Xiaomi’s words |
| `battery` | `sensor` | Battery in percent |
| `charging` | `sensor` | Whether it charges |
| `area` | `sensor` | Area cleaned |
| `time` | `sensor` | Time cleaned |
| `mop` | `binary_sensor` | Whether the mop is attached |
| `locate` | `button` | Makes it say where it is |
| `suction` | `select` | Suction |
| `how` | `select` | Vacuum, mop or both |
| `route` | `select` | Route |
| `passes` | `select` | How often it goes over a spot |
| `water` | `select` | Water on the mop |
| `carpet` | `switch` | More suction on carpets |
| `quiet` | `switch` | Do not disturb |
| `wash` | `button` | Washes the mop |
| `dry` | `button` | Dries the mop |
| `empty` | `button` | Empties the bin |
| `filter` | `sensor` | What is left of the filter |
| `filter_time` | `sensor` | Hours left for the filter |
| `filter_reset` | `button` | The filter was replaced |
| `pads` | `sensor` | What is left of the mop pads |
| `pads_reset` | `button` | The mop pads were replaced |
| `bag` | `sensor` | What is left of the dust bag |
| `bag_reset` | `button` | The dust bag was replaced |
| `brush` | `sensor` | What is left of the main brush |
| `brush_time` | `sensor` | Hours left for the main brush |
| `brush_reset` | `button` | The main brush was replaced |
| `side_brush` | `sensor` | What is left of the side brush |
| `side_brush_time` | `sensor` | Hours left for the side brush |
| `position` | `sensor` | Its place on its map |
| `dock_position` | `sensor` | The dock’s place on its map |
| `room` | `sensor` | The room it is in |
| `mopping` | `input_boolean` | A helper that is on during the mopping part of a job that vacuums first |

**`general`: Any robot vacuum**

| Name | Domain | What for |
|---|---|---|
| `battery` | `sensor` | Battery in percent |

**`home-connect`: Siemens through Home Connect Direct**

| Name | Domain | What for |
|---|---|---|
| `state` | `sensor` | What it is doing |
| `power_state` | `sensor` | Whether it is on |
| `power` | `switch` | Turns it on and off |
| `active_program` | `sensor` | The program that runs |
| `program` | `select` | The program for the next wash |
| `temperature` | `select` | Its temperature |
| `spin` | `select` | Its spin |
| `spin_now` | `sensor` | The spin that is set, when the choice has none |
| `progress` | `sensor` | How far it is |
| `time_left` | `sensor` | Time left |
| `finished` | `binary_sensor` | On when the program is done |
| `start` | `button` | Starts it |
| `pause` | `button` | Pauses it |
| `stop` | `button` | Stops it |
| `cycles` | `sensor` | How often it has run |

**`home-connect-cloud`: Home Connect through Home Assistant’s own integration**

| Name | Domain | What for |
|---|---|---|
| `power` | `switch` | Turns it on and off |
| `active_program` | `select` | The program that runs |
| `program` | `select` | The program for the next job |
| `progress` | `sensor` | How far it is |
| `time_left` | `sensor` | When it finishes |
| `pause` | `button` | Pauses it |
| `resume` | `button` | Goes on after a pause |
| `stop` | `button` | Stops it |

**`general`: Any appliance with a state or a power sensor**

| Name | Domain | What for |
|---|---|---|
| `time_left` | `sensor` | Time left, or when it finishes |
| `progress` | `sensor` | How far it is, in percent |
| `program` | `sensor` | The program |
| `start` | `button` | Starts it |
| `pause` | `button` | Pauses it |
| `start_pause` | `button` | Starts it, and pauses it while it runs |
| `stop` | `button` | Stops it |
| `power` | `switch` | Turns it on and off |

## Diagnostics

What an [inspection](../config/README.md#inspect-before-saving) says about settings, by `code`. The names stay the same in every language and version.

| Code | What to do |
|---|---|
| `wrong_value` | Give a value of the kind that the message names. docs/settings.md lists every field. |
| `missing` | Add the field. docs/settings.md says what it takes. |
| `not_json` | Correct the JSON in the place that the message names. Nothing else could be looked at. |
| `unknown_setting` | Correct the spelling, or take the field out. The message lists the names known in this place. An older version doesn’t know a newer field. |
| `duplicate_meter` | Use each sensor once per power total, including the reverse sensor of a two-way meter. |
| `duplicate_id` | Give one of the two another ID, and change whatever refers to it. |
| `unknown_room` | Use an ID from `rooms`, or add the room there. |
| `unknown_area` | Give the room a `name` of its own, or the ID of an area that Home Assistant has. |
| `unknown_opening` | Use the `id` of an opening on a floor of the plan, or take the field out. |
| `unknown_tv` | Use the `id` of a device of the kind `tv`. |
| `unknown_device` | Use an `id` from `devices`, or take it out of the collection. |
| `unknown_action` | Give the button in `actions` this `id`, or take it out of the collection. |
| `unknown_parameter` | Use a parameter that the contract of the module in `home.adapters` declares, or declare it there. |
| `unknown_module` | Use a module of the project for this kind, or add its code to `modules`. Until then the device works with the basics. |
| `unknown_base` | Use a module of the project for the same kind as `base`, or leave `base` out. |
| `module_missing` | Add the code to `modules` under this ID, or take out its contract in `home.adapters`. |
| `module_kind` | Use a module whose contract is for this kind of device, or correct `kind` in the contract. |
| `module_code` | Export one function with `export default`. A module can’t import anything: it is given `base` and helpers. |
| `module_syntax` | Correct the JavaScript in the line that is named. |
| `out_of_range` | Choose a value within the bounds that the message names, or change the bounds. |
| `role_domain` | Choose an entity of the domain that this role takes. A command to another kind of entity would fail. |
| `time_zone` | Use a name like Europe/Paris, or leave it out for Home Assistant’s own. |
| `plan_size` | Give the floor a width and height above 0, and a `cell` that suits its size. |
| `placed_twice` | Leave the room on one floor only. |
| `lamp_shape` | Leave one shape for the lamp, with what that shape needs. |
| `unsafe_drawing` | Take the script, event handler or outside address out of the drawing. |
| `wording` | Keep every name in braces of the English text, and add none. |
| `missing_entity` | Find what the entity is called now, or take it out. A device that was replaced needs all of its entities changed. |
| `unavailable_entity` | It is there but doesn’t answer. Check the device before relying on it. The settings may be right. |
| `power_unit` | Use a sensor in mW, W, kW or MW. An energy, such as kWh, is no power. |

## Symbols for furniture

Seen from above, with the back at the top, and left and right as seen from the front. The size is used when `size` is left out.
Before 2.3.0 there were fewer of them. What the cards don't know isn't drawn.

| Symbol | Usual size, metres | |
|---|---|---|
| `bed` | 1.6 × 2 | The pillows are at its back |
| `single-bed` | 0.9 × 2 |  |
| `nightstand` | 0.45 × 0.4 |  |
| `wardrobe` | 1.8 × 0.6 |  |
| `sofa` | 2.2 × 0.9 | A wider one has more cushions |
| `chaise-sofa` | 2.8 × 1.6 | Its chaise longue is on the right, seen from the front. `mirror` puts it on the left |
| `armchair` | 0.9 × 0.9 |  |
| `chair` | 0.45 × 0.45 |  |
| `stool` | 0.35 × 0.35 |  |
| `table` | 1.6 × 0.9 |  |
| `round-table` | 1.1 × 1.1 |  |
| `coffee-table` | 1.1 × 0.6 |  |
| `desk` | 1.4 × 0.7 |  |
| `corner-desk` | 1.8 × 1.4 | Along its back and down its right side |
| `office-chair` | 0.7 × 0.7 |  |
| `shelf` | 1 × 0.3 | With books |
| `cabinet` | 1.6 × 0.4 | A sideboard, a chest of drawers or the bench under a TV |
| `counter` | 2.4 × 0.6 | A worktop. `sink` and `stove` go on it |
| `stove` | 0.6 × 0.6 |  |
| `sink` | 0.6 × 0.5 |  |
| `fridge` | 0.6 × 0.65 |  |
| `washing-machine` | 0.6 × 0.6 |  |
| `toilet` | 0.4 × 0.65 |  |
| `basin` | 0.8 × 0.48 | A washbasin |
| `shower` | 0.9 × 0.9 | Its glass is in front |
| `corner-shower` | 0.9 × 0.9 | With a round front. Its walls are at its back and left, and the water comes from the back |
| `bath` | 1.7 × 0.75 | Its taps are on the left |
| `tv` | 1.3 × 0.1 | Only for one that isn't in `devices` |
| `speaker` | 0.3 × 0.35 |  |
| `stairs` | 1 × 2.8 | They go up towards its back |
| `plant` | 0.5 × 0.5 |  |
| `christmas-tree` | 1.1 × 1.1 |  |
| `rug` | 2 × 1.4 |  |
| `round-rug` | 1.6 × 1.6 |  |
| `grill` | 1.4 × 0.65 |  |
