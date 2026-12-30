// What a home has in two places: a blueprint has to know some of the settings while no card is open. This says what isn't the same any more.

import { fields } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { threshold } from '../../devices/heater/heater.ts';
import { filmTv } from '../../devices/player/film.ts';
import type { Device, Films, Home, Room } from '../../home/home.ts';
import { isRecord } from '../../home/rules.ts';
import type { Ask } from '../../home/store.ts';
import { relatedTo } from './related.ts';
import { DEVICE, RECORD } from './fields/device-labels.ts';
import { FILMS } from './fields/home-labels.ts';
import { ALARM } from './fields/room-labels.ts';

/** One thing that both have. `variable`: what a blueprint in home-assistant/ calls it. `differs`: what isn't the same, in words. */
export interface Twice { variable: string; differs(there: unknown, config: Record<string, unknown>): string[] }

/** The same value. What the settings leave out is nobody's mistake: then only the automation has it. */
const same = (variable: string, name: string, value: string | number | undefined): Twice => ({
  variable,
  differs: (there) => (value === undefined || [there].flat().some((one) => String(one) === String(value)) ? [] : [name]),
});

type Lamp = Films['lamps'][number];
const levelsOf = (lamp: Partial<Lamp>) => JSON.stringify([[...lamp.lights ?? []].sort(), lamp.film, lamp.intermission]);
/** The groups that only one of them has, or that have other lights or levels there. What a group is called makes no difference to its script. */
const lampsThat = (lamps: readonly Lamp[]): Twice => ({
  variable: 'lamps',
  differs(there) {
    const theirs = new Map((Array.isArray(there) ? there : []).filter(isRecord).map((lamp) => [String(lamp.id), lamp as Partial<Lamp>]));
    const ours = lamps.filter(({ id }) => !theirs.has(id) || levelsOf(theirs.get(id)!) !== levelsOf(lamps.find((lamp) => lamp.id === id)!));
    const gone = [...theirs].filter(([id]) => !lamps.some((lamp) => lamp.id === id)).map(([id, { name }]) => name ?? id);
    return [...ours.map(({ name }) => name), ...gone];
  },
});

/** film-lights.yaml */
export const filmLightsTwice = ({ lamps, levels, mode, saved }: Films) => [
  lampsThat(lamps), same('levels_helper', say(FILMS.levels.name), levels), same('mode_helper', say(FILMS.mode.name), mode),
  same('saved', say(FILMS.saved.name), saved?.replace(/^scene\./, '')),
];
/** film-follow.yaml. It may watch any of the players that are the same TV. */
export function filmFollowTwice(home: Home): Twice[] {
  const { films } = home, tv = filmTv(home), screens: unknown[] = [tv?.entity, ...tv?.also ?? []];
  return [same('mode_helper', say(FILMS.mode.name), films?.mode), same('player_entity', say(FILMS.player.name), films?.player ?? tv?.entity),
    { variable: 'tv', differs: (there) => (!tv || screens.includes(there) ? [] : [say(FILMS.tv.name)]) }];
}
/** hot-tub-record.yaml. A tub with one temperature has the same twice there. */
export function heaterTwice(heater: Device<'heater'>): Twice[] {
  const { power, record, use_temperature: use, standby_temperature: standby = use, no_load_watts: nothing } = heater, names = DEVICE.heater;
  return [
    same('state', say(RECORD.state.name), record?.state), same('power', say(names.power.name), power), same('since', say(RECORD.since.name), record?.since),
    same('calendar', say(RECORD.calendar.name), record?.calendar), same('limit', say(names.heating_watts.name), threshold(heater)),
    same('use', say(names.use_temperature.name), use), same('standby', say(names.standby_temperature.name), standby),
    same('nothing', say(names.no_load_watts.name), nothing),
  ];
}
/** wake-up.yaml */
export function alarmTwice({ time, active, weekend, covers, lights, brightness, minutes }: NonNullable<Room['alarm']>): Twice[] {
  const names = ALARM, enabled = same('helper', say(names.active.name), active);
  return [
    // The usual time is only in the trigger, unlike the weekend time.
    { variable: enabled.variable, differs(helper, config) {
      const triggers = config.triggers ?? config.trigger;
      const usual = Array.isArray(triggers) && triggers.filter(isRecord).find((trigger) => trigger.id === 'usual');
      const list = enabled.differs(helper, config);
      if (usual && usual.at !== time) list.push(say(names.time.name));
      return list;
    } },
    same('weekend_time', say(names.weekend.name), weekend?.time),
    same('weekend_helper', say(names.weekend.name), weekend?.active), same('covers_helper', say(names.covers.name), covers),
    same('lights_helper', say(names.lights.name), lights), same('brightness_helper', say(names.brightness.name), brightness),
    same('minutes_helper', say(names.minutes.name), minutes),
  ];
}

/**
 * What the automation or script `id` has otherwise than the settings, in words. Nothing when it is the home's own, and has none of the names of
 * the blueprint: nobody can tell then. Home Assistant only says it to an administrator.
 */
export async function differencesFromBlueprint(ask: Ask, id: string, twice: readonly Twice[], active?: string) {
  const answer = await Promise.resolve(ask({ type: `${id.split('.')[0]}/config`, entity_id: id })).catch(() => undefined);
  const config = fields(fields(answer).config), variables = fields(config.variables);
  if (active && variables.helper !== active) return undefined;
  if (!twice.every(({ variable }) => variable in variables)) return undefined;
  return [...new Set(twice.flatMap(({ variable, differs }) => differs(variables[variable], config)))];
}

/** When the time changed, Home Assistant may no longer relate the alarm to any helper on the panel.
 * Find instances of the imported blueprint, then identify the room by its on/off helper. */
export async function alarmCandidates(ask: Ask) {
  const list = await Promise.resolve(ask({ type: 'blueprint/list', domain: 'automation' })).catch(() => undefined);
  const paths = Object.entries(fields(list)).flatMap(([path, entry]) =>
    [path, fields(fields(entry).metadata).source_url].some(one => typeof one === 'string' && /(^|\/)wake-up\.yaml$/.test(one)) ? [path] : []);
  const results = await Promise.all(paths.map(path => relatedTo(ask, path, 'automation_blueprint')));
  return results.flatMap(result => result.named('automation'));
}
