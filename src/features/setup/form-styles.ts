// How the forms look: their fields, the list of the buttons, and the floor plan to pick from.

import { EDGE, px, SKY, TYPE, WARN, WELL } from '../../ui/styles.ts';
import { backgroundFormCss } from './background-form.ts';
import { finderCss } from './device-finder.ts';
import { swapCss } from './device-swap.ts';
import { widgetsCss } from './fields/widgets.ts';
import { planCss } from './plan/plan-css.ts';
import { powerLightsCss } from './power-lights.ts';

export const formCss = `
  .room{display:grid;grid-template-columns:minmax(0,1fr);gap:${px(12)};margin-top:${px(16)}}
  .room label{display:grid;gap:${px(4)};min-width:0;grid-template-columns:minmax(0,1fr)}
  .room input{min-width:0;width:100%;height:${px(46)};padding:0 ${px(12)};color:inherit;color-scheme:dark;
    font:inherit;font-size:${TYPE.words};background:${WELL};border:1px solid #ffffff66;border-radius:${px(12)}}
  /* In Safari a long choice would make the page wider. */
  .room select{height:${px(46)};overflow:hidden;text-overflow:ellipsis}
  .room .tick{display:flex;align-items:center;gap:${px(12)};min-height:${px(44)};cursor:pointer}
  .room .tick input{flex:none;width:22px;height:22px;accent-color:${SKY}}
  .room :is(p,ul){margin:0;font-size:${TYPE.words}}
  .room nav{margin:0}
  .room .note{margin:0;font-size:${TYPE.small};color:${WARN}}
  .room .gone{padding:${px(12)};border:1px solid ${WARN}8c;border-radius:${px(12)}}
  ${backgroundFormCss}
  ${powerLightsCss}
  ${swapCss}
  ${finderCss}
  .listed{display:grid;gap:${px(8)};margin-top:${px(16)}}
  .listed .btn.wide{width:100%}
  .listed .btn.wide>span{flex:1}
  .listed .room{margin:${px(10)} 0 ${px(16)}}
  .order>div{grid-template-columns:minmax(0,1fr) auto auto;align-items:center}
  .adding .listed{margin:0}
  /* It stays in sight, and never covers the form. */
  .save :is(.changes,.check){max-height:min(30vh,300px);overflow-y:auto;margin:0 14px}
  ${widgetsCss}
  ${planCss}
  .entities{list-style:none;padding:0}
  .entities li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px ${px(12)};align-items:center;padding:${px(8)} 0;border-top:1px solid ${EDGE}}
  .entities li>small{grid-column:1}
  .entities li>:is(.btn,div:not(.room)){grid-area:1/2}
  .entities li>div:not(.room){display:flex;gap:6px}
  .entities li>.room{grid-column:1/-1;margin:4px 0 0}
`;
