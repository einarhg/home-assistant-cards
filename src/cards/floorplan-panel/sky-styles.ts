// What is around the plan: the weather behind it, the shadow and the light on the ground, snow, and the glass that lies over the sky.

import { backdropCss } from '../../features/floorplan/outside/backdrop.ts';
import { onlyFor, withoutBlur } from '../../ui/styles.ts';

export const skyCss = [
  backdropCss('.bg'),
  // Darker at the top, where the clock is, and a little towards the other edges. A low sun is at the edge, and has to show there.
  `.shade{pointer-events:none;background:linear-gradient(180deg,rgba(2,6,18,.3),transparent 150px),
    radial-gradient(120% 95% at 50% 42%,transparent 55%,rgba(2,5,16,.34))}`,
  // The shadow and the light reach past the plan, but not over the top bar. Where the page scrolls they end at its edges, or it would
  // scroll sideways as well. A column of buttons beside the plan is on them, and they stay in the middle of the plan.
  `.head{position:relative;z-index:1}
  .around{position:absolute;inset:0;pointer-events:none;transition:opacity .3s}
  .covered .around{opacity:.5}
  ${onlyFor(':host(:is(.medium,.compact,.isport))', `.around{inset:calc(-1*var(--edge));left:calc(-1*var(--edge) - var(--column));overflow:hidden}
    .ground{translate:calc(var(--column)/2)}`)}
  ${onlyFor(':host(:is(.isport,.stacked))', '.around{inset-inline:calc(-1*var(--column)) 0}')}
  .ground{position:absolute;opacity:0;transition:opacity 1.2s}
  .ground.front{opacity:1}
  .live .ground{transition:none}`,
  '.lying{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}',
  '.ground,.lying{visibility:var(--weather,visible)}',
  // Where the side panel lies on the sky, all glass is darker, the more so the brighter it is out there: white text on it has to be
  // readable. Buttons keep their own look on top of it.
  onlyFor(':host(.v2:not(.isport,.stacked))', `
    .side{--glass:rgba(12,23,49,var(--dim,.4))}
    .side>.seg,.side .over-btn:not([aria-expanded=true]){background:linear-gradient(#ffffff14,#ffffff14),var(--glass)}
    .side .rc-vb:not(.go){background-color:rgba(12,23,49,.6)}
    .side .abtn:is(.on,.run,.sky,.live){background:linear-gradient(rgba(125,211,252,.24),rgba(125,211,252,.24)),rgba(12,23,49,.5)}`),
  // Without blur, rain and snow would run right behind the letters
  withoutBlur(onlyFor(':host(.v2:not(.isport,.stacked))', '.side{--glass:rgba(12,23,49,.8)}')),
].join('');
