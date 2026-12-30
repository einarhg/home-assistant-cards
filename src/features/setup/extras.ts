// What the cards can show only because an automation of Home Assistant keeps it: a load that waits, lights for films, the wake-up
// alarm, what a hot tub is doing. The settings name the helpers. This says whether they are there, whether an automation does anything with them,
// and whether it was told the same as the settings.

import { attrOf, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { say, sayList } from '../../core/say.ts';
import { durationText } from '../../core/time.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import type { Ask } from '../../home/store.ts';
import { relatedTo } from './related.ts';
import { alarmTwice, filmFollowTwice, filmLightsTwice, heaterTwice, otherwise } from './twice.ts';
import type { Twice } from './twice.ts';

export interface Extra {
  name: string;
  /** `works`: an automation is on for it. `broken`: it can't work, or does something else than the settings say. `unknown`: Home Assistant doesn't say. */
  state: 'works' | 'broken' | 'unknown';
  about: string;
}

/**
 * `helpers`: what has to be there. `drives`: the ones by which its automation is found, or none for what a script does alone. `beside`: it is only
 * the one if it uses one of these too. `twice`: what its blueprint has from the settings too, and `script` the one that has it when that is no automation.
 */
interface Needs {
  name: string;
  helpers: (string | undefined)[];
  drives?: (string | undefined)[];
  beside?: (string | undefined)[];
  script?: string;
  twice?: Twice[];
}

function needsOf(home: Home): Needs[] {
  const { films } = home, tv = devicesOf(home, 'tv').find(({ id }) => id === films?.tv)?.entity, player = films?.player ?? tv;
  return [
    ...devicesOf(home, 'appliance').flatMap(({ name, waiting }) =>
      (waiting ? [{ name: say('{name}: a finished load', { name }), helpers: [waiting], drives: [waiting] }] : [])),
    ...(films?.script ? [{ name: films.name ?? say('Movie night'), helpers: [films.script, films.mode, films.levels],
      script: films.script, twice: filmLightsTwice(films) }] : []),
    // The menu has a switch for it, which does nothing without that automation. The blueprint reads the helper only in a template, which Home
    // Assistant doesn't see: it is known by the player that it follows, and by the script that it runs. Others use the player too.
    ...(films?.script && films.mode && player ? [{
      name: say('{name}: lights that follow the film', { name: films.name ?? say('Movie night') }), helpers: [films.mode], drives: [player],
      beside: [films.script, films.mode], twice: filmFollowTwice(home),
    }] : []),
    ...devicesOf(home, 'heater').flatMap((heater) => {
      const { name, record } = heater;
      if (!record) return [];
      const { state, since, calendar } = record;
      return [{ name: say('{name}: what it is doing', { name }), helpers: [state, since, calendar], drives: [state], twice: heaterTwice(heater) }];
    }),
    ...home.rooms.flatMap(({ name, alarm }) => {
      if (!alarm) return [];
      const { time, active, weekend, covers, lights, brightness, minutes } = alarm;
      const helpers = [time, active, weekend?.time, weekend?.active, covers, lights, brightness, minutes];
      return [{ name: say('{name}: wake-up alarm', { name }), helpers, drives: [time, active, weekend?.time, weekend?.active], twice: alarmTwice(alarm) }];
    }),
  ];
}

/** What this home could have besides, by name. */
export const notSetUp = (home: Home) => [
  ...(devicesOf(home, 'appliance').some(({ waiting }) => !waiting) ? [say('a reminder of a finished load')] : []),
  ...(!home.films && devicesOf(home, 'tv').length ? [say('lights for films')] : []),
  ...(devicesOf(home, 'heater').some(({ power, record }) => power && !record) ? [say('what a hot tub is doing')] : []),
  ...(!home.rooms.some(({ alarm }) => alarm) ? [say('a wake-up alarm')] : []),
];

async function check(ask: Ask, hass: HassStates, { name, helpers, drives, beside, script, twice = [] }: Needs, now: number): Promise<Extra> {
  const is = (state: Extra['state'], about: string): Extra => ({ name, state, about });
  const gone = helpers.filter((id): id is string => !!id && !stateObj(hass, id));
  if (gone.length) return is('broken', say('Not in Home Assistant: {list}', { list: gone.join(', ') }));
  const called = (id: string) => String(attrOf(hass, id, 'friendly_name') ?? id);
  /** Several may have to do with it, such as one of the home's own. It is right when one of those with something to compare is. */
  const unlike = async (ids: readonly string[]) => {
    const all = twice.length ? await Promise.all(ids.map(async (id) => ({ id, list: await otherwise(ask, id, twice) }))) : [];
    const wrong = all.find(({ list }) => list.length);
    return wrong && is('broken', say('{name} has something else than the settings: {list}. Change it in Home Assistant too.',
      { name: called(wrong.id), list: sayList(wrong.list) }));
  };
  if (!drives) return await unlike(script ? [script] : []) ?? is('works', say('Its script and helpers are there.'));
  const about = (ids: (string | undefined)[] = []) => Promise.all(ids.flatMap((id) => (id ? [relatedTo(ask, id)] : [])));
  const [answers, others] = await Promise.all([about(drives), about(beside)]);
  if (answers.every(({ knows }) => !knows)) {
    return is('unknown', say('Its helpers are there. Home Assistant doesn’t say whether an automation uses them.'));
  }
  const automations = [...new Set(answers.flatMap(({ named }) => named('automation')))]
    .filter((id) => !beside || others.some(({ named }) => named('automation').includes(id)));
  const on = automations.filter((id) => stateOf(hass, id) === 'on');
  if (!automations.length) {
    return is('unknown', say('Its helpers are there. Home Assistant names no automation for them, but it misses one that reads them only in a template.'));
  }
  if (!on.length) return is('broken', say('Its automation is switched off: {name}', { name: automations.map(called).join(', ') }));
  const wrong = await unlike(on);
  if (wrong) return wrong;
  const last = Math.max(...on.map((id) => Date.parse(String(attrOf(hass, id, 'last_triggered') ?? '')) || 0));
  return is('works', last ? say('Its automation last ran {time} ago.', { time: durationText(now - last) })
    : say('Its automation is on, and has not run yet.'));
}

export const checkExtras = (ask: Ask, hass: HassStates, home: Home, now = Date.now()) =>
  Promise.all(needsOf(home).map((needs) => check(ask, hass, needs, now)));
