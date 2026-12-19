import { attrOf, numberOf, stateObj } from './ha.ts';

// Match the indoor warning. Repeated reports of the same value count.
export function freshNumber(hass, id) {
  const s = stateObj(hass, id);
  const at = Date.parse(s?.last_reported || s?.last_updated || s?.last_changed);
  return Date.now() - at > 6 * 3600e3 ? null : numberOf(hass, id);
}

export function outsideReading(hass, c) {
  const temp = freshNumber(hass, c.outside_temp);
  const humidity = freshNumber(hass, c.outside_hum);
  const forecast = parseFloat(attrOf(hass, c.weather, 'temperature'));
  return {
    temp: temp ?? (Number.isFinite(forecast) ? forecast : null),
    humidity: humidity ?? attrOf(hass, c.weather, 'humidity'),
    fallback: temp == null,
    humidityFallback: !!c.outside_hum && humidity == null,
  };
}
