// The Lights page's CSS: the shared house style, the rooms' bars and a room's lights, then the page itself.

import { buttonCss } from '../../ui/button.ts';
import { sectionCss } from '../../ui/section.ts';
import { selectorCss } from '../../ui/selector.ts';
import { cardCss, LOOSE, pageHeight, screenCss, SOFT, TYPE } from '../../ui/styles.ts';
import { adjustCss } from '../../features/lights/adjust.ts';
import { pageWeatherCss } from '../../features/floorplan/outside/page-weather.ts';
import { roomHeadCss, roomLightsCss } from '../../features/lights/room.ts';
import { roomBarsCss } from '../../features/lights/rooms.ts';

export const CSS = [
  screenCss('button,select'),
  pageWeatherCss,
  `:host{${LOOSE};height:${pageHeight('100dvh', '56px')}}`,
  cardCss,
  buttonCss,
  selectorCss,
  sectionCss,
  roomLightsCss,
  roomHeadCss,
  roomBarsCss,
  adjustCss,
  // The list of rooms and the open room side by side
  `.page{position:absolute;inset:clamp(12px,2.2vmin,20px);container-type:size}
  .split{position:relative;height:100%;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:10px}
  :is(.list,.detail){min-height:0;overflow:auto;scrollbar-width:none}
  .detail{display:flex;flex-direction:column;gap:10px}
  .detail>*{flex:none}
  .back{display:none}
  .page .ttl{flex:none}
  .list .ttl{font-size:${TYPE.title}}
  .ttl small{font-size:${TYPE.small};font-weight:400;color:${SOFT}}
  .every{display:flex;flex-wrap:wrap;gap:8px}
  .every .btn{flex:1 0 0;min-width:min-content;padding:0 8px}
  .list{display:flex;flex-direction:column}
  .rooms{flex:1;gap:8px;grid-auto-rows:minmax(74px,104px)}`,
  // An unfolded phone: everything a little tighter, so the open room fits
  `@container(max-width:1100px){.every .btn{flex-basis:40%}}
  @container(min-width:600px) and (max-height:650px){
    .list{padding:12px}.rooms{gap:6px;grid-auto-rows:minmax(56px,1fr);--room-lamp:27px}
    .page .ttl{margin-bottom:8px}
    .rooms .lvb{padding-block:2px;row-gap:1px}
    .detail{gap:10px}.detail .card{padding:12px 14px}
    .rh{margin-bottom:9px}.room .lamps .lvb{--lvb-h:46px}
    .detail>.card{padding:8px}.detail>.card .ttl{display:none}
    .every .btn{flex-basis:0;flex-direction:column;gap:3px;min-height:54px;font-size:11.5px;padding:0 2px}
  }
  @container(max-width:599px){
    .split{grid-template-columns:minmax(0,1fr)}
    .detail{position:absolute;inset:0;visibility:hidden;transform:translateX(30px);opacity:0;
      transition:transform .2s,opacity .2s,visibility .2s}
    .split.open .detail{visibility:visible;transform:none;opacity:1}
    .split.open .list{visibility:hidden}
    .detail .back{display:flex}
  }`,
].join('');
