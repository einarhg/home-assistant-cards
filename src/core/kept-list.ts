// A list that Home Assistant is asked for, such as the newest albums: once, and again when it is old or was forgotten.

export class KeptList<T> {
  items: T[] = [];
  private changed: () => void;
  private from: readonly unknown[] = [];
  private asked = false;
  private revision = 0;
  private retryAt = 0;

  /** `changed` runs when there is an answer. */
  constructor(changed: () => void) {
    this.changed = changed;
  }

  /** Goes with every update. `from`: what the list belongs to, such as the connection and the player. Another one starts over. */
  connect(from: readonly unknown[], ask: (() => Promise<T[]>) | undefined) {
    if (from.length !== this.from.length || from.some((part, i) => part !== this.from[i])) {
      this.reset();
      this.from = from;
    }
    if (!ask || this.asked || Date.now() < this.retryAt) return;
    const revision = ++this.revision;
    this.asked = true;
    ask().then((items) => {
      if (revision !== this.revision) return;
      this.items = items;
      this.changed();
    }, () => {
      if (revision !== this.revision) return;
      this.asked = false;
      this.retryAt = Date.now() + 30000;
    });
  }

  /** The next update asks again. What it has stays until then. */
  forget() {
    this.revision++;
    this.retryAt = 0;
    this.asked = false;
  }

  reset() {
    this.forget();
    this.items = [];
  }
}
