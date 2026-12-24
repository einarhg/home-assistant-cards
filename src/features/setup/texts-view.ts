// How the cards' texts look where somebody corrects them: a search, and every text by where it shows. A group gets its texts when
// it is opened: there are too many to have them all on the page.

import { LANGUAGES } from '../../core/languages.ts';
import type { Group } from '../../core/languages.ts';
import { say } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import { cardWords } from '../../home/own-words.ts';
import { haIcon } from '../../ui/icon.ts';
import { TRAY } from '../../ui/panel.ts';
import { BOTTOM_EDGE, INK, NAVY, SKY } from '../../ui/styles.ts';
import { english } from './texts.ts';
import type { HomeTexts, TextRow } from './texts.ts';

/** The most that a search shows. */
const MOST = 40;

/** Some numbers that a form is for: "1, 21, 31 …". */
function numbersOf(language: string, form: string) {
  const rules = new Intl.PluralRules(language);
  const numbers = Array.from({ length: 101 }, (_, n) => n).filter((n) => rules.select(n) === form);
  return numbers.slice(0, 3).join(', ') + (numbers.length > 3 ? ' …' : '');
}

function rowHtml(language: string, { text, own, boxes }: TextRow) {
  const name = english(text);
  return `<div class="text${own ? ' own' : ''}"><span>${esc(name)}</span>${boxes.map(({ form, cards, words }) => {
    const numbers = form && numbersOf(language, form);
    return `<label>${numbers && `<small>${numbers}</small>`}<textarea rows="${Math.ceil((words || cards).length / 44)}" lang="${language}"
      data-text="${esc(text)}" data-form="${form}" placeholder="${esc(cards)}"
      aria-label="${esc(numbers ? `${name} (${numbers})` : name)}">${esc(words)}</textarea></label>`;
  }).join('')}</div>`;
}

/** The texts of a group. Those with words of the home's own are in a group of theirs, which has no name. */
export const groupHtml = (texts: HomeTexts, name: string) =>
  texts.rows().filter(({ own, group }) => (own ? !name : group === name)).map((row) => rowHtml(texts.language, row)).join('');

function foundHtml(texts: HomeTexts) {
  const rows = texts.found();
  const more = rows.length - MOST;
  const words = texts.query.trim();
  const offer = say('Is “{words}” something a device says? Then you can give it your own words.', { words });
  return [
    ...rows.slice(0, MOST).map((row) => rowHtml(texts.language, row)),
    rows.length ? '' : `<p>${say('Nothing found')}</p>`, more > 0 ? `<p>${say('And {n} more.', { n: more })}</p>` : '',
    texts.known ? '' : `<p class="new"><span>${esc(offer)}</span><button data-a="add">${say('Add it')}</button></p>`,
  ].join('');
}

const detailsHtml = (group: string, title: Group | 'Your own words') =>
  `<details data-group="${esc(group)}"><summary>${say(title)}${haIcon('mdi:chevron-down')}</summary><div></div></details>`;

/** What the search finds, or every group while there is none. */
export const listHtml = (texts: HomeTexts) => (texts.query.trim() ? foundHtml(texts) : [
  ...(texts.rows().some(({ own }) => own) ? [detailsHtml('', 'Your own words')] : []),
  ...cardWords(texts.language).map(({ group }) => detailsHtml(group, group)),
].join(''));

export function textsHtml(texts: HomeTexts) {
  const languages = LANGUAGES.map(({ id, name }) => `<option value="${id}"${id === texts.language ? ' selected' : ''}>${name}</option>`);
  const search = say('Search for what you see on the screen');
  const about = [
    say('Change any text of the cards here. Every screen shows it once you save. An empty box brings back the cards’ own text.'),
    say('Leave what is in braces, like {example}: the cards fill it in. The names of rooms, devices and buttons are in the settings.', { example: '{name}' }),
  ];
  return `${about.map((text) => `<p>${text}</p>`).join('')}
    <div class="find"><select aria-label="${say('Language')}">${languages.join('')}</select>
      <input type="search" value="${esc(texts.query)}" placeholder="${search}" aria-label="${search}" autocomplete="off" spellcheck="false"></div>
    <div class="texts">${listHtml(texts)}</div>`;
}

/** Goes after the card's own look of a <details> and a box for code. */
export const textsCss = `
  .find{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0}
  .find>*{min-height:48px;min-width:0;padding:0 12px;border-radius:14px;border:1px solid #ffffff26;background:${TRAY};color:inherit;font:inherit;font-size:16px}
  .find input{flex:1 1 240px}
  .find option{color:${INK};background:#fff}
  .texts summary ha-icon{margin-left:auto;opacity:.6}
  .texts [open] summary ha-icon{transform:rotate(180deg)}
  .text{display:grid;gap:6px;padding:10px 0}
  .text+.text{border-top:1px solid #ffffff12}
  .text>span,.text small{font-size:14px;color:#b4c1da;overflow-wrap:anywhere}
  .text label{display:flex;align-items:center;gap:10px}
  .text small{flex:0 0 84px}
  .text textarea{flex:1;min-width:0;height:auto;min-height:44px;margin:0;padding:10px 12px;font:inherit;font-size:16px;line-height:1.4;
    white-space:pre-wrap;resize:none;field-sizing:content}
  .text.own textarea{border-color:${SKY}}
  .save{position:sticky;bottom:${BOTTOM_EDGE};margin-top:14px;border-radius:17px;background:${NAVY}}
  .save .check{margin:0;padding:4px 14px 0}
  .save .check:empty{display:none}
  .save nav{margin:0}
`;
