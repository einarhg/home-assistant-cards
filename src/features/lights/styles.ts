// The lights panel's CSS: the shared house style, then its own parts (the list of rooms, the open room with its
// light tiles, the adjust sheet's colour controls).

import { levelBarRowCss } from '../../ui/level-bar.ts';
import { cardCss, framedCss, headerHeight, labelCss, pillCss, SKY, roundButtonCss, screenCss, selectCss, sheetCss, toastCss, u } from '../../ui/styles.ts';

export const CSS = [
  screenCss('button,select'),
  `:host{--u:clamp(6px,.84vmin,8px);height:calc(100dvh - ${headerHeight('56px')})}`,
  framedCss,
  cardCss(),
  labelCss,
  pillCss,
  roundButtonCss,
  levelBarRowCss,
  selectCss,
  sheetCss,
  toastCss,
  // The open room: header row (icon, name, adjust, power), brightness, scenes, light tiles
  '.room{transition:border-color .4s}',
  '.room.on{border-color:color-mix(in srgb,var(--g) 35%,rgba(255,255,255,.12))}',
  `.rh{display:flex;align-items:center;gap:${u(1.4)}}`,
  `.ri{width:${u(7.6)};height:${u(7.6)};border-radius:50%;display:flex;align-items:center;justify-content:center;
    background:rgba(255,255,255,.08);flex:none;transition:background .4s,box-shadow .4s}`,
  `.ri ha-icon{--mdc-icon-size:${u(3.6)};opacity:.7}`,
  `.room.on .ri{background:color-mix(in srgb,var(--g) 28%,transparent);box-shadow:0 0 ${u(1.8)} color-mix(in srgb,var(--g) 35%,transparent)}`,
  '.room.on .ri ha-icon{opacity:1;color:var(--g)}',
  '.rt{flex:1;min-width:0;cursor:pointer}',
  `.rt b{display:block;font-size:${u(2.8)};font-weight:600}`,
  `.rt span{font-size:${u(2)};opacity:.65}`,
  `.pw{width:${u(7.6)};height:${u(7.6)};border-radius:50%;background:rgba(255,255,255,.1);color:rgba(255,255,255,.6);
    display:flex;align-items:center;justify-content:center;flex:none;
    transition:background .4s,color .4s,box-shadow .4s,scale .12s}`,
  `.pw ha-icon{--mdc-icon-size:${u(3.6)}}`,
  `.pw.on{background:var(--g);color:#1a1208;box-shadow:0 0 ${u(2.4)} color-mix(in srgb,var(--g) 60%,transparent)}`,
  '.pw:active{scale:.9}',
  // brightness, warmth and colour: the shared level bar
  `.room>.lvb{margin-top:${u(1.8)}}.sheet .lvb{margin-top:${u(1.6)}}`,
  `.scn{display:grid;grid-template-columns:repeat(auto-fill,minmax(${u(20)},1fr));gap:${u(0.8)};margin-top:${u(1.6)}}`,
  '.scn .pill{width:100%}',
  '.sc ha-icon{opacity:.8}',
  // Light tiles: a fill as wide as the brightness, the bulb in a round well
  `.lts{display:grid;grid-template-columns:repeat(auto-fill,minmax(${u(24)},1fr));gap:${u(0.8)};margin-top:${u(1.6)}}`,
  `.lt{position:relative;display:flex;align-items:center;gap:${u(1.2)};min-height:${u(7)};
    padding:${u(0.8)} ${u(0.8)} ${u(0.8)} ${u(1.1)};border-radius:${u(2.2)};background:rgba(255,255,255,.05);
    border:1px solid rgba(255,255,255,.07);cursor:pointer;min-width:0;
    transition:background .4s,border-color .4s,scale .12s}`,
  '.lt:active{scale:.96}',
  `.lt.on{background:linear-gradient(90deg,color-mix(in srgb,var(--g) 26%,transparent),color-mix(in srgb,var(--g) 8%,transparent));
    border-color:color-mix(in srgb,var(--g) 38%,transparent)}`,
  '.lt.na{opacity:.4}',
  `.dot{width:${u(4.6)};height:${u(4.6)};border-radius:50%;flex:none;display:flex;align-items:center;
    justify-content:center;background:rgba(255,255,255,.08);transition:background .4s,box-shadow .4s}`,
  `.dot ha-icon{--mdc-icon-size:${u(2.6)};opacity:.6}`,
  `.lt.on .dot{background:color-mix(in srgb,var(--g) 30%,transparent);box-shadow:0 0 ${u(1.8)} color-mix(in srgb,var(--g) 40%,transparent)}`,
  '.lt.on .dot ha-icon{color:var(--g);opacity:1}',
  '.lx{flex:1;min-width:0}',
  `.ln{font-size:${u(2)};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.lp{font-size:${u(1.7)};opacity:.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.lt .tb{width:${u(5)};height:${u(5)};background:none}`,
  `.lt .tb ha-icon{--mdc-icon-size:${u(2.8)};opacity:.65}`,
  // Adjust sheet: header, white and colour buttons, effect list
  `.sh{display:flex;align-items:center;gap:${u(1.4)};padding-right:${u(7)}}`,
  `.sh .rt b{font-size:${u(3.2)}}`,
  `.sheet .lbl{margin-top:${u(2.4)}}`,
  `.sw{display:flex;flex-wrap:wrap;gap:${u(1)};margin-top:${u(1.2)}}`,
  `.swb{width:${u(6.4)};height:${u(6.4)};border-radius:50%;border:2px solid rgba(255,255,255,.25);transition:scale .12s}`,
  '.swb:active{scale:.88}',
  `.wb{display:flex;gap:${u(0.8)};margin-top:${u(1.2)}}`,
  `.wb button{flex:1;height:${u(5.4)};border-radius:${u(2.7)};font-size:${u(2)};font-weight:600;color:#111}`,
  `.selw{margin-top:${u(1)}}`,
  `.room.on{background:radial-gradient(ellipse at top left,color-mix(in srgb,var(--g) 16%,transparent),transparent 68%),#101d34dc}
  .room :is(.rb,.pw,.pill,.tb){min-width:44px;min-height:44px}
  .room .rt b{font-size:20px}.room .rt span,.room .lp{font-size:13px}
  .room .ln,.room .scn .pill{font-size:14px}
  .room .lvb{--lvb-h:52px;border-radius:15px}
  .room .lt{border-radius:15px;min-height:58px}
  .room .scn{grid-template-columns:repeat(auto-fill,minmax(120px,1fr))}
  .room .lts{grid-template-columns:repeat(auto-fill,minmax(190px,1fr))}`,
  // The page: the list of rooms and the open room side by side
  `.page{position:absolute;inset:0;container-type:size}
  :host(:not([framed])) .page{inset:clamp(12px,2.2vmin,20px)}
  .split{position:relative;height:100%;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:16px}
  :is(.list,.detail){min-height:0;overflow:auto;scrollbar-width:none}
  .detail{display:flex;flex-direction:column;gap:14px}
  .detail>*{flex:none}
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
  `@container(max-width:1100px){
    .every{grid-template-columns:1fr 1fr}
    .room .scn{grid-template-columns:repeat(3,minmax(0,1fr))}
    .room .scn .pill{padding:0 6px;font-size:13px}
    .room .scn .pill ha-icon{display:none}
  }
  @container(min-width:600px) and (max-height:650px){
    .list{padding:12px}.rows{gap:6px}
    .page .ttl{margin-bottom:8px}
    .rows .lvb{min-height:52px;padding-block:3px}
    .rows .lvb-n small{margin-top:0}
    .fx{width:26px;height:26px}.fx ha-icon{--mdc-icon-size:16px}
    .detail{gap:10px}.detail .card{padding:12px 14px}
    .room .lvb{--lvb-h:48px;margin-top:10px}.room :is(.scn,.lts){margin-top:9px;gap:6px}
    .room .lts{grid-template-columns:1fr 1fr}.room .lt{min-height:50px}
    .detail>.card{padding:8px}.detail>.card .ttl{display:none}
    .every{grid-template-columns:repeat(4,1fr)}
    .every .pill{flex-direction:column;gap:3px;height:54px;font-size:11.5px;padding:0 2px}
    .every .pill ha-icon{--mdc-icon-size:20px}
  }
  @container(max-width:599px){
    .split{grid-template-columns:minmax(0,1fr)}
    .detail{position:absolute;inset:0;background:#0a1128;visibility:hidden;transform:translateX(30px);opacity:0;
      transition:transform .2s,opacity .2s,visibility .2s}
    .split.open .detail{visibility:visible;transform:none;opacity:1}
    .split.open .list{visibility:hidden}
    .detail .back{display:flex;width:44px;height:44px}
    .room .lts{grid-template-columns:1fr 1fr}
  }`,
].join('');
