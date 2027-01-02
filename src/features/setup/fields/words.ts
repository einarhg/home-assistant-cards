// The settings in the words of the people who live there: "Bedroom · Wake-up alarm · Time" for a place in them, and "Lamp by the door"
// for an entity. For what changes and for what is wrong in a form.

import { PLAN_DEFAULTS } from '../../../home/settings.ts';
import { numberText, say, sayWord } from '../../../core/say.ts';
import { usualName } from '../../../home/home.ts';
import { isRecord } from '../../../home/rules.ts';
import type { Rule } from '../../../home/rules.ts';
import type { FloorSettings, Settings } from '../../../home/settings.ts';
import { entityName } from '../entities.ts';
import type { SetupHass } from '../inventory.ts';
import type { Difference } from '../merge.ts';
import type { Label } from './label.ts';
import { stepsOf, wayTo } from './paths.ts';

/** What a room is called: its own name, its area's, or its ID. */
export function roomName(settings: Settings, areas: SetupHass['areas'], id: string) {
  const { name, area } = settings.rooms[id] ?? {};
  return (name || areas?.[area ?? '']?.name || id).replace(/\u00ad/g, '');
}
export const roomNames = (settings: Settings, areas: SetupHass['areas']) =>
  Object.keys(settings.rooms).map((id) => ({ id, name: roomName(settings, areas, id) }));
export const deviceName = (device: NonNullable<Settings['devices']>[number]) => device.name || usualName(device) || device.id;
export const floorName = ({ name, id }: Pick<FloorSettings, 'name' | 'id'>) => name || id;

/** The parts of a place's name, from the outside in. */
function namesOf(settings: Settings, areas: SetupHass['areas'], path: string) {
  const steps = stepsOf(path), way = wayTo(settings, path).slice(1);
  /** An item has a name of its own, or an ID, and one without has its number. */
  const ofItem = (value: unknown, n: number) => {
    if (!isRecord(value)) return '';
    if (steps[0] === 'devices' && n === 1) return deviceName(value as unknown as Parameters<typeof deviceName>[0]);
    return [value.name, value.id].find((one): one is string => typeof one === 'string' && !!one.trim()) ?? '';
  };
  return way.flatMap(({ label, value, rule }, n): string[] => {
    const step = steps[n]!, parent = way[n - 1]?.rule.sort.is;
    if (n && steps[n - 1] === 'rooms' && settings.rooms[step] && parent === 'names') return [roomName(settings, areas, step)];
    if (parent === 'list' || parent === 'names') {
      const own = ofItem(value, n) || (parent === 'names' ? step : /^\d+$/.test(step) && rule.sort.is === 'fields' ? String(Number(step) + 1) : '');
      return own ? [own] : [];
    }
    // The lists of rooms and devices need no name: what is in them has one.
    const skip = n === 0 && ['rooms', 'devices', 'plan'].includes(step) || steps[0] === 'plan' && ['floors', 'rooms', 'lamps'].includes(step);
    return skip && way.length > n + 1 ? [] : [label ? say(label.name) : step];
  });
}
export const placeName = (settings: Settings, areas: SetupHass['areas'], path: string) => namesOf(settings, areas, path).join(' · ') || say('The home');

/** A length on the plan in metres. */
export const metresText = (units: number, { plan }: Pick<Settings, 'plan'>) =>
  numberText(Number((units / (plan?.units_per_metre ?? PLAN_DEFAULTS.units_per_metre)).toFixed(2)));

/** A value in words, or nothing where only the settings' own form says it: a list of corners, say. */
export function valueWords(settings: Settings, hass: SetupHass, { rule, label }: { rule: Rule<unknown>; label?: Label | undefined },
  value: unknown): string | undefined {
  const { sort } = rule;
  if (value === undefined) return say('nothing');
  if (typeof value === 'boolean') return say(value ? 'yes' : 'no');
  if (typeof value === 'number') return label?.metres ? `${metresText(value, settings)} m` : `${numberText(value)}${label?.unit ? ` ${label.unit}` : ''}`;
  if (Array.isArray(value) && sort.is === 'list') {
    const all = value.map((one) => (isRecord(one) || Array.isArray(one) ? undefined : valueWords(settings, hass, { rule: sort.item, label }, one)));
    return all.every((one) => one !== undefined) ? all.join(', ') || say('nothing') : undefined;
  }
  if (typeof value !== 'string') return undefined;
  if (sort.is === 'entity') return value === 'lights-off' ? say('Every light off') : entityName(hass, value);
  if (sort.is === 'id' && sort.of === 'room') return roomName(settings, hass.areas, value);
  if (sort.is === 'id' && sort.of === 'device') {
    const device = settings.devices?.find(({ id }) => id === value);
    return device ? deviceName(device) : value;
  }
  if (sort.is === 'id' && sort.of === 'action') return settings.actions?.find(({ id }) => id === value)?.name ?? value;
  if (sort.is === 'area') return hass.areas?.[value]?.name ?? value;
  if (sort.is === 'choice') return label?.choices?.[value] ? say(label.choices[value]) : sayWord(value);
  return value;
}

/** The same for a form that has changed the settings: what goes has its name only in the ones from before. */
export const changesInWords = (from: Settings, to: Settings, hass: SetupHass) => (changes: readonly Difference[]) =>
  changes.map((one) => changedPlaces(one.after === undefined ? from : to, hass, [one])[0]!);

export interface ChangedPlace { name: string; before: string | undefined; after: string | undefined }
/** What changes, in words. `skip`: so many parts of each name are known already, such as the room that a form is about. */
export const changedPlaces = (settings: Settings, hass: SetupHass, changes: readonly Difference[], skip = 0): ChangedPlace[] =>
  changes.map(({ steps, before, after }) => {
  const path = steps.join('/'), last = wayTo(settings, path), known = last.length === steps.length + 1 ? last[last.length - 1] : undefined;
  const words = (value: unknown) => (known ? valueWords(settings, hass, known, value) : value === undefined ? say('nothing') : undefined);
  return { name: namesOf(settings, hass.areas, path).slice(skip).join(' · ') || say('The home'), before: words(before), after: words(after) };
});
