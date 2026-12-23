import { attrOf, freshNumber } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';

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
