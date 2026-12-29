// Buttons and switches that the settings name for a machine, and that aren't its own: the Start of the old washer under the state of the new one, or the
// button that starts the device itself anew. A tap would start a machine that nobody looks at, so the cards leave them out until somebody
// has put it right.

import { attrOf, stateObj } from '../core/ha.ts';
import type { HassRegistry, HassStates } from '../core/ha.ts';
import { factsOf, isCalled } from './facts.ts';
import type { DeviceFacts } from './facts.ts';

type Hass = (HassStates & HassRegistry) | undefined;

/** An entity that does something when somebody taps it, and doesn't only say something. */
export const doesSomething = (entity: string) => /^(?:button|input_button|switch|select|number|script)\./.test(entity);

/** It starts the device itself anew, and no program. */
export const isRestart = (hass: Hass, entity: string) => stateObj(hass, entity)?.attributes?.device_class === 'restart'
  || (doesSomething(entity) && isCalled({ id: entity, key: hass?.entities?.[entity]?.translation_key ?? undefined }, /_(?:restart|reboot)$/));

/** What the settings name for a machine, and for the others of its kind in the home. */
interface Named { entity: string; entities?: Readonly<Record<string, string>> | undefined }
export interface Machine extends Named { others?: readonly Named[] | undefined }

/** It is known by a plug, which measures or switches it and says nothing of what it is doing. The plug is no machine. */
const isByPlug = (hass: Hass, entity: string) => /^(?:switch|binary_sensor|input_boolean)\./.test(entity)
  || /^[kM]?W$/.test(String(attrOf(hass, entity, 'unit_of_measurement') ?? ''));

/**
 * The device in Home Assistant of another machine that an entity belongs to, if it does. What the settings say of the others of the home comes
 * first, whatever they are called. Else it is one that has all that a machine of this kind has (`isMachine`), such as the old washer. A plug, a
 * helper or something that presses a button is no machine, so it may serve any.
 */
export function otherMachine(hass: Hass, { entity: main, others = [] }: Machine, entity: string, isMachine: (device: DeviceFacts) => boolean) {
  const [own, theirs] = [main, entity].map((id) => hass?.entities?.[id]?.device_id);
  if (!theirs || own === theirs) return undefined;
  const isOf = (other: Named) => hass!.entities![other.entity]?.device_id === theirs
    && (!isByPlug(hass, other.entity) || entity === other.entity || Object.values(other.entities ?? {}).includes(entity));
  if (others.some(isOf)) return theirs;
  return own && !isByPlug(hass, main) && isMachine(factsOf(hass, theirs)) ? theirs : undefined;
}

/** Whether nothing may go to an entity that the settings name for a machine. */
export const isStray = (hass: Hass, machine: Machine, entity: string, isMachine: (device: DeviceFacts) => boolean) =>
  doesSomething(entity) && (isRestart(hass, entity) || !!otherMachine(hass, machine, entity, isMachine));
