// How furniture looks on the plan: the symbols (furniture.ts), and the classes for a home's own drawing. Homes use these
// names in their settings, so they stay. docs/floor-plan.md lists them.

/** The lines of furniture and the inside of what is solid. The light and the colour of the floor show through both. */
export const FURNITURE_LINE = 'rgba(225,235,255,.32)';
export const FURNITURE_FILL = 'rgba(255,255,255,.045)';

export const artworkCss = [
  `.f{fill:none;stroke:${FURNITURE_LINE};stroke-width:2;stroke-linejoin:round;stroke-linecap:round}`,
  `.f.solid{fill:${FURNITURE_FILL}}`,
  '.f.thin{stroke:rgba(225,235,255,.2);stroke-width:1.5}',
  '.f.rug{fill:rgba(255,255,255,.025);stroke:rgba(225,235,255,.16);stroke-dasharray:2 6}',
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
].join('');
