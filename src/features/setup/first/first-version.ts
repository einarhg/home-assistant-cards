// What of a first version isn't in the settings, and the way back to it from the pages beside it.

import { say, sayCount } from '../../../core/say.ts';
import type { Settings } from '../../../home/settings.ts';
import { html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { draft } from '../draft.ts';
import type { SetupHass } from '../inventory.ts';
import { itemsOf } from './answers.ts';
import type { GroupId, Item, Subject } from './answers.ts';

/** What of a first version isn't in the settings: what is asked, and what somebody has said about a question without changing anything. */
export class FirstVersion {
  readonly made: Settings;
  readonly issues: Subject['issues'];
  /** Looked at, and right as it is. */
  readonly settled = new Set<string>();
  /** To decide some other time. */
  readonly later = new Set<string>();
  readonly shown = new Map<GroupId, number>();

  constructor(hass: SetupHass) {
    ({ settings: this.made, issues: this.issues } = draft(hass));
  }

  /** What there is to decide, with these settings. */
  items(hass: SetupHass, settings: Settings) { return itemsOf({ hass, settings, made: this.made, issues: this.issues }); }
  isOpen({ key, isAnswered }: Item) { return !isAnswered && !this.settled.has(key) && !this.later.has(key); }
  openCount(hass: SetupHass, settings: Settings) { return this.items(hass, settings).filter((item) => this.isOpen(item)).length; }
}

/** The way back to it, on the pages beside it. */
export const resumeHtml = (first: FirstVersion, hass: SetupHass, settings: Settings) => {
  const open = first.openCount(hass, settings);
  return html`<div class="suggestion"><button class="row" data-a="draft">${haIcon('mdi:clipboard-check-outline')}<span>${say('Your first draft')}<small>${
    open ? sayCount(open, '{n} thing to look at|{n} things to look at') : say('Everything is decided')}</small></span><b>${say('Review')}</b></button></div>`;
};
