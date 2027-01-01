// Work that several parts of a page want at the same moment, such as two maps that show one forecast: it runs once for all of them. Who stops
// wanting it leaves, and with the last one it ends. What it is, a promise or a subscription, is up to who starts it.

interface Entry<W> { work: W; users: Set<object> }
export interface Start {
  /** Somebody still waits for it. */
  wanted(): boolean;
  /** It is done: who comes later starts it anew. */
  over(): void;
}
export interface Share<W> {
  work: W;
  /** It ran already, for somebody else. */
  joined: boolean;
  leave(): void;
  /** Leaves, and what runs is too old for anybody who comes from now on. */
  drop(): void;
}

export class SharedWork<W> {
  private readonly running = new Map<string, Entry<W>>();
  private readonly end: ((work: W) => void) | undefined;

  /** `end`: what to do when the last one leaves. */
  constructor(end?: (work: W) => void) { this.end = end; }

  /** Joins what runs under this key, unless it isn't `usable` any more, or starts it. */
  join(key: string, start: (share: Start) => W, usable: (work: W) => boolean = () => true): Share<W> {
    const user = {}, known = this.running.get(key), joined = !!known && usable(known.work);
    const entry = joined ? known : { users: new Set<object>() } as Entry<W>;
    entry.users.add(user);
    const forget = () => { if (this.running.get(key) === entry) this.running.delete(key); };
    if (!joined) {
      this.running.set(key, entry);
      try {
        entry.work = start({ wanted: () => entry.users.size > 0, over: forget });
      } catch (error) {
        forget();
        throw error;
      }
    }
    const leave = () => {
      if (!entry.users.delete(user) || entry.users.size) return;
      forget();
      this.end?.(entry.work);
    };
    return { work: entry.work, joined, leave, drop: () => { forget(); leave(); } };
  }
}

/** The work of each owner apart, such as of each connection. It goes with its owner. */
export function sharedBy<W>(end?: (work: W) => void) {
  const owners = new WeakMap<object, SharedWork<W>>();
  return (owner: object) => {
    const shared = owners.get(owner) ?? new SharedWork<W>(end);
    owners.set(owner, shared);
    return shared;
  };
}
