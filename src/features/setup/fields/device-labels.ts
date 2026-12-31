// What the settings of a device are called, by its kind.

import type { Word } from '../../../core/languages.ts';
import type { Kind } from '../../../home/home.ts';
import type { DeviceSettings } from '../../../home/settings.ts';
import type { Label, LabelsOf } from './label.ts';

type Shared = 'id' | 'kind' | 'name' | 'icon' | 'room' | 'at' | 'at_portrait' | 'tab';
type Own<K extends Kind> = LabelsOf<Omit<DeviceSettings[K], Shared>>;

const about = {
  id: { name: 'Device', elsewhere: 'itself' },
  kind: { name: 'Kind', elsewhere: 'itself' },
  name: { name: 'Name', hint: 'A short name fits best.' },
  icon: { name: 'Icon', empty: 'The usual one' },
  room: { name: 'Room', hint: 'Its controls are in that room.' },
} as const satisfies LabelsOf<Pick<DeviceSettings['lock'], Exclude<Shared, 'at' | 'at_portrait' | 'tab'>>>;
const place = {
  at: { name: 'Its place on the plan', elsewhere: 'plan' },
  at_portrait: { name: 'Its place when the plan is turned', elsewhere: 'plan' },
  tab: {
    name: 'Tab of the Home Map', empty: 'The usual one', choices: { security: 'Security', energy: 'Energy' },
    hint: 'It shows there besides its room, once the home has that tab. Locks, doors and detectors are on Security without a choice.',
  },
} as const satisfies LabelsOf<Pick<DeviceSettings['lock'], 'at' | 'at_portrait' | 'tab'>>;

export const RECORD: LabelsOf<NonNullable<DeviceSettings['heater']['record']>> = {
  state: { name: 'What it is doing now', hint: 'A drop-down helper.' },
  since: { name: 'Since when', hint: 'A helper with a date and a time.' },
  calendar: { name: 'Calendar with what it was doing before' },
};

/** What is asked of every device, and between that what only this kind has. */
const device = <K extends Kind>(own: Own<K>) => ({ ...about, ...own, ...place }) as LabelsOf<DeviceSettings[K]>;

const module: Label = { name: 'Device module', hint: 'What knows this brand. Without one the basics work.', empty: 'The basics' };
const parameters: Label = { name: 'Parameters', rare: true, when: d => !!d.module || !!d.parameters,
  inside: { id: { name: 'ID' }, value: { name: 'Parameter value' } } };
const entities: Label = { name: 'Its other entities' };
/** Power goes through it in both directions. */
const isTwoWay: Label['when'] = ({ is }) => is === 'grid' || is === 'battery';
const danger = (classes: string): Pick<Own<'smoke'>, 'entity'> => ({ entity: { name: 'Sensor', hint: 'It is on in danger.', classes: [classes] } });

export const DEVICE: { readonly [K in Kind]: LabelsOf<DeviceSettings[K]> } = {
  vacuum: device<'vacuum'>({
    entity: { name: 'Robot vacuum' }, module, parameters, entities,
    rooms: {
      name: 'Its number for each room', hint: 'The robot’s app says which number a room has on its map. Leave out a room that it must not clean on its own.',
    },
    map_id: { name: 'Which of its maps these numbers are for', hint: 'The cards warn when the robot has made another map.', rare: true },
    map: {
      name: 'Where its own map lies on the plan', add: 'Set it up', rare: true,
      hint: 'For a robot that says where it is. On the floor plan you can work this out by putting the robot where it stands.',
      inside: {
        matrix: { name: 'Its six numbers' },
        dock_radius: { name: 'How close to the dock counts as being there', hint: 'In the robot’s own units. 300 without a choice.' },
      } satisfies LabelsOf<NonNullable<DeviceSettings['vacuum']['map']>>,
    },
  }),
  appliance: device<'appliance'>({
    type: { name: 'Device type', choices: { washer: 'Washer', dryer: 'Dryer', dishwasher: 'Dishwasher' } },
    entity: { name: 'Operating status', hint: 'What says what it is doing: its state, or its power in watts.' },
    running_watts: { name: 'It runs above', hint: 'Only for a sensor in watts. 5 without a choice.', unit: 'W' },
    module, parameters, entities,
    problems: { name: 'Sensors that are on when something is wrong', add: 'Add a sensor' },
    waiting: { name: 'Whether the finished load is still inside', hint: 'A helper that an automation turns on. A blueprint makes that automation.' },
    config_entry: {
      name: 'Its entry in Home Assistant’s integrations', hint: 'The cards load it anew when its lists of options are out of date.', rare: true,
    },
  }),
  player: device<'player'>({
    entity: { name: 'Speaker' }, module: { ...module, empty: 'Without a library' },
    main: { name: 'It is the main speaker', hint: 'That one is on the map and the room panels.' },
  }),
  tv: device<'tv'>({
    entity: { name: 'TV' },
    also: { name: 'Other players that are the same TV', hint: 'It is on while any of them is.', add: 'Add a player' },
    turn: { name: 'Which way its screen faces', hint: '0 is down the plan, and 90 to the left. With this it is drawn on the plan.', unit: '°' },
    width: { name: 'Width of its screen', metres: true },
  }),
  lock: device<'lock'>({ entity: { name: 'Lock' } }),
  door: device<'door'>({
    entity: { name: 'Sensor', hint: 'It is on while the door is open.', classes: ['door', 'opening', 'garage_door', 'window'] },
    opening: { name: 'Which door on the plan it is' },
    inside: { name: 'It is a door inside the home', hint: 'An open one is no warning.' },
  }),
  smoke: device<'smoke'>(danger('smoke')),
  'carbon-monoxide': device<'carbon-monoxide'>(danger('carbon_monoxide')),
  gas: device<'gas'>(danger('gas')),
  leak: device<'leak'>(danger('moisture')),
  cover: device<'cover'>({
    entity: { name: 'Curtain or blind' },
    line: { name: 'Where it hangs on the plan', elsewhere: 'plan' },
    colour: { name: 'Colour on the plan', empty: 'Linen' },
    travel_seconds: { name: 'How long it takes to open', hint: 'Only for one that doesn’t say where it is on the way.', unit: 's' },
  }),
  heater: device<'heater'>({
    entity: { name: 'What turns it on' },
    power: { name: 'Its power', hint: 'A sensor in watts.', classes: ['power'] },
    manual_reset: { name: 'Manual reset after power loss' },
    no_load_watts: { name: 'No draw up to', unit: 'W' },
    report_minutes: { name: 'Reading valid for (minutes)' },
    energy_today: { name: 'Energy today' },
    energy_yesterday: { name: 'Energy yesterday' },
    energy_month: { name: 'Energy this month' },
    current: { name: 'Current' },
    voltage: { name: 'Voltage' },
    heating_watts: { name: 'It is heating above', hint: '200 without a choice.', unit: 'W' },
    record: {
      name: 'What it is doing', add: 'Set it up',
      hint: 'Whether it is heating up, staying warm, cooling down or in use. An automation works that out, which a blueprint makes with these helpers.',
      inside: RECORD,
    },
    use_temperature: { name: 'Temperature for use', unit: '°' },
    standby_temperature: { name: 'Temperature on standby', unit: '°' },
  }),
  person: device<'person'>({ entity: { name: 'Person' } }),
  other: device<'other'>({
    entity: { name: 'Operating status', hint: 'What says what it is doing.' }, module, parameters,
    entities: { name: 'Its facts and buttons', hint: 'Give each a name: “battery” shows as “Battery 62%”. A button, script or scene becomes a button.' },
    controls: { name: 'What can be set on it', hint: 'A switch, a number or a choice, each with a name. A switch waits for a second tap.' },
    report_minutes: { name: 'Reading valid for (minutes)', hint: 'Without news for longer, the cards say so and no longer show the reading.', rare: true },
    flows: {
      name: 'The power it measures', add: 'Add a reading', rare: true,
      hint: 'The tab Energy shows from these what the home uses, and where it comes from.',
      inside: {
        is: { name: 'What it is', choices: { grid: 'Grid', solar: 'Solar panels', battery: 'Battery', home: 'All that the home uses', load: 'One consumer' } },
        entity: { name: 'Power sensor', hint: 'In W or kW. One in kWh counts energy, and can’t say what flows now.', classes: ['power'] },
        above_zero: {
          name: 'Above 0 means', when: isTwoWay, empty: 'Power is taken',
          hint: 'The home takes power from the grid, or the battery charges. Or the other way round.',
          choices: { takes: 'Power is taken', gives: 'Power is given' },
        },
        other_way: { name: 'Sensor for the other direction', when: isTwoWay, hint: 'Only where each direction has a sensor of its own.', classes: ['power'] },
        name: { name: 'Name', hint: 'Only where there are several of a kind.' },
        apart: { name: 'The home’s meter doesn’t see it', when: ({ is }) => is === 'load', hint: 'Then it is no part of what the home uses.' },
      } satisfies LabelsOf<NonNullable<DeviceSettings['other']['flows']>[number]>,
    },
  }),
};

/** What each kind is called where somebody adds a device. */
export const KINDS: Readonly<Record<Kind, Word>> = {
  vacuum: 'Robot vacuum', appliance: 'Washer, dryer or dishwasher', player: 'Speaker', tv: 'TV', lock: 'Lock', door: 'Sensor of a door',
  cover: 'Curtain or blind', heater: 'Hot tub or water heater', smoke: 'Smoke detector', 'carbon-monoxide': 'Carbon monoxide detector',
  gas: 'Gas detector', leak: 'Leak detector', person: 'Person', other: 'Anything else',
};
export const DEVICE_ICONS: Readonly<Record<Kind, string>> = {
  vacuum: 'mdi:robot-vacuum', appliance: 'mdi:washing-machine', player: 'mdi:speaker', tv: 'mdi:television', lock: 'mdi:lock', door: 'mdi:door',
  cover: 'mdi:curtains', heater: 'mdi:hot-tub', smoke: 'mdi:smoke-detector', 'carbon-monoxide': 'mdi:molecule-co', gas: 'mdi:gas-cylinder',
  leak: 'mdi:water-alert', person: 'mdi:account', other: 'mdi:devices',
};
