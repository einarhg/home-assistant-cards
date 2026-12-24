// Each section owns its render inputs, and says whether this home has something for it. Compare the resulting markup
// for small sections. Time-dependent playback and the history chart use keys to avoid rebuilding their DOM.
import { freshNumber } from '../../core/ha.ts';
import { clock } from '../../core/time.ts';
import { isDetector } from '../../devices/detector.ts';
import { playerNow, playerSignature } from '../../features/music/music.ts';
import { actionsOn, devicesOf, mainPlayer } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import type { Section as Picked } from '../../home/settings.ts';
import type { OverviewPanel } from './index.ts';
import { readHealth } from './model.ts';
import * as view from './view.ts';

interface Section {
  has?(home: Home): boolean;
  paused?(card: OverviewPanel): boolean | undefined;
  key?(card: OverviewPanel): string;
  draw(card: OverviewPanel): string;
}

/** A section that shows in every home. */
type Fixed = 'alert' | 'head';
type Name = Picked | Fixed;

const always = (name: Name): name is Fixed => name === 'alert' || name === 'head';

const sections: Record<Name, Section> = {
  alert: { draw: ({ hass, home }) => view.alertSection(hass, home) },
  head: { draw: ({ hass, home }) => view.headSection(hass, home, clock(home)) },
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
    key: ({ hass, home }) => JSON.stringify([playerNow(hass, home), playerSignature(hass, playerNow(hass, home))]),
    draw: ({ hass, home }) => view.musicSection(hass, home),
  },
  laundry: {
    has: (home) => devicesOf(home, 'appliance').length > 0,
    paused: (card) => card.shadowRoot.activeElement?.tagName === 'SELECT',
    draw: ({ laundries }) => laundries.map((laundry) => laundry.render()).join('<hr>'),
  },
  security: {
    has: (home) => home.devices.some((device) => ['lock', 'door', 'cover'].includes(device.kind) || isDetector(device)),
    draw: ({ hass, home }) => view.securitySection(hass, home),
  },
  weather: { has: (home) => !!home.weather, draw: ({ hass, home, feed }) => view.weatherSection(hass, home, feed.data.daily) },
  health: { draw: ({ hass, home }) => view.healthSection(hass, home, readHealth(hass, home)) },
  history: {
    has: (home) => home.chart.length > 0,
    key: ({ hass, home, tempHistory }) => JSON.stringify([
      tempHistory?.end, tempHistory?.err, home.chart.map((h) => freshNumber(hass, h.entity)),
    ]),
    draw: ({ hass, home, tempHistory }) => view.historySection(hass, home, tempHistory),
  },
};

export const allSections = Object.entries(sections) as [Name, Section][];

/** Whether the home wants the section, and has something for it. */
export const isShown = (home: Home, name: Name) =>
  always(name) || (!home.sections || home.sections.includes(name)) && (sections[name].has?.(home) ?? true);
