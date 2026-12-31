// How the floor plan looks where somebody changes it.

import { NAVY, SKY, SOFT, TYPE, WELL } from '../../../ui/styles.ts';
import { marksCss } from './marks.ts';

export const planCss = `
  /* The space left after the title, toolbar and save bar. The inspector below scrolls with the drawing. */
  .canvas .scroll:has(.workbench){display:flex;flex-direction:column;gap:12px;padding-block:12px}
  .workbench{flex:1;min-height:min(120px,55%);container-type:size}
  .workbench>.plan-box+div{padding-block:16px}
  .plan-box{position:relative;container-type:inline-size;width:min(100%,calc(100cqh * var(--shape)));margin:auto;border-radius:12px;overflow:clip;
    background:${WELL}}
  .plan{display:block;width:100%;aspect-ratio:var(--shape);user-select:none;-webkit-user-select:none;touch-action:pan-x pan-y}
  .closer,.closer .plan{touch-action:none;cursor:grab;overscroll-behavior:contain}
  .closer .plan:active{cursor:grabbing}
  .closer.pan .plan *{pointer-events:none}
  .plan path{fill:none;vector-effect:non-scaling-stroke}
  .plan .floor{fill:#ffffff0a;stroke:#b1d7ff40;stroke-width:1}
  .plan .floor.on{fill:${SKY}2e;stroke:${SKY}}
  .plan .floor[data-do=room]{cursor:pointer}
  .plan text{fill:#dce8ff;text-anchor:middle;pointer-events:none}
  .underlay{position:absolute;pointer-events:none;--preview-width:100%}
  .plan-box>.plan{position:relative}
  .plan-top{flex:none;display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:8px 16px}
  .plan-top nav{margin:0;max-width:100%}
  .plan-top .pick>button,.workbench .modes>button{white-space:normal;overflow-wrap:anywhere;min-width:44px;flex:auto;padding-block:5px}
  .plan-tools .btn{min-width:44px}
  .plan-tools [data-do=fit]{padding-inline:6px;font-variant-numeric:tabular-nums}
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
  .grip.size circle:last-child{fill:#cfe3ff}
  .grip.turn circle:last-child{fill:#ffc861}
  .plan .stem{stroke:#ffc861;stroke-width:1.5;pointer-events:none}
  .plan .says{font-weight:600;font-variant-numeric:tabular-nums}
  .grip.robot circle:last-child{fill:#7dffb0}
  .grip.on circle:last-child,.grip:focus-visible circle:last-child{stroke:#fff;stroke-width:3}
  .grip.label text{font-weight:600}
  .grip.label:is(:hover,.on,:focus-visible) .reach{fill:${SKY}26}
  ${marksCss}
  .plan-tools{display:flex;justify-content:flex-end;gap:6px;margin-left:auto;flex-wrap:wrap}
  .plan-tools [data-do=redo]{margin-right:8px}
  .workbench .modes{margin:0 0 16px}
  .workbench .fold,.only-list{display:none}
  .workbench .modes+p{margin-top:0}
  @container(width < 640px){
    .plan-top nav{flex:1 0 100%}
    .plan-tools{width:100%;justify-content:center}
    .workbench .fold{display:inline-flex;margin:-12px 0 4px -14px}
    .workbench.roomy .inspector{display:none}
    .workbench.roomy .only-list{display:block}
  }
  @container(width < 380px){
    .plan-tools{gap:2px;justify-content:space-between;width:100%}
    .plan-tools [data-do=redo]{margin-right:0}
  }
  /* Keep the map still when the first move replaces the empty status with a review summary. */
  @container(min-width:620px){
    .canvas .save:has(.check:empty):not(:has(.refused,.changes[open])){
      display:grid;grid-template-columns:minmax(0,1fr) minmax(52%,max-content);align-items:center;gap:16px}
    .canvas .save>.changes:not([open]){border:0;padding:0}
    .canvas .save>small{min-height:44px;align-content:center}
  }
  .pick+.pick{margin-top:8px}
  .nudge{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:8px 0}
  .nudge span{font-size:${TYPE.small};color:${SOFT};margin-left:6px}
  .offer{margin:12px 0;padding:4px 14px 14px;border-radius:12px;border:1px solid ${SKY}59;background:${SKY}14}
  .offer p{margin:10px 0}
  .two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,126px),1fr));gap:12px}
  .symbols{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}
  .symbols .btn.tile{justify-content:flex-start;padding-block:12px;overflow-wrap:anywhere}
  .symbols svg{width:56px;height:56px;flex:none}
`;
