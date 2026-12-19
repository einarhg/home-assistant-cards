// floorplan-panel-card: the Home Map (dashboard home-map). The floor plan with lights, radiators, doors,
// curtains, the hot tub, the vacuum, sunlight and motion, the room sheet; above it the summary header,
// beside it the side panel (music, weather, vacuum button, lights), and the music popup.
//
//   card.js              the card: config, hass, when to redraw, fitting the plan, what the parts share
//                        (extends the shared BaseCard); each part keeps its own state, taps and drawing:
//   map-part.js            the floor plan: building it, lights, rooms, badges, TV, speaker
//   glow-part.js           light on the floor from lamps, sun and moon
//   robot-part.js          the robot vacuum's dot and track
//   header-part.js         the top bar: clock, summary, chips
//   side-part.js           the side panel (music, weather, vacuum, lights) and the top bar's taps
//   sheet-part.js          the room sheet and its buttons
//   music-part.js          the player taps and the music popup
//   laundry-part.js        the laundry popup
//   summary.js           the header's words: alerts and the one-line summary
//   rail.js              the side panel's cards as HTML (music, weather, vacuum, lights)
//   sheet.js             the room sheet as HTML
//   music-popup.js       the music popup's markup and the player icons
//   page.js              the page around the map (header, chips, sheet, popups)
//   plan.js              the floor plan drawing: furniture, walls, windows, doors
//   lightmap.js          light on the floor from lamps, sun and moon, through doorways and windows
//   geometry.js          the drawn part of the plan, points in polygons
//   light.js             a light fixture's state and colour
//   vacuum.js            the robot's position on the plan, its job in words
//   moon.js              where the moon is
//   actions.js           routing map taps and holds
//   model.js             plan state, light targets and coordinates
//   styles.js            the CSS
//   config.js            rooms, fixtures and default entities

import { defineCard } from '../../shared/base-card.ts';
import { HomeMap } from './card.js';

defineCard('floorplan-panel-card', HomeMap, { name: 'Floor plan panel', description: 'Live apartment floor plan with lights, heat, doors and room controls' });
