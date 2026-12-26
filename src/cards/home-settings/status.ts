// What the page says about the settings while nobody edits them: whether they can be read, what in them has to be repaired, what is
// offline, and what could be added.

import type { Word } from '../../core/languages.ts';
import { say, sayCount } from '../../core/say.ts';
import type { SetupHass } from '../../features/setup/inventory.ts';
import { report, reportLines } from '../../features/setup/report.ts';
import type { Matter } from '../../features/setup/report.ts';
import type { Problem } from '../../home/rules.ts';
import { homeStore } from '../../home/store.ts';
import { html, nothing } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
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

function foundHtml(hass: SetupHass) {
  const { rooms, devices, floors } = homeStore.home!;
  const has = [
    sayCount(rooms.length, '{n} room|{n} rooms'), sayCount(devices.length, '{n} device|{n} devices'),
    floors.length ? sayCount(floors.length, '{n} floor|{n} floors') : say('no floor plan'),
  ].join(', ');
  const all = found(hass);
  const parts = MATTERS.map(([matter, name]) => ({ matter, name, ones: all.filter((one) => one.matter === matter) })).filter(({ ones }) => ones.length);
  const state = parts[0]?.matter === 'repair' ? say('The settings can be read, but some of what they name has to be repaired.')
    : say('The settings have no mistakes.');
  return html`<p>${has}. ${state}</p>${parts.map(({ matter, name, ones }) => html`<h3 class=${matter}>${say(name)}</h3>${ones.map(({ title, lines }) =>
    html`<details ?open=${matter === 'repair' && lines.length <= OPEN}><summary>${title} <b>${lines.length}</b></summary>${linesHtml(lines)}</details>`)}`)}
    ${parts.length ? '' : html`<p>${say('Everything in them is in Home Assistant. Nothing was found that is on no screen, apart from plain sensors.')}</p>`}`;
}

export function statusHtml(hass: SetupHass, mayEdit: boolean) {
  const { home, trouble } = homeStore;
  if (home && trouble.kind === 'unreachable') return html`<p>${say('Home Assistant didn’t answer. Showing the last working settings.')}</p>`;
  if (home && trouble.kind !== 'wrong') return foundHtml(hass);
  if (trouble.kind === 'wrong') {
    const meanwhile = say(home ? 'Until this is right, open pages show the home as it was before:' : 'The cards wait until this is right:');
    return html`<p>${meanwhile}</p>${problemsHtml(trouble.problems)}`;
  }
  if (trouble.kind === 'missing') return mayEdit ? firstStepsHtml() : html`<p>${say('This home has no settings yet')}.</p>`;
  return html`<p>${say(trouble.kind === 'loading' ? 'Reading the settings…' : 'Home Assistant didn’t answer.')}</p>`;
}
