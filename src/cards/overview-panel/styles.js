import {
  actionButtonCss, animationsCss, barCss, cardCss, chipsCss, headerCss, labelCss, listCss, pageCss, pillCss, portraitUnitCss, primaryButtonCss,
  roundButtonCss, selectCss, sliderCss, smokeCss, textCss, toastCss, toneCss, u,
} from '../../shared/styles.js';
import { musicCss } from '../../shared/music.js';
import { roamKeyframes, robotMotionCss } from '../../shared/vacuum.js';

// The shared house style, then the overview's own parts. Layout: header, then two columns (climate,
// rooms, laundry + security, history | actions, vacuum, music, weather, health). Narrow and portrait
// screens get one column in a set order.

const keyframes = `
  ${roamKeyframes}
  @keyframes thpulse{0%{opacity:.12}10%{opacity:.133}20%{opacity:.168}30%{opacity:.212}40%{opacity:.247}50%{opacity:.26}60%{opacity:.247}70%{opacity:.212}80%{opacity:.168}90%{opacity:.133}100%{opacity:.12}}
  ${musicCss.eqKeyframes}
`;

const layout = `
  .cols{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:${u(2)};align-items:start}
  .col,.pair{display:flex;flex-direction:column;gap:${u(2)};min-width:0}
  .pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start}
  .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${u(1.2)}}
  .sum{cursor:pointer}
  .big{font-size:${u(3.4)};font-weight:600;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .vt{flex:1;min-width:0;cursor:pointer}
  .vt .sub{margin-top:${u(0.5)}}
`;

// Climate dials and room tiles.
const climateRooms = `
  .dials{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${u(1.2)}}
  .dc{display:flex;flex-direction:column;align-items:center;padding:${u(1.4)} ${u(0.6)};border-radius:${u(2.6)};background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07)}
  .dc.off{opacity:.55}
  .dn{font-size:${u(2.2)};font-weight:600;cursor:pointer}
  .dial{width:100%;max-width:${u(32)};margin-top:${u(0.4)}}
  .dial svg{display:block;width:100%;height:auto;overflow:visible}
  .hit{cursor:grab;touch-action:none}
  .dc.drag .hit{cursor:grabbing}
  .dctl{display:flex;gap:${u(2.4)};margin-top:${u(0.4)}}
  .halo{animation:thpulse 8s linear infinite}

  .rooms{display:grid;grid-template-columns:repeat(auto-fit,minmax(${u(24)},1fr));gap:${u(1.2)}}
  .rt{position:relative;cursor:pointer;text-align:center;padding:${u(1.6)} ${u(1)};border-radius:${u(2.6)};background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);transition:background .4s,border-color .4s,scale .12s}
  .rt.on{background:linear-gradient(180deg,color-mix(in srgb,var(--g) 22%,transparent),color-mix(in srgb,var(--g) 5%,transparent));border-color:color-mix(in srgb,var(--g) 38%,transparent)}
  .rt:active{scale:.96}
  .rt .ic{position:absolute;top:${u(1.2)};left:${u(1.4)};opacity:.5}
  .rt .ic ha-icon{--mdc-icon-size:${u(3)}}
  .bulb{width:${u(9)};height:${u(9)};display:block;margin:${u(0.4)} auto 0}
  .rn{font-size:${u(2.2)};font-weight:600;margin-top:${u(0.6)}}
  .rm{display:flex;justify-content:center;flex-wrap:wrap;gap:${u(0.4)} ${u(1.4)};font-size:${u(1.8)};opacity:.65;margin-top:${u(0.3)};font-variant-numeric:tabular-nums}
`;

// Vacuum and music.
const vacuumMusic = `
  .vac{display:flex;align-items:center;gap:${u(1.8)}}
  .bot{width:${u(12)};height:${u(12)};flex:none;cursor:pointer}
  ${robotMotionCss}
  .vac .pb{flex:none}

  .mus{position:relative;overflow:hidden}
  .artbg{position:absolute;top:-10%;left:-10%;right:-10%;bottom:-10%;background-size:cover;background-position:center;filter:blur(${u(5)}) brightness(.4);opacity:.9}
  .mrow{position:relative;display:flex;align-items:center;gap:${u(1.8)}}
  .art{width:${u(12)};height:${u(12)};flex:none;border-radius:${u(1.8)};overflow:hidden;background:rgba(255,255,255,.08);display:flex;align-items:center;justify-content:center;cursor:pointer}
  ${musicCss.art}.art ha-icon{--mdc-icon-size:${u(5)};opacity:.5}
  .eq{display:inline-flex;align-items:flex-end;gap:2px;height:${u(2.4)}}${musicCss.eqBars}
  ${musicCss.icons}${musicCss.controls}
  .mctl{position:relative;gap:${u(1)};margin-top:${u(1.8)}}
  .mctl .rb.big{width:${u(9)};height:${u(9)}}
  .vol{flex:1;min-width:${u(16)};gap:${u(0.6)}}
  .libb .mi{width:1.25em;height:1.25em}
`;

// Laundry, security, weather, health, chart.
const sections = `
  .wtop{display:flex;align-items:center;gap:${u(2)}}
  .wm{width:${u(18)};height:auto;flex:none}
  .drum.on{animation:spin 2.4s linear infinite;transform-origin:50px 72px;transform-box:view-box}
  .wbar{margin-top:${u(1.2)}}
  .ban{display:flex;align-items:center;gap:${u(1.4)};margin-top:${u(1.6)};padding:${u(1.4)} ${u(1.8)};border-radius:${u(2.6)};border:1px solid;font-size:${u(2)}}
  ${toneCss('.ban')}
  .ban ha-icon{flex:none}
  .ban div{flex:1;min-width:0}.ban b{display:block;font-size:${u(2.2)}}
  .note{display:block;font-size:${u(1.8)};opacity:.6;margin-top:${u(1.2)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .wctl{display:flex;justify-content:space-between;gap:${u(1)};margin-top:${u(1.2)}}
  .wctl .rb{width:${u(9)};height:${u(9)}}

  .lockb{display:flex;align-items:center;gap:${u(1.8)};width:100%;padding:${u(1.8)} ${u(2)};border-radius:${u(2.6)};border:1px solid;text-align:left;transition:scale .12s}
  ${toneCss('.lockb')}
  .lockb:active{scale:.97}
  .lockb ha-icon{--mdc-icon-size:${u(5.4)}}
  .lockb b{display:block;font-size:${u(2.8)};font-weight:600}.lockb span{font-size:${u(1.9)};opacity:.75}
  .st{display:flex;align-items:center;gap:${u(1.2)};padding:${u(1.4)} ${u(1.6)};border-radius:${u(2.4)};background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);cursor:pointer;font-size:${u(1.9)}}
  ${toneCss('.st')}
  .st b{display:block;font-size:${u(2.3)}}
  .cur{display:flex;align-items:center;gap:${u(1.2)};margin-top:${u(1.2)};font-size:${u(2.2)}}
  .cur .cn{flex:1;min-width:0}.cur .cn small{display:block;opacity:.6;font-size:${u(1.8)}}

  .wnow{display:flex;align-items:center;gap:${u(1.8)};cursor:pointer}
  .wnow>ha-icon{--mdc-icon-size:${u(8)}}
  .wnow b{font-size:${u(6)};font-weight:300;line-height:1}
  .wnow span{display:block;font-size:${u(2.2)};font-weight:600}
  .wnow small{display:block;font-size:${u(1.9)};opacity:.65;margin-top:${u(0.3)}}
  .fc{display:flex;justify-content:space-between;gap:${u(0.8)};margin-top:${u(1.8)}}
  .fd{flex:1;display:flex;flex-direction:column;align-items:center;gap:${u(0.5)};padding:${u(1)} 0;border-radius:${u(2.2)};background:rgba(255,255,255,.05);font-size:${u(1.9)}}
  .fd ha-icon{--mdc-icon-size:${u(3.6)}}
  .fd b{font-size:${u(2.2)};font-weight:600}.fd i{font-style:normal;opacity:.6}

  .li b{font-weight:700}

  .chart{position:relative;height:${u(36)};margin-left:${u(6)}}
  .chart svg{position:absolute;top:0;left:0;width:100%;height:100%;overflow:visible}
  .yl{position:absolute;left:${u(-6)};transform:translateY(-50%);font-size:${u(1.8)};opacity:.55;width:${u(5)};text-align:right}
  .xl{display:flex;justify-content:space-between;margin:${u(0.8)} 0 0 ${u(6)};font-size:${u(1.8)};opacity:.55}
  .leg{display:flex;flex-wrap:wrap;gap:${u(0.8)} ${u(2.2)};margin-top:${u(1.6)};font-size:${u(2)}}
  .leg span{display:flex;align-items:center;gap:${u(0.8)}}.leg i{width:${u(1.8)};height:${u(1.8)};border-radius:50%;display:block}
  .msg{opacity:.6;font-size:${u(2.2)};text-align:center;padding:${u(6)} 0}

  @media (max-width:1250px){.pair{grid-template-columns:minmax(0,1fr)}}
  @media (max-width:980px),(orientation:portrait){
    ${portraitUnitCss}
    .cols{display:flex;flex-direction:column;align-items:stretch}.col,.pair{display:contents}
    #s-climate{order:1}#s-actions{order:2}#s-rooms{order:3}#s-vacuum{order:4}#s-music{order:5}#s-laundry{order:6}#s-security{order:7}#s-weather{order:8}#s-health{order:9}#s-history{order:10}
    .hsep,.sum{display:none}.head .chips{justify-content:flex-start;margin-left:0}
  }
  @media (max-width:640px){.dials{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;

export const styles =
  pageCss({ maxWidth: 1600, controls: 'button,select', portraitAt: null }) +
  animationsCss +
  keyframes +
  cardCss() +
  headerCss +
  chipsCss +
  labelCss +
  textCss +
  pillCss +
  roundButtonCss +
  actionButtonCss +
  primaryButtonCss +
  sliderCss +
  barCss +
  selectCss +
  listCss +
  smokeCss +
  toastCss +
  layout +
  climateRooms +
  vacuumMusic +
  sections;
