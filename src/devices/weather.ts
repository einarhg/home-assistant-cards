// Weather: the conditions HA's weather entities report (icon and name), and their forecast.

import type { Word } from '../core/languages.ts';
import { numberText, say, sayWord } from '../core/say.ts';
import { cap } from '../core/text.ts';
import type { HassConnection, HassStates } from '../core/ha.ts';

/** The icon for each condition. */
export const WEATHER_ICONS: Readonly<Record<string, string | undefined>> = {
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
export const weatherIcon = (condition: string) => WEATHER_ICONS[condition] || 'mdi:weather-cloudy';

/** The name of each condition. */
const WEATHER_NAMES: Readonly<Record<string, Word | undefined>> = {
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
export function weatherName(condition?: string | null) {
  const name = condition && WEATHER_NAMES[condition];
  return name ? say(name) : sayWord(cap((condition ?? '').replace(/-/g, ' ')));
}

/** The least that counts as rain: a tenth of a millimetre. */
const LEAST = { mm: 0.1, in: 0.01 };
/** Rain in little space, in the unit that the weather entity has: "1.2", or "0.08" in inches. '' when there is none. */
export function rainText(amount: number | null | undefined, unit: unknown) {
  const inches = unit === 'in';
  return (amount ?? 0) < LEAST[inches ? 'in' : 'mm'] ? '' : numberText(Number(amount!.toFixed(inches ? 2 : 1)));
}

/** Metres per second in each unit of wind. */
const WIND: Readonly<Record<string, number>> = { 'km/h': 1 / 3.6, mph: 0.447, kn: 0.514, 'ft/s': 0.3048 };
/** Wind in metres per second. `unit`: the one that the weather entity has. */
export const metresPerSecond = (speed: number, unit: unknown) => speed * (WIND[String(unit)] ?? 1);
/** Whether wind is worth pointing out: from 15 m/s. */
export const isStrongWind = (speed: number, unit: unknown) => metresPerSecond(speed, unit) >= 15;

export type ForecastType = 'hourly' | 'daily';
export interface ForecastEntry {
  datetime: string;
  condition?: string | null;
  temperature?: number | null;
  templow?: number | null;
  precipitation?: number | null;
  wind_speed?: number | null;
  /** Where the wind comes from, in degrees. Some integrations say it in letters. */
  wind_bearing?: unknown;
}

/** Whether anything falls from the sky. */
export const isWet = (condition: unknown) => /rain|pour|snow|hail/.test(String(condition ?? ''));
/** The same for an hour of the forecast. Its condition may be "cloudy" with some rain: from 0.3 mm that counts. `unit`: of its rain. */
export const isWetHour = ({ condition, precipitation }: ForecastEntry, unit: unknown) =>
  isWet(condition) || (precipitation ?? 0) >= (unit === 'in' ? 0.012 : 0.3);

export interface ForecastHass extends HassStates {
  connection?: HassConnection | undefined;
}

function isForecastEntry(value: unknown): value is ForecastEntry {
  if (typeof value !== 'object' || value === null || !('datetime' in value) || typeof value.datetime !== 'string') return false;
  if ('condition' in value && value.condition != null && typeof value.condition !== 'string') return false;
  for (const key of ['temperature', 'templow', 'precipitation', 'wind_speed'] as const) {
    const field: unknown = Reflect.get(value, key);
    if (field != null && typeof field !== 'number') return false;
  }
  return true;
}

/**
 * Subscribes to a weather entity's forecast (`type` 'hourly' or 'daily'): `onForecast(list)` runs now and
 * whenever HA has a new one. Returns a function that ends the subscription.
 */
export function subscribeForecast(
  hass: ForecastHass | undefined, entityId: string | undefined,
  type: ForecastType, onForecast: (entries: ForecastEntry[]) => void,
) {
  const conn = hass && hass.connection;
  if (!entityId || !conn || !conn.subscribeMessage) return () => {};
  let stop: (() => void) | undefined;
  let ended = false;
  try {
    Promise.resolve(conn.subscribeMessage((msg) => {
      if (ended) return;
      const forecast = typeof msg === 'object' && msg !== null && 'forecast' in msg ? msg.forecast : undefined;
      onForecast(Array.isArray(forecast) ? forecast.filter(isForecastEntry) : []);
    }, { type: 'weather/subscribe_forecast', forecast_type: type, entity_id: entityId }))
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
  types: ForecastType[];
  redraw: () => void;
  data: Partial<Record<ForecastType, ForecastEntry[]>>;
  stops: Array<() => void>;
  connection: HassConnection | null | undefined;
  id: string | null | undefined;

  constructor(types: ForecastType[], redraw: () => void) {
    this.types = types;
    this.redraw = redraw;
    this.data = {};
    this.stops = [];
  }

  connect(hass: ForecastHass | undefined, id?: string) {
    const connection = hass?.connection;
    if (this.connection === connection && this.id === id) return;
    this.close();
    if (!connection?.subscribeMessage || !id || !hass?.states?.[id]) return;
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
