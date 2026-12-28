// How the floor plan looks where somebody changes it.

import { NAVY, SKY, SOFT, TYPE, WELL } from '../../../ui/styles.ts';
import { marksCss } from './marks.ts';

export const planCss = `
  .workbench{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
  .plan-box{position:relative;container-type:inline-size;width:min(100%,calc(96dvh*var(--shape)));margin:8px auto;border-radius:12px;overflow:hidden;
    background:${WELL}}
  .plan{display:block;width:100%;aspect-ratio:var(--shape);user-select:none;-webkit-user-select:none;touch-action:pan-x pan-y}
  .closer .plan{touch-action:none;cursor:move}
  .plan path{fill:none;vector-effect:non-scaling-stroke}
  .plan .floor{fill:#ffffff0a;stroke:#b1d7ff40;stroke-width:1}
  .plan .floor.on{fill:${SKY}2e;stroke:${SKY}}
  .plan .floor[data-do=room]{cursor:pointer}
  .plan text{fill:#dce8ff;text-anchor:middle;pointer-events:none}
  .underlay{position:absolute;pointer-events:none;--preview-width:100%}
  .plan-box>.plan{position:relative}
  .plan-top{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:6px}
  .plan-top nav{margin:0}
  .plan-tools .btn{min-width:44px;padding-inline:4px}
  .plan text{paint-order:stroke;stroke:${NAVY};stroke-width:3px}
  .plan .metre{stroke:#ffffff14;stroke-width:1}
  .plan .run{stroke:#ffc861;stroke-width:3;stroke-linecap:round;pointer-events:none}
  .plan .run.thin{stroke-width:1.5;stroke-dasharray:4 4}
  .plan .run.warm{stroke:#e48f57;stroke-width:5}
  .plan .known{fill:#7dffb0}
  .plan .opening{stroke:${SKY}00;stroke-width:14;cursor:grab;touch-action:none}
  .plan .opening.on{stroke:${SKY}80}
  .plan .piece{fill:transparent;cursor:grab;outline:none;touch-action:none;vector-effect:non-scaling-stroke}
  .plan .piece:hover{stroke:#ffffff59}
  .plan .piece.on,.plan .piece:focus-visible{stroke:${SKY};stroke-width:2;fill:${SKY}1f}
  .grip{cursor:grab;outline:none;touch-action:none}
  .grip circle:last-child{fill:${SKY};stroke:${NAVY};stroke-width:2;vector-effect:non-scaling-stroke}
  .grip.side circle:last-child{fill:#cfe3ff}
  .grip.opening circle:last-child{fill:#ffc861}
  .grip.robot circle:last-child{fill:#7dffb0}
  .grip.on circle:last-child,.grip:focus-visible circle:last-child{stroke:#fff;stroke-width:3}
  .grip.label text{font-weight:600}
  .grip.label:is(:hover,.on,:focus-visible) .reach{fill:${SKY}26}
  ${marksCss}
  .plan-tools{display:flex;justify-content:flex-end;gap:4px;margin-left:auto;flex-wrap:wrap}
  .pick+.pick{margin-top:8px}
  .nudge{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:8px 0}
  .nudge span{font-size:${TYPE.small};color:${SOFT};margin-left:6px}
  .offer{margin:12px 0;padding:4px 14px 14px;border-radius:12px;border:1px solid ${SKY}59;background:${SKY}14}
  .offer p{margin:10px 0}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  .symbols{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}
  .symbols svg{width:56px;height:56px}
`;
