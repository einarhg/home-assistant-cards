// Default config of the lights panel, and the fixed choices it offers.

import { profile } from '../../home/profile.ts';
import { SUN } from '../../home/entities.ts';
import { ROOMS } from '../../home/house.ts';
import { scenePrefix } from '../../devices/light/scenes.ts';

export interface LightRoom {
  /** The room's id in the profile, to find it on the floor plan. */
  id?: string;
  name: string;
  icon?: string | undefined;
  group: string;
  scenes: string;
  extra?: string[];
}

export interface LightsConfig {
  sun: string;
  /** The room shown first. */
  main: string;
  split: string[];
  rooms: LightRoom[];
}

export const DEFAULTS: LightsConfig = {
  sun: SUN,
  main: profile.home.mainRoom,
  // Lights named "<name> 1", "<name> 2"… show as one tile ("Globe" for Globe 1–3), except these names.
  split: profile.home.split ?? [],
  // The rooms' lights: the Hue group, extra lights outside the group, and the prefix of its scenes (scene.<prefix>_*).
  rooms: ROOMS.map((r) => {
    if (!r.light) throw new Error(`Missing light for ${r.id}`);
    return { id: r.id, name: r.name, icon: r.icon, group: r.light, scenes: scenePrefix(r), ...(r.extra ? { extra: r.extra } : {}) };
  }),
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
