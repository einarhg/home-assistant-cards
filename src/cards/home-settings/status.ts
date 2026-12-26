// What the page says about the settings while nobody edits them: whether they can be read, what in them has to be repaired, what is
// offline, and what could be added.

import type { Word } from '../../core/languages.ts';
import { say, sayCount } from '../../core/say.ts';
import type { SetupHass } from '../../features/setup/inventory.ts';
import { placeOf } from '../../features/setup/places.ts';
import type { Place } from '../../features/setup/places.ts';
import { report, reportLines } from '../../features/setup/report.ts';
import type { Matter } from '../../features/setup/report.ts';
import type { Problem } from '../../home/rules.ts';
import type { Settings } from '../../home/settings.ts';
import { homeStore } from '../../home/store.ts';
import { html, nothing } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { TRAY } from '../../ui/panel.ts';
import { changeRequest, firstStepsHtml } from './llm.ts';

/** What the page finds, by what it asks of somebody. */
const MATTERS: readonly (readonly [Matter, Word])[] = [['repair', 'Needs repair'], ['away', 'Offline now'], ['more', 'Works, and could do more']];

/** What needs repair is open already, unless it is a long list. */
const OPEN = 8;

export const linesHtml = (items: readonly (Html | string)[], look = '') =>
  html`<ul class=${look || nothing}>${items.map((item) => html`<li>${item}</li>`)}</ul>`;
export const problemsHtml = (problems: readonly Problem[]) =>
  linesHtml(problems.map(({ path, message }) => html`<code>${path || say('settings')}</code> ${message}`), 'wrong');

function found(hass: SetupHass) {
  const { home, settings } = homeStore;
  return home ? reportLines(report(hass, settings, home)) : [];
}

/** What to tell an LLM about these settings. What only could be added it finds by itself. */
export function requestFor(hass: SetupHass) {
  const { trouble } = homeStore;
  return trouble.kind === 'wrong' ? changeRequest(trouble.problems, []) : changeRequest([], found(hass).filter(({ matter }) => matter === 'repair'));
}

type Found = ReturnType<typeof reportLines>[number];

/** Entities by the room or device that needs them, with a way to put another one in the place of each. */
function placesHtml(hass: SetupHass, named: readonly { entity: string; path: string }[], mayEdit: boolean) {
  const settings = homeStore.settings as Settings;
  const groups = new Map<string, (Place & { entity: string })[]>();
  for (const { entity, path } of named) {
    const place = placeOf(settings, path, hass.areas);
    groups.set(place.where, [...(groups.get(place.where) ?? []), { ...place, entity }]);
  }
  const replace = (entity: string) => (mayEdit
    ? html`<button data-a="replace" data-entity=${entity} aria-label=${say('Replace {name}', { name: entity })}>${say('Replace')}</button>` : '');
  return html`<ul class="places">${[...groups].map(([where, ones]) => html`<li><b>${where}</b>${ones.map(({ what, key, entity }) =>
    html`<div><span>${what ? `${what} ` : ''}${key ? html`<code>${key}</code> ` : ''}<code>${entity}</code></span>${replace(entity)}</div>`)}</li>`)}</ul>`;
}

function foundHtml(hass: SetupHass, mayEdit: boolean) {
  const { rooms, devices, floors } = homeStore.home!;
  const has = [
    sayCount(rooms.length, '{n} room|{n} rooms'), sayCount(devices.length, '{n} device|{n} devices'),
    floors.length ? sayCount(floors.length, '{n} floor|{n} floors') : say('no floor plan'),
  ].join(', ');
  const all = found(hass);
  const parts = MATTERS.map(([matter, name]) => ({ matter, name, ones: all.filter((one) => one.matter === matter) })).filter(({ ones }) => ones.length);
  const state = parts[0]?.matter === 'repair' ? say('The settings can be read, but some of what they name has to be repaired.')
    : say('The settings have no mistakes.');
  const detailsHtml = ({ title, matter, lines, entities }: Found) => html`<details ?open=${matter === 'repair' && lines.length <= OPEN}>
    <summary>${title} <b>${lines.length}</b></summary>${entities ? placesHtml(hass, entities, mayEdit) : linesHtml(lines)}</details>`;
  return html`<p>${has}. ${state}</p>${parts.map(({ matter, name, ones }) => html`<h3 class=${matter}>${say(name)}</h3>${ones.map(detailsHtml)}`)}
    ${parts.length ? '' : html`<p>${say('Everything in them is in Home Assistant. Nothing was found that is on no screen, apart from plain sensors.')}</p>`}`;
}

export function statusHtml(hass: SetupHass, mayEdit: boolean) {
  const { home, trouble } = homeStore;
  if (home && trouble.kind === 'unreachable') return html`<p>${say('Home Assistant didn’t answer. Showing the last working settings.')}</p>`;
  if (home && trouble.kind !== 'wrong') return foundHtml(hass, mayEdit);
  if (trouble.kind === 'wrong') {
    const meanwhile = say(home ? 'Until this is right, open pages show the home as it was before:' : 'The cards wait until this is right:');
    return html`<p>${meanwhile}</p>${problemsHtml(trouble.problems)}`;
  }
  if (trouble.kind === 'missing') return mayEdit ? firstStepsHtml() : html`<p>${say('This home has no settings yet')}.</p>`;
  return html`<p>${say(trouble.kind === 'loading' ? 'Reading the settings…' : 'Home Assistant didn’t answer.')}</p>`;
}

export const statusCss = `
  .places{list-style:none;padding:0;margin:6px 0 12px}
  .places li{padding:8px 0;border-top:1px solid #ffffff14}
  .places li>div{display:flex;align-items:center;gap:12px;min-height:44px}
  .places span{flex:1;min-width:0;overflow-wrap:anywhere;line-height:1.35}
  .places button{flex:none;min-height:40px;padding:0 14px;border-radius:12px;background:${TRAY};font-size:14px}
`;
