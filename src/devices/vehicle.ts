// A car, a motorbike or an electric bike among the devices of a home. Its climate, temperature and locks are its own: the first draft must not
// take them for those of the room it is parked in, or its cable for the front door. It is known by what it has, never by its brand.

import { isCalled } from './facts.ts';
import type { DeviceFacts, EntityFacts } from './facts.ts';

const has = (entities: readonly EntityFacts[], domain: string, ends: RegExp) => entities.some((e) => e.id.startsWith(domain + '.') && isCalled(e, ends));
/** It says where it is, or how far it has gone. A router says of any device whether it is connected: that is no place. */
const moves = (entities: readonly EntityFacts[]) => entities.some(({ gps }) => gps) || has(entities, 'sensor', /_(?:odometer|mileage)$/);
/** It has a socket for a charger: its lock holds the cable, and no door. */
const isPluggedIn = (entities: readonly EntityFacts[]) => has(entities, 'binary_sensor', /_(?:charge|charging)_(?:port|cable)$|_plugged_in$/)
  || has(entities, 'lock', /_(?:charge|charging)_(?:port|cable)(?:_lock)?$|_cable_lock$/);
const opens = (entities: readonly EntityFacts[]) => entities.some(({ id }) => /^(?:climate|lock|cover)\./.test(id));
/** Heated and locked as one, with a battery that is no detail of it: no room and no door is all of that. */
const isCabin = (entities: readonly EntityFacts[]) => ['climate.', 'lock.'].every((domain) => entities.some(({ id }) => id.startsWith(domain)))
  && entities.some(({ id, deviceClass, detail }) => id.startsWith('sensor.') && deviceClass === 'battery' && !detail);

/**
 * `entities`: also the hidden ones. Whoever hides where the car is doesn't make a room of it. A phone and a cat's collar move too, and have
 * nothing to open or to plug in.
 */
export const isVehicle = ({ entities }: DeviceFacts) => (moves(entities) ? opens(entities) || isPluggedIn(entities)
  : (isPluggedIn(entities) && opens(entities)) || isCabin(entities));

/** What says most about it: how full it is, or else where it is. */
export const vehicleEntity = ({ entities }: DeviceFacts) => (entities.find((e) => e.id.startsWith('sensor.') && e.deviceClass === 'battery')
  ?? entities.find(({ gps }) => gps) ?? entities[0])?.id;
