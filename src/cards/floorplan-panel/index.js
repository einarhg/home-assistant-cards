// The Home Map's map card (dashboard home-map), in two files: this one, floorplan-panel.js, is the map
// itself; floorplan-panel-ui.js adds the header, side panel and music popup and registers the card as
// floorplan-panel-card. This file hands its class over as window.FloorplanPanelBase and says so with
// a floorplan-base-ready event, so the two files may load in either order.
//
//   card.js      the card class: drawing the map from HA state, taps, the room sheet
//   page.js      the page around the map (header, chips, sheet, popups)
//   plan.js      the floor plan drawing, and where light falls through doors and windows
//   geometry.js  the drawn part of the plan, points in polygons
//   light.js     a light fixture's state and colour
//   vacuum.js    the robot's position on the plan
//   moon.js      where the moon is
//   dom.js       finding the control a tap was on
//   styles.js    the card's CSS
//   config.js    rooms, fixtures and default entities
//   entities.js  entities both files fall back on

import { FloorplanPanelBase } from './card.js';

if (!window.__fpPanelLoaded) {
  window.__fpPanelLoaded = true;
  window.FloorplanPanelBase = FloorplanPanelBase;
  window.dispatchEvent(new Event('floorplan-base-ready'));
}
