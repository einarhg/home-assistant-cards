// The fields for lists in the settings: a tick for each choice, entities one below the other, or parts with fields of their own.

import { say } from '../../../core/say.ts';
import { isRecord } from '../../../home/rules.ts';
import { html } from '../../../ui/html.ts';
import type { Html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { optionHtml } from '../../../ui/option.ts';
import { idFrom } from '../draft.ts';
import { entityName } from '../entities.ts';
import { defaultsOf, optionsOf } from './choices.ts';
import type { Fields, Place } from './fields.ts';
import { sortHandle } from '../sorting.ts';
import { addHtml, colourHtml, dropHtml, fieldHtml, longInput, ticksHtml } from './widgets.ts';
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

/** Devices or buttons of the home, in the order in which they were picked, and a choice for one more. Without any to pick there is no field. */
function pickedHtml(form: Fields, place: Place, about: About) {
  const ids = (place.value as string[] | undefined) ?? [], options = optionsOf(form, place), left = options.filter(([id]) => !ids.includes(id));
  if (!ids.length && !left.length) return html``;
  const add = say(place.label.add ?? 'Add one');
  return fieldHtml(about, html`<div class="ticks">${ids.map((id, n) => {
    const at = `${about.at}/${n}`, name = options.find(([one]) => one === id)?.[1] ?? id;
    return html`<div data-sorts=${about.at}><span>${name}</span>${sortHandle(about.at, n, ids.length, name)}
      <button class="btn round" data-do="f-drop" data-at=${at} aria-label=${
      say('Take out {name}', { name })}>${haIcon('mdi:close')}</button></div>`;
  })}</div>${left.length ? html`<select name=${about.at} data-add="1" aria-label=${add}>${optionHtml('', add, true)}${
    left.map(([id, name]) => optionHtml(id, name, false))}</select>` : ''}`, { label: false });
}
/** One more was picked. A button without an ID gets one now, from its name, and keeps it. */
export function pickOne(form: Fields, at: string, value: string) {
  const { actions = [] } = form.settings, n = /^#(\d+)$/.exec(value)?.[1], button = n && actions[Number(n)];
  const id = button ? idFrom(button.name, new Set(actions.flatMap((one) => one.id ?? [])), 'button') : value;
  if (button) form.set(`actions/${n}/id`, id);
  form.choose(at, id);
}

/** Parts such as the scenes of a room. One is open at a time. */
function partsHtml(form: Fields, { at, label, value }: Place, about: About) {
  const items = (value as unknown[] | undefined) ?? [];
  return fieldHtml(about, html`${items.map((item, n) => {
    const path = `${at}/${n}`, open = form.item === path || form.item.startsWith(path + '/');
    const { name, id, icon, is } = isRecord(item) ? item : {}, what = label.inside?.is?.choices?.[String(is)];
    const called = name || id ? String(name || id) : say(what ?? 'New');
    return html`<div class="item" data-sorts=${at}><div class="lead"><button class="btn" data-do="f-item" data-at=${path} aria-expanded=${open}><span>${
      called}</span>${icon ? haIcon(String(icon)) : ''}${haIcon(`mdi:chevron-${open ? 'up' : 'down'}`)}</button>${
      sortHandle(at, n, items.length, called)}</div>${open ? html`<div class="inside" data-folds=${at}>${form.html(path)}${dropHtml(path)}</div>` : ''}</div>`;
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
  if (is === 'id') return pickedHtml(form, place, about);
  return fieldHtml(about, longInput(about, form.textOf(at, ((value as unknown[] | undefined) ?? []).join('\n')), 3));
}
