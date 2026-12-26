// What came of a save: what to do next and a way back, or why it was refused and how to go on without typing anything again.

import { say, sayCount, sayParts } from '../../core/say.ts';
import { brief, same } from '../../features/setup/merge.ts';
import type { Conflict, Difference } from '../../features/setup/merge.ts';
import { nextStep } from '../../features/setup/next-step.ts';
import { homeStore } from '../../home/store.ts';
import { html } from '../../ui/html.ts';
import type { Beside } from './beside.ts';

/** So many places are listed. More of them nobody reads. */
const LISTED = 12;
const valueOf = (value: unknown) => (value === undefined ? say('nothing') : brief(value));

/** What is different from the settings in Home Assistant, before it is saved. */
export function changesHtml(changes: readonly Difference[]) {
  if (!changes.length) return '';
  const more = changes.length - LISTED;
  return html`<details class="changes"><summary>${say('Changes to review')} <b>${changes.length}</b></summary>
    <ul>${changes.slice(0, LISTED).map(({ path, before, after }) =>
      html`<li><code>${path || say('settings')}</code> ${valueOf(before)} → ${valueOf(after)}</li>`)}</ul>
    ${more > 0 ? html`<p>${say('And {n} more.', { n: more })}</p>` : ''}</details>`;
}

/** It wasn't saved. That stays on the page until somebody does something about it. */
export function refusedHtml({ why, stale, conflicts }: { why: string; stale: boolean; conflicts: readonly Conflict[] }) {
  if (!stale && !why) return '';
  if (!stale) return html`<div class="refused" role="alert"><p><b>${say('Not saved: {why}', { why })}</b> ${say('What you changed is still here.')}</p></div>`;
  if (!conflicts.length) return html`<div class="refused" role="alert"><p><b>${say('Somebody else changed the settings meanwhile.')}</b>
    ${say('Take that in, then look and save. What you changed stays.')}</p><nav><button data-a="merge">${say('Take in their changes')}</button></nav></div>`;
  return html`<div class="refused" role="alert"><p><b>${sayCount(conflicts.length, 'You both changed this place:|You both changed these {n} places:')}</b></p>
    <ul>${conflicts.slice(0, LISTED).map(({ path, mine, theirs }) => html`<li><code>${path || say('settings')}</code>
      ${say('yours: {mine}, theirs: {theirs}', { mine: valueOf(mine), theirs: valueOf(theirs) })}</li>`)}</ul>
    <p>${say('Everything else that either of you changed is kept.')}</p>
    <nav><button data-a="merge" data-keep="mine">${say('Keep mine there')}</button>
      <button data-a="merge" data-keep="theirs">${say('Take theirs there')}</button></nav></div>`;
}

/** What was saved here last: what to do next so that it shows, with the card as it will look, and a way back. */
export class Saved {
  readonly before: unknown;
  readonly after: unknown;
  private readonly room: string | undefined;
  private preview: (HTMLElement & { hass?: unknown; setConfig(config: object): void }) | undefined;

  /** The settings before and after it. `room`: the one it was about. */
  constructor(before: unknown, after: unknown, room?: string) {
    this.before = before;
    this.after = after;
    this.room = room;
  }

  private get next() {
    const { home } = homeStore;
    return home && this.room ? nextStep(home, this.room) : undefined;
  }

  get card() { return this.next?.card; }

  /** `beside`: knows on which dashboards the card is already. */
  html(hass: unknown, mayEdit: boolean, beside?: Beside) {
    const { card, text } = this.next ?? {};
    if (card) {
      if (this.preview?.localName !== card.tag) {
        this.preview = document.createElement(card.tag) as NonNullable<Saved['preview']>;
        this.preview.setConfig({});
      }
      this.preview.hass = hass;
    }
    const places = card && beside ? beside.placesHtml(card.tag) : [];
    const where = () => (places.length ? sayParts('It is on {places} already.', { places })
      : say('Open the dashboard and the view where you want it, press the pencil, then Add card, and pick “{card}”.', { card: say(card!.name) }));
    const shown = () => html`<p><b>${say(card!.name)}</b> <code>type: custom:${card!.tag}</code></p><p>${where()}</p>
      <div class="preview" inert>${this.preview}</div>`;
    // Not over what somebody else has saved since.
    const canUndo = mayEdit && this.before !== undefined && same(homeStore.settings, this.after);
    return html`<section class="saved"><p><b>${say('Saved.')}</b> ${text ?? say('Every open dashboard shows it now.')}</p>${card ? shown() : ''}
      <nav>${card && !places.length ? html`<button data-a="dashboard">${say('Make a dashboard')}</button>
        <button data-a="copy-card">${say('Copy the card')}</button>` : ''}${
        canUndo ? html`<button data-a="undo">${say('Undo')}</button>` : ''}<button data-a="done">${say('OK')}</button></nav></section>`;
  }
}

export const outcomeCss = `
  .refused,.saved{margin:14px 0;padding:4px 14px 14px;border-radius:16px;border:1px solid #f5b66e8c;background:#3a241080}
  .saved{border-color:#7dffb073;background:#0f2b2680}
  .refused p,.saved p{font-size:15px;margin:10px 0}
  .preview{max-height:320px;overflow:hidden;border-radius:16px}
  .changes ul{margin:0 0 10px}
`;
