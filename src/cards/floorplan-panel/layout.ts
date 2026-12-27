// Which layout the Home Map takes for the space it has, and which way round the plan lies in it. layout-styles.ts says what each
// layout looks like.

import type { Floor } from '../../home/home.ts';

/**
 * What the plan leaves free below it where the panel is there, in pixels: enough for the panel's first row of buttons, and to see that more
 * follows. Where a nearly square screen is cramped too, the plan needs that room more, and only the panel's edge shows, with nothing on it to
 * tap by mistake.
 */
export const PANEL_PEEK = { isport: 106, stacked: 100, cramped: 34 };
/** What the buttons of the floors keep free between themselves and the plan, in pixels. */
export const FLOORS_GAP = 4;
/** The plan is never lower than this on a low screen, where the page scrolls instead, in pixels. */
export const LOWEST_PLAN = 400;
/** The plan stays upright, and its buttons off the panel, while that leaves the plan at least this part of the size it could have. */
const LARGE_ENOUGH = 0.9;

/**
 * The layouts for a card this wide in this window. Going by the space there is, folding a phone works too. An unfolded phone stays
 * one when its owner makes everything on it larger: then it is narrower than 600 pixels, but still nearly square.
 * `text`: how much larger its text is drawn. Larger text needs the layout for a screen that is as much narrower.
 */
export function layoutFor(width: number, text = 1) {
  const { innerHeight: height, innerWidth } = window;
  const fits = width / text;
  const medium = fits < 940 && height >= 560 && height <= (width < 600 ? 1.25 : 1.5) * width;
  return {
    medium,
    compact: !medium && (fits < 940 || height < 620),
    /** The plan above the side panel, so that lamps close to each other stay apart. */
    stacked: medium && (fits < 750 || height >= innerWidth),
    isport: !medium && height > 1.15 * width,
    /** The tabs go to the bottom edge. */
    narrow: fits < 600,
  };
}

type Layout = ReturnType<typeof layoutFor>;
type Floors = readonly Pick<Floor, 'view'>[];

/**
 * What there is for the plan, the buttons of the floors and the panel's edge, in pixels. `row`, `column`: how much of the height those buttons
 * need under the plan, and of the width beside it.
 */
export interface Space { width: number; height: number; row: number; column: number }

/** The buttons of the floors: in a row under the plan, in a column beside it, or in a row at the top of the panel. */
export type FloorsPlace = 'under' | 'beside' | 'panel';

/** How large the plan gets with the buttons in each place. It gets the same room from layout-styles.ts. `w`, `h`: the plan as it is drawn. */
function scales({ isport, stacked, narrow, compact }: Layout, { width, height, row, column }: Space, w: number, h: number): Record<FloorsPlace, number> {
  const peek = isport ? PANEL_PEEK.isport : !stacked ? 0 : narrow ? PANEL_PEEK.cramped : PANEL_PEEK.stacked;
  const lowest = compact && !isport ? LOWEST_PLAN : 0;
  const scale = (across: number, down: number) => Math.min(across / w, Math.max(lowest, down) / h);
  return {
    under: scale(width, height - peek - row),
    beside: scale(width - column, height - peek),
    panel: stacked && narrow ? scale(width, height - Math.max(row, peek)) : 0,
  };
}

const largestOf = (floors: Floors) => floors.map(({ view }) => view).reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));

/**
 * Whether the plan is turned a quarter: on an upright screen it stands, and on a nearly square one, above the panel, it lies. Beside the panel
 * a tall plan lies where that makes it much larger. There the largest of the home's floors decides for all, so that the stairs stay where they
 * are.
 */
export function isTurned(layout: Layout, view: Floor['view'], floors: Floors, space: Space) {
  if (layout.isport) return view.w > view.h;
  if (layout.stacked) return view.h > view.w;
  const { w, h } = largestOf(floors);
  const largest = (across: number, down: number) => {
    const { under, beside } = scales(layout, space, across, down);
    return Math.max(under, beside);
  };
  return h > w && largest(w, h) < LARGE_ENOUGH * largest(h, w);
}

/**
 * Where the buttons of the floors are: under the plan or beside it, whichever leaves it larger. They go to the panel only where the plan would
 * be much smaller with either. The largest floor decides for all, so that a tap on one doesn't lay them the other way.
 */
export function floorsPlace(layout: Layout, floors: Floors, space: Space): FloorsPlace {
  const view = largestOf(floors);
  const [w, h] = isTurned(layout, view, floors, space) ? [view.h, view.w] : [view.w, view.h];
  const { under, beside, panel } = scales(layout, space, w, h);
  if (Math.max(under, beside) < LARGE_ENOUGH * panel) return 'panel';
  return beside > under ? 'beside' : 'under';
}
