// What the cards can show only because an automation of Home Assistant keeps it: a load that waits, lights for films, the wake-up
// alarm, what a hot tub is doing. The settings name the helpers. This says whether they are there, whether an automation does anything with them,
// and whether it was told the same as the settings.

import { attrOf, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { say, sayList } from '../../core/say.ts';
import { durationText } from '../../core/time.ts';
import { filmTv } from '../../devices/player/film.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import type { Ask } from '../../home/store.ts';
import { relatedTo } from './related.ts';
import { alarmCandidates, alarmTwice, filmFollowTwice, filmLightsTwice, heaterTwice, differencesFromBlueprint } from './twice.ts';
import type { Twice } from './twice.ts';

export interface Extra {
  name: string;
  /** `works`: an automation is on for it. `broken`: it can't work, or does something else than the settings say. `unknown`: Home Assistant doesn't say. */
  state: 'works' | 'broken' | 'unknown';
  about: string;
}

/**
 * `helpers`: what has to be there. `drives`: the ones by which its automation is found, or none for what a script does alone. `beside`: find film
 * automations by these even if the player changed. `twice`: what its blueprint has from the settings too, and `script` its script.
 */
interface Needs {
  name: string;
  helpers: (string | undefined)[];
  drives?: (string | undefined)[];
  beside?: (string | undefined)[];
  script?: string;
  alarmActive?: string;
  twice?: Twice[];
}

function needsOf(home: Home): Needs[] {
  const { films } = home, player = films?.player ?? filmTv(home)?.entity;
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
      return [{ name: say('{name}: what it is doing', { name }), helpers: [state, since, calendar], drives: [state, since], twice: heaterTwice(heater) }];
    }),
    ...home.rooms.flatMap(({ name, alarm }) => {
      if (!alarm) return [];
      const { time, active, weekend, covers, lights, brightness, minutes } = alarm;
      const helpers = [time, active, weekend?.time, weekend?.active, covers, lights, brightness, minutes];
      return [{ name: say('{name}: wake-up alarm', { name }), helpers, alarmActive: active,
        drives: [time, active, weekend?.time, weekend?.active], twice: alarmTwice(alarm) }];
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

async function check(ask: Ask, hass: HassStates, needs: Needs, now: number, alarms: () => Promise<string[]>): Promise<Extra> {
  const { name, helpers, drives, beside, script, alarmActive, twice = [] } = needs;
  const is = (state: Extra['state'], about: string): Extra => ({ name, state, about });
  const gone = helpers.filter((id): id is string => !!id && !stateObj(hass, id));
  if (gone.length) return is('broken', say('Not in Home Assistant: {list}', { list: gone.join(', ') }));
  const called = (id: string) => String(attrOf(hass, id, 'friendly_name') ?? id);
  const mismatch = (id: string, list: string[]) => is('broken',
    say('{name} has something else than the settings: {list}. Change it in Home Assistant too.', { name: called(id), list: sayList(list) }));
  if (!drives) {
    const list = script ? await differencesFromBlueprint(ask, script, twice) : undefined;
    return script && list?.length ? mismatch(script, list) : is('works', say('Its script and helpers are there.'));
  }
  const about = (ids: (string | undefined)[] = []) => Promise.all(ids.flatMap((id) => (id ? [relatedTo(ask, id)] : [])));
  const [answers, others] = await Promise.all([about(drives), about(beside)]);
  const primary = new Set(answers.flatMap(({ named }) => named('automation')));
  const secondary = new Set(others.flatMap(({ named }) => named('automation')));
  // A changed player is no longer related. The film script still leads to its blueprint.
  const candidates = [...(beside ? secondary : primary)];
  const checked = await Promise.all(candidates.map(async (id) => ({
    id, list: twice.length ? await differencesFromBlueprint(ask, id, twice) : undefined,
  })));
  // A notification may read the same helper. Identify the writer before checking whether it is enabled.
  const known = checked.filter(({ list }) => list !== undefined);
  if (alarmActive && !known.length) {
    const remaining = (await alarms()).filter(id => !primary.has(id));
    const matches = await Promise.all(remaining.map(async id => ({ id, list: await differencesFromBlueprint(ask, id, twice, alarmActive) })));
    known.push(...matches.filter(({ list }) => list !== undefined));
  }
  const found = known.length ? known : checked.filter(({ id }) => primary.has(id));
  if (!found.length && [...answers, ...others].every(({ knows }) => !knows)) {
    return is('unknown', say('Its helpers are there. Home Assistant doesn’t say whether an automation uses them.'));
  }
  if (!found.length) {
    return is('unknown', say('Its helpers are there. Home Assistant names no automation for them, but it misses one that reads them only in a template.'));
  }
  const enabled = found.filter(({ id }) => stateOf(hass, id) === 'on');
  if (!enabled.length) return is('broken', say('Its automation is switched off: {name}', { name: found.map(({ id }) => called(id)).join(', ') }));
  const wrong = enabled.find(({ list }) => list?.length);
  if (wrong?.list) return mismatch(wrong.id, wrong.list);
  const on = enabled.map(({ id }) => id);
  const last = Math.max(...on.map((id) => Date.parse(String(attrOf(hass, id, 'last_triggered') ?? '')) || 0));
  return is('works', last ? say('Its automation last ran {time} ago.', { time: durationText(now - last) })
    : say('Its automation is on, and has not run yet.'));
}

export const checkExtras = (ask: Ask, hass: HassStates, home: Home, now = Date.now()) => {
  let candidates: Promise<string[]> | undefined;
  const alarms = () => candidates ??= alarmCandidates(ask);
  return Promise.all(needsOf(home).map((needs) => check(ask, hass, needs, now, alarms)));
};
