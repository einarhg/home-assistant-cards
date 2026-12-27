// Climate on the map: the rooms in the colour of their reading (.sensors), and the side panel's room.

import { chartCss } from '../../features/climate/chart.ts';
import { climateRoomCss } from '../../features/climate/room.ts';
import { roomDaysCss } from '../../features/climate/rooms.ts';
import { FURNITURE_LINE } from '../../features/floorplan/artwork-styles.ts';
import { k, onlyFor, px } from '../../ui/styles.ts';

// A TV that is on, or has a film (map-part.ts), has a colour of its own on the other tabs. Here the room's colour shows through it too.
// The alpha of a room fades with its fill. A separate fill-opacity would jump to 1 on the way back to Home.
export const climateCss = `
  :host(:not(.climate)) .cm{display:none!important}
  :host(.climate) .rc{display:none!important}
  ${onlyFor('.sensors', `
    .floor{fill:color-mix(in srgb,var(--reading,rgba(255,255,255,.09)) 38%,transparent)}
    .floor.sel{fill:color-mix(in srgb,var(--reading,rgba(255,255,255,.09)) 58%,transparent)}
    :is(.glow,.fx){opacity:0;pointer-events:none}
    :is(.bulbs,.bulbh,.radglow,.tvl,.vtrail,.vdot,.steam,.shower,.spk,.bd,.cinema){display:none}
    .tv{stroke:${FURNITURE_LINE}!important;filter:none!important}
    .curt{pointer-events:none}
    .rchip.sm{opacity:.72}
    .rchip .v{font-size:max(13px,${k(18)});font-weight:600;height:auto}`)}
  @media(prefers-reduced-motion:reduce){.plan :is(.floor,.glow,.fx){transition:none}}
  ${chartCss}${climateRoomCss}${roomDaysCss}
  #climate-all .btn{width:100%}
  .over-climate .over-head{justify-content:space-between}
  .over-climate .pick{flex:0 1 ${px(500)}}
  .over-climate #climate-period{flex-basis:${px(280)};margin-left:auto}
  .over-climate .tiles{grid-auto-rows:minmax(150px,1fr);max-height:none}
  ${onlyFor(':host(:is(.isport,.stacked))', '#climate-view{order:1}')}
  ${onlyFor(':host(.stacked.narrow)', '.over-climate :is(.pick,#climate-period){flex:1 1 auto}')}
  ${onlyFor(':host(.isport)', `
    .over-climate .pick>button{font-size:13px;padding:0 2px}
    .over-climate #climate-period{flex:1 1 200px}
    .over-climate .tiles{grid-auto-rows:minmax(140px,1fr)}
    .rd{padding:10px 12px;gap:2px 8px}
    .rd small:not(.cr-none){display:none}
    .rd:not(.one) :is(.day-y,.day-x){display:none}
    .rd:not(.one) .day{display:block}
    .rd:not(.one) .day-in{height:calc(100% - 10px);margin:10px 0 0}`)}
`;
