// The panel that sets one lamp, or all of a room: power, brightness, warmth, colour and effect. It is a dialog over the
// card, so Escape closes it. Taps are data-light attributes, bars are data-lv (controls.ts).

import { stateOf } from '../../core/ha.ts';
import type { HassState } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { say, sayCount, sayWord } from '../../core/say.ts';
import { cap } from '../../core/text.ts';
import { brightnessPct, effectsOf, hasColor, hasColorTemp, isDimmable, lightColor, lightRgb } from '../../devices/light/lights.ts';
import { closeButton } from '../../ui/close.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { HUE_SCALE, WARMTH_SCALE, levelBarHtml } from '../../ui/level-bar.ts';
import { optionHtml } from '../../ui/option.ts';
import { BOTTOM_EDGE, CARD, INK, INSET, PANEL, px, ROUND, SOFT, TEXT, TOP_EDGE, TYPE } from '../../ui/styles.ts';
import { SWATCHES, WHITES } from './choices.ts';

/** A white button's colour: from candle orange to daylight blue. */
const whiteColor = (kelvin: number) => {
  const f = clamp((kelvin - 2e3) / 4500, 0, 1);
  const cool = [214, 230, 255];
  return `rgb(${[255, 166, 87].map((v, k) => Math.round(v + ((cool[k] ?? v) - v) * f)).join(',')})`;
};

/** Warmth: a bar, and a button for each white the light can make. */
function warmthHtml({ attributes: a = {} }: HassState) {
  const lo = Number(a.min_color_temp_kelvin || 2e3);
  const hi = Number(a.max_color_temp_kelvin || 6500);
  const kelvin = clamp(Number(a.color_temp_kelvin || Math.round((lo + hi) / 2)), lo, hi);
  const bar = levelBarHtml({
    range: { lo, hi, value: kelvin },
    level: ((kelvin - lo) / (hi - lo || 1)) * 100, scale: WARMTH_SCALE, icon: 'mdi:thermometer', name: say('Warmth'), label: say('Colour temperature'),
    note: `${lo}K – ${hi}K`, value: `${kelvin}K`, attrs: { 'data-lv': 'ctk', 'data-lo': lo, 'data-hi': hi, 'data-step': 50 },
  });
  const whites = WHITES.filter(([white]) => white >= lo - 50 && white <= hi + 50)
    .map(([white, name]) => html`<button style="background:${whiteColor(white)}" data-light="white" data-k=${white}>${say(name)}</button>`);
  return html`${bar}<div class="wb">${whites}</div>`;
}

/** Colour: a bar with the whole wheel, and a button for each colour that is ready to pick. */
function colourHtml({ attributes: { hs_color: hs } = {} }: HassState) {
  const hue = Array.isArray(hs) ? Math.round(hs[0]) : 30;
  const bar = levelBarHtml({
    range: { lo: 0, hi: 360, value: hue },
    level: (hue / 360) * 100, scale: HUE_SCALE, icon: 'mdi:palette', name: say('Colour'), label: say('Colour'), value: '',
    attrs: { 'data-lv': 'colour', 'data-lo': 0, 'data-hi': 360 },
  });
  const swatches = SWATCHES.map(([h, s]) =>
    html`<button class="swb" style="background:hsl(${h},${s}%,58%)" data-light="colour" data-h=${h} data-s=${s} aria-label=${say('Colour')}></button>`);
  return html`${bar}<div class="sw">${swatches}</div>`;
}

function effectsHtml(effects: string[], now: string) {
  if (!effects.length) return '';
  const nameOf = (effect: string) => (effect === 'off' ? say('None') : sayWord(cap(effect).replace(/_/g, ' ')));
  const options = effects.map((effect) => optionHtml(effect, nameOf(effect), effect === now));
  return html`<div class="lbl">${say('Effect')}</div><select data-effect>${options}</select>`;
}

/** `light`: what the lights are at together (asOneLight). `count`: how many there are. */
export function adjustHtml(name: string, light: HassState, count: number) {
  const id = 'light.shown';
  const hass = { states: { [id]: light } };
  const on = stateOf(hass, id) === 'on';
  const pct = brightnessPct(hass, [id]);
  const dimmable = isDimmable(hass, id);
  return html`<div class="ad-top" style="--g:${lightColor(hass, id)}">
      <button class="btn round${on ? ' on' : ''}" style="--c:var(--g)" data-light="power"
          aria-label=${say('Toggle {name}', { name })}>${haIcon('mdi:power')}</button>
      <button class="ad-name" data-light="details"><b>${name}</b>
        <span>${count > 1 ? `${sayCount(count, '{n} light|{n} lights')} · ` : ''}${!on ? say('Off') : dimmable ? `${pct}%` : say('On')}</span></button>
      ${closeButton({ 'data-light': 'close' })}</div>
    ${dimmable ? levelBarHtml({
      level: pct, rgb: lightRgb(hass, id), on, icon: 'mdi:brightness-6', name: say('Brightness'), value: on ? `${pct}%` : say('Off'),
      attrs: { 'data-lv': 'brightness' },
    }) : ''}
    ${hasColorTemp(hass, id) ? warmthHtml(light) : ''}
    ${hasColor(hass, id) ? colourHtml(light) : ''}
    ${effectsHtml(effectsOf(hass, id), String(light.attributes?.effect || 'off'))}`;
}

export const adjustCss = `
  .adjust{width:min(94vw,460px);max-height:calc(92dvh - ${TOP_EDGE} - ${BOTTOM_EDGE});overflow:auto;scrollbar-width:none;
    padding:${INSET};color:${TEXT};${CARD};background:${PANEL}}
  .adjust::backdrop{background:#04081499;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
  .adjust>*+*{margin-top:${px(10)}}
  .ad-top{display:flex;align-items:center;gap:${px(12)}}
  .ad-name{flex:1;min-width:0;text-align:left}
  .ad-name b{display:block;font-size:${TYPE.title};font-weight:600;overflow-wrap:anywhere}
  .ad-name span{font-size:${TYPE.small};color:${SOFT}}
  .adjust .lvb{--lvb-h:${px(52)}}
  .wb{display:flex;flex-wrap:wrap;gap:${px(8)}}
  .wb button{flex:1 0 0;min-width:min-content;padding:0 ${px(6)};height:${px(44)};border-radius:${ROUND};font-size:${TYPE.words};font-weight:500;color:${INK}}
  .sw{display:grid;grid-template-columns:repeat(5,1fr);gap:${px(8)};justify-items:center}
  .swb{width:${px(44)};height:${px(44)};border-radius:50%;border:2px solid rgba(255,255,255,.25);transition:scale .12s}
  .swb:active{scale:.88}
  .adjust .lbl{font-size:${TYPE.small};color:${SOFT}}
  .adjust .lbl+*{margin-top:${px(6)}}
`;
