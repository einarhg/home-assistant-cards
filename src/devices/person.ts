// Who is home.

import { attrOf, isMissing, stateOf } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';
import { say } from '../core/say.ts';
import { cap } from '../core/text.ts';
import type { Device } from '../home/home.ts';

/** What somebody is called: as in the settings, else the first name Home Assistant has. */
export const personName = (hass: HassStates | undefined, { name, entity }: Pick<Device<'person'>, 'name' | 'entity'>) =>
  name || String(attrOf(hass, entity, 'friendly_name') || '').split(' ')[0]!;

export const isHome = (hass: HassStates | undefined, id: string) => stateOf(hass, id) === 'home';
/** Where a person is, in one word; '' when unknown. */
export function whereabouts(hass: HassStates | undefined, id: string) {
  const state = stateOf(hass, id);
  return isMissing(state) ? '' : isHome(hass, id) ? say('Home [person]') : state === 'not_home' ? say('Away') : cap(state);
}
