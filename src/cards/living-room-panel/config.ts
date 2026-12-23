// What a dashboard may set on the room panel, and how the thermostat's modes look.

export type Page = 'home' | 'lights' | 'movie' | 'music';
export interface PanelOptions {
  page: Page;
  /** The room it hangs in, by its ID in the settings. The home's main room unless set. */
  room?: string;
}

/** Icon and button colour for each thermostat mode. */
export const MODES: Record<string, { icon: string; color: string } | undefined> = {
  off: { icon: 'mdi:power', color: '#8a94ad' },
  auto: { icon: 'mdi:calendar-sync', color: '#4da3ff' },
  heat: { icon: 'mdi:fire', color: '#ff7a3d' },
  cool: { icon: 'mdi:snowflake', color: '#8a94ad' },
  heat_cool: { icon: 'mdi:sun-snowflake-variant', color: '#8a94ad' },
  dry: { icon: 'mdi:water-percent', color: '#8a94ad' },
  fan_only: { icon: 'mdi:fan', color: '#8a94ad' },
};
