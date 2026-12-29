// floorplan-panel-card: the Home Map. The floor plan with lights, radiators, doors, curtains, robots, sunlight and motion,
// the room sheet; above it the top bar with the tabs, beside it the side panel (music, weather, vacuums, buttons). In Lights
// the same plan shows only light, in Climate how warm the rooms are, and in Chores it picks rooms for the vacuum.
//
//   card.ts              the card: floor, hass, when to redraw, what the parts share
//                        (extends the shared BaseCard); each part keeps its own state, taps and drawing:
//   map-part.ts            the floor plan: lights, rooms, TV
//   glow-part.ts           light on the floor from lamps, sun and moon
//   robot-part.ts          a robot vacuum's dot and track
//   header-part.ts         the top bar: clock, summary, warnings
//   tabs-part.ts           the top bar's tabs
//   side-part.ts           the side panel on Home
//   lights-part.ts         Lights: how bright the rooms are, the room picked, and all of them over the plan
//   climate-part.ts        Climate: how warm the rooms are, the room picked, and every room's day over the plan
//   clean-part.ts          Chores: picking rooms, the vacuum and the appliances
//   device-tab-part.ts     Security and Energy: the devices that belong there, for a home that picks these tabs
//   media-part.ts          music and films in the side panel, and the library over the plan
//   overlay-part.ts        what can lie over the plan, one thing at a time
//   sheet-part.ts          the room sheet and its buttons
//   music-part.ts          which speaker it controls, and the player's taps
//   popup-part.ts          a robot's settings, dock and upkeep
//   screen-part.ts         the size of the plan and its layout for this screen, and where popups go
//   plan-view.ts         the plan: the drawing, names, light buttons
//   labels.ts            what a room's name says, and its colour
//   room-tiles.ts        a tile for each room over the plan, and how what is on the plan flies there and back
//   badges.ts            the devices on the plan
//   rail.ts              the side panel's own cards (weather, vacuum buttons, the home's buttons)
//   sheet.ts             what is in the room sheet
//   device-rows.ts       a device as a row, in the room sheet and elsewhere
//   page.ts              the page, with a place for each part to draw in
//   track.ts             a robot's place and track on the plan
//   actions.ts           routing map taps and holds
//   model.ts             plan state, light targets and coordinates
//   styles.ts            the CSS, put together from the *-styles.ts

import { defineCard } from '../../ui/base-card.ts';
import { HomeMap } from './card.ts';
import { PlanPreview } from './preview.ts';

if (!customElements.get('home-plan-preview')) customElements.define('home-plan-preview', PlanPreview);

defineCard('floorplan-panel-card', HomeMap, { name: 'Home Map', description: 'A live floor plan with lights, heat, doors, robots and room controls' });
