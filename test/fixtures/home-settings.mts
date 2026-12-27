import type { Fixture } from '../fixture-types.mts';
import { house, registry, s, withFilms } from '../states.mts';
// The page of the home's settings: none yet, a mistake, and all in order with a few things to look at.

const HASS = {
  entities: { ...registry, 'lawn_mower.demo_mower': { device_id: 'mower' }, 'lock.demo_back': { device_id: 'back_lock' }, 'light.demo_kitchen': { device_id: 'lamp' } },
  devices: {
    mower: { name: 'Mower', manufacturer: 'Example', model: 'Grass 5', area_id: null }, back_lock: { name: 'Back door lock', area_id: 'kitchen' }, lamp: { name: 'Kitchen light', area_id: 'kitchen' },
  },
  areas: { kitchen: { name: 'Kitchen' } },
  user: { is_admin: true },
};
const states = { ...house(), 'lawn_mower.demo_mower': s('docked'), 'lock.demo_back': s('locked') };

export default {
  tag: 'home-settings-card',
  controls: '[data-a]',
  time: '2026-12-17T00:45:00Z',
  timezone: 'Atlantic/Reykjavik',
  scenarios: [
    { name: 'missing', about: 'A home without settings: an administrator can make a first version.', home: null, states, hass: HASS },
    { name: 'wrong', about: 'Two mistakes: the cards wait, and the page says where they are.', home: (set) => { set.rooms.kitchen!.light = 'kitchen'; Object.assign(set.rooms.office!, { temp: 'sensor.x' }); }, states, hass: HASS },
    { name: 'fine', about: 'No mistakes, and what could be added or built.', states, hass: HASS },
    { name: 'area-gone', about: 'Somebody deleted the area that names a room: the cards work on, and the page says what to add.', home: (set) => { delete set.rooms.office!.name; set.rooms.office!.area = 'study'; }, states, hass: HASS },
    { name: 'resident', about: 'Somebody who is not an administrator reads, and changes nothing.', states, hass: { ...HASS, user: { is_admin: false } } },
    { name: 'phone-draft', about: 'The first version in the editor, on a phone, with what to look at.', viewport: 'phone', home: null, states, hass: HASS, prep: [{ click: '[data-a=draft]' }] },
    { name: 'texts', about: 'Every text of the cards by where it shows, to correct them. This home has its own words for two.', home: (set) => { set.texts = { en: { Chores: 'Housework', Stationworking: 'Emptying' } }; }, states, hass: HASS, prep: [{ click: '[data-a=texts]' }] },
    { name: 'beside', about: 'The dashboards that have the cards, and what the automations do for them.', states: { ...states,
      'automation.demo_laundry': s('on', { friendly_name: 'Laundry waiting', last_triggered: '2026-12-16T21:45:00Z' }) },
    hass: { ...HASS, ws: { 'lovelace/dashboards/list': [{ url_path: 'home-map', title: 'Home' }], 'lovelace/config': { views: [] }, 'search/related': { automation: ['automation.demo_laundry'] } } } },
    { name: 'form-replace', about: 'Another entity in the place of one, with what is most like it first.', viewport: 'phone', states, hass: HASS,
      prep: [{ click: '[data-a=replace][data-entity="light.demo_christmas_light"]' }] },
    { name: 'form-buttons', about: 'The buttons, one of them open.', viewport: 'phone', states, hass: HASS, prep: [{ click: '[data-a=buttons]' }, { click: '[data-do=open]' }] },
    { name: 'form-plan', about: 'The floor plan with a lamp picked: its room, its groups and its lights.', states, hass: HASS,
      prep: [{ click: '[data-a=plan]' }, { click: '.mark[data-room=living][data-lamp="1"]' }] },
    { name: 'form-ignored', about: 'What Home health ignores, and what of it.', viewport: 'phone', states, hass: HASS,
      home: (set) => { set.home!.ignored_findings = ['light.demo_christmas_light', 'sensor.demo_robot_status#stale']; }, prep: [{ click: '[data-a=ignored]' }] },
    { name: 'form-dashboard', about: 'What a ready-made dashboard would have, in a home without a floor plan.', viewport: 'phone', states, hass: HASS,
      home: (set) => { delete set.plan; for (const device of set.devices!) if (device.kind === 'door') delete device.opening; }, prep: [{ click: '[data-a=dashboard]' }] },
    { name: 'one-room', about: 'Choose a light for a first room without editing JSON.', viewport: 'phone', home: null,
      states: { 'light.demo_kitchen': s('on'), 'climate.demo': s('heat') }, hass: HASS, prep: [{ click: '[data-a=room]' }] },
    { name: 'form-background', about: 'The four skies on a phone, with the classic one selected by default.', viewport: 'phone', states, hass: HASS,
      prep: [{ click: '[data-a=background]' }] },
    { name: 'rooms', about: 'The rooms to pick one from, on a phone.', viewport: 'phone', states, hass: HASS, prep: [{ click: '[data-a=rooms]' }] },
    { name: 'form-room', about: 'Everything that a bedroom can have, with the lights to pick from open.', viewport: 'phone', states, hass: HASS,
      prep: [{ click: '[data-a=rooms]' }, { click: '[data-room=bedroom]' }, { click: '[data-do=f-open][data-at="rooms/bedroom/light"]' }] },
    { name: 'form-devices', about: 'The devices, with the fields of the washer.', viewport: 'phone', states, hass: HASS, prep: [{ click: '[data-a=devices]' }, { click: '[data-do=open][data-n="1"]' }] },
    { name: 'form-devices-add', about: 'What Home Assistant has and the settings don’t, and every kind of device.', states, hass: HASS, prep: [{ click: '[data-a=devices]' }, { click: '[data-do=add]' }] },
    { name: 'form-home', about: 'The language, the weather, the tabs and the other settings of the home as a whole.', states, hass: HASS, prep: [{ click: '[data-a=home]' }] },
    { name: 'form-films', about: 'Movie night by hand, with one group of lamps open.', viewport: 'phone', states, hass: HASS,
      home: withFilms, prep: [{ click: '[data-a=films]' }, { click: '[data-do=f-item]' }] },
    { name: 'plan-furniture', about: 'Furniture to choose from, and a bed that is picked.', states, hass: HASS,
      prep: [{ click: '[data-a=plan]' }, { click: '[data-mode=furniture]' }, { click: '.piece' }, { click: '[data-do=new-piece]' }] },
    { name: 'plan-rooms', about: 'The walls and corners of a room to drag, and what else there is to say about it.', states, hass: HASS,
      prep: [{ click: '[data-a=plan]' }, { click: '[data-mode=rooms]' }, { click: '.floor[data-key=living]' }] },
    { name: 'plan-walls', about: 'A door that is picked, on a phone.', viewport: 'phone', states, hass: HASS,
      prep: [{ click: '[data-a=plan]' }, { click: '[data-mode=walls]' }, { click: '.grip.opening' }] },
    { name: 'plan-floors', about: 'The floor and the whole plan, in a home with two floors.', base: 'townhouse', states, hass: HASS,
      home: (set) => { for (const [id, room] of Object.entries(set.rooms)) room.name ??= id; },
      prep: [{ click: '[data-a=plan]' }, { click: '[data-mode=floor]' }, { click: '[data-do=floor][data-floor="1"]' }] },
    { name: 'plan-start', about: 'A home without a floor plan: an LLM first, or the outer walls by hand.', viewport: 'phone', states, hass: HASS,
      home: (set) => { delete set.plan; for (const device of set.devices!) if (device.kind === 'door') delete device.opening; }, prep: [{ click: '[data-a=plan]' }] },
  ],
} satisfies Fixture;
