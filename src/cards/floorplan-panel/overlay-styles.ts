// What lies over the plan: the box, its head, the tiles of the rooms and what flies. And the button in the side panel that
// opens it.

import { CARD, onlyFor, PANEL, px, SOFT, TYPE, withoutBlur } from '../../ui/styles.ts';

export const overlayCss = `
  .overlay{position:absolute;inset:0;z-index:2;display:none;flex-direction:column;gap:12px;outline:none}
  .overlay.open{display:flex}
  .over-camera .over-head>b{min-width:0;overflow:hidden;text-overflow:ellipsis}
  .camera-feed{flex:1;min-height:0;display:grid;grid-template:100% / 100%;place-items:center;overflow:hidden;background:#000;border-radius:16px}
  .camera-feed>*{width:100%;height:100%;min-height:0;--ha-card-background:#000;--ha-card-border-width:0}
  .overlay.leaving{pointer-events:none}
  .overlay.moving{overflow:visible clip}
  .moving .tiles{overflow:visible}
  .plan{transition:opacity .3s}
  .covered .plan{opacity:.5}
  :is(.covered,.landing) .over{pointer-events:none}
  .covered .over{opacity:0}
  .over-head{flex:none;display:flex;align-items:center;gap:8px;min-height:46px;transition:opacity .2s}
  .over-head>b{font-size:${TYPE.title};font-weight:600;white-space:nowrap}
  .over-head>span{flex:1;min-width:0;margin-left:4px;font-size:${TYPE.small};color:${SOFT};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tiles{flex:1;min-height:0;max-height:760px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(92px,1fr);gap:${px(10)};
    margin:-2px;padding:2px;overflow:auto;scrollbar-width:none}
  .tiles.single{display:flex;flex-direction:column}
  .tiles>*,.others>*{${CARD};transition:background .2s,opacity .2s,border-color .3s}
  .others{flex:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(max(94px,10ch),1fr));grid-auto-rows:4.6em;gap:inherit;font-size:${TYPE.small}}
  .tiles>.others{background:none;box-shadow:none;border:0;border-radius:0;-webkit-backdrop-filter:none;backdrop-filter:none}
  ${withoutBlur(`.tiles>:not(.others),.others>*{background:${PANEL}ed}`)}
  .sky{position:absolute;inset:0;z-index:30;overflow:hidden;pointer-events:none}
  .side .btn.wide{padding:0 ${px(12)}}
  .side .btn.wide[aria-expanded]{flex:1;min-width:0}
  .btn.wide>span:not([aria-hidden]){flex:1;min-width:0}
  .btn.wide b{display:block;font-size:${TYPE.words};font-weight:600;line-height:1.25}
  .btn.wide small{overflow-wrap:anywhere}
  ${onlyFor(':host(.isport)', `
    .side .btn.wide>ha-icon{display:none}
    .side .btn.wide:not([aria-expanded]){max-width:36%}
    .btn.wide b{overflow-wrap:anywhere}
    .btn.wide small{white-space:normal}
    .overlay{gap:8px}
    .over-head{min-height:44px;flex-wrap:wrap;gap:6px}
    .over-head>b{flex:1}
    .over-head>span{display:none}
    .over-head .btn:not(.round){padding:0 12px;font-size:13px}
    .over-head .btn:not(.round) ha-icon{display:none}
    .tiles{gap:8px;grid-auto-rows:minmax(100px,1fr)}`)}
  ${onlyFor(':host(.stacked.narrow)', '.over-head{flex-wrap:wrap}\n.over-head>span{display:none}')}
  ${onlyFor(':host(:is(.isport,.stacked.narrow))', '.tiles{font-size:16px;grid-template-columns:repeat(auto-fit,minmax(max(40%,min(100%,17ch)),1fr))}')}
  /* A large screen at 400%: a name beside its value needs the whole row. */
  @media(max-width:325px){
    :host(.compact) .tiles,:host(:is(.isport,.stacked.narrow)) .tiles{grid-template-columns:minmax(0,1fr)}
    :host(.compact) .over-head{flex-wrap:wrap}
    :host(.compact) .over-head>span{display:none}
  }
  ${onlyFor(':host(.medium:not(.stacked))', `
    .side .btn.wide{padding:0 9px;gap:9px}
    .side .btn.wide[aria-expanded]>ha-icon{display:none}
    .side .btn.wide b{font-size:14px}
    .side .btn.wide small{font-size:12px}
    .side .btn.wide:not([aria-expanded]){flex-direction:column;justify-content:center;gap:1px;text-align:center}
    .side .btn.wide:not([aria-expanded]) b{font-size:12px}`)}
  @media(prefers-reduced-motion:reduce){.plan,.tiles>*{transition:none}}
`;
