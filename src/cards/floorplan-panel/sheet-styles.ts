// A room’s sheet, the banner for danger and the popup with a part of a robot's page.

import { openBarCss } from '../../features/covers/open-bar.ts';
import { adjustCss } from '../../features/lights/adjust.ts';
import { roomLightsCss } from '../../features/lights/room.ts';
import { BOTTOM_EDGE, CORNER, EDGE, HEAT, INSET, px, SKY, SOFT, TYPE, u } from '../../ui/styles.ts';

export const roomSheetCss = [
  `.sheet{position:absolute;z-index:5;top:var(--map-top);right:var(--edge);bottom:var(--edge);
    width:var(--rail-width);display:flex;flex-direction:column;overflow:hidden;
    transform:translateX(110%);transition:transform .26s ease,opacity .22s;opacity:0;pointer-events:none}
  :host(:not(.compact,.isport,.stacked)) #rail.behind{visibility:hidden}
  :host(:is(.isport,.stacked)) .sheet{top:auto;left:var(--edge);width:auto;max-height:66%;transform:translateY(110%)}
  :host(:is(.isport,.stacked)) .main{translate:0 var(--lift,0);transition:translate .26s ease}
  .sheet.open,:host(:is(.isport,.stacked)) .sheet.open{transform:none;opacity:1;pointer-events:auto}
  .sh-head{display:flex;align-items:center;gap:${px(8)};padding:${INSET};padding-bottom:${px(12)};flex-shrink:0}
  .sh-head .ttl{flex:1;display:block;min-width:0;min-height:0;margin:0;font-size:${TYPE.title};line-height:1.15;overflow-wrap:anywhere}
  .sh-head .ttl>span:first-child{display:inline}
  .sh-head .sub{margin-top:${px(3)};font-size:${TYPE.small};font-weight:400;color:${SOFT}}
  .sh-body{flex:1;overflow-y:auto;padding:0 ${INSET} ${INSET};scroll-padding-bottom:${INSET};display:flex;flex-direction:column;gap:${px(12)};
    scrollbar-width:none;overscroll-behavior:contain}
  .sh-body::-webkit-scrollbar{display:none}
  .sh-body>*{flex-shrink:0}
  .sh-body>.btn{width:100%}
  @media(prefers-reduced-motion:reduce){.sheet,.main{transition:none!important}}`,
  // What belongs together is between two lines
  `.sec{padding-top:${px(12)};border-top:1px solid ${EDGE}}
  .sec+:not(.sec,.btn){padding-top:${px(12)};border-top:1px solid ${EDGE}}
  .sec .h{display:flex;align-items:center;gap:${px(4)};margin-bottom:${px(6)};font-size:${TYPE.small};color:${SOFT};--mdc-icon-size:${px(16)}}
  .sec[data-shortcut]{cursor:pointer}.sec button.h{color:${SKY}}
  .sec .pick{margin-top:${px(12)}}`,
  `.clim{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:${px(4)}}
  .clim .big{font-size:${TYPE.number};font-weight:300;line-height:1;font-variant-numeric:tabular-nums}
  .clim .big small{font-size:${TYPE.words};color:${SOFT}}
  .clim .st{display:flex;align-items:center;gap:${px(6)};margin-top:${px(4)};font-size:${TYPE.small};color:${SOFT};--mdc-icon-size:${px(18)}}
  .clim.heat .st{color:${HEAT}}.clim.cool .st{color:${SKY}}
  .clim.heat .st ha-icon{animation:warmi 7s ease-in-out infinite}
  @keyframes warmi{0%,100%{opacity:.45}50%{opacity:1}}
  .tgt{display:flex;align-items:center;gap:${px(2)}}
  .tgt .val{min-width:${px(58)};text-align:center;white-space:nowrap;font-size:${TYPE.title};font-variant-numeric:tabular-nums}`,
  roomLightsCss, adjustCss,
  // The light on the plan is what it sets, so it lies over the side panel, or at the bottom where that is below the plan.
  `:host(:not(.compact,.isport,.stacked)) .adjust{width:clamp(340px,var(--rail-width),440px);margin-right:var(--edge)}
  :host(:is(.isport,.stacked)) .adjust{margin-bottom:calc(8px + ${BOTTOM_EDGE})}`,
  `.kv{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:${px(8)};min-height:${px(44)};font-size:${TYPE.words}}
  .kv+.kv{margin-top:${px(6)}}
  .kv .k{display:flex;align-items:center;gap:${px(10)};min-width:0;overflow-wrap:anywhere}
  .kv .k ha-icon{flex:none;--mdc-icon-size:${px(20)};color:${SOFT}}
  .kv:has([data-act=svc]){flex-wrap:nowrap}.kv [data-act=svc]{min-width:${px(44)};padding:0}
  .facts{margin:${px(4)} 0 ${px(8)};font-size:${TYPE.small};line-height:1.4;color:${SOFT};overflow-wrap:anywhere}
  .each summary{min-height:${px(44)};display:flex;align-items:center;cursor:pointer;color:${SKY};font-size:${TYPE.words}}`,
  // A name, and a bar for how far each is open. The bars get what the name leaves, or go below it, so it never breaks inside a word for them.
  '.kv .k:has(.how-open),.how-open,.minis{flex:1}',
  `.how-open{min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:${px(6)} ${px(8)}}.minis{display:flex;gap:${px(8)}}`,
  openBarCss,
  `.danger.banner{inset:${u(15)} auto auto 50%;transform:translateX(-50%);padding:${u(1.6)} ${u(3)};
    border-radius:${px(12)};font-size:${TYPE.title};display:none;flex-direction:row;gap:${px(10)};animation:none}`,
  `.banner ha-icon{--mdc-icon-size:${px(26)}}.banner b{font-size:inherit}`,
  ':host(.alarmon) .alarm{opacity:1;animation:blink 1.2s infinite}',
  ':host(.alarmon) .banner{display:flex}',
  `.wpop{position:absolute;z-index:8;display:none}`,
  '.wpop.open{display:flex}',
  // The button to close is in the corner of what the popup shows, which leaves --close for it beside its title.
  '.wcol{position:relative;display:flex;width:min(100%,480px);max-height:100%}',
  '.wcol>.x{position:absolute;z-index:1;top:8px;right:8px}',
  `.wbox{--close:44px;width:100%;overflow-y:auto;scrollbar-width:none;border-radius:${CORNER}}`,
  '.wbox::-webkit-scrollbar{display:none}',
].join('');
