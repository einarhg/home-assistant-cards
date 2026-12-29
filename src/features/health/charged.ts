// Devices whose battery is charged, and never replaced: a car or an electric bike, the battery of the home, a robot that goes to its dock. That it is
// low is a reading like any other, and no work for anybody. Known by what a device has, never by its brand.

import { stateObj } from '../../core/ha.ts';
import type { HassRegistry, HassStates } from '../../core/ha.ts';
import { factsOf } from '../../devices/facts.ts';
import type { EntityFacts } from '../../devices/facts.ts';
import { isVehicle } from '../../devices/vehicle.ts';

type Hass = HassStates & HassRegistry;

/**
 * What stores power for others: how full it is, is what it is for. A reader on the electricity meter measures power too, but the battery that it
 * runs on is only a detail of it, and somebody has to replace that one.
 */
const stores = (entities: readonly EntityFacts[]) => entities.some(({ id, deviceClass }) => id.startsWith('sensor.')
  && (deviceClass === 'energy_storage' || (deviceClass === 'power' && entities.some((one) => one.deviceClass === 'battery' && !one.detail))));

/** Whether its battery is charged by itself or by whoever drives it. */
export function isCharged(hass: Hass, device: string) {
  const { entities } = factsOf(hass, device);
  const charges = entities.some(({ id, deviceClass }) => deviceClass === 'battery_charging' && stateObj(hass, id)?.state === 'on');
  return charges || entities.some(({ id }) => /^(?:vacuum|lawn_mower)\./.test(id)) || stores(entities) || isVehicle({ name: '', entities });
}
