// floorplan-panel-card: the Home Map (dashboard home-map). The floor plan with lights, radiators, doors,
// curtains, the hot tub, the vacuum, sunlight and motion, the room sheet; above it the top bar with the tabs,
// beside it the side panel (music, weather, vacuum button), and the music popup. In Chores the same plan picks
// rooms for the vacuum.
//
//   card.ts              the card: config, hass, when to redraw, fitting the plan, what the parts share
//                        (extends the shared BaseCard); each part keeps its own state, taps and drawing:
//   map-part.ts            the floor plan: building it, lights, rooms, badges, TV, speaker
//   glow-part.ts           light on the floor from lamps, sun and moon
//   robot-part.ts          the robot vacuum's dot and track
//   header-part.ts         the top bar: clock, summary, warnings
//   tabs-part.ts           the top bar's tabs
//   side-part.ts           the side panel on Home (music, weather, vacuum, three buttons)
//   clean-part.ts          Chores: picking rooms, the vacuum and the washer
//   screens-part.ts        Lights and Climate in place of the plan
//   media-part.ts          the Media tab: the player with the music library, and Movie night
//   sheet-part.ts          the room sheet and its buttons
//   music-part.ts          the player taps and the music popup
//   popup-part.ts        washer, Climate, Movie night and vacuum popups
//   summary.ts           the header's words: alerts and the one-line summary
//   rail.ts              the side panel's own cards as HTML (weather, vacuum button)
//   sheet.ts             the room sheet as HTML
//   music-popup.ts       the music popup's markup and the player icons
//   page.ts              the page around the map (header, chips, sheet, popups)
//   plan.ts              the floor plan drawing: furniture, walls, windows, doors
//   lightmap.ts          light on the floor from lamps, sun and moon, through doorways and windows
//   geometry.ts          the drawn part of the plan, points in polygons
//   vacuum.ts            the robot's position on the plan, its job in words
//   moon.ts              where the moon is
//   actions.ts           routing map taps and holds
//   model.ts             plan state, light targets and coordinates
//   styles.ts            the CSS
//   config.ts            rooms, fixtures and default entities

import { defineCard } from '../../shared/base-card.ts';
import { HomeMap } from './card.ts';

defineCard('floorplan-panel-card', HomeMap, { name: 'Floor plan panel', description: 'Live apartment floor plan with lights, heat, doors and room controls' });
