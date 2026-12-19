import type { ProfileLayers, ProfileRooms, RawDevices, RawHome, RawPlan } from './profile-schema.ts';

type RequiredDefaults<T, K extends keyof T> = Omit<T, K> & Required<Pick<T, K>>;
type Washer = RequiredDefaults<NonNullable<RawDevices['washer']>, 'errors'>;
type Features = Record<'music' | 'laundry' | 'vacuum' | 'security' | 'weather' | 'history' | 'climate' | 'hotTub' | 'shower', boolean> &
  Record<string, boolean | undefined>;

export interface CompiledHome {
  home: RequiredDefaults<Omit<RawHome, 'labels' | 'features' | 'history'>, 'actions' | 'roomOrder'> & {
    labels: Record<'outside' | 'entry' | 'night' | 'downstairs' | 'doorAction' | 'doorMessage', string> & Record<string, string | undefined>;
    features: Features;
    history: { entity: string; name: string; color?: string }[];
  };
  devices: RequiredDefaults<Omit<RawDevices, 'washer'>, 'sun' | 'curtains' | 'tv'> & {
    washer?: Washer | undefined;
    goodnight?: string | undefined;
    downstairs?: string | undefined;
  };
  rooms: ProfileRooms;
  layers: ProfileLayers;
  plan: RequiredDefaults<RawPlan, 'badges' | 'roles' | 'doors' | 'curtains' | 'vacuum' | 'open' | 'unitsPerMetre' | 'cell'>;
}
