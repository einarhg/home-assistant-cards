// The previews use the same low sun in every sky, so the choice is visible at any hour.

import type { Word } from '../../core/languages.ts';
import { say } from '../../core/say.ts';
import { BACKGROUND_STYLES } from '../../home/settings.ts';
import type { BackgroundStyle } from '../../home/settings.ts';
import { html, live } from '../../ui/html.ts';
import { ribbons } from '../../ui/ribbons.ts';
import { downwards, halo, skyColours, subtleSky } from '../../ui/sky.ts';
import { CORNER, EDGE, px, TINT } from '../../ui/styles.ts';
import { DraftForm } from './form.ts';
import type { FormField } from './form.ts';

export const NAMES: Record<BackgroundStyle, Word> = {
  classic: 'Classic', abstract: 'Abstract weather', subtle: 'Subtle weather', ribbons: 'Ribbons',
};
const motion = { classic: 'Detailed moving sky', abstract: 'Moving rings and clouds', subtle: 'Gentle motion', ribbons: 'Still colours' } as const;
const colours = skyColours(2);
const gradient = downwards(colours);
const previews = {
  classic: `radial-gradient(circle at 72% 38%,#ffc58999,transparent 52%),${gradient}`,
  abstract: `${halo('72% 38%', '23cqw', [255, 198, 138], 1)},${gradient}`,
  subtle: subtleSky(colours, '72% 38%', [255, 198, 138], 0.45),
  ribbons: 'none',
};

export class BackgroundForm extends DraftForm {
  readonly title = say('Background style');

  override input({ value }: FormField) {
    const style = BACKGROUND_STYLES.find((one) => one === value);
    if (!style) return;
    // Choosing the original style again leaves even a home without a home section as it was.
    if (style === (this.source.home?.background_style ?? BACKGROUND_STYLES[0])) this.draft = structuredClone(this.source);
    else (this.draft.home ??= {}).background_style = style;
  }

  html() {
    const chosen = this.draft.home?.background_style ?? BACKGROUND_STYLES[0];
    return html`<p>${say('The Home Map, room panel, Lights page and greeting share this background.')}</p>
      <div class="room skies" role="radiogroup" aria-label=${this.title}>${BACKGROUND_STYLES.map((style) =>
        html`<label class=${style === chosen ? 'chosen' : ''}>
          <span class="sample" style="background:${previews[style]}">${style === 'ribbons' ? ribbons(gradient, colours[2]) : ''}</span>
          <span class="tick"><input type="radio" name="background_style" value=${style} .checked=${live(style === chosen)}>${say(NAMES[style])}</span>
          <small>${say(motion[style])}</small>
        </label>`)}</div>`;
  }
}

export const backgroundFormCss = `
  .room.skies{grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr))}
  .skies label{padding:${px(6)};border:1px solid ${EDGE};border-radius:${CORNER};cursor:pointer;container-type:inline-size}
  .skies .chosen{${TINT}}
  .skies .sample{position:relative;aspect-ratio:2;width:100%;overflow:hidden;border-radius:${px(14)}}
  .skies .tick{padding:0 6px;overflow-wrap:anywhere}
`;
