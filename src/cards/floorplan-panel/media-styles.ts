// Music and films in the side panel: the card on Home, the record player and Movie night when they have the whole panel, and
// the library over the plan.

import { deckCss, restCss } from '../../features/music/music.ts';
import { NAVY, onlyFor, px, SKY, SKY_INK, SOFT, TYPE } from '../../ui/styles.ts';

/** What little there is of a record player on a phone: a small cover, without the record. */
const SMALL_DECK = `
  #media-deck{padding:12px}
  #media-deck :is(header,.dk-disc){display:none}
  #media-deck .deck{display:grid;grid-template-columns:46px minmax(0,1fr);column-gap:12px}
  #media-deck .dk-art{grid-area:1/1;width:46px;height:46px}
  #media-deck .dk-sleeve{height:100%;border-radius:0;box-shadow:none;transform:translate(-50%,-50%)!important}
  #media-deck .dk-title{grid-area:1/2;margin:0;align-self:center}
  #media-deck :is(.dk-ctl,.dk-vol,.dk-prog,.dk-more){grid-column:1/-1}
  #media-deck .dk-prog{order:1}
  #media-deck .dk-more{order:2;margin-top:4px}`;

export const mediaCss = `
  ${deckCss}${restCss}
  .film-lights .btn{padding:${px(4)} ${px(8)}}
  .film-lights ha-icon{display:none}
  #rail[data-opened=music]>:not(#media-deck,.grip),#rail[data-opened=film]>:not(#media-film,#rc-act,.grip){display:none!important}
  :is(#media-deck,#media-film){flex:none;animation:sfade .35s}
  #media-deck header{display:flex;align-items:center;justify-content:space-between;margin-bottom:${px(12)}}
  #media-deck h2{display:flex;align-items:center;gap:${px(10)};margin:0;font-size:${TYPE.title};font-weight:600;--mdc-icon-size:${px(20)}}
  #media-deck h2 ha-icon{color:${SOFT}}
  #media-deck header span{font-size:${TYPE.small};color:${SOFT}}
  #media-deck .deck{--pic:clamp(200px,33vh,320px)}
  #media-deck .dk-more{margin-top:${px(12)}}
  .speakers>button{display:block;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
  .speakers button.pend{animation:blink 1s infinite}
  .speakers ha-icon{display:none}
  #media-film{position:relative;--close:44px}
  #media-film>.x{position:absolute;top:8px;right:8px}
  :host(:not(.isport):not(.stacked)) #media-film{order:-1}
  .main:has([data-opened=film]) .over>:is(.bd,.spk){opacity:.25;pointer-events:none}
  .main:has([data-opened=film]) .cinema ha-icon{background:${SKY};color:${SKY_INK};border-color:transparent;box-shadow:0 0 0 4px ${SKY}40}
  .covered:has(.over-music) .plan{opacity:.2}
  .over-music{--close:52px}
  .over-music home-music-library{flex:1;min-height:0}
  .over-music>.x{position:absolute;top:4px;right:0}
  .record{position:absolute;background:#1c2744 center/cover;box-shadow:0 8px 30px #000a;transform-origin:0 0}
  .record::after{content:"";position:absolute;inset:44%;border-radius:50%;background:${NAVY}}
  ${onlyFor(':host(.isport)', `
    .over-music{--cover:104px}
    .pl.rest .pl-in{padding:12px}
    .rest .pl-art{width:56px;height:56px}
    .rest-row{max-width:none}`)}
  ${onlyFor(':host(.stacked)', `
    .pl.rest .pl-in{display:grid;grid-template-columns:minmax(0,1fr) 332px;align-items:center;gap:18px}`)}
  ${onlyFor(':host(:is(.isport,.stacked))', `${SMALL_DECK}
  [data-opened=film]>#rc-act{order:2}`)}
`;
