// What the settings of the floor plan are called, and of the whole of the settings.

import { DEFAULTS } from '../../../home/defaults.ts';
import { PLAN_DEFAULTS } from '../../../home/settings.ts';
import type { FloorSettings, Settings } from '../../../home/settings.ts';
import { DEVICE } from './device-labels.ts';
import { ACTION, FILMS, HOME } from './home-labels.ts';
import type { LabelsOf } from './label.ts';
import { ROOM } from './room-labels.ts';

type Plan = NonNullable<Settings['plan']>;
type PlanRoom = FloorSettings['rooms'][string];
type Lamp = NonNullable<PlanRoom['lamps']>[number];
type Beam = NonNullable<Lamp['beams']>[number];
type Opening = NonNullable<FloorSettings['openings']>[number];
type Furniture = NonNullable<FloorSettings['furniture']>[number];

const LAMP: LabelsOf<Lamp> = {
  name: { name: 'Name' },
  icon: { name: 'Icon' },
  lights: { name: 'Lights', add: 'Add a light' },
  glow: { name: 'How far it shines', defaultNumber: DEFAULTS.lampGlow,
    hint: 'About 3 m for a ceiling lamp, 1.3 m for a small one. 0 for none.', metres: true },
  colours: { name: 'Colours of its bulbs', hint: 'For lamps that don’t report them, such as on a plug.', add: 'Add a colour' },
  hide_offline: { name: 'Hide it while it is offline', hint: 'Such as Christmas lights.' },
  hide_bulbs: {
    name: 'Hide its bulbs on the map', hint: 'Only its light shows.',
    when: ({ beams, spots, strip, string }) => !!(beams || spots || strip || string),
  },
  twinkle: { name: 'Its bulbs twinkle', hint: 'As on a Christmas tree.', when: ({ spots }) => !!spots },
  at: { name: 'Its place on the plan', elsewhere: 'plan' },
  strip: { name: 'Where the light strip runs', elsewhere: 'plan' },
  spots: { name: 'Where its bulbs hang', elsewhere: 'plan' },
  beams: {
    name: 'Its spotlights', elsewhere: 'plan',
    inside: { at: { name: 'Where it hangs', elsewhere: 'plan' }, to: { name: 'What it points at', elsewhere: 'plan' } } satisfies LabelsOf<Beam>,
  },
  string: { name: 'Path of a string of lights', hint: 'An SVG path in plan units.', rare: true },
};

export const PLAN_ROOM: LabelsOf<PlanRoom> = {
  tiles: { name: 'Tiles of this colour', empty: 'No tiles' },
  plain: { name: 'A plain floor', hint: 'Where the others have a colour.' },
  windowless: { name: 'No sunlight gets in' },
  joined: { name: 'It is part of an open plan', hint: 'Shares warmth with the other open rooms.' },
  colours_from: { name: 'Takes its colours for heat from', empty: 'Itself' },
  outline: { name: 'Its walls', elsewhere: 'plan' },
  label: { name: 'Where its name goes', elsewhere: 'plan' },
  label_portrait: { name: 'Where its name goes when the plan is turned', elsewhere: 'plan' },
  lamps: { name: 'Lamps', elsewhere: 'plan', inside: LAMP },
  radiator: { name: 'Its radiator', elsewhere: 'plan' },
};

const OPENING: LabelsOf<Opening> = {
  type: { name: 'What it is', choices: { door: 'Door', window: 'Window', gap: 'Doorway without a door' } },
  hinge: { name: 'Hinges', empty: 'At its first end', choices: { from: 'At its first end', to: 'At its other end' }, when: ({ type }) => type === 'door' },
  swing: { name: 'It opens', empty: 'To the left', choices: { left: 'To the left', right: 'To the right' }, when: ({ type }) => type === 'door' },
  leaf: { name: 'It is drawn', empty: 'Closed', choices: { open: 'Open [door]', closed: 'Closed' }, when: ({ type }) => type === 'door' },
  id: { name: 'Door', elsewhere: 'itself' },
  from: { name: 'Its first end', elsewhere: 'plan' },
  to: { name: 'Its other end', elsewhere: 'plan' },
  posts: { name: 'Posts between its panes', elsewhere: 'plan' },
};
const FURNITURE: LabelsOf<Furniture> = {
  symbol: { name: 'What it is', elsewhere: 'form' },
  size: { name: 'Width and depth', elsewhere: 'form' },
  turn: { name: 'Turned by', defaultNumber: DEFAULTS.furnitureTurn, hint: '90 puts its back to the right.', unit: '°' },
  mirror: { name: 'Swap its left and right' },
  at: { name: 'Its place on the plan', elsewhere: 'plan' },
};
const FLOOR: LabelsOf<FloorSettings> = {
  name: { name: 'Name' },
  short: { name: 'Symbol on its button', hint: 'Such as G or 1.' },
  flooring: {
    name: 'What the floors are like', add: 'Give them a colour',
    inside: {
      colour: { name: 'Colour of the floors' }, boards: { name: 'Wooden boards', empty: 'None', choices: { across: 'Across the plan', down: 'Down the plan' } },
    } satisfies LabelsOf<NonNullable<FloorSettings['flooring']>>,
  },
  artwork: { name: 'Your own drawing', hint: 'An SVG in plan units, drawn below the lamps.', rare: true },
  id: { name: 'Floor', elsewhere: 'itself' },
  view: { name: 'The part of the plan that shows', elsewhere: 'plan' },
  walls: {
    name: 'Walls', elsewhere: 'plan',
    inside: {
      outer: { name: 'Outer walls', elsewhere: 'plan' }, inner: { name: 'Walls between rooms', elsewhere: 'plan' },
      railing: { name: 'Railings', elsewhere: 'plan' },
    } satisfies LabelsOf<FloorSettings['walls']>,
  },
  openings: { name: 'Doors and windows', elsewhere: 'plan', inside: OPENING },
  rooms: { name: 'Rooms', elsewhere: 'plan', inside: PLAN_ROOM },
  furniture: { name: 'Furniture', elsewhere: 'plan', inside: FURNITURE },
};
const PLAN: LabelsOf<Plan> = {
  north: { name: 'Which way is north', defaultNumber: PLAN_DEFAULTS.north,
    hint: 'Degrees clockwise from the top. Sets where the sun shines in.', unit: '°' },
  units_per_metre: { name: 'Plan units in a metre', defaultNumber: PLAN_DEFAULTS.units_per_metre, rare: true },
  cell: { name: 'How fine the light is worked out', defaultNumber: PLAN_DEFAULTS.cell,
    hint: 'Smaller values give finer detail but take longer to calculate.', rare: true },
  floors: { name: 'Floors', elsewhere: 'form', inside: FLOOR },
};

/** All of the settings. */
export const SETTINGS: LabelsOf<Settings> = {
  version: { name: 'Version', elsewhere: 'itself' },
  home: { name: 'The home', inside: HOME },
  rooms: { name: 'Rooms', inside: ROOM },
  devices: { name: 'Devices', kinds: DEVICE },
  actions: { name: 'Buttons', inside: ACTION },
  plan: { name: 'Floor plan', inside: PLAN },
  films: { name: 'Films', inside: FILMS },
  texts: { name: 'Texts', elsewhere: 'form' },
  modules: { name: 'Device modules', elsewhere: 'form' },
};
