// Something moves from one place on the screen to another: a copy flies, while the real one waits where it belongs.

export interface Box { x: number; y: number; width: number; height: number }

export const EASE = 'cubic-bezier(.22,.86,.26,1)';
/** People can ask their device for less movement. */
export const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

/** From a place (`far`, in the window) to where something is (`near`), as a transform with its top left corner fixed. */
export const between = (far: Box, near: Box) =>
  `translate(${far.x - near.x}px,${far.y - near.y}px) scale(${far.width / near.width},${far.height / near.height})`;

interface Flight {
  /** It leaves for the place, instead of coming from there. */
  out?: boolean;
  delay?: number;
  duration: number;
  /** Nothing of it is at the place: it appears on the way in, and is gone on the way out. */
  fade?: boolean;
}

/** Flies a copy of `el` in `layer`, between a place in the window and where `el` is. The copy stays until the layer is emptied. */
export function fly(layer: HTMLElement, el: HTMLElement, place: Box, { out = false, delay = 0, duration, fade = false }: Flight) {
  const near = el.getBoundingClientRect();
  if (!near.width || !place.width) return;
  const origin = layer.getBoundingClientRect();
  const copy = el.cloneNode(true) as HTMLElement;
  copy.removeAttribute('id');
  copy.setAttribute('aria-hidden', 'true');
  Object.assign(copy.style, {
    position: 'absolute', margin: '0', left: `${near.x - origin.x}px`, top: `${near.y - origin.y}px`, width: `${near.width}px`, height: `${near.height}px`,
    transformOrigin: '0 0', visibility: 'visible', transition: 'none',
  });
  layer.append(copy);
  const there = { transform: between(place, near), opacity: fade ? 0 : 1 };
  const here = { transform: 'none', opacity: 1 };
  copy.animate(out ? [here, there] : [there, here], { duration, delay, easing: EASE, fill: 'both' });
}
