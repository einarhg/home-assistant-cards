// The plan and what is drawn on it. The Home Map’s order of rules (styles.ts) puts other parts in between.

import { artworkCss, FURNITURE_LINE } from '../../features/floorplan/artwork-styles.ts';
import { BULBS_APART } from '../../features/floorplan/lamp-shape.ts';
import { REACHES } from '../../features/floorplan/reach.ts';
import { applianceMotionCss } from '../../devices/appliance/index.ts';
import { breath, breathing, endless, LARGE } from '../../ui/beat.ts';
import { splitCss } from '../../ui/room-name.ts';
import { BAD, BLINK, GOOD, NAVY, SKY, SKY_INK, SOFT, TEXT, spinKeyframes, k, px, u } from '../../ui/styles.ts';

/** Small bulbs dim for a moment, and rest `rest` seconds. */
const twinkle = (name: string, rest: number) => endless(name, LARGE, 'opacity:1', [rest, 'opacity:1'], [2, 'opacity:.3'], [2, 'opacity:1']);
const TWINKLE = twinkle('twinkle', 3), SPARSE = twinkle('sparse', 4.4);
/** The rings round a speaker that plays: quick at first, then slower and fainter. */
const ring = (scale: number, opacity: number) => `transform:scale(${scale});opacity:${opacity}`;
const RING = endless('ring', LARGE, ring(1, 0.7), [1.5, ring(2.05, 0.4)], [2, ring(2.9, 0.16)], [2.5, ring(3.4, 0)]);
const WARM = breath('warm', 0.42, 0.62);
/** The dot of somebody in the room, and the light round an appliance that waits for somebody. */
const BREATHE = breath('breathe', 0.75, 1);
const WAITS = breathing('waitp', 0.3, (strength) => `box-shadow:0 0 calc(var(--k)*18px) rgba(255,170,60,${+(0.6 * strength).toFixed(4)})`);

/** What stands on the plan: dark enough for its letters on a sunny floor. */
const LABEL = `background:${NAVY}eb;border:1px solid #daecff30`;
/** The label of a room that is picked. The colour of its reading still shows on it. */
export const CHOSEN_LABEL = `background:#173955;border-color:#8ad9ff;box-shadow:0 0 0 .75px ${SKY},0 2px 6px #06142650`;

/** Rooms, furniture, walls, doors, the glow of the lamps. */
export const planCss = [
  '.stage{flex:1 1 auto;position:relative;min-height:0;min-width:0;margin:0 0 var(--tools) var(--column)}',
  '.plan{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}',
  '.plan>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}',
  '.plan>svg:not(.map){pointer-events:none}',
  '.camera-cone{opacity:.4;transition:opacity .6s}.camera-cone.act{opacity:1}',
  ':host(:is(.lights,.climate,.chores,.collection)) .camera-cones{display:none}',
  '.over{position:absolute;inset:0;pointer-events:none;isolation:isolate}',
  // Below the rooms' names, unless it needs somebody
  '.over>:is(.bd:not(.bad,.warn),.spk){z-index:-1}',
  '.over>*{pointer-events:auto;position:absolute;transform:translate(-50%,-50%)}',
  `.cinema{display:grid;place-items:center;width:38px;height:max(44px,${k(180)});color:${SKY}}
  .cinema ha-icon{display:grid;place-items:center;background:${NAVY}eb;border:1px solid ${SKY}88;border-radius:50%;width:24px;height:24px;--mdc-icon-size:15px}
  .cinema:hover ha-icon{background:#34516e}
  :host(.turned) .cinema{height:38px;width:max(44px,${k(180)})}`,
  // The rooms are solid, so that the weather stays outside. The shadow lies underneath.
  `.solid{fill:var(--ground,${NAVY})}`,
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
  `.floors{position:absolute;left:calc(-1*var(--column));bottom:calc(-1 * var(--tools));width:max-content;margin:0;z-index:3}
  .floors>button{flex:none;min-width:${px(44)};padding:0 ${px(12)}}
  .floors.column{flex-flow:column-reverse}
  .floors.column>button{padding:0 .5em}`, // the lowest floor is the first in the settings, and a narrow column leaves the plan more room
  // Light glow and the speaker rings
  '.glow{mix-blend-mode:screen;pointer-events:none;transition:opacity .65s ease-in-out}',
  '.lm{transition:opacity 1.2s}',
  `.bulbs{fill:none;stroke-width:6;stroke-linecap:round;stroke-dasharray:0 ${BULBS_APART};stroke:rgba(255,255,255,.18);transition:stroke .8s}`,
  '.wsh path{fill:none;stroke:rgba(0,0,0,.2);stroke-linecap:square}',
  `.bulbh{fill:none;stroke-width:15;stroke-linecap:round;stroke-dasharray:0 ${BULBS_APART};stroke:transparent;transition:stroke .8s}`,
  ':is(.strip,.spots,.beams):is(.bulbs,.bulbh){stroke-dasharray:none;stroke-linejoin:round}',
  '.spots.bulbs{stroke-width:12}',
  '.spots.bulbh{stroke-width:26}',
  '.beams.bulbs{stroke-width:4.5}',
  '.beams.bulbh{stroke-width:11}',
  ':is(.spots,.beams) path{transition:inherit}',
  '.unseen{visibility:hidden}',
  // Small bulbs. They dim one after another, never two neighbours at once.
  '.twinkle.bulbs{stroke-width:7}',
  '.twinkle.bulbh{stroke-width:17}',
  `.twinkle.on path{animation:${TWINKLE.run}}
  .twinkle.on path:nth-child(3n+1){animation-delay:${TWINKLE.late(0.35)}}
  .twinkle.on path:nth-child(3n+2){animation:${SPARSE.run};animation-delay:${SPARSE.late(0.54)}}`,
  TWINKLE.keyframes, SPARSE.keyframes,
  `.spk .ring{position:absolute;inset:-1px;border-radius:50%;border:calc(var(--k)*1.5px) solid ${SKY}8c;opacity:0;pointer-events:none}`,
  `.spk.on .ring{animation:${RING.run}}.spk.on .ring.r2{animation-delay:${RING.late(0.5)}}${RING.keyframes}`,
].join('');

/** The cloth of a curtain or a blind without a colour in the settings. */
const LINEN = '#e0d2ba';

/** Keeps letters without a box apart from the light and the furniture below them. */
const HALO = [2, 2, 4, 8].map((blur) => `0 0 ${blur}px ${NAVY}`).join();

/** Radiators, curtains, and the chips and badges on the plan. The lamps' buttons are in lights-styles.ts. */
export const fixturesCss = [
  // Radiators and curtains
  '.rad{stroke:rgba(200,215,240,.75);stroke-width:7;stroke-dasharray:3 2;transition:stroke 2s}',
  '.radglow{opacity:0;transition:opacity 2s;pointer-events:none}',
  '.heat .rad{stroke:#e8a773}',
  `.heat .radglow{animation:${WARM.run}}${WARM.keyframes}`,
  '.curt{fill:none;pointer-events:auto;stroke-linecap:round;stroke-linejoin:round}',
  '.curt-rail{stroke:rgba(225,235,255,.35);stroke-width:1.5;pointer-events:none}',
  `.curt :is(.cloth,.fold){stroke:var(--cloth,${LINEN});transition:d var(--moves,.8s)}`,
  '.curt .cloth{stroke-width:6;opacity:.36}',
  '.curt .fold{stroke-width:1.5;opacity:.9}',
  // Room chips and badges on the map. The letters grow with the plan, on a screen higher than 1080 pixels further than on others.
  `.rchip{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:44px;gap:2px;padding:4px 7px;border-radius:10px;cursor:pointer;
    ${LABEL};border-color:#e2f1ff2b;color:${TEXT};box-shadow:0 2px 6px #06142638;line-height:1.1;transition:border-color .3s,background .3s}
  .rchip .n{font-size:clamp(12px,${k(18)},max(16px,${u(1.45)}));font-weight:550;white-space:nowrap;display:flex;align-items:center}
  .rchip .v{font-size:clamp(11px,${k(16)},max(14px,${u(1.27)}));white-space:nowrap;font-variant-numeric:tabular-nums}
  .rchip .dot{display:none;width:5px;height:5px;margin-right:5px;border-radius:50%;background:${GOOD}}
  .rchip.occ .dot{display:block;animation:${BREATHE.run}}
  .rchip:hover{border-color:white}
  .rchip.sel{${CHOSEN_LABEL}}`,
  splitCss,
  // Where names are wider than their rooms (label-fit.ts), a label is only its letters. Its box would cover what is in the room. No mark makes
  // it wider: the dot for somebody in the room is beside it, and a room that is picked has the colour.
  `#over.cramped>.rchip{min-width:0;min-height:0;padding:1px 3px;border-radius:8px}
  #over.cramped>.rchip:not(.sel,.chosen,.held){background:none;border-color:transparent;box-shadow:none;text-shadow:${HALO}}
  #over.cramped .n{line-height:1}
  #over.cramped .dot{position:absolute;right:100%;margin:0}
  #over.cramped .ck{display:none}`,
  BREATHE.keyframes,
  `.bd{width:${k(40)};height:${k(40)};border-radius:${k(13)};display:flex;align-items:center;justify-content:center;
    cursor:pointer;${LABEL};color:${TEXT};
    transition:background .5s,border-color .5s}`,
  // A small button takes a tap beside it, as far as label-fit.ts has found room.
  '.over>[data-reach]::before{content:"";position:absolute}',
  ...REACHES.map((far) => `[data-reach="${far}"]::before{inset:-${far}px}`),
  `.bd ha-icon{--mdc-icon-size:${k(21)}}`,
  `.bd.good{color:${GOOD}}`,
  '.bd.warn{color:#ffb347;border-color:rgba(255,179,71,.6)}',
  // Only its edge blinks: a word that fades with it is too faint to read for half of the time.
  `.bd.bad{color:${BAD};border-color:transparent}
  .bd.bad::after{content:'';position:absolute;inset:-2px;border:2px solid ${BAD};border-radius:inherit;box-shadow:0 0 8px ${BAD};pointer-events:none;
    animation:${BLINK.run}}`,
  '.bd.act{background:#205884;border-color:#96d7ff}',
  '.bd.hot{background:rgba(255,140,90,.45);border-color:rgba(255,190,140,.8)}',
  `.bd.wait{color:#ffb347;border-color:rgba(255,179,71,.75);background:rgba(255,150,60,.22);animation:${WAITS.run}}${WAITS.keyframes}`,
  `.bd .lbl{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:${k(4)};font-size:max(12px,${k(11)});
    white-space:nowrap;background:${NAVY}e0;padding:2px 7px;border-radius:8px;line-height:1.25}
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
  `.vdot{width:max(22px,${k(28)});aspect-ratio:1;border-radius:50%;background:${SKY};color:${SKY_INK};display:grid;
    place-items:center;box-shadow:0 0 0 1px ${SKY_INK},0 0 ${k(10)} ${SKY}99;opacity:0}`,
  '.vdot.on{opacity:1}',
  `.vdot ha-icon{--mdc-icon-size:max(14px,${k(17)})}`,
  `.vdot.delayed{background:#cbd5e1;box-shadow:0 0 0 1px ${SKY_INK}}`,
  `.vdot.delayed::after{content:var(--last-seen);position:absolute;top:calc(100% + 3px);background:${NAVY};color:${TEXT};
    font-size:11px;white-space:nowrap;border-radius:6px;padding:2px 5px}`,
  '.over>.vdot{pointer-events:none}.over>.vdot.on{pointer-events:auto;cursor:pointer}',
  '.tv{transition:stroke .8s,filter .8s}',
  '.tv.on{stroke:#3d6390}',
  '.tvl{opacity:0;transition:opacity 1.5s}',
  '.tvl.on{opacity:1}',
  `.spk{width:calc(var(--k)*34px);height:calc(var(--k)*34px);border-radius:50%;display:flex;align-items:center;
    justify-content:center;cursor:pointer;${LABEL};color:${SOFT};transition:background .5s,color .5s,box-shadow .5s}`,
  '.spk ha-icon{--mdc-icon-size:calc(var(--k)*19px)}',
  `.spk.on{background:${SKY};color:${SKY_INK};box-shadow:0 0 calc(var(--k)*10px) ${SKY}66}`,
  `.spk.paused{color:${SKY}}`,
  `.spk .st{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:calc(var(--k)*3px);
    max-width:max(140px,calc(var(--k)*170px));overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
    font-size:max(12px,${k(11)});background:${NAVY}e0;padding:2px 7px;border-radius:8px;line-height:1.25;color:${TEXT}}`,
  '.vdot .nose{position:absolute;inset:-32%;transform:rotate(var(--h,0deg));opacity:0}',
  '.vdot.hd .nose{opacity:1}',
  '.vdot .nose::before{content:"";position:absolute;left:37%;top:0;width:26%;height:16%;background:#b5e6ff;clip-path:polygon(50% 0,100% 100%,50% 80%,0 100%)}',
].join('');
