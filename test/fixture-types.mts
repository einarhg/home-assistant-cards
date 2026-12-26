import type { Settings } from '../config/load.mts';
import type { Config, Extra, Prep, States, Use } from './harness.ts';

interface Action {
  sel: string;
  how: Use;
  wait?: number;
}

interface Controls {
  actions?: Action[];
  controls?: string;
  time?: string;
  wait?: number;
}

export interface Scenario extends Controls {
  name: string;
  about?: string;
  tag?: string;
  config?: Config;
  states: States;
  /** The home in config/ it starts from. The example unless set. */
  base?: 'example' | 'townhouse';
  /** What is different in that home. null: a home without settings. */
  home?: ((settings: Settings) => void) | null;
  hass?: Extra;
  prep?: Prep[];
  viewport?: 'wide' | 'tablet' | 'phone' | 'panel' | 'low' | 'tiny';
}

export interface Fixture extends Controls {
  tag: string;
  scenarios: Scenario[];
  timezone?: string;
  dom?: boolean;
  twice?: boolean;
}
