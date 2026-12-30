// What moves without an end: in steps, on one beat, and a glow in steps that nobody sees.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BEAT, breath, endless, nearestBeats, paced } from '../../src/ui/beat.ts';
import { sources } from '../structure.mts';

/** Each part of the way: how long it takes, in beats, and in how many steps. */
function partsOf({ keyframes, run }: ReturnType<typeof endless>) {
  const beats = parseFloat(/ ([\d.]+)s /.exec(run)![1]!) * BEAT;
  const stops = [...keyframes.matchAll(/([\d.]+)%\{([^}]*?)(?:;animation-timing-function:steps\((\d+)\))?\}/g)]
    .map(([, at, look, steps]) => ({ at: (Number(at) / 100) * beats, look: look!, steps: Number(steps) }));
  return stops.slice(1).map((stop, n) => ({ from: stops[n]!.look, to: stop.look, steps: stops[n]!.steps, beats: stop.at - stops[n]!.at }));
}
const isWhole = (v: number) => Math.abs(v - Math.round(v)) < 0.01;

test('every step takes the same number of whole beats, whatever the parts are', () => {
  for (const every of [1, 2] as const) {
    const parts = partsOf(endless('x', every, 'a', [0.31, 'b'], [2.2, 'b'], [0.7, 'a']));
    assert.deepEqual(parts.map(({ from, to }) => from + to), ['ab', 'bb', 'ba']);
    for (const { beats, steps } of parts) assert.ok(steps > 0 && isWhole(beats / steps / every) && Math.round(beats / steps) === every, `${beats} beats, ${steps} steps`);
  }
  const { late } = endless('x', 2, 'a', [3, 'b']);
  assert.ok([0.1, 1 / 3, 0.77, 1.5].every((share) => isWhole((-parseFloat(late(share)) * BEAT) / 2)));
  const [, seconds, steps, delay] = /([\d.]+)s steps\((\d+)\) -([\d.]+)s/.exec(paced('x', 3.3, 2, { legs: 2, share: 0.4 }))!.map(Number);
  assert.ok(isWhole((seconds! * BEAT) / 2) && isWhole((delay! * BEAT) / 2) && Math.round((seconds! * BEAT) / 2) === 2 * steps!);
});

test('beats nest: each is a whole number of any that is quicker', () => {
  assert.deepEqual([0.2, 1, 1.6, 3, 7, 12, 500].map((beats) => nearestBeats(beats)), [1, 1, 2, 4, 8, 16, 32]);
  assert.equal(nearestBeats(9, 2), 2);
});

test('a glow never changes by more than two thirds of a level of 256 in a step, and takes no longer than that needs', () => {
  for (const [least, most] of [[0.12, 0.26], [0.4, 0.62], [0.75, 1], [0, 1]] as const) {
    const strength = (look: string) => Number(look.replace('opacity:', ''));
    const levels = partsOf(breath('x', least, most)).map(({ from, to, steps }) => (255 * Math.abs(strength(to) - strength(from))) / steps);
    assert.ok(Math.max(...levels) < 0.68 && Math.max(...levels) > 0.6, `${least} to ${most}: ${levels.map((n) => n.toFixed(2)).join()}`);
  }
});

test('whatever moves without an end moves on the beat', () => {
  const loose = sources().filter(({ path }) => path !== 'ui/beat.ts').flatMap(({ path, text }) => text.split('\n')
    .flatMap((line, n) => (/\binfinite\b/.test(line) && !/^\s*(?:\/\/|\*)/.test(line) ? [`${path}:${n + 1}: ${line.trim()}`] : [])));
  assert.deepEqual(loose.filter((line) => !/^features\/floorplan\/outside\/motion\.ts|^cards\/fancy-cards\/hero-sky\.ts/.test(line)), []);
  // A length is laid out and painted again for each frame. What moves is a transform or a strength
  const costly = sources().flatMap(({ path, text }) => [...text.matchAll(/transition:(?:width|height|left|top) [\d.]*[1-9]s linear/g)].map(([found]) => `${path}: ${found}`));
  assert.deepEqual(costly, []);
});
