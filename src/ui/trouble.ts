// What a card says while there is no home to show.

import { esc } from '../core/text.ts';
import { SETTINGS_PAGE } from '../home/store.ts';
import type { Trouble } from '../home/store.ts';

export const GUIDE = 'https://github.com/einarhg/home-assistant-cards/blob/main/docs/setup.md';

function words(trouble: Trouble): [title: string, text: string] {
  switch (trouble.kind) {
    case 'loading': return ['', ''];
    case 'missing': return ['This home has no settings yet', `They go in the dashboard /${SETTINGS_PAGE}. <a href="${GUIDE}" target="_blank" rel="noreferrer">How to set up a home</a>`];
    case 'unreachable': return ['The home’s settings can’t be read', 'Home Assistant didn’t answer. The card tries again when the page is loaded again.'];
    case 'wrong': {
      const { problems } = trouble;
      return ['The home’s settings have a mistake', `<ul>${problems.slice(0, 5).map(({ path, message }) => `<li><code>${esc(path)}</code> ${esc(message)}</li>`).join('')}</ul>${problems.length > 5 ? `<p>And ${problems.length - 5} more. ` : '<p>'}<a href="/${SETTINGS_PAGE}">Open the settings</a></p>`];
    }
  }
}

export function troubleHtml(trouble: Trouble) {
  const [title, text] = words(trouble);
  if (!title) return '';
  return `<style>:host{display:block}.trouble{padding:16px 18px;border-radius:16px;background:#101d34;color:#e9eef8;font:15px/1.5 var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
    .trouble b{font-size:17px}.trouble a{color:#7dd3fc}.trouble code{color:#f8cf9c}.trouble ul{margin:8px 0;padding-left:20px}.trouble p{margin:8px 0 0}</style>
    <div class="trouble" role="alert"><b>${title}</b><div>${text}</div></div>`;
}
