// The Living Room panel's CSS: the shared house style, then the home page (thermostat, light, buttons,
// humidity) and the music page. Sizes are in units of --u (1vmin), so the panel scales with the screen.

import { panelStyles } from '../../shared/panels.ts';
import { plexCss } from '../../shared/plex.ts';
import { levelBarRowCss } from '../../shared/level-bar.ts';
import { playerCss } from '../../shared/music.ts';
import {
  actionButtonCss, animationsCss, cardCss, chipsCss, headerCss, pillCss, roundButtonCss, screenCss, smokeCss, u,
} from '../../shared/styles.ts';

export const CSS = [
  screenCss(),
  animationsCss,
  cardCss({ titles: false }),
  headerCss,
  chipsCss,
  pillCss,
  roundButtonCss,
  actionButtonCss,
  smokeCss,
  `.root{position:absolute;top:0;left:0;right:0;bottom:0;padding:${u(2.2)};display:grid;gap:${u(1.8)}}`,
  '.glow{position:absolute;top:0;left:0;right:0;bottom:0;transition:background 1.2s}',
  '.card{min-height:0}',
  '.head{grid-area:head}',
  '.chip.lwp{animation:lwglow 6s ease-in-out infinite}',
  // thermostat dial
  `.therm{grid-area:therm;display:flex;flex-direction:column;padding:${u(1.6)}}`,
  '.hit{cursor:grab;touch-action:none}',
  '.dial{flex:1;min-height:0;position:relative}',
  '.dial svg{position:absolute;top:0;left:0;width:100%;height:100%}',
  `.ctl{display:flex;align-items:center;justify-content:space-between;gap:${u(1)}}`,
  `.ctl>.rb{width:${u(10)};height:${u(10)}}`,
  `.ctl>.rb ha-icon{--mdc-icon-size:${u(5)}}`,
  `.modes{display:flex;align-items:center;justify-content:space-evenly;gap:${u(1.2)};flex:1}`,
  `.mode{width:${u(9.6)};height:${u(9.6)};border-radius:50%;background:rgba(255,255,255,.08);color:rgba(255,255,255,.65);display:flex;align-items:center;justify-content:center;transition:background .4s,color .4s,box-shadow .4s,scale .12s}`,
  `.mode.on{background:var(--mc,#ff8a4c);color:#1a1208;box-shadow:0 0 ${u(2.4)} var(--mc,#ff8a4c)}`,
  '.mode:active{scale:.9}',
  `.mode ha-icon{--mdc-icon-size:${u(4.6)}}`,
  // light and scenes
  `.light{grid-area:light;display:flex;flex-direction:column;justify-content:space-between;gap:${u(1.6)};padding:${u(2.2)}}`,
  '.lrow{display:flex;align-items:center}',
  `.bulbbtn{flex:none;width:${u(16)};height:${u(16)}}`,
  '.bulbbtn svg{width:100%;height:100%;display:block}',
  `.lt{flex:1;padding-left:${u(1.6)};cursor:pointer}`,
  `.lname{font-size:${u(2.8)};font-weight:600}`,
  `.lpct{font-size:${u(8)};font-weight:300;line-height:1.05;font-variant-numeric:tabular-nums}`,
  `.lpct small{font-size:${u(3)};opacity:.65}`,
  // the brightness bar: the shared level bar, as tall as the scene buttons
  levelBarRowCss,
  `.light .lvb{flex:none;--lvb-h:${u(8)}}`,
  `.light .lvb-n,.light .lvb-v{font-size:${u(2.4)}}`,
  `.scenes{display:flex;gap:${u(1)}}`,
  `.scn{flex:1;height:${u(8)};font-size:${u(2.6)}}`,
  `.scn ha-icon{--mdc-icon-size:${u(3.8)}}`,
  // action buttons, humidity
  `.act{grid-area:act;display:grid;gap:${u(1.8)}}`,
  `.act .abtn{border-radius:${u(3.4)};font-size:${u(2.6)}}`,
  `.act .abtn ha-icon{--mdc-icon-size:${u(6)}}`,
  `.act .abtn>span{font-size:${u(2.6)}}`,
  `.hum{grid-area:hum;display:flex;align-items:center;gap:${u(2)};padding:${u(1.6)} ${u(2.4)}}`,
  '.hv{flex:none}',
  `.hv b{display:block;font-size:${u(6.4)};font-weight:300;line-height:1}`,
  `.hv span{font-size:${u(2)};text-transform:uppercase;letter-spacing:.12em;opacity:.55}`,
  `.spark{flex:1;height:${u(10)};min-width:0}`,
  '.spark svg{width:100%;height:100%;display:block}',
  // the Laundry waiting chip glows
  `@keyframes lwglow{0%,100%{box-shadow:0 0 0 rgba(245,182,110,0)}50%{box-shadow:0 0 ${u(2.5)} rgba(245,182,110,.45)}}`,
  // thermostat glow animations
  '@keyframes flick{0%,100%{opacity:1}50%{opacity:.82}}',
  '.fglow{opacity:.3}',
  '.halo{animation:pulse 2.6s ease-in-out infinite}',
  '.halo.th{animation:thpulse 8s linear infinite}',
  '@keyframes thpulse{0%{opacity:.120}10%{opacity:.133}20%{opacity:.168}30%{opacity:.212}40%{opacity:.247}50%{opacity:.260}60%{opacity:.247}70%{opacity:.212}80%{opacity:.168}90%{opacity:.133}100%{opacity:.120}}',
  // Each card's contents scale with the card, not only the screen: inside a card the unit (--u, which the
  // shared blocks use) follows the card's size, from the page unit (1vmin) up to twice it. A big tile gets
  // a bigger icon and label instead of more empty glass. The factors come from how many units each card's
  // contents need across and down. Cards in a row sized by their contents (portrait buttons, humidity)
  // can only follow their width, and grow less, so they leave the thermostat its room.
  '@supports (container-type:size){',
  '.therm,.light{container-type:size}',
  '.act .abtn,.hum{container-type:inline-size}',
  '.therm>*{--u:clamp(1vmin,min(1.7cqw,1.8cqh),2vmin)}',
  '.light>*{--u:clamp(1vmin,min(2.4cqw,2.5cqh),2vmin)}',
  '.act .abtn>*{--u:clamp(1vmin,3.6cqw,1.25vmin)}',
  '.hum>*{--u:clamp(1vmin,1.6cqw,1.25vmin)}',
  '@media (orientation:landscape){.act .abtn{container-type:size}.act .abtn>*{--u:clamp(1vmin,min(3.6cqw,4.2cqh),2vmin)}}',
  '}',
  // landscape and portrait layouts
  '@media (orientation:landscape){.root{grid-template-columns:1.15fr 1fr .8fr;grid-template-rows:auto 1fr auto;grid-template-areas:"head head head" "therm light act" "therm hum act"}.act{grid-auto-rows:1fr}}',
  '@media (orientation:portrait){.root{grid-template-columns:1fr;grid-template-rows:auto 1.5fr 1.15fr auto auto;grid-template-areas:"head" "therm" "light" "act" "hum"}.act{grid-auto-flow:column;grid-auto-columns:1fr}.head .chips{justify-content:flex-start;margin-left:0;width:100%}}',
  // music page: the shared player, big, over the blurred cover art
  playerCss,
  `.mroot{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;padding:${u(4)} ${u(8)};--page-u:var(--u)}`,
  `@media (orientation:portrait){.mroot{padding:${u(14)} ${u(6)} ${u(6)}}}`,
  `.artbg{position:absolute;top:-6%;left:-6%;right:-6%;bottom:-6%;background-size:cover;background-position:center;-webkit-filter:blur(${u(5)}) brightness(.4);filter:blur(${u(5)}) brightness(.4)}`,
  `.back{position:absolute;z-index:3;top:${u(2.2)};left:${u(2.2)};width:${u(9)};height:${u(9)};background:rgba(10,16,36,.45)}`,
  `.back ha-icon{--mdc-icon-size:${u(4.4)}}`,
  panelStyles, plexCss,
  `:host{container-type:inline-size;--top:0px}
  .panel-links{position:absolute;top:10px;left:50%;transform:translateX(-50%);width:min(720px,96%);z-index:3}
  .panel-links~.root,.panel-links~.media-head,.panel-links~.mroot{--top:72px}
  .root{top:var(--top);overflow:auto}
  @container(min-width:921px){
    .root{grid-template-columns:minmax(0,1.12fr) minmax(0,1fr) minmax(0,.78fr);grid-template-areas:"head head head" "therm light act" "therm hum act";grid-template-rows:max-content minmax(320px,1fr) max-content}
  }
  .root .head{padding:14px 20px;border-radius:24px;isolation:isolate;position:relative;overflow:hidden;background:linear-gradient(115deg,#0a1937d9,#34427088 66%,#fdad7555)}
  .root .head:before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(20deg,#071730,#344975);clip-path:polygon(0 82%,24% 71%,35% 86%,55% 38%,72% 68%,89% 31%,100% 48%,100% 100%,0 100%);opacity:.55}
  .place{font-size:15px;color:#d4e9ff;font-weight:550}
  .root .clk{font-size:clamp(44px,8vmin,86px)}
  .root .therm{min-height:280px}
  .root .mode,.root .ctl .rb{width:clamp(44px,5cqw,66px);height:clamp(44px,5cqw,66px)}
  .root .ctl,.root .modes,.root .scenes{flex-wrap:wrap}
  .root .scn{min-height:44px;font-size:15px;flex:1 1 92px}
  .root .act .abtn{border-radius:20px;border:1px solid #c2ddff29;min-height:82px}
  .root .act .abtn span{font-size:clamp(14px,1.6cqw,20px);white-space:normal}
  .root .light{background:radial-gradient(ellipse at top left,color-mix(in srgb,var(--g) 22%,transparent),transparent 75%),#0b1931aa}
  .media-head{position:absolute;inset:var(--top) 4% auto;display:flex;align-items:center;gap:12px;font-size:clamp(16px,2.2cqw,27px)}
  .media-head .back{position:static;width:46px;height:46px;flex:none}
  .sources{display:flex;padding:4px;background:#07132ac9;border-radius:18px;margin-left:auto}
  .sources button{min-height:44px;border-radius:14px;padding:0 14px;font-size:15px}
  .sources button[aria-pressed=true],.plex .transport .pl-pp{background:#7dd3fc;color:#062033}
  .mroot{top:calc(var(--top) + 58px);padding:3%;overflow:auto;align-items:safe center;--page-u:clamp(6px,min(1cqw,.88vmin),10px)}
  .mroot .pl.page,.mroot .plex{width:min(100%,1200px);padding:clamp(12px,3cqw,36px);border-radius:26px;border:1px solid #cdeaff24;background:linear-gradient(135deg,#203351c9,#091326de);box-shadow:0 20px 60px #02071855}
  .mroot .plex img{height:auto;max-height:48vh;width:34%;border-radius:18px}
  .mroot .plex strong{font-size:clamp(24px,4cqw,54px);letter-spacing:-.04em}
  .mroot .plex progress{margin-top:25px;width:100%;accent-color:#7dd3fc}
  .mroot .plex .transport button{width:58px;height:58px}
  .mroot .pl.page .pl-art{width:min(36cqw,50vh,490px)}
  .mroot .pl.page .pl-ctl{gap:clamp(4px,1.25cqw,18px);justify-content:space-between;flex-wrap:wrap}
  .mroot .pl.page .pl-ctl button{width:clamp(44px,5.4cqw,68px);height:clamp(44px,5.4cqw,68px)}
  .mroot .pl.page .pl-ctl .pl-pp{width:clamp(56px,7.8cqw,96px);height:clamp(56px,7.8cqw,96px)}
  @container(max-width:740px){
    .mroot .pl.page .pl-in{grid-template-columns:minmax(0,1fr);grid-template-areas:"art" "tt" "prog" "ctl" "vol" "x";justify-items:stretch}
    .mroot .pl.page .pl-art{justify-self:center;width:min(58cqw,30vh,100%);margin-bottom:14px}
    .mroot .pl.page .pl-ctl{gap:3px}
  }
  @container(max-width:920px){
    .root{grid-template-areas:"head head" "therm light" "act act" "hum hum";grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:max-content minmax(320px,1fr) max-content max-content}
    .act{grid-auto-flow:column;grid-auto-columns:1fr}
    .root .head .chips{width:auto}
  }
  @container(max-width:620px){
    .root{grid-template-areas:"head" "light" "therm" "act" "hum";grid-template-columns:minmax(0,1fr);grid-template-rows:max-content max-content 315px max-content max-content;gap:12px;padding:12px}
    .root .head{align-items:start;flex-wrap:wrap}.root .head .chips{width:100%}
    .root .light{container-type:inline-size;gap:14px;padding:16px}.root .light .lvb{--lvb-h:48px}
    .root .lname,.root .lvb-n,.root .lvb-v{font-size:15px}
    .root .act .abtn{container-type:inline-size;padding:10px}.root .act{grid-auto-flow:row;grid-template-columns:repeat(auto-fit,minmax(126px,1fr))}
    .media-head{gap:6px}.sources button{font-size:13px;padding:0 9px}
    .mroot .plex .transport{gap:9px}.mroot .plex .transport button{width:48px;height:48px}
  }`,
].join('');
