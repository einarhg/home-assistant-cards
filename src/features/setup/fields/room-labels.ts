// What the settings of a room are called.

import { DEFAULTS } from '../../../home/defaults.ts';
import type { RoomSettings } from '../../../home/settings.ts';
import type { LabelsOf } from './label.ts';

type Alarm = NonNullable<RoomSettings['alarm']>;
type Scene = NonNullable<RoomSettings['favourite_scenes']>[number];

const WEEKEND: LabelsOf<NonNullable<Alarm['weekend']>> = {
  time: { name: 'Its time', hint: 'A time helper.' },
  active: { name: 'On and off', hint: 'A toggle helper.' },
};
export const ALARM: LabelsOf<Alarm> = {
  ...WEEKEND,
  weekend: { name: 'Another time at the weekend', add: 'Set it up', inside: WEEKEND },
  covers: { name: 'Whether it opens the curtains', hint: 'Helpers for the options on the room’s panel.' },
  lights: { name: 'Whether it raises the lights' },
  brightness: { name: 'How bright they get' },
  minutes: { name: 'How many minutes that takes' },
};
const SCENE: LabelsOf<Scene> = {
  entity: { name: 'Scene' }, name: { name: 'Name' }, icon: { name: 'Icon' },
};

const isOutdoor = ({ outdoor }: Readonly<Record<string, unknown>>) => !!outdoor;

export const ROOM: LabelsOf<RoomSettings> = {
  area: { name: 'Area in Home Assistant', elsewhere: 'form' },
  name: { name: 'Room name', elsewhere: 'form' },
  icon: { name: 'Icon', empty: 'As the area' },
  light: { name: 'Light or switch', hint: 'A group with all lights of the room works best.' },
  more_lights: { name: 'More lights', hint: 'Lights not in that group.', add: 'Add a light' },
  lights_apart: { name: 'Lights excluded from the power button', elsewhere: 'form' },
  climate: { name: 'Thermostat' },
  temperature: { name: 'Temperature', classes: ['temperature'] },
  humidity: { name: 'Humidity', classes: ['humidity'] },
  presence: {
    name: 'Sensors that notice people', hint: 'Occupied while any of them is on.', add: 'Add a sensor',
    classes: ['occupancy', 'presence', 'motion'],
  },
  favourite_scenes: { name: 'Scenes to show first', add: 'Add a scene', inside: SCENE },
  outdoor: { name: 'Outdoor space' },
  roofed: { name: 'Covered', when: isOutdoor },
  railing_height: { name: 'Height of its railing', defaultNumber: DEFAULTS.railingHeight, hint: 'Empty for glass or bars.', unit: 'm', when: isOutdoor },
  shower: { name: 'Show steam while somebody showers', hint: 'It goes by the humidity.' },
  alarm: {
    name: 'Wake-up alarm', add: 'Set it up', inside: ALARM,
    hint: 'Shown on the room’s panel. Needs helpers and an automation from a blueprint.',
  },
  valve: { name: 'How far the radiator is open', hint: 'A sensor in percent.', rare: true },
  scenes: { name: 'How the IDs of its scenes start', hint: 'Without “scene.”. Only if they differ from the light’s ID.', rare: true },
};
