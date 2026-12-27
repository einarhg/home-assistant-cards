// What came of a save: what to do next, and a way back.

import { say, sayParts } from '../../../core/say.ts';
import { same } from '../merge.ts';
import { nextStep } from '../next-step.ts';
import { homeStore } from '../../../home/store.ts';
import { html } from '../../../ui/html.ts';
import { GOOD } from '../../../ui/styles.ts';
import type { Beside } from './beside.ts';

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
    const first = mayEdit && this.before === undefined;
    const noUndo = () => html`<p>${
      say('These are the first settings, so there is nothing to undo. What isn’t right can be changed again.')}</p>`;
    return html`<section class="saved"><p><b>${say('Saved.')}</b> ${text ?? say('Every open dashboard shows it now.')}</p>${card ? shown() : ''}${
      first ? noUndo() : ''}
      <nav class="btns">${card && !places.length ? html`<button class="btn" data-a="dashboard">${say('Make a dashboard')}</button>
        <button class="btn" data-a="copy-card">${say('Copy the card')}</button>` : ''}${
        canUndo ? html`<button class="btn" data-a="undo">${say('Undo')}</button>` : ''}${
        first && this.room ? html`<button class="btn" data-a="room" data-room=${this.room}>${say('Change the room')}</button>` : ''}
        <button class="btn" data-a="done">${say('OK')}</button></nav></section>`;
  }
}

export const outcomeCss = `
  .saved{margin:14px 0;padding:4px 14px 14px;border-radius:12px;border:1px solid ${GOOD}80;background:#0f2b2680}
  .saved p{font-size:15px;margin:10px 0}
  .preview{max-height:320px;overflow:hidden;border-radius:12px}
`;
