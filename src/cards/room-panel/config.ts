// What a dashboard may set on the room panel, and how the thermostat's modes look.

import { ACTIVE, HEAT } from '../../ui/styles.ts';
import type { Home } from '../../home/home.ts';

export type Page = 'home' | 'lights' | 'covers' | 'alarm' | 'movie' | 'music' | 'rest';
export interface PanelOptions {
  page: Page;
  /** The room it hangs in, by its ID in the settings. The home's main room unless set. */
  room?: string;
  /** What isn't on this panel, although the home has it. */
  hide?: readonly typeof HIDES[number][];
}
export const HIDES = ['films', 'music', 'photos'] as const;

/** The home as a panel shows it: without what it hides. */
export const homeWithout = (home: Home, hide: NonNullable<PanelOptions['hide']>): Home => ({
  ...home,
  films: hide.includes('films') ? undefined : home.films,
  photos: hide.includes('photos') ? undefined : home.photos,
  devices: hide.includes('music') ? home.devices.filter(({ kind }) => kind !== 'player') : home.devices,
});

/** Icon and button colour for each thermostat mode. */
export const MODES: Record<string, { icon: string; color: string } | undefined> = {
  off: { icon: 'mdi:power', color: '#8a94ad' },
  auto: { icon: 'mdi:calendar-sync', color: '#4da3ff' },
  heat: { icon: 'mdi:fire', color: HEAT },
  cool: { icon: 'mdi:snowflake', color: ACTIVE },
  heat_cool: { icon: 'mdi:sun-snowflake-variant', color: '#8a94ad' },
  dry: { icon: 'mdi:water-percent', color: '#8a94ad' },
  fan_only: { icon: 'mdi:fan', color: '#8a94ad' },
};
