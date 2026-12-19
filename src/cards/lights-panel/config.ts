// Default config of the lights panel, and the fixed choices it offers.

import { profile } from '../../shared/profile.ts';
import { SUN } from '../../shared/entities.ts';
import { ROOMS } from '../../shared/house.ts';

export interface LightRoom {
  name: string;
  icon?: string | undefined;
  group: string;
  scenes: string;
  extra?: string[];
}

export interface LightsConfig {
  sun: string;
  split: string[];
  rooms: LightRoom[];
}

export const DEFAULTS: LightsConfig = {
  sun: SUN,
  // Lights named "<name> 1", "<name> 2"… show as one tile ("Globe" for Globe 1–3), except these names.
  split: profile.home.split ?? [],
  // A room card per room: its Hue group, extra lights outside the group, and the prefix of its scenes (scene.<prefix>_*).
  rooms: ROOMS.map((r) => {
    if (!r.light) throw new Error(`Missing light for ${r.id}`);
    return { name: r.name, icon: r.icon, group: r.light, scenes: r.scenes || r.light.replace(/^light\./, ''), ...(r.extra ? { extra: r.extra } : {}) };
  }),
};

/** Hue scene names in the order the room cards list them (others after these, A–Z), with their icons. */
export const SCENE_ORDER = ['energize', 'concentrate', 'bright', 'read', 'natural light', 'chill', 'relax', 'orange fields', 'rest', 'nightlight'];
export const SCENE_ICONS: Record<string, string | undefined> = {
  energize: 'mdi:lightning-bolt',
  concentrate: 'mdi:target',
  bright: 'mdi:brightness-7',
  read: 'mdi:book-open-variant',
  'natural light': 'mdi:white-balance-sunny',
  chill: 'mdi:coffee',
  relax: 'mdi:weather-sunset',
  'orange fields': 'mdi:flower-tulip',
  rest: 'mdi:power-sleep',
  nightlight: 'mdi:weather-night',
};

/** Colour buttons in the adjust sheet: [hue, saturation]. */
export const SWATCHES: readonly [number, number][] = [
  [30, 92],
  [8, 90],
  [340, 80],
  [300, 65],
  [265, 75],
  [230, 85],
  [195, 85],
  [160, 70],
  [120, 70],
  [55, 90],
];

/** White buttons in the adjust sheet: [kelvin, name]; a light shows those within its range. */
export const WHITES: readonly [number, string][] = [
  [2200, 'Candle'],
  [2700, 'Warm'],
  [4000, 'Neutral'],
  [6500, 'Daylight'],
];
