// The Lights page's CSS: the shared house style, the rooms' bars and a room's lights, then the page itself.

import { closeCss } from '../../ui/close.ts';
import { cardCss, pageHeight, pillCss, roundButtonCss, screenCss } from '../../ui/styles.ts';
import { adjustCss } from '../../features/lights/adjust.ts';
import { pageWeatherCss } from '../../features/floorplan/outside/page-weather.ts';
import { roomHeadCss, roomLightsCss } from '../../features/lights/room.ts';
import { roomBarsCss } from '../../features/lights/rooms.ts';

export const CSS = [
  screenCss('button,select'),
  pageWeatherCss,
  `:host{--u:clamp(6px,.84vmin,8px);height:${pageHeight('100dvh', '56px')}}`,
  cardCss(),
  pillCss,
  roundButtonCss,
  roomLightsCss,
  roomHeadCss,
  roomBarsCss,
  adjustCss,
  closeCss,
  // The list of rooms and the open room side by side
  `.page{position:absolute;inset:clamp(12px,2.2vmin,20px);container-type:size}
  .split{position:relative;height:100%;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:16px}
  :is(.list,.detail){min-height:0;overflow:auto;scrollbar-width:none}
  .detail{display:flex;flex-direction:column;gap:14px}
  .detail>*{flex:none}
  .room .lamps+.scn{margin-top:12px}
  .back{display:none}
  .page .ttl{flex:none;font-size:17px;margin-bottom:12px}
  .ttl small{font-size:14px;font-weight:400;opacity:.7}
  .page .ttl .pill,.every .pill{height:44px;font-size:14px;border-radius:16px}
  .every{display:flex;flex-wrap:wrap;gap:8px}
  .every .pill{flex:1 0 0;min-width:min-content;padding:0 8px}
  .list{display:flex;flex-direction:column}
  .rooms{flex:1;gap:8px;grid-auto-rows:minmax(74px,104px)}`,
  // An unfolded phone: everything a little tighter, so the open room fits
  `@container(max-width:1100px){.every .pill{flex-basis:40%}}
  @container(min-width:600px) and (max-height:650px){
    .list{padding:12px}.rooms{gap:6px;grid-auto-rows:minmax(56px,1fr);--room-icon:40px;--room-lamp:27px}
    .page .ttl{margin-bottom:8px}
    .rooms .lvb{padding-block:2px;row-gap:1px}
    .detail{gap:10px}.detail .card{padding:12px 14px}
    .rh{margin-bottom:9px}.room .lamps .lvb{--lvb-h:46px}
    .detail>.card{padding:8px}.detail>.card .ttl{display:none}
    .every .pill{flex-basis:0;flex-direction:column;gap:3px;height:54px;font-size:11.5px;padding:0 2px}
    .every .pill ha-icon{--mdc-icon-size:20px}
  }
  @container(max-width:599px){
    .split{grid-template-columns:minmax(0,1fr)}
    .detail{position:absolute;inset:0;visibility:hidden;transform:translateX(30px);opacity:0;
      transition:transform .2s,opacity .2s,visibility .2s}
    .split.open .detail{visibility:visible;transform:none;opacity:1}
    .split.open .list{visibility:hidden}
    .detail .back{display:flex;width:44px;height:44px}
  }`,
].join('');
