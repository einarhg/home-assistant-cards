// What lies over the plan: the box, its head, the tiles of the rooms and what flies. And the button in the side panel that
// opens it.

import { BUTTON, CONTROL, EDGE, FROST, GLASS, onlyFor, PANEL, PICKED, SOFT, withoutBlur } from '../../ui/styles.ts';

/** On the head's buttons: they stand on the plan itself. */
const SOLID = `linear-gradient(${CONTROL},${CONTROL}),${PANEL}e6`;

export const overlayCss = `
  .overlay{position:absolute;inset:0;z-index:2;display:none;flex-direction:column;gap:12px;outline:none}
  .overlay.open{display:flex}
  .overlay.leaving{pointer-events:none}
  .overlay.moving{overflow:visible clip}
  .moving .tiles{overflow:visible}
  .plan{transition:opacity .3s}
  .covered .plan{opacity:.5}
  :is(.covered,.landing) .over{pointer-events:none}
  .covered .over{opacity:0}
  .over-head{flex:none;display:flex;align-items:center;gap:8px;min-height:46px;transition:opacity .2s}
  .over-head>b{font-size:20px;font-weight:600;white-space:nowrap}
  .over-head>span{flex:1;min-width:0;margin-left:4px;font-size:14px;color:${SOFT};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .over-head .pill{height:44px;padding:0 16px;border-radius:14px;font-size:14px;background:${SOLID}}
  .over-head .pill ha-icon{--mdc-icon-size:19px}
  .overlay .x{background:${SOLID}}
  .tiles{flex:1;min-height:0;max-height:760px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(92px,1fr);gap:10px;
    margin:-2px;padding:2px;overflow:auto;scrollbar-width:none}
  .tiles.single{display:flex;flex-direction:column}
  .tiles>*,.others>*{background:${PANEL}b3;${FROST};border:1px solid ${EDGE};border-radius:20px;
    transition:background .2s,opacity .2s,border-color .3s}
  .others{flex:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(max(94px,10ch),1fr));grid-auto-rows:4.6em;gap:inherit;font-size:14px}
  .tiles>.others{background:none;border:0;border-radius:0;-webkit-backdrop-filter:none;backdrop-filter:none}
  ${withoutBlur(`.tiles>:not(.others),.others>*{background:${PANEL}ed}`)}
  .sky{position:absolute;inset:0;z-index:30;overflow:hidden;pointer-events:none}
  .over-btn{display:flex;align-items:center;gap:14px;min-height:60px;padding:0 16px;border-radius:16px;text-align:left;--tile:${GLASS};
    ${BUTTON};transition:background .3s,border-color .3s,scale .12s}
  .over-btn:active{scale:.97}
  .over-btn[aria-expanded]{flex:1;min-width:0}
  .over-btn[aria-expanded=true]{${PICKED};border-color:transparent}
  .over-btn>span:not([aria-hidden]){flex:1;min-width:0}
  .over-btn b{font-size:15px;font-weight:600;white-space:nowrap}
  .over-btn span b{display:block;font-size:16px;line-height:1.25;white-space:normal}
  .over-btn small{display:block;font-size:13px;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .over-btn>ha-icon{flex:none;--mdc-icon-size:22px;opacity:.8}
  .over-btn:not([aria-expanded]){gap:8px;padding:0 18px}
  ${onlyFor(':host(:is(.isport,.stacked))', '.over-btn{min-height:52px;padding:0 14px}')}
  ${onlyFor(':host(.isport)', `
    .over-btn[aria-expanded]{gap:10px}
    .over-btn>ha-icon{display:none}
    .over-btn:not([aria-expanded]){max-width:36%;padding:0 12px}
    .over-btn b{overflow-wrap:anywhere}
    .over-btn small{white-space:normal}
    .overlay{gap:8px}
    .over-head{min-height:44px;flex-wrap:wrap;gap:6px}
    .over-head>b{font-size:17px;flex:1}
    .over-head>span{display:none}
    .over-head .pill{padding:0 12px;font-size:13px}
    .over-head .pill ha-icon{display:none}
    .tiles{gap:8px;grid-auto-rows:minmax(100px,1fr)}
    .tiles>*{border-radius:18px}`)}
  ${onlyFor(':host(.stacked.narrow)', '.over-head{flex-wrap:wrap}\n.over-head>span{display:none}')}
  ${onlyFor(':host(:is(.isport,.stacked.narrow))', '.tiles{font-size:16px;grid-template-columns:repeat(auto-fit,minmax(max(40%,min(100%,17ch)),1fr))}')}
  ${onlyFor(':host(.medium:not(.stacked))', `
    .over-btn{min-height:54px;padding:0 10px;gap:10px;border-radius:14px}
    .over-btn[aria-expanded]>ha-icon{display:none}
    .over-btn span b{font-size:14px}
    .over-btn small{font-size:12px}
    .over-btn:not([aria-expanded]){flex-direction:column;justify-content:center;gap:1px;padding:0 9px;text-align:center}
    .over-btn:not([aria-expanded]) b{font-size:12px}`)}
  @media(prefers-reduced-motion:reduce){.plan,.tiles>*{transition:none}}
`;
