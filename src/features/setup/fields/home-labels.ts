// What the settings of the home itself, its buttons and its films are called.

import { DEFAULTS } from '../../../home/defaults.ts';
import type { ActionSettings, Settings } from '../../../home/settings.ts';
import { KINDS } from './device-labels.ts';
import type { LabelsOf } from './label.ts';

type HomeSettings = NonNullable<Settings['home']>;
type Films = NonNullable<Settings['films']>;
type Collection = NonNullable<HomeSettings['collections']>[number];
type Adapter = NonNullable<HomeSettings['adapters']>[number];

const SECTION: LabelsOf<Collection['sections'][number]> = {
  name: { name: 'Name' },
  devices: { name: 'Devices', add: 'Add a device' },
  actions: { name: 'Buttons', add: 'Add a button' },
  links: { name: 'Links', add: 'Add a link', inside: { name: { name: 'Name' }, page: { name: 'Dashboard' } } },
};
export const COLLECTION: LabelsOf<Collection> = {
  id: { name: 'ID', elsewhere: 'itself' },
  name: { name: 'Name' },
  icon: { name: 'Icon' },
  map: { name: 'On the map', hint: 'As a tab after the others.' },
  sections: { name: 'Sections', add: 'Add a section', inside: SECTION },
};
const ADAPTER: LabelsOf<Adapter> = {
  id: { name: 'Private module' },
  kind: {
    name: 'Kind', choices: { vacuum: KINDS.vacuum, appliance: KINDS.appliance, other: KINDS.other, player: KINDS.player, film: 'Movie night' },
  },
  base: { name: 'Base module', hint: 'It does what the private module leaves out.' },
  roles: {
    name: 'Entity roles', hint: 'Entities the module asks for by name.', add: 'Add an entity role',
    inside: { id: { name: 'ID' }, domain: { name: 'Domain', hint: 'The start of its ID, such as sensor.' }, required: { name: 'Required' } },
  },
  parameters: {
    name: 'Parameters', hint: 'Numbers set per device.', add: 'Add a parameter',
    inside: { id: { name: 'ID' }, min: { name: 'Lower bound' }, max: { name: 'Upper bound' } },
  },
};

export const HOME: LabelsOf<HomeSettings> = {
  adapters: {
    name: 'Modules', hint: 'For your private modules. Their code is in the JSON editor.', add: 'Add a module', inside: ADAPTER,
  },
  collections: { name: 'Collections', elsewhere: 'form', inside: COLLECTION },
  language: { name: 'Language', empty: 'Each person’s profile' },
  clock: { name: 'Clock', empty: 'Each person’s profile', choices: { 12: '12 hours', 24: '24 hours [clock]' } },
  main_room: { name: 'Main room', hint: 'Opens first, also on panels without a room.', empty: 'The first room with a light' },
  outside: { name: 'Outside reading', hint: 'A balcony, terrace or garden with a sensor.' },
  weather: { name: 'Weather' },
  weather_warnings: { name: 'Official weather warnings', hint: 'An entity with the warnings for your area.' },
  guest_mode: { name: 'Switch for guests', hint: 'The Home Map says when it is on.' },
  photos: {
    name: 'Idle photos',
    hint: 'Shown when the screen is idle. A tap closes them.',
    inside: {
      folder: { name: 'Folder', hint: 'An album or folder from the media browser.' },
      minutes: { name: 'Minutes without a touch', defaultNumber: DEFAULTS.photoMinutes },
      off: { name: 'No photos for now', hint: 'Off on every screen. The folder is kept.' },
    } satisfies LabelsOf<NonNullable<HomeSettings['photos']>>,
  },
  tabs: {
    name: 'Tabs of the Home Map', all: true, order: true, 
    hint: 'Untick what you don’t need.',
    choices: { home: 'Home [tab]', lights: 'Lights', climate: 'Climate', chores: 'Chores', security: 'Security', energy: 'Energy' },
  },
  flows_complete: {
    name: 'All power readings are set up', hint: 'Grid, solar and batteries. Needed to calculate consumption.',
  },
  climate_modes: { name: 'Thermostat mode buttons', all: true },
  separate_lights: {
    name: 'Lights that stay apart', hint: '“Bed 1” and “Bed 2” count as one light unless “Bed” is listed. One name per line.',
  },
  thermostat_low_battery: { name: 'Low thermostat battery', defaultNumber: DEFAULTS.lowBattery, unit: '%' },
  time_zone: { name: 'Time zone', hint: 'Like Europe/Paris.', empty: 'As in Home Assistant', rare: true },
  pages: {
    name: 'Room panel links', rare: true,
    inside: {
      panel_home: { name: 'The home button' }, panel_music: { name: 'The music' },
    } satisfies LabelsOf<NonNullable<HomeSettings['pages']>>,
  },
  settings_lock: { name: 'Settings lock', hint: 'A script that stops two people saving at once. Made by a blueprint.', rare: true },
  background_style: { name: 'Background style', elsewhere: 'form' },
  ignored_findings: { name: 'Ignored problems', elsewhere: 'form' },
};

export const ACTION: LabelsOf<ActionSettings> = {
  id: { name: 'ID', elsewhere: 'itself' },
  name: { name: 'Name' },
  short: { name: 'Shorter name for the map' },
  run: { name: 'What it runs' },
  icon: { name: 'Icon' },
  colour: { name: 'Colour' },
  message: { name: 'Message after running', empty: 'Its name' },
  confirm: { name: 'Needs a second tap' },
  show: { name: 'Where it shows', all: true, choices: { map: 'On the map', 'room-panel': 'On the room panels' } },
  rooms: { name: 'On the panels of these rooms', all: true },
};

const LAMPS: LabelsOf<NonNullable<Films['lamps']>[number]> = {
  id: { name: 'Lamp', elsewhere: 'itself' },
  name: { name: 'Name' },
  icon: { name: 'Icon' },
  lights: { name: 'Lights', add: 'Add a light' },
  film: { name: 'Brightness during the film', hint: '0 is off.', unit: '%' },
  intermission: { name: 'Brightness in the break', unit: '%' },
};
export const FILMS: LabelsOf<Films> = {
  name: { name: 'What the menu is called', empty: 'Movie night' },
  script: { name: 'Script that sets the lights', hint: 'Made by a blueprint.' },
  saved: { name: 'Scene to restore the lights', hint: 'Created when a film starts.' },
  lamps: { name: 'Groups of lamps', hint: 'Keep this the same as the script’s list.', add: 'Add a group', inside: LAMPS },
  room: { name: 'Room' },
  tv: { name: 'TV', empty: 'The one in that room, or any' },
  player: { name: 'What plays the film', hint: 'A player that shows progress, or the TV.' },
  module: { name: 'Module of that player', empty: 'The basics', rare: true },
  levels: { name: 'Where changed levels are kept', hint: 'A text helper.', rare: true },
  mode: { name: 'What is going on', hint: 'A drop-down helper: film, break or nothing.', rare: true },
  start_lights: { name: 'Automatic film lights', hint: 'A toggle helper. Films started from the menu get the film lights.' },
  start_script: { name: 'Script that starts films', hint: 'Starts films even if the screen turns off. Made by a blueprint.' },
  artwork: { name: 'Your own drawing', hint: 'An SVG of the room. Without it the menu shows bars.', rare: true },
};
