// How furniture looks on the plan: the symbols (furniture/), and the classes for a home's own drawing. Homes use these
// names in their settings, so they stay. docs/floor-plan.md lists them.

import { breath, endless, SMALL } from '../../ui/beat.ts';

/** The lines of furniture and the inside of what is solid. The light and the colour of the floor show through both. */
export const FURNITURE_LINE = 'rgba(225,235,255,.32)';
export const FURNITURE_FILL = 'rgba(255,255,255,.045)';

/** The filling of what is soft: lighter in the middle, whichever way it is turned. Once in a drawing with furniture. */
export const SOFT = '<defs><radialGradient id="furniture-soft"><stop stop-color="#e1ebff" stop-opacity=".2"/>'
  + '<stop offset="1" stop-color="#e1ebff" stop-opacity=".07"/></radialGradient></defs>';

const RIPPLE = breath('ripple', 10, 0.78, 1), MIST = breath('mist', 9, 0.7, 1);
/** A wisp rises, and is gone before it is up. */
const wisp = (opacity: number, y: number) => `opacity:${opacity};transform:translateY(${y}px)`;
const STEAM = endless('steam', SMALL, wisp(0, 8), [3.2, wisp(0.8, -4)], [4.8, wisp(0, -22)]);

export const artworkCss = [
  `.f{fill:none;stroke:${FURNITURE_LINE};stroke-width:2;stroke-linejoin:round;stroke-linecap:round}`,
  `.f.solid{fill:${FURNITURE_FILL}}`,
  '.f.thin{stroke:rgba(225,235,255,.2);stroke-width:1.5}',
  '.f.rug{fill:rgba(225,235,255,.035);stroke:rgba(225,235,255,.17);stroke-width:1.5}',
  '.f.fringe{stroke:rgba(225,235,255,.17);stroke-width:5;stroke-dasharray:1.2 3.4;stroke-linecap:butt}',
  // From the floor up: the piece's shadow, its dark bottom, what is hard on it and what is soft, and what is hollow
  '.shade{fill:rgba(2,6,18,.22);stroke:rgba(2,6,18,.14);stroke-width:9;stroke-linejoin:round}',
  '.f.base{fill:rgba(8,14,34,.3);stroke:rgba(225,235,255,.3)}',
  '.f.pad{fill:rgba(225,235,255,.1);stroke:rgba(225,235,255,.26);stroke-width:1.5}',
  '.f.soft{fill:url(#furniture-soft);stroke:rgba(225,235,255,.26);stroke-width:1.5}',
  '.f.top{fill:rgba(225,235,255,.07);stroke:rgba(225,235,255,.26);stroke-width:1.5}',
  '.f.wood{fill:rgba(255,214,165,.1);stroke:rgba(255,226,192,.32);stroke-width:1.5}',
  '.f.hollow{fill:rgba(4,9,26,.32);stroke:rgba(225,235,255,.2);stroke-width:1.5}',
  '.f.fine{stroke:rgba(225,235,255,.13);stroke-width:1}',
  '.f.rod{stroke:rgba(225,235,255,.45);stroke-width:3}',
  '.f.glass{stroke:rgba(160,220,255,.5);stroke-width:2}',
  '.f.plant{stroke:rgba(120,220,150,.55)}',
  `.f.bbq{fill:${FURNITURE_FILL};stroke:rgba(225,235,255,.28)}`,
  '.f.bars{stroke:rgba(255,175,120,.4);stroke-width:2}',
  `.f.seat{fill:${FURNITURE_FILL};stroke:rgba(225,235,255,.4)}`,
  '.f.knob{stroke:rgba(225,235,255,.5);stroke-width:1.6;fill:rgba(255,255,255,.07)}',
  '.f.pot{fill:rgba(170,130,100,.16);stroke:rgba(225,200,175,.3)}',
  '.soil{fill:rgba(40,30,25,.25)}',
  '.lf{fill:rgba(130,185,145,.22);stroke:rgba(190,230,200,.38);stroke-width:1.2;stroke-linejoin:round}',
  '.vn{fill:none;stroke:rgba(225,240,230,.22);stroke-width:1}',
  '.f.ghost{fill:rgba(255,255,255,.03);stroke:rgba(225,235,255,.42);stroke-dasharray:7 7}',
  '.tub{fill:url(#water);opacity:.25;transition:opacity 1s}',
  `.tub.on{opacity:.9;animation:${RIPPLE.run}}${RIPPLE.keyframes}`,
  '.steam{opacity:0;transition:opacity 1s}',
  '.shower{opacity:0;transition:opacity 3s;pointer-events:none}',
  '.shower .mist{fill:rgba(225,240,255,.16);stroke:none;opacity:.7}',
  // Nothing moves while nobody sees it
  `.shower:has(.steam.on) .mist{animation:${MIST.run}}${MIST.keyframes}`,
  '.steam.on{opacity:1}',
  '.steam path{fill:none;stroke:rgba(255,255,255,.35);stroke-width:3;stroke-linecap:round;opacity:0}',
  `.steam.on path{opacity:1;animation:${STEAM.run}}${STEAM.keyframes}
  .steam.on path:nth-child(2){animation-delay:${STEAM.late(1 / 3)}}
  .steam.on path:nth-child(3){animation-delay:${STEAM.late(2 / 3)}}`,
].join('');
