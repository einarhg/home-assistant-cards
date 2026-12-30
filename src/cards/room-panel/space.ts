// How much room the panel has. A low screen, or one that Home Assistant's own header takes a part of, would make every button too
// small for a finger. Before that the panel keeps what is used most, at a good size, and puts the rest on a page of its own.

import type { homePage } from './model.ts';

type HomeModel = ReturnType<typeof homePage>;

/** What the landscape page is drawn for, in units of --u: all of it, and what is left when it is short of room. */
export const WHOLE = [168, 100] as const, SHORT = [146, 84] as const;
/** The height of a button, in the same units, and the least a finger needs, in pixels. */
const BUTTON = 12.8, FINGER = 44;
/** Home Assistant's own bar, which may be above it. */
const HEADER = 64;

/** Whether the buttons would be too small with everything on the page. */
export const isShort = (width: number, height: number) => width > height && Math.min(width / WHOLE[0], height / WHOLE[1]) * BUTTON < FINGER;

/** So many of the room's buttons stay on the page. The curtains take the place of some. */
export const buttonsThatFit = ({ covers }: Pick<HomeModel, 'covers'>) => (covers ? 1 : 2);

/** Follows the size of the card. `changed` runs when it is short of room, or isn't any more. The card has the class `whole` while it fills
 * a screen that doesn't scroll. */
export class Space {
  short = false;
  private observer: ResizeObserver;

  constructor(card: HTMLElement, changed: () => void) {
    this.observer = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = card;
      const { innerHeight } = window;
      card.classList.toggle('whole', clientHeight >= innerHeight - HEADER && document.documentElement.scrollHeight <= innerHeight + 1);
      const short = isShort(clientWidth, clientHeight);
      if (!clientWidth || short === this.short) return;
      this.short = short;
      card.classList.toggle('short', short);
      changed();
    });
  }

  connect(card: HTMLElement) {
    this.observer.observe(card);
    this.observer.observe(document.documentElement); // what else is on the dashboard may make it scroll
  }
  disconnect() { this.observer.disconnect(); }
}
