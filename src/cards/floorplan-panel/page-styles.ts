// The Home Map’s page: the parts every card shares, and the top bar with its tabs.

import { buttonCss } from '../../ui/button.ts';
import { selectorCss } from '../../ui/selector.ts';
import { BLINK, CARD, cardCss, dangerCss, headerCss, listCss, LOOSE, PANEL, px, screenCss, sheetCss, toastCss, u } from '../../ui/styles.ts';

export const pageCss = [
  // Page
  screenCss('button,select'),
  // Alarm glow, header, chips and the plan area
  `.alarm{position:absolute;inset:0;pointer-events:none;opacity:0;box-shadow:inset 0 0 ${u(18)} ${u(4)} rgba(255,40,40,.9);transition:opacity .4s}`,
  `.root{position:absolute;inset:0;padding:${u(2.2)};display:flex;flex-direction:column;gap:${u(1.8)}}`,
  cardCss, buttonCss, selectorCss, sheetCss, listCss, dangerCss, toastCss, BLINK.keyframes, headerCss,
  // The top bar. The tabs stay in the middle while there is room; the summary gives way first. Where a phone makes text larger, the bar
  // leaves the room to the plan: its clock keeps its size, and its other text grows by a fifth at most (--calm).
  // On a screen higher than 1080 pixels the side panel gets wider with what is in it.
  `:host{--rail-width:calc(clamp(308px,29vw,max(410px,${u(37.9)}))*var(--text,1));--edge:${u(2.2)};--low:0px;
    --s:max(1px,calc(clamp(308px,29vw,max(410px,${u(37.9)}))/372));${LOOSE};
    --steady:calc(1/var(--text,1));--calm:calc(min(var(--text,1),1.2)/var(--text,1))}
  .head{container-type:inline-size;flex:none;flex-wrap:nowrap;--u:clamp(4.5px,.7vmin,7px);gap:clamp(8px,1vw,16px)}
  .head .h1{font-size:calc(clamp(38px,6vmin,60px)*var(--steady))}
  .head .h2{font-size:calc(clamp(12px,1.55vmin,16px)*var(--calm));line-height:1.2}
  .head .sum{flex:1 1 0;gap:3px;line-height:1.2}
  .head .sum .s1{font-size:calc(clamp(14px,1.9vmin,20px)*var(--calm))}
  .head .sum .s2{font-size:calc(clamp(13px,1.6vmin,17px)*var(--calm));animation:sfade .7s ease}
  .head button.s1{align-self:start;max-width:100%;text-align:left;white-space:normal;line-height:inherit}
  button.s1 span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
  button.s1 .short,:host(.compact) button.s1 .whole{display:none}
  :host(.compact) button.s1 .short{display:-webkit-box}
  :host(.compact) .head button.s1 span{-webkit-line-clamp:3}
  #alc{position:relative}
  #alc .gear{position:absolute;right:-3px;bottom:-2px;display:grid;padding:2px;border-radius:50%;background:#14243b;color:#dceeff}
  #alc .gear ha-icon{--mdc-icon-size:14px}
  .head .chips{flex:1 1 0;display:flex;justify-content:flex-end}
  .head .chips .btn{font-size:calc(${px(15)}*var(--calm))}
  .panels{flex:none;flex-wrap:nowrap}
  .panels>button{flex:1 1 auto;gap:${px(8)};min-width:${px(44)};padding:0 clamp(12px,1.2vw,20px)}
  .panels>button[hidden]{display:none}
  .more-tabs{position:fixed;inset:auto;box-sizing:border-box;margin:0;padding:${px(6)};overflow:hidden auto;overscroll-behavior:contain;
    color:inherit;${CARD};background:${PANEL}}
  .more-tabs::backdrop{background:#04081466}
  .more-tabs .pick{background:none;box-shadow:none}
  .more-tabs .pick>button{justify-content:flex-start;min-width:min(100%,${px(180)});min-height:max(48px,${px(48)});padding:${px(6)} ${px(16)};
    text-align:left;white-space:normal}
  .more-tabs span{min-width:0;overflow-wrap:anywhere}
  .low,.menu{display:none}
  :host(.stuck) .menu{display:grid;place-items:center;flex:none;width:44px;height:44px;margin:0 -6px 0 -5px;border-radius:50%;--mdc-icon-size:24px}
  .menu:active{background:#ffffff18}
  @container (max-width:1240px){.head .chips{flex:none}}
  @container (max-width:1060px){.panels button{flex-direction:column;gap:2px;padding:0 10px;min-width:62px;font-size:12px}}`,
  // What the floors' buttons take: a strip under the plan or on the panel, or a column beside the plan (screen-part.ts)
  ':host{--tools:0px;--column:0px}',
].join('');
