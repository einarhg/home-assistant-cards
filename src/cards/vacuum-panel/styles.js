import { actionButtonCss, animationsCss, cardCss, headerCss, pageCss, segmentedCss, u } from '../../shared/styles.js';

// Layout: map left, robot + buttons right; below them three cards (settings, dock, maintenance).
// Narrower screens stack them.
const own = `
  @keyframes roam{0%,100%{transform:translate(0,0)}25%{transform:translate(4px,-2px)}50%{transform:translate(0,-4px)}75%{transform:translate(-4px,-2px)}}
  .main{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:${u(2.4)};align-items:start}
  .map{position:relative;display:flex;align-items:center;justify-content:center;height:min(56vh,${u(78)});border-radius:${u(2.4)};background:rgba(0,0,0,.28);overflow:hidden;cursor:zoom-in}
  .map img{max-width:100%;max-height:100%;object-fit:contain;display:block}
  .map .none{opacity:.6;font-size:${u(3.4)};display:flex;flex-direction:column;align-items:center;gap:${u(1.4)}}
  .map .none ha-icon{--mdc-icon-size:${u(12)}}
  .side{display:flex;flex-direction:column;gap:${u(2.4)}}

  .hero{display:flex;align-items:center;gap:${u(2.6)}}
  .bot{width:${u(22)};height:${u(22)};flex:none;cursor:pointer}
  .bot .b{transform-box:view-box;transform-origin:32px 32px}
  .bot.on .b{animation:roam 4s ease-in-out infinite}
  .bot.on .br{animation:spin .6s linear infinite;transform-box:view-box;transform-origin:32px 32px}
  .bot.on .gl{animation:pulse 1.6s ease-in-out infinite}
  .hs{flex:1;min-width:0}
  .st{font-size:${u(6.4)};font-weight:300;line-height:1.1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .sm{font-size:${u(3.1)};opacity:.75;margin-top:${u(0.8)}}
  .bat{width:${u(17)};height:${u(17)};flex:none}

  .prim{display:flex;gap:${u(1.6)}}
  .pb{flex:1;display:flex;align-items:center;justify-content:center;gap:${u(1.4)};min-height:${u(15)};border-radius:${u(3.4)};font-size:${u(3.8)};font-weight:700;transition:transform .12s,filter .2s}
  .pb ha-icon{--mdc-icon-size:${u(6.4)}}
  .pb:active{transform:scale(.96);filter:brightness(1.2)}
  .pb.go{background:#16a34a;box-shadow:0 0 ${u(3)} rgba(34,197,94,.45)}
  .pb.home{background:#7c3aed;box-shadow:0 0 ${u(3)} rgba(124,58,237,.5)}
  .pb.pause{background:#d97706}
  .pb.res{background:#16a34a}
  .grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${u(1.4)}}
  .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${u(1.4)}}

  .lower{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,.9fr) minmax(0,1fr);gap:${u(2.4)};align-items:start}
  .set{display:flex;align-items:center;gap:${u(1.6)};margin-top:${u(1.4)}}
  .set:first-of-type{margin-top:0}
  .sl{display:flex;align-items:center;gap:${u(1)};width:${u(22)};flex:none;font-size:${u(3.1)};opacity:.85}
  .sl ha-icon{--mdc-icon-size:${u(4.4)}}
  .tg{margin-top:${u(1.8)}}

  .part{display:flex;align-items:center;gap:${u(1.6)};margin-top:${u(1.6)}}
  .part:first-of-type{margin-top:0}
  .part>ha-icon{--mdc-icon-size:${u(5)};opacity:.8;flex:none}
  .pi{flex:1;min-width:0}
  .pn{display:flex;justify-content:space-between;font-size:${u(3.1)};font-weight:600}
  .pn small{font-weight:400;opacity:.65;margin-left:${u(1)}}
  .bar{height:${u(1.5)};border-radius:${u(1)};background:rgba(255,255,255,.16);margin-top:${u(0.9)};overflow:hidden}
  .bar i{display:block;height:100%;border-radius:${u(1)}}
  .rs{flex:none;padding:${u(1.5)} ${u(2.4)};border-radius:${u(5)};background:rgba(255,255,255,.12);font-size:${u(2.7)};font-weight:600;transition:background .2s}
  .rs.arm{background:#e5484d}
  .rs.no{visibility:hidden}
  .note{font-size:${u(2.7)};opacity:.6;margin-top:${u(1.6)}}

  .zoom{position:fixed;top:0;left:0;right:0;bottom:0;z-index:10;background:rgba(0,0,0,.9);display:flex;align-items:center;justify-content:center;cursor:zoom-out}
  .zoom img{max-width:96vw;max-height:94vh;object-fit:contain}

  @media (max-width:1100px){.lower{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.lower .card:first-child{grid-column:1/-1}}
  @media (max-width:760px),(orientation:portrait){
    .main,.lower{grid-template-columns:minmax(0,1fr)}.lower .card:first-child{grid-column:auto}
    .map{height:min(44vh,${u(90)})}
    .sl{width:${u(20)}}
  }
`;

export const styles = pageCss + animationsCss + cardCss + headerCss + actionButtonCss + segmentedCss + own;
