// One line about what matters in the home right now.

import { stateObj } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { greeting, timeText } from '../../core/time.ts';
import { readAppliance, timeLeft } from '../../devices/appliance/index.ts';
import { readHeater } from '../../devices/heater.ts';
import { readVacuum } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';
import { weatherName } from '../../devices/weather.ts';
import type { ForecastEntry } from '../../devices/weather.ts';
import type { Warning } from './warnings.ts';

/** "12 min", "1 h 5 min". */
const duration = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};

const HOUR = 3600e3;

interface Now {
  hour: number;
  warnings: Warning[];
  /** Lamps on. */
  lights: number;
  /** Hour by hour. */
  forecast: ForecastEntry[];
  /** The room a robot is in, or ''. */
  roomOf(vacuum: Vacuum): string;
}
type Hass = HassStates | undefined;

function problem([worst, ...others]: Warning[], outside: string) {
  if (!worst) return undefined;
  const cold = / open$/.test(worst.text) && outside ? `, ${outside} outside` : '';
  return `${worst.text}${cold}${others.length ? ` (+${others.length} more)` : ''}.`;
}

function robots(hass: Hass, home: Home, roomOf: Now['roomOf']) {
  const vacuums = devicesOf(home, 'vacuum');
  for (const vacuum of vacuums) {
    const { cleaning, returning } = readVacuum(hass, vacuum);
    const who = vacuums.length > 1 ? vacuum.name : 'Vacuum';
    const room = roomOf(vacuum);
    if (cleaning) return `${who} is cleaning${room ? ` the ${room.toLowerCase()}` : ''}.`;
    if (returning) return `${who} is heading home.`;
  }
  return undefined;
}

function appliances(hass: Hass, home: Home) {
  for (const appliance of devicesOf(home, 'appliance')) {
    const { running, finished, secondsLeft } = readAppliance(hass, appliance);
    if (running) {
      const left = timeLeft(secondsLeft);
      return `${appliance.name} running${left ? `, ${left} left` : ''}.`;
    }
    if (finished) {
      const since = Date.parse(stateObj(hass, appliance.entity)?.last_changed || '');
      return `${appliance.name} done${Number.isFinite(since) ? ` ${duration(Date.now() - since)} ago` : ''}.`;
    }
  }
  const heating = devicesOf(home, 'heater').find((heater) => readHeater(hass, heater).heating);
  return heating && `${heating.name} is heating.`;
}

const isWet = (condition?: string | null) => /rain|pour|snow|hail/.test(condition || '');
const wetWord = (condition?: string | null) =>
  /snowy-rainy/.test(condition || '') ? 'Sleet' : /snow/.test(condition || '') ? 'Snow' : 'Rain';
/** Metres per second in each unit of wind. */
const WIND: Record<string, number> = { 'km/h': 1 / 3.6, mph: 0.447, kn: 0.514 };

/** Rain, snow or strong wind in the next 12 hours. */
function weatherAhead(hass: Hass, home: Home, { hour, forecast }: Now) {
  const now = Date.now();
  const at = (entry: ForecastEntry) => timeText(entry.datetime, home);
  const ahead = forecast.filter(({ datetime }) => Date.parse(datetime) > now - HOUR / 2 && Date.parse(datetime) < now + 12 * HOUR);
  const later = ahead.filter(({ datetime }) => Date.parse(datetime) > now);
  const weather = stateObj(hass, home.weather);
  const least = weather?.attributes?.precipitation_unit === 'in' ? 0.012 : 0.3; // 0.3 mm
  const wet = (entry: ForecastEntry) => isWet(entry.condition) || (entry.precipitation || 0) >= least;
  if (weather && isWet(weather.state)) {
    const dry = later.find((entry) => !wet(entry));
    if (dry) return `${wetWord(weather.state)} until ${at(dry)}.`;
  } else {
    const first = later.find(wet);
    if (first) return `${greeting(hour)}. ${wetWord(first.condition)} from ${at(first)}.`;
  }
  const unit = String(weather?.attributes?.wind_speed_unit || 'm/s');
  const speed = ({ wind_speed }: ForecastEntry) => (Number.isFinite(wind_speed) ? Number(wind_speed) : -1);
  const windiest = ahead.reduce<ForecastEntry | undefined>((most, entry) => (most && speed(most) >= speed(entry) ? most : entry), undefined);
  if (!windiest || speed(windiest) * (WIND[unit] ?? 1) < 15) return undefined;
  return `Strong wind ahead, ${Math.round(speed(windiest))} ${unit} around ${at(windiest)}.`;
}

/** Sunset or sunrise within the hour, late lights, or the morning's weather. */
function timeOfDay(hass: Hass, home: Home, { hour, lights }: Now, outside: string) {
  const sun = stateObj(hass, home.sun)?.attributes;
  const within = (time: unknown) => {
    const left = Date.parse(String(time)) - Date.now();
    return left > 0 && left < HOUR && duration(left);
  };
  const sunset = within(sun?.next_setting), sunrise = within(sun?.next_rising);
  const weather = stateObj(hass, home.weather);
  if (sunset) return `Sunset in ${sunset}.`;
  if (sunrise) return `Sunrise in ${sunrise}.`;
  if ((hour >= 23 || hour < 5) && lights >= 3) return `Late. ${lights} lights still on.`;
  if (hour < 5 || hour >= 12 || !weather) return undefined;
  return `Good morning. ${outside ? `${outside} and ` : ''}${weatherName(String(weather.state)).toLowerCase()}.`;
}

/** The one most useful thing right now: the first of these there is. `outside` is its temperature, like "-2°". */
export function summaryLine(hass: Hass, home: Home, now: Now) {
  const { temp, fallback } = outsideReading(hass, home);
  const outside = temp == null ? '' : `${Math.round(temp)}°${fallback ? ' forecast' : ''}`;
  const text = problem(now.warnings, outside)
    ?? robots(hass, home, now.roomOf)
    ?? appliances(hass, home)
    ?? weatherAhead(hass, home, now)
    ?? timeOfDay(hass, home, now, outside)
    ?? `${greeting(now.hour)}. All quiet.`;
  return { text, outside };
}
