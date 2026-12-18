// The Living Room panel's CSS: the shared house style, then the home page (thermostat, light, buttons,
// humidity) and the music page. Sizes are in units of --u (1vmin), so the panel scales with the screen.

import { levelBarCss } from '../../shared/level-bar.js';
import { playerCss } from '../../shared/music.js';
import {
  actionButtonCss, animationsCss, cardCss, chipsCss, headerCss, pillCss, roundButtonCss, screenCss, smokeCss, u,
} from '../../shared/styles.js';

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
  // the brightness bar: the Home Map's Lights row, as tall as the scene buttons
  levelBarCss('.lbar', '.lb-i'),
  `.lbar{flex:none;display:grid;grid-template-columns:${u(4.4)} minmax(0,1fr) auto;align-items:center;gap:${u(1.4)};min-height:${u(8)};padding:0 ${u(2)} 0 ${u(1.6)}}`,
  `.lb-n{font-size:${u(2.4)};font-weight:600;opacity:.75}`,
  `.lb-p{font-size:${u(2.6)};font-weight:600;font-variant-numeric:tabular-nums;opacity:.5}.lbar.on .lb-p{opacity:1}`,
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
  // idle clock over everything
  '.idle{position:absolute;top:0;left:0;right:0;bottom:0;z-index:5;background:rgba(4,8,20,.9);display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;visibility:hidden;transition:opacity .8s,visibility .8s}',
  '.idle.on{opacity:1;visibility:visible}',
  `.idle .clk{font-size:${u(26)};font-weight:200;letter-spacing:-.03em;line-height:1;opacity:.92;font-variant-numeric:tabular-nums}`,
  `.idle .dt{font-size:${u(3.4)};opacity:.65;margin-top:${u(1.4)}}`,
  `.idle .sub{margin-top:${u(3)};font-size:${u(3.2)};opacity:.7;display:flex;align-items:center;gap:${u(1)}}`,
  `.idle .lw{position:absolute;left:50%;bottom:${u(6)};transform:translateX(-50%);display:flex;align-items:center;gap:${u(1.2)};height:${u(7)};padding:0 ${u(2.6)};border-radius:${u(3.5)};border:1px solid;font-size:${u(2.6)};white-space:nowrap;animation:lwglow 6s ease-in-out infinite;background:rgba(245,182,110,.16);border-color:rgba(245,182,110,.55);color:#f8cf9c}`,
  `.idle .lw ha-icon{--mdc-icon-size:${u(3.6)}}`,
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
].join('');
