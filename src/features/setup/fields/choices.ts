// What can be chosen in a field that has a list of choices: rooms, areas, modules, the tabs, a thermostat's modes.

import { attrOf } from '../../../core/ha.ts';
import { LANGUAGES } from '../../../core/languages.ts';
import { say, sayWord } from '../../../core/say.ts';
import { applianceModules } from '../../../devices/appliance/index.ts';
import { modeName } from '../../../devices/climate/thermostat.ts';
import type { Described } from '../../../devices/facts.ts';
import { otherModules } from '../../../devices/other/index.ts';
import { filmModules } from '../../../devices/player/film.ts';
import { playerModules } from '../../../devices/player/index.ts';
import { vacuumModules } from '../../../devices/vacuum/index.ts';
import { DEVICE_TABS } from '../../../home/settings.ts';
import type { Settings } from '../../../home/settings.ts';
import { same } from '../merge.ts';
import type { Fields, Place } from './fields.ts';
import { stepsOf, valueAt } from './paths.ts';
import { deviceName, roomName, roomNames } from './words.ts';

type Options = [value: string, name: string][];

/** The modules of a kind of device. The general one is what a device has without a choice. */
export const modulesOf = (kind: unknown): readonly Described[] =>
  (kind === 'vacuum' ? vacuumModules : kind === 'appliance' ? applianceModules : kind === 'player' ? playerModules : kind === 'other' ? otherModules : []);

function moduleOptions(settings: Settings, at: string): Options {
  const kind = at.startsWith('films') ? 'film' : (valueAt(settings, stepsOf(at).slice(0, -1).join('/')) as { kind?: string }).kind;
  const known = builtIns(kind);
  const own = Object.keys(settings.modules ?? {}).filter((id) => {
    const spec = settings.home?.adapters?.find(a => a.id === id);
    return (!spec || spec.kind === kind) && !known.some(module => module.id === id);
  });
  const available = known.filter(({ id }) => id !== 'general' && !settings.home?.adapters?.some(a => a.id === id && a.kind !== kind));
  return [...available.map(({ id, name }): [string, string] => [id, sayWord(name)]),
    ...own.map((id): [string, string] => [id, say('{id} (your own)', { id })])];
}

/** Doors and gaps on the plan. One without an ID can't be named by a sensor: the floor plan gives new ones an ID. */
const openingOptions = ({ plan }: Settings): Options => (plan?.floors ?? []).flatMap(({ openings = [] }) =>
  openings.flatMap(({ id, type }): Options => (id && type !== 'window' ? [[id, id]] : [])));

/** A button has a name, and an ID only once something goes by it. Until then its number stands for it (`pickOne` in lists.ts). */
const actionOptions = ({ actions = [] }: Settings): Options => actions.map(({ id, name }, n) => [id ?? `#${n}`, name]);
const deviceOptions = ({ hass, settings }: Fields): Options => (settings.devices ?? []).map((device) =>
  [device.id, [deviceName(device), device.room && roomName(settings, hass.areas, device.room)].filter(Boolean).join(' · ')]);

/** The home's private modules that have no contract yet, and the one that this contract is for. */
function privateOptions({ home, modules = {} }: Settings, at: string): Options {
  const taken = (home?.adapters ?? []).flatMap(({ id }, n) => (at === `home/adapters/${n}/id` ? [] : [id]));
  return Object.keys(modules).filter((id) => !taken.includes(id)).map((id) => [id, id]);
}
export const builtIns = (kind: unknown): readonly { id: string; name: string }[] => (kind === 'film' ? filmModules : modulesOf(kind));
const baseOptions = (settings: Settings, at: string): Options => builtIns(valueAt(settings, at.replace(/base$/, 'kind'))).map(({ id, name }) =>
  [id, id === 'general' ? say('The basics') : sayWord(name)]);

/** Every mode that a thermostat in the settings has. */
function modes({ hass, settings }: Fields): string[] {
  const all = Object.values(settings.rooms).flatMap(({ climate }) => (climate ? [attrOf(hass, climate, 'hvac_modes') ?? []].flat().map(String) : []));
  return [...new Set([...all, ...settings.home?.climate_modes ?? []])];
}

export function optionsOf(form: Fields, { at, rule: { sort }, label }: Pick<Place, 'at' | 'rule' | 'label'>): Options {
  const { hass, settings } = form;
  if (sort.is === 'list') {
    if (at === 'home/climate_modes') return modes(form).map((mode) => [mode, modeName(mode)]);
    return optionsOf(form, { at, rule: sort.item, label });
  }
  if (sort.is === 'area') {
    return Object.entries(hass.areas ?? {}).flatMap(([id, area]): Options => (area ? [[id, area.name]] : [])).sort(([, a], [, b]) => a.localeCompare(b));
  }
  if (sort.is === 'choice') {
    if (at === 'home/language') return LANGUAGES.map(({ id, name }) => [id, name]);
    return sort.values.map((value) => [String(value), label.choices?.[value] ? say(label.choices[value]) : sayWord(String(value))]);
  }
  if (sort.is !== 'id') return [];
  if (sort.of === 'room') return roomNames(settings, hass.areas).map(({ id, name }) => [id, name]);
  if (sort.of === 'tv') return (settings.devices ?? []).flatMap((device): Options => (device.kind === 'tv' ? [[device.id, deviceName(device)]] : []));
  if (sort.of === 'device') return deviceOptions(form);
  if (sort.of === 'action') return actionOptions(settings);
  if (sort.of === 'private') return privateOptions(settings, at);
  if (sort.of === 'base') return baseOptions(settings, at);
  return sort.of === 'opening' ? openingOptions(settings) : moduleOptions(settings, at);
}

/** What counts while nothing is chosen. Security and Energy are for a home that picks them. */
export const defaultsOf = ({ at }: Pick<Place, 'at'> & Partial<Place>, options: readonly string[]) =>
  options.filter((id) => at !== 'home/tabs' || !DEVICE_TABS.some((tab) => tab === id));
export const sameChoice = (a: readonly string[], b: readonly string[]) => same(a, b);
