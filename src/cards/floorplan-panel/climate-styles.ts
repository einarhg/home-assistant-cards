// Climate on the map: the rooms in the colour of their reading (.sensors), and the side panel's room.

import { chartCss } from '../../features/climate/chart.ts';
import { climateRoomCss } from '../../features/climate/room.ts';
import { k, onlyFor } from '../../ui/styles.ts';

// The alpha of a room fades with its fill. A separate fill-opacity would jump to 1 on the way back to Home.
export const climateCss = `
  :host(:not(.climate)) .cm{display:none!important}
  :host(.climate) .rc{display:none!important}
  ${onlyFor('.sensors', `
    .floor{fill:color-mix(in srgb,var(--reading,rgba(255,255,255,.09)) 38%,transparent)}
    .floor.sel{fill:color-mix(in srgb,var(--reading,rgba(255,255,255,.09)) 58%,transparent)}
    :is(.glow,.fx){opacity:0;pointer-events:none}
    :is(.bulbs,.bulbh,.radglow,.tvl,.vtrail,.vdot,.wxp,.steam,.shower,.spk,.bd,.cinema){display:none}
    .curt{pointer-events:none}
    .rchip{background:rgba(10,16,36,.78)}
    .rchip.sm{opacity:.72}
    .rchip .v{font-size:max(13px,${k(18)});font-weight:600;opacity:1;height:auto}`)}
  .sensors .rchip.sel{background:var(--map-accent)}
  @media(prefers-reduced-motion:reduce){.plan :is(.floor,.glow,.fx){transition:none}}
  ${chartCss}${climateRoomCss}
  #climate-view{flex:none}
  #climate-view button{height:46px;font-size:15px}
  #climate-view:empty{display:none}
  #climate-room{flex:none;padding:18px}
`;
