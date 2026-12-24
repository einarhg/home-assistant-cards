import {
  actionButtonCss, animationsCss, barCss, cardCss, chipsCss, headerCss, pageCss, pillCss, primaryButtonCss, segmentedCss, textCss, u,
} from '../../ui/styles.ts';
import { roamKeyframes, robotMotionCss } from '../../devices/vacuum/drawing.ts';

// The shared house style, then the vacuum panel's own parts. Layout: map left, robot + buttons right;
// below them three cards (settings, dock, maintenance). Narrower screens stack them.
const own = `
  ${roamKeyframes}
  .main{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:${u(2)};align-items:start}
  .main.nomap{grid-template-columns:minmax(0,1fr)}
  .pick{flex:0 1 auto}
  .map{position:relative;display:flex;align-items:center;justify-content:center;height:min(56vh,${u(78)});
    border-radius:${u(2.4)};background:rgba(0,0,0,.22);overflow:hidden;cursor:zoom-in}
  .map img{max-width:100%;max-height:100%;object-fit:contain;display:block}
  .map .none{opacity:.55;font-size:${u(2.4)};display:flex;flex-direction:column;align-items:center;gap:${u(1.2)}}
  .map .none ha-icon{--mdc-icon-size:${u(8)}}
  .side{display:flex;flex-direction:column;gap:${u(1.4)}}

  .hero{display:flex;align-items:center;gap:${u(2.2)}}
  .bot{width:${u(15)};height:${u(15)};flex:none;cursor:pointer}
  ${robotMotionCss}
  .bot.on .gl{animation:pulse 1.6s ease-in-out infinite}
  .hs{flex:1;min-width:0}
  .st{font-size:${u(4.4)};font-weight:600;line-height:1.1;overflow-wrap:anywhere}
  .hs .sub{margin-top:${u(0.6)};white-space:normal}
  .bat{width:${u(12)};height:${u(12)};flex:none}

  .prim{display:flex;flex-wrap:wrap;gap:${u(1.2)}}
  .prim .pb{flex:1 0 0;min-width:min-content}
  .grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${u(1.2)}}
  .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${u(1.2)}}

  .lower{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,.9fr) minmax(0,1fr);gap:${u(2)};align-items:start}
  .set{display:flex;flex-wrap:wrap;align-items:center;gap:${u(1.4)};margin-top:${u(1.2)}}
  .set:first-of-type{margin-top:0}
  .setn{display:flex;align-items:center;gap:${u(1)};min-width:${u(17)};flex:none;font-size:${u(2.1)};opacity:.8}
  .set .seg{flex-basis:${u(40)}}
  .setn ha-icon{--mdc-icon-size:${u(3)}}
  .tg{margin-top:${u(1.6)}}

  .part{display:flex;align-items:center;gap:${u(1.4)};margin-top:${u(1.4)}}
  .part:first-of-type{margin-top:0}
  .part>ha-icon{--mdc-icon-size:${u(3.4)};opacity:.75;flex:none}
  .pi{flex:1;min-width:0}
  .pn{display:flex;justify-content:space-between;gap:${u(1)};font-size:${u(2.1)};font-weight:600}
  .pn small{font-weight:400;opacity:.6;margin-left:${u(0.8)}}
  .pi .bar{margin-top:${u(0.8)}}
  .rs.no{visibility:hidden}
  .note{font-size:${u(1.9)};opacity:.6;margin-top:${u(1.4)}}

  .zoom{position:fixed;top:0;left:0;right:0;bottom:0;z-index:10;background:rgba(4,8,20,.9);display:flex;
    align-items:center;justify-content:center;cursor:zoom-out}
  .zoom img{max-width:96vw;max-height:94vh;object-fit:contain}

  :host([embedded]){--u:7.4px;min-height:0;background:transparent}
  .only{padding:20px;background:#0e142cf2}
  .only .setn{min-width:112px;font-size:14px}
  .only .seg button{height:44px;font-size:13px}
  .only .abtn{min-height:64px;font-size:14px}
  .only .rs{height:44px;min-width:64px}

  @media (max-width:1100px){.lower{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.lower .card:first-child{grid-column:1/-1}}
  @media (max-width:760px),(orientation:portrait){
    .main,.lower{grid-template-columns:minmax(0,1fr)}.lower .card:first-child{grid-column:auto}
    .map{height:min(44vh,${u(90)})}
    .setn{min-width:${u(15)}}
  }
  /* A phone, folded or not: the name leaves room for the robot below it, and what it does starts where the name does */
  @media (max-width:760px){
    .h1.name{font-size:${u(6.4)};line-height:1.05;white-space:normal;overflow-wrap:anywhere}
    .h2{white-space:normal}
    .head .chips{margin-left:0;justify-content:flex-start}
  }
`;

export const styles =
  pageCss() + animationsCss + cardCss() + headerCss + chipsCss + textCss + pillCss + actionButtonCss + primaryButtonCss + segmentedCss + barCss + own;
