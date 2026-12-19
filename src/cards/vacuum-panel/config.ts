import { profile } from '../../shared/profile.ts';
import { VACUUM } from '../../shared/vacuum.ts';

export interface VacuumItem {
  entity: string;
  name: string;
  icon?: string;
  labels?: Record<string, string>;
  left?: string;
  reset?: string;
}
type VacuumDefaults = NonNullable<typeof profile.devices.vacuum>;
export type VacuumConfig = VacuumDefaults & {
  name: string;
  sun: string;
  area_factor: number;
  settings: VacuumItem[];
  toggles: VacuumItem[];
  kinds: VacuumItem[];
  dock: VacuumItem[];
  parts: VacuumItem[];
};

export const DEFAULTS: VacuumConfig = {
  name: 'Robot vacuum', sun: profile.devices.sun, area_factor: 1,
  settings: [], toggles: [], kinds: [], dock: [], parts: [],
  ...VACUUM,
};
