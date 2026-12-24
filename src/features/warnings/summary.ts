// One line about what matters in the home right now.

import { stateObj } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { greeting, timeText } from '../../core/time.ts';
import { readAppliance, timeLeft } from '../../devices/appliance/index.ts';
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
  const h = Math.floor(m / 60);
  return !h ? say('{n} min', { n: m }) : m % 60 ? say('{h} h {m} min', { h, m: m % 60 }) : say('{n} h', { n: h });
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
  const text = worst.open && outside ? say('{text}, {outside} outside', { text: worst.text, outside }) : worst.text;
  return others.length ? say('{text} (+{n} more).', { text, n: others.length }) : `${text}.`;
}

function robots(hass: Hass, home: Home, roomOf: Now['roomOf']) {
  const vacuums = devicesOf(home, 'vacuum');
  for (const vacuum of vacuums) {
    const { cleaning, returning } = readVacuum(hass, vacuum);
    const who = vacuums.length > 1 ? vacuum.name : say('Vacuum');
    const room = roomOf(vacuum);
    if (cleaning) return room ? say('{who} is cleaning the {room:lower}.', { who, room }) : say('{who} is cleaning.', { who });
    if (returning) return say('{who} is heading home.', { who });
  }
  return undefined;
}

function appliances(hass: Hass, home: Home) {
  for (const appliance of devicesOf(home, 'appliance')) {
    const { running, finished, secondsLeft } = readAppliance(hass, appliance);
    const { name } = appliance;
    if (running) {
      const left = timeLeft(secondsLeft);
      return left ? say('{name} running, {time} left.', { name, time: left }) : say('{name} running.', { name });
    }
    if (finished) {
      const since = Date.parse(stateObj(hass, appliance.entity)?.last_changed || '');
      return Number.isFinite(since) ? say('{name} done {time} ago.', { name, time: duration(Date.now() - since) }) : say('{name} done.', { name });
    }
  }
  return undefined;
}

const isWet = (condition?: string | null) => /rain|pour|snow|hail/.test(condition || '');
const wetWord = (condition?: string | null) =>
  say(/snowy-rainy/.test(condition || '') ? 'Sleet' : /snow/.test(condition || '') ? 'Snow' : 'Rain');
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
    if (dry) return say('{weather} until {time}.', { weather: wetWord(weather.state), time: at(dry) });
  } else {
    const first = later.find(wet);
    if (first) return say('{greeting}. {weather} from {time}.', { greeting: greeting(hour), weather: wetWord(first.condition), time: at(first) });
  }
  const unit = String(weather?.attributes?.wind_speed_unit || 'm/s');
  const speed = ({ wind_speed }: ForecastEntry) => (Number.isFinite(wind_speed) ? Number(wind_speed) : -1);
  const windiest = ahead.reduce<ForecastEntry | undefined>((most, entry) => (most && speed(most) >= speed(entry) ? most : entry), undefined);
  if (!windiest || speed(windiest) * (WIND[unit] ?? 1) < 15) return undefined;
  return say('Strong wind ahead, {speed} around {time}.', { speed: `${Math.round(speed(windiest))} ${unit}`, time: at(windiest) });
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
  if (sunset) return say('Sunset in {time}.', { time: sunset });
  if (sunrise) return say('Sunrise in {time}.', { time: sunrise });
  if ((hour >= 23 || hour < 5) && lights >= 3) return sayCount(lights, 'Late. {n} light still on.|Late. {n} lights still on.');
  if (hour < 5 || hour >= 12 || !weather) return undefined;
  const morning = greeting(hour), sky = weatherName(String(weather.state));
  return outside ? say('{greeting}. {outside} and {weather:lower}.', { greeting: morning, outside, weather: sky })
    : say('{greeting}. {weather:lower}.', { greeting: morning, weather: sky });
}

/** The one most useful thing right now: the first of these there is. What goes on for days, like a hot tub that heats, is
 *  no news and belongs elsewhere. `outside` is its temperature, like "-2°". */
export function summaryLine(hass: Hass, home: Home, now: Now) {
  const { temp, fallback } = outsideReading(hass, home);
  const degrees = temp == null ? '' : `${Math.round(temp)}°`;
  const outside = degrees && fallback ? say('{temp} forecast', { temp: degrees }) : degrees;
  const text = problem(now.warnings, outside)
    ?? robots(hass, home, now.roomOf)
    ?? appliances(hass, home)
    ?? weatherAhead(hass, home, now)
    ?? timeOfDay(hass, home, now, outside)
    ?? say('{greeting}. All quiet.', { greeting: greeting(now.hour) });
  return { text, outside };
}
