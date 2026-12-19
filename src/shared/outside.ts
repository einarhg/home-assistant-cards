import { attrOf, numberOf, stateObj } from './ha.ts';
import type { HassStates } from './ha.ts';

// Match the indoor warning. Repeated reports of the same value count.
export function freshNumber(hass: HassStates | null | undefined, id?: string) {
  const s = stateObj(hass, id);
  const at = Date.parse(s?.last_reported || s?.last_updated || s?.last_changed || '');
  return Date.now() - at > 6 * 3600e3 ? null : numberOf(hass, id);
}

interface OutsideConfig {
  outside_temp?: string | undefined;
  outside_hum?: string | undefined;
  weather?: string | undefined;
}

export function outsideReading(hass: HassStates | null | undefined, c: OutsideConfig) {
  const temp = freshNumber(hass, c.outside_temp);
  const humidity = freshNumber(hass, c.outside_hum);
  const forecast = parseFloat(String(attrOf(hass, c.weather, 'temperature')));
  return {
    temp: temp ?? (Number.isFinite(forecast) ? forecast : null),
    humidity: humidity ?? attrOf(hass, c.weather, 'humidity'),
    fallback: temp == null,
    humidityFallback: !!c.outside_hum && humidity == null,
  };
}
