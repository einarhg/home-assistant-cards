// The Home Map's CSS. The order counts: a later rule wins over an earlier one that is as specific.
//
// Sizes: u(n) follows the screen (the house style unit); k(n) follows the plan, whose scale --k the card sets so the plan
// fits, so things drawn on the map keep their size on it.

import { choresCss } from './chores-styles.ts';
import { deviceTabCss } from './device-tab-styles.ts';
import { climateCss } from './climate-styles.ts';
import { layoutCss } from './layout-styles.ts';
import { lightsCss } from './lights-styles.ts';
import { overlayCss } from './overlay-styles.ts';
import { mediaCss } from './media-styles.ts';
import { pageCss } from './page-styles.ts';
import { fixturesCss, liveCss, planCss } from './plan-styles.ts';
import { roomSheetCss } from './sheet-styles.ts';
import { restingCss } from '../../features/photos/resting.ts';
import { sideCss } from './side-styles.ts';
import { skyCss } from './sky-styles.ts';
import { stillCss } from '../../ui/styles.ts';

export const CSS = [
  pageCss, skyCss, planCss, sideCss, fixturesCss, roomSheetCss, liveCss, overlayCss, lightsCss, mediaCss, layoutCss, climateCss, choresCss, deviceTabCss,
  restingCss,
  // What nobody sees needs no painting. The photo has come up by then.
  ':host(.resting) :is(.bg,.shade,.root,.low,.sheet,.wpop){visibility:hidden;transition:visibility 0s 1.6s}',
  stillCss,
].join('');
