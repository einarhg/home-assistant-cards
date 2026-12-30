// The fields of a form, each by what its value is. What happens when one is used is in fields.ts.

import { numberText, say } from '../../../core/say.ts';
import { haIcon } from '../../../ui/icon.ts';
import { html, live, nothing } from '../../../ui/html.ts';
import type { Html } from '../../../ui/html.ts';
import { optionHtml } from '../../../ui/option.ts';
import { EDGE, SKY, SOFT, TYPE, WARN, WELL } from '../../../ui/styles.ts';

/** What every field has: its place in the settings, which is its name on the page too, and its words. */
export interface About {
  at: string;
  name: string;
  hint: string;
  empty: string;
  /** What is wrong with what is in it. */
  wrong: string;
  /** It has to be there, and isn't. */
  lacks: boolean;
}

/** A field below its name, with what it is for. */
export const fieldHtml = ({ at, name, hint, wrong, lacks }: About, control: Html, { label = true } = {}) => html`<div class="field">
  ${label ? html`<label><span>${name}${lacks ? html` <em>${say('needed')}</em>` : ''}</span>${control}</label>`
    : html`<div role="group" aria-label=${name}><span>${name}${lacks ? html` <em>${say('needed')}</em>` : ''}</span>${control}</div>`}
  ${wrong ? html`<p class="wrong" role="alert">${wrong}</p>` : ''}${hint ? html`<p class="hint" id=${`hint-${at}`}>${hint}</p>` : ''}</div>`;
const described = ({ at, hint }: About) => (hint ? `hint-${at}` : nothing);

export const textInput = (about: About, text: string, { number = false, unit = '' } = {}) => {
  const input = html`<input name=${about.at} .value=${live(text)} placeholder=${about.empty || nothing} inputmode=${number ? 'decimal' : nothing}
    aria-describedby=${described(about)} aria-invalid=${about.wrong ? 'true' : nothing} autocomplete="off">`;
  return unit ? html`<span class="unit">${input}<span>${unit}</span></span>` : input;
};
export const longInput = (about: About, text: string, rows = 6) => html`<textarea name=${about.at} rows=${rows} spellcheck="false" autocomplete="off"
  aria-describedby=${described(about)} .value=${live(text)}></textarea>`;

export const tickHtml = ({ at, name, hint }: Pick<About, 'at' | 'name' | 'hint'>, on: boolean, value = '') =>
  html`<label class="tick"><input type="checkbox" name=${at}
  data-value=${value || nothing} .checked=${live(on)}><span>${name}${hint ? html`<small>${hint}</small>` : ''}</span></label>`;

/** `none`: nothing can be chosen too. */
export const selectHtml = (about: About, value: string, options: readonly (readonly [value: string, name: string])[], none = true) => {
  const known = !value || options.some(([id]) => id === value);
  return html`<select name=${about.at} aria-describedby=${described(about)}>${none || !value ? optionHtml('', about.empty, !value) : ''}${
    known ? '' : optionHtml(value, value, true)}${options.map(([id, name]) => optionHtml(id, name, id === value))}</select>`;
};

/** A colour, or none: a browser's own field for one always has some. */
export const colourHtml = ({ at, name, empty }: Pick<About, 'at' | 'name' | 'empty'>, value: string | undefined, clear = 'f-clear') =>
  html`<span class="colour">
  <input type="color" name=${at} aria-label=${name} .value=${live(value ?? '#8a97b5')} class=${value ? nothing : 'none'}><span>${value ?? (empty
    || say('None'))}</span>${
    value ? html`<button class="btn round" data-do=${clear} data-at=${at} aria-label=${say('Take out {name}', { name: value })}>${
      haIcon('mdi:close')}</button>` : ''}</span>`;

/** The buttons at the end of an item of a list. `n` of `count`. */
export const itemButtons = (at: string, n: number, count: number) => html`<nav class="btns">${count > 1 ? html`<button class="btn" data-do="f-up" data-at=${
  at} ?disabled=${!n}>${
  say('Earlier')}</button><button class="btn" data-do="f-down" data-at=${at} ?disabled=${n === count - 1}>${say('Later')}</button>` : ''}
  <button class="btn" data-do="f-drop" data-at=${at}>${say('Delete')}</button></nav>`;
export const addHtml = (at: string, name: string) => html`<button class="btn" data-do="f-add" data-at=${at}>${haIcon('mdi:plus')}${name}</button>`;

/** Moves the item in place `n` of `count`, for a row that has its name. */
export const orderButtons = (at: string, name: string, n: number, count: number) => html`
  <button class="btn round" data-do="f-up" data-at=${at} ?disabled=${!n} aria-label=${say('{name}: earlier', { name })}>${haIcon('mdi:arrow-up')}</button>
  <button class="btn round" data-do="f-down" data-at=${at} ?disabled=${n === count - 1} aria-label=${say('{name}: later', { name })}>${
    haIcon('mdi:arrow-down')}</button>`;

/** A tick for each choice. With `ordered`, what is ticked is in its order, and can be moved. */
export function ticksHtml(at: string, options: readonly (readonly [value: string, name: string])[], chosen: readonly string[], ordered = false) {
  const nameOf = (value: string) => options.find(([id]) => id === value)?.[1] ?? value;
  const rows = ordered ? [...chosen, ...options.map(([id]) => id).filter((id) => !chosen.includes(id))] : options.map(([id]) => id);
  return html`<div class="ticks">${rows.map((value) => {
    const n = chosen.indexOf(value), on = n >= 0;
    return html`<div>${tickHtml({ at, name: nameOf(value), hint: '' }, on, value)}${
      ordered && on ? orderButtons(`${at}/${n}`, nameOf(value), n, chosen.length) : ''}</div>`;
  })}</div>`;
}

export const numbersText = (value: unknown) => (Array.isArray(value) ? value.map((n) => numberText(Number(n))).join('  ') : '');

export const widgetsCss = `
  .field{display:grid;gap:5px;min-width:0}
  .field>:is(label,div[role=group])>span:first-child{font-size:${TYPE.words};font-weight:550;line-height:1.4;overflow-wrap:anywhere}
  .field>div{display:grid;gap:6px;min-width:0}
  .field em{font-style:normal;font-size:${TYPE.small};color:${WARN}}
  .room :is(.hint,.wrong){font-size:${TYPE.small};line-height:1.4;color:${SOFT}}
  .room .wrong{color:${WARN}}
  .room input[aria-invalid]{border-color:${WARN}}
  .room textarea[name]{height:auto;margin:0}
  .unit{display:flex;align-items:center;gap:10px;min-width:0}
  .room .unit input{flex:1;width:0}
  .unit>span{flex:none;min-width:22px;color:${SOFT}}
  .room .tick small{display:block;margin-top:3px;line-height:1.4}
  .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .picker{display:grid;gap:6px;min-width:0}
  .picker>.btn,.item>.btn{justify-content:space-between;padding-inline:18px 14px;text-align:left}
  .picker span{min-width:0;overflow-wrap:anywhere}
  .picker .none>span{color:${SOFT}}
  .picker.icon>div:first-child{display:flex;align-items:center;gap:12px}
  .picker.icon label{flex:1}
  .choices{display:grid;gap:8px;padding:10px;border-radius:12px;border:1px solid ${EDGE};background:${WELL}}
  .options{display:grid;grid-auto-rows:max-content;max-height:min(46vh,420px);overflow-y:auto;overscroll-behavior:contain}
  .options h4{margin:12px 4px 4px;font-size:${TYPE.small};font-weight:600;color:${SOFT}}
  .options .row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;padding:6px 4px;border-top:1px solid ${EDGE}}
  .options .row>span{min-width:0;overflow-wrap:anywhere;line-height:1.35}
  .options small{display:block;margin-top:3px;line-height:1.4}
  .options .row:focus-visible{outline-offset:-2px}
  .options [aria-pressed=true]{color:${SKY}}
  .options ha-icon{flex:none;--mdc-icon-size:20px}
  .choices.icons{grid-template-columns:repeat(auto-fill,minmax(44px,1fr));justify-items:center}
  .icons .btn:first-child{grid-column:1/-1;justify-self:start}
  .colour{display:flex;align-items:center;gap:12px;min-height:46px}
  .room .colour input{flex:none;width:64px;height:40px;padding:3px}
  .colour input.none{opacity:.45}
  .ticks{display:grid}
  .ticks>div{display:flex;align-items:center;gap:6px}
  .ticks>div>:first-child{flex:1;min-width:0;overflow-wrap:anywhere}
  .rows{display:grid;gap:8px}
  .rows>div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;align-items:start}
  .room fieldset{display:grid;gap:14px;margin:0;padding:10px 14px 14px;min-width:0;border:1px solid ${EDGE};border-radius:12px}
  .room legend{padding:0 6px}
  .room details{padding:0}
  .room details[open]{display:grid;gap:14px;padding-bottom:8px}
  .item{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
  .item:has(>.btn[aria-expanded=true]){padding-bottom:10px}
  .item>.btn>span{flex:1}
  .field>div:has(>.item){gap:10px}
  .room h3{margin:8px 0 0}
`;
