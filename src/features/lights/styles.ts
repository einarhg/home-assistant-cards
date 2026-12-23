// The lights panel's CSS: the shared house style and a room's lights, then its own parts (the open room's head, the list).

import { closeCss } from '../../ui/close.ts';
import { cardCss, framedCss, headerHeight, pillCss, SKY, roundButtonCss, screenCss, toastCss } from '../../ui/styles.ts';
import { adjustCss } from './adjust.ts';
import { roomLightsCss } from './room.ts';

export const CSS = [
  screenCss('button,select'),
  `:host{--u:clamp(6px,.84vmin,8px);height:calc(100dvh - ${headerHeight('56px')})}`,
  framedCss,
  cardCss(),
  pillCss,
  roundButtonCss,
  roomLightsCss,
  adjustCss,
  closeCss,
  toastCss,
  // The open room: its head, then its lamps and scenes
  `.rh{display:flex;align-items:center;gap:12px;margin-bottom:14px}
  .ri{flex:none;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.08);
    --mdc-icon-size:24px;transition:background .4s}
  .ri ha-icon{opacity:.7}
  .ri.on{background:color-mix(in srgb,var(--g) 28%,transparent);color:var(--g)}
  .ri.on ha-icon{opacity:1}
  .rt{flex:1;min-width:0}
  .rt b{display:block;font-size:20px;font-weight:600}
  .rt span{font-size:14px;opacity:.7}`,
  // The page: the list of rooms and the open room side by side
  `.page{position:absolute;inset:0;container-type:size}
  :host(:not([framed])) .page{inset:clamp(12px,2.2vmin,20px)}
  .split{position:relative;height:100%;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:16px}
  :is(.list,.detail){min-height:0;overflow:auto;scrollbar-width:none}
  .detail{display:flex;flex-direction:column;gap:14px}
  .detail>*{flex:none}
  .room .lamps+.scn{margin-top:12px}
  .back{display:none}
  .page .ttl{font-size:17px;margin-bottom:12px}
  .ttl small{font-size:14px;font-weight:400;opacity:.7}
  .page .ttl .pill,.every .pill{height:44px;font-size:14px;border-radius:16px}
  .every{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
  .every .pill{padding:0 8px}`,
  // a row of the list: its icon switches the room, the small buttons its lamps
  `.list{--u:clamp(7px,.92vmin,10px);display:flex;flex-direction:column}
  .rows{flex:1;display:flex;flex-direction:column;gap:calc(var(--u)*.8)}
  .rows .lvb{flex:1 0 auto;grid-template-columns:44px minmax(0,1fr) auto;max-height:104px;min-height:62px;padding-left:8px}
  .rows .lvb.sel{outline:2px solid ${SKY};outline-offset:-1px}
  .rows .lvb-i{width:44px;height:44px}
  .rows .lvb-n{font-size:max(15px,calc(var(--u)*1.8));opacity:1}
  .rows .lvb-n small{display:flex;flex-wrap:wrap;gap:3px;margin-top:3px;opacity:1}
  .rows .lvb-v{font-size:max(15px,calc(var(--u)*1.9))}
  .fx{width:max(30px,calc(var(--u)*3.2));height:max(30px,calc(var(--u)*3.2));border-radius:50%;display:flex;
    align-items:center;justify-content:center;opacity:.42;transition:background .3s,opacity .3s}
  .fx ha-icon{--mdc-icon-size:18px}
  .fx.on{opacity:1;color:rgb(var(--fc));background:rgba(var(--fc),.2)}.fx.na{opacity:.15}
  :is(.rows .lvb,button):focus-visible{outline:2px solid ${SKY};outline-offset:2px}`,
  // An unfolded phone: everything a little tighter, so the open room fits
  `@container(max-width:1100px){.every{grid-template-columns:1fr 1fr}}
  @container(min-width:600px) and (max-height:650px){
    .list{padding:12px}.rows{gap:6px}
    .page .ttl{margin-bottom:8px}
    .rows .lvb{min-height:52px;padding-block:3px}
    .rows .lvb-n small{margin-top:0}
    .fx{width:26px;height:26px}.fx ha-icon{--mdc-icon-size:16px}
    .detail{gap:10px}.detail .card{padding:12px 14px}
    .rh{margin-bottom:9px}.room .lamps .lvb{--lvb-h:46px}
    .detail>.card{padding:8px}.detail>.card .ttl{display:none}
    .every{grid-template-columns:repeat(4,1fr)}
    .every .pill{flex-direction:column;gap:3px;height:54px;font-size:11.5px;padding:0 2px}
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
