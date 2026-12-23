// Versatile Thermostat: it tells which radiators it can't reach, when it last had a temperature, and its safety mode.

import type { ClimateCheck } from './problems.ts';

/** No temperature for this long is worth a warning. */
const SILENT = 6 * 3600e3;
const field = (value: unknown, name: string): unknown => (typeof value === 'object' && value !== null ? Reflect.get(value, name) : undefined);

export const versatile: ClimateCheck = ({ attributes = {} }, now) => {
  const unreachable = field(attributes.specific_states, 'unavailable_underlying_entities');
  if (Array.isArray(unreachable) && unreachable.length) return { kind: 'radiator-offline' };
  const last = Date.parse(String(field(attributes.specific_states, 'last_temperature_datetime') || ''));
  if (Number.isFinite(last) && now - last > SILENT) return { kind: 'silent', hours: Math.floor((now - last) / 3600e3) };
  return field(attributes.safety_manager, 'safety_state') === 'on' ? { kind: 'safety' } : undefined;
};
