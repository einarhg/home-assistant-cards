// The room panel's CSS: the shared house style, then each page. Made for a small landscape wall panel (about
// 667 × 375): nothing scrolls, what you tap is 12.8 units (48 px there), text is 3.2 units (12 px) or more. Sizes are
// in units of --u, which follows the card's own size, so it all scales with the screen. Portrait (a phone) stacks the
// same parts.

import { openBarCss } from '../../ui/open-bar.ts';
import { dialGlowCss } from '../../features/climate/dial.ts';
import { pageWeatherCss } from '../../features/floorplan/outside/page-weather.ts';
import { playerCss, playerPageCss, playerStripCss } from '../../features/music/music.ts';
import { restingCss } from '../../features/photos/resting.ts';
import { breathing } from '../../ui/beat.ts';
import { buttonCss } from '../../ui/button.ts';
import { cardLevelCss, levelBarRowCss, levelBarTallCss } from '../../ui/level-bar.ts';
import { selectorCss } from '../../ui/selector.ts';
import { animationsCss, cardCss, chipsCss, dangerCss, EDGE, headerCss, LOOSE, PULSE, px, screenCss, SOFT, TYPE, u } from '../../ui/styles.ts';
import { SHORT, WHOLE } from './space.ts';

/** The light round the chip that says that laundry is waiting. */
const WAITS = breathing('lwglow', 0.25, (strength) => `box-shadow:0 0 ${u(2.5)} rgba(245,182,110,${+(0.45 * strength).toFixed(4)})`);
/** The height of a button, and the row a back button takes at the top left. */
const TAP = `max(44px,${u(12.8)})`;
const TOP = u(2.2);
const SIDE = u(2.4);
/** Each page's unit: the largest that still gives it the `across` by `down` units it is drawn for. A pixel of its parts is one of a panel 375 high. */
const unit = (across: number, down: number, pages = ':is(.root,.lights,.covers,.alarm,.movie,.rest,.mroot,.artbg,.back,.sources,.danger,.toast)') =>
  `${pages}{--u:min(${(100 / across).toFixed(3)}cqw,${(100 / down).toFixed(3)}cqh);--s:calc(var(--u)*.26667)}`;

export const CSS = [
  screenCss(),
  pageWeatherCss,
  // Its buttons stand on the page.
  // On the lowest screens it is as high as they are: below its edge nobody would look for a button.
  `:host{container-type:size;min-height:260px;${LOOSE}}`,
  // Nothing behind it scrolls, so a finger that rolls is a tap (ui/sure-tap.ts). Its lists scroll all the same.
  ':host(.whole){touch-action:none}',
  animationsCss, cardCss, headerCss, chipsCss, buttonCss, selectorCss, dangerCss,
  levelBarRowCss,
  levelBarTallCss,
  playerCss,
  playerPageCss,
  playerStripCss,
  openBarCss,

  // --- home: the header ---
  `.root{position:absolute;top:0;left:0;right:0;bottom:0;padding:${TOP} ${SIDE} ${SIDE};display:grid;gap:${u(1.9)}}`,
  '.glow{position:absolute;top:0;left:0;right:0;bottom:0;transition:background 1.2s}',
  '.root .card{min-height:0}',
  `.head{grid-area:head;flex-wrap:nowrap;gap:${u(2.6)}}`,
  // The clock keeps its width. With many chips the date gives way first, then the chips' words. Without room for its longest word the date goes
  // to a second row, which doesn't show: a part of a word says nothing.
  `.when{flex:1 1 0;min-width:min-content;display:flex;flex-wrap:wrap;align-items:center;gap:0 ${u(2.6)};height:${u(12.8)};overflow:hidden}`,
  `.head .h1{font-size:${u(12.6)};line-height:.9}`,
  '.clk small{font-size:.4em;letter-spacing:0;font-weight:400}',
  `.head .h2{flex:1 1 0;min-width:min-content;max-height:100%;margin:0;font-size:${u(3.9)}}.head :is(.h1,.h2){min-height:${u(12.8)};align-content:center}`,
  '.head .chips{flex:0 1 auto;flex-wrap:nowrap}',
  '.head :is(.chip,.btn){flex:0 1 auto;min-width:0;overflow:hidden;white-space:normal;text-align:left}',
  `.head .btn:not(.round){padding:0 ${px(12)};gap:${px(6)}}`,
  // On the smallest panels everything gets smaller, but not what a finger has to hit: a small button takes a tap beside it too.
  ':where(.btn,.lvb-i){position:relative}',
  'button:is(.btn,.lvb-i):not(.chip)::before{content:"";position:absolute;inset:min(0px,calc((100% - 44px)/2))}',
  '.head button:is(.chip,.btn),.ctl .pick>button{min-width:44px;min-height:44px}',
  '.head .chip[class=chip]{flex:none}', // a reading, such as the weather's
  // the Laundry waiting chip glows
  `.lwp{animation:${WAITS.run}}${WAITS.keyframes}`,

  // --- home: thermostat ---
  `.therm{grid-area:therm;display:flex;flex-direction:column;padding:${u(1.6)} ${u(1.8)}}`,
  '.hit{cursor:grab;touch-action:none}',
  '.dial{flex:1;min-height:0;position:relative}',
  '.dial svg{position:absolute;top:0;left:0;width:100%;height:100%}',
  `.ctl{display:flex;align-items:center;gap:${px(6)}}`,
  `.ctl .btn.round{width:${TAP};height:${TAP}}`,
  '.tall{flex-wrap:wrap;justify-content:space-evenly}.tall .modes{flex:1 0 100%}',
  '.modes{flex:1}.modes.btn{flex:none;margin-left:auto}',
  `.modes>.mode{padding:0;min-width:${px(44)};min-height:${px(44)}}`,
  `.modes ha-icon{--mdc-icon-size:${px(24)}}`,
  // its glow, and that of the bulb
  `.shine{animation:${PULSE.run}}`,
  dialGlowCss,

  // --- home: the light: a dimmer over the tile's whole top, its lamps, two scenes ---
  `.light{grid-area:light;display:flex;flex-direction:column;gap:${u(1.8)};padding:0 0 ${u(2)};overflow:hidden}`,
  `.light>button,.light>.scenes{flex:none;margin:0 ${u(2)}}`,
  `.light .lvb{flex:1;--lvb-i:${u(17)};column-gap:${u(1.6)};padding:0 ${u(2)};border-width:0 0 1px;border-radius:0;border-color:${EDGE};background:none}`,
  cardLevelCss('.light .lvb'),
  `.light .lvb>b{background:rgba(var(--lc),.3);box-shadow:inset 0 ${px(-3)} 0 rgb(var(--lc))}`,
  '.bulb{width:100%;height:100%;display:block}',
  `.light .lvb-n{font-weight:600}`,
  `.light .lvb-v{font-size:${u(10.4)};font-weight:300;line-height:1.05}.light .long .lvb-v{font-size:${u(6)};line-height:1.3}`,
  `.lamps{justify-content:space-between;height:${TAP};padding:0 ${u(1.4)} 0 ${u(1.8)}}`,
  // As many as fit beside each other, whole. The page behind it has them all.
  `.each{flex:1;min-width:0;display:flex;flex-wrap:wrap;justify-content:space-between;height:${u(6.6)};overflow:hidden}`,
  `.lamp{flex:none;width:${u(5.2)};height:${u(5.2)};margin:${u(.7)} 0;border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.5}`,
  `.lamp ha-icon{--mdc-icon-size:${u(4.7)}}`,
  '.lamp.on{opacity:1;color:rgb(var(--lc));background:rgba(var(--lc),.2)}',
  '.lamp.na{opacity:.18}',
  `.lamps .go{flex:none;--mdc-icon-size:${px(20)};color:${SOFT}}`,
  `.scenes{display:flex;gap:${u(1.6)}}.scenes .btn{flex:1;min-height:${TAP}}`,

  // --- home: the buttons, and the low tile (humidity, or the one-row player) ---
  `.act{grid-area:act;display:grid;gap:${u(1.9)}}`,
  // They fill their place: there is no card below them that would take some of it.
  `.act .btn{min-width:0;min-height:0;padding-block:${px(3)}}.act:not(.rows) .btn{gap:${px(2)}}`,
  `.low{grid-area:low;height:${u(19.4)};display:flex;align-items:center;gap:${u(2)};padding:${u(1.6)} ${u(2)}}`,
  '.hv{flex:none}',
  `.hv b{display:block;font-size:${u(7.6)};font-weight:300;line-height:1}`,
  `.hv span{font-size:${TYPE.small};color:${SOFT}}`,
  `.spark{flex:1;height:${u(13)};min-width:0}`,
  '.spark svg{width:100%;height:100%;display:block}',

  // --- home: the curtains: their name (opens the page with each), how far each is open, and open, stop and close ---
  `.cov{grid-area:cov;display:flex;flex-direction:column;gap:${u(1.4)};padding:${u(1.4)} ${u(1.8)} ${u(1.8)}}`,
  `.cv-h{display:flex;align-items:center;gap:${u(1.8)};min-height:${u(11.8)};width:100%;min-width:0;text-align:left}`,
  `.cv-h ha-icon{flex:none;--mdc-icon-size:${u(6.6)}}.cv-h .go{--mdc-icon-size:${px(20)};color:${SOFT}}`,
  `.cv-n{flex:1;min-width:0;display:flex;flex-direction:column;gap:${u(1)}}`,
  `.cv-n b{font-size:${TYPE.words};font-weight:600;line-height:1.15;overflow:hidden;text-overflow:ellipsis}.minis{display:flex;gap:${u(1.2)}}`,
  `.cov .mini,.cv .mini{flex:1 1 0;min-width:0;max-width:none}.cv .mini{flex:none;width:100%}`,
  `.cv-do{display:flex;gap:${u(1.6)}}.cv-do .btn{flex:1;min-height:${TAP};padding:0}.cv-do ha-icon{--mdc-icon-size:${px(24)}}`,

  restingCss,

  // --- the other pages: a back button at the top left ---
  `.back{position:absolute;z-index:3;top:${TOP};left:${SIDE};width:${TAP};height:${TAP}}`,

  // lights: each lamp's bar on the left, warmth and scenes on the right
  `.lights{position:absolute;top:0;left:0;right:0;bottom:0;padding:${TOP} ${SIDE} ${SIDE};display:grid;gap:${u(2.2)} ${u(3)}}`,
  `.lh{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:${u(2)};padding-left:${u(16)};
    font-size:${TYPE.page};white-space:nowrap}`,
  '.lh b{font-weight:600;overflow:hidden;text-overflow:ellipsis}',
  `.lh span{font-size:${TYPE.words};color:${SOFT}}`,
  `.lgrid,.lsc{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(0,1fr);gap:${u(1.8)};min-height:0}`,
  '.lgrid{grid-auto-rows:minmax(48px,1fr);overflow-y:auto;scroll-padding-bottom:50px}',
  '.lgrid .btn{position:sticky;bottom:0;z-index:2;background-color:#253751}',
  `.lgrid .lvb{padding:0 ${u(1.6)} 0 ${u(1)}}`,
  // Its bar ends beside it, so it takes the more of the other side.
  '.lgrid .lvb-i::before{inset-inline:min(0px,calc((100% - 44px)/4)) min(0px,calc(100% - 44px))}',
  `.lgrid .lvb-i ha-icon{--mdc-icon-size:${px(24)}}`,
  '.lights .btn{min-width:0;min-height:0}',
  `.lside{display:flex;flex-direction:column;gap:${u(1.8)};min-height:0}`,
  `.lsc{flex:1;grid-template-rows:repeat(4,minmax(0,1fr))}.lsc .btn:not(.tile){justify-content:flex-start;padding:0 ${u(1.8)}}`,
  `.lsc .btn.tile{gap:${u(.6)};padding:0 ${u(.4)};font-size:max(11px,${px(12)});line-height:1.15}`,
  `.lsc .btn.tile ha-icon{--mdc-icon-size:${px(19)}}`,
  '.lsc .btn.tile span{max-width:100%;max-height:2.3em;overflow:hidden;text-overflow:ellipsis}',
  // the warmth bar shows only its scale, the mark and its name at the right
  `.warm{flex:none;--lvb-h:${u(13.4)};grid-template-columns:minmax(0,1fr);padding:0 ${u(3)};touch-action:none}`,
  '.warm :is(.lvb-i,.lvb-v){display:none}.warm .lvb-n{text-align:right}',
  '.warm.dis{opacity:.35;pointer-events:none}',

  // the curtains: a row for each
  `.covers,.alarm{position:absolute;top:0;left:0;right:0;bottom:0;padding:${TOP} ${SIDE} ${SIDE};display:grid;gap:${u(2.2)};
    grid-template:${TAP} minmax(0,1fr)/minmax(0,1fr)}`,
  `.cv-each{display:grid;gap:${u(1.9)};grid-auto-rows:minmax(0,${u(24)});align-content:center}.cv-each.two{grid-template-columns:repeat(2,minmax(0,1fr))}`,
  `.cv{display:flex;align-items:center;gap:${u(2.6)};padding:0 ${u(2.6)}}.cv>ha-icon{flex:none;--mdc-icon-size:${u(7.4)}}`,
  `.cv-n small{font-size:${TYPE.small};color:${SOFT}}.cv .cv-do{flex:0 1 ${u(56)}}.two .cv .cv-do{flex-basis:${u(40)}}.cv.na>:not(.cv-do){opacity:.45}`,

  // the alarm: its time, large, then the steps and the switch
  `.al-cs{min-height:0;display:grid;gap:${u(2.2)}}`,
  `.al-c{min-height:0;display:grid;grid-template-rows:minmax(0,1fr) auto auto;justify-items:center;align-items:center;gap:${u(3)}}`,
  `.al-t{font-size:${u(34)};font-weight:300;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap;opacity:.5;transition:opacity .3s}`,
  '.al-c.on .al-t{opacity:1}.al-t small{font-size:.4em;font-weight:400}',
  `.al-steps{display:flex;flex-wrap:wrap;justify-content:center;gap:${u(3)} ${u(8)}}`,
  `.al-step{display:flex;align-items:center;gap:${u(2)};font-size:${TYPE.words}}.al-step span{min-width:${u(13)};text-align:center;white-space:nowrap}`,
  '.al-step .btn{flex:none}',
  `.al-on{min-width:${u(62)}}`,
  '.alarm .dis{opacity:.35;pointer-events:none}',
  // two clocks: each a card, with its switch beside the time
  `.both .al-c{grid-template:minmax(0,1fr) auto/auto minmax(0,1fr);gap:${u(1.2)} ${u(2)};padding:${u(1.4)} ${u(2.4)} ${u(1.8)}}`,
  `.both .al-t{font-size:${u(15)};justify-self:start}.both .al-on{grid-area:1/2;justify-self:end;min-width:0;max-width:100%}`,
  '.both .al-on span{display:grid;text-align:left;line-height:1.15}',
  `.both .al-steps{grid-column:1/-1;justify-self:stretch;flex-wrap:nowrap;justify-content:space-between;gap:${u(2)}}`,
  `.both .al-step{gap:${u(1)}}.both .al-step span{min-width:${u(11)}}.both .al-step .btn.round{width:${TAP};height:${TAP}}`,
  // what it does: a tile for the curtains and one for the lights, how bright and how slowly
  `.al-does{min-height:0;display:flex;flex-direction:column;gap:${u(2.2)}}`,
  `.al-tiles{flex:1;min-height:0;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:${u(2.2)}}`,
  '.al-tiles .btn{min-width:0;min-height:0}',
  `.al-does .lvb{flex:none;--lvb-h:${u(16)};touch-action:none}`,

  // more: what a low screen has no room for on Home
  `.rest{position:absolute;top:0;left:0;right:0;bottom:0;padding:${TOP} ${SIDE} ${SIDE};display:flex;flex-direction:column;gap:${u(2.2)}}`,
  `.rest .lh{flex:none;height:${TAP}}.rest .act{flex:1;min-height:0;grid-template-columns:repeat(auto-fit,minmax(${u(38)},1fr));grid-auto-rows:minmax(0,1fr)}`,
  '.rest :is(.scenes,.low){flex:none}',

  // Movie night: the shared menu, which fills this
  `.movie{position:absolute;top:0;left:0;right:0;bottom:0;padding:${TOP} ${u(3)} ${u(3)}}`,

  // music: the shared player, big, over the blurred cover art; Plex or music under the back button
  '.mroot{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center}',
  `.artbg{position:absolute;top:-6%;left:-6%;right:-6%;bottom:-6%;background-size:cover;background-position:center;
    -webkit-filter:blur(${u(5)}) brightness(.4);filter:blur(${u(5)}) brightness(.4)}`,
  `.sources{position:absolute;z-index:3;display:flex;gap:${u(1.8)}}`,
  `.sources .btn{width:${TAP};height:${TAP}}`,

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
    :host(.short) .act .btn{gap:${u(.4)};padding:${u(.6)} ${u(1)};font-size:${px(13.5)};line-height:1.12}
    :host(.short) .act .btn ha-icon{--mdc-icon-size:${px(21)}}:host(.short) .act .btn small{font-size:${px(12)}}
    :host(.short) .ctl{flex-wrap:wrap;justify-content:space-evenly}
    .rows .btn{display:grid;grid-template-columns:auto minmax(0,1fr);align-content:center;align-items:center;gap:0 ${u(2)};
      padding:${u(1)} ${u(2)};text-align:left}
    .rows .btn ha-icon,.rows .btn span:last-child{grid-row:1/3}
    .act.two{grid-template-columns:repeat(2,minmax(0,1fr))}.two .btn{font-size:${px(13)};line-height:1.15}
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
    .head{flex-wrap:wrap}.when{flex:1 1 100%;height:auto}.head .chips{flex:0 1 auto;flex-wrap:wrap;justify-content:flex-start;margin-left:0}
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
