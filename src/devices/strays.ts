// Buttons and switches that the settings name for a machine, and that aren't its own: the Start of the old washer under the state of the new one, or the
// button that starts the device itself anew. A tap would start a machine that nobody looks at, so the cards leave them out until somebody
// has put it right.

import { stateObj } from '../core/ha.ts';
import type { HassRegistry, HassStates } from '../core/ha.ts';
import { factsOf, isCalled } from './facts.ts';
import type { DeviceFacts } from './facts.ts';

type Hass = (HassStates & HassRegistry) | undefined;

/** An entity that does something when somebody taps it, and doesn't only say something. */
export const doesSomething = (entity: string) => /^(?:button|input_button|switch|select|number|script)\./.test(entity);

/** It starts the device itself anew, and no program. */
export const isRestart = (hass: Hass, entity: string) => stateObj(hass, entity)?.attributes?.device_class === 'restart'
  || (doesSomething(entity) && isCalled({ id: entity, key: hass?.entities?.[entity]?.translation_key ?? undefined }, /_(?:restart|reboot)$/));

/**
 * Whether nothing may go to `entity` for the machine that `main` stands for. A plug, a helper or something that presses a button is no machine
 * (`isMachine`), so it may serve any.
 */
export function isStray(hass: Hass, main: string, entity: string, isMachine: (device: DeviceFacts) => boolean) {
  if (!doesSomething(entity)) return false;
  if (isRestart(hass, entity)) return true;
  const [own, other] = [main, entity].map((id) => hass?.entities?.[id]?.device_id);
  return !!own && !!other && own !== other && isMachine(factsOf(hass, other)) && isMachine(factsOf(hass, own));
}
