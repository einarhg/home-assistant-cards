// floorplan-panel-card: the Home Map. The floor plan with lights, radiators, doors, curtains, robots, sunlight and motion,
// the room sheet; above it the top bar with the tabs, beside it the side panel (music, weather, vacuums, buttons), and
// the music popup. In Climate the same plan shows how warm the rooms are, in Chores it picks rooms for the vacuum.
//
//   card.ts              the card: floor, hass, when to redraw, fitting the plan, what the parts share
//                        (extends the shared BaseCard); each part keeps its own state, taps and drawing:
//   map-part.ts            the floor plan: lights, rooms, TV
//   glow-part.ts           light on the floor from lamps, sun and moon
//   robot-part.ts          a robot vacuum's dot and track
//   header-part.ts         the top bar: clock, summary, warnings
//   tabs-part.ts           the top bar's tabs
//   side-part.ts           the side panel on Home
//   climate-part.ts        Climate: how warm the rooms are, and the room picked
//   clean-part.ts          Chores: picking rooms, the vacuum and the appliances
//   screens-part.ts        Lights in place of the plan
//   media-part.ts          the Media tab: the player with the music library, and films
//   sheet-part.ts          the room sheet and its buttons
//   music-part.ts          the player taps and the music popup
//   popup-part.ts          appliances, Climate, films and vacuum popups
//   plan-view.ts         the plan as HTML: the drawing, names, light buttons
//   labels.ts            what a room's name says, and its colour
//   badges.ts            the devices on the plan
//   rail.ts              the side panel's own cards as HTML (weather, vacuum buttons, the home's buttons)
//   sheet.ts             the room sheet as HTML
//   music-popup.ts       the music popup's markup
//   page.ts              the page around the map (header, floors, sheet, popups)
//   track.ts             a robot's place and track on the plan
//   actions.ts           routing map taps and holds
//   model.ts             plan state, light targets and coordinates
//   styles.ts            the CSS, put together from the *-styles.ts

import { defineCard } from '../../ui/base-card.ts';
import { HomeMap } from './card.ts';

defineCard('floorplan-panel-card', HomeMap, { name: 'Home Map', description: 'A live floor plan with lights, heat, doors, robots and room controls' });
