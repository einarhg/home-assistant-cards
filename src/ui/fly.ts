// Something moves from one place on the screen to another.

export interface Box { x: number; y: number; width: number; height: number }

/** It starts gently, so the eye can follow, and takes its time to arrive. */
export const EASE = 'cubic-bezier(.35,.1,.15,1)';
/** People can ask their device for less movement. */
export const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

const middle = ({ x, y, width, height }: Box) => [x + width / 2, y + height / 2] as const;

/** From a place (`far`, in the window) to where something is (`near`), as a transform. */
export function between(far: Box, near: Box) {
  const [[x, y], [atX, atY]] = [middle(far), middle(near)];
  return `translate(${x - atX}px,${y - atY}px) scale(${far.width / near.width},${far.height / near.height})`;
}

/** Where the words in something are, which come last in it. Its own box can be much wider. */
function wordsIn(el: Element): Box {
  const words = document.createRange();
  // lit-html leaves marks of its own beside them, which are comments.
  words.selectNodeContents([...el.childNodes].reverse().find((node) => !(node instanceof Comment)) ?? el);
  return words.getBoundingClientRect();
}

/** What words look like because of what they are in. */
const LOOK = ['font-size', 'font-weight', 'font-variant-numeric', 'line-height', 'text-align', 'color', 'opacity'];

/**
 * A copy of the words in `el`, for a `layer` in which it has the same place on the screen. `far` takes it to the same words in `other`, with
 * letters as large as there: they keep their shape on the way. Nothing when one of the two shows no words.
 */
export function copyWords(layer: Element, el: HTMLElement, other: Element) {
  const [near, there] = [wordsIn(el), wordsIn(other)];
  if (!near.width || !there.width) return undefined;
  const [{ x, y, width, height }, origin, look] = [el.getBoundingClientRect(), layer.getBoundingClientRect(), getComputedStyle(el)];
  const copy = el.cloneNode(true) as HTMLElement;
  copy.setAttribute('aria-hidden', 'true');
  for (const name of LOOK) copy.style.setProperty(name, look.getPropertyValue(name));
  Object.assign(copy.style, {
    position: 'absolute', margin: '0', left: `${x - origin.x}px`, top: `${y - origin.y}px`, width: `${width}px`, height: `${height}px`,
    pointerEvents: 'none', transformOrigin: `${near.x - x}px ${near.y - y}px`,
  });
  return { copy, far: `translate(${there.x - near.x}px,${there.y - near.y}px) scale(${there.height / near.height})` };
}
