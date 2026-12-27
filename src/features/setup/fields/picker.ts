// Picks an entity or an icon: what is chosen as a button, and once that is pressed a search with what fits below it.

import { areaOf, stateObj } from '../../../core/ha.ts';
import { say } from '../../../core/say.ts';
import { html } from '../../../ui/html.ts';
import type { Html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { byEntityName, entityName, entitySays, found } from '../entities.ts';
import type { EntityGroup } from '../entities.ts';
import type { SetupHass } from '../inventory.ts';
import { ICONS } from './icons.ts';

/** So many are listed at once. A search finds the others. */
const LISTED = 40;
const domainOf = (id: string) => id.split('.')[0]!;

/** The entities that a field takes: in this area first, and what measures the right thing before anything else. */
export function entityGroups(hass: SetupHass, { domains, classes, area }: {
  domains: readonly string[]; classes?: readonly string[] | undefined; area?: string | undefined;
}): EntityGroup[] {
  const all = byEntityName(hass, Object.keys(hass.states ?? {}).filter((id) => !domains.length || domains.includes(domainOf(id))));
  const measures = (id: string) => !classes || classes.includes(String(stateObj(hass, id)?.attributes?.device_class ?? ''));
  // What somebody hid may be right all the same: people hide the groups that they only use on dashboards.
  const visible = (id: string) => !hass.entities?.[id]?.hidden && !hass.entities?.[id]?.entity_category;
  const best = all.filter((id) => measures(id) && visible(id)), isHere = (id: string) => !!area && areaOf(hass, id) === area;
  const here = best.filter(isHere), elsewhere = best.filter((id) => !isHere(id)), others = all.filter((id) => !best.includes(id));
  // Few plugs are a light, so they come after the lights.
  const [first] = domains, plain = elsewhere.filter((id) => domains.length < 2 || domainOf(id) === first);
  return [
    [hass.areas?.[area ?? '']?.name ?? '', here], [here.length ? say('Elsewhere') : '', plain],
    [say(domains.includes('switch') ? 'Switches' : 'Others that fit'), elsewhere.filter((id) => !plain.includes(id))], [say('Less likely'), others],
  ];
}

/** Helpers are made in Home Assistant, on a page of their own. */
const helpersHtml = (domains: readonly string[]) => (domains.some((domain) => domain.startsWith('input_'))
  ? html` <a href="/config/helpers" target="_blank" rel="noreferrer">${say('Make a helper in Home Assistant')}</a>` : '');

interface Pick {
  at: string;
  name: string;
  value?: string | undefined;
  /** What it says when nothing is chosen. */
  empty: string;
  groups: readonly EntityGroup[];
  domains: readonly string[];
  open: boolean;
  query: string;
  /** What can be chosen besides entities. */
  extra?: readonly (readonly [value: string, name: string])[];
  /** Nothing can't be chosen here. */
  needed?: boolean;
}

const optionHtml = (at: string, value: string, picked: boolean, name: string, about = '') => html`<button class="row" data-do="f-choose" data-at=${
  at} data-value=${value}
  aria-pressed=${picked}><span>${name}${about && html`<small>${about}</small>`}</span>${picked ? haIcon('mdi:check') : ''}</button>`;
const aboutEntity = (hass: SetupHass, id: string) => [entitySays(hass, id), entityName(hass, id) === id ? '' : id].filter(Boolean).join(' · ');

function choicesHtml(hass: SetupHass, { at, value, empty, groups, domains, query, extra = [], needed }: Pick) {
  const fits = groups.map(([title, ids]) => [title, query ? ids.filter((id) => found(hass, id, query)) : ids] as const).filter(([, ids]) => ids.length);
  const count = fits.reduce((sum, [, ids]) => sum + ids.length, 0);
  let left = LISTED;
  const parts = fits.map(([title, ids]) => {
    const shown = ids.slice(0, left);
    left -= shown.length;
    return shown.length ? html`${title && html`<h4>${title}</h4>`}${shown.map((id) =>
      optionHtml(at, id, id === value, entityName(hass, id), aboutEntity(hass, id)))}` : '';
  });
  const none = groups.every(([, ids]) => !ids.length), typed = query.trim().toLowerCase();
  // A scene that a script makes when it is needed isn't there now.
  const unknown = /^[a-z_]+\.[a-z0-9_]+$/.test(typed) && (!domains.length || domains.includes(domainOf(typed))) && !stateObj(hass, typed);
  return html`<div class="choices"><input type="search" name="f-find" .value=${query} autocomplete="off" aria-label=${say('Search')}
      placeholder=${say('Name, room or entity ID')}>
    <div class="options">${needed || query ? '' : optionHtml(at, '', !value, empty)}${query ? '' : extra.map(([id, name]) => optionHtml(at, id, id === value,
      name))}
      ${parts}${count > LISTED ? html`<p>${say('And {n} more.', { n: count - LISTED })}</p>` : ''}${
        unknown ? optionHtml(at, typed, typed === value, say('Take {id}', { id: typed }), say('Not in Home Assistant')) : count ? ''
          : html`<p>${none ? say('Home Assistant has none of these yet.') : say('Nothing found')}</p>`}</div>
    ${helpersHtml(domains)}</div>`;
}

export function entityPickerHtml(hass: SetupHass, pick: Pick): Html {
  const { at, name, value, empty, open, extra = [] } = pick;
  const own = extra.find(([id]) => id === value)?.[1];
  const chosen = value ? own ?? entityName(hass, value) : empty;
  return html`<div class="picker"><button class="btn${value ? '' : ' none'}" data-do="f-open" data-at=${at} aria-expanded=${open} aria-label=${
    `${name}: ${chosen}`}>
    <span>${chosen}${value && !own ? html`<small>${aboutEntity(hass, value)}</small>` : ''}</span>${haIcon(`mdi:chevron-${open ? 'up' : 'down'}`)}</button>${
      open ? choicesHtml(hass, pick) : ''}</div>`;
}

/** An icon by its name, or one of the usual ones by a tap. `usual`: what it has without a choice of its own. */
export function iconPickerHtml({ at, name, value, shown, empty, open, wrong }: {
  at: string; name: string; value?: string | undefined; shown: Html; empty: string; open: boolean; wrong: boolean;
}): Html {
  return html`<div class="picker icon"><div>${haIcon(value && !wrong ? value : 'mdi:shape-outline')}<label><span class="sr">${name}</span>${shown}</label>
      <button class="btn" data-do="f-open" data-at=${at} aria-expanded=${open}>${say('Choose')}</button></div>
    ${open ? html`<div class="choices icons"><button class="btn" data-do="f-choose" data-at=${at} data-value="" aria-pressed=${!value}>${empty}</button>${
      ICONS.map((icon) =>
      html`<button class="btn round" data-do="f-choose" data-at=${at} data-value=${`mdi:${icon}`} aria-pressed=${value === `mdi:${icon}`} aria-label=${
        icon} title=${icon}>${
        haIcon(`mdi:${icon}`)}</button>`)}</div>` : ''}</div>`;
}
