// What a card must watch to draw a device of any kind.

import { watches } from '../../devices/appliance/index.ts';
import { watches as watchesOther } from '../../devices/other/index.ts';
import { moduleOf } from '../../devices/vacuum/index.ts';
import type { Device } from '../../home/home.ts';

/** The entities of a device that a card must watch. */
export function watched(device: Device): (string | undefined)[] {
  switch (device.kind) {
    case 'vacuum': return moduleOf(device).watches(device);
    case 'appliance': return watches(device);
    case 'camera': return [device.entity, device.motion, device.person];
    case 'heater': return [device.entity, device.power, device.current, device.voltage, device.energy_today, device.energy_yesterday, device.energy_month,
      device.record?.state, device.record?.since];
    case 'tv': return [device.entity, ...(device.also ?? [])];
    case 'other': return watchesOther(device);
    default: return [device.entity];
  }
}
