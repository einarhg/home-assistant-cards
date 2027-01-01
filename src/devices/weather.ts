// Weather: the conditions HA's weather entities report (icon and name), and their forecast.

import type { Word } from '../core/languages.ts';
import { numberText, say, sayWord } from '../core/say.ts';
import { cap } from '../core/text.ts';
import { HOUR, MINUTE, midnights } from '../core/time.ts';
import type { When } from '../core/time.ts';
import { fields, stateOf, stopSubscription, viewerId, viewerScope } from '../core/ha.ts';
import type { HassConnection, HassStates } from '../core/ha.ts';
import type { Home } from '../home/home.ts';
import { outsideReading } from '../home/rooms.ts';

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

/** What it is like outside, for a home that knows: the sky as an icon, and the temperature. `forecast`: no sensor of the home says so now. */
export function outsideNow(hass: HassStates | undefined, home: Pick<Home, 'outside' | 'weather'>) {
  if (!home.weather && !home.outside?.temperature) return undefined;
  const { temp: outside, fallback: forecast } = outsideReading(hass, home);
  const temp = outside == null ? '–°' : `${Math.round(outside)}°`;
  return { icon: weatherIcon(stateOf(hass, home.weather)), text: outside != null && forecast ? say('{temp} forecast', { temp }) : temp, forecast };
}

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

/** Later hours of a forecast may stand for three or six. None stands for more. */
const LONGEST_STEP = 6;
/** So many hours of a later day have to be known, or its lowest and highest temperature would say too little. */
const ENOUGH = 18;

/**
 * The days of a forecast by the hour, for a weather entity without one by the day: the lowest and highest temperature, the strongest wind,
 * and what the weather is for most of the day, or what falls when that takes a quarter of it.
 */
export function daysOf(hourly: readonly ForecastEntry[], when: Pick<When, 'timeZone'>): ForecastEntry[] {
  const hours = hourly.map((entry) => ({ entry, at: Date.parse(entry.datetime) })).filter(({ at }) => Number.isFinite(at));
  const first = hours[0], last = hours[hours.length - 1];
  if (!first || !last) return [];
  const steps = hours.map(({ entry, at }, i) => {
    const next = hours[i + 1], before = hours[i - 1];
    return { entry, at, long: Math.min(LONGEST_STEP, (next ? next.at - at : before ? at - before.at : HOUR) / HOUR) };
  });
  const starts = [first.at, ...midnights(first.at, last.at + 1, when)];
  return starts.flatMap((start, i) => {
    const day = steps.filter(({ at }) => at >= start && at < (starts[i + 1] ?? Infinity));
    const total = (some: typeof day) => some.reduce((sum, { long }) => sum + long, 0);
    if (!day.length || (i && total(day) < ENOUGH)) return [];
    const wet = day.filter(({ entry }) => isWet(entry.condition));
    const spells = new Map<string, number>();
    for (const { entry: { condition }, long } of total(wet) >= total(day) / 4 ? wet : day) {
      const name = condition === 'clear-night' ? 'sunny' : condition;
      if (name) spells.set(name, (spells.get(name) ?? 0) + long);
    }
    const warmth = day.flatMap(({ entry: { temperature } }) => temperature ?? []);
    const windy = day.reduce((most, { entry }) => ((entry.wind_speed ?? -1) > (most.wind_speed ?? -1) ? entry : most), day[0]!.entry);
    return [{
      datetime: day[0]!.entry.datetime,
      condition: [...spells].sort(([, a], [, b]) => b - a)[0]?.[0] ?? null,
      temperature: warmth.length ? Math.max(...warmth) : null,
      templow: warmth.length ? Math.min(...warmth) : null,
      wind_speed: windy.wind_speed ?? null,
      wind_bearing: windy.wind_bearing,
    }];
  });
}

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
 * whenever HA has a new one. While that fails, as it does until a slow integration is ready, it asks again, soon only once a minute.
 * Returns a function that ends the subscription.
 */
export function subscribeForecast(
  hass: ForecastHass | undefined, entityId: string | undefined,
  type: ForecastType, onForecast: (entries: ForecastEntry[]) => void,
) {
  const conn = hass && hass.connection;
  const subscribe = conn?.subscribeMessage?.bind(conn);
  if (!entityId || !subscribe) return () => {};
  let stop: (() => void) | undefined;
  let ended = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let attempt = 0;
  const delays = [1000, 4000, 16000];
  const never = (error: unknown) => typeof error === 'object' && fields(error).code === 'forecast_not_supported';
  const start = async () => {
    if (ended) return;
    const current = attempt;
    try {
      const unsub = await subscribe((msg) => {
        if (ended || current !== attempt) return;
        const forecast = typeof msg === 'object' && msg !== null && 'forecast' in msg ? msg.forecast : undefined;
        onForecast(Array.isArray(forecast) ? forecast.filter(isForecastEntry) : []);
      }, { type: 'weather/subscribe_forecast', forecast_type: type, entity_id: entityId });
      if (ended) stopSubscription(unsub);
      else stop = unsub;
    } catch (error) {
      const delay = delays[attempt++] ?? MINUTE;
      if (!ended && !never(error)) retry = setTimeout(() => void start(), delay);
    }
  };
  void start();
  return () => {
    if (ended) return;
    ended = true;
    clearTimeout(retry);
    stopSubscription(stop);
    stop = undefined;
  };
}

interface ForecastStream {
  listeners: Set<(entries: ForecastEntry[]) => void>;
  latest?: ForecastEntry[];
  stop: () => void;
}

// Keep only active streams. A viewer without a stable identity gets a private stream.
const forecasts = new WeakMap<HassConnection, Map<string, ForecastStream>>();

function joinForecast(hass: ForecastHass, connection: HassConnection, viewer: string | undefined, id: string, type: ForecastType,
  receive: (entries: ForecastEntry[]) => void) {
  const streams = viewer ? forecasts.get(connection) ?? new Map<string, ForecastStream>() : new Map<string, ForecastStream>();
  if (viewer) forecasts.set(connection, streams);
  const key = JSON.stringify([viewer, id, type]);
  let stream = streams.get(key);
  if (!stream) {
    const created: ForecastStream = { listeners: new Set(), stop: () => {} };
    streams.set(key, created);
    created.stop = subscribeForecast(hass, id, type, entries => {
      created.latest = entries;
      for (const listener of [...created.listeners]) {
        if (created.listeners.has(listener)) listener(entries);
      }
    });
    stream = created;
  }
  stream.listeners.add(receive);
  return {
    latest: stream.latest,
    leave() {
      if (!stream.listeners.delete(receive) || stream.listeners.size) return;
      streams.delete(key);
      stream.stop();
    },
  };
}

// Keep subscriptions scoped to a connection and weather entity, including YAML edits.
export class ForecastFeed {
  private viewer = '';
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
    const connection = hass?.connection, viewer = viewerScope(hass);
    if (!id || !hass?.states?.[id] || !connection?.subscribeMessage) return this.close();
    if (this.connection === connection && this.id === id && this.viewer === viewer) return;
    this.close();
    this.viewer = viewer;
    this.connection = connection;
    this.id = id;
    const scope = viewerId(hass) ? viewer : undefined;
    for (const type of this.types) {
      const { latest, leave } = joinForecast(hass, connection, scope, id, type, forecast => {
        this.data[type] = forecast;
        this.redraw();
      });
      this.stops.push(leave);
      if (latest) this.data[type] = latest;
    }
    if (Object.keys(this.data).length) this.redraw();
  }

  close() {
    this.stops.splice(0).forEach((stop) => stop());
    this.connection = this.id = null;
    this.viewer = '';
    this.data = {};
  }
}
