// What the settings of a device are called, by its kind.

import { DEFAULTS } from '../../../home/defaults.ts';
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
    hint: 'Also shows it on this tab, if the home has it.',
  },
} as const satisfies LabelsOf<Pick<DeviceSettings['lock'], 'at' | 'at_portrait' | 'tab'>>;

export const RECORD: LabelsOf<NonNullable<DeviceSettings['heater']['record']>> = {
  state: { name: 'What it is doing now', hint: 'A drop-down helper.' },
  since: { name: 'Since when', hint: 'A helper with a date and a time.' },
  calendar: { name: 'History calendar' },
};

/** What is asked of every device, and between that what only this kind has. */
const device = <K extends Kind>(own: Own<K>) => ({ ...about, ...own, ...place }) as LabelsOf<DeviceSettings[K]>;

const module: Label = { name: 'Device module', hint: 'Adds support for this brand.', empty: 'The basics' };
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
      name: 'Its number for each room', hint: 'From the robot’s app. Leave out rooms it must not clean alone.',
    },
    map_id: { name: 'Map for these numbers', hint: 'Warns when the robot makes a new map.', rare: true },
    map: {
      name: 'Where its own map lies on the plan', add: 'Set it up', rare: true,
      hint: 'For robots that report their position. Easiest to set on the floor plan.',
      inside: {
        matrix: { name: 'Its six numbers' },
        dock_radius: { name: 'Dock radius', defaultNumber: DEFAULTS.dockRadius, hint: 'In the robot’s units.' },
      } satisfies LabelsOf<NonNullable<DeviceSettings['vacuum']['map']>>,
    },
  }),
  appliance: device<'appliance'>({
    type: { name: 'Device type', choices: { washer: 'Washer', dryer: 'Dryer', dishwasher: 'Dishwasher' } },
    entity: { name: 'Operating status', hint: 'Its state, or its power in watts.' },
    running_watts: { name: 'It runs above', defaultNumber: DEFAULTS.runningWatts, hint: 'For power sensors.', unit: 'W' },
    module, parameters, entities,
    problems: { name: 'Problem sensors', add: 'Add a sensor' },
    waiting: { name: 'Finished load still inside', hint: 'A helper turned on by an automation. Made by a blueprint.' },
    config_entry: {
      name: 'Integration entry', hint: 'Reloaded when its options are out of date.', rare: true,
    },
  }),
  player: device<'player'>({
    entity: { name: 'Speaker' }, module: { ...module, empty: 'Without a library' },
    main: { name: 'It is the main speaker', hint: 'Shown on the map and room panels.' },
  }),
  tv: device<'tv'>({
    entity: { name: 'TV' },
    also: { name: 'Other players of this TV', hint: 'It is on while any of them is.', add: 'Add a player' },
    turn: { name: 'Which way its screen faces', hint: '0 is down the plan, 90 is left.', unit: '°' },
    width: { name: 'Width of its screen', defaultNumber: DEFAULTS.tvWidthMetres, metres: true },
  }),
  camera: device<'camera'>({
    entity: { name: 'Camera' }, motion: { name: 'Motion' }, person: { name: 'Person detection' },
    direction: { name: 'Which way it looks', hint: '0 is up the plan, 90 is right. Empty draws no cone.', unit: '°' },
    angle: { name: 'How wide it sees', defaultNumber: DEFAULTS.cameraAngle, unit: '°' },
    range: { name: 'How far it sees', defaultNumber: DEFAULTS.cameraRange, unit: 'm' },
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
    travel_seconds: { name: 'How long it takes to open', hint: 'If it doesn’t report its position while moving.', unit: 's' },
  }),
  heater: device<'heater'>({
    entity: { name: 'What turns it on' },
    power: { name: 'Its power', hint: 'A sensor in watts.', classes: ['power'] },
    manual_reset: { name: 'Manual reset after power loss' },
    no_load_watts: { name: 'No draw up to', unit: 'W' },
    report_minutes: { name: 'Reading valid for (minutes)', defaultNumber: DEFAULTS.heaterReportMinutes },
    energy_today: { name: 'Energy today' },
    energy_yesterday: { name: 'Energy yesterday' },
    energy_month: { name: 'Energy this month' },
    current: { name: 'Current' },
    voltage: { name: 'Voltage' },
    heating_watts: { name: 'It is heating above', defaultNumber: DEFAULTS.heatingWatts, unit: 'W' },
    record: {
      name: 'What it is doing', add: 'Set it up',
      hint: 'Heating up, staying warm, cooling down or in use. Needs these helpers and an automation from a blueprint.',
      inside: RECORD,
    },
    use_temperature: { name: 'Temperature for use', unit: '°' },
    standby_temperature: { name: 'Temperature on standby', unit: '°' },
  }),
  person: device<'person'>({ entity: { name: 'Person' } }),
  other: device<'other'>({
    entity: { name: 'Operating status', hint: 'The entity with its state.' }, module, parameters,
    entities: { name: 'Its facts and buttons', hint: 'Name each one: “battery” shows as “Battery 62%”. Buttons, scripts and scenes can be pressed.' },
    controls: { name: 'What can be set on it', hint: 'Switches, numbers and choices. Switches need a second tap.' },
    report_minutes: { name: 'Reading valid for (minutes)', hint: 'Older readings are hidden.', rare: true },
    flows: {
      name: 'The power it measures', add: 'Add a reading', rare: true,
      hint: 'Used by the Energy tab.',
      inside: {
        is: { name: 'What it is', choices: { grid: 'Grid', solar: 'Solar panels', battery: 'Battery', home: 'All that the home uses', load: 'One consumer' } },
        entity: { name: 'Power sensor', hint: 'In W or kW, not kWh.', classes: ['power'] },
        above_zero: {
          name: 'Above 0 means', when: isTwoWay, empty: 'Power is taken',
          hint: 'Taken means from the grid, or charging the battery.',
          choices: { takes: 'Power is taken', gives: 'Power is given' },
        },
        other_way: { name: 'Sensor for the other direction', when: isTwoWay, hint: 'If each direction has its own sensor.', classes: ['power'] },
        name: { name: 'Name', hint: 'If there are several.' },
        apart: { name: 'The home’s meter doesn’t see it', when: ({ is }) => is === 'load', hint: 'Not counted as home consumption.' },
      } satisfies LabelsOf<NonNullable<DeviceSettings['other']['flows']>[number]>,
    },
  }),
};

/** What each kind is called where somebody adds a device. */
export const KINDS: Readonly<Record<Kind, Word>> = {
  vacuum: 'Robot vacuum', appliance: 'Washer, dryer or dishwasher', player: 'Speaker', tv: 'TV', camera: 'Camera', lock: 'Lock', door: 'Sensor of a door',
  cover: 'Curtain or blind', heater: 'Hot tub or water heater', smoke: 'Smoke detector', 'carbon-monoxide': 'Carbon monoxide detector',
  gas: 'Gas detector', leak: 'Leak detector', person: 'Person', other: 'Anything else',
};
export const DEVICE_ICONS: Readonly<Record<Kind, string>> = {
  vacuum: 'mdi:robot-vacuum', appliance: 'mdi:washing-machine', player: 'mdi:speaker', tv: 'mdi:television', camera: 'mdi:cctv',
  lock: 'mdi:lock', door: 'mdi:door',
  cover: 'mdi:curtains', heater: 'mdi:hot-tub', smoke: 'mdi:smoke-detector', 'carbon-monoxide': 'mdi:molecule-co', gas: 'mdi:gas-cylinder',
  leak: 'mdi:water-alert', person: 'mdi:account', other: 'mdi:devices',
};
