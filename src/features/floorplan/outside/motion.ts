// How the layers behind the plan move: each is one picture, which the graphics card moves as a whole.
//
// They move in steps. A browser draws the screen again only when something is a step further, where a smooth movement makes it draw as
// often as the screen can. All steps are on one beat, so that layers move in the same frames: rain, snow and clouds together cost
// no more frames than one of them.

import { BEAT, nearestBeats } from '../../../ui/beat.ts';

export interface Movement {
  /** Where the picture is at the start and, `length` pixels further, at the end: CSS transforms. There it starts over, which nobody sees. */
  from: string;
  to: string;
  length: number;
  /** Pixels in a second. */
  pace: number;
  /** Beats from one step to the next, or as many as it takes for half a pixel. */
  beats?: number;
}

/** CSS for a movement without end. What creeps takes half a pixel at a time, which looks smooth and is still only a few steps a second. */
export function gliding({ from, to, length, pace, beats = nearestBeats((0.5 / pace) * BEAT) }: Movement) {
  const steps = Math.max(1, Math.round(((length / pace) * BEAT) / beats));
  return `--from:${from};--to:${to};animation-duration:${((steps * beats) / BEAT).toFixed(5)}s;animation-timing-function:steps(${steps})`;
}

/**
 * Puts everything below an element on the same beat, once it is on the page. A layer that is painted anew goes on where the last one would
 * be by now.
 */
export function keepTime(element: Element) {
  for (const animation of element.getAnimations({ subtree: true })) animation.startTime = 0;
}

/** `--weather:hidden` on the page leaves it out. The tests do that: their browser has no graphics card, and would be busy with nothing else. */
export const motionCss = `
  @keyframes glide{from{transform:var(--from)}to{transform:var(--to)}}
  .gliding{transform-origin:0 0;transform:var(--from);visibility:var(--weather,visible);animation:glide linear infinite;will-change:transform}
  @media(prefers-reduced-motion:reduce){.gliding{will-change:auto}}`;
