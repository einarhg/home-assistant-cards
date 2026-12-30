// What the settings of a room are called.

import type { RoomSettings } from '../../../home/settings.ts';
import type { LabelsOf } from './label.ts';

type Alarm = NonNullable<RoomSettings['alarm']>;
type Scene = NonNullable<RoomSettings['favourite_scenes']>[number];

const WEEKEND: LabelsOf<NonNullable<Alarm['weekend']>> = {
  time: { name: 'Its time', hint: 'A helper that keeps a time, without a date.' },
  active: { name: 'On and off', hint: 'A helper that is on while the alarm is set.' },
};
export const ALARM: LabelsOf<Alarm> = {
  ...WEEKEND,
  weekend: { name: 'Another time at the weekend', add: 'Set it up', inside: WEEKEND },
  covers: { name: 'Whether it opens the curtains', hint: 'Each of these is a helper, for what can be changed on the room’s panel.' },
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
  more_lights: { name: 'More lights', hint: 'Lights in the room that are not in that group.', add: 'Add a light' },
  lights_apart: { name: 'Lights excluded from the power button', elsewhere: 'form' },
  climate: { name: 'Thermostat' },
  temperature: { name: 'Temperature', classes: ['temperature'] },
  humidity: { name: 'Humidity', classes: ['humidity'] },
  presence: {
    name: 'Sensors that notice people', hint: 'Somebody is in the room while any of them is on.', add: 'Add a sensor',
    classes: ['occupancy', 'presence', 'motion'],
  },
  favourite_scenes: { name: 'Scenes to show first', add: 'Add a scene', inside: SCENE },
  outdoor: { name: 'It is a balcony, terrace or garden' },
  roofed: { name: 'It has a roof or a balcony above it', when: isOutdoor },
  railing_height: { name: 'Height of its railing', hint: 'Leave it empty for one of glass or bars.', unit: 'm', when: isOutdoor },
  shower: { name: 'Show steam while somebody showers', hint: 'It goes by the humidity.' },
  alarm: {
    name: 'Wake-up alarm', add: 'Set it up', inside: ALARM,
    hint: 'It shows on the room’s own panel. It needs helpers and an automation in Home Assistant, which a blueprint makes.',
  },
  valve: { name: 'How far the radiator is open', hint: 'A sensor in percent.', rare: true },
  scenes: { name: 'How the IDs of its scenes start', hint: 'Without “scene.”. Needed only when they don’t start like the light.', rare: true },
};
