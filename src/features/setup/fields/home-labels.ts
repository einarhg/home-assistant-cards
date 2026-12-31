// What the settings of the home itself, its buttons and its films are called.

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
    name: 'Entity roles', hint: 'The entities that the module asks for by a name of its own.', add: 'Add an entity role',
    inside: { id: { name: 'ID' }, domain: { name: 'Domain', hint: 'What its entity ID starts with, such as sensor.' }, required: { name: 'Required' } },
  },
  parameters: {
    name: 'Parameters', hint: 'Numbers that each device can set for the module.', add: 'Add a parameter',
    inside: { id: { name: 'ID' }, min: { name: 'Lower bound' }, max: { name: 'Upper bound' } },
  },
};

export const HOME: LabelsOf<HomeSettings> = {
  adapters: {
    name: 'Module settings', hint: 'What a private module takes. Its code is in the JSON editor.', add: 'Add a module', inside: ADAPTER,
  },
  collections: { name: 'Collections', elsewhere: 'form', inside: COLLECTION },
  language: { name: 'Language', empty: 'What each person has in their profile' },
  clock: { name: 'Clock', empty: 'What each person has in their profile', choices: { 12: '12 hours', 24: '24 hours [clock]' } },
  main_room: { name: 'Main room', hint: 'It is open first, and on a room panel without a room of its own.', empty: 'The first room with a light' },
  outside: { name: 'Room with the outside reading', hint: 'A balcony, terrace or garden with a sensor.' },
  weather: { name: 'Weather' },
  weather_warnings: { name: 'Official weather warnings', hint: 'An entity that has the warnings for where the home is.' },
  guest_mode: { name: 'Switch for guests', hint: 'The Home Map says when it is on.' },
  photos: {
    name: 'Photos when nobody uses the screen',
    hint: 'They show once nobody has touched it for a while, and a tap takes them away. On the Home Map each screen has its own switch, behind the heart.',
    inside: {
      folder: { name: 'Folder', hint: 'The address of an album or another folder in Home Assistant’s media browser.' },
      minutes: { name: 'Minutes without a touch', hint: '5 without a choice.' },
      off: { name: 'No photos for now', hint: 'Turns them off on every screen, and keeps the folder for later.' },
    } satisfies LabelsOf<NonNullable<HomeSettings['photos']>>,
  },
  tabs: {
    name: 'Tabs of the Home Map', all: true, order: true, 
    hint: 'Each can be left out. Lights, Climate and Chores show when the home has something for them, Security and Energy once they are ticked.',
    choices: { home: 'Home [tab]', lights: 'Lights', climate: 'Climate', chores: 'Chores', security: 'Security', energy: 'Energy' },
  },
  flows_complete: {
    name: 'Every power reading is there', hint: 'The grid, all solar panels and all batteries. Only then do the cards work out what the home uses.',
  },
  climate_modes: { name: 'Modes of the thermostats that have a button', all: true },
  separate_lights: {
    name: 'Lights that stay apart', hint: 'Lights named like “Bed 1” and “Bed 2” count as one, unless “Bed” is here. One on each line.',
  },
  thermostat_low_battery: { name: 'Low battery in thermostats and radiators', hint: '20 without a choice.', unit: '%' },
  time_zone: { name: 'Time zone', hint: 'Like Europe/Paris.', empty: 'As in Home Assistant', rare: true },
  pages: {
    name: 'Where the room panels lead', rare: true,
    inside: {
      panel_home: { name: 'The home button' }, panel_music: { name: 'The music' },
    } satisfies LabelsOf<NonNullable<HomeSettings['pages']>>,
  },
  settings_lock: { name: 'Settings lock', hint: 'A script that keeps two people from saving at the same time. A blueprint makes it.', rare: true },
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
  message: { name: 'What it says once it has run', empty: 'Its name' },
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
  script: { name: 'Script that sets the lights', hint: 'A blueprint makes it, with the other helpers for films.' },
  saved: { name: 'Scene that keeps the lights as they were', hint: 'The script makes it when a film starts, so it may not be there now.' },
  lamps: { name: 'Groups of lamps', hint: 'The script has the same list. When you change it here, change it there too.', add: 'Add a group', inside: LAMPS },
  room: { name: 'Room' },
  tv: { name: 'TV', empty: 'The one in the room for films, or any' },
  player: { name: 'What plays the film', hint: 'A player with its own progress, or the TV itself.' },
  module: { name: 'Module of that player', empty: 'The basics', rare: true },
  levels: { name: 'Where changed levels are kept', hint: 'A text helper.', rare: true },
  mode: { name: 'What is going on', hint: 'A drop-down helper: a film, a break or nothing.', rare: true },
  start_lights: { name: 'Automatic film lights', hint: 'A toggle helper: what is started from the menu gets the film lights. The menu has a switch for it.' },
  start_script: { name: 'Script that starts films', hint: 'A blueprint makes it. With it a film starts even when the screen goes dark after the tap.' },
  artwork: { name: 'Your own drawing', hint: 'An SVG of the room. Without it the menu shows bars.', rare: true },
};
