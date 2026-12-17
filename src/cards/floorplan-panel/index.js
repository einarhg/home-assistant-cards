// floorplan-panel-card: the Home Map (dashboard home-map). The floor plan with lights, radiators, doors,
// curtains, the hot tub, the vacuum, sunlight and motion, the room sheet; above it the summary header,
// beside it the side panel (music, weather, vacuum button, lights), and the music popup.
//
//   card.js              the map card: drawing the map from HA state, taps, the room sheet
//   dashboard.js         the card registered here: the map card plus the header, side panel and music popup
//   page.js              the page around the map (header, chips, sheet, popups)
//   plan.js              the floor plan drawing, and where light falls through doors and windows
//   geometry.js          the drawn part of the plan, points in polygons
//   light.js             a light fixture's state and colour
//   vacuum.js            the robot's position on the plan
//   moon.js              where the moon is
//   dom.js               finding the control a tap was on
//   styles.js            the map card's CSS; dashboard-styles.js the dashboard parts'
//   config.js            rooms, fixtures and default entities

import { defineCard } from '../../shared/base-card.js';
import { FloorplanPanelCard } from './dashboard.js';

defineCard('floorplan-panel-card', FloorplanPanelCard, { name: 'Floor plan panel', description: 'Live apartment floor plan with lights, heat, doors and room controls' });
