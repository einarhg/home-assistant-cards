// Who is home.

import { isMissing, stateOf } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';
import { cap } from '../core/text.ts';

/** Where a person is, in one word; '' when unknown. */
export function whereabouts(hass: HassStates | undefined, id: string) {
  const state = stateOf(hass, id);
  return isMissing(state) ? '' : state === 'home' ? 'Home' : state === 'not_home' ? 'Away' : cap(state);
}
