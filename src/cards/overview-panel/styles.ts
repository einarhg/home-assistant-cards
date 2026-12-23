import {
  actionButtonCss, animationsCss, barCss, cardCss, chipsCss, headerCss, labelCss, listCss, pageCss, pillCss, portraitUnitCss, primaryButtonCss,
  roundButtonCss, selectCss, SKY, smokeCss, textCss, toastCss, toneCss, u,
} from '../../ui/styles.ts';
import { laundryCss, laundryGrid, laundryLayout } from '../../features/laundry/styles.ts';
import { playerCss } from '../../features/music/music.ts';
import { roamKeyframes, robotMotionCss } from '../../devices/vacuum/drawing.ts';

// The shared house style, then the overview's own parts. Layout: header, then two columns (climate,
// rooms, laundry + security, history | actions, vacuum, music, weather, health). Narrow and portrait
// screens get one column in a set order.

const keyframes = `
  ${roamKeyframes}
  @keyframes thpulse{0%{opacity:.12}10%{opacity:.133}20%{opacity:.168}30%{opacity:.212}40%{opacity:.247}50%{opacity:.26}60%{opacity:.247}70%{opacity:.212}80%{opacity:.168}90%{opacity:.133}100%{opacity:.12}}
`;

const layout = `
  .cols{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:${u(2)};align-items:start}
  .col,.pair{display:flex;flex-direction:column;gap:${u(2)};min-width:0}
  .pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start}
${laundryGrid}  .sum{cursor:pointer}${laundryLayout}
`;

// Climate dials and room tiles.
const climateRooms = `
  .dials{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${u(1.2)}}
  .dc{display:flex;flex-direction:column;align-items:center;padding:${u(1.4)} ${u(0.6)};border-radius:${u(2.6)};
    background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07)}
  .dc.off{opacity:.55}
  .dn{font-size:${u(2.2)};font-weight:600;cursor:pointer}
  .dial{width:100%;max-width:${u(32)};margin-top:${u(0.4)}}
  .dial svg{display:block;width:100%;height:auto;overflow:visible}
  .hit{cursor:grab;touch-action:none}
  .dc.drag .hit{cursor:grabbing}
  .dctl{display:flex;gap:${u(2.4)};margin-top:${u(0.4)}}
  .halo{animation:thpulse 8s linear infinite}

  .rooms{display:grid;grid-template-columns:repeat(auto-fit,minmax(${u(24)},1fr));gap:${u(1.2)}}
  .rt{position:relative;cursor:pointer;text-align:center;padding:${u(1.6)} ${u(1)};border-radius:${u(2.6)};
    background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);
    transition:background .4s,border-color .4s,scale .12s}
  .rt.on{background:linear-gradient(180deg,color-mix(in srgb,var(--g) 22%,transparent),color-mix(in srgb,var(--g) 5%,transparent));
    border-color:color-mix(in srgb,var(--g) 38%,transparent)}
  .rt:active{scale:.96}
  .rt .ic{position:absolute;top:${u(1.2)};left:${u(1.4)};opacity:.5}
  .rt .ic ha-icon{--mdc-icon-size:${u(3)}}
  .bulb{width:${u(9)};height:${u(9)};display:block;margin:${u(0.4)} auto 0}
  .rn{font-size:${u(2.2)};font-weight:600;margin-top:${u(0.6)}}
  .rm{display:flex;justify-content:center;flex-wrap:wrap;gap:${u(0.4)} ${u(1.4)};font-size:${u(1.8)};opacity:.65;
    margin-top:${u(0.3)};font-variant-numeric:tabular-nums}
`;

// Vacuum.
const vacuumMusic = `
  .vac{display:flex;align-items:center;gap:${u(1.8)}}
  .bot{width:${u(12)};height:${u(12)};flex:none;cursor:pointer}
  ${robotMotionCss}
  .vac .pb{flex:none}

`;

// Laundry, security, weather, health, chart.
const sections = `
${laundryCss}  .lockb{display:flex;align-items:center;gap:${u(1.8)};width:100%;padding:${u(1.8)} ${u(2)};
  border-radius:${u(2.6)};border:1px solid;text-align:left;transition:scale .12s}
  ${toneCss('.lockb')}
  .lockb:active{scale:.97}
  .lockb ha-icon{--mdc-icon-size:${u(5.4)}}
  .lockb b{display:block;font-size:${u(2.8)};font-weight:600}.lockb span{font-size:${u(1.9)};opacity:.75}
  .st{display:flex;align-items:center;gap:${u(1.2)};padding:${u(1.4)} ${u(1.6)};border-radius:${u(2.4)};
    background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);cursor:pointer;font-size:${u(1.9)}}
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
  .fd{flex:1;display:flex;flex-direction:column;align-items:center;gap:${u(0.5)};padding:${u(1)} 0;
    border-radius:${u(2.2)};background:rgba(255,255,255,.05);font-size:${u(1.9)}}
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
    #s-climate{order:1}
    #s-rooms{order:3}
    #s-vacuum{order:4}
    #s-music{order:5}
    #s-laundry{order:6}
    #s-security{order:7}
    #s-weather{order:8}
    #s-health{order:9}
    #s-history{order:10}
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
  barCss +
  selectCss +
  listCss +
  smokeCss +
  toastCss +
  playerCss +
  layout +
  climateRooms +
  vacuumMusic +
  sections + `
    #s-actions{padding:0;border:0;background:none;box-shadow:none}
    #s-actions .ttl{display:none}
    #s-actions .grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:10px}
    #s-actions .abtn{flex-direction:row;align-items:center;justify-content:center;gap:10px;height:auto;min-height:60px;
      padding:10px 14px;font-size:16px;border-radius:17px;background:color-mix(in srgb,var(--ac) 13%,#101d35);
      border:1px solid color-mix(in srgb,var(--ac) 30%,transparent)}
    #s-actions .abtn ha-icon{color:var(--ac);--mdc-icon-size:24px}
    #s-actions .abtn:hover{filter:brightness(1.24)}
    #s-actions .abtn.run{border-color:var(--ac)}
    #s-laundry hr{border:0;border-top:1px solid #ffffff1c;margin:18px 0}
    .vac+.vac,.lockb+.lockb{margin-top:12px}
    .wrap .ttl{font-size:clamp(16px,1.7vw,21px);font-weight:550;letter-spacing:-.02em}
    .wrap .rt{border-radius:16px}
    .wrap .rm,.wrap .dc small{font-size:13px}
    @container(max-width:880px){
      .cols{display:flex;flex-direction:column;align-items:stretch}.col,.pair{display:contents}
      #s-actions .abtn{font-size:14px;flex-direction:column;gap:5px;min-height:76px;padding:8px 3px}
      #s-actions .grid2{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
      #s-actions .abtn{white-space:normal;overflow-wrap:anywhere}
      .wrap .head .h1{font-size:46px}
      .wrap .head .chips{gap:6px}
      .wrap .head .chip{font-size:13px;padding:6px 10px}
    }
    @container(max-width:540px){.wrap .dials{grid-template-columns:repeat(2,minmax(0,1fr))}}
    .wrap{container-type:inline-size}
    .wrap .card{border-radius:22px;border:1px solid #d2e8ff24;
      background:linear-gradient(140deg,#c2dcff10,transparent 75%),#0b1830a8;box-shadow:0 10px 28px #030a1c24}
    .wrap .head .h1{letter-spacing:-.045em;font-weight:450}
    .wrap .head .h2{font-size:clamp(13px,1.4vw,18px);color:#ccddf5}
    .wrap .head .chip{min-height:44px;font-size:clamp(13px,1.25vw,17px)}
    .wrap button:focus-visible{outline:2px solid ${SKY};outline-offset:2px}
  `;
