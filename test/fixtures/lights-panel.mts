import { townhouse, townhouseStates } from '../townhouse.mts';
import type { Fixture } from '../fixture-types.mts';
import type { TestStates } from '../states.mts';
// Fake HA states for lights-panel-card (dashboard dashboard-test, config: just the type).
// The example lights and scenes (17 Dec 2026, afternoon), with the attributes the card reads.

import { s } from '../states.mts';

const FULL = ['off', 'candle', 'fire', 'prism', 'sparkle', 'opal', 'glisten', 'underwater', 'cosmos', 'sunbeam', 'enchant', 'sunrise', 'sunset'];
const LAMP = ['off', 'candle', 'fire', 'prism', 'sparkle', 'opal', 'glisten'];
const GLOBE = ['off', 'candle', 'sparkle', 'glisten', 'sunrise', 'sunset'];
const CT = ['color_temp'];
const CX = ['color_temp', 'xy'];
const HUE = { min_color_temp_kelvin: 2202, max_color_temp_kelvin: 4000 }; // older Hue bulbs
const HUE2 = { min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6535 };
const amber = { color_mode: 'xy', brightness: 138, rgb_color: [255, 179, 68], hs_color: [35.615, 73.333] };
const quad = { color_mode: 'xy', brightness: 138, rgb_color: [255, 189, 86], hs_color: [36.568, 66.275] };
const ceiling = { color_mode: 'xy', brightness: 255, rgb_color: [255, 236, 186], hs_color: [43.478, 27.059] };
const table = { color_mode: 'color_temp', brightness: 255, rgb_color: [255, 214, 180], hs_color: [26.723, 29.217], color_temp_kelvin: 4329 };
const globe = (b: number) => ({ color_mode: 'color_temp', brightness: b, rgb_color: [255, 147, 40], hs_color: [29.772, 84.328], color_temp_kelvin: 2207, min_color_temp_kelvin: 2202, max_color_temp_kelvin: 4504, effect_list: GLOBE, effect: 'off' });

const L = (state: string, friendly_name: string, supported_color_modes: string[], more: Record<string, unknown> = {}) => s(state, { friendly_name, supported_color_modes, ...more });

const LIGHTS = {
  'light.demo_living_room': L('on', 'Living room', CX, { color_mode: 'xy', brightness: 131, rgb_color: [255, 182, 74], hs_color: [35.801, 70.98], ...HUE, is_hue_group: true,
    entity_id: ['light.demo_extended_color_light_5', 'light.demo_extended_color_light_4_2', 'light.demo_extended_color_light_1_2', 'light.demo_extended_color_light_6_2', 'light.demo_hue_filament_bulb_2', 'light.demo_extended_color_light_3_2', 'light.demo_extended_color_light_2_2', 'light.demo_extended_color_light_7', 'light.demo_extended_color_light_5_2', 'light.demo_hue_filament_bulb_3', 'light.demo_lava_lamp', 'light.demo_extended_color_light_6', 'light.demo_extended_color_light_8', 'light.demo_hue_color_lamp_3', 'light.demo_tv_backlight', 'light.demo_hue_filament_bulb_1'] }),
  'light.demo_hallway': L('on', 'Hallway', CX, { ...amber, ...HUE, entity_id: ['light.demo_extended_color_light_4_2', 'light.demo_extended_color_light_3_2', 'light.demo_extended_color_light_2_2'] }),
  'light.demo_extended_color_light_4_2': L('on', 'Hallway 1', CX, { ...amber, ...HUE }),
  'light.demo_extended_color_light_3_2': L('on', 'Hallway 2', CX, { ...amber, ...HUE }),
  'light.demo_extended_color_light_2_2': L('on', 'Hallway 3', CX, { ...amber, ...HUE }),
  'light.demo_extended_color_light_6': L('on', 'Living room quad 1', CX, { ...quad, ...HUE }),
  'light.demo_extended_color_light_8': L('on', 'Living room quad 2', CX, { ...quad, ...HUE }),
  'light.demo_extended_color_light_5': L('on', 'Living room quad 3', CX, { ...quad, ...HUE }),
  'light.demo_extended_color_light_7': L('on', 'Living room quad 4', CX, { ...quad, ...HUE }),
  'light.demo_extended_color_light_5_2': L('on', 'Living room tri 1', CX, { ...amber, ...HUE }),
  'light.demo_extended_color_light_1_2': L('on', 'Living room tri 2', CX, { ...amber, ...HUE }),
  'light.demo_extended_color_light_6_2': L('on', 'Living room tri 3', CX, { ...amber, ...HUE }),
  'light.demo_hue_filament_bulb_1': L('on', 'Globe 1', CT, globe(83)),
  'light.demo_hue_filament_bulb_2': L('on', 'Globe 2', CT, globe(81)),
  'light.demo_hue_filament_bulb_3': L('on', 'Globe 3', CT, globe(83)),
  'light.demo_hue_color_lamp_3': L('on', 'Floor lamp', CX, { color_mode: 'color_temp', brightness: 69, rgb_color: [255, 138, 18], hs_color: [30.477, 93.047], color_temp_kelvin: 2028, ...HUE2, effect_list: LAMP, effect: 'off' }),
  'light.demo_tv_backlight': L('on', 'TV backlight', CX, { color_mode: 'color_temp', brightness: 255, rgb_color: [255, 138, 17], hs_color: [30.512, 93.472], color_temp_kelvin: 2020, ...HUE2, effect_list: FULL, effect: 'off' }),
  'light.demo_lava_lamp': L('on', 'Lava lamp', CX, { ...amber, ...HUE }),

  'light.demo_kitchen': L('on', 'Kitchen', CX, { color_mode: 'color_temp', brightness: 255, rgb_color: [255, 209, 171], hs_color: [26.769, 32.914], color_temp_kelvin: 4110, ...HUE, is_hue_group: true,
    entity_id: ['light.demo_hue_color_lamp_2', 'light.demo_kitchen_kitchen_ceiling_3', 'light.demo_kitchen_kitchen_ceiling_1', 'light.demo_hue_color_lamp_1', 'light.demo_kitchen_kitchen_ceiling_2', 'light.demo_kitchen_kitchen_ceiling_4'] }),
  'light.demo_kitchen_kitchen_ceiling_1': L('on', 'Kitchen ceiling 1', CX, { ...ceiling, ...HUE }),
  'light.demo_kitchen_kitchen_ceiling_2': L('on', 'Kitchen ceiling 2', CX, { ...ceiling, ...HUE }),
  'light.demo_kitchen_kitchen_ceiling_3': L('on', 'Kitchen ceiling 3', CX, { ...ceiling, ...HUE }),
  'light.demo_kitchen_kitchen_ceiling_4': L('on', 'Kitchen ceiling 4', CX, { ...ceiling, ...HUE }),
  'light.demo_hue_color_lamp_1': L('on', 'Kitchen table 1', CX, { ...table, ...HUE2, effect_list: FULL, effect: 'off' }),
  'light.demo_hue_color_lamp_2': L('on', 'Kitchen table 2', CX, { ...table, ...HUE2, effect_list: FULL, effect: 'off' }),

  'light.demo_bedroom': L('off', 'Bedroom', CX, { ...HUE2, is_hue_group: true, entity_id: ['light.demo_hue_color_spot_1', 'light.demo_dimmable_light_1', 'light.demo_hue_color_spot_2'] }),
  'light.demo_hue_color_spot_1': L('off', 'Bed 1', CX, { ...HUE2, effect_list: FULL }),
  'light.demo_hue_color_spot_2': L('off', 'Bed 2', CX, { ...HUE2, effect_list: FULL }),
  'light.demo_dimmable_light_1': L('off', 'Bedroom wall', ['brightness']),
  'light.demo_bedroom_ceiling': L('off', 'Bedroom ceiling', ['brightness'], { effect_list: ['blink', 'breathe', 'okay', 'channel_change', 'finish_effect', 'stop_effect'] }),

  'light.demo_office': L('off', 'Office', CX, { ...HUE2, is_hue_group: true, entity_id: ['light.demo_hue_play_1', 'light.demo_hue_color_lamp_3_2', 'light.demo_hue_color_lamp_4', 'light.demo_hue_lightstrip_plus_1'] }),
  'light.demo_hue_play_1': L('off', 'Monitor light', CX, { ...HUE2, effect_list: FULL }),
  'light.demo_hue_color_lamp_3_2': L('off', 'Office ceiling', CX, { ...HUE2, effect_list: LAMP }),
  'light.demo_hue_color_lamp_4': L('off', 'Office lamp', CX, { ...HUE2, effect_list: LAMP }),
  'light.demo_hue_lightstrip_plus_1': L('unavailable', 'Desk lightstrip', CX, { ...HUE2, effect_list: LAMP }),

  'light.demo_bathroom': L('off', 'Bathroom', CT, { ...HUE, is_hue_group: true, entity_id: ['light.demo_color_temperature_light_2_2', 'light.demo_hue_smart_plug_1', 'light.demo_color_temperature_light_1_2'] }),
  'light.demo_bathroom_ceiling': L('off', 'Bathroom ceiling', CT, { ...HUE, entity_id: ['light.demo_color_temperature_light_1_2', 'light.demo_color_temperature_light_2_2'] }),
  'light.demo_color_temperature_light_1_2': L('off', 'Bathroom ceiling 1', CT, HUE),
  'light.demo_color_temperature_light_2_2': L('off', 'Bathroom ceiling 2', CT, HUE),
  'light.demo_hue_smart_plug_1': L('off', 'Bathroom mirror', ['onoff']),

  'light.demo_entry': L('off', 'Entry', CX, { ...HUE, is_hue_group: true, entity_id: ['light.demo_extended_color_light_1_3', 'light.demo_extended_color_light_3_3', 'light.demo_extended_color_light_2_3'] }),
  'light.demo_extended_color_light_2_3': L('off', 'Entry 1', CX, HUE),
  'light.demo_extended_color_light_1_3': L('off', 'Entry 2', CX, HUE),
  'light.demo_extended_color_light_3_3': L('off', 'Entry 3', CX, HUE),

  'light.demo_outdoor_stringlight': L('on', 'Outdoor stringlight', ['brightness'], { color_mode: 'brightness', brightness: 3 }),
};

const SCENES: [keyof typeof ROOM_NAMES, string[]][] = [
  ['living_room', ['Concentrate', 'Energize', 'Relax', 'Read', 'Chill:chill_2', 'Rest', 'Nightlight', 'Natural light']],
  ['kitchen', ['Energize', 'Nightlight', 'Relax', 'Read', 'Chill:chill_2', 'Concentrate', 'Rest', 'Natural light']],
  ['bedroom', ['Chill']],
  ['office', ['Relax', 'Chill:chill_2', 'Orange fields', 'Bright']],
  ['bathroom', ['Rest', 'Read', 'Concentrate', 'Relax', 'Nightlight', 'Energize', 'Natural light']],
  ['entry', ['Energize', 'Nightlight', 'Relax', 'Concentrate', 'Rest', 'Read', 'Natural light']],
];
const ROOM_NAMES = { living_room: 'Living room', kitchen: 'Kitchen', bedroom: 'Bedroom', office: 'Office', bathroom: 'Bathroom', entry: 'Entry' };
const scenes: TestStates = {};
SCENES.forEach(([room, list]) => {
  list.forEach((x) => {
    const [name = '', slug] = x.split(':');
    scenes[`scene.demo_${room}_${slug || name.toLowerCase().replace(/ /g, '_')}`] = s('2026-12-16T20:00:00+00:00', { friendly_name: `${ROOM_NAMES[room]} ${name}` });
  });
  scenes[`scene.demo_${room}_off`] = s('2026-12-16T23:10:00+00:00', { friendly_name: `${ROOM_NAMES[room]} off` });
});

const sky = (elevation: number) => ({ 'sun.sun': s(elevation > 0 ? 'above_horizon' : 'below_horizon', { elevation }) });
const base = { ...sky(-2), ...LIGHTS, ...scenes };
const at = (changes: TestStates) => ({ ...base, ...changes });
const allOff = Object.fromEntries(
  Object.entries(LIGHTS).map(([id, st]) => {
    const a = { ...st.attributes };
    ['color_mode', 'brightness', 'rgb_color', 'hs_color', 'color_temp_kelvin', 'effect'].forEach((k) => delete a[k]);
    return [id, s(st.state === 'unavailable' ? 'unavailable' : 'off', a)];
  }),
);

export default {
  tag: 'lights-panel-card',
  controls: '[data-a],button[data-light],button[data-rooms]',
  actions: [{ sel: '[data-light=bar]', how: 'slide' }, { sel: '.rooms [data-i="0"].lvb', how: 'slide' }],
  dom: true,
  wait: 150, // the card redraws 50 ms after a slider is let go
  time: '2026-12-17T15:20:00Z',
  timezone: 'Atlantic/Reykjavik',
  scenarios: [
    { name: 'now', about: 'Demo states at dusk: living room and kitchen on, the rest off, the desk lightstrip unavailable.', states: base },
    { name: 'all-off', about: 'Every light off, daytime.', states: at({ ...allOff, ...sky(20) }) },
    {
      name: 'adjust-lamp',
      about: 'The panel for the floor lamp: brightness, warmth, colour, effect.',
      states: base,
      prep: [{ click: '[data-light=adjust][data-n="3"]' }],
      controls: '.adjust [data-light],.adjust select',
      actions: [{ sel: '.adjust [data-lv]', how: 'slide' }],
    },
    {
      name: 'adjust-bulbs',
      about: 'The panel for the ceiling lamp, four bulbs that have no light group of their own.',
      states: base,
      prep: [{ click: '[data-light=adjust][data-n="0"]' }],
      controls: '.adjust [data-light]',
      actions: [{ sel: '.adjust [data-lv]', how: 'slide' }],
    },
    {
      name: 'adjust-bulb',
      about: 'One bulb of the ceiling lamp, which is white while the others have a colour. It can blink, and another one is offline.',
      states: at({
        'light.demo_extended_color_light_8': L('on', 'Living room quad 2', CX, { ...HUE, color_mode: 'color_temp', brightness: 64, rgb_color: [255, 167, 87],
          hs_color: [28.4, 65.9], color_temp_kelvin: 2702, supported_features: 40 }),
        'light.demo_extended_color_light_7': L('unavailable', 'Living room quad 4', CX, HUE),
      }),
      prep: [{ click: '[data-light=adjust][data-n="0"]' }, { click: '[data-e="light.demo_extended_color_light_8"]' }],
      controls: '.adjust [data-light]',
      actions: [{ sel: '.adjust [data-lv]', how: 'slide' }],
    },
    {
      name: 'adjust-room',
      about: 'The panel for the whole kitchen.',
      states: base,
      prep: [{ click: '.rooms [data-i="0"].lvb' }, { click: '[data-light=adjust][data-n=all]' }],
      controls: '.adjust [data-light]',
      actions: [{ sel: '.adjust [data-lv]', how: 'slide' }],
    },
    {
      name: 'room-kitchen',
      about: 'The kitchen picked in the list.',
      states: base,
      prep: [{ click: '.rooms [data-i="0"].lvb' }],
      controls: '#s-room button[data-light]',
      actions: [{ sel: '#s-room [data-light=bar]', how: 'slide' }],
    },
    {
      name: 'room-hallway',
      about: 'The hallway, which has no light group in the profile: its lamps on the floor plan.',
      states: base,
      prep: [{ click: '.rooms [data-i="2"].lvb' }],
      controls: '#s-room button[data-light]',
      actions: [{ sel: '#s-room [data-light=bar]', how: 'slide' }],
    },
    { name: 'room-one-apart', about: 'The kitchen’s table lamp has a button of its own: the ceiling’s bar is on top, and the table’s below.', states: base, actions: [],
      home: (set) => { set.rooms.kitchen!.lights_apart = [...set.plan!.floors[0]!.rooms.kitchen!.lamps!.at(-1)!.lights]; }, prep: [{ click: '.rooms [data-i="0"].lvb' }] },
    { name: 'room-apart', about: 'The kitchen’s lights each have only a button of their own: its row and its head have no switch.', states: base, actions: [],
      home: (set) => { set.rooms.kitchen!.lights_apart = [set.rooms.kitchen!.light!, ...(set.plan!.floors[0]!.rooms.kitchen!.lamps ?? []).flatMap(({ lights }) => lights)]; }, prep: [{ click: '.rooms [data-i="0"].lvb' }] },
    { name: 'phone', about: 'Phone (portrait).', viewport: 'phone', states: base, actions: [] },
    {
      name: 'phone-room',
      about: 'Phone (portrait) with the kitchen opened over the list.',
      viewport: 'phone',
      states: base,
      prep: [{ click: '.rooms [data-i="0"].lvb' }],
      controls: '[data-a="back"]',
      actions: [],
    },
    {
      name: 'townhouse',
      about: 'Abstract weather behind a room without a group, one that is a switch, no scenes.',
      base: 'townhouse', states: townhouseStates(), hass: townhouse, time: '2026-12-20T15:20:00Z', controls: '[data-a="none"]', actions: [],
    },
  ],
} satisfies Fixture;
