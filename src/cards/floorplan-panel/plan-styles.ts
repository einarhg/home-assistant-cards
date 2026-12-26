// The plan and what is drawn on it. The Home Map’s order of rules (styles.ts) puts other parts in between.

import { artworkCss, FURNITURE_LINE } from '../../features/floorplan/artwork-styles.ts';
import { BULBS_APART } from '../../features/floorplan/lamp-shape.ts';
import { applianceMotionCss } from '../../devices/appliance/index.ts';
import { splitCss } from '../../ui/room-name.ts';
import { SKY_INK, spinKeyframes, k, u } from '../../ui/styles.ts';

/** Rooms, furniture, walls, doors, the glow of the lamps. */
export const planCss = [
  '.stage{flex:1 1 auto;position:relative;min-height:0;min-width:0;margin:0 0 var(--tools) var(--column)}',
  '.plan{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}',
  '.plan>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}',
  '.plan>svg:not(.map){pointer-events:none}',
  '.over{position:absolute;inset:0;pointer-events:none;isolation:isolate}',
  // Below the rooms' names, unless it needs somebody
  '.over>:is(.bd:not(.bad,.warn),.spk){z-index:-1}',
  '.over>*{pointer-events:auto;position:absolute;transform:translate(-50%,-50%)}',
  `.cinema{display:grid;place-items:center;width:38px;height:max(44px,${k(180)});color:#c6e2ff}
  .cinema ha-icon{display:grid;place-items:center;background:#101930ec;border:1px solid #addaff88;border-radius:50%;width:24px;height:24px;--mdc-icon-size:15px}
  .cinema:hover ha-icon{background:#34516e}
  :host(.turned) .cinema{height:38px;width:max(44px,${k(180)})}`,
  // The rooms are solid, so that the weather stays outside. What is below them is around the home: its shadow and its light.
  '.solid{fill:var(--ground,#0a1226)}',
  '.flooring :is(.seams,.grain,.joints){fill:none;stroke:rgba(0,0,0,.13);stroke-width:1.1}',
  '.flooring .grain{stroke:rgba(0,0,0,.03)}',
  '.floor{fill:rgba(255,255,255,.045);stroke:none;cursor:pointer;transition:fill .5s}',
  '.floor.sel{fill:rgba(140,190,255,.14)}',
  '.rchip.sm .v{display:none}',
  artworkCss,
  // Walls, windows and doors
  `.tv{stroke:${FURNITURE_LINE};stroke-width:7;stroke-linecap:round}`,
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
  `.floors{position:absolute;left:calc(-1*var(--column));bottom:calc(-1 * var(--tools));width:max-content;margin:0;z-index:3;
    background:rgba(10,16,36,.72)}
  .floors button{flex:none;height:auto;min-width:38px;min-height:38px;padding:0 ${u(1.8)}}
  .floors.column{flex-flow:column-reverse}
  .floors.column button{padding:0 .5em}`, // the lowest floor is the first in the settings, and a narrow column leaves the plan more room
  // Light glow and the speaker rings
  '.glow{mix-blend-mode:screen;pointer-events:none;transition:opacity .65s ease-in-out}',
  '.lm{transition:opacity 1.2s}',
  `.bulbs{fill:none;stroke-width:6;stroke-linecap:round;stroke-dasharray:0 ${BULBS_APART};stroke:rgba(255,255,255,.18);transition:stroke .8s}`,
  '.wsh path{fill:none;stroke:rgba(0,0,0,.2);stroke-linecap:square}',
  `.bulbh{fill:none;stroke-width:15;stroke-linecap:round;stroke-dasharray:0 ${BULBS_APART};stroke:transparent;transition:stroke .8s}`,
  ':is(.strip,.spots):is(.bulbs,.bulbh){stroke-dasharray:none;stroke-linejoin:round}',
  '.spots.bulbs{stroke-width:12}',
  '.spots.bulbh{stroke-width:26}',
  '.spots path{transition:inherit}',
  // Small bulbs. They dim one after another, never two neighbours at once.
  '.twinkle.bulbs{stroke-width:7}',
  '.twinkle.bulbh{stroke-width:17}',
  '.twinkle.on path{animation:twinkle 3.4s ease-in-out infinite}',
  '.twinkle.on path:nth-child(3n+1){animation-delay:-1.2s}',
  '.twinkle.on path:nth-child(3n+2){animation-delay:-2.5s;animation-duration:4.6s}',
  '@keyframes twinkle{0%,55%,100%{opacity:1}78%{opacity:.3}}',
  '@media(prefers-reduced-motion:reduce){.twinkle.on path{animation:none}}',
  '.spk .ring{position:absolute;inset:-1px;border-radius:50%;border:calc(var(--k)*1.5px) solid rgba(125,211,252,.55);opacity:0;pointer-events:none}',
  '.spk.on .ring{animation:ring 3.6s ease-out infinite}',
  '.spk.on .ring.r2{animation-delay:1.8s}',
  '@keyframes ring{0%{transform:scale(1);opacity:.7}100%{transform:scale(3.4);opacity:0}}',
].join('');

/** Keeps letters without a box apart from the light and the furniture below them. */
const HALO = [2, 2, 4, 8].map((blur) => `0 0 ${blur}px #0a1226`).join();

/** Radiators, curtains, and the chips and badges on the plan. The lamps' buttons are in lights-styles.ts. */
export const fixturesCss = [
  // Radiators and curtains
  '.rad{stroke:rgba(200,215,240,.75);stroke-width:7;stroke-dasharray:3 2;transition:stroke 2s}',
  '.radglow{opacity:0;transition:opacity 2s;pointer-events:none}',
  '.heat .rad{stroke:#e8a773}',
  '.heat .radglow{animation:warm 12s ease-in-out infinite}',
  '@keyframes warm{0%,100%{opacity:.42}50%{opacity:.62}}',
  '.curt{fill:none;pointer-events:auto;stroke-linecap:round;stroke-linejoin:round}',
  '.curt-rail{stroke:rgba(225,235,255,.35);stroke-width:1.5;pointer-events:none}',
  '.curt :is(.cloth,.fold){stroke:var(--cloth,#d9c7ff);transition:d var(--moves,.8s)}',
  '.curt .cloth{stroke-width:6;opacity:.36}',
  '.curt .fold{stroke-width:1.5;opacity:.9}',
  // Room chips and badges on the map. The letters grow with the plan, on a screen higher than 1080 pixels further than on others.
  `.rchip{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:44px;gap:2px;padding:4px 7px;border-radius:12px;cursor:pointer;
    background:rgba(13,25,48,.86);border:1px solid #d4ebff48;box-shadow:0 2px 6px #06142633;line-height:1.1;transition:border-color .3s,background .3s}
  .rchip .n{font-size:clamp(12px,${k(18)},max(16px,${u(1.45)}));font-weight:600;white-space:nowrap;display:flex;align-items:center}
  .rchip .v{font-size:clamp(11px,${k(16)},max(14px,${u(1.27)}));opacity:.85;white-space:nowrap;font-variant-numeric:tabular-nums}
  .rchip .dot{display:none;width:5px;height:5px;margin-right:5px;border-radius:50%;background:#7dffb0;box-shadow:0 0 5px #7dffb0}
  .rchip.occ .dot{display:block;animation:breathe 4s ease-in-out infinite}
  .rchip:hover{border-color:white}
  .rchip.sel{background:var(--map-accent);color:${SKY_INK};box-shadow:0 0 0 3px #0e1a2e66}
  .rchip.sel .v{color:inherit!important;opacity:1}`,
  splitCss,
  // Where names are wider than their rooms (label-fit.ts), a label is only its letters. Its box would cover what is in the room. No mark makes
  // it wider: the dot for somebody in the room is beside it, and a room that is picked has the colour.
  `#over.cramped>.rchip{min-width:0;min-height:0;padding:1px 3px;border-radius:8px}
  #over.cramped>.rchip:not(.sel,.pick,.held){background:none;border-color:transparent;box-shadow:none;text-shadow:${HALO}}
  #over.cramped .n{line-height:1}
  #over.cramped .dot{position:absolute;right:100%;margin:0}
  #over.cramped .ck{display:none}`,
  '@keyframes breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.35)}}',
  `.bd{width:${k(40)};height:${k(40)};border-radius:${k(13)};display:flex;align-items:center;justify-content:center;
    cursor:pointer;background:rgba(10,16,36,.6);border:1px solid rgba(255,255,255,.2);color:#fff;
    transition:background .5s,border-color .5s}`,
  `.bd ha-icon{--mdc-icon-size:${k(21)}}`,
  '.bd.good{color:#7dffb0}',
  '.bd.warn{color:#ffb347;border-color:rgba(255,179,71,.6)}',
  '.bd.bad{color:#ff5d5d;border-color:#ff5d5d;animation:blink 1s infinite}',
  '.bd.act{background:rgba(90,170,255,.45);border-color:rgba(160,210,255,.8)}',
  '.bd.hot{background:rgba(255,140,90,.45);border-color:rgba(255,190,140,.8)}',
  '.bd.wait{color:#ffb347;border-color:rgba(255,179,71,.75);background:rgba(255,150,60,.22);animation:waitp 4s ease-in-out infinite}',
  '@keyframes waitp{0%,100%{box-shadow:0 0 0 rgba(255,170,60,0)}50%{box-shadow:0 0 calc(var(--k)*18px) rgba(255,170,60,.7)}}',
  `.bd .lbl{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:${k(4)};font-size:max(12px,${k(11)});
    white-space:nowrap;background:rgba(10,16,36,.8);padding:2px 7px;border-radius:9px;line-height:1.25}
  .bd .lbl:empty{display:none}`,
  spinKeyframes,
  applianceMotionCss,
  `.bd .machine{width:${k(23)};height:${k(28)}}`,
].join('');

/** What moves: the robot and its track, the TV and the speaker. */
export const liveCss = [
  // Vacuum trail and dot, header buttons, TV, speaker
  '.vtrail{fill:none;stroke:rgba(120,210,255,.6);stroke-width:4;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 7}',
  '.floor.vac{fill:rgba(110,200,255,.13)}',
  // Keep the marker on the latest sample, even on the first fix or after a gap.
  `.vdot{width:max(22px,${k(28)});aspect-ratio:1;border-radius:50%;background:#78cdff;color:#062033;display:grid;
    place-items:center;box-shadow:0 0 0 1px #062033,0 0 ${k(16)} #6ec8ffcc;opacity:0}`,
  '.vdot.on{opacity:1}',
  `.vdot ha-icon{--mdc-icon-size:max(14px,${k(17)})}`,
  '.vdot.delayed{background:#cbd5e1;box-shadow:0 0 0 1px #062033}',
  `.vdot.delayed::after{content:var(--last-seen);position:absolute;top:calc(100% + 3px);background:#10182e;color:white;
    font-size:11px;white-space:nowrap;border-radius:6px;padding:2px 5px}`,
  '.over>.vdot{pointer-events:none}',
  '.tv{transition:stroke .8s,filter .8s}',
  '.tv.on{stroke:#3d6390}',
  '.tvl{opacity:0;transition:opacity 1.5s}',
  '.tvl.on{opacity:1}',
  `.spk{width:calc(var(--k)*34px);height:calc(var(--k)*34px);border-radius:50%;display:flex;align-items:center;
    justify-content:center;cursor:pointer;background:rgba(10,16,36,.55);border:1px solid rgba(255,255,255,.18);
    color:rgba(255,255,255,.6);transition:background .5s,color .5s,box-shadow .5s}`,
  '.spk ha-icon{--mdc-icon-size:calc(var(--k)*19px)}',
  '.spk.on{background:rgba(125,211,252,.85);color:#06202e;box-shadow:0 0 calc(var(--k)*16px) rgba(125,211,252,.7)}',
  '.spk.paused{color:#7dd3fc}',
  `.spk .st{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:calc(var(--k)*3px);
    max-width:max(140px,calc(var(--k)*170px));overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
    font-size:max(12px,${k(11)});background:rgba(10,16,36,.8);padding:2px 7px;border-radius:9px;line-height:1.25;color:#fff}`,
  '.vdot .nose{position:absolute;inset:-32%;transform:rotate(var(--h,0deg));opacity:0}',
  '.vdot.hd .nose{opacity:1}',
  '.vdot .nose::before{content:"";position:absolute;left:37%;top:0;width:26%;height:16%;background:#b5e6ff;clip-path:polygon(50% 0,100% 100%,50% 80%,0 100%)}',
].join('');
