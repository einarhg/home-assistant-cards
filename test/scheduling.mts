import type { Scenario } from './fixture-types.mts';

/** Start the long waits early, while other pages still have work. Never reorder the fixture itself. */
export function longestWaitFirst<T>(jobs: T[], scenario: (job: T) => Scenario) {
  const wait = (job: T) => scenario(job).prep?.reduce((ms, step) => ms + (step.wait ?? 0), 0) ?? 0;
  return jobs.toSorted((a, b) => wait(b) - wait(a));
}

/** The text checks start after the timing-sensitive interactions. Leave room for the home checks alongside them. */
export function textWorkers(cpus: number) {
  const pages = Math.max(2, Math.min(8, Math.floor(cpus / 4)));
  return { pages, parallel: cpus >= 12 };
}
