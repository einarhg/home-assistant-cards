// floorplan-panel-card: the Home Map (dashboard home-map). The map card from floorplan-panel.js
// (window.FloorplanPanelBase) with this file's parts on top: the summary header, the side panel
// (music, weather, vacuum button, lights) and the music popup. Waits for the map's file if it loads
// later.
//
//   card.js      the dashboard parts, as a subclass of the map card
//   styles.js    their CSS
//
// Home Map helpers (rooms, plan geometry, the vacuum test) come from ../floorplan-panel/.

import { withDashboard } from './card.js';

const NAME = 'floorplan-panel-card';

const start = () => {
  const Base = window.FloorplanPanelBase;
  if (!Base || customElements.get(NAME)) return;
  customElements.define(NAME, withDashboard(Base));
  window.customCards = window.customCards || [];
  if (!window.customCards.some((x) => x.type === NAME))
    window.customCards.push({ type: NAME, name: 'Floor plan panel', description: 'Live apartment floor plan with lights, heat, doors and room controls' });
};

if (window.FloorplanPanelBase) start();
else window.addEventListener('floorplan-base-ready', start, { once: true });
