// Everything that moves without an end moves in steps, and all steps are on one beat. A browser draws the screen again for every frame in
// which anything on it moves, however small, with all the blur behind its glass: one smooth glow keeps a wall panel at 60 drawings a second,
// where a few would do. On one beat, what moves together costs no more drawings than the fastest of it.

/** Steps in a second at most. */
export const BEAT = 30;
/** Beats from one step to the next. Each is twice the one before, so what is slow moves in the frames of what is faster. */
export type Every = 1 | 2;
/** For something faint that goes less than a pixel a step, and for everything else that moves. A glow has a pace of its own, below. */
export const SMALL = 2, LARGE = 1;
const GLOW = 2;

const stepsIn = (seconds: number, every: number) => Math.max(1, Math.round((seconds * BEAT) / every));
const secondsOf = (steps: number, every: number) => `${+((steps * every) / BEAT).toFixed(4)}s`;

/** The nearest of the beats above to so many, or a multiple of the slowest for what hardly moves. */
export const nearestBeats = (beats: number, most = 32) => Math.min(most, 2 ** Math.max(0, Math.round(Math.log2(beats))));

/**
 * A movement without an end. `begin` is how it looks at first (CSS), and each of `stops` how long it takes to the next look, in seconds, and
 * that look. The last one is like the first, or nobody sees the difference. Give the page its `keyframes` once.
 */
export function endless(name: string, every: Every, begin: string, ...stops: readonly (readonly [seconds: number, look: string])[]) {
  const steps = stops.map(([seconds]) => stepsIn(seconds, every));
  const until = (n: number) => steps.slice(0, n).reduce((sum, count) => sum + count, 0);
  const all = until(steps.length);
  const looks = [begin, ...stops.map(([, look]) => look)].map((look, n) =>
    `${+((100 * until(n)) / all).toFixed(4)}%{${look}${steps[n] ? `;animation-timing-function:steps(${steps[n]})` : ''}}`);
  /** For the one that is this share of the way already, 0 to 1, when it begins. */
  const late = (share: number) => `-${secondsOf(Math.round((share % 1) * all), every)}`;
  return { keyframes: `@keyframes ${name}{${looks.join('')}}`, late, run: `${name} ${secondsOf(all, every)} infinite` };
}

/** So many of a screen's 256 levels of brightness a glow changes in a step at most. With less than one, red, green and blue change in turn. */
const LEVELS = 2 / 3;
/** How far a wave has risen after each fifth of its way up. */
const WAVE = [0.0955, 0.3455, 0.6545, 0.9045, 1];
/**
 * A glow that comes and goes like breath. `look` is how it is at a strength from 0 to 1, and `change` how much of full brightness lies between
 * the two. Two levels at once, a few times a second, look as if the glow stuttered. With `LEVELS` a glow in steps is on the screen what a smooth
 * one is. So the more it changes the longer it takes: 11 seconds for a seventh, 16 for a fifth.
 */
export function breathing(name: string, change: number, look: (strength: number) => string) {
  const steepest = Math.max(...WAVE.map((strength, n) => strength - (WAVE[n - 1] ?? 0)));
  const leg = (Math.ceil((255 * change * steepest) / LEVELS) * GLOW) / BEAT, down = WAVE.slice(0, -1).reverse().concat(0);
  return endless(name, GLOW, look(0), ...[...WAVE, ...down].map((strength) => [leg, look(strength)] as const));
}
/** The same for a glow that only changes how strong it is. */
export const breath = (name: string, least: number, most: number) =>
  breathing(name, most - least, (strength) => `opacity:${+(least + (most - least) * strength).toFixed(4)}`);

/** As `endless`, for keyframes that several things share, each at its own pace: `legs` parts of the same length. `share` as above. */
export function paced(name: string, seconds: number, every: Every, { legs = 1, share = 0 } = {}) {
  const steps = stepsIn(seconds / legs, every), all = steps * legs;
  return `${name} ${secondsOf(all, every)} steps(${steps}) -${secondsOf(Math.round((share % 1) * all), every)} infinite`;
}

/** Milliseconds from one step of the clouds to the next in a breeze. */
const GRID = (8 * 1000) / BEAT;

/** Whatever begins to move without an end in this card begins on the beat. */
export function keepBeat(root: ShadowRoot) {
  root.addEventListener('animationstart', (event) => {
    const { target } = event;
    if (!(target instanceof Element && event instanceof AnimationEvent)) return;
    for (const animation of target.getAnimations({ subtree: !!event.pseudoElement })) {
      if (animation.effect?.getTiming().iterations !== Infinity) continue;
      // Safari may say so before it knows when. One that is taken away meanwhile never gets ready
      void animation.ready.then(() => {
        const { startTime } = animation;
        if (typeof startTime === 'number') animation.startTime = startTime - (startTime % GRID);
      }, () => {});
    }
  });
}
