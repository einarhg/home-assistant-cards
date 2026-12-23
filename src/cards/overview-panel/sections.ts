// Each section owns its render inputs, and says whether this home has something for it. Compare the resulting markup
// for small sections. Time-dependent playback and the history chart use keys to avoid rebuilding their DOM.
import { freshNumber } from '../../core/ha.ts';
import { clock } from '../../core/time.ts';
import { lampsOn } from '../../devices/light/lamps.ts';
import { playerSignature } from '../../features/music/music.ts';
import { actionsOn, devicesOf, lampsOf, mainPlayer } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import type { OverviewPanel } from './index.ts';
import { readHealth } from './model.ts';
import * as view from './view.ts';

interface Section {
  has?(home: Home): boolean;
  paused?(card: OverviewPanel): boolean | undefined;
  key?(card: OverviewPanel): string;
  draw(card: OverviewPanel): string;
}

export const sections: Record<string, Section> = {
  alert: { draw: ({ hass, home }) => view.alertSection(hass, home) },
  head: {
    draw: ({ hass, home }) => view.headSection(hass, home, { clock: clock(home.timeZone, hass), lights: lampsOn(hass, lampsOf(home)) }),
  },
  climate: {
    has: (home) => home.rooms.some((room) => room.climate),
    paused: (card) => card.dragging,
    draw: ({ hass, home, targets }) => view.climateSection(hass, home, targets),
  },
  rooms: { has: (home) => home.lit.length > 0, draw: ({ hass, home }) => view.roomsSection(hass, home) },
  actions: { has: (home) => actionsOn(home, 'overview').length > 0, draw: ({ hass, home, confirm }) => view.actionsSection(hass, home, confirm.armed) },
  vacuum: {
    has: (home) => devicesOf(home, 'vacuum').length > 0,
    draw: ({ hass, home, vacuumControl }) => view.vacuumSection(hass, home, (vacuum) => vacuumControl.busy(vacuum)),
  },
  music: {
    has: (home) => !!mainPlayer(home),
    paused: (card) => card.volumeDragging,
    key: ({ hass, home }) => playerSignature(hass, mainPlayer(home)?.entity),
    draw: ({ hass, home }) => view.musicSection(hass, home),
  },
  laundry: {
    has: (home) => devicesOf(home, 'appliance').length > 0,
    paused: (card) => card.shadowRoot.activeElement?.tagName === 'SELECT',
    draw: ({ laundries }) => laundries.map((laundry) => laundry.render()).join('<hr>'),
  },
  security: {
    has: (home) => (['lock', 'door', 'smoke', 'cover'] as const).some((kind) => devicesOf(home, kind).length),
    draw: ({ hass, home }) => view.securitySection(hass, home),
  },
  weather: { has: (home) => !!home.weather, draw: ({ hass, home, feed }) => view.weatherSection(hass, home, feed.data.daily) },
  health: { draw: ({ hass, home }) => view.healthSection(hass, home, readHealth(hass)) },
  history: {
    has: (home) => home.chart.length > 0,
    key: ({ hass, home, tempHistory }) => JSON.stringify([
      tempHistory?.end, tempHistory?.err, home.chart.map((h) => freshNumber(hass, h.entity)),
    ]),
    draw: ({ hass, home, tempHistory }) => view.historySection(hass, home, tempHistory),
  },
};

/** The alert and the header always show; the others when the home has something for them and wants them. */
export const isShown = (home: Home, name: string) =>
  name === 'alert' || name === 'head' || (!home.sections || home.sections.includes(name)) && (sections[name]?.has?.(home) ?? true);
