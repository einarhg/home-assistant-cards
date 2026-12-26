// The form for what Home health ignores: each entity with the kind of problem that is hidden for it. One from before there were
// kinds hides all of them, also the ones that nobody has seen yet.

import type { Word } from '../../core/languages.ts';
import { say } from '../../core/say.ts';
import { html } from '../../ui/html.ts';
import { describeEntity, entityName } from './entities.ts';
import { DraftForm } from './form.ts';

/** `all`: one without a kind. `none`: it isn't ignored any more. */
const KINDS: Readonly<Record<string, Word>> = {
  offline: 'While it is offline', battery: 'A low battery', stale: 'No news from it', disabled: 'A switched off automation', failed: 'A failed run',
  all: 'Every kind of problem', none: 'Nothing: show its problems again',
};

export class IgnoredForm extends DraftForm {
  readonly title = say('What Home health ignores');
  /** As the page found them. They keep their places while somebody changes them. */
  private rows = (this.source.home?.ignored_findings ?? []).map((key) => ({ entity: key.split('#')[0]!, kind: key.split('#')[1] ?? 'all' }));

  override startFrom(source: typeof this.source) {
    super.startFrom(source);
    this.rows = (this.draft.home?.ignored_findings ?? []).map((key) => ({ entity: key.split('#')[0]!, kind: key.split('#')[1] ?? 'all' }));
  }

  input({ name, value }: HTMLInputElement | HTMLSelectElement) {
    const row = this.rows[Number(name)];
    if (!row) return;
    row.kind = value;
    const kept = [...new Set(this.rows.filter(({ kind }) => kind !== 'none').map(({ entity, kind }) => (kind === 'all' ? entity : `${entity}#${kind}`)))];
    const { ignored_findings: _, ...home } = this.draft.home ?? {};
    this.draft.home = kept.length ? { ...home, ignored_findings: kept } : home;
  }

  html() {
    const { hass, rows } = this;
    if (!rows.length) return html`<p>${say('It ignores nothing.')}</p>`;
    const every = rows.some(({ kind }) => kind === 'all');
    return html`<div class="room">${every ? html`<p class="note">${
      say('“Every kind of problem” also hides what is new, such as a low battery. Choose only what you mean.')}</p>` : ''}
      ${rows.map(({ entity, kind }, n) => html`<label title=${describeEntity(hass, entity)}><span>${entityName(hass, entity)} <small>${entity}</small></span>
        <select name=${n}>${Object.entries(KINDS).map(([value, text]) =>
          html`<option value=${value} ?selected=${value === kind}>${say(text)}</option>`)}</select></label>`)}</div>`;
  }
}
