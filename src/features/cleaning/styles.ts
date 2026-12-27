import { buttonCss } from '../../ui/button.ts';
import { selectorCss } from '../../ui/selector.ts';
import { barCss, cardCss, pageCss, PANEL, px, SOFT, TYPE } from '../../ui/styles.ts';

// The shared parts, then the robot's own, in the size of a popup.
export const styles = pageCss({ portraitAt: null }) + cardCss + buttonCss + selectorCss + barCss + `
  :host{min-height:0;background:transparent}
  .card{background:${PANEL}}
  .grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${px(8)}}
  .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${px(8)}}
  .tg{margin-top:${px(12)}}
  .note{font-size:${TYPE.small};color:${SOFT};margin-top:${px(10)}}

  .set{display:flex;flex-wrap:wrap;align-items:center;gap:${px(10)};margin-top:${px(8)}}
  .set:first-of-type{margin-top:0}
  .setn{display:flex;align-items:center;gap:${px(8)};min-width:${px(112)};flex:none;font-size:${TYPE.words};--mdc-icon-size:${px(20)}}
  .setn ha-icon{color:${SOFT}}
  .set .pick{flex:1 1 ${px(296)}}

  .part{display:flex;align-items:center;gap:${px(12)};margin-top:${px(10)}}
  .part:first-of-type{margin-top:0}
  .part>ha-icon{--mdc-icon-size:${px(24)};color:${SOFT};flex:none}
  .pi{flex:1;min-width:0}
  .pn{display:flex;justify-content:space-between;gap:${px(8)};font-size:${TYPE.words};font-weight:600}
  .pn small{font-size:${TYPE.small};font-weight:400;color:${SOFT};margin-left:${px(6)}}
  .pi .bar{margin-top:${px(6)}}
  .part .rs{min-width:${px(68)}}
  .rs.no{visibility:hidden}
`;
