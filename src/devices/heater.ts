// A hot tub or another heater: on, and heating when its power says so.

import { numberOf, stateOf } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';
import type { Device } from '../home/home.ts';

/** A hot tub, or the water heater of the home. */
export const heaterIcon = ({ entity, icon }: Pick<Device<'heater'>, 'entity' | 'icon'>) =>
  icon ?? (entity.startsWith('water_heater.') ? 'mdi:water-boiler' : 'mdi:hot-tub');

export function readHeater(hass: HassStates | undefined, { entity, power, heating_watts: watts = 200 }: Device<'heater'>) {
  const state = stateOf(hass, entity);
  const on = !['off', 'unavailable', 'unknown'].includes(state);
  return { on, heating: on && (numberOf(hass, power) ?? 0) > watts };
}
