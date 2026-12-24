// Which layout the Home Map takes for the space it has. layout-styles.ts says what each one looks like.

/** The layouts for a card this wide in this window. Going by the space there is, folding a phone works too. */
export function layoutFor(width: number) {
  const { innerHeight: height, innerWidth } = window;
  const medium = width >= 600 && width < 940 && height >= 560 && height <= 1.5 * width;
  return {
    medium,
    compact: !medium && (width < 940 || height < 620),
    /** The plan above the side panel, so that lamps close to each other stay apart. */
    stacked: medium && (width < 750 || height >= innerWidth),
    isport: !medium && height > 1.15 * width,
    /** The tabs go to the bottom edge. */
    narrow: width < 600,
  };
}
