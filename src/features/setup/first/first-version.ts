// What of a first version isn't in the settings: what is asked, and what somebody has said about a question without changing anything. Everything
// that counts or names the state of a question asks here, so that no two places of the page say something else.

import { say } from '../../../core/say.ts';
import type { Settings } from '../../../home/settings.ts';
import { html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { draft } from '../draft.ts';
import type { SetupHass } from '../inventory.ts';
import { itemsOf } from './answers.ts';
import type { GroupId, Item, Subject } from './answers.ts';

/** `open`: nobody has said anything. `later`: left for some other time. `done`: the settings have an answer, or somebody said that they are right. */
export type Status = 'open' | 'later' | 'done';
export type Counts = Readonly<Record<Status, number>>;

/** What the settings say about a question now. Somebody who said that this is right has said nothing about another answer. */
const answerIn = ({ pick = [], ticks = [] }: Item) => JSON.stringify([...pick, ...ticks].filter(({ on }) => on).map(({ value }) => value));

export class FirstVersion {
  readonly made: Settings;
  readonly issues: Subject['issues'];
  /** Looked at and right as it is, each with the answer that it had then. */
  private readonly accepted = new Map<string, string>();
  /** To decide some other time. */
  private readonly later = new Set<string>();
  /** How many of a group are listed. */
  readonly shown = new Map<GroupId, number>();

  constructor(hass: SetupHass) {
    ({ settings: this.made, issues: this.issues } = draft(hass));
  }

  /** What there is to decide, with these settings. */
  items(hass: SetupHass, settings: Settings) { return itemsOf({ hass, settings, made: this.made, issues: this.issues }); }

  statusOf(item: Item): Status {
    if (item.isAnswered || this.accepted.get(item.key) === answerIn(item)) return 'done';
    return this.later.has(item.key) ? 'later' : 'open';
  }
  countsOf(items: readonly Item[]): Counts {
    const counts = { open: 0, later: 0, done: 0 };
    for (const item of items) counts[this.statusOf(item)]++;
    return counts;
  }

  accept(item: Item) {
    this.later.delete(item.key);
    this.accepted.set(item.key, answerIn(item));
  }
  postpone({ key }: Item) {
    this.accepted.delete(key);
    this.later.add(key);
  }
  /** It is asked again. An answer in the settings stays there. */
  reopen({ key }: Item) {
    this.accepted.delete(key);
    this.later.delete(key);
  }
  /** The settings may have changed in a form or in the JSON editor. What was said about another answer is over, also if that one comes back. */
  follow(items: readonly Item[]) {
    for (const item of items) {
      if (item.isAnswered) this.later.delete(item.key);
      if (this.accepted.has(item.key) && this.accepted.get(item.key) !== answerIn(item)) this.accepted.delete(item.key);
    }
  }
}

/** The state of some questions in words: "3 to review · 2 left for later". */
export const countsText = ({ open, later }: Counts) => [
  open && say('{n} to review', { n: open }), later && say('{n} left for later', { n: later }),
].filter(Boolean).join(' · ') || say('Everything is decided');

/** What the buttons that save have above them, while something isn't decided. `isOpen`: the list itself is on the page. */
export function unsavedHtml(first: FirstVersion | undefined, hass: SetupHass, settings: Settings, isOpen: boolean) {
  const counts = first?.countsOf(first.items(hass, settings));
  if (!counts?.open && !counts?.later) return html`<small>${say('Not saved yet')}</small>`;
  return html`<small class="fd-unsaved"><b>${countsText(counts)}</b>${
    isOpen ? html`<span> ${say('This review closes when you save. You can set the rest later.')}</span>` : ''}</small>`;
}

/** The way back to it, on the pages beside it. */
export const resumeHtml = (first: FirstVersion, hass: SetupHass, settings: Settings) =>
  html`<div class="suggestion"><button class="row" data-a="draft">${haIcon('mdi:clipboard-check-outline')}<span>${say('Your first draft')}<small>${
    countsText(first.countsOf(first.items(hass, settings)))}</small></span><b>${say('Review')}</b></button></div>`;
