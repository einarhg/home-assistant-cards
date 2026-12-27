// The room panel's CSS: the shared house style, then each page. Made for a small landscape wall panel (about
// 667 × 375): nothing scrolls, what you tap is 12.8 units (48 px there), text is 3.2 units (12 px) or more. Sizes are
// in units of --u, which follows the card's own size, so it all scales with the screen. Portrait (a phone) stacks the
// same parts.

import { openBarCss } from '../../features/covers/open-bar.ts';
import { levelBarRowCss, levelBarTallCss } from '../../ui/level-bar.ts';
import { dialGlowCss } from '../../features/climate/dial.ts';
import { pageWeatherCss } from '../../features/floorplan/outside/page-weather.ts';
import { playerCss, playerPageCss, playerStripCss } from '../../features/music/music.ts';
import { SHORT, WHOLE } from './space.ts';
import {
  actionButtonCss, animationsCss, cardCss, chipsCss, headerCss, pillCss, roundButtonCss, screenCss, dangerCss, u,
} from '../../ui/styles.ts';

/** The height of a button, and the row a back button takes at the top left. */
const TAP = u(12.8);
const TOP = u(2.2);
const SIDE = u(2.4);
/** Each page's unit: the largest that still gives it the `across` by `down` units it is drawn for. */
const unit = (across: number, down: number, pages = ':is(.root,.lights,.covers,.alarm,.movie,.rest,.mroot,.artbg,.back,.sources,.danger,.toast)') =>
  `${pages}{--u:min(${(100 / across).toFixed(3)}cqw,${(100 / down).toFixed(3)}cqh)}`;

export const CSS = [
  screenCss(),
  pageWeatherCss,
  ':host{container-type:size}',
  animationsCss,
  cardCss({ titles: false }),
  headerCss,
  chipsCss,
  pillCss,
  roundButtonCss,
  actionButtonCss,
  dangerCss,
  levelBarRowCss,
  levelBarTallCss,
  playerCss,
  playerPageCss,
  playerStripCss,
  openBarCss,
  `.toast.toast{font-size:${u(3.9)}}`,

  // --- home: the header ---
  `.root{position:absolute;top:0;left:0;right:0;bottom:0;padding:${TOP} ${SIDE} ${SIDE};display:grid;gap:${u(1.9)}}`,
  '.glow{position:absolute;top:0;left:0;right:0;bottom:0;transition:background 1.2s}',
  '.root .card{min-height:0}',
  `.head{grid-area:head;flex-wrap:nowrap;gap:${u(2.6)}}`,
  // The clock keeps its width. With many chips the date gives way first, then the chips' words.
  `.when{flex:1 1 0;min-width:min-content;display:flex;align-items:center;gap:${u(2.6)}}`,
  `.head .h1{font-size:${u(12.6)};line-height:.9}`,
  '.clk small{font-size:.4em;letter-spacing:0;font-weight:400}',
  `.head .h2{flex:1 1 0;contain:inline-size;min-width:0;margin:0;font-size:${u(3.9)}}`,
  '.head .chips{flex:0 1 auto;flex-wrap:nowrap}',
  '.head .chip{min-width:0;overflow:hidden}',
  `.chip{padding:${u(1.6)} ${u(2.8)};font-size:${u(3.9)}}`,
  `.chip[data-act]{min-height:${u(11.8)}}`,
  `.chip ha-icon{--mdc-icon-size:${u(5.4)}}`,
  // the Laundry waiting chip glows
  '.chip.lwp{animation:lwglow 6s ease-in-out infinite}',
  `@keyframes lwglow{0%,100%{box-shadow:0 0 0 rgba(245,182,110,0)}50%{box-shadow:0 0 ${u(2.5)} rgba(245,182,110,.45)}}`,

  // --- home: thermostat ---
  `.therm{grid-area:therm;display:flex;flex-direction:column;padding:${u(1.6)} ${u(1.8)}}`,
  '.hit{cursor:grab;touch-action:none}',
  '.dial{flex:1;min-height:0;position:relative}',
  '.dial svg{position:absolute;top:0;left:0;width:100%;height:100%}',
  `.ctl{display:flex;align-items:center;gap:${u(1)}}`,
  `.ctl>.rb{width:${TAP};height:${TAP}}`,
  '.tall{flex-wrap:wrap;justify-content:space-evenly}.tall .modes{flex:1 0 100%;justify-content:space-evenly}',
  `.modes{display:flex;align-items:center;justify-content:flex-end;gap:${u(1)};flex:1;min-width:0}`,
  `.mode{flex:0 1 ${TAP};min-width:0;aspect-ratio:1;border-radius:50%;background:rgba(255,255,255,.08);
    color:rgba(255,255,255,.65);display:flex;align-items:center;justify-content:center;
    transition:background .4s,color .4s,box-shadow .4s,scale .12s}`,
  '.mode.on{background:rgba(255,255,255,.26);color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.35)}',
  `.mode.on.live{background:var(--mc);color:#1a1208;box-shadow:0 0 ${u(2.4)} var(--mc)}`,
  '.mode:active{scale:.9}',
  `.ctl ha-icon{--mdc-icon-size:${u(6.4)}}`,
  // its glow animations
  '@keyframes flick{0%,100%{opacity:1}50%{opacity:.82}}',
  '.shine{animation:pulse 2.6s ease-in-out infinite}',
  dialGlowCss,

  // --- home: the light: a dimmer over the tile's whole top, its lamps, two scenes ---
  `.light{grid-area:light;display:flex;flex-direction:column;gap:${u(1.8)};padding:0 0 ${u(2)};overflow:hidden}`,
  `.light>button,.light>.scenes{flex:none;margin:0 ${u(2)}}`,
  `.light .lvb{flex:1;--lvb-i:${u(17)};column-gap:${u(1.6)};padding:0 ${u(2)};border-width:0 0 1px;border-radius:0;border-color:rgba(255,255,255,.1)}`,
  '.light .lvb button.lvb-i{background:none;box-shadow:none}',
  '.bulb{width:100%;height:100%;display:block}',
  `.light .lvb-n{font-size:${u(4.2)}}`,
  `.light .lvb-v{font-size:${u(10.4)};font-weight:300;line-height:1.05}.light .long .lvb-v{font-size:${u(6)};line-height:1.3}`,
  `.lamps{display:flex;align-items:center;justify-content:space-between;height:${TAP};padding:0 ${u(1.4)} 0 ${u(1.8)};
    border-radius:${u(4)};background:rgba(255,255,255,.07);transition:background .3s}`,
  '.lamps:active{background:rgba(255,255,255,.16)}',
  `.lamp{flex:0 1 ${u(6.6)};min-width:0;aspect-ratio:1;border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.4}`,
  `.lamp ha-icon{--mdc-icon-size:${u(4.7)}}`,
  '.lamp.on{opacity:1;color:rgb(var(--lc));background:rgba(var(--lc),.2)}',
  '.lamp.na{opacity:.18}',
  `.lamps .go{flex:none;--mdc-icon-size:${u(5.4)};opacity:.6;margin-left:${u(-0.6)}}`,
  `.scenes{display:flex;gap:${u(1.6)}}`,
  `.scn{flex:1;height:${TAP};padding:0 ${u(1)};border-radius:${u(4)};font-size:${u(3.8)}}`,
  `.scn ha-icon{--mdc-icon-size:${u(5)}}`,

  // --- home: the buttons, and the low tile (humidity, or the one-row player) ---
  `.act{grid-area:act;display:grid;gap:${u(1.9)}}`,
  `.act .abtn{min-width:0;min-height:0;padding:${u(1)};border-radius:${u(3.4)};font-size:${u(4)}}`,
  `.act .abtn ha-icon{--mdc-icon-size:${u(7.4)}}`,
  `.act .abtn small{font-size:${u(3.4)}}`,
  `.low{grid-area:low;height:${u(19.4)};display:flex;align-items:center;gap:${u(2)};padding:${u(1.6)} ${u(2)};--strip-u:var(--u)}`,
  '.hv{flex:none}',
  `.hv b{display:block;font-size:${u(7.6)};font-weight:300;line-height:1}`,
  `.hv span{font-size:${u(3.2)};text-transform:uppercase;letter-spacing:.04em;opacity:.55}`,
  `.spark{flex:1;height:${u(13)};min-width:0}`,
  '.spark svg{width:100%;height:100%;display:block}',

  // --- home: the curtains: their name (opens the page with each), how far each is open, and open, stop and close ---
  `.cov{grid-area:cov;display:flex;flex-direction:column;gap:${u(1.4)};padding:${u(1.4)} ${u(1.8)} ${u(1.8)}}`,
  `.cv-h{display:flex;align-items:center;gap:${u(1.8)};min-height:${u(11.8)};width:100%;min-width:0;text-align:left}`,
  `.cv-h ha-icon{flex:none;--mdc-icon-size:${u(6.6)}}.cv-h .go{--mdc-icon-size:${u(5.4)};opacity:.6;margin-left:${u(-0.6)}}`,
  `.cv-n{flex:1;min-width:0;display:flex;flex-direction:column;gap:${u(1)}}`,
  `.cv-n b{font-size:${u(4)};font-weight:600;line-height:1.15;overflow:hidden;text-overflow:ellipsis}.minis{display:flex;gap:${u(1.2)}}`,
  `.cov .mini,.cv .mini{flex:1 1 0;min-width:0;max-width:none}.cv .mini{flex:none;width:100%}`,
  `.cv-do{display:flex;gap:${u(1.2)}}.cv-do .rb{flex:1;width:auto;height:${TAP};border-radius:${u(4)}}.cv-do ha-icon{--mdc-icon-size:${u(6)}}`,

  // --- the other pages: a back button at the top left ---
  `.back{position:absolute;z-index:3;top:${TOP};left:${SIDE};width:${TAP};height:${TAP};background:rgba(10,16,36,.45)}`,
  `.back ha-icon{--mdc-icon-size:${u(6.4)}}`,

  // lights: each lamp's bar on the left, warmth and scenes on the right
  `.lights{position:absolute;top:0;left:0;right:0;bottom:0;padding:${TOP} ${SIDE} ${SIDE};display:grid;gap:${u(2.2)} ${u(3)}}`,
  `.lh{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:${u(2)};padding-left:${u(16)};
    font-size:${u(6.6)};white-space:nowrap}`,
  '.lh b{font-weight:600;overflow:hidden;text-overflow:ellipsis}',
  `.lh span{font-size:${u(4)};opacity:.75}`,
  `.lgrid,.lsc{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(0,1fr);gap:${u(1.8)};min-height:0}`,
  `.lights .lvb{border-radius:${u(4)}}`,
  `.lgrid .lvb{padding:0 ${u(1.6)} 0 ${u(1)}}`,
  `.lgrid .lvb-i ha-icon{--mdc-icon-size:${u(6.4)}}`,
  `.lights .lvb-n{font-size:${u(4)};line-height:1.2}`,
  `.lgrid .lvb-v{font-size:${u(3.7)};font-weight:500}`,
  `.lights .pill{height:auto;min-height:0;gap:${u(1.6)};padding:0 ${u(2)};border-radius:${u(4)};font-size:${u(3.8)}}`,
  `.lights .pill ha-icon{--mdc-icon-size:${u(5.4)}}`,
  `.lside{display:flex;flex-direction:column;gap:${u(1.8)};min-height:0}`,
  `.lsc{flex:1;grid-template-rows:repeat(4,minmax(0,1fr))}.lsc .pill{justify-content:flex-start;gap:${u(1.2)};padding:0 ${u(1.8)}}`,
  `.lsc .abtn{min-width:0;min-height:0;gap:${u(.6)};padding:0 ${u(.4)};border-radius:${u(4)};font-size:${u(3.2)};line-height:1.15}`,
  `.lsc .abtn ha-icon{--mdc-icon-size:${u(5)}}`,
  '.lsc .abtn span{max-width:100%;max-height:2.3em;overflow:hidden;text-overflow:ellipsis}',
  // the warmth bar shows only its scale, the mark and its name at the right
  `.warm{flex:none;--lvb-h:${u(13.4)};grid-template-columns:minmax(0,1fr);padding:0 ${u(3)};touch-action:none}`,
  '.warm :is(.lvb-i,.lvb-v){display:none}.warm .lvb-n{text-align:right}',
  '.warm.dis{opacity:.35;pointer-events:none}',

  // the curtains: a row for each
  `.covers,.alarm{position:absolute;top:0;left:0;right:0;bottom:0;padding:${TOP} ${SIDE} ${SIDE};display:grid;gap:${u(2.2)};
    grid-template:${TAP} minmax(0,1fr)/minmax(0,1fr)}`,
  `.cv-each{display:grid;gap:${u(1.9)};grid-auto-rows:minmax(0,${u(24)});align-content:center}.cv-each.two{grid-template-columns:repeat(2,minmax(0,1fr))}`,
  `.cv{display:flex;align-items:center;gap:${u(2.6)};padding:0 ${u(2.6)}}.cv>ha-icon{flex:none;--mdc-icon-size:${u(7.4)}}`,
  `.cv-n small{font-size:${u(3.6)};opacity:.75}.cv .cv-do{flex:0 1 ${u(56)}}.two .cv .cv-do{flex-basis:${u(40)}}.cv.na>:not(.cv-do){opacity:.45}`,

  // the alarm: its time, large, then the steps and the switch
  `.al-cs{min-height:0;display:grid;gap:${u(2.2)}}`,
  `.al-c{min-height:0;display:grid;grid-template-rows:minmax(0,1fr) auto auto;justify-items:center;align-items:center;gap:${u(3)}}`,
  `.al-t{font-size:${u(34)};font-weight:300;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap;opacity:.45;transition:opacity .3s}`,
  '.al-c.on .al-t{opacity:1}.al-t small{font-size:.4em;font-weight:400}',
  `.al-steps{display:flex;flex-wrap:wrap;justify-content:center;gap:${u(3)} ${u(8)}}`,
  `.al-step{display:flex;align-items:center;gap:${u(2)};font-size:${u(4.4)}}.al-step span{min-width:${u(13)};text-align:center;white-space:nowrap}`,
  `.al-step .rb{width:${u(15)};height:${u(15)}}.al-step ha-icon{--mdc-icon-size:${u(7)}}`,
  `.al-on{min-width:${u(62)};height:${u(14)};border-radius:${u(7)};font-size:${u(4.6)};gap:${u(2)}}.al-on ha-icon{--mdc-icon-size:${u(6.4)}}`,
  '.alarm .dis{opacity:.35;pointer-events:none}',
  // two clocks: each a card, with its switch beside the time
  `.both .al-c{grid-template:minmax(0,1fr) auto/auto minmax(0,1fr);gap:${u(1.2)} ${u(2)};padding:${u(1.4)} ${u(2.4)} ${u(1.8)}}`,
  `.both .al-t{font-size:${u(15)};justify-self:start}.both .al-on{grid-area:1/2;justify-self:end;min-width:0;max-width:100%;height:${TAP};
    padding:0 ${u(3.4)} 0 ${u(3)};font-size:${u(4)};gap:${u(1.4)}}`,
  `.both .al-on ha-icon{--mdc-icon-size:${u(5.6)}}.both .al-on span{display:grid;text-align:left;line-height:1.15}`,
  `.both .al-on small{font-size:${u(3.4)};font-weight:400;opacity:.75}`,
  `.both .al-steps{grid-column:1/-1;justify-self:stretch;flex-wrap:nowrap;justify-content:space-between;gap:${u(2)}}`,
  `.both .al-step{gap:${u(1)}}.both .al-step span{min-width:${u(11)}}.both .al-step .rb{width:${TAP};height:${TAP}}`,
  // what it does: a tile for the curtains and one for the lights, how bright and how slowly
  `.al-does{min-height:0;display:flex;flex-direction:column;gap:${u(2.2)}}`,
  `.al-tiles{flex:1;min-height:0;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:${u(2.2)}}`,
  `.al-tiles .abtn{min-height:0;font-size:${u(4)}}.al-tiles ha-icon{--mdc-icon-size:${u(8)}}.al-tiles small{font-size:${u(3.6)}}`,
  `.al-does .lvb{flex:none;--lvb-h:${u(16)};grid-template-columns:${u(9)} minmax(0,1fr) auto;gap:${u(1.6)};padding:0 ${u(2.6)} 0 ${u(2)};
    border-radius:${u(4)};touch-action:none}`,
  `.al-does .lvb-i{width:${u(9)};height:${u(9)}}.al-does .lvb-i ha-icon{--mdc-icon-size:${u(5.4)}}.al-does :is(.lvb-n,.lvb-v){font-size:${u(4)}}`,

  // more: what a low screen has no room for on Home
  `.rest{position:absolute;top:0;left:0;right:0;bottom:0;padding:${TOP} ${SIDE} ${SIDE};display:flex;flex-direction:column;gap:${u(2.2)}}`,
  `.rest .lh{flex:none;height:${TAP}}.rest .act{flex:1;min-height:0;grid-template-columns:repeat(auto-fit,minmax(${u(38)},1fr));grid-auto-rows:minmax(0,1fr)}`,
  '.rest :is(.scenes,.low){flex:none}',

  // Movie night: the shared menu, which fills this
  `.movie{position:absolute;top:0;left:0;right:0;bottom:0;padding:${TOP} ${u(3)} ${u(3)}}`,

  // music: the shared player, big, over the blurred cover art; Plex or music under the back button
  '.mroot{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;--page-u:var(--u)}',
  `.artbg{position:absolute;top:-6%;left:-6%;right:-6%;bottom:-6%;background-size:cover;background-position:center;
    -webkit-filter:blur(${u(5)}) brightness(.4);filter:blur(${u(5)}) brightness(.4)}`,
  `.sources{position:absolute;z-index:3;display:flex;gap:${u(1.8)}}`,
  `.sources .rb{width:${TAP};height:${TAP}}`,
  `.sources ha-icon{--mdc-icon-size:${u(6)}}`,

  `@media (orientation:landscape){
    ${unit(...WHOLE)}
    ${unit(...SHORT, ':host(.short) :is(.root,.covers,.rest,.back)')}
    .root{grid-template:"head head head" auto "therm light act" minmax(0,1fr) "therm low act" auto/minmax(0,1.1fr) minmax(0,1.08fr) minmax(0,.78fr)}
    .root.with-cov{grid-template-areas:"head head head" "therm light cov" "therm light act" "therm low act";grid-template-rows:auto auto minmax(0,1fr) auto}
    :host(.short) .root{grid-template:"head head head" auto "therm light act" minmax(0,1fr)/minmax(0,1.1fr) minmax(0,1.08fr) minmax(0,.86fr)}
    :host(.short) .root.with-cov{grid-template:"head head head" auto "therm light cov" auto "therm light act" minmax(0,1fr)
      /minmax(0,1.1fr) minmax(0,1.08fr) minmax(0,1fr)}
    .act{grid-auto-rows:minmax(0,1fr)}
    /* Its rows are lower: a name of two lines and a note fit below a smaller symbol. The modes go below - and + where they don't fit beside them. */
    :host(.short) .root .abtn{gap:${u(.4)};padding:${u(.6)} ${u(1)};font-size:${u(3.6)};line-height:1.12}
    :host(.short) .root .abtn ha-icon{--mdc-icon-size:${u(5.8)}}:host(.short) .root .abtn small{font-size:${u(3.1)}}
    :host(.short) .ctl{flex-wrap:wrap;justify-content:space-evenly}:host(.short) .modes{flex:1 0 auto;justify-content:space-evenly}
    /* A width and no flex-basis: Safari and Firefox leave a basis out when they decide whether the modes fit beside them. */
    :host(.short) .mode{flex:1 0 auto;width:${u(11.2)};max-width:${TAP}}
    .rows .abtn{display:grid;grid-template-columns:auto minmax(0,1fr);align-content:center;align-items:center;gap:0 ${u(2)};
      padding:${u(1)} ${u(2)};text-align:left}
    .rows .abtn ha-icon,.rows .abtn span:last-child{grid-row:1/3}
    .act.two{grid-template-columns:repeat(2,minmax(0,1fr))}.two .abtn{font-size:${u(3.4)};line-height:1.15}.two .abtn ha-icon{--mdc-icon-size:${u(6.4)}}
    .lights{grid-template:${TAP} minmax(0,1fr)/minmax(0,1.35fr) minmax(0,1fr)}
    .alarm.more{grid-template:${TAP} minmax(0,1fr)/minmax(0,1.25fr) minmax(0,1fr);gap:${u(2.2)} ${u(3)}}.more .lh{grid-column:1/-1}
    .more:not(.both) .al-t{font-size:${u(25)}}
    .mroot{padding:${u(4)} ${u(5)} ${u(4)} ${u(20)}}
    .sources{flex-direction:column;left:${SIDE};top:${u(17)}}
  }`,
  // a phone: one column, the chips under the clock
  `@media (orientation:portrait){
    ${unit(100, 190)}
    .root{grid-template:"head" auto "therm" minmax(0,1.3fr) "light" minmax(${u(50)},1fr) "act" minmax(${u(23)},auto) "low" auto/minmax(0,1fr)}
    .root.with-cov{grid-template-areas:"head" "therm" "light" "cov" "act" "low";
      grid-template-rows:auto minmax(0,1.3fr) minmax(${u(50)},1fr) auto minmax(${u(23)},auto) auto}
    .cov{flex-direction:row;align-items:center}.cv-h{flex:1}.cov .cv-do{flex:1}
    .al-t{font-size:${u(26)}}.alarm.more{grid-template-rows:${TAP} auto minmax(0,1fr)}.al-tiles{flex:0 1 ${u(34)}}
    .both .al-c{grid-template-rows:auto auto}
    .head{flex-wrap:wrap}.when{flex:1 1 100%}.head .chips{flex:0 1 auto;flex-wrap:wrap;justify-content:flex-start;margin-left:0}
    .act{grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}
    .lights{grid-template:${TAP} minmax(0,1fr) minmax(0,1fr)/minmax(0,1fr)}
    .mroot{padding:${u(17)} ${u(6)} ${u(4)}}
    .sources{right:${SIDE};top:${TOP}}
    .movie{padding-top:${u(17)};overflow-y:auto}
  }`,
  // a tablet held upright has room for two columns, not for the stack
  `@media (orientation:portrait) and (min-aspect-ratio:3/5){
    ${unit(100, 150)}
    .root{grid-template:"head head" auto "therm light" minmax(0,1fr) "act act" minmax(${u(20)},auto) "low low" auto/minmax(0,1fr) minmax(0,1fr)}
    .root.with-cov{grid-template-areas:"head head" "therm light" "cov cov" "act act" "low low";
      grid-template-rows:auto minmax(0,1fr) auto minmax(${u(20)},auto) auto}
  }`,
].join('');
