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
import { BOTTOM_EDGE, CONTROL, EDGE, PANEL, SOFT, TEXT, TOP_EDGE, selectCss } from '../../ui/styles.ts';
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
  return html`<div class="lbl">${say('Effect')}</div><div class="selw"><select data-effect>${options}</select>${haIcon('mdi:chevron-down')}</div>`;
}

/** `light`: what the lights are at together (asOneLight). `count`: how many there are. */
export function adjustHtml(name: string, light: HassState, count: number) {
  const id = 'light.shown';
  const hass = { states: { [id]: light } };
  const on = stateOf(hass, id) === 'on';
  const pct = brightnessPct(hass, [id]);
  const dimmable = isDimmable(hass, id);
  return html`<div class="ad-top" style="--g:${lightColor(hass, id)}">
      <button class="pw${on ? ' on' : ''}" data-light="power" aria-label=${say('Toggle {name}', { name })}>${haIcon('mdi:power')}</button>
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
  .adjust{--u:7px;width:min(94vw,460px);max-height:calc(92dvh - ${TOP_EDGE} - ${BOTTOM_EDGE});overflow:auto;scrollbar-width:none;
    padding:18px;border-radius:22px;color:${TEXT};
    background:${PANEL};border:1px solid ${EDGE};box-shadow:0 10px 28px #02061266}
  .adjust::backdrop{background:#04081499;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
  .adjust>*+*{margin-top:12px}
  .ad-top{display:flex;align-items:center;gap:12px}
  .ad-name{flex:1;min-width:0;text-align:left}
  .ad-name b{display:block;font-size:20px;font-weight:600;overflow-wrap:anywhere}
  .ad-name span{font-size:14px;color:${SOFT}}
  .pw{flex:none;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:${CONTROL};color:${SOFT};
    --mdc-icon-size:23px;transition:background .4s,color .4s,scale .12s}
  .pw.on{background:var(--g);color:#1a1208}
  .pw:active{scale:.9}
  .adjust .lvb{--lvb-h:54px;border-radius:14px}
  .adjust :is(.lvb-n,.lvb-v){font-size:15px}
  .wb{display:flex;flex-wrap:wrap;gap:7px}
  .wb button{flex:1 0 0;min-width:min-content;padding:0 6px;height:44px;border-radius:22px;font-size:14px;font-weight:600;color:#111}
  .sw{display:grid;grid-template-columns:repeat(5,1fr);gap:9px;justify-items:center}
  .swb{width:46px;height:46px;border-radius:50%;border:2px solid rgba(255,255,255,.25);transition:scale .12s}
  .swb:active{scale:.88}
  .adjust .lbl{font-size:13px;color:${SOFT}}
  .adjust .lbl+*{margin-top:6px}
  ${selectCss}
  .adjust .selw select{height:46px;font-size:15px}
`;
