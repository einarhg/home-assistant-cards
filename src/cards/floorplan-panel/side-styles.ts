// The side panel: music, the weather and the home's buttons.

import { playerCss } from '../../features/music/music.ts';
import { AMBER } from '../../ui/colors.ts';
import { EDGE, px, SKY, SOFT, TYPE } from '../../ui/styles.ts';

export const sideCss = [
  // Music: the shared player
  playerCss,
  '#rc-mu .pl{max-width:none}',
  '.fx:active,.bd:active,.spk:active,.rchip:active{scale:.92}',
  '.side{display:none}',
  `.main{flex:1 1 auto;display:flex;gap:${px(14)};min-height:0}`,
  `:host(.v2) .side{display:flex;flex-direction:column;gap:${px(12)}}`,
  ':host(.v2:not(.isport)) .side{flex:0 0 var(--rail-width);min-height:0}',
  ':host(.v2.isport) .main{flex-direction:column}',
  '.rc-grow{flex:1 1 auto;min-width:0}',
  '@keyframes sfade{from{opacity:0}}',
  // A card with nothing in it isn't there
  '.side>:empty{display:none!important}',
  // Weather: now, the next hours, the next days
  `#rc-wx{display:flex;flex-direction:column;gap:${px(12)};overflow:hidden;font-variant-numeric:tabular-nums}`,
  `.wx-now{display:flex;align-items:center;gap:${px(12)};cursor:pointer}`,
  `.wx-now>ha-icon{--mdc-icon-size:${px(34)};flex:none;color:${SKY}}`,
  `.wx-t{font-size:${TYPE.number};font-weight:350;line-height:1;flex:none}`,
  `.wx-c{font-size:${TYPE.words};font-weight:600}`,
  `.rc-s{font-size:${TYPE.small};color:${SOFT};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  '.wx-now .rc-s{white-space:normal}', // the wind and the humidity are longer in other languages
  `.wx-hrs{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));padding:${px(10)} 0;border:solid ${EDGE};border-width:1px 0}`,
  `.wx-h{display:flex;flex-direction:column;align-items:center;gap:${px(4)};font-size:${px(12)};line-height:1.2}`,
  `.wx-h>span:first-child{color:${SOFT}}`,
  `.wx-h b{font-weight:600;font-size:${TYPE.small}}`,
  `:is(.wx-h,.wx-d)>ha-icon{color:#d5eaff;--mdc-icon-size:${px(20)}}`,
  `.wx-h i{font-style:normal;color:${SKY};min-height:1.2em}`,
  // Wind: an arrow the way it blows and the speed, under each hour and at the end of each day
  `.wx-w{display:flex;align-items:center;gap:${px(2)};min-height:1.2em;color:${SOFT}}`,
  `.wx-w.strong{color:${AMBER}}`,
  `.wx-w ha-icon{--mdc-icon-size:${px(10)};flex:none}`,
  `.wx-days{display:flex;flex-direction:column;gap:${px(6)}}`,
  `.wx-d{display:grid;grid-template-columns:${px(50)} ${px(22)} ${px(30)} minmax(0,1fr) ${px(30)};align-items:center;gap:${px(8)};font-size:${TYPE.small}}`,
  `.wx-d:has(.wx-w){grid-template-columns:${px(50)} ${px(22)} ${px(30)} minmax(0,1fr) ${px(30)} ${px(34)}}`,
  `.wx-lo{color:${SOFT};text-align:right}`,
  '.wx-hi{font-weight:600}',
  `.wx-bar{position:relative;height:${px(4)};border-radius:${px(3)};background:#ffffff24}`,
  `.wx-bar i{position:absolute;top:0;bottom:0;min-width:${px(5)};border-radius:inherit;background:linear-gradient(90deg,${SKY},#fcd38d)}`,
].join('');
