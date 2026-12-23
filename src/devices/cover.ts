// Curtains, blinds and other covers.

import { attrOf, stateOf } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';

/** How far it is open, 0–100, also for one that only says open or closed. */
export function coverPosition(hass: HassStates | undefined, id: string) {
  const position = parseFloat(String(attrOf(hass, id, 'current_position')));
  return Number.isFinite(position) ? position : stateOf(hass, id) === 'closed' ? 0 : 100;
}
