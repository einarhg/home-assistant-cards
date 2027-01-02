// What the settings of a home may contain (version 2). One document describes one home. It lives in Home Assistant
// (store.ts), and homes for tests are folders in config/. docs/settings.md is made from this file.

import {
  about, areaId, box, byName, code, colour, drawing, entity, flag, folder, formerly, icon, id, idOf, line, list, matrix, maybe, number, object, oneOf, page,
  percent, point, positive, text, variants, viewAngle, written,
} from './rules.ts';
import type { Of, Rule } from './rules.ts';
import { LANGUAGES } from '../core/languages.ts';
import { ownWords } from './own-words.ts';

const roomId = about('A room, by its ID in `rooms`', idOf('room'));

const favourite = object({
  entity: entity('scene'),
  name: about('What the button says', text),
  icon: maybe(icon),
});

const clock = {
  time: about('A helper that keeps the time, without a date', entity('input_datetime')),
  active: about('A helper that is on while the alarm is set', entity('input_boolean')),
};

const room = object({
  area: maybe(about('The ID of its area in Home Assistant. Name, icon, temperature and humidity come from the area unless they are set here', areaId)),
  name: maybe(about(
    'What the room is called on screen. Needed without an area. A soft hyphen (U+00AD) in a long word says where a narrow room may split it', text,
  )),
  icon: maybe(icon),
  light: maybe(about('The light, or the group of lights, that stands for the room', entity('light', 'switch'))),
  more_lights: maybe(about('Lights in the room that are not in that group', list(entity('light', 'switch')))),
  lights_apart: maybe(about('Lights that the room\'s power button leaves alone, such as an aquarium or a Christmas tree. All others in the room go with it.'
    + ' These keep a button of their own. New in 2.15.0', list(entity('light', 'switch')))),
  temperature: maybe(entity('sensor')),
  humidity: maybe(entity('sensor')),
  climate: maybe(about('Its thermostat. Also used for the readings when there is no sensor', entity('climate'))),
  valve: maybe(about('How far the radiator is open, in percent', entity('sensor'))),
  presence: maybe(about('Sensors that notice people. The room is occupied when any of them is on', list(entity('binary_sensor')))),
  scenes: maybe(about('The start of the IDs of its scenes, without `scene.`. Usually the same as the light, and then not needed', text)),
  favourite_scenes: maybe(about('Scenes to show first', list(favourite))),
  alarm: maybe(about('A wake-up alarm, shown and set on the room\'s own panel. home-assistant/README.md says how it is made. New in 2.6.0', object({
    ...clock,
    weekend: maybe(about('Another time for Saturday and Sunday. The one above is for Monday to Friday then. New in 2.7.0, like all below', object(clock))),
    covers: maybe(about('A helper that is on while the alarm opens the curtains', entity('input_boolean'))),
    lights: maybe(about('A helper that is on while it raises the lights', entity('input_boolean'))),
    brightness: maybe(about('A helper with how bright they get, in percent', entity('input_number'))),
    minutes: maybe(about('A helper with how many minutes that takes', entity('input_number'))),
  }))),
  outdoor: maybe(about('A balcony, terrace or garden. Its sensors are the outside reading if `home.outside` names it', flag)),
  roofed: maybe(about('An outdoor room with a roof or another balcony above it, out to its open sides. A high sun gets in only below its edge', flag)),
  railing_height: maybe(about('How high the railing of an outdoor room keeps the sun out, in metres. Leave it out for one of glass or bars', positive)),
  shower: maybe(about('Draws steam while somebody showers, from the humidity', flag)),
});

/** The tabs of the Home Map that show the devices which belong there. They are only for a home that picks them. */
export const DEVICE_TABS = ['security', 'energy'] as const;
export type DeviceTab = typeof DEVICE_TABS[number];

const device = {
  id,
  name: maybe(about('What it is called on screen. A short name fits best', text)),
  icon: maybe(icon),
  room: maybe(about('Where it is. Its controls are in that room\'s sheet', roomId)),
  at: maybe(about('Where it is on the plan. For a robot: its dock', point)),
  at_portrait: maybe(about('Another place when the plan is turned a quarter', point)),
  tab: maybe(about('The tab of the Home Map it is on besides its room, once the home has that tab. Locks, doors, detectors and cameras are on `security`'
    + ' unless set. docs/tabs.md says how to build on these tabs. New in 2.27.0', oneOf(...DEVICE_TABS))),
};
const moduleName = maybe(about('The device module that knows this brand or integration. Without it the basics work', idOf('module')));
const entities = maybe(about('The device\'s other entities, by what they are for. The names are at the end of docs/settings.md', byName(entity())));

const detector = <K extends string>(kind: K) => object({ ...device, kind: oneOf(kind), entity: about('On in danger', entity('binary_sensor')) });

const parameters = maybe(about('Numeric settings for this instance of a private module', list(object({ id, value: number }))));
const adapter = object({
  id: idOf('private'), kind: oneOf('vacuum', 'appliance', 'other', 'player', 'film'), base: maybe(idOf('base')),
  roles: maybe(list(object({ id, domain: written('Domain', /^[a-z_]+$/), required: maybe(flag) }))),
  parameters: maybe(list(object({ id, min: maybe(number), max: maybe(number) }))),
});

const devices = {
  vacuum: object({
    ...device, kind: oneOf('vacuum'), entity: entity('vacuum'), module: moduleName, parameters, entities,
    rooms: maybe(about('Which room has which number on the robot\'s own map. Rooms it knows as one have the same number.'
      + ' A robot that cleans areas of Home Assistant takes only these rooms, whatever their number', byName(number, roomId))),
    map_id: maybe(about('Which of the robot\'s own maps `rooms` and `map` were made for, when it says. The cards warn once it has another one.'
      + ' The page /home-cards says the ID it has now', text)),
    map: maybe(about('For a robot that says where it is: how its own map lies on the plan. `npm run plan -- robot` works it out', object({
      matrix: about('Turns the robot\'s x, y into plan coordinates: `x\' = a·x + b·y + c`, `y\' = d·x + e·y + f`', matrix),
      dock_radius: maybe(about('How close to the dock counts as being there, in the robot\'s units. 300 unless set', positive)),
    }))),
  }),
  appliance: object({
    ...device, kind: oneOf('appliance'), type: oneOf('washer', 'dryer', 'dishwasher'),
    entity: about('What it is doing: its state, or its power in watts', entity('sensor', 'binary_sensor', 'switch')), module: moduleName, parameters, entities,
    problems: maybe(about('Sensors that are on when something is wrong', list(entity('binary_sensor')))),
    waiting: maybe(about('A helper that is on while the finished load is still inside', entity('input_boolean'))),
    running_watts: maybe(about('For a power sensor: it runs above this. 5 unless set', positive)),
    config_entry: maybe(about('The integration\'s config entry, reloaded when its lists of options are out of date', text)),
  }),
  player: object({
    ...device, kind: oneOf('player'), entity: entity('media_player'), module: moduleName,
    main: maybe(about('The player on the map and the room panel. The first one unless set', flag)),
  }),
  tv: object({
    ...device, kind: oneOf('tv'), entity: entity('media_player'),
    also: maybe(about('Other players that are the same TV. It is on when any of them is', list(entity('media_player')))),
    turn: maybe(about('Draws it at `at`, with its light on the floor while it is on. Which way the screen faces, in degrees clockwise: 0 is down'
      + ' the plan, 90 to the left', number)),
    width: maybe(about('How wide that screen is, in plan units. 1.3 metres unless set', positive)),
  }),
  camera: object({
    ...device, kind: oneOf('camera'), entity: about('Tap its badge for live video. New in 3.6.0', entity('camera')),
    motion: maybe(about('On while motion is detected', entity('binary_sensor'))),
    person: maybe(about('On while a person is detected. Takes priority over motion', entity('binary_sensor'))),
    direction: maybe(about('Which way it looks, which draws a cone on Security: 0 is up the plan, 90 to the right. New in 3.6.0', number)),
    angle: maybe(about('How wide it sees, in degrees. 90 unless set. Only with `direction`', viewAngle)),
    range: maybe(about('How far the cone reaches on the plan, in metres. 4 unless set. Only with `direction`', positive)),
  }),
  lock: object({ ...device, kind: oneOf('lock'), entity: entity('lock') }),
  door: object({
    ...device, kind: oneOf('door'), entity: about('On while the door is open', entity('binary_sensor')),
    opening: maybe(about('Which door on the plan it is, by the opening\'s ID', idOf('opening'))),
    inside: maybe(about('A door between rooms or of a closet: that it is open is no warning', flag)),
  }),
  smoke: detector('smoke'),
  'carbon-monoxide': detector('carbon-monoxide'),
  gas: detector('gas'),
  leak: detector('leak'),
  cover: object({
    ...device, kind: oneOf('cover'), entity: entity('cover'),
    line: maybe(about('Where it hangs on the plan: [x, y, dx, dy], from its fixed end to where it ends when closed', line)),
    colour: maybe(about('The colour of its cloth on the plan. Linen unless set. New in 2.8.0', colour)),
    travel_seconds: maybe(about('How many seconds it takes from closed to open, for one that doesn\'t say where it is on the way. Then the plan'
      + ' shows it moving. New in 2.8.0', positive)),
  }),
  heater: object({
    ...device, kind: oneOf('heater'), entity: about('A hot tub or another heater', entity('switch', 'climate', 'water_heater')),
    power: maybe(about('Its power in watts', entity('sensor'))),
    manual_reset: maybe(about('It needs a reset by hand after a power cut. Then the cards only show readings, and never switch it', flag)),
    no_load_watts: maybe(about('Up to this many watts it draws nothing. Ten minutes of that ask for a look at the device. No reminder unless set', positive)),
    report_minutes: maybe(about('Minutes without a new number before a draw counts as lost contact. 5 unless set', positive)),
    energy_today: maybe(about('Energy today', entity('sensor'))),
    energy_yesterday: maybe(about('Energy yesterday', entity('sensor'))),
    energy_month: maybe(about('Energy this month', entity('sensor'))),
    current: maybe(about('Current', entity('sensor'))),
    voltage: maybe(about('Voltage', entity('sensor'))),
    heating_watts: maybe(about('It is heating above this. 200 unless set', positive)),
    record: maybe(about('What the automation that works out what it is doing keeps: heating up, staying warm, cooling down or likely in use.'
      + ' The blueprint home-assistant/hot-tub-record.yaml makes it. New in 3.0.0', object({
      state: about('The drop-down that says what it is doing now', entity('input_select')),
      since: about('Since when, with a date and a time', entity('input_datetime')),
      calendar: maybe(about('The calendar with what it was doing before', entity('calendar'))),
    }))),
    use_temperature: maybe(about('How warm it is kept for use, in Home Assistant\'s unit. The cards say it while the automation says that it is ready.'
      + ' New in 2.30.0', number)),
    standby_temperature: maybe(about('How warm it is kept while nobody needs it, if that is another temperature. New in 2.30.0', number)),
  }, 'watts_per_degree', 'cycle_minutes'),
  person: object({ ...device, kind: oneOf('person'), entity: entity('person') }),
  other: object({
    ...device, kind: oneOf('other'), module: moduleName, parameters,
    entity: about('Any device that is none of these kinds, such as a mower or a charger: the entity that says what it is doing.'
      + ' A tap opens its details', entity()),
    entities: maybe(about('More of the device, by names you choose. `"battery"` shows as "Battery 62%", and a button, script or scene becomes'
      + ' a button with that name', byName(entity()))),
    controls: maybe(about('What can be set where the device is listed, by names you choose: a switch, a number within its bounds, or one of its choices.'
      + ' A switch waits for a second tap. New in 2.29.0', byName(entity('switch', 'input_boolean', 'number', 'input_number', 'select', 'input_select')))),
    report_minutes: maybe(about('For how many minutes a reading of `entity` counts. Without news for longer it is no reading, and the cards say since when.'
      + ' Home Assistant tells the cards only about changes, so allow for how long the value may stand still. It counts for good unless set. New in 3.1.0',
      positive)),
    flows: maybe(about('The power that the device measures, and what each sensor stands for. The tab Energy shows how power flows from these, and never'
      + ' guesses one. docs/tabs.md says how to find out which way a sensor counts. New in 3.6.0', list(object({
      is: about('`grid`: what the home takes from it. `solar`: what the panels make. `battery`: what a battery of the home takes. `home`: all that the home'
        + ' uses, from a meter of its own. `load`: what one thing uses, such as a charger', oneOf('grid', 'solar', 'battery', 'home', 'load')),
      entity: about('A sensor of power, in W or kW. One in kWh counts energy and can\'t say what flows now', entity('sensor')),
      above_zero: maybe(about('For the grid and a battery: what a reading above 0 means. `takes`: the home takes power from the grid, or the battery charges.'
        + ' `gives`: the home gives some back, or the battery feeds the home. `takes` unless set', oneOf('takes', 'gives'))),
      other_way: maybe(about('For the grid and a battery with a sensor for each direction: the one that measures the other way than `entity`',
        entity('sensor'))),
      name: maybe(about('What it is called beside others of its kind. The device\'s name unless set', text)),
      apart: maybe(about('A load that the home\'s own meter doesn\'t see, such as a charger with a meter of its own. Any other load is a part of what'
        + ' the home uses', flag)),
    }), 1))),
  }),
};

const SCREENS = ['map', 'room-panel'] as const;
const target = entity('script', 'scene', 'button', 'input_button', 'switch', 'input_boolean');
const runnable: Rule<string> = {
  schema: { anyOf: [target.schema, { const: 'lights-off' }] },
  sort: target.sort,
  check(value, path, problems) {
    if (value !== 'lights-off') target.check(value, path, problems);
  },
};
const collection = object({
  id, name: text, icon: maybe(icon),
  map: maybe(about('Add a tab after the built-in tabs of the Home Map', flag)),
  sections: list(object({
    name: text, devices: maybe(list(idOf('device'))), actions: maybe(list(idOf('action'))),
    links: maybe(list(object({ name: text, page }))),
  }), 1),
});

const action = object({
  id: maybe(about('Stable ID for referring to this button in collections', id)),
  name: about('What the button says', text),
  short: maybe(about('A shorter name for the map', text)),
  icon: maybe(icon),
  colour: maybe(colour),
  run: about('A script, scene, button or switch.', runnable),
  message: maybe(about('Shown once Home Assistant has accepted it. The name unless set', text)),
  confirm: maybe(about('Needs a second tap', flag)),
  // Overview was a page with the whole home on it.
  show: maybe(about('On which screens. All unless set', list(formerly(oneOf(...SCREENS), 'overview')))),
  rooms: maybe(about('On the room panels of which rooms. All unless set. It changes nothing on the map', list(roomId, 1))),
});

const lamp = object({
  name: text,
  icon: maybe(icon),
  lights: about('The light, or the bulbs, of this lamp', list(entity('light', 'switch'), 1)),
  at: point,
  glow: maybe(about('How far it shines, in plan units. 0 draws no light on the floor', number)),
  string: maybe(about('Draws a string of lights along this SVG path. `glow` is how far all of it shines', text)),
  strip: maybe(about('A light strip, by the corners it runs through. It is drawn as a line, and `glow` is how far all of it shines.'
    + ' `at` is only its button', list(point, 2))),
  spots: maybe(about('Where its bulbs hang, for a lamp in several places. Each is drawn, and `glow` is how far each shines.'
    + ' `at` is only their button', list(point, 1))),
  beams: maybe(about('For spotlights, one for each bulb. It shines in a cone, from where it hangs (`at`) in the direction of what it points at (`to`), and'
    + ' `glow` is how far. With as many of them as `lights`, each goes by its own light, in the same order. Else all of them go by the whole lamp. The'
    + ' `at` of the lamp is only their button. New in 2.20.0', list(object({ at: point, to: point }), 1))),
  colours: maybe(about('The colours of its bulbs, for a lamp that can\'t say them itself, such as one on a plug. `spots` take turns in them, and'
    + ' anything else has the first', list(colour, 1))),
  twinkle: maybe(about('Its `spots` are small bulbs that twinkle, as on a Christmas tree', flag)),
  hide_offline: maybe(about('Leaves it out while it is unavailable, such as Christmas lights', flag)),
  hide_bulbs: maybe(about('Draws no bulbs, strip or string for it, only its light on the floor. For `beams`, `spots`, `strip` and'
    + ' `string`. New in 2.20.0', flag)),
});

const lines = (words: string) => maybe(about(words, list(list(point, 2))));
const floor = object({
  id,
  name: maybe(text),
  short: maybe(about('A symbol for its button on the map, such as 1 or G. Strongly recommended with several floors: narrow buttons leave the plan '
    + 'more room. The name unless set', text)),
  view: about('The part of the plan that is drawn: [x, y, width, height]', box),
  walls: object({
    outer: about('Outer walls, each a list of corners', list(list(point, 2))),
    inner: lines('Walls between rooms'),
    railing: lines('The open side of a balcony. It blocks no light'),
  }),
  openings: maybe(about('Doors, windows and gaps. Each cuts the wall it is on', list(object({
    id: maybe(id),
    type: oneOf('door', 'window', 'gap'),
    from: point,
    to: point,
    hinge: maybe(about('Which end a door turns on. `from` unless set', oneOf('from', 'to'))),
    swing: maybe(about('To which side it opens, seen from `from` to `to`. `left` unless set', oneOf('left', 'right'))),
    leaf: maybe(about('Whether the door is drawn open or closed. Closed unless set', oneOf('open', 'closed'))),
    posts: maybe(about('Where a window has posts between its panes, each a point on it. The sun draws them on the floor', list(point, 1))),
  })))),
  rooms: byName(object({
    outline: about('Its corners, in order', list(point, 3)),
    label: about('Where its name goes', point),
    label_portrait: maybe(about('Another place when the plan is turned a quarter', point)),
    lamps: maybe(list(lamp)),
    radiator: maybe(line),
    windowless: maybe(about('No sunlight gets in', flag)),
    tiles: maybe(about('Draws its floor as tiles, of this colour in good daylight', colour)),
    plain: maybe(about('Keeps a plain floor where the others have a colour', flag)),
    joined: maybe(about('Part of the open plan: the glow of a radiator crosses into the other joined rooms', flag)),
    colours_from: maybe(about('Takes its temperature and humidity colours from another room', roomId)),
  }, 'weather'), roomId), // `weather` was where rain and snow fell: now all of a room that is `outdoor`
  flooring: maybe(about('What the floors indoors are like. Plain unless set', object({
    colour: about('In good daylight, such as #c4a27a for light oak', colour),
    boards: maybe(about('Draws wooden boards on them, and says which way they run on the plan. Only the colour unless set', oneOf('across', 'down'))),
  }))),
  furniture: maybe(about('Drawn from the project\'s own symbols', list(object({
    symbol: text,
    at: about('Its middle', point),
    size: maybe(about('Its own width and depth, in plan units. It is drawn for that size', point)),
    turn: maybe(about('Degrees clockwise', number)),
    mirror: maybe(about('Swaps its left and its right, for a sofa whose chaise longue is on the left, seen from the front. New in 2.3.0', flag)),
  })))),
  artwork: maybe(about('Your own SVG drawing, in plan coordinates. docs/floor-plan.md says which layers and names it may use', drawing)),
});

export const PLAN_DEFAULTS = { north: 0, units_per_metre: 85, cell: 8 } as const;

const plan = object({
  north: maybe(about('Degrees clockwise from the top of the plan to north', number)),
  units_per_metre: maybe(about(`How long a metre is on the plan. ${PLAN_DEFAULTS.units_per_metre} unless set`, positive)),
  cell: maybe(about(`Size of a square in the light calculation. ${PLAN_DEFAULTS.cell} unless set. Smaller is finer and slower`, positive)),
  floors: about('From the lowest to the highest', list(floor, 1)),
});

const films = object({
  name: maybe(about('What the menu is called. "Movie night" unless set', text)),
  room: maybe(roomId),
  tv: maybe(about('The TV, by its device ID. Without it the only one, or the only one in `room`. Of several any may show the film', idOf('tv'))),
  player: maybe(about('What plays the film: a player with its own progress, or the TV itself', entity('media_player'))),
  module: moduleName,
  lamps: maybe(about('The groups of lamps, in the order they are shown. With them go `script` and `saved`. Without any of the three the menu only shows'
    + ' the film. New in 2.29.0', list(object({
    id,
    name: text,
    icon: maybe(icon),
    lights: list(entity('light'), 1),
    film: about('Brightness during the film, in percent. 0 is off', percent),
    intermission: about('Brightness in the break', percent),
  }), 1))),
  script: maybe(about('Sets the lights. home-assistant/README.md says how it is made', entity('script'))),
  saved: maybe(about('The scene in which the script keeps the lights as they were', entity('scene'))),
  levels: maybe(about('A text helper that keeps levels changed on screen', entity('input_text'))),
  mode: maybe(about('A drop-down helper with what is going on', entity('input_select'))),
  start_lights: maybe(about('A toggle helper: whether what is started from the menu gets the lights for a film. The menu has a switch for it. It needs'
    + ' `script`. New in 3.4.0', entity('input_boolean'))),
  start_script: maybe(about('A script that starts what was picked from the menu in the app of the TV, also when the screen goes dark after the tap.'
    + ' home-assistant/README.md says how it is made. It needs `player`, the player of that app. New in 3.5.0', entity('script'))),
  artwork: maybe(about('Your own SVG drawing of the room. Without it the menu shows level bars', drawing)),
});

/** The Home Map's tabs, in the order they have unless the home sets another. */
export const TABS = ['home', 'lights', 'climate', 'chores', ...DEVICE_TABS] as const;
export type Tab = typeof TABS[number];

/** The first style is the one homes get without a setting. */
export const BACKGROUND_STYLES = ['classic', 'abstract', 'subtle', 'ribbons'] as const;
export type BackgroundStyle = typeof BACKGROUND_STYLES[number];

const finding = written('an entity ID with an optional issue kind', /^[a-z_]+\.[a-z0-9_]+(?:#(?:battery|offline|stale|disabled|failed))?$/);

export const settings = object({
  version: oneOf(2),
  home: maybe(object({
    adapters: maybe(about('Optional private module contracts. See docs/devices.md', list(adapter))),
    collections: maybe(about('Named lists for the map or a device card. Sections refer to device and button IDs. See docs/tabs.md', list(collection))),
    language: maybe(about('The language of the cards, on every screen. What somebody has chosen in their Home Assistant profile unless set, and English'
      + ' when the cards don\'t speak that', oneOf(...LANGUAGES.map(({ id }) => id)))),
    time_zone: maybe(about('Like Europe/Paris. Home Assistant\'s own unless set', text)),
    clock: maybe(about('12 or 24 hours. As in the Home Assistant profile unless set', oneOf('12', '24'))),
    background_style: maybe(about('The sky on the Home Map, room panel, Lights page and greeting. `classic` unless set.'
      + ' Choose `abstract` for simplified weather, `subtle` for soft light and gentle motion, or `ribbons` for still bands of colour. New in 2.17.0',
      oneOf(...BACKGROUND_STYLES))),
    weather: maybe(entity('weather')),
    weather_warnings: maybe(about('Official weather warnings for where the home is: an entity that has them the way docs/cards.md says. The Home Map'
      + ' shows them among its warnings', entity('sensor', 'binary_sensor'))),
    outside: maybe(about('The room whose sensors are the outside reading', roomId)),
    flows_complete: maybe(about('The `flows` of the devices have every way in which power gets into the home and out of it: the grid, all solar panels and'
      + ' all batteries. Only then do the cards work out what the home uses. New in 3.6.0', flag)),
    main_room: maybe(about('The room that opens first, and the one of a room panel without its own. The first room with a light unless set', roomId)),
    settings_lock: maybe(about('Script from the [settings lock blueprint](../home-assistant/README.md#coordinating-settings-saves).'
      + ' Optional for homes where several browsers or the CLI save settings. New in 2.13.0', entity('script'))),
    guest_mode: maybe(about('The switch for having guests. The Home Map says when it is on. For a button, put it in `actions`', entity('input_boolean'))),
    photos: maybe(about('Photos over a whole screen once nobody has touched it for a while: every room panel that doesn\'t `hide` them, and the Home'
      + ' Map on each screen where somebody has switched them on, behind the heart. A tap takes them away. So do music, a film and a warning. There are'
      + ' none while `guest_mode` is on. New in 3.3.0', object({
      folder: about('Where they are: the address of an album, or of another folder in Home Assistant\'s media browser. Folders in it don\'t count', folder),
      minutes: maybe(about('How long nobody has touched the screen. 5 unless set', positive)),
      off: maybe(about('No photos for now, on any screen. The rest stays as it is set', flag)),
    }))),
    climate_modes: maybe(about('Which thermostat modes get a button. All of Home Assistant\'s own that the thermostat has unless set', list(text))),
    separate_lights: maybe(about('Lights that are no lamp on the plan count as one when they are named like "Bed 1" and "Bed 2".'
      + ' Names in this list, like "Bed", stay apart', list(text))),
    thermostat_low_battery: maybe(about('From how many percent down Home health calls the battery of a thermostat or a radiator\'s valve low.'
      + ' 20 unless set, as for all other batteries', percent)),
    // Media was a tab until its music and films moved to Home.
    tabs: maybe(about('Which tabs the Home Map has, in order. Each can be left out. Unless set, `home` and what there is something for of'
      + ' `lights`, `climate` and `chores`. `security` and `energy` are only there for a home that lists them. `energy` is new in 2.27.0',
      list(formerly(oneOf(...TABS), 'media')))),
    ignored_findings: maybe(about('Home health ignores an entity for one kind of issue, e.g. `sensor.cell#battery`. The kinds are '
      + '`battery`, `offline`, `stale`, `disabled` and `failed`. An outage covers the device. Older IDs without a suffix cover every kind', list(finding))),
    pages: maybe(about('Where the cards link to', object({
      panel_home: maybe(page), panel_music: maybe(page),
    }, 'vacuum', 'climate', 'health'))), // the robot and Home health had a page of their own, and Climate a button for one
  }, 'sections')),
  rooms: about('The rooms, in the order they are shown', byName(room)),
  devices: maybe(about('Everything that isn\'t a light, a thermostat or a sensor of a room', list(variants('kind', devices)))),
  actions: maybe(about('Buttons, in the order they are shown', list(action))),
  plan: maybe(plan),
  films: maybe(films),
  texts: maybe(about('Your own words in place of the cards\' own, by language and then by the English text. The page /home-cards has a list of all of them'
    + ' to change', object(Object.fromEntries(LANGUAGES.map(({ id }) => [id, maybe(ownWords(id))]))))),
  modules: maybe(about('Private device modules: their code, by the ID that a device has as its `module`. docs/devices.md says when and how',
    byName(code))),
}, 'chart'); // it was on Overview, like `home.sections`

export type Settings = Of<typeof settings>;
export type RoomSettings = Of<typeof room>;
export type FloorSettings = Of<typeof floor>;
export type DeviceSettings = { [K in keyof typeof devices]: Of<(typeof devices)[K]> };
export type ActionSettings = Of<typeof action>;
export type Screen = typeof SCREENS[number];
