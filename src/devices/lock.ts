// What a lock's state looks like, the same on every screen. Only one that says so is open or closed: a lock that doesn't answer
// must never look unlocked.

import { isMissing, stateOf } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';
import { humanize } from '../core/text.ts';

export interface LockLook {
  icon: string;
  tone: 'good' | 'warn' | 'bad' | '';
  /** In small letters: "locked". */
  word: string;
  /** What that is about: how the door is, that it is on its way there, or trouble with the lock itself. */
  about: 'door' | 'moving' | 'lock';
}
const LOOKS: Readonly<Record<string, LockLook | undefined>> = {
  locked: { icon: 'mdi:lock', tone: 'good', word: 'locked', about: 'door' },
  unlocked: { icon: 'mdi:lock-open-variant', tone: 'warn', word: 'unlocked', about: 'door' },
  open: { icon: 'mdi:door-open', tone: 'warn', word: 'open', about: 'door' },
  jammed: { icon: 'mdi:lock-alert', tone: 'bad', word: 'jammed', about: 'lock' },
};
const OFFLINE: LockLook = { icon: 'mdi:lock-question', tone: 'warn', word: 'offline', about: 'lock' };

export function readLock(hass: HassStates | undefined, { entity }: { entity: string }): LockLook & { state: string } {
  const state = stateOf(hass, entity);
  // On its way: locking, unlocking, opening.
  const moving: LockLook = { icon: 'mdi:lock-clock', tone: '', word: `${humanize(state).toLowerCase()}…`, about: 'moving' };
  return { state, ...(LOOKS[state] ?? (isMissing(state) ? OFFLINE : moving)) };
}
