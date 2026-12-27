import { actionButtonCss, barCss, cardCss, pageCss, PANEL, pillCss, segmentedCss, SOFT, u } from '../../ui/styles.ts';

// The shared house style, then the robot's own parts, in the size of a popup.
export const styles = pageCss({ portraitAt: null }) + cardCss() + pillCss + actionButtonCss + segmentedCss + barCss + `
  :host{--u:7.4px;min-height:0;background:transparent}
  .card{padding:20px;background:${PANEL}}
  .grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${u(1.2)}}
  .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${u(1.2)}}
  .tg{margin-top:${u(1.6)}}
  .note{font-size:${u(1.9)};color:${SOFT};margin-top:${u(1.4)}}
  .card .abtn{min-height:64px;font-size:14px}

  .set{display:flex;flex-wrap:wrap;align-items:center;gap:${u(1.4)};margin-top:${u(1.2)}}
  .set:first-of-type{margin-top:0}
  .setn{display:flex;align-items:center;gap:${u(1)};min-width:112px;flex:none;font-size:14px;color:${SOFT}}
  .setn ha-icon{--mdc-icon-size:${u(3)}}
  .set .seg{flex-basis:${u(40)}}
  .seg button{height:44px;font-size:13px}

  .part{display:flex;align-items:center;gap:${u(1.4)};margin-top:${u(1.4)}}
  .part:first-of-type{margin-top:0}
  .part>ha-icon{--mdc-icon-size:${u(3.4)};opacity:.75;flex:none}
  .pi{flex:1;min-width:0}
  .pn{display:flex;justify-content:space-between;gap:${u(1)};font-size:${u(2.1)};font-weight:600}
  .pn small{font-weight:400;color:${SOFT};margin-left:${u(0.8)}}
  .pi .bar{margin-top:${u(0.8)}}
  .part .rs{height:44px;min-width:64px}
  .rs.no{visibility:hidden}
`;
