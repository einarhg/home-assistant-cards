// What it is like outside, as numbers: from the sun, the weather entity and its forecast by the hour.

import type { HassState } from '../../../core/ha.ts';
import { clamp, numberOr } from '../../../core/num.ts';
import { HOUR } from '../../../core/time.ts';
import { isWet, isWetHour, metresPerSecond } from '../../../devices/weather.ts';
import type { ForecastEntry } from '../../../devices/weather.ts';
import { sunHeight } from '../../../ui/sky.ts';

/** Rain or snow that is still to come: in so many hours. */
export interface Ahead { hours: number; snow: boolean }
export interface Outside {
  /** Degrees above the horizon, and clockwise from north. */
  sun: { height: number; from: number };
  /** Each from 0, none, to 1: clouds over the whole sky, a downpour, thick snow and fog. */
  cover: number;
  rain: number;
  snow: number;
  fog: number;
  thunder: boolean;
  /** Metres per second, and where it comes from: degrees clockwise from north. */
  wind: { speed: number; from: number };
  ahead: Ahead | undefined;
}

type Falls = Partial<Pick<Outside, 'rain' | 'snow' | 'fog' | 'thunder'>>;
/** What a condition brings, how much of the sky it covers at least, and the wind in it when the weather entity doesn't say. */
const CONDITIONS: Readonly<Record<string, Falls & { cover: number; wind?: number } | undefined>> = {
  'clear-night': { cover: 0 },
  sunny: { cover: 0 },
  partlycloudy: { cover: 0.3 },
  cloudy: { cover: 0.75 },
  windy: { cover: 0.15, wind: 13 },
  'windy-variant': { cover: 0.6, wind: 13 },
  exceptional: { cover: 0.5 },
  fog: { cover: 0.8, fog: 1 },
  rainy: { cover: 0.85, rain: 0.6 },
  pouring: { cover: 0.95, rain: 1 },
  hail: { cover: 0.85, rain: 0.75 },
  snowy: { cover: 0.88, snow: 1 },
  'snowy-rainy': { cover: 0.88, snow: 0.55, rain: 0.4 },
  lightning: { cover: 0.88, thunder: true },
  'lightning-rainy': { cover: 0.92, rain: 0.85, thunder: true },
};
/** A breeze, for a weather entity that says nothing about wind. */
const BREEZE = { speed: 3, from: 225 };
/** So long before it falls, rain and snow show on the horizon. */
const IN_SIGHT = 6;

/** The first rain or snow in sight, while it is still dry. */
function aheadOf(weather: HassState | undefined, forecast: readonly ForecastEntry[], now: number): Ahead | undefined {
  if (!weather || isWet(weather.state)) return undefined;
  const first = forecast.map((entry) => ({ entry, hours: (Date.parse(entry.datetime) - now) / HOUR }))
    .find(({ entry, hours }) => hours > 0 && hours < IN_SIGHT && isWetHour(entry, weather.attributes?.precipitation_unit));
  return first && { hours: first.hours, snow: /snow/.test(first.entry.condition ?? '') };
}

export function readOutside(sun: HassState | undefined, weather: HassState | undefined, forecast: readonly ForecastEntry[], now: number): Outside {
  const { rain = 0, snow = 0, fog = 0, thunder = false, cover, wind = BREEZE.speed } = CONDITIONS[weather?.state ?? ''] ?? { cover: 0 };
  const { cloud_coverage: clouds, wind_speed: speed, wind_bearing: from, wind_speed_unit: unit } = weather?.attributes ?? {};
  return {
    sun: { height: sunHeight(sun?.attributes?.elevation), from: numberOr(sun?.attributes?.azimuth, 180) },
    cover: clamp(Math.max(cover, numberOr(clouds, 0) / 100), 0, 1),
    rain, snow, fog, thunder,
    wind: { speed: Math.max(0, speed == null ? wind : metresPerSecond(numberOr(speed, wind), unit)), from: numberOr(from, BREEZE.from) },
    ahead: aheadOf(weather, forecast, now),
  };
}
