// floorplan-panel-card: the Home Map (dashboard home-map). The floor plan with lights, radiators, doors,
// curtains, the hot tub, the vacuum, sunlight and motion, the room sheet; above it the summary header,
// beside it the side panel (music, weather, vacuum button, lights), and the music popup.
//
//   card.ts              the card: config, hass, when to redraw, fitting the plan, what the parts share
//                        (extends the shared BaseCard); each part keeps its own state, taps and drawing:
//   map-part.ts            the floor plan: building it, lights, rooms, badges, TV, speaker
//   glow-part.ts           light on the floor from lamps, sun and moon
//   robot-part.ts          the robot vacuum's dot and track
//   header-part.ts         the top bar: clock, summary, chips
//   side-part.ts           the side panel (music, weather, vacuum, lights) and the top bar's taps
//   sheet-part.ts          the room sheet and its buttons
//   music-part.ts          the player taps and the music popup
//   popup-part.ts        washer, Climate and Movie night popups
//   summary.ts           the header's words: alerts and the one-line summary
//   rail.ts              the side panel's cards as HTML (music, weather, vacuum, lights)
//   sheet.ts             the room sheet as HTML
//   music-popup.ts       the music popup's markup and the player icons
//   page.ts              the page around the map (header, chips, sheet, popups)
//   plan.ts              the floor plan drawing: furniture, walls, windows, doors
//   lightmap.ts          light on the floor from lamps, sun and moon, through doorways and windows
//   geometry.ts          the drawn part of the plan, points in polygons
//   light.ts             a light fixture's state and colour
//   vacuum.ts            the robot's position on the plan, its job in words
//   moon.ts              where the moon is
//   actions.ts           routing map taps and holds
//   model.ts             plan state, light targets and coordinates
//   styles.ts            the CSS
//   config.ts            rooms, fixtures and default entities

import { defineCard } from '../../shared/base-card.ts';
import { HomeMap } from './card.ts';

defineCard('floorplan-panel-card', HomeMap, { name: 'Floor plan panel', description: 'Live apartment floor plan with lights, heat, doors and room controls' });
