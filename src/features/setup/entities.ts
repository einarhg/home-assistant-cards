// Entities to choose from in the forms: what they are called, what they say now, and lists of them that can be searched.

import { areaOf, isMissing, stateObj } from '../../core/ha.ts';
import { numberText, say } from '../../core/say.ts';
import { humanize } from '../../core/text.ts';
import { durationText } from '../../core/time.ts';
import { html } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import type { SetupHass } from './inventory.ts';

export const entityName = (hass: SetupHass, id: string) => String(stateObj(hass, id)?.attributes?.friendly_name ?? id);

/** What an entity says now, so that two with one name can be told apart, and one that is offline or gone from the others. */
export function entitySays(hass: SetupHass, id: string) {
  const entity = stateObj(hass, id);
  if (!entity) return say('Not in Home Assistant');
  const { state, attributes: a = {} } = entity;
  // When a script or a button was used last tells nobody which one it is. One that nobody has used yet isn't offline.
  if (/^(script|scene|button|input_button)\./.test(id)) return state === 'unavailable' ? say('Offline') : '';
  if (isMissing(state)) return say('Offline');
  // A time by how far it is from now.
  if (/^\d{4}-\d\d-\d\dT/.test(state)) {
    const since = Date.now() - Date.parse(state);
    return say(since < 0 ? 'in {time}' : '{time} ago', { time: durationText(Math.abs(since)) });
  }
  if (id.startsWith('climate.')) return a.current_temperature == null ? '' : `${numberText(Number(a.current_temperature))}°`;
  if (state === 'on' || state === 'off') return say(state === 'on' ? 'On' : 'Off');
  return `${Number.isFinite(Number(state)) ? numberText(state) : humanize(state)}${a.unit_of_measurement ? ` ${String(a.unit_of_measurement)}` : ''}`;
}

export function describeEntity(hass: SetupHass, id: string) {
  const name = entityName(hass, id);
  return [name, entitySays(hass, id), name === id ? '' : id].filter(Boolean).join(' · ');
}

export const byEntityName = (hass: SetupHass, ids: readonly string[]) =>
  [...ids].sort((a, b) => entityName(hass, a).localeCompare(entityName(hass, b), undefined, { numeric: true }));

/** Whether every word of a search is in an entity's name, its ID or its area's name. */
export function found(hass: SetupHass, id: string, query: string) {
  const area = hass.areas?.[areaOf(hass, id) ?? '']?.name ?? '';
  const text = `${entityName(hass, id)} ${id} ${area}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

export type EntityGroup = [title: string, ids: readonly string[]];

/** A list to choose from. `empty`: what it says when nothing is chosen. `query`: only what a search finds, and the one that is chosen. */
export function entitySelect(hass: SetupHass, { name, value, empty, groups, query = '', extra = '' }: {
  name: string; value?: string | undefined; empty: string; groups: readonly EntityGroup[]; query?: string; extra?: Html | '';
}) {
  const option = (id: string) => html`<option value=${id} ?selected=${value === id}>${describeEntity(hass, id)}</option>`;
  const fits = (id: string) => id === value || !query || found(hass, id, query);
  const shown = groups.map(([title, ids]) => [title, ids.filter(fits)] as const).filter(([, ids]) => ids.length);
  return html`<select name=${name}><option value="" ?selected=${!value}>${empty}</option>${extra}${shown.map(([title, ids]) =>
    (shown.length > 1 && title ? html`<optgroup label=${title}>${ids.map(option)}</optgroup>` : ids.map(option)))}</select>`;
}

/** So many entities fit in a list that nobody has to search. */
const MANY = 12;
/** The field that searches the lists of a form. Nothing where they are short. */
export const searchHtml = (query: string, most: number) => (most <= MANY && !query ? ''
  : html`<label>${say('Search')}<input type="search" name="query" value=${query} autocomplete="off" placeholder=${say('Name, room or entity ID')}></label>`);
