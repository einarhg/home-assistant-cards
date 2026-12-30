// What somebody is about to save, all of it on demand, and why a save was refused and how to go on without typing anything again.

import { say, sayCount } from '../../../core/say.ts';
import type { Word } from '../../../core/languages.ts';
import { impliedChanges } from '../implied.ts';
import type { ImpliedChange } from '../implied.ts';
import type { SetupHass } from '../inventory.ts';
import { destination, jump } from './reveal.ts';
import type { SetupForm } from '../form.ts';
import type { Keep } from '../form.ts';
import { brief, same } from '../merge.ts';
import type { Conflict, Difference } from '../merge.ts';
import type { ChangedPlace } from '../fields/words.ts';
import { print } from '../../../home/print.ts';
import { html } from '../../../ui/html.ts';
import { TRAY } from '../../../ui/styles.ts';

/** So many places are listed at once. The others are one tap further. */
const LISTED = 12;
/** A value in a few words. One that is cut short opens to all of it. */
export function valueHtml(value: unknown) {
  if (value === undefined) return say('nothing');
  const short = brief(value);
  return short === (typeof value === 'string' ? value : JSON.stringify(value)) ? short
    : html`<details class="value"><summary>${short}</summary><pre>${typeof value === 'string' ? value : print(value)}</pre></details>`;
}

/** Something goes, or a button asks for a second tap or doesn't any more: nobody should have to look for that. */
const matters = ({ path, before, after }: Difference) => after === undefined || /\bconfirm$/.test(path)
  || Array.isArray(before) && Array.isArray(after) && after.length < before.length;

/** What is different from the settings in Home Assistant, before it is saved. `inWords`: for a form, whose user never sees the settings themselves. */
export function changesHtml(changes: readonly Difference[], inWords?: (changes: readonly Difference[]) => readonly ChangedPlace[],
  form?: SetupForm) {
  if (!changes.length) return '';
  const first = changes.filter(matters), all = [...first, ...changes.filter((one) => !first.includes(one))];
  const shown = Math.max(LISTED, first.length), rest = all.slice(shown);
  const placeHtml = ({ path, steps, before, after }: Difference, words?: ChangedPlace) => {
    if (!words) return html`<code>${path || say('settings')}</code> ${valueHtml(before)} → ${valueHtml(after)}`;
    // A place on the plan is a pair of numbers. That it moved is all that they say.
    const isPlace = [before, after].every((value) => Array.isArray(value) && value.every((n) => typeof n === 'number' || Array.isArray(n)));
    const link = form ? destination(form, steps.join('/')) : '';
    return html`<b>${jump(link, words.name)}</b>
      ${isPlace ? say('moved') : html`${words.before ?? valueHtml(before)} → ${words.after ?? valueHtml(after)}`}`;
  };
  const list = (some: readonly Difference[]) => {
    const words = inWords?.(some);
    return html`<ul>${some.map((one, i) => html`<li>${placeHtml(one, words?.[i])}</li>`)}</ul>`;
  };
  const more = () => html`<details><summary>${say('Show {n} more', { n: rest.length })}</summary>${list(rest)}</details>`;
  return html`<details class="changes" ?open=${first.length > 0}><summary>${say('Changes to review')} <b>${changes.length}</b></summary>
    ${list(all.slice(0, shown))}${rest.length ? more() : ''}</details>`;
}

const IMPLIED: Readonly<Record<ImpliedChange['what'], Word>> = {
  main_room: 'Main room', main_player: 'Main speaker', film_tv: 'TV for films', tabs: 'Tabs of the map',
};
/** What becomes another one because of the changes, though nobody set it. It can't be taken back alone: setting it in the settings fixes it. */
export function impliedHtml(before: unknown, after: unknown, hass: SetupHass | undefined) {
  const changes = same(before, after) ? [] : impliedChanges(before, after, { areas: hass?.areas });
  return changes.length ? html`<div class="implied"><b>${say('These change with it, because the settings leave them open:')}</b><ul>${changes.map((one) =>
    html`<li><b>${say(IMPLIED[one.what])}</b> ${one.before || say('nothing')} → ${one.after || say('nothing')}</li>`)}</ul></div>` : '';
}

/** The buttons below whatever is open. `copy`: its text can be copied too. */
export const saveHtml = (canSave: boolean, { copy = false, review = false } = {}) => html`<nav class="btns">
  <button class="btn" data-a="cancel">${say('Cancel')}</button>${
  copy ? html`<button class="btn" data-a="copy">${say('Copy')}</button>` : ''}
  ${review && canSave ? html`<button class="btn" data-a="review">${say('Review')}</button>` : ''}
  <button class="btn go" data-a="save" ?disabled=${!canSave}>${
    say('Save')}</button></nav>`;

/** A save that didn't happen, until somebody does something about it. */
export class Refusal {
  /** What Home Assistant said. */
  why = '';
  /** Where somebody else changed the same to something else, and the settings in which they did. */
  private conflicts: readonly Conflict[] = [];
  private theirs: unknown;

  clear() {
    this.why = '';
    this.conflicts = [];
  }

  /** What is open was changed again: the places are looked up anew before somebody decides. */
  outdated() { this.conflicts = []; }

  /** Somebody has to say whose changes count. */
  ask(conflicts: readonly Conflict[], theirs: unknown) {
    this.conflicts = conflicts;
    this.theirs = theirs;
  }

  /** What somebody has said, unless there is more to decide by now than they have seen. */
  chosen(keep: string | undefined, theirs: unknown): Keep | undefined {
    return this.conflicts.length && same(this.theirs, theirs) && (keep === 'mine' || keep === 'theirs') ? keep : undefined;
  }

  /** `stale`: somebody else has saved since this was opened. */
  html(stale: boolean) {
    const { why, conflicts } = this;
    if (!stale && !why) return '';
    if (!stale) return html`<div class="refused" role="alert"><p><b>${say('Not saved: {why}', { why })}</b>
      ${say('What you changed is still here.')}</p></div>`;
    if (!conflicts.length) return html`<div class="refused" role="alert"><p><b>${say('Somebody else changed the settings meanwhile.')}</b>
      ${say('Take that in, then look and save. What you changed stays.')}</p><nav class="btns"><button class="btn"
          data-a="merge">${say('Take in their changes')}</button></nav></div>`;
    return html`<div class="refused" role="alert"><p><b>${sayCount(conflicts.length, 'You both changed this place:|You both changed these {n} places:')}</b></p>
      <ul>${conflicts.map(({ path, mine, theirs }) => html`<li><code>${path || say('settings')}</code>
        <div>${say('Yours:')} ${valueHtml(mine)}</div><div>${say('Theirs:')} ${valueHtml(theirs)}</div></li>`)}</ul>
      <p>${say('Everything else that either of you changed is kept.')}</p>
      <nav class="btns"><button class="btn" data-a="merge" data-keep="mine">${say('Keep mine there')}</button>
        <button class="btn" data-a="merge" data-keep="theirs">${say('Take theirs there')}</button></nav></div>`;
  }
}

export const reviewCss = `
  .refused{margin:14px 0;padding:4px 14px 14px;border-radius:12px;border:1px solid #f5b66e8c;background:#3a241080}
  .refused p{font-size:15px;margin:10px 0}
  .changes ul{margin:0 0 10px}
  .implied{margin:10px 0;font-size:15px;line-height:1.5}
  .implied ul{margin:4px 0 0}
  .implied b{font-weight:550}
  .value{display:inline-block;max-width:100%;vertical-align:top;border:0;padding:0}
  .value summary{display:inline;min-height:0;font-size:inherit;text-decoration:underline dotted}
  .value pre{margin:6px 0;padding:10px;border-radius:10px;background:${TRAY};font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere}
`;
