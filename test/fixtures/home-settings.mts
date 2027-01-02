import type { Fixture } from '../fixture-types.mts';
import { films, house, registry, s, withFilms } from '../states.mts';
import type { Settings } from '../../config/load.mts';
// The page of the home's settings: none yet, a mistake, and all in order with a few things to look at.

/** What the script for films was given, before the last group of lamps was added to the settings. */
const TOLD = (() => {
  const settings = { version: 2, rooms: {} } as Settings;
  withFilms(settings);
  const { lamps, levels, mode } = settings.films!;
  return { lamps: lamps!.slice(0, -1), levels_helper: levels, mode_helper: mode, saved: 'demo_movie_before' };
})();
const HASS = {
  entities: { ...registry, 'lawn_mower.demo_mower': { device_id: 'mower' }, 'lock.demo_back': { device_id: 'back_lock' }, 'light.demo_kitchen': { device_id: 'lamp' } },
  devices: {
    mower: { name: 'Mower', manufacturer: 'Example', model: 'Grass 5', area_id: null }, back_lock: { name: 'Back door lock', area_id: 'kitchen' }, lamp: { name: 'Kitchen light', area_id: 'kitchen' },
  },
  areas: { kitchen: { name: 'Kitchen' } },
  user: { is_admin: true },
};
const states = { ...house(), 'lawn_mower.demo_mower': s('docked'), 'lock.demo_back': s('locked') };
/** A new washer beside the old one, and what still uses the old one. */
const newWasher = {
  'sensor.demo_new_washer_machine_state': s('stop', { friendly_name: 'New washer State' }),
  'button.demo_new_washer_start': s('unknown', { friendly_name: 'New washer Start' }),
  'button.demo_new_washer_stop': s('unknown', { friendly_name: 'New washer Stop' }),
  'button.demo_new_washer_quick_pause': s('unknown', { friendly_name: 'New washer Quick pause' }),
  'sensor.demo_new_washer_completion_time': s('2026-12-17T01:30:00Z', { friendly_name: 'New washer Finishes', device_class: 'timestamp' }),
};
/** Things that the cards have no kind for: only readings, a doorbell, a player without a type, a phone and a router. */
const odd = {
  'sensor.demo_solar_power': s('4.2', { friendly_name: 'Solar Power', device_class: 'power', unit_of_measurement: 'kW' }),
  'sensor.demo_solar_today': s('12', { friendly_name: 'Solar Today', device_class: 'energy', unit_of_measurement: 'kWh' }),
  'event.demo_bell_ding': s('2026-12-16T21:45:00Z', { friendly_name: 'Doorbell Ding', device_class: 'doorbell' }),
  'media_player.demo_session': s('playing', { friendly_name: 'Session' }), 'device_tracker.demo_phone': s('home', { friendly_name: 'Phone' }),
  'update.demo_router': s('off', { friendly_name: 'Router Update' }),
};
const oddDevices = { solar: 'Solar array', bell: 'Doorbell', session: 'Film session', phone: 'Phone', router: 'Router' };
const unusual = {
  states: { ...states, ...odd },
  hass: {
    ...HASS,
    entities: { ...HASS.entities, ...Object.fromEntries(Object.keys(odd).map((id) => [id, { device_id: /_(solar|bell|session|phone|router)/.exec(id)![1], platform: 'example_odd' }])) },
    devices: { ...HASS.devices, ...Object.fromEntries(Object.entries(oddDevices).map(([id, name]) => [id, { name, manufacturer: 'Example', area_id: null }])) },
  },
};
const twoWashers = {
  states: { ...states, ...newWasher, 'automation.demo_laundry': s('on', { id: '1700000000001', friendly_name: 'Laundry waiting' }),
    'script.demo_rinse': s('off', { friendly_name: 'Rinse once more' }) },
  hass: {
    ...HASS,
    entities: { ...HASS.entities,
      ...Object.fromEntries(Object.keys(states).filter((id) => id.includes('demo_washing_machine')).map((id) => [id, { device_id: 'old_washer' }])),
      ...Object.fromEntries(Object.keys(newWasher).map((id) => [id, { device_id: 'new_washer' }])) },
    devices: { ...HASS.devices, old_washer: { name: 'Demo washing machine', area_id: null }, new_washer: { name: 'Demo new washer', area_id: 'kitchen' } },
    ws: { 'search/related': { automation: ['automation.demo_laundry'], script: ['script.demo_rinse'] } },
  },
};

export default {
  tag: 'home-settings-card',
  controls: '[data-a]',
  time: '2026-12-17T00:45:00Z',
  timezone: 'Atlantic/Reykjavik',
  scenarios: [
    { name: 'missing', about: 'A home without settings: an administrator can make a first version.', home: null, states, hass: HASS },
    { name: 'wrong', about: 'Two mistakes: the cards wait, and the page says where they are.', home: (set) => { set.rooms.kitchen!.light = 'kitchen'; Object.assign(set.rooms.office!, { temp: 'sensor.x' }); }, states, hass: HASS },
    { name: 'fine', about: 'No mistakes, and what could be added or built.', states, hass: HASS },
    { name: 'power-preview', about: 'A room switch preview with one light left on.', states, hass: HASS,
      prep: [{ click: '[data-a=rooms]' }, { click: '[data-room=living]' }, { click: '[data-topic=lights]' },
        { click: '[name=goes][value="light.demo_lava_lamp"]' }, { click: '[data-do=simulate]' }] },
    { name: 'request-preview', about: 'The repair request before copying.', states, hass: HASS, viewport: 'phone',
      prep: [{ click: '.request summary' }] },
    { name: 'directory', about: 'Advanced tools expanded in the narrow settings directory.', states, hass: HASS,
      viewport: 'phone', prep: [{ click: '.advanced summary' }] },
    { name: 'area-gone', about: 'Somebody deleted the area that names a room: the cards work on, and the page says what to add.', home: (set) => { delete set.rooms.office!.name; set.rooms.office!.area = 'study'; }, states, hass: HASS },
    { name: 'resident', about: 'Somebody who is not an administrator reads, and changes nothing.', states, hass: { ...HASS, user: { is_admin: false } } },
    { name: 'phone-draft', about: 'The first version on a phone: what was found, and each thing to decide.', viewport: 'phone', home: null, states, hass: HASS, prep: [{ click: '[data-a=draft]' }] },
    { name: 'texts', about: 'Every text of the cards by where it shows, to correct them. This home has its own words for two.', home: (set) => { set.texts = { en: { Chores: 'Housework', Stationworking: 'Emptying' } }; }, states, hass: HASS, prep: [{ click: '[data-a=texts]' }] },
    { name: 'beside', about: 'The dashboards that have the cards, and what the automations do for them.', states: { ...states,
      'automation.demo_laundry': s('on', { friendly_name: 'Laundry waiting', last_triggered: '2026-12-16T21:45:00Z' }) },
    hass: { ...HASS, ws: { 'lovelace/dashboards/list': [{ url_path: 'home-map', title: 'Home' }], 'lovelace/config': { views: [] }, 'search/related': { automation: ['automation.demo_laundry'] } } } },
    { name: 'beside-differs', about: 'The script for films has one group of lamps less than the settings.', states: { ...states, ...films() }, home: withFilms,
      hass: { ...HASS, ws: { 'script/config': { config: { variables: TOLD } } } } },
    { name: 'form-replace', about: 'Another entity in the place of one, with what is most like it first.', viewport: 'phone', states, hass: HASS,
      prep: [{ click: '[data-a=replace][data-entity="light.demo_christmas_light"]' }] },
    { name: 'form-buttons', about: 'The buttons, one of them open.', viewport: 'phone', states, hass: HASS, prep: [{ click: '[data-a=buttons]' }, { click: '[data-do=open]' }] },
    { name: 'form-plan', about: 'The full-width floor plan above the selected lamp’s room, groups and lights.', states, hass: HASS,
      prep: [{ click: '[data-a=plan]' }, { click: '.mark[data-room=living][data-lamp="1"]' }] },
    { name: 'form-ignored', about: 'What Home health ignores, and what of it.', viewport: 'phone', states, hass: HASS,
      home: (set) => { set.home!.ignored_findings = ['light.demo_christmas_light', 'sensor.demo_robot_status#stale']; }, prep: [{ click: '[data-a=ignored]' }] },
    { name: 'form-dashboard', about: 'What a ready-made dashboard would have, in a home without a floor plan.', viewport: 'phone', states, hass: HASS,
      home: (set) => { delete set.plan; for (const device of set.devices!) if (device.kind === 'door') delete device.opening; }, prep: [{ click: '[data-a=dashboard]' }] },
    { name: 'one-room', about: 'Choose a light for a first room without editing JSON.', viewport: 'phone', home: null,
      states: { 'light.demo_kitchen': s('on'), 'climate.demo': s('heat') }, hass: HASS, prep: [{ click: '[data-a=room]' }] },
    { name: 'form-background', about: 'The four skies on a phone, with the classic one selected by default.', viewport: 'phone', states, hass: HASS,
      prep: [{ click: '[data-a=background]' }] },
    { name: 'rooms', about: 'Pick a room or drag its handle to reorder the list, on a phone.', viewport: 'phone', states, hass: HASS, prep: [{ click: '[data-a=rooms]' }] },
    { name: 'form-room', about: 'Everything that a bedroom can have, with the lights to pick from open.', viewport: 'phone', states, hass: HASS,
      prep: [{ click: '[data-a=rooms]' }, { click: '[data-room=bedroom]' }, { click: '[data-topic=lights]' }, { click: '[data-do=f-open][data-at="rooms/bedroom/light"]' }] },
    { name: 'form-devices', about: 'The washer settings show the default power threshold when empty.', viewport: 'phone', states, hass: HASS, prep: [{ click: '.task-list [data-a=devices]' }, { click: '[data-do=open][data-n="1"]' }] },
    { name: 'form-device-swap', about: 'Another washer in the place of one: each entity before and after, and what still uses the old one.', viewport: 'phone', ...twoWashers,
      prep: [{ click: '.task-list [data-a=devices]' }, { click: '[data-do=open][data-n="1"]' }, { click: '[data-do=swap]' },
        { pick: { from: '[name=swap]', value: 'sensor.demo_new_washer_machine_state' } }] },
    { name: 'form-devices-add', about: 'What Home Assistant has and the settings don’t, and every kind of device.', states, hass: HASS, prep: [{ click: '.task-list [data-a=devices]' }, { click: '[data-do=add]' }] },
    { name: 'form-devices-find', about: 'The search finds what has no kind too, by its integration or its unit, with the reason.', viewport: 'phone', ...unusual,
      prep: [{ click: '.task-list [data-a=devices]' }, { click: '[data-do=add]' }, { click: '[data-do=every]' }] },
    { name: 'form-device-ask', about: 'What an LLM is told about the washer, to read before it is copied.', viewport: 'phone', ...unusual,
      prep: [{ click: '.task-list [data-a=devices]' }, { click: '[data-do=open][data-n="1"]' }, { click: '[data-do=ask]' }] },
    { name: 'form-home', about: 'The language, the weather, the tabs and the other settings of the home as a whole.', states, hass: HASS, prep: [{ click: '[data-a=home]' }] },
    { name: 'form-collections', about: 'A collection by hand, with the devices and the buttons of its section to pick from.', viewport: 'phone', states, hass: HASS,
      home: (set) => {
        set.actions![0]!.id = 'goodnight';
        set.home!.collections = [{ id: 'evening', name: 'Evening', icon: 'mdi:weather-night', map: true,
          sections: [{ name: 'Before bed', devices: ['front-lock', 'washer'], actions: ['goodnight'], links: [{ name: 'Cameras', page: '/cameras/outside' }] }] }];
      },
      prep: [{ click: '[data-a=collections]' }, { click: '[data-do=open]' }, { click: '[data-do=f-item]' }] },
    { name: 'form-home-modules', about: 'What a private module takes, in a home that has one.', viewport: 'phone', states, hass: HASS,
      home: (set) => {
        set.modules = { 'my-washer': 'export default () => ({})' };
        set.home!.adapters = [{ id: 'my-washer', kind: 'appliance', base: 'general', roles: [{ id: 'drum', domain: 'sensor', required: true }],
          parameters: [{ id: 'cool', min: 60, max: 150 }] }];
      },
      prep: [{ click: '[data-a=home]' }, { click: '[data-topic=modules]' }, { click: '[data-do=f-item]' }] },
    { name: 'form-films', about: 'Movie night by hand, with one group of lamps open.', viewport: 'phone', states, hass: HASS,
      home: withFilms, prep: [{ click: '[data-a=films]' }, { click: '[data-do=f-item]' }] },
    { name: 'plan-furniture', about: 'Furniture to choose from, and a bed that is picked.', states, hass: HASS,
      prep: [{ click: '[data-a=plan]' }, { click: '[data-mode=furniture]' }, { click: '.piece' }, { click: '[data-do=new-piece]' }] },
    { name: 'plan-rooms', about: 'The walls and corners of a room to drag, and what else there is to say about it.', states, hass: HASS,
      prep: [{ click: '[data-a=plan]' }, { click: '[data-mode=rooms]' }, { click: '.floor[data-key=living]' }] },
    { name: 'plan-walls', about: 'A door that is picked, on a phone.', viewport: 'phone', states, hass: HASS,
      prep: [{ click: '[data-a=plan]' }, { click: '[data-mode=walls]' }, { click: '.grip.opening' }] },
    { name: 'plan-floors', about: 'The floor and the whole plan, with numeric defaults in empty fields.', base: 'townhouse', states, hass: HASS,
      home: (set) => { for (const [id, room] of Object.entries(set.rooms)) room.name ??= id; },
      prep: [{ click: '[data-a=plan]' }, { click: '[data-mode=floor]' }, { click: '[data-do=floor][data-floor="1"]' }] },
    { name: 'plan-start', about: 'A home without a floor plan: an LLM first, or the outer walls by hand.', viewport: 'phone', states, hass: HASS,
      home: (set) => { delete set.plan; for (const device of set.devices!) if (device.kind === 'door') delete device.opening; }, prep: [{ click: '[data-a=plan]' }] },
  ],
} satisfies Fixture;
