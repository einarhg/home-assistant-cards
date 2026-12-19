// Weather: the conditions HA's weather entities report (icon and name), and their forecast.

import { cap } from './text.js';

/** The icon for each condition. */
export const WEATHER_ICONS = {
  'clear-night': 'mdi:weather-night',
  cloudy: 'mdi:weather-cloudy',
  exceptional: 'mdi:alert-circle-outline',
  fog: 'mdi:weather-fog',
  hail: 'mdi:weather-hail',
  lightning: 'mdi:weather-lightning',
  'lightning-rainy': 'mdi:weather-lightning-rainy',
  partlycloudy: 'mdi:weather-partly-cloudy',
  pouring: 'mdi:weather-pouring',
  rainy: 'mdi:weather-rainy',
  snowy: 'mdi:weather-snowy',
  'snowy-rainy': 'mdi:weather-snowy-rainy',
  sunny: 'mdi:weather-sunny',
  windy: 'mdi:weather-windy',
  'windy-variant': 'mdi:weather-windy-variant',
};

/** The icon for a condition; a cloud for one it doesn't know. */
export const weatherIcon = (condition) => WEATHER_ICONS[condition] || 'mdi:weather-cloudy';

/** The name of each condition. */
export const WEATHER_NAMES = {
  'clear-night': 'Clear night',
  cloudy: 'Cloudy',
  exceptional: 'Unusual weather',
  fog: 'Foggy',
  hail: 'Hail',
  lightning: 'Thunder',
  'lightning-rainy': 'Thunderstorm',
  partlycloudy: 'Partly cloudy',
  pouring: 'Pouring rain',
  rainy: 'Rainy',
  snowy: 'Snowy',
  'snowy-rainy': 'Sleet',
  sunny: 'Sunny',
  windy: 'Windy',
  'windy-variant': 'Windy',
};

/** A condition in words ("Partly cloudy"); one it doesn't know with its dashes as spaces; '' for none. */
export const weatherName = (condition) => WEATHER_NAMES[condition] || (condition ? cap(String(condition).replace(/-/g, ' ')) : '');

/**
 * Subscribes to a weather entity's forecast (`type` 'hourly' or 'daily'): `onForecast(list)` runs now and
 * whenever HA has a new one. Returns a function that ends the subscription.
 */
export function subscribeForecast(hass, entityId, type, onForecast) {
  const conn = hass && hass.connection;
  if (!entityId || !conn || !conn.subscribeMessage) return () => {};
  let stop = null;
  let ended = false;
  try {
    Promise.resolve(conn.subscribeMessage((msg) => !ended && onForecast((msg && msg.forecast) || []), { type: 'weather/subscribe_forecast', forecast_type: type, entity_id: entityId }))
      .then((unsub) => {
        if (ended && unsub) unsub();
        else stop = unsub;
      })
      .catch(() => {});
  } catch (e) {
    /* no forecast then */
  }
  return () => {
    ended = true;
    if (stop)
      try {
        stop();
      } catch (e) {
        /* already gone */
      }
  };
}

// Keep subscriptions scoped to a connection and weather entity, including YAML edits.
export class ForecastFeed {
  constructor(types, redraw) {
    this.types = types;
    this.redraw = redraw;
    this.data = {};
    this.stops = [];
  }

  connect(hass, id) {
    const connection = hass?.connection;
    if (this.connection === connection && this.id === id) return;
    this.close();
    if (!connection?.subscribeMessage || !hass.states[id]) return;
    this.connection = connection;
    this.id = id;
    this.stops = this.types.map((type) => subscribeForecast(hass, id, type, (forecast) => {
      this.data[type] = forecast;
      this.redraw();
    }));
  }

  close() {
    this.stops.splice(0).forEach((stop) => stop());
    this.connection = this.id = null;
    this.data = {};
  }
}
