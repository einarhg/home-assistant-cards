import type { Scenario } from './fixture-types.mts';

/** A large card can otherwise keep three pages busy long after all the other pages have closed. */
export function behaviorPages(pages: number, checks: number, total: number) {
  const share = Math.round(pages * checks / Math.max(1, total));
  return Math.min(pages, Math.max(3, share));
}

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

/** CI runs two halves on separate machines. Ordinary runs have no shard and check everything. */
export function shardOf(args: string[]) {
  const flags = args.filter((arg) => arg.startsWith('--shard'));
  if (!flags.length) return undefined;
  if (flags.length === 1 && flags[0] === '--shard=1/2') return 1;
  if (flags.length === 1 && flags[0] === '--shard=2/2') return 2;
  throw new Error('Use --shard=1/2 or --shard=2/2');
}

/** Keep a card together so each control is recorded once. Assign the busiest cards first to the lighter half. */
export function splitCards(cards: string[], weight: (card: string) => number) {
  const first = new Set<string>();
  let difference = 0;
  for (const card of cards.toSorted((a, b) => weight(b) - weight(a) || a.localeCompare(b, 'en'))) {
    if (difference <= 0) first.add(card);
    difference += (difference <= 0 ? 1 : -1) * Math.max(1, weight(card));
  }
  return { 1: cards.filter((card) => first.has(card)), 2: cards.filter((card) => !first.has(card)) };
}
