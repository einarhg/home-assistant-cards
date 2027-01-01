// A list that Home Assistant is asked for, such as the newest albums: once, and again when it is old or was forgotten.

/** What was answered last, for a list that is made anew each time its page opens. */
export interface Memory<T> { from: readonly unknown[]; items: T[]; at: number }

const same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((part, i) => part === b[i]);

export class KeptList<T> {
  items: T[] = [];
  /** Nobody has answered yet, neither with a list nor with an error. */
  waiting = false;
  private changed: () => void;
  private keep: number;
  private memory: Memory<T> | undefined;
  private from: readonly unknown[] = [];
  private asked = false;
  /** When it was asked for. */
  private at = 0;
  private revision = 0;
  private retryAt = 0;

  /** `changed` runs when there is an answer. `keep`: after how many milliseconds a list is old, never unless set. */
  constructor(changed: () => void, { keep = Infinity, memory }: { keep?: number; memory?: Memory<T> } = {}) {
    this.changed = changed;
    this.keep = keep;
    this.memory = memory;
  }

  /** Goes with every update. `from`: what the list belongs to, such as the connection and the player. Another one starts over. */
  connect(from: readonly unknown[], ask: (() => Promise<T[]>) | undefined) {
    if (!same(from, this.from)) {
      this.reset();
      this.from = from;
      if (this.memory && same(from, this.memory.from)) {
        this.items = this.memory.items;
        this.at = this.memory.at;
        this.asked = true;
      }
    }
    const now = Date.now();
    if (!ask || (this.asked && now - this.at <= this.keep) || now < this.retryAt) return;
    const revision = ++this.revision;
    this.asked = true;
    this.at = now;
    this.waiting = !this.items.length && !this.retryAt;
    ask().then((items) => {
      if (revision !== this.revision) return;
      this.waiting = false;
      this.items = items;
      if (this.memory) Object.assign(this.memory, { from, items, at: now });
      this.changed();
    }, () => {
      if (revision !== this.revision) return;
      const waited = this.waiting;
      this.asked = this.waiting = false;
      this.retryAt = Date.now() + 30000;
      if (waited) this.changed();
    });
  }

  /** The next update asks again. What it has stays until then. */
  forget() {
    this.revision++;
    this.retryAt = 0;
    this.asked = this.waiting = false;
  }

  /** Starts over. What the memory has is there again with the next update. */
  reset() {
    this.forget();
    this.items = [];
    this.from = [];
  }
}
