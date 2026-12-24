// Which layout the Home Map takes for the space it has, and which way round the plan lies in it. layout-styles.ts says what each
// layout looks like.

import type { Floor } from '../../home/home.ts';

/** What the plan leaves free below it where the panel is there, in pixels: enough for the panel's first buttons. */
export const PANEL_PEEK = { isport: 175, stacked: 100 };
/** The strip under the plan for the buttons of the floors, in pixels. */
export const FLOORS_STRIP = 50;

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

/** Whether the plan is turned a quarter: on an upright screen it stands, and on a nearly square one, above the panel, it lies. */
export const isTurned = ({ isport, stacked }: Pick<ReturnType<typeof layoutFor>, 'isport' | 'stacked'>, { w, h }: Floor['view']) =>
  isport ? w > h : stacked && h > w;
