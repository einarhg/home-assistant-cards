// Security and Energy: the devices of the open one in the side panel in place of Home's cards. On the plan the lamps step back, and of the
// badges only those of its devices show.

import { DEVICE_TABS } from '../../home/settings.ts';
import { deviceListCss } from '../../features/device-list/styles.ts';
import { energyCss } from '../../features/energy/view.ts';
import { guardsCss } from '../../features/warnings/guards.ts';
import { onlyFor, px } from '../../ui/styles.ts';

const ITS = DEVICE_TABS.map((tab) => `.${tab}`).join(), OPEN = `:is(.collection,${ITS})`;

export const deviceTabCss = `
  :host(:not(${OPEN})) .dt{display:none!important}
  ${onlyFor(`:host(${OPEN})`, `
    .rc:not(.dt){display:none!important}
    .glow{opacity:.25}
    :is(.fx,.spk,.cinema,.vdot,.vtrail){opacity:0;visibility:hidden;pointer-events:none}
    :is(.bulbs,.bulbh,.tvl,.radglow,.steam){opacity:0;pointer-events:none}`)}
  ${DEVICE_TABS.map((tab) => `:host(.${tab}) :is(.bd,.camera-cone):not([data-on=${tab}]){opacity:0;visibility:hidden;pointer-events:none}`).join('')}
  :host(:not(${ITS})) .camera-cones{display:none}
  :host(.collection) .bd{visibility:hidden;pointer-events:none}
  .dt .kv{flex-wrap:nowrap}
  .dt .kv .btns{flex:none}
  .dt .facts div+div{margin-top:${px(2)}}
  ${deviceListCss}
  ${guardsCss}
  ${energyCss}
  /* Each room as high as its devices, on any screen: not the even tiles of the other lists. */
  .overlay.open.over-devices .tiles.by-room{grid-template-columns:repeat(auto-fill,minmax(min(100%,${px(300)}),1fr));grid-auto-rows:max-content;
    align-items:start;max-height:none;font-size:inherit}
  .dt-empty{margin:0 0 ${px(12)};line-height:1.45}
`;
