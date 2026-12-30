// One line about what matters in the home right now.

import { stateObj } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { durationText, greeting, HOUR, timeText } from '../../core/time.ts';
import { readAppliance, timeLeft } from '../../devices/appliance/index.ts';
import { readVacuum } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';
import { isStrongWind, isWet, isWetHour, weatherName } from '../../devices/weather.ts';
import type { ForecastEntry } from '../../devices/weather.ts';
import { isCalm } from './warnings.ts';
import type { Warning } from './warnings.ts';


interface Now {
  hour: number;
  maintenance?: number;
  warnings: Warning[];
  /** Lamps on. */
  lights: number;
  /** Hour by hour. */
  forecast: ForecastEntry[];
  /** The room a robot is in, or ''. */
  roomOf(vacuum: Vacuum): string;
}
type Hass = HassStates | undefined;

/** The worst one, and of two dangers both: each may need something else done. `short`: without how many more there are, where a number beside it says so. */
function problem(all: Warning[], outside: string) {
  const [worst] = all;
  if (!worst) return undefined;
  const named = [worst, ...all.slice(1, 2).filter(({ level }) => level === 3)], more = all.length - named.length;
  const text = worst.open && outside ? say('{text}, {outside} outside', { text: worst.text, outside }) : named.map((one) => one.text).join(', ');
  return { text: more ? say('{text} (+{n} more).', { text, n: more }) : `${text}.`, short: `${text}.` };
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
      return Number.isFinite(since) ? say('{name} done {time} ago.', { name, time: durationText(Date.now() - since) }) : say('{name} done.', { name });
    }
  }
  return undefined;
}

const wetWord = (condition?: string | null) =>
  say(/snowy-rainy/.test(condition || '') ? 'Sleet' : /snow/.test(condition || '') ? 'Snow' : 'Rain');

/** Rain, snow or strong wind in the next 12 hours. */
function weatherAhead(hass: Hass, home: Home, { hour, forecast }: Now) {
  const now = Date.now();
  const at = (entry: ForecastEntry) => timeText(entry.datetime, home);
  const ahead = forecast.filter(({ datetime }) => Date.parse(datetime) > now - HOUR / 2 && Date.parse(datetime) < now + 12 * HOUR);
  const later = ahead.filter(({ datetime }) => Date.parse(datetime) > now);
  const weather = stateObj(hass, home.weather);
  const wet = (entry: ForecastEntry) => isWetHour(entry, weather?.attributes?.precipitation_unit);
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
  if (!windiest || !isStrongWind(speed(windiest), unit)) return undefined;
  return say('Strong wind ahead, {speed} around {time}.', { speed: `${Math.round(speed(windiest))} ${unit}`, time: at(windiest) });
}

/** Sunset or sunrise within the hour, late lights, or the morning's weather. */
function timeOfDay(hass: Hass, home: Home, { hour, lights }: Now, outside: string) {
  const sun = stateObj(hass, home.sun)?.attributes;
  const within = (time: unknown) => {
    const left = Date.parse(String(time)) - Date.now();
    return left > 0 && left < HOUR && durationText(left);
  };
  const sunset = within(sun?.next_setting), sunrise = within(sun?.next_rising);
  const weather = stateObj(hass, home.weather);
  if (sunset) return say('Sunset in {time}.', { time: sunset });
  if (sunrise) return say('Sunrise in {time}.', { time: sunrise });
  if ((hour >= 23 || hour < 5) && lights >= 3) return sayCount(lights, 'Late. {n} light still on.|Late. {n} lights still on.');
  if (hour < 5 || hour >= 12 || !weather) return undefined;
  const morning = greeting(hour), sky = weatherName(String(weather.state));
  return outside ? say('{greeting}. {outside} and {weather:lower}.', { greeting: morning, outside, weather: sky })
    : say('{greeting}. {weather}.', { greeting: morning, weather: sky });
}

/** The one most useful thing right now: the first of these there is. What goes on for days, like a hot tub that heats, is
 *  no news and belongs elsewhere. `short`: the same in less room. `outside` is its temperature, like "-2°". */
export function summaryLine(hass: Hass, home: Home, now: Now) {
  const { temp, fallback } = outsideReading(hass, home);
  const degrees = temp == null ? '' : `${Math.round(temp)}°`;
  const outside = degrees && fallback ? say('{temp} forecast', { temp: degrees }) : degrees;
  const warned = problem(now.warnings, outside);
  const text = warned?.text
    ?? robots(hass, home, now.roomOf)
    ?? appliances(hass, home)
    ?? weatherAhead(hass, home, now)
    ?? timeOfDay(hass, home, now, outside)
    ?? (now.maintenance ? sayCount(now.maintenance, '{n} maintenance item|{n} maintenance items')
      : isCalm(hass, home) ? say('{greeting}. All quiet.', { greeting: greeting(now.hour) }) : `${greeting(now.hour)}.`);
  return { text, short: warned?.short ?? text, outside };
}
