import { say } from '../../../core/say.ts';
import { homeStore } from '../../../home/store.ts';
import type { Settings } from '../../../home/settings.ts';
import { haIcon } from '../../../ui/icon.ts';
import { draw, html, live } from '../../../ui/html.ts';
import type { SetupHass } from '../inventory.ts';
import { versionHtml } from './beside.ts';
import type { Beside } from './beside.ts';
import type { Saved } from './outcome.ts';
import { requestHtml } from './llm.ts';
import { found, requestFor, restHtml, statusHtml } from './status.ts';
import { tasksHtml } from './tasks.ts';

export class FirstPage {
  target: string | undefined;
  roomTopic: string | undefined;
  query = '';
  advanced = false;

  /** Only refresh this small list when typing. The report scans the entire home. */
  filter(root: ShadowRoot, query = this.query) {
    const list = root.querySelector<HTMLElement>('.task-list');
    if (!list) return;
    // Native toggle events may still be queued when a keystroke replaces the disclosure.
    this.advanced = list.querySelector<HTMLDetailsElement>('.advanced')?.open ?? this.advanced;
    this.query = query;
    draw(tasksHtml(homeStore.home, true, query, this.advanced), list);
  }

  /** The map retains this instance, including its DOM, for Undo after reopening. */
  leave(root: ShadowRoot) {
    this.reset();
    const input = root.querySelector<HTMLInputElement>('.lookup input');
    if (!input) return;
    input.value = '';
    const advanced = root.querySelector<HTMLDetailsElement>('.advanced');
    if (advanced) advanced.open = false;
    this.filter(root);
  }

  reset() {
    this.query = '';
    this.advanced = false;
  }

  private buttonsHtml(mayEdit: boolean, all: ReturnType<typeof found>) {
    const { home, trouble } = homeStore;
    if (!mayEdit) return html`<p>${say('An administrator can change them.')}</p>`;
    if (!home && trouble.kind === 'missing') return ''; // firstStepsHtml() has them
    // With a mistake in the settings nothing else in them can be saved.
    const request = requestHtml(requestFor(all));
    if (!home || trouble.kind === 'wrong') return html`${request}${tasksHtml(home, false)}`;
    const label = say('Find a setting');
    return html`${request}<div class="lookup">${haIcon('mdi:magnify')}
      <input type="search" name="task-search" aria-label=${label} placeholder=${label} autocomplete="off" .value=${live(this.query)}>
      <button class="btn quiet" data-a="clear-query" aria-label=${say('Clear [button]')}>${haIcon('mdi:close')}</button>
      </div><div class="task-list"></div>`;
  }

  /** What has to be repaired comes first, then what can be changed, and what can wait at the end. */
  html(current: SetupHass | undefined, mayEdit: boolean, beside: Beside, saved: Saved | null) {
    const { home } = homeStore, hass = current ?? {}, lock = (homeStore.settings as Settings | undefined)?.home?.settings_lock;
    const all = found(hass);
    return html`${saved?.html(current, mayEdit, beside)}${statusHtml(hass, mayEdit, all)}${this.buttonsHtml(mayEdit, all)}${
      mayEdit && home ? beside.html() : ''}${
      restHtml(hass, mayEdit, all)}${mayEdit && home ? beside.extrasHtml(home) : ''}${versionHtml(lock)}`;
  }
}
