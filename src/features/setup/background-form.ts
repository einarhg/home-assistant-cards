// Compare the four backgrounds under the same light, independent of the current time.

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
export function skySample(style: BackgroundStyle, hour = 1) {
  const colours = skyColours([36, 2, -26][hour]!);
  const gradient = downwards(colours), sun: [number, number, number] = hour === 2 ? [168, 199, 255] : [255, 198, 138];
  const spot = ['71% 24%', '75% 59%', '67% 27%'][hour]!;
  const skies = {
    classic: `radial-gradient(circle at ${spot},rgba(${sun.join()},.62),transparent 50%),${gradient}`,
    abstract: `${halo(spot, '23cqw', sun, 1)},${gradient}`,
    subtle: subtleSky(colours, spot, sun, 0.45),
    ribbons: 'none',
  };
  return html`<span class="sample" style="background:${skies[style]}">${style === 'ribbons' ? ribbons(gradient, colours[2]) : ''}</span>`;
}

export class BackgroundForm extends DraftForm {
  private hour = 1;
  override act(data: DOMStringMap) {
    if (data.do === 'hour') this.hour = Number(data.hour);
    else super.act(data);
  }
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
      <section class="sky-preview">${skySample(chosen, this.hour)}
        <div class="pick">${([say('Day'), say('Dusk'), say('Night')]).map((text, i) =>
          html`<button data-do="hour" data-hour=${i} aria-pressed=${i === this.hour}>${text}</button>`)}</div></section>
      <div class="room skies" role="radiogroup" aria-label=${this.title}>${BACKGROUND_STYLES.map((style) =>
        html`<label class=${style === chosen ? 'chosen' : ''}>
          ${skySample(style, this.hour)}
          <span class="tick"><input type="radio" name="background_style" value=${style} .checked=${live(style === chosen)}>${say(NAMES[style])}</span>
          <small>${say(motion[style])}</small>
        </label>`)}</div>`;
  }
}

export const backgroundFormCss = `
  .room.skies{grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr))}
  .skies label{padding:${px(6)};border:1px solid ${EDGE};border-radius:${CORNER};cursor:pointer;container-type:inline-size}
  .skies .chosen{${TINT}}
  .sky-preview .sample,.skies .sample{position:relative;aspect-ratio:2;width:100%;overflow:hidden;border-radius:${px(14)}}
  .sky-preview{container-type:inline-size}
  .sky-preview .sample{display:block;aspect-ratio:auto;height:clamp(120px,26cqw,205px);margin-bottom:10px}
  .sky-preview .pick>button{white-space:normal;min-width:44px;overflow-wrap:anywhere}
  .skies .tick{padding:0 6px;overflow-wrap:anywhere}
`;
