import type { Settings } from '../../config/load.mts';
import type { Fixture } from '../fixture-types.mts';
import type { StateChanges, TestStates } from '../states.mts';
import { townhouse, townhouseStates } from '../townhouse.mts';
// Fake HA states for the small cards, Heating by room and the menu for films. Starts from the demo states in
// test/states.mts; each scenario changes what it needs.

import { APP, averagesBefore, CAST, episode, films, house, PLEX, s, SHELF, START_LIGHTS, START_SCRIPT, thermostatDay, TV, tvApp, V, W, withChanges, withFilms, withStartLights, withStartScript } from '../states.mts';

/** A home that only watches: what plays the film, and the TV it is on. */
const watching = (settings: Settings) => { settings.films = { room: 'living', tv: 'tv', player: PLEX }; };

const base: TestStates = house();
const at = (changes: StateChanges) => withChanges(base, changes);

const HEATING_TIME = '2026-12-17T20:30:00Z';
const HEATED = { living: ['demo_heat_living', 'demo_damp_living'], bathroom: ['demo_heat_bath', 'demo_damp_bath'] };
const twoHeated = ({ rooms }: Settings) => {
  for (const room of Object.values(rooms)) delete room.climate;
  for (const [id, [temperature, humidity]] of Object.entries(HEATED)) Object.assign(rooms[id]!, { climate: `climate.demo_${id === 'living' ? 'living_room' : id}_thermostat`, temperature: 'sensor.' + temperature, humidity: 'sensor.' + humidity });
};
const HEATING_NOW = {
  'sensor.demo_heat_living': s('21.9', { unit_of_measurement: '°C' }), 'sensor.demo_damp_living': s('39', { unit_of_measurement: '%' }),
  'sensor.demo_heat_bath': s('23', { unit_of_measurement: '°C' }), 'sensor.demo_damp_bath': s('49', { unit_of_measurement: '%' }),
};
// A reading every three hours of the last day.
const readings = (values: number[]) => values.map((v, i) => ({ s: String(v), lu: Date.parse(HEATING_TIME) / 1000 - (24 - i * 3) * 3600 }));
const HEATING_HISTORY = { ws: { 'history/history_during_period': {
  'sensor.demo_heat_living': readings([21.4, 21, 20.6, 21.2, 22, 22.4, 22.1, 21.9]), 'sensor.demo_damp_living': readings([38, 39, 41, 40, 37, 36, 38, 39]),
  'sensor.demo_heat_bath': readings([22.8, 22.6, 22.5, 23.4, 24, 23.6, 23.1, 23]), 'sensor.demo_damp_bath': readings([48, 47, 47, 71, 58, 52, 50, 49]),
  // Warmer from the morning on. The bathroom's was off for some hours.
  'climate.demo_living_room_thermostat': thermostatDay(Date.parse(HEATING_TIME), [[24, 20, 'idle'], [14, 22, 'heating'], [9, 22, 'idle'], [2, 22, 'heating']]),
  'climate.demo_bathroom_thermostat': thermostatDay(Date.parse(HEATING_TIME), [[24, 22, 'idle'], [16, 22, 'heating'], [12, 22, 'off', 'off'], [6, 22, 'off']]),
} } };

const OP = `sensor.${W}operation_state`;
const POWER = { [`switch.${W}power`]: s('on'), [`sensor.${W}power_state`]: s('on') };
const BUTTONS = { [`button.${W}start`]: s('unknown'), [`button.${W}pause`]: s('unknown'), [`button.${W}abort`]: s('unknown') };
const washer = (op: string, more: StateChanges = {}) => at({ [OP]: s(op), ...POWER, ...BUTTONS, ...more });
const program = (p: string) => `laundrycare_washer_program_${p}`;
const noWasher = Object.fromEntries(Object.keys(base).filter((k) => k.includes(W)).map((k) => [k, null]));

const sky = (elevation: number, azimuth: number) => ({ 'sun.sun': s(elevation > 0 ? 'above_horizon' : 'below_horizon', { elevation, azimuth }) });
const weather = (state: string) => ({ 'weather.demo_forecast_home': s(state, { temperature: 3.2, humidity: 90 }) });
const lock = (state: string) => ({ 'lock.demo_front': s(state) });
const allLightsOff = Object.fromEntries(Object.keys(base).filter((k) => k.startsWith('light.')).map((k) => [k, s('off', base[k]!.attributes)]));

const VAC = `vacuum.${V}robot_cleaner`;
const PLAYER = 'media_player.demo_lounge_audio';
const player = (state: string, attrs: Record<string, unknown>) => ({ [PLAYER]: s(state, { ...base[PLAYER]!.attributes, ...attrs }) });
/** Another home: °F, two locks, two appliances, two people. */
const elsewhere = { base: 'townhouse', states: townhouseStates(), hass: townhouse, time: '2026-12-20T15:20:00Z' } as const;

export default {
  twice: true, // two-tap confirms
  tag: 'fancy-hero-card',
  controls: '[data-act],[data-tap],[data-pl],button,input,select,.hit',
  time: '2026-12-17T00:45:00Z',
  timezone: 'Atlantic/Reykjavik',
  scenarios: [
    // Hero banner: sky, weather, greeting and chips.
    { name: 'hero-night', about: 'Real states: night, partly cloudy, door unlocked, washer off, 22 lights on.', tag: 'fancy-hero-card', states: base },
    {
      name: 'hero-day-rain',
      about: 'Morning, rain, door locked, washer running (1 h 15 left), away, one light on.',
      tag: 'fancy-hero-card',
      time: '2026-12-17T10:15:00Z',
      states: at({
        ...sky(20, 150), ...weather('rainy'), ...lock('locked'), ...allLightsOff,
        'light.demo_tv_backlight': s('on'),
        'person.demo_resident': s('not_home', { friendly_name: 'Alex Example' }),
        [OP]: s('run'), [`sensor.${W}remaining_program_time`]: s('1.25', { unit_of_measurement: 'h' }),
      }),
    },
    {
      name: 'hero-golden-fog',
      about: 'Golden hour, fog, lock jammed, wash done and laundry waiting.',
      tag: 'fancy-hero-card',
      time: '2026-12-17T15:20:00Z',
      states: at({ ...sky(5, 230), ...weather('fog'), ...lock('jammed'), [OP]: s('finished'), 'input_boolean.demo_laundry_waiting': s('on') }),
    },
    {
      name: 'hero-dusk-snow',
      about: 'Dusk, snow, door locking, washer paused, person in another zone.',
      tag: 'fancy-hero-card',
      time: '2026-12-17T16:45:00Z',
      states: at({ ...sky(-4, 250), ...weather('snowy'), ...lock('locking'), [OP]: s('pause'), 'person.demo_resident': s('work', { friendly_name: 'Alex' }) }),
    },
    {
      name: 'hero-pouring',
      about: 'Day, pouring rain, door open, washer error.',
      tag: 'fancy-hero-card',
      time: '2026-12-17T12:30:00Z',
      states: at({ ...sky(30, 180), ...weather('pouring'), ...lock('open'), [OP]: s('error') }),
    },
    {
      name: 'hero-thunder',
      about: 'Evening, thunderstorm, door unlocking, washer needs you.',
      tag: 'fancy-hero-card',
      time: '2026-12-17T21:10:00Z',
      states: at({ ...weather('lightning-rainy'), ...lock('unlocking'), [OP]: s('actionrequired') }),
    },
    {
      name: 'hero-cloudy',
      about: 'Afternoon, cloudy (overcast layer), lock state unknown, wash scheduled.',
      tag: 'fancy-hero-card',
      time: '2026-12-17T14:00:00Z',
      states: at({ ...sky(8, 200), ...weather('cloudy'), ...lock('unknown'), [OP]: s('delayedstart') }),
    },
    { name: 'hero-no-weather', about: 'A greeting without outdoor readings.', states: base, home(set) {
      delete set.home!.weather;
      delete set.home!.outside;
    } },
    { name: 'hero-offline', about: 'No entities at all.', tag: 'fancy-hero-card', states: {} },
    { name: 'hero-townhouse', about: 'Abstract weather, °F, two locks, two appliances, two people.', tag: 'fancy-hero-card', ...elsewhere },
    { name: 'hero-subtle', about: 'Soft cloud cover and light snow in the greeting.', states: at({ ...sky(12, 180), ...weather('snowy') }),
      home(set) { set.home!.background_style = 'subtle'; }, controls: '[data-a=none]' },
    { name: 'hero-ribbons', about: 'Still ribbons at sunset, without a weather entity.', states: at(sky(2, 210)),
      home(set) { set.home!.background_style = 'ribbons'; delete set.home!.weather; }, controls: '[data-a=none]' },

    // Washer.
    { name: 'washer-off', about: 'Real states: washer switched off.', tag: 'fancy-washer-card', states: base },
    {
      name: 'washer-ready',
      about: 'Powered on, cotton picked, not started.',
      tag: 'fancy-washer-card',
      states: washer('ready', { [`select.${W}selected_program`]: s(program('cotton_cotton_cotton'), base[`select.${W}selected_program`]!.attributes) }),
    },
    {
      name: 'washer-running',
      about: 'Washing cotton, 42%, 1 h 15 left (hours).',
      tag: 'fancy-washer-card',
      states: washer('run', {
        [`sensor.${W}active_program`]: s(program('cotton_cotton_cotton')),
        [`sensor.${W}program_progress`]: s('42', { unit_of_measurement: '%' }),
        [`sensor.${W}remaining_program_time`]: s('1.25', { unit_of_measurement: 'h' }),
      }),
    },
    {
      name: 'washer-running-short',
      about: 'Washing, progress as a fraction (0.8), 25 min left, no active program reported, spin select unknown.',
      tag: 'fancy-washer-card',
      states: washer('run', {
        [`select.${W}selected_program`]: s(program('super153045_super1530_super1530')),
        [`sensor.${W}program_progress`]: s('0.8'),
        [`sensor.${W}remaining_program_time`]: s('25', { unit_of_measurement: 'min' }),
        [`select.${W}spin_speed`]: s('unknown'),
        [`sensor.${W}spin_speed`]: s('ulmedium'),
        [`select.${W}washing_temperature`]: s('ulwarm'),
      }),
    },
    { name: 'washer-paused', about: 'Paused mid-wash.', tag: 'fancy-washer-card', states: washer('pause', { [`sensor.${W}active_program`]: s(program('wool_wool_wool')) }) },
    {
      name: 'washer-finished-waiting',
      about: 'Finished; laundry waiting banner with "Mark emptied".',
      tag: 'fancy-washer-card',
      states: washer('finished', { 'input_boolean.demo_laundry_waiting': s('on'), [`binary_sensor.${W}program_finished`]: s('on') }),
    },
    { name: 'washer-error', about: 'Washer error.', tag: 'fancy-washer-card', states: washer('error') },
    { name: 'washer-delayed', about: 'Delayed start.', tag: 'fancy-washer-card', states: washer('delayedstart', { [`select.${W}washing_temperature`]: s('gc30') }) },
    { name: 'washer-offline', about: 'No washer entities.', tag: 'fancy-washer-card', states: at(noWasher) },

    // Thermostat dials.
    { name: 'climate-now', about: 'Real states: living room heating, others idle.', tag: 'fancy-climate-card', states: base },
    {
      name: 'climate-mixed',
      about: 'Living room hot and heating, bedroom cold, office off, bathroom missing.',
      tag: 'fancy-climate-card',
      states: at({
        'climate.demo_living_room_thermostat': s('heat', { min_temp: 7, max_temp: 35, target_temp_step: 0.5, current_temperature: 27.4, temperature: 28, hvac_action: 'heating' }),
        'climate.demo_bedroom_thermostat': s('heat', { min_temp: 7, max_temp: 35, target_temp_step: 0.5, current_temperature: 12.2, temperature: 17.5, hvac_action: 'idle' }),
        'climate.demo_office_thermostat': s('off', { min_temp: 7, max_temp: 35, target_temp_step: 0.5, current_temperature: 18.1, temperature: null }),
        'climate.demo_bathroom_thermostat': null,
      }),
    },
    { name: 'climate-offline', about: 'No thermostats.', tag: 'fancy-climate-card', states: {} },
    { name: 'climate-townhouse', about: 'Another home: °F.', tag: 'fancy-climate-card', ...elsewhere },

    // Films.
    { name: 'films-off', about: 'The menu for films before one starts: level bars, nothing to restore.', tag: 'movie-night-card', home: withFilms, states: at(films()) },
    { name: 'films-break', about: 'The break: the lights follow the player, which waits.', tag: 'movie-night-card', home: withFilms, states: at({ ...films('Intermission · Plex'), ...episode('paused') }) },
    { name: 'films-only', about: 'A home without lights for films: what is on, and only what this player can do.', tag: 'movie-night-card', home: watching,
      states: at({ [PLEX]: s('buffering', { friendly_name: 'Jelly on the TV', media_title: 'Example film', media_duration: 5400, media_position: 600, supported_features: 1 + 16384 }), [TV]: s('on') }) },
    { name: 'films-tv-off', about: 'The same with the TV off: the menu says why it shows nothing.', tag: 'movie-night-card', home: watching,
      states: at({ [PLEX]: s('playing', { friendly_name: 'Jelly on the TV', media_title: 'Example film' }), [TV]: s('off') }) },

    { name: 'films-shelf', about: 'What there is to watch, from Plex through the Cast player of the TV: a film and a series that were begun, then a film and a series in turn, each once.', tag: 'movie-night-card',
      home: withFilms, states: at({ ...films(), [CAST]: s('off') }), hass: { ...SHELF, user: { id: 'viewer' } }, prep: [{ until: '.posters:not(.begun)>.poster:nth-child(6) img' }] },
    { name: 'films-shelf-lights', about: 'The same with a switch above it: what is started here gets the lights for a film.', tag: 'movie-night-card',
      home: withStartLights, states: at({ ...films(), [CAST]: s('off'), [START_LIGHTS]: s('on') }), hass: SHELF, prep: [{ until: '.posters:not(.begun)>.poster:nth-child(6) img' }] },
    { name: 'films-shelf-app', about: 'The TV is off, and has a Plex app of its own: a poster turns it on first.', tag: 'movie-night-card',
      home: withStartLights, states: at({ ...films(), ...tvApp(), [START_LIGHTS]: s('on') }), hass: APP, prep: [{ until: '.posters:not(.begun)>.poster:nth-child(6) img' }] },
    { name: 'films-shelf-script', about: 'A script of the home starts what is picked, also when the screen goes dark.', tag: 'movie-night-card',
      home: withStartScript, states: at({ ...films(), ...tvApp(), [START_LIGHTS]: s('on'), [START_SCRIPT]: s('off') }), hass: APP,
      prep: [{ until: '.posters:not(.begun)>.poster:nth-child(6) img' }] },
    { name: 'films-shelf-away', about: 'The TV doesn’t answer, and another Cast player shows the library: nothing can be started.', tag: 'movie-night-card',
      home: withFilms, states: at({ ...films(), [CAST]: s('unavailable'), 'media_player.demo_kitchen_cast': s('idle') }), prep: [{ until: '.posters:not(.begun)>.poster:nth-child(6) img' }],
      hass: { ...SHELF, entities: { ...SHELF.entities, 'media_player.demo_kitchen_cast': { entity_id: 'media_player.demo_kitchen_cast', platform: 'cast' } } } },
    { name: 'films-cast', about: 'A film started from the shelf: Plex’s own player isn’t there, and the Cast player of the TV has it.', tag: 'movie-night-card',
      home: withFilms, hass: SHELF, states: at({ ...films(), [PLEX]: s('unavailable'), [TV]: s('on', { source: 'Home' }),
        [CAST]: s('playing', { app_name: 'Plex', media_title: 'Paper Orchard', media_duration: 5400, media_position: 600, supported_features: 152451 }) }) },

    // Heating by room.
    { name: 'heating', about: 'Heating by room, the living room open, with a day of history: its target was lower at night.', tag: 'heating-history-card', home: twoHeated, time: HEATING_TIME, states: at(HEATING_NOW), hass: HEATING_HISTORY },
    { name: 'heating-humidity', about: 'Humidity, the bathroom open.', tag: 'heating-history-card', home: twoHeated, time: HEATING_TIME, states: at(HEATING_NOW), hass: HEATING_HISTORY, prep: [{ click: '[data-v="humidity"]' }, { click: '[data-v="1"]' }] },

    {
      name: 'heating-month', about: 'The last 30 days, of which Home Assistant remembers the thermostats for ten.', tag: 'heating-history-card', home: twoHeated,
      time: HEATING_TIME, states: at(HEATING_NOW), prep: [{ click: '[data-v="month"]' }],
      hass: { ws: {
        ...HEATING_HISTORY.ws,
        'history/history_during_period': { ...HEATING_HISTORY.ws['history/history_during_period'],
          'climate.demo_living_room_thermostat': thermostatDay(Date.parse(HEATING_TIME), [[240, 21, 'heating'], [100, 20, 'idle'], [14, 22, 'heating'], [9, 22, 'idle'], [2, 22, 'heating']]) },
        'recorder/statistics_during_period': { 'sensor.demo_heat_living': averagesBefore(Date.parse(HEATING_TIME), 30, [22, 22.6, 21.4, 21.9, 20.8, 20.2, 21.6, 22.1, 21.9]) },
      } },
    },

    // Room tiles.
    { name: 'devices-townhouse', about: 'Every device of a home by room, what needs a look first.', tag: 'fancy-devices-card', ...elsewhere },
    { name: 'devices-silent', about: 'The scale of the cat feeder has said nothing for two days, and the home allows one.', tag: 'fancy-devices-card', ...elsewhere,
      states: { ...elsewhere.states, 'sensor.feeder_scale': { ...elsewhere.states['sensor.feeder_scale']!, state: '62', last_updated: '2026-12-18T12:00:00Z' } } },
    { name: 'devices-none', about: 'A home without devices in its settings.', tag: 'fancy-devices-card', home: (set) => { set.devices = []; delete set.films; delete set.plan; }, states: {} },
    { name: 'rooms-now', about: 'Real states: living room and kitchen on.', tag: 'fancy-rooms-card', states: base },
    { name: 'rooms-apart', about: 'The kitchen’s lights each have only a button of their own, so its tile switches nothing.', tag: 'fancy-rooms-card', states: base,
      home: (set) => { set.rooms.kitchen!.lights_apart = [set.rooms.kitchen!.light!, ...(set.plan!.floors[0]!.rooms.kitchen!.lamps ?? []).flatMap(({ lights }) => lights)]; } },
    { name: 'rooms-offline', about: 'No lights or sensors.', tag: 'fancy-rooms-card', states: {} },
    { name: 'rooms-townhouse', about: 'Another home: °F, and lights that are in no group.', tag: 'fancy-rooms-card', ...elsewhere },

    // Robot vacuum.
    { name: 'wrong-device', about: 'A speaker ID on a vacuum card must not control another device.', tag: 'fancy-vacuum-card', config: { device: 'lounge-speaker' }, states: base },
    { name: 'vacuum-docked', about: 'Real states: on the dock, full.', tag: 'fancy-vacuum-card', states: base },
    {
      name: 'vacuum-cleaning',
      about: 'Cleaning, 18.3 m² in 13 min, 64% battery.',
      tag: 'fancy-vacuum-card',
      states: at({ [VAC]: s('cleaning'), [`sensor.${V}status`]: s('sweeping'), [`sensor.${V}battery_level`]: s('64'), [`sensor.${V}cleaning_area`]: s('1830'), [`sensor.${V}cleaning_time`]: s('760') }),
    },
    { name: 'vacuum-returning', about: 'Heading home.', tag: 'fancy-vacuum-card', states: at({ [VAC]: s('returning'), [`sensor.${V}status`]: s('go charging'), [`sensor.${V}battery_level`]: s('38') }) },
    { name: 'vacuum-error', about: 'Error, status unknown, battery unavailable.', tag: 'fancy-vacuum-card', states: at({ [VAC]: s('error'), [`sensor.${V}status`]: s('unknown'), [`sensor.${V}battery_level`]: s('unavailable') }) },
    { name: 'vacuum-offline', about: 'No vacuum entities.', tag: 'fancy-vacuum-card', states: {} },

    // Music.
    { name: 'music-idle', about: 'Real states: idle, last song shown, volume 100%.', tag: 'fancy-music-card', states: base },
    { name: 'music-playing', about: 'Playing, volume 35%.', tag: 'fancy-music-card', states: at(player('playing', { volume_level: 0.35, media_album_name: 'Wild Cherry (1976)' })) },
    {
      name: 'music-paused-muted',
      about: 'Paused, muted, no cover art, no album.',
      tag: 'fancy-music-card',
      states: at(player('paused', { is_volume_muted: true, entity_picture: null, media_album_name: null, media_title: 'Radio "Rás 2" & more <live>' })),
    },
    { name: 'music-offline', about: 'No speaker entity.', tag: 'fancy-music-card', states: {} },
  ],
} satisfies Fixture;
