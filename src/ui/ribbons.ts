// Folds of light across the sky. The two brightest edges run along opposite sides so that the middle stays quiet.

import { blend, graded, rgba } from './blend.ts';
import type { Rgb } from './blend.ts';
import { html, svg } from './html.ts';

/** A ribbon picks up the colour of the horizon, from indigo at night to coral at sunset. */
export function ribbons(background: string, horizon: Rgb) {
  const light = rgba(graded(horizon, 1.42, 1.45));
  const cool = rgba(blend(horizon, [36, 222, 215], 0.65));
  // A fan of fine lines follows the change in curvature of the fold.
  const fold = (n: number) => `M-10 ${344 - n * 14}C250 ${128 - n * 7} 392 ${600 - n * 12} 695 ${253 + n * 3}S925 ${52 + n * 7} 1050 78`;
  const lines = Array.from({ length: 9 }, (_, i) => svg`<path d=${fold(i + 1)}/>`);
  return html`<svg class="ribbons" viewBox="0 0 1000 640" preserveAspectRatio="none" aria-hidden="true"
    style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;background:${background}">
    <defs>
      <radialGradient id="sky-pool" cx=".12" cy=".6" r=".7">
        <stop stop-color=${cool} stop-opacity=".86"/><stop offset=".5" stop-color="#106dc0" stop-opacity=".3"/>
        <stop offset="1" stop-color="#091843" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="sky-bloom" cx=".87" cy=".28" r=".66">
        <stop stop-color=${light}/><stop offset=".55" stop-color="#8165eb" stop-opacity=".38"/>
        <stop offset="1" stop-color="#5039aa" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="sky-dusk" x2=".24" y2="1">
        <stop stop-color="#050e29" stop-opacity=".8"/><stop offset=".65" stop-color="#0a1535" stop-opacity=".12"/>
        <stop offset="1" stop-color="#0b0e31" stop-opacity=".61"/>
      </linearGradient>
      <linearGradient id="sky-fold" x1=".08" y1=".48" x2=".92" y2=".82">
        <stop stop-color="#081842" stop-opacity=".55"/><stop offset=".32" stop-color="#173d83" stop-opacity=".12"/>
        <stop offset=".65" stop-color=${light} stop-opacity=".58"/><stop offset="1" stop-color="#b6a2ff" stop-opacity=".2"/>
      </linearGradient>
      <linearGradient id="sky-edge">
        <stop stop-color="#92fff4" stop-opacity=".55"/><stop offset=".38" stop-color="#c5ecff" stop-opacity="0"/>
        <stop offset=".76" stop-color="#ffeedd" stop-opacity=".68"/><stop offset="1" stop-color="#e4dfff" stop-opacity=".08"/>
      </linearGradient>
      <radialGradient id="sky-crest" cx="0" cy=".6" r=".94">
        <stop stop-color=${cool}/><stop offset=".4" stop-color="#2357af" stop-opacity=".5"/><stop offset="1" stop-color="#23164b" stop-opacity=".8"/>
      </radialGradient>
    </defs>
    <path fill="url(#sky-pool)" d="M0 0H1000V640H0Z"/>
    <path fill="url(#sky-bloom)" d="M0 0H1000V640H0Z"/>
    <path fill="url(#sky-dusk)" d="M0 0H1000V640H0Z"/>
    <g fill="none" stroke="url(#sky-edge)" stroke-width=".8" opacity=".46">${lines}</g>
    <g stroke="url(#sky-edge)" stroke-width="1.1">
      <path fill="url(#sky-fold)" d=${fold(0) + 'V660H-10Z'}/>
      <path fill="url(#sky-crest)" d="M-10 490C182 123 395 598 706 321C836 205 914 74 1050 105V660H-10Z"/>
      <path fill="url(#sky-fold)" d="M-10 393C208 320 263 647 663 430C837 336 853 250 1050 266V660H-10Z"/>
      <path fill="url(#sky-dusk)" d="M-10 592C235 333 460 832 777 486Q903 349 1050 416V660H-10Z"/>
    </g>
    <path fill="#030b24" fill-opacity=".19" d="M0 0H1000V640H0Z"/>
  </svg>`;
}
