// What is around the plan: the weather behind it, the shadow on the ground, snow, and the glass that lies over the sky.

import { backdropCss } from '../../features/floorplan/outside/backdrop.ts';
import { GLASS, onlyFor, SOLID_GLASS, withoutBlur } from '../../ui/styles.ts';

export const skyCss = [
  backdropCss('.bg'),
  // Darker at the top, where the clock is, and a little towards the other edges. A low sun is at the edge, and has to show there.
  `.shade{pointer-events:none;background:linear-gradient(180deg,rgba(2,6,18,.3),transparent 150px),
    radial-gradient(120% 95% at 50% 42%,transparent 55%,rgba(2,5,16,.34))}`,
  // Clip the shadow at the page edges to avoid sideways scrolling. Keep it centred on the plan beside the column of buttons.
  `.head{position:relative;z-index:1}
  .around{position:absolute;inset:0;pointer-events:none;transition:opacity .3s}
  .covered .around{opacity:.5}
  ${onlyFor(':host(:is(.medium,.compact,.isport))', `.around{inset:calc(-1*var(--edge));left:calc(-1*var(--edge) - var(--column));overflow:hidden}
    .ground{translate:calc(var(--column)/2)}`)}
  ${onlyFor(':host(:is(.isport,.stacked))', '.around{inset-inline:calc(-1*var(--column)) 0}')}
  .ground{position:absolute;opacity:0;transition:opacity 1.2s}
  .ground.front{opacity:1}`,
  '.lying{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}',
  '.ground,.lying{visibility:var(--weather,visible)}',
  // Where the side panel lies on the sky, all glass is darker, the more so the brighter it is out there: words on it have to be readable.
  onlyFor(':host(.v2:not(.isport,.stacked))', `
    {--glass:rgba(14,29,50,calc(.53 + var(--dim,.4)*.51))}
    .sheet{background:${GLASS}}`),
  // Without blur, rain and snow would run right behind the letters
  withoutBlur(onlyFor(':host(.v2:not(.isport,.stacked))', `{${SOLID_GLASS}}`)),
].join('');
