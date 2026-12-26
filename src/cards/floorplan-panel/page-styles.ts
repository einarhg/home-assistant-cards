// The Home Map’s page: the parts every card shares, and the top bar with its tabs.

import {
  SKY, SKY_INK, actionButtonCss, blinkKeyframes, cardCss, chipsCss, headerCss, listCss, pillCss, primaryButtonCss, roundButtonCss,
  screenCss, segmentedCss, sheetCss, dangerCss, toastCss, u,
} from '../../ui/styles.ts';

export const pageCss = [
  // Page
  screenCss('button,select'),
  // Alarm glow, header, chips and the plan area
  `.alarm{position:absolute;inset:0;pointer-events:none;opacity:0;box-shadow:inset 0 0 ${u(18)} ${u(4)} rgba(255,40,40,.9);transition:opacity .4s}`,
  `.root{position:absolute;inset:0;padding:${u(2.2)};display:flex;flex-direction:column;gap:${u(1.8)}}`,
  cardCss({ titles: false }),
  pillCss,
  primaryButtonCss,
  roundButtonCss,
  sheetCss,
  listCss,
  `.warnings{padding:0;color:white;background:rgba(14,20,44,.97);border:1px solid #ffffff30;border-radius:${u(3)};
    width:min(92vw,${u(66)});max-height:80vh;overflow:auto;box-shadow:0 16px 64px #0008}`,
  '.warnings::backdrop{background:#04081499;backdrop-filter:blur(6px)}',
  `.warnings header{display:flex;align-items:center;justify-content:space-between;font-size:max(18px,${u(3.2)});font-weight:500;padding:${u(2)} ${u(2.5)}}`,
  `.warnings .li{width:100%;text-align:left;min-height:44px;font-size:max(15px,${u(2.4)});padding:${u(1.8)} ${u(2.5)}}`,
  '.warnings .li:active{background:#ffffff18}.warnings .li>ha-icon{--mdc-icon-size:1.3em}',
  '.warnings small{display:block;margin-top:.4em;font-size:.85em;line-height:1.4;opacity:.75}',
  dangerCss,
  toastCss,
  blinkKeyframes,
  headerCss,
  chipsCss,
  segmentedCss,
  actionButtonCss,
  // The top bar. The tabs stay in the middle while there is room; the summary gives way first. Where a phone makes text larger, the bar
  // leaves the room to the plan: its clock keeps its size, and its other text grows by a fifth at most (--calm).
  // On a screen higher than 1080 pixels the side panel gets wider with what is in it.
  `:host{--rail-width:calc(clamp(308px,29vw,max(410px,${u(37.9)}))*var(--text,1));--edge:${u(2.2)};--low:0px;--map-accent:${SKY};
    --steady:calc(1/var(--text,1));--calm:calc(min(var(--text,1),1.2)/var(--text,1))}
  .head{container-type:inline-size;flex:none;flex-wrap:nowrap;--u:clamp(4.5px,.7vmin,7px);gap:clamp(8px,1vw,16px)}
  .head .h1{font-size:calc(clamp(38px,6vmin,60px)*var(--steady))}
  .head .h2{font-size:calc(clamp(12px,1.55vmin,16px)*var(--calm));line-height:1.2}
  .head .sum{flex:1 1 0;gap:3px;line-height:1.2}
  .head .sum .s1{font-size:calc(clamp(14px,1.9vmin,20px)*var(--calm))}
  .head .sum .s2{font-size:calc(clamp(13px,1.6vmin,17px)*var(--calm));animation:sfade .7s ease}
  .head button.s1{align-self:start;max-width:100%;text-align:left;white-space:normal;line-height:inherit}
  button.s1 span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
  .head .chips{flex:1 1 0;flex-wrap:nowrap}
  .head .chip{min-height:46px;min-width:46px;padding:0 13px;gap:8px;justify-content:center;font-size:calc(15px*var(--calm))}
  .head .chip ha-icon,.panels ha-icon{--mdc-icon-size:21px}
  .panels{display:flex;flex:none;align-items:center;gap:2px;padding:4px;border-radius:18px;background:rgba(6,15,41,.55);border:1px solid #d8edff1c}
  .panels button{display:flex;align-items:center;justify-content:center;gap:8px;min-width:44px;min-height:46px;
    padding:0 clamp(12px,1.2vw,20px);border-radius:14px;font-size:15px;font-weight:550;color:#d3e4ff}
  .panels button[aria-current]{background:var(--map-accent);color:${SKY_INK}}
  .panels button:hover:not([aria-current]){background:#ffffff18}
  .panels button:focus-visible{outline:2px solid var(--map-accent);outline-offset:2px}
  .low,.menu{display:none}
  :host(.stuck) .menu{display:grid;place-items:center;flex:none;width:44px;height:44px;margin:0 -6px 0 -5px;border-radius:14px;--mdc-icon-size:24px}
  .menu:active{background:#ffffff18}
  @container (max-width:1240px){.head .chips{flex:none}}
  @container (max-width:1060px){.panels button{flex-direction:column;gap:2px;padding:0 10px;min-width:62px;font-size:12px}}`,
  '.chip ha-icon{color:var(--cc,inherit)}',
  '.chip b{font-weight:600}.chip b:empty{display:none}.chip.al:active{scale:.95}',
  // What the floors' buttons take: a strip under the plan or on the panel, or a column beside the plan (screen-part.ts)
  ':host{--tools:0px;--column:0px}',
].join('');
