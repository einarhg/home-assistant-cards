import { profile } from '../../shared/profile.ts';
import { VACUUM } from '../../shared/vacuum.js';

export const DEFAULTS = {
  name: 'Robot vacuum', sun: profile.devices.sun, area_factor: 1,
  settings: [], toggles: [], kinds: [], dock: [], parts: [],
  ...VACUUM,
};
