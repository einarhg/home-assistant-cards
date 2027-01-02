// What the page says about the settings while nobody edits them: whether they can be read, what in them has to be repaired, what is
// offline, and what could be added.

import type { Word } from '../../../core/languages.ts';
import { say, sayCount } from '../../../core/say.ts';
import type { SetupHass } from '../inventory.ts';
import { placeOf } from '../places.ts';
import type { Place } from '../places.ts';
import { report, reportLines } from '../report.ts';
import type { Matter } from '../report.ts';
import type { Problem } from '../../../home/rules.ts';
import type { Home } from '../../../home/home.ts';
import type { Settings } from '../../../home/settings.ts';
import { homeStore } from '../../../home/store.ts';
import { html, nothing } from '../../../ui/html.ts';
import type { Html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { EDGE } from '../../../ui/styles.ts';
import { changeRequest, firstStepsHtml } from './llm.ts';

/** What the page finds, by what it asks of somebody. */
const symbols = { repair: 'mdi:wrench-outline', away: 'mdi:wifi-off', more: 'mdi:lightbulb-outline' };
const MATTERS: readonly (readonly [Matter, Word])[] = [['repair', 'Needs repair'], ['away', 'Offline now'], ['more', 'Suggestions']];

export const linesHtml = (items: readonly (Html | string)[], look = '') =>
  html`<ul class=${look || nothing}>${items.map((item) => html`<li>${item}</li>`)}</ul>`;
/** `nameOf`: what a place is called in a form, instead of its path. */
export const problemsHtml = (problems: readonly Problem[], nameOf?: (path: string) => string | Html) => linesHtml(problems.map(({ path, message }) =>
  html`${nameOf ? html`<b>${nameOf(path)}</b>` : html`<code>${path || say('settings')}</code>`} ${message}`), 'wrong');

export function found(hass: SetupHass, context?: { home: Home; settings: Settings }) {
  const { home, settings } = context ?? homeStore;
  return home && isRead() ? reportLines(report(hass, settings, home, home === homeStore.home && settings === homeStore.settings)) : [];
}

/** What to tell an LLM about these settings. What only could be added it finds by itself. */
export function requestFor(all: Found[]) {
  const { trouble } = homeStore;
  return trouble.kind === 'wrong' ? changeRequest(homeStore.settings, trouble.problems, [])
    : changeRequest(homeStore.settings, [], all.filter(({ matter }) => matter === 'repair')
      .map(({ heading, lines, told = lines }) => ({ title: heading, lines: told })));
}

type Found = ReturnType<typeof reportLines>[number];

/** Entities by the room or device that needs them, with a way to put another one in the place of each. */
function placesHtml(hass: SetupHass, named: readonly { entity: string; path: string }[], mayEdit: boolean, settings: Settings) {
  const groups = new Map<string, (Place & { entity: string })[]>();
  for (const { entity, path } of named) {
    const place = placeOf(settings, path, hass.areas);
    groups.set(place.where, [...(groups.get(place.where) ?? []), { ...place, entity }]);
  }
  const replace = (entity: string) => (mayEdit
    ? html`<button class="btn" data-a="replace" data-entity=${entity} aria-label=${say('Replace {name}', { name: entity })}>${say('Replace')}</button>` : '');
  return html`<ul class="places">${[...groups].map(([where, ones]) => html`<li><b>${where}</b>${ones.map(({ what, key, entity }) =>
    html`<div><span>${what ? `${what} ` : ''}${key ? html`<code>${key}</code> ` : ''}<code>${entity}</code></span>${replace(entity)}</div>`)}</li>`)}</ul>`;
}

const detailsHtml = (hass: SetupHass, mayEdit: boolean, open: boolean, settings: Settings) => ({ title, lines, entities, remedy }: Found) => {
  const add = (devices: readonly { entity: string; name: string }[]) => html`<ul class="places">${devices.map(({ entity, name }) =>
    html`<li><div><span>${name}</span>
    <button class="btn" data-a="devices" data-entity=${entity} aria-label=${say('Add {name}', { name })}>${say('Add')}</button></div></li>`)}</ul>`;
  const choose = (machines: readonly { id: string; name: string }[]) => html`<nav class="btns">${machines.map(({ id, name }) =>
    html`<button class="btn" data-a="devices" data-swap="true" data-n=${settings.devices?.findIndex((device) => device.id === id) ?? ''}>${
      say('Choose the right machine for {name}', { name })}</button>`)}</nav>`;
  const inside = entities ? placesHtml(hass, entities, mayEdit, settings) : mayEdit && remedy && 'devices' in remedy ? add(remedy.devices) : linesHtml(lines);
  const after = !mayEdit || !remedy ? '' : 'machines' in remedy ? choose(remedy.machines) : 'form' in remedy
    ? html`<nav class="btns"><button class="btn" data-a=${remedy.form}>${say('Put them there')}</button></nav>` : '';
  return html`<details ?open=${open}><summary>${title} <b>${lines.length}</b></summary>${inside}${after}</details>`;
};
const partsHtml = (hass: SetupHass, mayEdit: boolean, ones: readonly Found[], matters: readonly Matter[],
  settings = homeStore.settings as Settings) => MATTERS.filter(([matter]) =>
  matters.includes(matter))
  .map(([matter, name]) => ({ matter, name, some: ones.filter((one) => one.matter === matter) })).filter(({ some }) => some.length)
  .map(({ matter, name, some }) => html`<details class=${matter}><summary>${haIcon(symbols[matter])}${say(name)}
    <b>${some.reduce((n, item) => n + item.lines.length, 0)}</b></summary>
    ${some.map(detailsHtml(hass, mayEdit, some.length === 1, settings))}</details>`);
const isRead = () => !!homeStore.home && !['wrong', 'unreachable'].includes(homeStore.trouble.kind);

export function nextHtml(hass: SetupHass, settings: Settings, all: Found[]) {
  const repair = all.find(item => item.matter === 'repair' && item.entities?.length)?.entities?.[0];
  const remedy = all.find(item => item.remedy && 'devices' in item.remedy)?.remedy;
  const device = remedy && 'devices' in remedy && remedy.devices[0];
  const next = (task: string, entity: string, name: string, hint: string, label: string) =>
    html`<div class="suggestion"><button class="row" data-a="visit" data-task=${task} data-entity=${entity}>
      ${haIcon(task === 'replace' ? symbols.repair : 'mdi:devices')}<span>${name}<small>${hint}</small></span><b>${label}</b></button></div>`;
  const place = repair && placeOf(settings, repair.path, hass.areas);
  return html`<h3 class="next">${say('Next steps')}</h3>
    ${repair && place ? next('replace', repair.entity, [place.where, place.what].filter(Boolean).join(' · '),
      say('Missing entity · {id}', { id: repair.entity }), say('Replace')) : ''}
    ${device ? next('devices', device.entity, device.name, say('Optional · {id}', { id: device.entity }), say('Add')) : ''}`;
}

export function totals({ rooms, devices, floors }: Home) {
  return [
    sayCount(rooms.length, '{n} room|{n} rooms'), sayCount(devices.length, '{n} device|{n} devices'),
    floors.length ? sayCount(floors.length, '{n} floor|{n} floors') : say('no floor plan'),
  ];
}

/** What the home has, and what in its settings has to be repaired. */
function foundHtml(hass: SetupHass, mayEdit: boolean, all: Found[], settings?: Settings) {
  const repair = partsHtml(hass, mayEdit, all, ['repair', 'away'], settings);
  return html`${mayEdit ? '' : html`<p>${totals(homeStore.home!).join(', ')}</p>`}${repair}
    ${all.length ? '' : html`<p>${say('Nothing is missing. Only plain sensors are on no screen.')}</p>`}`;
}
/** Optional additions follow the settings tasks. */
export const restHtml = (hass: SetupHass, mayEdit: boolean, all: Found[]) => partsHtml(hass, mayEdit, all, ['more']);

export function statusHtml(hass: SetupHass, mayEdit: boolean, all: Found[], settings?: Settings) {
  const { home, trouble } = homeStore;
  if (home && trouble.kind === 'unreachable') return html`<p>${say('Home Assistant didn’t answer. Showing the last working settings.')}</p>`;
  if (isRead()) return foundHtml(hass, mayEdit, all, settings);
  if (trouble.kind === 'wrong') {
    const meanwhile = say(home ? 'Until this is right, open pages show the home as it was before:' : 'The cards wait until this is right:');
    return html`<p>${meanwhile}</p>${problemsHtml(trouble.problems)}`;
  }
  if (trouble.kind === 'missing' && settings) return ''; // a first version is open
  if (trouble.kind === 'missing') return mayEdit ? firstStepsHtml() : html`<p>${say('This home has no settings yet')}.</p>`;
  return html`<p>${say(trouble.kind === 'loading' ? 'Reading the settings…' : 'Home Assistant didn’t answer.')}</p>`;
}

export const statusCss = `
  .places{list-style:none;padding:0;margin:6px 0 12px}
  .places li{padding:8px 0;border-top:1px solid ${EDGE}}
  .places li>div{display:flex;align-items:center;gap:12px;min-height:44px}
  .places span{flex:1;min-width:0;overflow-wrap:anywhere;line-height:1.35}
`;
