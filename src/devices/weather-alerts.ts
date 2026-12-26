// Official weather warnings, as weather services everywhere write them: in the words of CAP, the Common Alerting Protocol.
// An integration has the worst one as its entity's attributes while that is on, or all of them in a list, `alerts`.

import { stateObj } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';
import { HOUR } from '../core/time.ts';
import { isRecord } from '../home/rules.ts';

/** From the mildest to the worst. */
const COLOURS = ['yellow', 'orange', 'red'] as const;
export interface WeatherAlert {
  colour: typeof COLOURS[number];
  /** What is coming, in a few words, and the rest of what the weather service says. */
  what: string;
  about: string;
  /** When it starts, while that is still to come, and when it ends. */
  from?: number | undefined;
  until?: number | undefined;
}
/** What is further ahead than this can wait. */
const SOON = 24 * HOUR;

const words = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const time = (value: unknown) => Date.parse(words(value)) || undefined;

/** Its colour, or else the one that goes with how severe it is. Green is no warning. */
function colourOf({ color, awareness_level: level, severity }: Record<string, unknown>) {
  const named = /yellow|orange|red|green/i.exec(`${words(color)} ${words(level)}`)?.[0].toLowerCase();
  if (named === 'green') return undefined;
  return COLOURS.find((colour) => colour === named) ?? (/extreme/i.test(words(severity)) ? 'red' : /severe/i.test(words(severity)) ? 'orange' : 'yellow');
}

/** The warnings of an entity that are in force or start within a day, the worst first. */
export function weatherAlerts(hass: HassStates | undefined, entity: string | undefined, now = Date.now()) {
  const { state, attributes = {} } = stateObj(hass, entity) ?? {};
  const all: unknown[] = Array.isArray(attributes.alerts) ? attributes.alerts : state === 'on' ? [attributes] : [];
  const found = all.filter(isRecord).flatMap((alert): WeatherAlert[] => {
    const colour = colourOf(alert), what = (words(alert.headline) || words(alert.event)).replace(/\.$/, '');
    const start = time(alert.onset) ?? time(alert.effective), until = time(alert.expires);
    if (!colour || !what || (until && until <= now) || (start && start > now + SOON)) return [];
    return [{ colour, what, about: words(alert.description), from: start && start > now ? start : undefined, until }];
  });
  return found.sort((a, b) => COLOURS.indexOf(b.colour) - COLOURS.indexOf(a.colour) || (a.from ?? 0) - (b.from ?? 0));
}
