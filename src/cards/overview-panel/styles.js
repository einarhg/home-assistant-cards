import { actionButtonCss, cardCss, chipsCss, pageCss, portraitUnitCss, spinKeyframes, toastCss, u } from '../../shared/styles.js';
import { musicCss } from '../../shared/music.js';
import { roamKeyframes, robotMotionCss } from '../../shared/vacuum.js';

// Layout: header, then two columns (climate, rooms, laundry + security, history | actions,
// vacuum, music, weather, health). Narrow and portrait screens get one column in a set order.

const keyframes = `
  ${spinKeyframes}
  ${roamKeyframes}
  @keyframes thpulse{0%{opacity:.12}10%{opacity:.133}20%{opacity:.168}30%{opacity:.212}40%{opacity:.247}50%{opacity:.26}60%{opacity:.247}70%{opacity:.212}80%{opacity:.168}90%{opacity:.133}100%{opacity:.12}}
  ${musicCss.eqKeyframes}
  @keyframes blink{0%,100%{opacity:1}50%{opacity:.6}}
`;

// Title links, smoke alert, header (greeting, clock, weather).
const head = `
  .ttl .lnk{padding:${u(1)} ${u(2.2)};border-radius:${u(5)};background:rgba(255,255,255,.12);font-size:${u(2.8)};font-weight:600}
  .smoke{display:flex;align-items:center;justify-content:center;gap:${u(2)};padding:${u(3)};border-radius:${u(3.4)};background:rgba(220,30,30,.92);font-size:${u(6)};font-weight:700;animation:blink 1s ease-in-out infinite}
  .smoke ha-icon{--mdc-icon-size:${u(10)}}
  .head{display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:${u(2)}}
  .greet{font-size:${u(3.6)};opacity:.85}
  .clk{font-size:${u(15)};font-weight:200;letter-spacing:${u(-0.5)};line-height:1;text-shadow:0 ${u(0.4)} ${u(2)} rgba(0,0,0,.4)}
  .dt{font-size:${u(3.3)};opacity:.8;margin-top:${u(0.8)}}
  .hr{display:flex;flex-direction:column;align-items:flex-end;gap:${u(1.6)}}
  .wxn{display:flex;align-items:center;gap:${u(1.6)};cursor:pointer}
  .wxn ha-icon{--mdc-icon-size:${u(11)}}
  .wxn b{display:block;font-size:${u(9)};font-weight:200;line-height:1}
  .wxn span{font-size:${u(3)};opacity:.8}
`;

// Tappable chips, columns, round buttons.
const layout = `
  .chip[data-a]{cursor:pointer}.chip[data-a]:active{transform:scale(.95)}
  .chip.arm{background:rgba(229,72,77,.6);border-color:rgba(255,140,140,.8)}
  .cols{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:${u(2.4)};align-items:start}
  .col,.pair{display:flex;flex-direction:column;gap:${u(2.4)};min-width:0}
  .pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start}
  .rb{width:${u(10)};height:${u(10)};border-radius:50%;background:rgba(255,255,255,.14);display:flex;align-items:center;justify-content:center;flex:none;font-size:${u(5)};line-height:1;transition:transform .12s,background .2s}
  .rb:active{transform:scale(.9);background:rgba(255,255,255,.3)}
  .rb.dis{opacity:.35;pointer-events:none}
`;

const sections = `
  .abtn.arm{background:rgba(229,72,77,.55);border-color:rgba(255,140,140,.8)}
  .abtn.run{background:rgba(80,200,255,.24);border-color:rgba(120,215,255,.7)}
  .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${u(1.4)}}
  .grid4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${u(1.4)}}

  .dials{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${u(1.6)}}
  .dc{display:flex;flex-direction:column;align-items:center;padding:${u(1.4)} ${u(0.6)} ${u(1.6)};border-radius:${u(3)};background:rgba(255,255,255,.05)}
  .dc.off{opacity:.55}
  .dn{font-size:${u(3.2)};font-weight:600;cursor:pointer}
  .dial{width:100%;max-width:${u(36)};margin-top:${u(0.4)}}
  .dial svg{display:block;width:100%;height:auto;overflow:visible}
  .hit{cursor:grab;touch-action:none}
  .dc.drag .hit{cursor:grabbing}
  .dctl{display:flex;gap:${u(3)};margin-top:${u(0.4)}}
  .halo{animation:thpulse 8s linear infinite}

  .rooms{display:grid;grid-template-columns:repeat(auto-fit,minmax(${u(26)},1fr));gap:${u(1.4)}}
  .rt{position:relative;cursor:pointer;text-align:center;padding:${u(1.8)} ${u(1)};border-radius:${u(3)};background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);transition:transform .12s,background .25s}
  .rt.on{background:linear-gradient(180deg,color-mix(in srgb,var(--g) 30%,transparent),color-mix(in srgb,var(--g) 6%,transparent));border-color:color-mix(in srgb,var(--g) 55%,transparent);box-shadow:0 0 ${u(3)} color-mix(in srgb,var(--g) 25%,transparent)}
  .rt:active{transform:scale(.96)}
  .rt .ic{position:absolute;top:${u(1.4)};left:${u(1.6)};opacity:.55}
  .rt .ic ha-icon{--mdc-icon-size:${u(4.4)}}
  .bulb{width:${u(11)};height:${u(11)};display:block;margin:${u(0.6)} auto 0}
  .rn{font-size:${u(3.1)};font-weight:600;margin-top:${u(0.6)}}
  .rm{display:flex;justify-content:center;flex-wrap:wrap;gap:${u(0.4)} ${u(1.8)};font-size:${u(2.7)};opacity:.75;margin-top:${u(0.4)}}

  .vac{display:flex;align-items:center;gap:${u(2)}}
  .bot{width:${u(15)};height:${u(15)};flex:none;cursor:pointer}
  ${robotMotionCss}
  .vt{flex:1;min-width:0;cursor:pointer}
  .big{font-size:${u(4.6)};font-weight:300;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .sub{font-size:${u(2.9)};opacity:.72;margin-top:${u(0.4)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pb{display:flex;align-items:center;justify-content:center;gap:${u(1.2)};min-height:${u(11)};padding:0 ${u(3)};border-radius:${u(6)};font-size:${u(3.2)};font-weight:700;flex:none;transition:transform .12s,filter .2s}
  .pb ha-icon{--mdc-icon-size:${u(5.4)}}
  .pb:active{transform:scale(.95);filter:brightness(1.2)}
  .pb.go{background:#16a34a}.pb.home{background:#7c3aed}.pb.alt{background:rgba(255,255,255,.14)}

  .mus{position:relative;overflow:hidden}
  .artbg{position:absolute;top:-10%;left:-10%;right:-10%;bottom:-10%;background-size:cover;background-position:center;filter:blur(${u(5)}) brightness(.42);opacity:.9}
  .mrow{position:relative;display:flex;align-items:center;gap:${u(2)}}
  .art{width:${u(17)};height:${u(17)};flex:none;border-radius:${u(2.4)};overflow:hidden;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;box-shadow:0 ${u(1)} ${u(3)} rgba(0,0,0,.45);cursor:pointer}
  ${musicCss.art}.art ha-icon{--mdc-icon-size:${u(8)};opacity:.6}
  .eq{display:inline-flex;align-items:flex-end;gap:2px;height:${u(2.6)}}${musicCss.eqBars}
  .mctl{position:relative;display:flex;align-items:center;gap:${u(1.4)};margin-top:${u(2)}}${musicCss.icons}.mctl .rb{background:none!important;box-shadow:none!important;opacity:.85}.mctl .rb.big{background:#7dd3fc!important;color:#062033!important;box-shadow:0 0 calc(var(--u,1vmin)*2) rgba(125,211,252,.35)!important;opacity:1}.mctl .rb .mi{width:46%;height:46%}.mctl .rb.big .mi{width:42%;height:42%}${musicCss.muteButton}.vol .rb .mi{width:52%;height:52%}.pbtn .mi,.lib .mi{width:1.25em;height:1.25em;display:inline-block;vertical-align:-.25em;margin-right:.3em}
  .mctl .rb.big{width:${u(13)};height:${u(13)};background:#fff;color:#111}
  .vol{flex:1;min-width:${u(16)};display:flex;align-items:center;gap:${u(1.2)}}
  .sl{-webkit-appearance:none;appearance:none;flex:1;min-width:0;height:${u(2.2)};border-radius:${u(2)};outline:none;background:linear-gradient(90deg,#fff 0%,#fff var(--p,0%),rgba(255,255,255,.2) var(--p,0%),rgba(255,255,255,.2) 100%)}
  .sl::-webkit-slider-thumb{-webkit-appearance:none;width:${u(6)};height:${u(6)};border-radius:50%;background:#fff;box-shadow:0 0 ${u(1.6)} rgba(0,0,0,.45);border:0}
  .sl::-moz-range-thumb{width:${u(6)};height:${u(6)};border-radius:50%;background:#fff;border:0}
  .libb{display:flex;align-items:center;gap:${u(1)};padding:${u(1.6)} ${u(2.6)};border-radius:${u(6)};background:#fff;color:#111;font-weight:700;font-size:${u(2.9)};flex:none}
  .libb ha-icon{--mdc-icon-size:${u(4.6)}}

  .wtop{display:flex;align-items:center;gap:${u(2.2)}}
  .wm{width:${u(22)};height:auto;flex:none}
  .drum.on{animation:spin 2.4s linear infinite;transform-origin:50px 72px;transform-box:view-box}
  .wbar{height:${u(1.4)};border-radius:${u(1)};background:rgba(255,255,255,.16);margin-top:${u(1.2)};overflow:hidden}
  .wbar i{display:block;height:100%;border-radius:${u(1)}}
  .ban{display:flex;align-items:center;gap:${u(1.6)};margin-top:${u(1.8)};padding:${u(1.6)} ${u(2)};border-radius:${u(2.6)};background:rgba(255,170,60,.18);border:1px solid rgba(255,190,100,.5);font-size:${u(2.9)}}
  .ban.err{background:rgba(229,72,77,.25);border-color:rgba(255,140,140,.6)}
  .ban ha-icon{color:#ffb44d;flex:none}.ban.err ha-icon{color:#ff8a8a}
  .ban div{flex:1;min-width:0}.ban b{display:block;font-size:${u(3.2)}}
  .ban button{flex:none;padding:${u(1.5)} ${u(2.6)};border-radius:${u(6)};background:#ffb44d;color:#1b1406;font-weight:700;font-size:${u(2.9)}}
  .fl{display:block;font-size:${u(2.7)};opacity:.7;margin:${u(1.8)} 0 ${u(0.8)}}
  .selw{position:relative}
  .selw select{width:100%;padding:${u(2)} ${u(7)} ${u(2)} ${u(2.4)};border-radius:${u(2.6)};background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.18);font-size:${u(3.2)};font-weight:600}
  .selw select option{color:#111;background:#fff}
  .selw select:disabled{opacity:.45}
  .selw ha-icon{position:absolute;right:${u(2)};top:50%;transform:translateY(-50%);pointer-events:none;opacity:.7}
  .wctl{display:flex;justify-content:space-between;gap:${u(1.2)};margin-top:${u(2)}}
  .wctl .rb{width:${u(12)};height:${u(12)}}
  .wctl .rb.on{background:#22c55e}.wctl .rb.go{background:#16a34a}.wctl .rb.stop{background:#dc2626}.wctl .rb.arm{background:#e5484d;box-shadow:0 0 0 ${u(0.6)} rgba(255,255,255,.5)}

  .lockb{display:flex;align-items:center;gap:${u(2)};width:100%;padding:${u(2.2)};border-radius:${u(3)};text-align:left;transition:transform .12s;background:rgba(70,220,140,.2);border:1px solid rgba(120,240,170,.5)}
  .lockb.un{background:rgba(255,170,60,.25);border-color:rgba(255,190,100,.7)}
  .lockb.arm{background:rgba(229,72,77,.5);border-color:rgba(255,140,140,.8)}
  .lockb:active{transform:scale(.97)}
  .lockb ha-icon{--mdc-icon-size:${u(9)}}
  .lockb b{display:block;font-size:${u(4.2)};font-weight:600}.lockb span{font-size:${u(2.8)};opacity:.75}
  .st{display:flex;align-items:center;gap:${u(1.4)};padding:${u(1.8)};border-radius:${u(2.6)};background:rgba(255,255,255,.07);cursor:pointer;font-size:${u(2.9)}}
  .st b{display:block;font-size:${u(3.3)}}
  .st.warn{background:rgba(229,72,77,.45)}
  .cur{display:flex;align-items:center;gap:${u(1.4)};margin-top:${u(1.4)}}
  .cur .cn{flex:1;min-width:0;font-size:${u(3.1)}}.cur .cn small{display:block;opacity:.65;font-size:${u(2.6)}}
  .cur .rb{width:${u(9)};height:${u(9)}}
  .cur .rb ha-icon{--mdc-icon-size:${u(4.6)}}

  .wnow{display:flex;align-items:center;gap:${u(2)};cursor:pointer}
  .wnow>ha-icon{--mdc-icon-size:${u(13)}}
  .wnow b{font-size:${u(9)};font-weight:200;line-height:1}
  .wnow span{display:block;font-size:${u(3.1)};opacity:.85}
  .wnow small{display:block;font-size:${u(2.7)};opacity:.65;margin-top:${u(0.4)}}
  .fc{display:flex;justify-content:space-between;gap:${u(0.8)};margin-top:${u(2)}}
  .fd{flex:1;display:flex;flex-direction:column;align-items:center;gap:${u(0.6)};padding:${u(1.2)} 0;border-radius:${u(2.4)};background:rgba(255,255,255,.06);font-size:${u(2.8)}}
  .fd ha-icon{--mdc-icon-size:${u(6)}}
  .fd b{font-size:${u(3.3)};font-weight:600}.fd i{font-style:normal;opacity:.6}

  .hl{display:flex;align-items:center;gap:${u(1.6)};padding:${u(1.1)} 0;border-bottom:1px solid rgba(255,255,255,.07);font-size:${u(3)}}
  .hl:last-child{border-bottom:0}
  .hl ha-icon{--mdc-icon-size:${u(4.6)};opacity:.8}
  .hl span{flex:1;min-width:0}.hl b{font-weight:700}
  .hl.warn ha-icon{color:#fbbf24;opacity:1}.hl.bad ha-icon{color:#f87171;opacity:1}

  .chart{position:relative;height:${u(40)};margin-left:${u(7)}}
  .chart svg{position:absolute;top:0;left:0;width:100%;height:100%;overflow:visible}
  .yl{position:absolute;left:${u(-7)};transform:translateY(-50%);font-size:${u(2.5)};opacity:.6;width:${u(6)};text-align:right}
  .xl{display:flex;justify-content:space-between;margin:${u(0.8)} 0 0 ${u(7)};font-size:${u(2.5)};opacity:.6}
  .leg{display:flex;flex-wrap:wrap;gap:${u(1)} ${u(2.4)};margin-top:${u(1.6)};font-size:${u(2.9)}}
  .leg span{display:flex;align-items:center;gap:${u(1)}}.leg i{width:${u(2.4)};height:${u(2.4)};border-radius:50%;display:block}
  .msg{opacity:.6;font-size:${u(3)};text-align:center;padding:${u(6)} 0}
  ${toastCss}

  @media (max-width:1250px){.pair{grid-template-columns:minmax(0,1fr)}}
  @media (max-width:980px),(orientation:portrait){
    ${portraitUnitCss}
    .cols{display:flex;flex-direction:column}.col,.pair{display:contents}
    #s-climate{order:1}#s-actions{order:2}#s-rooms{order:3}#s-vacuum{order:4}#s-music{order:5}#s-laundry{order:6}#s-security{order:7}#s-weather{order:8}#s-health{order:9}#s-history{order:10}
    .head{align-items:flex-start}.hr{align-items:flex-start}.chips{justify-content:flex-start}
  }
  @media (max-width:640px){.dials{grid-template-columns:repeat(2,minmax(0,1fr))}.clk{font-size:${u(13)}}}
`;

export const styles =
  pageCss({ maxWidth: 1600, controls: 'button,select', portraitAt: null }) +
  keyframes +
  cardCss({ titleGap: 1 }) +
  head +
  chipsCss +
  layout +
  actionButtonCss({ iconSize: 6.4, accent: true }) +
  sections;
