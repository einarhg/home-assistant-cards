// Each section owns its render inputs. Compare the resulting markup for small sections.
// Time-dependent playback and the history chart use keys to avoid rebuilding their DOM.
import { playerSignature } from '../../shared/music.ts';
import { freshNumber } from '../../shared/outside.ts';
import { clock } from '../../shared/time.ts';
import { lightsOn, readHealth } from './model.ts';
import * as view from './view.ts';

import type { OverviewPanel } from './index.ts';

interface Section {
  paused?(card: OverviewPanel): boolean | undefined;
  key?(card: OverviewPanel): string;
  draw(card: OverviewPanel): string;
}

export const sections: Record<string, Section> = {
  alert: { draw: ({ hass, config }) => view.alertSection(hass, config) },
  head: {
    draw: ({ hass, config }) => view.headSection(hass, config, { clock: clock(config.time_zone, hass), lights: lightsOn(hass) }),
  },
  climate: {
    paused: (card) => card.dragging,
    draw: ({ hass, config, targets }) => view.climateSection(hass, config, targets),
  },
  rooms: { draw: ({ hass, config }) => view.roomsSection(hass, config) },
  actions: { draw: ({ hass, config }) => view.actionsSection(hass, config) },
  vacuum: { draw: ({ hass, config, vacuumControl }) => view.vacuumSection(hass, config, vacuumControl.busy) },
  music: {
    paused: (card) => card.volumeDragging,
    key: ({ hass, config }) => playerSignature(hass, config.player),
    draw: ({ hass, config }) => view.musicSection(hass, config),
  },
  laundry: {
    paused: (card) => card.shadowRoot.activeElement?.tagName === 'SELECT',
    draw: ({ laundry }) => laundry.render(),
  },
  security: { draw: ({ hass, config }) => view.securitySection(hass, config) },
  weather: { draw: ({ hass, config, feed }) => view.weatherSection(hass, config, feed.data.daily) },
  health: { draw: ({ hass, config }) => view.healthSection(hass, config, readHealth(hass)) },
  history: {
    key: ({ hass, config, tempHistory }) => JSON.stringify([
      tempHistory?.end, tempHistory?.err, config.history.map((h) => freshNumber(hass, h.entity)),
    ]),
    draw: ({ hass, config, tempHistory }) => view.historySection(hass, config, tempHistory),
  },
};
