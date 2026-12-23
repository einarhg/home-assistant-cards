import { WASHER } from '../../devices/appliance/washer.ts';

export const washerDefaults = {
  op: WASHER.op,
  power_switch: WASHER.powerSwitch,
  power_state: WASHER.power,
  active: WASHER.activeProgram,
  program: WASHER.program,
  progress: WASHER.progress,
  remaining: WASHER.remaining,
  finished: WASHER.finished,
  temp: WASHER.temp,
  spin: WASHER.spin,
  start: WASHER.start,
  pause: WASHER.pause,
  abort: WASHER.abort,
  count: WASHER.count,
  errors: WASHER.errors,
  // also optional: entry_id, the washer's config entry (reloaded to refresh its option lists)
};

export type WasherConfig = typeof washerDefaults & { entry_id?: string };
export interface LaundryConfig {
  washer: WasherConfig;
  laundry?: string | undefined;
}
