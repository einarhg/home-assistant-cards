// How the forms look: their fields, the list of the buttons, and the floor plan to pick from.

import { TRAY } from '../../ui/panel.ts';
import { powerLightsCss } from './power-lights.ts';

export const formCss = `
  .room{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;margin-top:16px}
  .room label{display:grid;gap:4px;min-width:0;grid-template-columns:minmax(0,1fr)}
  .room input,.room select{min-width:0;width:100%;height:46px;padding:0 10px;color:inherit;color-scheme:dark;
    font:inherit;background:${TRAY};border:1px solid #ffffff66;border-radius:10px}
  .room button{background:${TRAY};min-height:46px;border-radius:12px;overflow-wrap:anywhere}
  .room .tick{display:flex;align-items:center;gap:12px;min-height:44px;cursor:pointer}
  .room .tick input{flex:none;width:22px;height:22px;accent-color:#7dd3fc}
  .room :is(p,ul){margin:0;font-size:15px}
  .room nav{margin:0}
  .room nav button{background:none}
  .room .note{margin:0;font-size:14px;color:#f8cf9c}
  ${powerLightsCss}
  .listed{display:grid;gap:8px;margin-top:16px}
  .listed .row{width:100%;min-height:56px;padding:6px 14px;border-radius:14px;background:${TRAY};text-align:left}
  .listed .row>span{flex:1;min-width:0;overflow-wrap:anywhere}
  .listed small{display:block}
  .listed .add{min-height:48px;border-radius:14px;border:1px dashed #ffffff4d}
  .listed .room{margin:10px 0 16px}
  .plan{display:block;width:100%;max-height:min(62vh,560px);margin:14px 0 8px;border-radius:16px;background:${TRAY};touch-action:manipulation}
  .plan path{fill:#ffffff0a;stroke:#b1d7ff8c;stroke-width:2;vector-effect:non-scaling-stroke}
  .plan path.on{fill:#7dd3fc2e;stroke:#7dd3fc}
  .plan text{fill:#dce8ff;text-anchor:middle;pointer-events:none}
  .mark{cursor:pointer;outline:none}
  .mark circle{fill:#ffc861;stroke:#0b1226;stroke-width:2;vector-effect:non-scaling-stroke}
  .mark.device circle{fill:#9fb4d8}
  .mark.na circle:last-child{fill:none;stroke:#ffb347;stroke-dasharray:3 2}
  .mark .reach.reach{fill:transparent;stroke:none}
  .mark.on circle:last-child,.mark:focus-visible circle:last-child{stroke:#fff;stroke-width:3}
  .entities{list-style:none;padding:0}
  .entities li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;align-items:center;padding:8px 0;border-top:1px solid #ffffff1c}
  .entities li>small{grid-column:1}
  .entities li>button{grid-area:1/2;min-height:44px;padding:0 14px;border-radius:14px;background:${TRAY}}
  .entities li>.room{grid-column:1/-1;margin:4px 0 0}
`;
