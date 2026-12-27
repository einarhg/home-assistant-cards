// The panel that sets one lamp, one bulb of it, or all of a room: power, brightness, white, colour and effect. It is a dialog over the card,
// so Escape closes it. Taps are data-light attributes, bars are data-lv (controls.ts). What it shows is worked out in adjusted.ts.

import type { HassState } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { say, sayCount, sayWord } from '../../core/say.ts';
import { cap } from '../../core/text.ts';
import { effectsOf, hasColor, hasColorTemp, isDimmable, lightRgb } from '../../devices/light/lights.ts';
import { closeButton } from '../../ui/close.ts';
import { html, live } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { HUE_SCALE, WARMTH_SCALE, levelBarHtml, strengthScale } from '../../ui/level-bar.ts';
import { optionHtml } from '../../ui/option.ts';
import { BOTTOM_EDGE, CARD, INSET, PANEL, px, SOFT, TEXT, TITLE, TOP_EDGE, TYPE } from '../../ui/styles.ts';
import { SWATCHES, WHITES } from './choices.ts';
import { hueGap } from './adjusted.ts';
import type { Adjusted, Look } from './adjusted.ts';

/** A white's colour: from candle orange to daylight blue. */
const whiteColor = (kelvin: number) => {
  const f = clamp((kelvin - 2e3) / 4500, 0, 1);
  const cool = [214, 230, 255];
  return `rgb(${[255, 166, 87].map((v, k) => Math.round(v + ((cool[k] ?? v) - v) * f)).join(',')})`;
};
/** What a bulb or a white looks like, beside its name. Without a colour it is off. */
const dot = (colour?: string) => html`<i class="dot${colour ? '' : ' off'}" style=${colour ? `--c:${colour}` : ''}></i>`;

/** All of the lamp, or one of its bulbs, each with what it does now. */
function bulbsHtml({ bulbs, picked }: Adjusted) {
  if (!bulbs.length) return '';
  const each = bulbs.map(({ id, name, full, on, na, rgb }) => html`<button data-light="bulb" data-e=${id} aria-pressed=${id === picked?.id}
    ?disabled=${na} title=${na ? say('{name} is offline', { name: full }) : full} aria-label=${full}>${
    dot(on ? `rgb(${rgb.join(',')})` : undefined)}<span>${name}</span></button>`);
  const longest = Math.max(...bulbs.map(({ name }) => name.length));
  return html`<div class="pick bulbs" role="group" aria-label=${say('Bulbs')} style="--n:${longest}">
    <button data-light="bulb" data-e="" aria-pressed=${!picked}>${say('All [bulbs]')}</button>${each}</div>`;
}

/** A scale, with its name and what it is at above it: no word can be read on every one of its colours. */
const scaleHtml = (name: string, value: string, bar: Omit<Parameters<typeof levelBarHtml>[0], 'name' | 'value' | 'bare'>) =>
  html`<div class="sc"><span>${name}</span><output .textContent=${live(value)}></output>${levelBarHtml({ ...bar, name, bare: true })}</div>`;

function warmthHtml({ kelvin }: Look, lo: number, hi: number) {
  const now = clamp(kelvin ?? Math.round((lo + hi) / 2), lo, hi);
  return scaleHtml(say('Warmth'), kelvin ? `${now}K` : '', {
    on: !!kelvin, range: { lo, hi, value: now }, level: ((now - lo) / (hi - lo || 1)) * 100, scale: WARMTH_SCALE, label: say('Colour temperature'),
    attrs: { 'data-lv': 'ctk', 'data-lo': lo, 'data-hi': hi, 'data-step': 50 },
  });
}

/** The whole wheel, and how strong the colour is. That needs a colour to be about. */
function colourHtml({ hue, strength }: Look) {
  const h = Math.round(hue ?? 0), s = Math.round(strength ?? 100);
  const at = { 'data-h': h, 'data-s': s };
  return [
    scaleHtml(say('Colour'), '', { on: hue != null, range: { lo: 0, hi: 360, value: h }, level: (h / 360) * 100, scale: HUE_SCALE,
      attrs: { ...at, 'data-lv': 'colour', 'data-lo': 0, 'data-hi': 360 } }),
    scaleHtml(say('Strength'), hue != null && strength != null ? `${s}%` : '', { on: hue != null && strength != null, disabled: hue == null,
      range: { lo: 0, hi: 100, value: s }, level: s, scale: strengthScale(h),
      attrs: { ...at, 'data-lv': 'strength', 'data-lo': 0, 'data-hi': 100, inert: hue == null ? '' : undefined } }),
  ];
}

/** The whites and the colours to pick, then the finer choice within what the light shows now: how warm it is, or which colour exactly. */
function lookHtml(light: HassState, look: Look, whites: boolean, colours: boolean) {
  if (!whites && !colours) return '';
  const { attributes: a = {} } = light, { kelvin, hue, strength } = look;
  const lo = Number(a.min_color_temp_kelvin || 2e3), hi = Number(a.max_color_temp_kelvin || 6500);
  const white = () => html`<div class="pick whites" role="group" aria-label=${say('White')}>${
    WHITES.filter(([k]) => k >= lo - 50 && k <= hi + 50).map(([k, name]) => html`<button data-light="white" data-k=${k}
      aria-pressed=${kelvin != null && Math.abs(kelvin - k) <= 75}>${dot(whiteColor(k))}${say(name)}</button>`)}</div>`;
  const isNow = (h: number, s: number) => hue != null && strength != null && hueGap(hue, h) <= 8 && Math.abs(strength - s) <= 12;
  const colour = () => html`<div class="sw" role="group" aria-label=${say('Colour')}>${
    SWATCHES.map(([h, s, name]) => html`<button class="swb" data-light="colour" data-h=${h} data-s=${s} title=${say(name)} aria-label=${say(name)}
      aria-pressed=${isNow(h, s)}><i style="background:hsl(${h},${s}%,58%)"></i></button>`)}</div>`;
  return html`<div class="look">${whites ? white() : ''}${colours ? colour() : ''}
    <div class="fine">${colours && (look.colour || !whites) ? colourHtml(look) : warmthHtml(look, lo, hi)}</div></div>`;
}

function effectsHtml(effects: string[], now: string): Html | '' {
  if (!effects.length) return '';
  const nameOf = (effect: string) => (effect === 'off' ? say('None') : sayWord(cap(effect).replace(/_/g, ' ')));
  const options = effects.map((effect) => optionHtml(effect, nameOf(effect), effect === now));
  return html`<label class="eff"><span>${say('Effect')}</span><select data-effect>${options}</select></label>`;
}

export function adjustHtml(shown: Adjusted) {
  const { name, light, look, pct, count, picked } = shown;
  const id = 'light.shown';
  const hass = { states: { [id]: light } };
  const on = light.state === 'on';
  const dimmable = isDimmable(hass, id);
  const rgb = lightRgb(hass, id);
  const level = !on ? say('Off') : dimmable ? `${pct}%` : say('On');
  // Of a bulb the bar below says how bright it is, and its name needs the room.
  const what = picked ? [picked.full, ...(dimmable ? [] : [level])] : [...(count > 1 ? [sayCount(count, '{n} light|{n} lights')] : []), level];
  const blink = () => html`<button class="btn" data-light="blink" title=${say('Shows which bulb it is')}>${say('Blink')}</button>`;
  return html`<div class="ad-top" style="--g:rgb(${rgb.join(',')})">
      <button class="btn round${on ? ' on' : ''}" style="--c:var(--g)" data-light="power"
          aria-label=${say('Toggle {name}', { name: picked?.full ?? name })}>${haIcon('mdi:power')}</button>
      <button class="ad-name" data-light="details"><b>${name}${haIcon('mdi:chevron-right')}</b>
        <span>${what.join(' · ')}</span></button>
      ${picked?.blinks ? blink() : ''}${closeButton({ 'data-light': 'close' })}</div>
    ${bulbsHtml(shown)}
    ${dimmable ? levelBarHtml({
      level: pct, rgb, on, icon: 'mdi:brightness-6', name: say('Brightness'), value: level, attrs: { 'data-lv': 'brightness' },
    }) : ''}
    ${lookHtml(light, look, hasColorTemp(hass, id), hasColor(hass, id))}
    ${effectsHtml(effectsOf(hass, id), String(light.attributes?.effect || 'off'))}`;
}

/** The page behind it stays in sight, so that the light is seen to change. The card may give the panel a place. */
export const adjustCss = `
  .adjust{width:min(94vw,440px);max-height:calc(100dvh - 16px - ${TOP_EDGE} - ${BOTTOM_EDGE});overflow:auto;scrollbar-width:none;outline:none;
    padding:${INSET};color:${TEXT};${CARD};background:${PANEL}}
  .adjust[open]{display:grid;grid-template-columns:minmax(0,1fr);gap:${px(14)}}
  .adjust::backdrop{background:#0408144d}
  .ad-top{display:flex;align-items:center;gap:${px(12)}}
  .ad-top>.x{margin-left:${px(-4)}}
  .ad-name{flex:1;min-width:0;text-align:left;--mdc-icon-size:${px(20)}}
  .ad-name b{display:block;${TITLE};line-height:1.2;overflow-wrap:anywhere}
  .ad-name ha-icon{vertical-align:middle;color:${SOFT}}
  .ad-name span{display:block;margin-top:${px(2)};font-size:${TYPE.small};line-height:1.3;color:${SOFT}}
  .adjust>.lvb{--lvb-h:${px(52)}}
  /* In columns as wide as the longest name needs, up to half of the panel. */
  .bulbs{display:grid;grid-template-columns:repeat(auto-fit,minmax(calc(${px(34)} + clamp(2,var(--n),14)*${px(8.5)}*var(--text,1)),1fr))}
  .bulbs>button{padding:0 ${px(4)};white-space:normal}
  .bulbs span{min-width:0;overflow-wrap:anywhere}
  .dot{flex:none;width:${px(12)};height:${px(12)};border-radius:50%;background:var(--c);box-shadow:0 0 ${px(7)} -1px var(--c)}
  .dot.off{background:none;box-shadow:inset 0 0 0 ${px(1.5)} ${SOFT}}
  .look{display:grid;gap:${px(14)}}
  .whites>button{padding:0 ${px(4)};gap:${px(6)}}
  .sw{display:grid;grid-template-columns:repeat(8,minmax(0,1fr))}
  .swb{display:grid;place-items:center;height:${px(44)};border-radius:${px(22)}}
  .swb i{width:min(100% - ${px(6)},${px(34)});aspect-ratio:1;border-radius:50%;box-shadow:inset 0 0 0 1px #ffffff40;transition:scale .12s}
  .swb:active i{scale:.88}
  .swb[aria-pressed=true] i{outline:${px(2.5)} solid #fff;outline-offset:${px(2)};scale:.88}
  .fine{display:flex;gap:${px(14)}}
  .sc{flex:2;min-width:0;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:${px(6)};font-size:${TYPE.small};color:${SOFT}}
  .sc+.sc{flex:1}
  .sc output{color:${TEXT};font-variant-numeric:tabular-nums}
  .sc .lvb{grid-column:1/-1;--lvb-h:${px(44)};padding:0}
  .sc .lvb[inert]{opacity:.35}
  .eff{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:${px(14)};font-size:${TYPE.small};color:${SOFT}}
  @media(max-width:429px){.whites>button{flex-direction:column;gap:${px(3)}}.whites .dot{width:${px(9)};height:${px(9)}}}
  @media(max-width:599px){.adjust{width:calc(100vw - 16px);margin-bottom:calc(8px + ${BOTTOM_EDGE})}}
  @media(max-width:359px){.sw{grid-template-columns:repeat(4,minmax(0,1fr))}}
  @media(min-width:600px) and (max-height:500px){
    .adjust:has(.look){width:min(94vw,680px);grid-template-columns:repeat(2,minmax(0,1fr));column-gap:${px(20)}}
    .ad-top{grid-column:1/-1}.look{grid-area:2/2/span 3}
  }
`;
