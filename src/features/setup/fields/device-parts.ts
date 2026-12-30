// What only a device has in its settings: its other entities by what they are for, and the numbers that a robot has for the rooms.

import { say, sayWord } from '../../../core/say.ts';
import { mapNow } from '../../../devices/vacuum/index.ts';
import type { Vacuum } from '../../../devices/vacuum/index.ts';
import { entity as entityRule, id as idRule } from '../../../home/rules.ts';
import type { Settings } from '../../../home/settings.ts';
import { html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { inventory } from '../inventory.ts';
import type { SetupHass } from '../inventory.ts';
import { modulesOf } from './choices.ts';
import type { Fields, Place } from './fields.ts';
import { stepsOf, valueAt, withValue } from './paths.ts';
import { fieldHtml, textInput } from './widgets.ts';
import type { About } from './widgets.ts';
import { roomNames } from './words.ts';

type Device = NonNullable<Settings['devices']>[number];
const deviceAt = (settings: Settings, at: string) => valueAt(settings, stepsOf(at).slice(0, 2).join('/')) as Device & { module?: string };
const entitiesOf = (value: unknown) => (value ?? {}) as Readonly<Record<string, string>>;

/** The entities that the module of a device can use, by what for. */
export function rolesOf({ kind, module }: Pick<Device, 'kind'> & { module?: string | undefined }, settings?: Settings) {
  const all = modulesOf(kind);
  const spec = settings?.home?.adapters?.find(a => a.id === module && a.kind === kind);
  const base = (all.find(({ id }) => id === (spec?.base ?? module ?? 'general')) ?? all.find(({ id }) => id === 'general'))?.roles ?? {};
  const own = Object.fromEntries((spec?.roles ?? []).map(({ id, domain }) => [id, { domain, ends: /$^/, about: id }]));
  return { ...base, ...own };
}

/** What Home Assistant has for the entities that nobody has chosen yet. */
function missingRoles(hass: SetupHass, settings: Settings, at: string) {
  const device = deviceAt(settings, at), now = entitiesOf(valueAt(settings, at)), known = rolesOf(device, settings);
  const found = inventory(hass).find(({ entity, kind }) => entity === device.entity && kind === device.kind);
  return Object.entries(found?.roles ?? {}).filter(([role, id]) => known[role] && !now[role] && !Object.values(now).includes(id));
}
export const rolesFound = (hass: SetupHass, settings: Settings, at: string) =>
  withValue(settings, at, { ...entitiesOf(valueAt(settings, at)), ...Object.fromEntries(missingRoles(hass, settings, at)) });

/** A name for an entity that no module knows. False when it can't be one, or is there already. */
export function addFree(form: Fields, at: string) {
  const name = form.fresh.trim().toLowerCase().replace(/\s+/g, '_'), problems: never[] = [];
  idRule.check(name, '', problems);
  if (problems.length || name in entitiesOf(valueAt(form.settings, at))) return false;
  form.set(`${at}/${name}`, '');
  form.open = `${at}/${name}`;
  return true;
}

/** The entities of a device, or what can be set on it: that has no names of a module's, and only takes what can be set. */
export function entitiesHtml(form: Fields, { at, rule, label, value }: Place, about: About) {
  const sets = at.endsWith('/controls') && rule.sort.is === 'names' ? rule.sort.item : undefined;
  const { hass, settings } = form, now = entitiesOf(value), device = deviceAt(settings, at), roles = sets ? {} : rolesOf(device, settings);
  const free = Object.keys(now).filter((name) => !roles[name]), chosen = Object.keys(now).length;
  const row = (role: string, name: string, domain?: string) => html`<div class="field"><div role="group" aria-label=${name}><span>${name}</span>${
    form.entity({ at: `${at}/${role}`, rule: sets ?? entityRule(...(domain ? [domain] : [])), label: { name: label.name }, value: now[role] || undefined },
      { name })}</div></div>`;
  const missing = sets ? [] : missingRoles(hass, settings, at);
  const freeRow = (name: string) => html`<div class="rows"><div>${row(name, name)}<button class="btn round" data-do="f-clear" data-at=${`${at}/${name}`}
    aria-label=${say('Take out {name}', { name })}>${haIcon('mdi:close')}</button></div></div>`;
  const add = () => html`<div class="new"><input name="f-fresh" .value=${form.fresh} placeholder=${sets ? 'limit' : 'battery'} aria-label=${
    say('Name of another entity')} autocomplete="off"
    autocapitalize="none" spellcheck="false"><button class="btn" data-do="f-free" data-at=${at} ?disabled=${!form.fresh.trim()}>${say('Add')}</button></div>`;
  return html`${missing.length ? html`<div class="field"><button class="btn" data-do="f-roles" data-at=${at}>${haIcon('mdi:auto-fix')}${
    say('Fill in what Home Assistant has: {n}', { n: missing.length })}</button></div>` : ''}
    <details ?open=${sets ? chosen > 0 : device.kind === 'other'}><summary>${about.name} <b>${chosen}</b></summary>${
      about.hint ? html`<p class="hint">${about.hint}</p>` : ''}
      ${Object.entries(roles).map(([role, { about: what, domain }]) => row(role, sayWord(what), domain))}${free.map(freeRow)}${
        device.kind === 'other' || device.module || free.length ? add() : ''}</details>`;
}

/** A number for each room. What the robot says that its map has helps to find it. */
export function robotRoomsHtml(form: Fields, { at }: Place, about: About) {
  const { hass, settings } = form, device = deviceAt(settings, at) as unknown as Vacuum;
  const now = mapNow(hass, device);
  const numbers = (valueAt(settings, at) ?? {}) as Record<string, unknown>;
  return html`<details><summary>${about.name} <b>${Object.keys(numbers).length}</b></summary><p class="hint">${about.hint}</p>
    ${now?.zones.length ? html`<p class="hint">${say('Its map has these now: {numbers}', { numbers: now.zones.join(', ') })}</p>` : ''}
    ${roomNames(settings, hass.areas).map(({ id, name }) => {
      const path = `${at}/${id}`, value = numbers[id], one: About = { at: path, name, hint: '', empty: '', wrong: '', lacks: false };
      return fieldHtml(one, textInput(one, form.textOf(path, typeof value === 'number' ? String(value) : value), { number: true }));
    })}</details>`;
}
