// How far around a button on the plan a finger still counts as on it. A button there is small to look at, or it would hide the room. It takes a tap
// beside it as far as a finger needs, but never what is nearer to something else that can be tapped.

export interface Box { x: number; y: number; w: number; h: number }

/** What a finger needs, in pixels, across and down. */
const FINGER = 44;
/** All that a button can grow by. In halves of a pixel, so that the style of the plan can have a rule for each. */
export const REACHES = Array.from({ length: FINGER }, (_, n) => (n + 1) / 2);

/** For each of `buttons`, by how many pixels its box can grow on every side. `others`: what else there is to tap, such as the names of rooms. */
export function reachOf(buttons: readonly Box[], others: readonly Box[] = []): number[] {
  /** The space between two boxes. Below 0 they lie over each other. */
  const between = (a: Box, b: Box) => Math.max(Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w), Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
  return buttons.map((one, n) => {
    const wants = Math.max(0, Math.ceil(FINGER - Math.min(one.w, one.h)) / 2);
    // Two that both grow meet in the middle. A name doesn't grow.
    const toButtons = Math.min(Infinity, ...buttons.map((other, i) => (i === n ? Infinity : between(one, other) / 2)));
    const toOthers = Math.min(Infinity, ...others.map((other) => between(one, other)));
    return Math.max(0, Math.floor(2 * Math.min(wants, toButtons, toOthers)) / 2);
  });
}
