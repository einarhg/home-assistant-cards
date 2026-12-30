// How the cards' texts look where somebody corrects them: a search, and every text by where it shows. A group gets its texts when
// it is opened: there are too many to have them all on the page.

import { LANGUAGES } from '../../core/languages.ts';
import type { Group } from '../../core/languages.ts';
import { say } from '../../core/say.ts';
import { cardWords } from '../../home/own-words.ts';
import { guard, html, live } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { optionHtml } from '../../ui/option.ts';
import { EDGE, SKY, SOFT, WELL } from '../../ui/styles.ts';
import { english } from './texts.ts';
import type { HomeTexts, TextRow } from './texts.ts';

/** The most that a search shows. */
const MOST = 40;

/** French has a separate form for whole millions. */
const counts = [...Array.from({ length: 101 }, (_, n) => n), 1_000_000, 2_000_000, 3_000_000, 4_000_000];

/** Some numbers that a form is for: "1, 21, 31 …". */
function numbersOf(language: string, form: string) {
  const rules = new Intl.PluralRules(language);
  const numbers = counts.filter((n) => rules.select(n) === form);
  return numbers.slice(0, 3).join(', ') + (numbers.length > 3 ? ' …' : '');
}

function rowHtml(language: string, { text, own, boxes }: TextRow) {
  const name = english(text);
  return html`<div class="text${own ? ' own' : ''}"><span>${name}</span>${boxes.map(({ form, cards, words }) => {
    const numbers = form && numbersOf(language, form);
    return html`${cards !== name ? html`<small>${cards}</small>` : ''}
      <label>${numbers ? html`<small>${numbers}</small>` : ''}<textarea rows=${Math.ceil((words || cards).length / 44)} lang=${language}
      data-text=${text} data-form=${form} placeholder=${cards}
      aria-label=${numbers ? `${name} (${numbers})` : name} .value=${live(words)}>${words}</textarea></label>`;
  })}</div>`;
}

/** The texts of a group. Those with words of the home's own are in a group of theirs, which has no name. */
const groupHtml = (texts: HomeTexts, name: string) =>
  texts.rows().filter(({ own, group }) => (own ? !name : group === name)).map((row) => rowHtml(texts.language, row));

function foundHtml(texts: HomeTexts) {
  const rows = texts.found();
  const more = rows.length - MOST;
  const words = texts.query.trim();
  const offer = say('Is “{words}” something a device says? Then you can give it your own words.', { words });
  return html`${rows.slice(0, MOST).map((row) => rowHtml(texts.language, row))}
    ${rows.length ? '' : html`<p>${say('Nothing found')}</p>`}${more > 0 ? html`<p>${say('And {n} more.', { n: more })}</p>` : ''}
    ${texts.known ? '' : html`<p class="new"><span>${offer}</span><button class="btn" data-a="add">${say('Add it')}</button></p>`}`;
}

function detailsHtml(texts: HomeTexts, group: string, title: Group | 'Your own words') {
  const open = texts.opened.has(group);
  return html`<details data-group=${group} ?open=${live(open)}><summary>${say(title)}${haIcon('mdi:chevron-down')}</summary><div>${
    open ? groupHtml(texts, group) : ''}</div></details>`;
}

/** What the search finds, or every group while there is none. */
const listHtml = (texts: HomeTexts) => (texts.query.trim() ? foundHtml(texts) : [
  ...(texts.rows().some(({ own }) => own) ? [detailsHtml(texts, '', 'Your own words')] : []),
  ...cardWords(texts.language).map(({ group }) => detailsHtml(texts, group, group)),
]);

/** `listed` is another number when the list has to be drawn again. Not while somebody types: the text would move away from under the cursor. */
export function textsHtml(texts: HomeTexts, listed: number) {
  const search = say('Search for what you see on the screen');
  const about = [
    say('Change any text of the cards here. Every screen shows it once you save. An empty box brings back the cards’ own text.'),
    say('Leave what is in braces, like {example}: the cards fill it in. The names of rooms, devices and buttons are in the settings.', { example: '{name}' }),
  ];
  return html`${about.map((text) => html`<p>${text}</p>`)}
    <div class="find"><select aria-label=${say('Language')}>${LANGUAGES.map(({ id, name }) => optionHtml(id, name, id === texts.language))}</select>
      <input type="search" value=${texts.query} .value=${live(texts.query)} placeholder=${search} aria-label=${search}
        autocomplete="off" spellcheck="false"></div>
    <div class="texts">${guard([texts, listed], () => listHtml(texts))}</div>`;
}

/** Goes after the card's own look of a <details> and a box for code. */
export const textsCss = `
  .find{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0}
  .find input{flex:1 1 240px;min-height:44px;min-width:0;padding:0 12px;border-radius:12px;border:1px solid #ffffff66;background:${WELL};
    color:inherit;font:inherit;font-size:16px}
  .find select{width:auto;max-width:100%}
  @container(width < 520px){
    .find select{flex:1 0 100%}
    .text label:has(small){display:grid;grid-template-columns:minmax(0,1fr);gap:4px}
    .text label textarea{width:100%}
  }
  .texts summary ha-icon{margin-left:auto;opacity:.6}
  .texts [open] summary ha-icon{transform:rotate(180deg)}
  .text{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:14px 0}
  .text+.text{border-top:1px solid ${EDGE}}
  .text>span,.text small{font-size:14px;line-height:1.45;color:${SOFT};overflow-wrap:anywhere}
  .text label{display:flex;align-items:center;gap:10px}
  .text small{flex:0 0 96px}
  .text textarea{flex:1;min-width:0;height:auto;min-height:44px;margin:0;padding:10px 12px;font:inherit;font-size:16px;line-height:1.4;
    white-space:pre-wrap;resize:none;field-sizing:content}
  .text.own textarea{border-color:${SKY}}

`;
