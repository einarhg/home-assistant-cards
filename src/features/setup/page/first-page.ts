import { say } from '../../../core/say.ts';
import { homeStore } from '../../../home/store.ts';
import type { Settings } from '../../../home/settings.ts';
import { html } from '../../../ui/html.ts';
import type { SetupHass } from '../inventory.ts';
import { versionHtml } from './beside.ts';
import type { Beside } from './beside.ts';
import type { Saved } from './outcome.ts';
import { requestHtml } from './llm.ts';
import { found, requestFor, restHtml, statusHtml } from './status.ts';
import { tasksHtml } from './tasks.ts';

export class FirstPage {
  private buttonsHtml(mayEdit: boolean, all: ReturnType<typeof found>) {
    const { home, trouble } = homeStore;
    if (!mayEdit) return html`<p>${say('An administrator can change them.')}</p>`;
    if (!home && trouble.kind === 'missing') return ''; // firstStepsHtml() has them
    // With a mistake in the settings nothing else in them can be saved.
    return html`${requestHtml(requestFor(all))}${tasksHtml(home, trouble.kind !== 'wrong')}`;
  }

  /** What has to be repaired comes first, then what can be changed, and what can wait at the end. */
  html(current: SetupHass | undefined, mayEdit: boolean, beside: Beside, saved: Saved | null) {
    const { home } = homeStore, hass = current ?? {}, lock = (homeStore.settings as Settings | undefined)?.home?.settings_lock;
    const all = found(hass);
    return html`${saved?.html(current, mayEdit, beside)}${statusHtml(hass, mayEdit, all)}${this.buttonsHtml(mayEdit, all)}${mayEdit && home ? beside.html() : ''}${
      restHtml(hass, mayEdit, all)}${mayEdit && home ? beside.extrasHtml(home) : ''}${versionHtml(lock)}`;
  }
}
