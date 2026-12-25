// A room’s sheet, the banner for danger and the popup with a part of a robot's page.

import { adjustCss } from '../../features/lights/adjust.ts';
import { roomLightsCss } from '../../features/lights/room.ts';
import { closeCss } from '../../ui/close.ts';
import { u } from '../../ui/styles.ts';

export const roomSheetCss = [
  // Room sheet, banner for danger, toast and the popup
  `.sheet{--u:7px;position:absolute;z-index:5;top:var(--map-top);right:var(--edge);bottom:var(--edge);
    width:var(--rail-width);display:flex;flex-direction:column;padding:0;overflow:hidden;
    transform:translateX(110%);transition:transform .26s ease,opacity .22s;opacity:0;pointer-events:none}
  :host(:not(.compact,.isport,.stacked)) .sheet{background:linear-gradient(140deg,#eef6ff0d,#06133112),#c9e0ff12;box-shadow:none}
  :host(:not(.compact,.isport,.stacked)) #rail.behind{visibility:hidden}
  :host(:is(.isport,.stacked)) .sheet{top:auto;left:var(--edge);width:auto;max-height:66%;transform:translateY(110%)}
  :host(:is(.isport,.stacked)) .main{translate:0 var(--lift,0);transition:translate .26s ease}
  .sheet.open,:host(:is(.isport,.stacked)) .sheet.open{transform:none;opacity:1;pointer-events:auto}
  .sh-head{display:flex;align-items:center;gap:8px;padding:14px;flex-shrink:0}
  .sh-head .room-power[aria-pressed=true]{background:#ffcf87;color:#392107}
  .sheet .pill.clean{width:100%;min-height:46px;gap:9px;font-size:15px;flex-shrink:0}
  .sh-body>:is(.lamps,.scn){flex-shrink:0}
  .sheet .pill{height:auto;min-height:44px;padding:4px 10px;font-size:14px}
  .sh-head ha-icon{--mdc-icon-size:23px}
  .sh-head .ttl{flex:1;min-width:0;font-size:20px;font-weight:500;line-height:1.15;overflow-wrap:anywhere}
  .sh-head .sub{font-size:13px;opacity:.8;margin-top:3px}
  .sh-body{flex:1;overflow-y:auto;padding:0 14px 14px;scroll-padding-bottom:14px;display:flex;flex-direction:column;gap:10px;
    scrollbar-width:none;overscroll-behavior:contain}
  .sh-body::-webkit-scrollbar{display:none}
  .sec{flex-shrink:0;border-radius:${u(2.6)};background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.09);padding:10px}
  .sec .h{font-size:12px;text-transform:uppercase;letter-spacing:.08em;opacity:.8;margin-bottom:${u(1.2)}}
  .clim{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:4px}
  @media(prefers-reduced-motion:reduce){.sheet,.main{transition:none!important}}`,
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
  roomLightsCss, adjustCss, closeCss,
  `.kv+.kv{margin-top:6px}.kv{display:flex;align-items:center;justify-content:space-between;min-height:44px;flex-wrap:wrap;gap:${u(1.4)};font-size:${u(2.1)}}`,
  `.kv .k{display:flex;align-items:center;gap:${u(1.2)};opacity:.85;min-width:0;overflow-wrap:anywhere}`,
  `.kv .k ha-icon{flex:none;--mdc-icon-size:${u(3.2)}}`,
  `.btns{display:flex;flex-wrap:wrap;gap:${u(.8)}}`,
  '.kv:has([data-act=svc]){flex-wrap:nowrap}.kv [data-act=svc]{min-width:44px;padding:0}',
  `.facts{margin:4px 0 8px;font-size:14px;line-height:1.4;opacity:.8;overflow-wrap:anywhere}`,
  '.each summary{min-height:36px;display:flex;align-items:center;cursor:pointer;color:#a7daff;font-size:14px}',
  `.btns .pill{min-width:44px}`,
  // A name, and a bar for how far each is open. The bars get what the name leaves, or go below it, so it never breaks inside a word for them.
  '.kv .k:has(.how-open),.how-open,.minis{flex:1}',
  `.how-open{min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:${u(.8)} ${u(1.2)}}.minis{display:flex;gap:${u(1.2)}}`,
  `.mini{flex:1 1 20px;min-width:20px;max-width:${u(12)};height:${u(1.2)};border-radius:${u(.6)};background:rgba(255,255,255,.14);overflow:hidden}`,
  '.mini i{display:block;height:100%;width:var(--p);background:#d9c7ff}',
  `.danger.banner{inset:${u(15)} auto auto 50%;transform:translateX(-50%);padding:${u(1.6)} ${u(3)};
    border-radius:${u(3)};font-size:${u(2.6)};display:none;flex-direction:row;gap:${u(1.2)};animation:none}`,
  `.banner ha-icon{--mdc-icon-size:${u(3.6)}}`,
  ':host(.alarmon) .alarm{opacity:1;animation:blink 1.2s infinite}',
  ':host(.alarmon) .banner{display:flex}',
  `.wpop{position:absolute;z-index:8;display:none}`,
  '.wpop.open{display:flex}',
  // The button to close is in the corner of what the popup shows, which leaves --close for it beside its title.
  `.wcol{position:relative;display:flex;width:min(100%,${u(100)});max-height:100%}`,
  '.wcol>.x{position:absolute;z-index:1;top:12px;right:12px;background:#2a3557}',
  `.wbox{--close:52px;width:100%;overflow-y:auto;scrollbar-width:none;border-radius:${u(3.4)}}`,
  '#wpop .wcol{max-width:480px}',
  '.wbox::-webkit-scrollbar{display:none}',
].join('');
