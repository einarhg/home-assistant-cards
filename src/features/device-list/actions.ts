// What a tap on the row of a device does.

import { canLock, stateOf } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import type { CardHost } from '../../ui/host.ts';

/** Locks a door that is unlocked. No card unlocks one. */
export function lockDoor(card: Pick<CardHost, 'hass' | 'report' | 'call'>, entity: string) {
  if (canLock(stateOf(card.hass, entity))) void card.report(card.call('lock', 'lock', { entity_id: entity }), say('Locking…'));
}
