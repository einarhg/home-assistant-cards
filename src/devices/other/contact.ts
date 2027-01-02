// A contact: a sensor that is on while something is open. Home Assistant says "on" of a window, and people say "open".

import { attrOf, isMissing, stateOf } from '../../core/ha.ts';
import type { Hass } from './types.ts';

const ICONS: Readonly<Record<string, readonly [open: string, closed: string] | undefined>> = {
  window: ['mdi:window-open', 'mdi:window-closed'], door: ['mdi:door-open', 'mdi:door-closed'], garage_door: ['mdi:garage-open', 'mdi:garage'],
  opening: ['mdi:square-outline', 'mdi:square'],
};
const iconsOf = (hass: Hass, id: string) => (id.startsWith('binary_sensor.') ? ICONS[String(attrOf(hass, id, 'device_class') ?? '')] : undefined);

/** It is one, also while it doesn't answer. */
export const isContactKind = (hass: Hass, id: string) => !!iconsOf(hass, id);
/** It is one, and answers. */
export const isContact = (hass: Hass, id: string) => !!iconsOf(hass, id) && !isMissing(stateOf(hass, id));
export const contactIcon = (hass: Hass, id: string) => iconsOf(hass, id)?.[stateOf(hass, id) === 'on' ? 0 : 1];
