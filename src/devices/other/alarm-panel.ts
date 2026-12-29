// An alarm system and its siren, as Home Assistant's own entity for one says it. One that watches the home must not fail in silence, so it is told
// apart from other devices: they may be offline for a while.

import { isMissing } from '../../core/ha.ts';
import type { Tone } from './types.ts';

export const isAlarmPanel = (entity: string) => entity.startsWith('alarm_control_panel.');
export const isSiren = (entity: string) => entity.startsWith('siren.');

/** `pending`: somebody came in and has to disarm it, or it goes off. */
export const alarmTone = (state: string): Tone => (state === 'triggered' ? 'danger' : state === 'pending' || isMissing(state) ? 'problem' : '');

/** It is armed or disarmed, and nothing changes. With a bypass a part of the home isn't watched: whoever armed it knows, and the others should. */
export const alarmRests = (state: string) => /^(?:disarmed|armed_(?!custom_bypass)\w+)$/.test(state);
