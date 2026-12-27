// The first way to set up a home and to change it: somebody tells an LLM that can reach their Home Assistant. These are the words for it.

import { say, sayParts } from '../../../core/say.ts';
import type { Problem } from '../../../home/rules.ts';
import { SETTINGS_KEY, SETTINGS_PAGE } from '../../../home/store.ts';
import { html } from '../../../ui/html.ts';
import { TEXT, TRAY } from '../../../ui/styles.ts';
import { GUIDE, PROJECT, VERSION } from '../../../ui/trouble.ts';

/** What to tell it for a home without settings. It shows on the page. */
export const setupRequest = () => say('Set up the cards from {link} in my Home Assistant. Follow docs/setup.md.', { link: PROJECT });

/** What to tell it for a change, with what the page found. English, like the guide: it isn't for the screen. */
export function changeRequest(problems: readonly Problem[], report: readonly { title: string; lines: string[] }[]) {
  const found = [
    ...(problems.length ? [{ title: 'Mistakes', lines: problems.map(({ path, message }) => `${path} ${message}`) }] : []), ...report,
  ].map(({ title, lines }) => `${title}\n${lines.map((line) => `- ${line}`).join('\n')}`);
  return [
    `Help me change the settings of my home cards. They are in my Home Assistant, in the dashboard ${SETTINGS_PAGE} under the key ${SETTINGS_KEY}.`,
    `Follow ${GUIDE}#changing-it-later, and ask me before you change anything. The cards are version ${VERSION}.`,
    ...(found.length ? ['', 'This is what their page says now:', '', found.join('\n\n')] : []), '', 'What I want: ',
  ].join('\n');
}

/** The page of a home without settings: an LLM first, and what somebody can start with by hand below it. */
export function firstStepsHtml() {
  const guide = html`<a href=${GUIDE} target="_blank" rel="noreferrer">${say('how to set up a home')}</a>`;
  return html`<p>${say('This home has no settings yet. The best way to make them is an LLM that can reach your Home Assistant.')}
      ${sayParts('It asks you a few questions and draws your floor plan. The guide says {guide}. Tell it this:', { guide })}</p>
    <p class="ask">${setupRequest()}</p>
    <nav class="btns"><button class="btn go" data-a="ask">${say('Copy this for an LLM')}</button></nav>
    <p>${say('Or start by hand. Everything can be added later, also by an LLM:')}</p>
    <nav class="btns"><button class="btn" data-a="room">${say('Start with one room')}</button><button class="btn"
        data-a="draft">${say('Make a first version')}</button></nav>`;
}

export const llmCss = `
  .ask{padding:12px 16px;border-radius:14px;background:${TRAY};color:${TEXT};user-select:text;-webkit-user-select:text;overflow-wrap:anywhere}
`;
