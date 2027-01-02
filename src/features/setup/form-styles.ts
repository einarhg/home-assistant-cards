// How the forms look: their fields, the list of the buttons, and the floor plan to pick from.

import { EDGE, px, SKY, TYPE, WARN, WELL } from '../../ui/styles.ts';
import { backgroundFormCss } from './background-form.ts';
import { finderCss } from './device-finder.ts';
import { swapCss } from './device-swap.ts';
import { sortingCss } from './sorting.ts';
import { widgetsCss } from './fields/widgets.ts';
import { planCss } from './plan/plan-css.ts';
import { powerLightsCss } from './power-lights.ts';

export const formCss = `
  .room{display:grid;grid-template-columns:minmax(0,1fr);gap:${px(16)};margin-top:${px(16)}}
  .room label{display:grid;gap:${px(6)};min-width:0;grid-template-columns:minmax(0,1fr)}
  .room input{min-width:0;width:100%;height:max(44px,${px(44)});padding:0 ${px(12)};color:inherit;color-scheme:dark;
    font:inherit;font-size:${TYPE.words};background:${WELL};border:1px solid #ffffff66;border-radius:${px(12)}}
  /* In Safari a long choice would make the page wider. */
  .room select{height:max(44px,${px(44)});overflow:hidden;text-overflow:ellipsis}
  .room .tick{display:flex;align-items:center;gap:${px(12)};min-height:${px(44)};cursor:pointer}
  .room .tick input{flex:none;margin:0;width:22px;height:22px;accent-color:${SKY}}
  .room :is(p,ul){margin:0;font-size:${TYPE.words}}
  .room nav{margin:0}
  .room>.btns:has(>[data-do=end]){padding-top:12px;border-top:1px solid ${EDGE}}
  @container editor (min-width:480px){
    .room>.btns>[data-do=end]{flex:0 1 auto;max-width:100%;overflow-wrap:anywhere}
  }
  /* Two short fields beside each other. What has a list to search takes the whole width. */
  @container editor (min-width:565px){
    .room:has(>.field>label){grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}
    .room:has(>.field>label)>*{grid-column:1/-1}
    .room>.field:has(>label>:is(input,select,.unit),>div>.icon>div:only-child){grid-column:auto}
  }
  .room>label[title]>span{overflow-wrap:anywhere;line-height:1.4}
  .room>label[title]>span small{display:block;margin-top:2px}
  .room .note{margin:0;font-size:${TYPE.small};color:${WARN}}
  .room .gone{padding:${px(12)};border:1px solid ${WARN}8c;border-radius:${px(12)}}
  ${backgroundFormCss}
  ${powerLightsCss}
  ${swapCss}
  ${finderCss}
  .listed{display:grid;grid-template-columns:minmax(0,1fr);gap:${px(12)};margin-top:${px(16)}}
  .listed .btn.wide{width:100%}
  .listed:has(>[data-a=room][data-room]){gap:0}
  .listed>[data-a=room].btn,.listed>[data-a=order]{margin-bottom:10px}
  @container editor (min-width:480px){
    .listed:has(>[data-a=order]){grid-template-columns:minmax(0,max-content) minmax(0,1fr);column-gap:10px}
    .listed>:is([data-a=order],[data-do=add],[data-a=room].btn){justify-self:start;max-width:100%;overflow-wrap:anywhere}
    .listed>[data-room]{grid-column:1/-1}
  }
  .listed .btn.wide>span{flex:1}
  .listed .room{margin:${px(10)} 0 ${px(16)}}
  .room>section.room[data-group-id]{margin:0;gap:12px}
  .room>section.room[data-group-id]>h3{margin:0;line-height:1.4}
  .room>section.room[data-group-id]+section.room[data-group-id]{border-top:1px solid ${EDGE};padding-top:16px}
  .picker-list .part>nav.btns{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,124px),1fr));
    border-top:1px solid ${EDGE};padding-top:16px}
  .picker-list .part>nav.btns>.btn{min-width:0;overflow-wrap:anywhere;padding-inline:10px}
  .rows.order{gap:0}
  .rows.order>div{align-items:center;padding-left:4px;border-top:1px solid ${EDGE}}
  ${sortingCss}
  .adding .listed{margin:0}
  .save :is(.changes,.check){margin:0}
  ${widgetsCss}
  ${planCss}
  .entities{list-style:none;padding:0}
  .entities li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px ${px(12)};align-items:center;padding:${px(8)} 0;border-top:1px solid ${EDGE}}
  .entities li>small{grid-column:1}
  .entities li>:is(.btn,div:not(.room)){grid-area:1/2}
  .entities li>div:not(.room){display:flex;gap:6px}
  .entities li>.room{grid-column:1/-1;margin:4px 0 0}
`;
