// The fields for lists in the settings: a tick for each choice, entities one below the other, or parts with fields of their own.

import { say } from '../../../core/say.ts';
import { isRecord } from '../../../home/rules.ts';
import { html } from '../../../ui/html.ts';
import type { Html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { entityName } from '../entities.ts';
import { defaultsOf, optionsOf } from './choices.ts';
import type { Fields, Place } from './fields.ts';
import { addHtml, colourHtml, fieldHtml, itemButtons, longInput, ticksHtml } from './widgets.ts';
import type { About } from './widgets.ts';

/** Entities in their order, each with a way out, and a picker for one more. */
function entitiesHtml(form: Fields, place: Place, about: About) {
  const { hass } = form, ids = (place.value as string[] | undefined) ?? [], { rule, label } = place;
  const item = rule.sort.is === 'list' ? rule.sort.item : rule;
  const add = form.entity({ at: about.at, rule: item, label: { ...label, empty: label.add ?? 'Add one' }, value: undefined },
    { needed: true, name: about.name });
  return fieldHtml(about, html`<div class="rows">${ids.map((id, n) => html`<div>
      ${form.entity({ at: `${about.at}/${n}`, rule: item, label, value: id }, { needed: true, name: about.name })}
      <button class="btn round" data-do="f-drop" data-at=${`${about.at}/${n}`} aria-label=${say('Take out {name}', { name: entityName(hass, id) })}>${
        haIcon('mdi:close')}</button>
    </div>`)}</div>${add}`, { label: false });
}

/** Parts such as the scenes of a room. One is open at a time. */
function partsHtml(form: Fields, { at, label, value }: Place, about: About) {
  const items = (value as unknown[] | undefined) ?? [];
  return fieldHtml(about, html`${items.map((item, n) => {
    const path = `${at}/${n}`, open = form.item === path || form.item.startsWith(path + '/'), { name, icon } = isRecord(item) ? item : {};
    return html`<div class="item"><button class="btn" data-do="f-item" data-at=${path} aria-expanded=${open}><span>${name ? String(name) : say('New')}</span>${
      icon ? haIcon(String(icon)) : ''}${haIcon(`mdi:chevron-${open ? 'up' : 'down'}`)}</button>${
      open ? html`${form.html(path)}${itemButtons(path, n, items.length)}` : ''}</div>`;
  })}${addHtml(at, say(label.add ?? 'Add one'))}`, { label: false });
}

const coloursHtml = (place: Place, about: About) => fieldHtml(about, html`${((place.value as string[] | undefined) ?? []).map((colour, n) =>
  colourHtml({ ...about, at: `${about.at}/${n}` }, colour, 'f-drop'))}${addHtml(about.at, say(place.label.add ?? 'Add one'))}`, { label: false });

export function listHtml(form: Fields, place: Place, about: About): Html {
  const { at, rule: { sort }, label, value } = place;
  if (sort.is !== 'list') return html``;
  const is = sort.item.sort.is;
  if (label.all) {
    const options = optionsOf(form, place);
    // One that isn't offered any more can still be taken out.
    const chosen = (value as string[] | undefined) ?? defaultsOf(place, options.map(([id]) => id));
    const all = [...options, ...chosen.filter((id) => !options.some(([one]) => one === id)).map((id): [string, string] => [id, id])];
    return all.length ? fieldHtml(about, ticksHtml(at, all, chosen, label.order), { label: false }) : html``;
  }
  if (is === 'entity') return entitiesHtml(form, place, about);
  if (is === 'fields') return partsHtml(form, place, about);
  if (is === 'colour') return coloursHtml(place, about);
  return fieldHtml(about, longInput(about, form.textOf(at, ((value as unknown[] | undefined) ?? []).join('\n')), 3));
}
