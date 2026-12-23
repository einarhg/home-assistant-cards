// A room’s sheet, the smoke banner and the popups.

import { levelBarRowCss } from '../../ui/level-bar.ts';
import { u } from '../../ui/styles.ts';

export const roomSheetCss = [
  // Room sheet, smoke banner, toast and the laundry popup
  `.sheet{--u:7px;position:absolute;z-index:5;top:var(--map-top);right:var(--edge);bottom:var(--edge);
    width:var(--rail-width);display:flex;flex-direction:column;padding:0;overflow:hidden;
    transform:translateX(110%);transition:transform .26s ease,opacity .22s;opacity:0;pointer-events:none}
  :host(:not(.compact,.isport,.stacked)) .sheet{background:linear-gradient(140deg,#eef6ff0d,#06133112),#c9e0ff12;box-shadow:none}
  :host(:not(.compact,.isport,.stacked)) .root:has(~.sheet.open) #rail{visibility:hidden}
  :host(:is(.isport,.stacked)) .sheet{top:auto;left:var(--edge);width:auto;height:60%;transform:translateY(110%)}
  .sheet.open,:host(:is(.isport,.stacked)) .sheet.open{transform:none;opacity:1;pointer-events:auto}
  .sh-head{display:flex;align-items:center;gap:8px;padding:14px;flex-shrink:0}
  .sh-head .room-power[aria-pressed=true]{background:#ffcf87;color:#392107}
  .sheet .pill.clean{width:100%;min-height:46px;gap:9px;font-size:15px}
  .sheet .fixtures{border:none;padding:0;background:none}
  .sheet .sec .lvb{--lvb-h:48px;grid-template-columns:44px minmax(0,1fr) auto;padding:1px 10px 1px 1px;gap:6px;border-radius:14px}
  .sheet .lvb .tg{width:44px;height:44px;background:none;box-shadow:none}
  .sheet .lvb-i ha-icon{--mdc-icon-size:20px}
  .sheet .lvb-n,.sheet .lvb-v{font-size:14px;font-weight:500}
  .sheet .lvb-n{opacity:1}
  .sheet .lvb-v{opacity:.8}
  .sheet .scn{display:flex;gap:6px;flex-wrap:wrap}
  .sheet .scn details{display:contents}
  .sheet .scn details:not([open]) .scn{display:none}
  .sheet .scn details::details-content,.sheet .scn .scn{flex-basis:100%}
  .sheet .scn .pill{flex:1 1 auto;max-width:100%;white-space:normal;overflow-wrap:anywhere}
  .scn summary{cursor:pointer;list-style:none}
  .scn summary::-webkit-details-marker{display:none}
  .scn details[open] summary{background:#7dd3fc38}
  .sheet .pill{height:auto;min-height:44px;padding:4px 10px;font-size:14px}
  .sh-head ha-icon{--mdc-icon-size:23px}
  .sh-head .ttl{flex:1;min-width:0;font-size:20px;font-weight:500;line-height:1.15;overflow-wrap:anywhere}
  .sh-head .sub{font-size:13px;opacity:.8;margin-top:3px}
  .sh-body{flex:1;overflow-y:auto;padding:0 14px 14px;display:flex;flex-direction:column;gap:10px;scrollbar-width:none;overscroll-behavior:contain}
  .sh-body::-webkit-scrollbar{display:none}
  .sec{flex-shrink:0;border-radius:${u(2.6)};background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.09);padding:10px}
  .sec .h{font-size:12px;text-transform:uppercase;letter-spacing:.08em;opacity:.8;margin-bottom:${u(1.2)}}
  .clim{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:4px}
  @media(prefers-reduced-motion:reduce){.sheet{transition:none}}`,
  '.sec[data-shortcut]{cursor:pointer}.sec button.h{display:flex;align-items:center;gap:5px;color:#a7daff;opacity:1;--mdc-icon-size:16px}',
  '.sheet .movie-link{display:flex;align-items:center;justify-content:center;gap:8px;min-height:44px;color:#c6e2ff;font-size:15px}',
  `.clim .big{font-size:30px;font-weight:300;line-height:1;font-variant-numeric:tabular-nums}`,
  `.clim .big small{font-size:${u(2.4)};opacity:.6}`,
  `.clim .st{font-size:${u(1.9)};opacity:.75;display:flex;align-items:center;gap:${u(.8)};height:${u(2.6)}}`,
  `.clim .st ha-icon{--mdc-icon-size:${u(2.6)}}`,
  '.clim.heat .st{color:#ffb27a}.clim.cool .st{color:#7dd3fc}',
  '.clim.heat .st ha-icon{animation:warmi 7s ease-in-out infinite}',
  '@keyframes warmi{0%,100%{opacity:.45}50%{opacity:1}}',
  `.tgt{display:flex;align-items:center;gap:2px}`,
  `.tgt .val{min-width:54px;text-align:center;white-space:nowrap;font-size:18px;font-variant-numeric:tabular-nums}`,
  `.rb{width:${u(6.4)};height:${u(6.4)}}`,
  `.rb ha-icon{--mdc-icon-size:${u(3.2)}}`,
  // light rows: the shared level bar, a little taller, its icon well the on/off button
  levelBarRowCss,
  `.sec .lvb+.lvb{margin-top:${u(0.8)}}`,
  `.kv+.kv{margin-top:6px}.kv{display:flex;align-items:center;justify-content:space-between;min-height:44px;flex-wrap:wrap;gap:${u(1.4)};font-size:${u(2.1)}}`,
  `.kv .k{display:flex;align-items:center;gap:${u(1.2)};opacity:.85;min-width:0;white-space:nowrap}`,
  `.kv .k ha-icon{--mdc-icon-size:${u(3.2)}}`,
  `.btns{display:flex;flex-wrap:wrap;gap:${u(.8)}}`,
  `.btns .pill{min-width:44px}`,
  `.mini{width:${u(12)};height:${u(1.2)};border-radius:${u(.6)};background:rgba(255,255,255,.14);overflow:hidden}`,
  '.mini i{display:block;height:100%;width:var(--p);background:#d9c7ff}',
  `.smoke.banner{inset:${u(15)} auto auto 50%;transform:translateX(-50%);padding:${u(1.6)} ${u(3)};
    border-radius:${u(3)};font-size:${u(2.6)};display:none;flex-direction:row;gap:${u(1.2)};animation:none}`,
  `.banner ha-icon{--mdc-icon-size:${u(3.6)}}`,
  ':host(.alarmon) .alarm{opacity:1;animation:blink 1.2s infinite}',
  ':host(.alarmon) .banner{display:flex}',
  `.wpop{position:absolute;z-index:8;display:none}.x{position:static;flex:none}`,
  '.wpop.open{display:flex}',
  `.wcol{display:flex;flex-direction:column;align-items:flex-end;gap:${u(1.2)};width:min(100%,${u(100)});max-height:100%}`,
  `.wbox{width:100%;overflow-y:auto;scrollbar-width:none;border-radius:${u(3.4)}}`,
  '#wpop .wcol{max-width:480px}',
  '.wbox::-webkit-scrollbar{display:none}',
].join('');
