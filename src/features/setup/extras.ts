// What the cards can show only because an automation of Home Assistant keeps it: a load that waits, lights for films, the wake-up
// alarm. The settings name the helpers. This says whether they are there, and whether an automation does anything with them.

import { attrOf, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { durationText } from '../../core/time.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { isRecord } from '../../home/rules.ts';
import type { Ask } from '../../home/store.ts';

export interface Extra {
  name: string;
  /** `works`: an automation is on for it. `broken`: it can't work. `unknown`: Home Assistant doesn't say. */
  state: 'works' | 'broken' | 'unknown';
  about: string;
}

/** `helpers`: what has to be there. `drives`: the ones by which its automation is found, or none for what a script does alone. */
interface Needs { name: string; helpers: (string | undefined)[]; drives?: (string | undefined)[] }

function needsOf(home: Home): Needs[] {
  const { films } = home;
  return [
    ...devicesOf(home, 'appliance').flatMap(({ name, waiting }) =>
      (waiting ? [{ name: say('{name}: a finished load', { name }), helpers: [waiting], drives: [waiting] }] : [])),
    ...(films ? [{ name: films.name ?? say('Movie night'), helpers: [films.script, films.mode, films.levels] }] : []),
    ...home.rooms.flatMap(({ name, alarm }) => {
      if (!alarm) return [];
      const { time, active, weekend, covers, lights, brightness, minutes } = alarm;
      const helpers = [time, active, weekend?.time, weekend?.active, covers, lights, brightness, minutes];
      return [{ name: say('{name}: wake-up alarm', { name }), helpers, drives: [time, active, weekend?.time, weekend?.active] }];
    }),
  ];
}

/** What this home could have besides, by name. */
export const notSetUp = (home: Home) => [
  ...(devicesOf(home, 'appliance').some(({ waiting }) => !waiting) ? [say('a reminder of a finished load')] : []),
  ...(!home.films && devicesOf(home, 'tv').length ? [say('lights for films')] : []),
  ...(!home.rooms.some(({ alarm }) => alarm) ? [say('a wake-up alarm')] : []),
];

/** The automations that Home Assistant knows to use an entity, or nothing when it doesn't answer. */
async function relatedTo(ask: Ask, id: string) {
  const related = await Promise.resolve(ask({ type: 'search/related', item_type: 'entity', item_id: id })).catch(() => undefined);
  if (!isRecord(related) || !Object.keys(related).length) return undefined;
  return Array.isArray(related.automation) ? related.automation.map(String) : [];
}

async function check(ask: Ask, hass: HassStates, { name, helpers, drives }: Needs, now: number): Promise<Extra> {
  const is = (state: Extra['state'], about: string): Extra => ({ name, state, about });
  const gone = helpers.filter((id): id is string => !!id && !stateObj(hass, id));
  if (gone.length) return is('broken', say('Not in Home Assistant: {list}', { list: gone.join(', ') }));
  if (!drives) return is('works', say('Its script and helpers are there.'));
  const answers = await Promise.all(drives.flatMap((id) => (id ? [relatedTo(ask, id)] : [])));
  if (answers.every((answer) => !answer)) {
    return is('unknown', say('Its helpers are there. Home Assistant doesn’t say whether an automation uses them.'));
  }
  const automations = [...new Set(answers.flatMap((answer) => answer ?? []))];
  const called = (id: string) => String(attrOf(hass, id, 'friendly_name') ?? id);
  const on = automations.filter((id) => stateOf(hass, id) === 'on');
  if (!automations.length) {
    return is('unknown', say('Its helpers are there. Home Assistant names no automation for them, but it misses one that reads them only in a template.'));
  }
  if (!on.length) return is('broken', say('Its automation is switched off: {name}', { name: automations.map(called).join(', ') }));
  const last = Math.max(...on.map((id) => Date.parse(String(attrOf(hass, id, 'last_triggered') ?? '')) || 0));
  return is('works', last ? say('Its automation last ran {time} ago.', { time: durationText(now - last) })
    : say('Its automation is on, and has not run yet.'));
}

export const checkExtras = (ask: Ask, hass: HassStates, home: Home, now = Date.now()) =>
  Promise.all(needsOf(home).map((needs) => check(ask, hass, needs, now)));
