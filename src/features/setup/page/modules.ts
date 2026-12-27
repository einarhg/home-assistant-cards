// The boxes of the home's private device modules in the editor, and the way to add one.

import { say } from '../../../core/say.ts';
import { html, live } from '../../../ui/html.ts';

/** What a new module starts as. */
export const NEW_MODULE = `export default ({ base, stateOf }) => ({
  // Only what it does differently from the basics
});`;

/** `codes`: the code of each, by its ID. `name`: what is typed for a new one. */
export function modulesHtml(codes: Readonly<Record<string, string>>, name: string) {
  const boxes = Object.entries(codes).map(([id, code]) => html`<details><summary>${say('Module {id}', { id })}</summary>
    <textarea data-module=${id} spellcheck="false" autocomplete="off" aria-label=${say('Code of the module {id}', { id })}
      .value=${live(code)}>${code}</textarea></details>`);
  return html`${boxes}${boxes.length ? html`<p>${say('A module with an empty box is deleted when you save.')}</p>` : ''}
    <p class="new">
    <input aria-label=${say('Name of a new device module')} placeholder="my-robot" autocomplete="off" autocapitalize="none" spellcheck="false"
      .value=${live(name)}>
    <button class="btn" data-a="module">${say('Add a module')}</button></p>`;
}
