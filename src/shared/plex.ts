import { attrOf, stateOf } from './ha.ts';
import type { HassStates } from './ha.ts';

// A disconnected Plex client can keep its last playing state indefinitely.
export function activePlex(hass: HassStates | undefined, plex?: string, tv?: string) {
  if (tv && (attrOf(hass, tv, 'source') !== 'Plex' || !['playing', 'paused'].includes(stateOf(hass, tv)))) return;
  return plex && ['playing', 'paused'].includes(stateOf(hass, plex)) ? plex : undefined;
}
