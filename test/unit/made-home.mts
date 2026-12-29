// A made-up home for tests: its areas, and its devices with their entities.

import type { SetupHass } from '../../src/features/setup/inventory.ts';

/** [Area, integration, its entities with a state and attributes], by the name of the device. */
export type Entity = [id: string, state?: string, attributes?: Record<string, unknown>, registry?: Record<string, unknown>];
export function homeWith(areas: Record<string, string>, devices: Record<string, [area: string | null, platform: string, ...entities: Entity[]]>): SetupHass {
  const hass = { states: {} as Record<string, unknown>, entities: {} as Record<string, unknown>, devices: {} as Record<string, unknown>, areas: {} as Record<string, unknown> };
  for (const [id, name] of Object.entries(areas)) hass.areas[id] = { name, icon: null, temperature_entity_id: null, humidity_entity_id: null };
  for (const [name, [area, platform, ...entities]] of Object.entries(devices)) {
    hass.devices[name] = { name, area_id: area, manufacturer: 'Example', model: 'One' };
    for (const [id, state = 'on', attributes = {}, registry = {}] of entities) {
      hass.states[id] = { state, attributes };
      hass.entities[id] = { device_id: name, platform, area_id: null, ...registry };
    }
  }
  return hass as SetupHass;
}
