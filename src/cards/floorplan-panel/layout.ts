// Which layout the Home Map takes for the space it has, and which way round the plan lies in it. layout-styles.ts says what each
// layout looks like.

import type { Floor } from '../../home/home.ts';

/**
 * What the plan leaves free below it where the panel is there, in pixels: enough for the panel's first row of buttons, and to see that more
 * follows. Where a nearly square screen is cramped too, the plan needs that room more, and only the panel's edge shows, with nothing on it to
 * tap by mistake.
 */
export const PANEL_PEEK = { isport: 92, stacked: 100, cramped: 34 };
/** The strip for the buttons of the floors, in pixels: under the plan, or the top of the panel. */
export const FLOORS_STRIP = 50;
/** The plan and its buttons stay as they are while that leaves the plan at least this part of the size it could have. */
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

/**
 * Whether the plan is turned a quarter: on an upright screen it stands, and on a nearly square one, above the panel, it lies. Beside the panel
 * a tall plan lies where that makes it much larger. There the largest of the home's floors decides for all, so that the stairs stay where they
 * are. `width`, `height`: what there is for the plan.
 */
export function isTurned(
  { isport, stacked }: Pick<ReturnType<typeof layoutFor>, 'isport' | 'stacked'>, view: Floor['view'], floors: readonly Pick<Floor, 'view'>[],
  width: number, height: number,
) {
  if (isport) return view.w > view.h;
  if (stacked) return view.h > view.w;
  const { w, h } = floors.map((floor) => floor.view).reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a), view);
  return h > w && Math.min(width / w, height / h) < LARGE_ENOUGH * Math.min(width / h, height / w);
}

/**
 * Whether the floors' buttons go to the top of the panel, because the plan would be much smaller with them under it.
 * `width`, `height`: what there is for the plan, its buttons and the panel's edge. `shape`: the plan's width and height as it is drawn.
 */
export function floorsOnPanel(
  { stacked, narrow }: Pick<ReturnType<typeof layoutFor>, 'stacked' | 'narrow'>, width: number, height: number, [w, h]: readonly [number, number],
) {
  const size = (free: number) => Math.min((width * h) / w, height - free);
  return stacked && narrow && size(FLOORS_STRIP + PANEL_PEEK.cramped) < LARGE_ENOUGH * size(Math.max(FLOORS_STRIP, PANEL_PEEK.cramped));
}
