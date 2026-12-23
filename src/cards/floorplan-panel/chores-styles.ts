// Chores on the map: the lights fade out, so what glows is the rooms picked for the vacuum. Then the side panel's
// vacuum and washer.

import { SKY, SKY_INK } from '../../ui/styles.ts';
import { roamKeyframes, robotMotionCss } from '../../devices/vacuum/vacuum.ts';
import { k } from '../../features/floorplan/geometry.ts';

const tint = (strength: number) => `color-mix(in srgb,${SKY} ${strength}%,transparent)`;

/** Rules that apply only while Chores is open. */
const chores = (rules: string) => rules.trim().split('\n').map((rule) => `:host(.chores) ${rule.trim()}`).join('\n');

export const choresCss = `
  :host(:not(.chores)) .cl{display:none!important}
  ${chores(`
    .rc:not(.cl){display:none!important}
    .layer-toggle{visibility:hidden}
    .glow{opacity:.1}
    :is(.fx,.spk,.cinema,#b-tub,#b-smoke,#b-lock){opacity:0;pointer-events:none}
    :is(.bulbs,.bulbh,.tvl,.radglow,.steam,.curt){opacity:0;pointer-events:none}
    .floor{fill:rgba(185,215,255,.08);transition:fill .3s}
    .floor.no{fill:rgba(2,6,18,.35);cursor:default}
    .floor.pick{fill:${tint(42)}}
    .run .floor.pick{fill:${tint(20)}}
    .run .floor.now{fill:${tint(48)}}
    .rchip{min-height:clamp(30px,${k(54)},46px);padding:0 clamp(9px,${k(18)},16px);border-radius:23px;background:#0d1930}
    .rchip .n{font-size:clamp(12px,${k(21)},17px)}
    .rchip .dot{display:none}
    .rchip:is([aria-pressed],.no) .v{display:none}
    .rchip.no{opacity:.45;pointer-events:none}
    .rchip.pick{background:${SKY};color:${SKY_INK};border-color:transparent}
    .rchip.pick .ck{display:inline-flex}
    .run .rchip.pick:not(.now){background:#1d4664;color:#fff}
    .vdot{width:max(28px,${k(38)})}
    .vdot ha-icon{--mdc-icon-size:max(18px,${k(24)})}
    .vtrail{stroke:#d8f1ffb0;stroke-width:5}`)}
  .rchip .ck{display:none;--mdc-icon-size:1.25em;margin-right:4px}
  .cl{flex:none;min-width:0}
  #chore-vac{gap:14px;padding:16px}
  .cl-top{display:flex;align-items:center;gap:12px}
  .cl-top .bot{width:54px;height:54px;flex:none}
  .cl-top .bat{width:50px;height:50px;flex:none}
  .cl-st{font-size:19px;font-weight:600;line-height:1.15}
  .cl-sub{font-size:14px;opacity:.75;margin-top:3px}
  .cl-picks{display:none}
  .cl-what{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;font-size:17px;font-weight:500;line-height:1.25;border-top:1px solid #ffffff17;padding-top:12px}
  .cl-what .pill{height:44px;padding:0 16px;font-size:14px}
  .cl-mode{display:grid;grid-auto-flow:column;grid-auto-columns:auto;width:100%}
  .cl-mode button{height:44px;padding:0 4px;font-size:14px}
  .cl-go{display:flex;gap:10px}
  .cl-go .pb{flex:1;min-width:0;min-height:54px;font-size:16px;padding:6px 10px;gap:8px;white-space:normal;line-height:1.15}
  .cl-go .pb ha-icon{--mdc-icon-size:22px;flex:none}
  .cl-go .pb:disabled{opacity:.6}
  #chore-more{display:grid;grid-template-columns:repeat(auto-fit,minmax(80px,1fr));gap:10px}
  #chore-more .abtn{min-height:62px;font-size:14px}
  #chore-more .abtn ha-icon{--mdc-icon-size:22px}
  #chore-wash>*{--u:clamp(5.6px,.72vmin,6.6px)}
  #chore-laundry{display:none;flex-direction:row;justify-content:flex-start;gap:14px;min-height:64px;padding:0 16px;text-align:left}
  #chore-laundry span{flex:1}
  #chore-laundry :is(b,small){display:block;font-size:16px;font-weight:600}
  #chore-laundry small{font-size:13.5px;font-weight:400;opacity:.8;margin-top:2px}
  #chore-laundry ha-icon{--mdc-icon-size:26px;flex:none}
  @media(max-width:1099px),(max-height:999px){
    #chore-laundry{display:flex}
    #chore-wash{display:none}
  }
  ${roamKeyframes}${robotMotionCss}
  @media(prefers-reduced-motion:reduce){.bot.on :is(.b,.br){animation:none}}
  :host(.medium:not(.stacked)) #chore-vac{padding:14px 12px}
  :host(.medium:not(.stacked)) .cl-mode button{font-size:12.5px;padding:0 1px}
  :host(.chores:is(.stacked,.isport)){--tools:0px}
  ${`
    .side{display:contents}
    .stage{height:calc(var(--stH,60vh) - 200px)}
    .main{gap:12px;padding-bottom:12px}
    #chore-vac{position:sticky;bottom:0;z-index:4;background:#111c36;gap:8px;padding:12px}
    .cl-what:not(.busy){display:none}
    .cl-what{padding-top:4px;min-height:0;font-size:15px}
    .cl-picks{display:block}
    .cl-picks~*{display:none}
    .cl-top :is(.bot,.bat){width:42px;height:42px}
    .cl-go .pb{min-height:48px}
    .rchip.no{display:none}`.trim().split('\n').map((rule) => `:host(.v2.isport.chores) ${rule.trim()}`).join('\n')}
`;
