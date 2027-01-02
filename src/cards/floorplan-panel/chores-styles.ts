// Chores on the map: the lights fade out, so what glows is the rooms picked for the vacuum. Then the side panel's
// vacuum and washer.

import { EDGE, k, onlyFor, px, SKY, SOFT, TINT, TITLE, TYPE } from '../../ui/styles.ts';
import { robotMotionCss } from '../../devices/vacuum/drawing.ts';
import { CHOSEN_LABEL } from './plan-styles.ts';

const tint = (strength: number) => `color-mix(in srgb,${SKY} ${strength}%,transparent)`;

export const choresCss = `
  :host(:not(.chores)) .cl{display:none!important}
  ${onlyFor(':host(.chores)', `
    .rc:not(.cl){display:none!important}
    .glow{opacity:.1}
    :is(.fx,.spk,.cinema,.bd:not([data-kind=vacuum],[data-kind=appliance])){opacity:0;visibility:hidden;pointer-events:none}
    :is(.bulbs,.bulbh,.tvl,.radglow,.steam,.curt){opacity:0;pointer-events:none}
    .floor{fill:rgba(185,215,255,.08);transition:fill .3s}
    .floor.no{fill:rgba(2,6,18,.35);cursor:default}
    .floor.chosen{fill:${tint(42)}}
    .run .floor.chosen{fill:${tint(20)}}
    .run .floor.now{fill:${tint(48)}}
    .rchip{min-height:clamp(30px,${k(54)},46px);padding:0 clamp(9px,${k(18)},16px)}
    .rchip .n{font-size:clamp(12px,${k(21)},17px)}
    .rchip .dot{display:none}
    .rchip:is([aria-pressed],.no) .v{display:none}
    .rchip.no{opacity:.5;pointer-events:none}
    .rchip.chosen{${CHOSEN_LABEL}}
    .rchip.chosen .ck{display:inline-flex;color:${SKY}}
    .run .rchip.chosen:not(.now){${TINT};color:inherit;box-shadow:none}
    .vdot{width:max(28px,${k(38)})}
    .vdot ha-icon{--mdc-icon-size:max(18px,${k(24)})}
    .vtrail{stroke:#d8f1ffb0;stroke-width:5}`)}
  .rchip .ck{display:none;--mdc-icon-size:1.25em;margin-right:4px}
  .cl{min-width:0}
  #chore-vac{display:flex;flex-direction:column;gap:${px(12)}}
  .cl-top{display:flex;align-items:center;gap:${px(12)}}
  .cl-top .bot{width:${px(52)};height:${px(52)};flex:none}
  .cl-top .bat{width:${px(46)};height:${px(46)};flex:none}
  .cl-st{${TITLE};line-height:1.15}
  .cl-sub{font-size:${TYPE.small};color:${SOFT};margin-top:${px(2)}}
  .cl-picks{display:none}
  .cl-what{display:flex;align-items:center;justify-content:space-between;gap:${px(10)};min-height:${px(44)};font-size:${TYPE.words};
    font-weight:600;line-height:1.25}
  .cl-what .btn{margin-right:${px(-14)}}
  .cl-go,.cl-more{display:flex;flex-wrap:wrap;gap:${px(8)}}
  .cl-go .btn{flex:1 1 0;min-width:0}
  .cl-job{display:grid;gap:${px(8)}}
  .cl-how{display:grid;gap:${px(8)};padding-top:${px(12)};border-top:1px solid ${EDGE}}
  .cl-how>div:first-child{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:${px(2)} ${px(10)}}
  .cl-how b{font-size:${TYPE.small};font-weight:600}
  .cl-how small{font-size:${TYPE.small};color:${SOFT}}
  .cl-more .btn{flex:1 1 0;min-width:min-content;padding-inline:${px(6)}}
  ${robotMotionCss}
  :host(.medium:not(.stacked)) #chore-vac{padding:12px}
  :host(.medium:not(.stacked)) #chore-vac .pick>button{font-size:12.5px;padding:0 1px}
  :host(.medium:not(.stacked)) .cl-more .btn{flex-direction:column;gap:4px;font-size:13px}
  ${onlyFor(':host(.v2:is(.isport,.stacked).chores)', `
    #chore-vac{order:-1;gap:8px;padding:12px}
    .cl-what:not(.busy)>span,.cl-what:not(.busy):not(:has(button)){display:none}
    .cl-what:not(.busy){justify-content:flex-end}
    .cl-what{min-height:0}
    .cl-picks{display:block}
    .cl-picks~*{display:none}
    .cl-top :is(.bot,.bat){width:42px;height:42px}
    .cl-go .btn{min-height:48px}`)}
  :host(.isport.chores) .rchip.no{display:none}
`;
