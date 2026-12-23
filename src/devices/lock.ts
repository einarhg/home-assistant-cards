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
}
const LOOKS: Readonly<Record<string, LockLook | undefined>> = {
  locked: { icon: 'mdi:lock', tone: 'good', word: 'locked' },
  unlocked: { icon: 'mdi:lock-open-variant', tone: 'warn', word: 'unlocked' },
  open: { icon: 'mdi:door-open', tone: 'warn', word: 'open' },
  jammed: { icon: 'mdi:lock-alert', tone: 'bad', word: 'jammed' },
};
const OFFLINE: LockLook = { icon: 'mdi:lock-question', tone: 'warn', word: 'offline' };

export function readLock(hass: HassStates | undefined, { entity }: { entity: string }): LockLook & { state: string } {
  const state = stateOf(hass, entity);
  // On its way: locking, unlocking, opening.
  const moving: LockLook = { icon: 'mdi:lock-clock', tone: '', word: `${humanize(state).toLowerCase()}…` };
  return { state, ...(LOOKS[state] ?? (isMissing(state) ? OFFLINE : moving)) };
}
