import type { Fixture } from '../fixture-types.mts';
import { house, registry, s } from '../states.mts';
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
    { name: 'one-room', about: 'Choose a light for a first room without editing JSON.', viewport: 'phone', home: null,
      states: { 'light.demo_kitchen': s('on'), 'climate.demo': s('heat') }, hass: HASS, prep: [{ click: '[data-a=room]' }] },
  ],
} satisfies Fixture;
