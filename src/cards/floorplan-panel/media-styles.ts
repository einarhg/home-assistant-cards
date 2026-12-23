// Music and films in the side panel: the card on Home, the record player and Movie night when they have the whole panel, and
// the library over the plan.

import { deckCss, restCss } from '../../features/music/music.ts';
import { CARD, TRAY } from '../../ui/panel.ts';
import { onlyFor, SKY, SKY_INK, u } from '../../ui/styles.ts';

/** What little there is of a record player on a phone: a small cover, without the record. */
const SMALL_DECK = `
  #media-deck{padding:10px 14px 14px}
  #media-deck :is(header,.dk-disc){display:none}
  #media-deck .deck{display:grid;grid-template-columns:46px minmax(0,1fr);column-gap:12px}
  #media-deck .dk-art{grid-area:1/1;width:46px;height:46px;border-radius:9px}
  #media-deck .dk-sleeve{height:100%;border-radius:0;box-shadow:none;transform:translate(-50%,-50%)!important}
  #media-deck .dk-title{grid-area:1/2;margin:0;align-self:center}
  #media-deck .pl-t{font-size:17px}
  #media-deck :is(.dk-ctl,.dk-vol,.dk-prog,.dk-more){grid-column:1/-1}
  #media-deck .dk-prog{order:1}
  #media-deck .dk-more{order:2;margin-top:4px}`;

export const mediaCss = `
  ${deckCss}${restCss}
  #rc-mu .pl-ctl+.pl-vol{margin-top:-9px}
  #rc-mu .pl-vol button{height:38px}
  #rc-mu .pl:has(.film-lights) .pl-in{gap:${u(0.8)};padding-bottom:${u(0.8)}}
  .film-lights{display:flex;align-items:center;gap:4px;margin:0 ${u(-1.2)};padding:3px;border-radius:17px;background:${TRAY}}
  .film-lights>ha-icon{flex:none;margin:0 6px 0 10px;--mdc-icon-size:19px;color:#b4c1da}
  .pl .film-lights button{flex:1 1 auto;height:40px;border-radius:13px;padding:0 6px;font-size:14px;font-weight:550}
  .film-lights button ha-icon{display:none}
  .pl .film-lights button[aria-pressed=true]{background:${SKY};color:${SKY_INK}}
  .film-lights button:disabled{opacity:.4;cursor:default}
  #rail[data-opened=music]>:not(#media-deck),#rail[data-opened=film]>:not(#media-film,#rc-act){display:none!important}
  :is(#media-deck,#media-film){flex:none;animation:sfade .35s}
  #media-deck{padding:16px;background:${CARD}}
  #media-deck header{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
  #media-deck h2{display:flex;align-items:center;gap:10px;margin:0;font-size:19px;font-weight:600}
  #media-deck h2 ha-icon{color:#9ccaff}
  #media-deck header span{font-size:13px;color:#b4c1da}
  #media-deck .deck{--pic:clamp(200px,33vh,320px)}
  #media-deck .dk-more{margin-top:12px}
  .speakers{display:flex;padding:4px;gap:4px;border-radius:17px;background:${TRAY}}
  .deck .speakers button{display:block;flex:1 1 auto;min-width:0;height:44px;padding:0 8px;border:0;border-radius:13px;
    background:none;color:inherit;font-size:14px;font-weight:500;white-space:nowrap;overflow:hidden;
    text-overflow:ellipsis}
  .deck .speakers button.on{background:${SKY};color:${SKY_INK}}
  .speakers button.pend{animation:blink 1s infinite}
  .speakers ha-icon{display:none}
  #media-film{position:relative;--close:52px}
  #media-film>.x{position:absolute;top:12px;right:12px}
  :host(:not(.isport):not(.stacked)) #media-film{order:-1}
  .main:has([data-opened=film]) .over>:is(.bd,.spk){opacity:.25;pointer-events:none}
  .main:has([data-opened=film]) .cinema ha-icon{background:${SKY};color:${SKY_INK};border-color:transparent;box-shadow:0 0 0 4px ${SKY}40}
  .covered:has(.over-music) .plan{opacity:.2}
  .over-music{--close:52px}
  .over-music home-music-library{flex:1;min-height:0}
  .over-music>.x{position:absolute;top:4px;right:0}
  .over-music.leaving{opacity:0;transition:opacity .3s}
  .record{position:absolute;background:#1c2744 center/cover;box-shadow:0 8px 30px #000a;transform-origin:0 0}
  .record::after{content:"";position:absolute;inset:44%;border-radius:50%;background:#0b1226}
  ${onlyFor(':host(.isport)', `
    .over-music{--cover:104px}
    .pl.rest .pl-in{gap:10px;padding:12px 14px 14px}
    .rest .pl-art{width:56px;height:56px}
    .rest .pl-t{margin-top:2px;font-size:18px}
    .rest .pl-s{margin-top:0;font-size:14px}
    .rest .pl-k{font-size:11.5px}
    .rest .rest-go{width:48px;height:48px}
    .rest-row{max-width:none}`)}
  ${onlyFor(':host(.stacked)', `
    .pl.rest .pl-in{display:grid;grid-template-columns:minmax(0,1fr) 332px;align-items:center;gap:18px;padding:13px 16px}
    .rest .pl-art{width:60px;height:60px}
    .rest .rest-go{width:50px;height:50px}`)}
  ${onlyFor(':host(:is(.isport,.stacked))', `${SMALL_DECK}
  [data-opened=film]>#rc-act{order:2}`)}
`;
