// The first way to set up a home and to change it: somebody tells an LLM that can reach their Home Assistant. These are the words for it: those of
// the cards, never the home's own, which may say anything.

import { saidPlainly, say, sayParts } from '../../../core/say.ts';
import type { Problem } from '../../../home/rules.ts';
import { problemLine } from '../plain-path.ts';
import { SETTINGS_KEY, SETTINGS_PAGE } from '../../../home/store.ts';
import { haIcon } from '../../../ui/icon.ts';
import { html } from '../../../ui/html.ts';
import { SKY, TEXT, TRAY } from '../../../ui/styles.ts';
import type { DeviceTab } from '../../../home/settings.ts';
import { DEVICES_GUIDE, GUIDE, PROJECT, TABS_GUIDE, VERSION } from '../../../ui/trouble.ts';

/** What to tell it for a home without settings. It shows on the page. */
export const setupRequest = () => saidPlainly(() => say('Set up the cards from {link} in my Home Assistant. Follow docs/setup.md.', { link: PROJECT }));

/** How each request about the settings begins: where they are, and the guide that it is to follow. */
const openingOf = (guide: string) => [
  say('Help me change the settings of my home cards. They are in my Home Assistant, in the dashboard {page} under the key {key}.',
    { page: SETTINGS_PAGE, key: SETTINGS_KEY }),
  say('Follow {link}, and ask me before you change anything. The cards are version {version}.', { link: guide, version: VERSION }),
];
/** A heading and its lines, as text. */
const partText = ({ title, lines }: { title: string; lines: readonly string[] }) =>
  `${title}\n${lines.map((line) => `- ${line.replace(/[\r\n]+/g, ' ')}`).join('\n')}`;

/** What to tell it for a change, with what the page found. The preview and clipboard share the same wording. */
export function changeRequest(settings: unknown, problems: readonly Problem[], report: readonly { title: string; lines: readonly string[] }[]) {
  return saidPlainly(() => {
    const found = [
      ...(problems.length ? [{ title: say('Mistakes'), lines: problems.map((one) => problemLine(one, settings)) }] : []), ...report,
    ].map(partText);
    return [
      ...openingOf(`${GUIDE}#changing-it-later`),
      ...(found.length ? ['', say('This is what their page says now:'), '', found.join('\n\n')] : []), '', say('What I want:') + ' ',
    ].join('\n');
  });
}

/** What to tell it to fill a tab of the Home Map with what the home has. */
export const tabRequest = (tab: DeviceTab) => saidPlainly(() => [
  ...openingOf(TABS_GUIDE), '',
  `${say('What I want:')} ${say(tab === 'security' ? 'fill the tab Security of the Home Map with what my home has.'
    : 'fill the tab Energy of the Home Map with what my home has.')}`,
].join('\n'));

/** What to tell it about one device: what the page knows of it, in parts. */
export const deviceRequest = (parts: readonly { title: string; lines: readonly string[] }[]) =>
  [...openingOf(DEVICES_GUIDE), '', parts.filter(({ lines }) => lines.length).map(partText).join('\n\n'), '', say('What I want:') + ' '].join('\n');

/** The page of a home without settings: an LLM first, and what somebody can start with by hand below it. */
export function firstStepsHtml() {
  const guide = html`<a href=${GUIDE} target="_blank" rel="noreferrer">${say('how to set up a home')}</a>`;
  return html`<p>${say('This home has no settings yet. The best way to make them is an LLM that can reach your Home Assistant.')}
      ${sayParts('It asks you a few questions and draws your floor plan. The guide says {guide}. Tell it this:', { guide })}</p>
    <p>${say('Copying only prepares a request. Review the proposed home before it is saved.')}</p>
    <p class="ask">${setupRequest()}</p>
    <nav class="btns"><button class="btn go" data-a="ask">${say('Copy this for an LLM')}</button></nav>
    <p>${say('Or start by hand. Everything can be added later, also by an LLM:')}</p>
    <nav class="btns"><button class="btn" data-a="room">${say('Start with one room')}</button><button class="btn"
        data-a="draft">${say('Draft from all areas')}</button></nav>`;
}

/** The request stays on this page until the administrator copies it. */
export function requestHtml(text: string) {
  return html`<details class="request"><summary>${haIcon('mdi:creation')}${say('Ask an LLM')}<small>${say('Copy a request')}</small></summary>
    <p>${say('Review the request and any repair details before copying.')}</p>
    <pre class="ask">${text}</pre>
    <nav class="btns"><button class="btn go" data-a="ask">${say('Copy this for an LLM')}</button></nav></details>`;
}

export const llmCss = `
  .request{margin-top:12px}
  .request summary{color:${SKY};font-weight:600}
  .request summary small{margin-left:auto;font-weight:400}
  pre.ask.all{max-height:none}
  pre.ask:not(.all){max-height:36dvh}
  pre.ask{overflow:auto;white-space:pre-wrap;font:inherit;line-height:1.45}
  .ask{padding:12px 16px;border-radius:14px;background:${TRAY};color:${TEXT};user-select:text;-webkit-user-select:text;overflow-wrap:anywhere}
`;
