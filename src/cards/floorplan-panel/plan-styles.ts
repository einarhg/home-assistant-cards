// The plan and what is drawn on it. The Home Map’s order of rules (styles.ts) puts other parts in between.

import { drumCss } from '../../features/laundry/styles.ts';
import { SKY_INK, spinKeyframes, k, u } from '../../ui/styles.ts';

/** Rooms, furniture, walls, doors, the glow of the lamps. */
export const planCss = [
  '.stage{flex:1 1 auto;position:relative;min-height:0;min-width:0;margin-bottom:var(--tools)}',
  '.plan{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}',
  'svg.map{position:absolute;inset:0;width:100%;height:100%;overflow:visible}',
  '.over{position:absolute;inset:0;pointer-events:none}',
  '.over>*{pointer-events:auto;position:absolute;transform:translate(-50%,-50%)}',
  `.cinema{display:grid;place-items:center;width:38px;height:max(44px,${k(180)});color:#c6e2ff}
  .cinema ha-icon{display:grid;place-items:center;background:#101930ec;border:1px solid #addaff88;border-radius:50%;width:24px;height:24px;--mdc-icon-size:15px}
  .cinema:hover ha-icon{background:#34516e}
  .over>[data-backlight]{margin-top:min(-28px,${k(-78)})}
  :host(.isport) .cinema{height:38px;width:max(44px,${k(180)})}
  :host(.isport) .over>[data-backlight]{margin:0 0 0 min(-28px,${k(-78)})}`,
  '.floor{fill:rgba(255,255,255,.045);stroke:none;cursor:pointer;transition:fill .5s}',
  '.floor.sel{fill:rgba(140,190,255,.14)}',
  // Fade the alpha with the fill. A separate fill-opacity would jump to 1 on exit.
  `.plan.sensors .floor{fill:color-mix(in srgb,var(--reading,rgba(255,255,255,.09)) 38%,transparent)}
  .plan.sensors .floor.sel{fill:color-mix(in srgb,var(--reading,rgba(255,255,255,.09)) 58%,transparent)}
  .plan.sensors .glow,.plan.sensors .fx{opacity:0;pointer-events:none}
  .sensors :is(.bulbs,.bulbh,.radglow,.tvl,.vtrail,.vdot,.wxp,.steam,.shower,.spk,.bd){display:none}
  .sensors .curt{pointer-events:none}
  .rchip.sm .v{display:none}
  .sensors .rchip{background:rgba(10,16,36,.78)}
  .sensors .rchip.sm{opacity:.72}
  .sensors .rchip .v{font-size:max(13px,${k(18)});font-weight:600;opacity:1;height:auto}
  @media(prefers-reduced-motion:reduce){.plan :is(.floor,.glow,.fx){transition:none}}`,
  // Furniture, walls, windows and doors
  '.f{fill:none;stroke:rgba(225,235,255,.32);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}',
  '.f.solid{fill:rgba(255,255,255,.045)}',
  '.f.thin{stroke:rgba(225,235,255,.2);stroke-width:1.5}',
  '.f.rug{fill:rgba(255,255,255,.025);stroke:rgba(225,235,255,.16);stroke-dasharray:2 6}',
  '.f.plant{stroke:rgba(120,220,150,.55)}',
  '.f.bbq{fill:rgba(20,20,28,.35);stroke:rgba(225,235,255,.28)}',
  '.f.bars{stroke:rgba(255,175,120,.4);stroke-width:2}',
  '.f.seat{fill:rgba(24,30,54,.92);stroke:rgba(225,235,255,.4)}',
  '.bd.wait{color:#ffb347;border-color:rgba(255,179,71,.75);background:rgba(255,150,60,.22);animation:waitp 4s ease-in-out infinite}',
  '@keyframes waitp{0%,100%{box-shadow:0 0 0 rgba(255,170,60,0)}50%{box-shadow:0 0 calc(var(--k)*18px) rgba(255,170,60,.7)}}',
  '.f.knob{stroke:rgba(225,235,255,.5);stroke-width:1.6;fill:rgba(255,255,255,.07)}',
  '.f.pot{fill:rgba(170,130,100,.16);stroke:rgba(225,200,175,.3)}',
  '.soil{fill:rgba(40,30,25,.25)}',
  '.lf{fill:rgba(130,185,145,.22);stroke:rgba(190,230,200,.38);stroke-width:1.2;stroke-linejoin:round}',
  '.vn{fill:none;stroke:rgba(225,240,230,.22);stroke-width:1}',
  '.f.ghost{fill:rgba(255,255,255,.03);stroke:rgba(225,235,255,.42);stroke-dasharray:7 7}',
  '.tv{stroke:rgba(20,24,40,.9);stroke-width:7;stroke-linecap:round}',
  '.wo{fill:none;stroke:#e9f0ff;stroke-width:11;stroke-linecap:square;stroke-linejoin:miter;opacity:.92}',
  '.wi{fill:none;stroke:#e9f0ff;stroke-width:7;stroke-linecap:square;opacity:.8}',
  '.win1{fill:none;stroke:rgba(130,205,255,.22);stroke-width:10}',
  '.win2{fill:none;stroke:rgba(170,225,255,.95);stroke-width:2}',
  '.rail{fill:none;stroke:rgba(255,255,255,.5);stroke-width:3;stroke-dasharray:1 9;stroke-linecap:round}',
  '.leaf{stroke:rgba(255,255,255,.75);stroke-width:3.5;stroke-linecap:round;transition:stroke .4s}',
  '.swing{fill:none;stroke:rgba(255,255,255,.28);stroke-width:1.5;stroke-dasharray:3 5}',
  '.door-open .leaf{stroke:#ffb347}',
  '.door-open .swing{stroke:rgba(255,179,71,.7)}',
  // A door with a sensor turns on its hinge (--hinge) through a quarter (--turn), and shows its arc while open
  '.sensed .leaf{transform-box:view-box;transform-origin:var(--hinge);transition:transform .9s cubic-bezier(.3,.7,.3,1),stroke .4s}',
  '.sensed.door-open .leaf{transform:rotate(var(--turn))}',
  '.sensed .swing{opacity:0;transition:opacity .6s}',
  '.sensed.door-open .swing{opacity:1}',
  `.floors{position:absolute;left:56px;bottom:calc(-1 * var(--tools));width:max-content;margin:0;z-index:3;
    background:rgba(10,16,36,.72)}
  .floors button{min-height:38px;padding:0 ${u(1.8)};overflow:visible}`,
  // Light glow and the speaker rings
  '.glow{mix-blend-mode:screen;pointer-events:none;transition:opacity .65s ease-in-out}',
  '.lm{transition:opacity 1.2s}',
  '.bulbs{fill:none;stroke-width:6;stroke-linecap:round;stroke-dasharray:0 16;stroke:rgba(255,255,255,.18);transition:stroke .8s}',
  '.wsh path{fill:none;stroke:rgba(0,0,0,.2);stroke-linecap:square}',
  '.bulbh{fill:none;stroke-width:15;stroke-linecap:round;stroke-dasharray:0 16;stroke:transparent;transition:stroke .8s}',
  '.spk .ring{position:absolute;inset:-1px;border-radius:50%;border:calc(var(--k)*1.5px) solid rgba(125,211,252,.55);opacity:0;pointer-events:none}',
  '.spk.on .ring{animation:ring 3.6s ease-out infinite}',
  '.spk.on .ring.r2{animation-delay:1.8s}',
  '@keyframes ring{0%{transform:scale(1);opacity:.7}100%{transform:scale(3.4);opacity:0}}',
].join('');

/** Radiators, curtains, the tub, and the chips, buttons and badges on the plan. */
export const fixturesCss = [
  // Radiators, curtains, hot tub
  '.rad{stroke:rgba(200,215,240,.75);stroke-width:7;stroke-dasharray:3 2;transition:stroke 2s}',
  '.radglow{opacity:0;transition:opacity 2s;pointer-events:none}',
  '.heat .rad{stroke:#e8a773}',
  '.heat .radglow{animation:warm 12s ease-in-out infinite}',
  '@keyframes warm{0%,100%{opacity:.42}50%{opacity:.62}}',
  '.curt{stroke:#d9c7ff;stroke-width:7;stroke-linecap:round;stroke-dasharray:3 3;transition:d .8s;opacity:.85}',
  '.tub{fill:url(#water);opacity:.25;transition:opacity 1s}',
  '.tub.on{opacity:.9;animation:ripple 5s ease-in-out infinite}',
  '@keyframes ripple{0%,100%{opacity:.78}50%{opacity:1}}',
  '.steam{opacity:0;transition:opacity 1s}',
  '.shower{opacity:0;transition:opacity 3s;pointer-events:none}',
  '.shower .mist{fill:rgba(225,240,255,.16);stroke:none;animation:mist 9s ease-in-out infinite}',
  '@keyframes mist{0%,100%{opacity:.7}50%{opacity:1}}',
  '.steam.on{opacity:1}',
  '.steam path{fill:none;stroke:rgba(255,255,255,.35);stroke-width:3;stroke-linecap:round;animation:steam 6s ease-in-out infinite}',
  '.steam path:nth-child(2){animation-delay:-2s}',
  '.steam path:nth-child(3){animation-delay:-4s}',
  '@keyframes steam{0%{opacity:0;transform:translateY(8px)}40%{opacity:.8}100%{opacity:0;transform:translateY(-22px)}}',
  // Room chips, light buttons and badges on the map
  `.rchip{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:44px;gap:2px;padding:4px 7px;border-radius:12px;cursor:pointer;
    background:rgba(13,25,48,.86);border:1px solid #d4ebff48;box-shadow:0 2px 6px #06142633;line-height:1.1;transition:border-color .3s,background .3s}
  .rchip .n{font-size:clamp(12px,${k(18)},16px);font-weight:600;white-space:nowrap;display:flex;align-items:center}
  .rchip .v{font-size:clamp(11px,${k(16)},14px);opacity:.85;white-space:nowrap;font-variant-numeric:tabular-nums}
  .rchip .dot{display:none;width:5px;height:5px;margin-right:5px;border-radius:50%;background:#7dffb0;box-shadow:0 0 5px #7dffb0}
  .rchip.occ .dot{display:block;animation:breathe 4s ease-in-out infinite}
  .rchip:hover{border-color:white}
  .rchip.sel{background:var(--map-accent);color:${SKY_INK};box-shadow:0 0 0 3px #0e1a2e66}
  .rchip.sel .v{color:inherit!important;opacity:1}`,
  '@keyframes breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.35)}}',
  `.fx{width:${k(36)};height:${k(36)};border-radius:50%;display:flex;align-items:center;justify-content:center;
    cursor:pointer;background:rgba(10,16,36,.55);border:1px solid rgba(255,255,255,.18);color:rgba(255,255,255,.55);
    transition:opacity .65s,background .5s,color .5s,box-shadow .5s,border-color .5s}`,
  `.fx ha-icon{--mdc-icon-size:${k(19)}}`,
  `.fx.on{background:rgba(var(--lc),.9);color:#1a1208;border-color:rgba(255,255,255,.7);box-shadow:0 0 ${k(18)} rgba(var(--lc),.75)}`,
  '.fx.na{opacity:.35}',
  `.bd{width:${k(40)};height:${k(40)};border-radius:${k(13)};display:flex;align-items:center;justify-content:center;
    cursor:pointer;background:rgba(10,16,36,.6);border:1px solid rgba(255,255,255,.2);color:#fff;
    transition:background .5s,border-color .5s}`,
  `.bd ha-icon{--mdc-icon-size:${k(21)}}`,
  '.bd.good{color:#7dffb0}',
  '.bd.warn{color:#ffb347;border-color:rgba(255,179,71,.6)}',
  '.bd.bad{color:#ff5d5d;border-color:#ff5d5d;animation:blink 1s infinite}',
  '.bd.act{background:rgba(90,170,255,.45);border-color:rgba(160,210,255,.8)}',
  '.bd.hot{background:rgba(255,140,90,.45);border-color:rgba(255,190,140,.8)}',
  `.bd .lbl{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:${k(3)};font-size:${k(10.5)};
    white-space:nowrap;opacity:.8;font-variant-numeric:tabular-nums;background:rgba(10,16,36,.55);
    padding:${k(1)} ${k(6)};border-radius:${k(8)};height:${k(15)};line-height:${k(13)}}`,
  spinKeyframes,
  drumCss,
  `.bd .washer{width:${k(23)};height:${k(28)}}`,
  '@media(prefers-reduced-motion:reduce){.washer .drum.on{animation:none}}',
  '.roam{animation:roam 46s ease-in-out infinite}',
  '@keyframes roam{0%,100%{transform:translate(-50%,-50%)}20%{transform:translate(calc(-50% + var(--k)*120px),calc(-50% + var(--k)*230px))}40%{transform:translate(calc(-50% + var(--k)*260px),calc(-50% + var(--k)*420px))}60%{transform:translate(calc(-50% + var(--k)*60px),calc(-50% + var(--k)*540px))}80%{transform:translate(calc(-50% - var(--k)*150px),calc(-50% + var(--k)*260px))}}',
  '@keyframes roamp{0%,100%{transform:translate(-50%,-50%)}20%{transform:translate(calc(-50% + var(--k)*230px),calc(-50% - var(--k)*120px))}40%{transform:translate(calc(-50% + var(--k)*420px),calc(-50% - var(--k)*260px))}60%{transform:translate(calc(-50% + var(--k)*540px),calc(-50% - var(--k)*60px))}80%{transform:translate(calc(-50% + var(--k)*260px),calc(-50% + var(--k)*150px))}}',
  ':host(.isport) .roam{animation-name:roamp}',
].join('');

/** What moves: the robot and its track, the TV, the speaker, snow and rain. */
export const liveCss = [
  // Vacuum trail and dot, header buttons, TV, speaker, snow and rain
  '.vtrail{fill:none;stroke:rgba(120,210,255,.6);stroke-width:4;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 7}',
  '.floor.vac{fill:rgba(110,200,255,.13)}',
  // Keep the marker on the latest sample, even on the first fix or after a gap.
  `.vdot{width:max(22px,${k(28)});aspect-ratio:1;border-radius:50%;background:#78cdff;color:#062033;display:grid;
    place-items:center;box-shadow:0 0 0 1px #062033,0 0 ${k(16)} #6ec8ffcc;opacity:0}`,
  '.vdot.on{opacity:1}',
  `.vdot ha-icon{--mdc-icon-size:max(14px,${k(17)})}`,
  '.vdot.delayed{background:#cbd5e1;box-shadow:0 0 0 1px #062033}',
  `.vdot.delayed::after{content:"Last seen";position:absolute;top:calc(100% + 3px);background:#10182e;color:white;
    font-size:11px;white-space:nowrap;border-radius:6px;padding:2px 5px}`,
  '.over>.vdot{pointer-events:none}',
  '.tv{transition:stroke .8s,filter .8s}',
  '.tv.on{stroke:#3d6390}',
  '.tvl{opacity:0;transition:opacity 1.5s}',
  '.tvl.on{opacity:1}',
  '.tvl.on path{animation:tvfl 11s ease-in-out infinite}',
  '@keyframes tvfl{0%,100%{opacity:1}23%{opacity:.8}41%{opacity:.95}58%{opacity:.74}77%{opacity:.9}}',
  `.spk{width:calc(var(--k)*34px);height:calc(var(--k)*34px);border-radius:50%;display:flex;align-items:center;
    justify-content:center;cursor:pointer;background:rgba(10,16,36,.55);border:1px solid rgba(255,255,255,.18);
    color:rgba(255,255,255,.6);transition:background .5s,color .5s,box-shadow .5s}`,
  '.spk ha-icon{--mdc-icon-size:calc(var(--k)*19px)}',
  '.spk.on{background:rgba(125,211,252,.85);color:#06202e;box-shadow:0 0 calc(var(--k)*16px) rgba(125,211,252,.7)}',
  '.spk.paused{color:#7dd3fc}',
  `.spk .st{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:calc(var(--k)*3px);
    max-width:calc(var(--k)*170px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
    font-size:calc(var(--k)*10.5px);background:rgba(10,16,36,.6);padding:calc(var(--k)*1px) calc(var(--k)*7px);
    border-radius:calc(var(--k)*8px);color:#fff}`,
  '.wxp .sn,.wxp .rn{display:none}',
  '.wxp.snow .sn{display:block;fill:rgba(255,255,255,.75);animation:fallL linear infinite}',
  '.wxp.rain .rn{display:block;stroke:rgba(170,215,255,.36);stroke-width:1.3;stroke-linecap:round;animation:fallL linear infinite}',
  '.wxp.rain .rn:nth-of-type(3n){display:none}',
  ':host(.isport) .wxp .sn,:host(.isport) .wxp .rn{animation-name:fallP}',
  '@keyframes fallL{from{transform:translate(0,-210px)}to{transform:translate(0,40px)}}',
  '@keyframes fallP{from{transform:translate(210px,0)}to{transform:translate(-40px,0)}}',
  '.vdot .nose{position:absolute;inset:-32%;transform:rotate(var(--h,0deg));opacity:0}',
  '.vdot.hd .nose{opacity:1}',
  '.vdot .nose::before{content:"";position:absolute;left:37%;top:0;width:26%;height:16%;background:#b5e6ff;clip-path:polygon(50% 0,100% 100%,50% 80%,0 100%)}',
].join('');
