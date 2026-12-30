// A separate, full-size review keeps the controls on the editor itself in reach, even for a large change.
import { say } from '../../../core/say.ts';
import type { Settings } from '../../../home/settings.ts';
import { html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { CARD, EDGE, PANEL, SKY, TEXT, TYPE } from '../../../ui/styles.ts';
import { skySample } from '../background-form.ts';
import { changesInWords } from '../fields/words.ts';
import type { SetupHass } from '../inventory.ts';
import { differences } from '../merge.ts';
import { comparison } from '../preview.ts';
import { impliedHtml, valueHtml } from './review.ts';

export function compareHtml(before: Settings, after: Settings, hass: SetupHass, index: number) {
  const changes = differences(before, after);
  const words = changesInWords(before, after, hass)(changes);
  const choices = changes.flatMap(({ steps }, n) => {
    const [key, , part] = steps;
    return key === 'home' && steps[1] === 'background_style' || key === 'plan' || key === 'films' || key === 'rooms' && part === 'lights_apart' ? [n] : [];
  });
  const selected = choices.includes(index) ? index : choices[0];
  return html`<h2>${say('Changes to review')}</h2>
    ${choices.length > 1 ? html`<select name="compare" aria-label=${say('Preview')}>${choices.map(n =>
      html`<option value=${n} ?selected=${selected === n}>${words[n]!.name}</option>`)}</select>` : ''}
    ${selected !== undefined && changes[selected]!.steps[1] === 'background_style' ? html`<div class="comparison">
      ${[before, after].map((s, n) => html`<div class="sky-preview"><small>${say(n ? 'Draft' : 'Saved settings')}</small>
        ${skySample(s.home?.background_style ?? 'classic')}</div>`)}</div>`
      : selected !== undefined ? comparison(before, after, hass, changes[selected]!.steps) : ''}
    ${changes.map((one, n) => {
      const place = words[n]!;
      return html`<div class="difference"><div><b>${place.name}</b><div>${place.before ?? valueHtml(one.before)}
        ${haIcon('mdi:arrow-right')} <strong>${place.after ?? valueHtml(one.after)}</strong></div></div>
        <button class="btn round" data-a="revert" data-n=${n} aria-label=${say('Revert {name}', { name: place.name })}>
          ${haIcon('mdi:undo')}</button></div>`;
    })}
    ${impliedHtml(before, after, hass)}
    <nav class="btns"><button class="btn" data-a="resume">${say('Keep editing')}</button>
      <button class="btn go" data-a="apply">${say('Save changes')}</button></nav>`;
}

export const compareCss = `
  .compare,.create{${CARD};background:${PANEL};color:${TEXT};width:min(94vw,760px);padding:20px;max-height:88dvh;overflow:auto}
  .compare::backdrop,.create::backdrop{background:#030814b8}
  .compare{container:review / inline-size;scroll-padding-bottom:80px}
  .compare h2{margin-bottom:16px}
  .compare .sky-preview small{display:block;margin-bottom:8px}
  .compare .sky-preview .sample{margin-bottom:0}
  @container review (width < 400px){
    .compare .comparison{grid-template-columns:minmax(0,1fr);gap:16px}
  }
  @container review (min-width:480px){
    .compare nav{justify-content:flex-end}
    .compare nav>.btn{flex:0 1 auto;min-width:120px;max-width:100%;overflow-wrap:anywhere}
  }
  .compare .difference{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:12px 0;border-top:1px solid ${EDGE};
    overflow-wrap:anywhere;font-size:${TYPE.words};line-height:1.5}
  .difference>div{min-width:0}
  .difference strong,.difference ha-icon{color:${SKY}}
  .difference b,.difference strong{font-weight:550}
  .difference ha-icon{--mdc-icon-size:16px}
  .compare nav{position:sticky;bottom:-20px;background:${PANEL};padding:12px 0 16px;margin-bottom:-16px;border-top:1px solid ${EDGE}}
`;
