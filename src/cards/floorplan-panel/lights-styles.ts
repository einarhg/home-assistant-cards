// Lights on the plan: only light shows on it, with a button for each lamp. The side panel's buttons and room, and the rooms'
// bars over the plan.

import { lampLookCss, roomBarsCss } from '../../features/lights/rooms.ts';
import { roomHeadCss } from '../../features/lights/room.ts';
import { FAINT, k, NAVY, onlyFor } from '../../ui/styles.ts';

/** The colour of what is lit, where it isn't a lamp's own. */
const LIT = '#ffcf87';
/** How wide a light strip takes a tap, on a plan of any size: enough for a finger, and no more, because the rest is the room's. */
const STRIP_TAP = '24px';

export const lightsCss = `
  ${roomHeadCss}${roomBarsCss}
  ${lampLookCss('.fx')}
  .fx{width:max(30px,${k(44)});height:max(30px,${k(44)});--mdc-icon-size:max(17px,${k(23)})}
  .fx ha-icon{--mdc-icon-size:inherit}
  .strip-tap{fill:none;stroke:transparent;stroke-width:${STRIP_TAP};stroke-linejoin:round;vector-effect:non-scaling-stroke}
  :host(.lights:not(.compact)) .strip-tap{pointer-events:stroke;cursor:pointer}
  .fx.on{box-shadow:0 0 ${k(11)} rgba(var(--lc),.5)}
  :host(:not(.lights)) :is(.fx,.lt){display:none!important}
  ${onlyFor(':host(.lights)', `
    .rc{display:none!important}
    .over>:is(.bd,.spk,.cinema,.vdot){display:none!important}
    :is(.curt,.steam,.vtrail,.radglow,.tvl){opacity:0!important;pointer-events:none}
    .stage{touch-action:pan-y}`)}
  .floor.dark{fill:rgba(3,7,20,.42)}
  .floor.dark.sel{fill:rgba(100,150,220,.13)}
  .rchip.quiet{opacity:.5}
  .rchip.held{border-color:${LIT};box-shadow:0 0 0 3px ${LIT}40}
  .live .lm{transition:opacity .09s linear}
  #lights-all{display:flex;gap:10px;flex:none}
  ${onlyFor(':host(:not(.medium,.isport))', '#lights-all .over-btn{padding-inline:12px}\n#lights-all .over-btn[aria-expanded]{gap:10px}')}
  /* The bars give way to the words beside them. */
  .mix{display:flex;gap:2px;height:32px;flex:none;max-width:30%}
  .mix i{width:6px;min-width:0;border-radius:3px;background:linear-gradient(0deg,rgb(var(--c)) var(--h),#ffffff26 var(--h))}
  #lights-room{flex:none;padding:16px}
  #lights-room .rh{margin-bottom:12px}
  #lights-room .lamps+.scn{margin-top:12px}
  .over-lights{--room-icon:54px;--room-lamp:42px}
  .over-lights .lvb{padding:10px 18px 10px 14px}
  .over-lights .lvb-n{font-size:19px;align-self:end}
  .over-lights .lvb-v{font-size:23px;align-self:end}
  .over-lights .lvb:not(.on) .lvb-v{color:${FAINT};font-weight:500;opacity:1}
  .peek .plan{opacity:1}
  .peek .over{opacity:1;transition:opacity .2s}
  .peek :is(.over-head,.lvb:not(.held)){opacity:0}
  .peek .lvb.held{background:${NAVY}59;-webkit-backdrop-filter:none;backdrop-filter:none}
  .peek .lvb.held :is(.lvb-i,.lvb-b){opacity:0}
  ${onlyFor(':host(:is(.isport,.stacked))', '#lights-room{padding:12px 14px}\n.mix{height:28px}')}
  /* With larger text the words need the room of the bars. */
  :host(.isport) .mix{max-width:calc((1.1 - var(--text,1))*9999px);overflow:hidden}
  :host(:is(.isport,.stacked)) .over-lights .tiles{grid-auto-rows:minmax(min-content,1fr)}
  ${onlyFor(':host(.medium)', `
    .over-lights{--room-icon:46px;--room-lamp:36px}
    .over-lights .lvb{min-height:92px;padding:8px 14px 8px 12px}
    .over-lights .lvb-n{font-size:16px}
    .over-lights .lvb-v{font-size:18px}`)}
  ${onlyFor(':host(.medium:not(.stacked))', `
    .over-lights{--room-icon:38px}
    .over-lights .lvb{grid-template:"i n v" auto "b b b" auto/auto minmax(0,1fr) auto}
    .over-lights :is(.lvb-n,.lvb-v){align-self:center}
    .mix{height:28px;max-width:none}
    .mix i{width:4px}`)}
  ${onlyFor(':host(.isport)', `
    .over-lights{--room-icon:40px;--room-lamp:30px}
    .over-lights .lvb{grid-template:"i n" auto "i v" auto "b b" auto/auto minmax(0,1fr);gap:0 10px;min-height:100px;padding:8px 10px}
    .over-lights .lvb-n{font-size:15px}
    .over-lights .lvb-v{font-size:14px;justify-self:start;align-self:start}
    .over-lights .lvb-b{margin-top:9px;gap:4px}
    .over-lights .lamp{position:relative}
    .over-lights .lamp::before{content:"";position:absolute;inset:-6px -2px}`)}
`;
