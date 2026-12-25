// Climate on the map: the rooms in the colour of their reading (.sensors), and the side panel's room.

import { chartCss } from '../../features/climate/chart.ts';
import { climateRoomCss } from '../../features/climate/room.ts';
import { roomDaysCss } from '../../features/climate/rooms.ts';
import { FURNITURE_LINE } from '../../features/floorplan/artwork-styles.ts';
import { k, onlyFor, SKY_INK } from '../../ui/styles.ts';

// A TV that is on, or has a film (map-part.ts), has a colour of its own on the other tabs. Here the room's colour shows through it too.
// The alpha of a room fades with its fill. A separate fill-opacity would jump to 1 on the way back to Home.
export const climateCss = `
  :host(:not(.climate)) .cm{display:none!important}
  :host(.climate) .rc{display:none!important}
  ${onlyFor('.sensors', `
    .floor{fill:color-mix(in srgb,var(--reading,rgba(255,255,255,.09)) 38%,transparent)}
    .floor.sel{fill:color-mix(in srgb,var(--reading,rgba(255,255,255,.09)) 58%,transparent)}
    :is(.glow,.fx){opacity:0;pointer-events:none}
    :is(.bulbs,.bulbh,.radglow,.tvl,.vtrail,.vdot,.wxp,.steam,.shower,.spk,.bd,.cinema){display:none}
    .tv{stroke:${FURNITURE_LINE}!important;filter:none!important}
    .curt{pointer-events:none}
    .rchip{background:rgba(10,16,36,.78)}
    .rchip.sm{opacity:.72}
    .rchip .v{font-size:max(13px,${k(18)});font-weight:600;opacity:1;height:auto}`)}
  .sensors .rchip.sel{background:var(--map-accent)}
  @media(prefers-reduced-motion:reduce){.plan :is(.floor,.glow,.fx){transition:none}}
  ${chartCss}${climateRoomCss}${roomDaysCss}
  #climate-all{display:flex;gap:10px;flex:none}
  #climate-all:empty{display:none}
  [aria-expanded=true] .days polyline{stroke:${SKY_INK}}
  #climate-view{flex:none}
  #climate-view button{height:46px;font-size:15px}
  #climate-view:empty{display:none}
  #climate-room{flex:none;padding:18px}
  .over-climate .over-head{justify-content:space-between}
  .over-climate .seg{flex:0 1 520px;background:#141d38f2}
  .over-climate #climate-period{flex-basis:300px;margin-left:auto}
  .over-climate .seg button{height:40px;font-size:15px}
  .over-climate .tiles{grid-auto-rows:minmax(150px,1fr);max-height:none}
  ${onlyFor(':host(:is(.isport,.stacked))', `
    #climate-view{order:1}
    #climate-all .over-btn{min-height:46px}
    #climate-room{padding:8px 16px 16px}
    .cr-now{margin-top:0}
    .cr-target{margin:6px 0 14px}
    .cr-target span{margin-top:2px}`)}
  ${onlyFor(':host(:is(.isport,.medium))', '.cr-target .cr-step{width:56px;height:56px}\n.cr-target b{font-size:40px}')}
  ${onlyFor(':host(.stacked.narrow)', '.over-climate :is(.seg,#climate-period){flex:1 1 auto}')}
  ${onlyFor(':host(.isport)', `
    .over-climate .seg button{font-size:13px;padding:0 2px}
    .over-climate #climate-period{flex-grow:1}
    .over-climate .tiles{grid-auto-rows:minmax(140px,1fr)}
    .rd{padding:10px 12px;gap:2px 8px}
    .rd-n{font-size:15px}
    .rd-v{font-size:16px}
    .rd small:not(.cr-none){display:none}
    .rd :is(.day-y,.day-x){display:none}
    .rd .day{display:block}
    .rd .day-in{height:calc(100% - 10px);margin:10px 0 0}`)}
`;
