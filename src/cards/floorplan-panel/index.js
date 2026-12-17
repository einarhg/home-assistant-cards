// floorplan-panel-card: the Home Map (dashboard home-map). The floor plan with lights, radiators, doors,
// curtains, the hot tub, the vacuum, sunlight and motion, the room sheet; above it the summary header,
// beside it the side panel (music, weather, vacuum button, lights), and the music popup.
//
//   card.js              the card: state, drawing the map, taps, timers (extends the shared BaseCard)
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
//   dom.js               finding the control a tap was on
//   styles.js            the CSS
//   config.js            rooms, fixtures and default entities

import { defineCard } from '../../shared/base-card.js';
import { HomeMap } from './card.js';

defineCard('floorplan-panel-card', HomeMap, { name: 'Floor plan panel', description: 'Live apartment floor plan with lights, heat, doors and room controls' });
