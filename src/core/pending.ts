import { stateOf } from './ha.ts';
import type { HassStates } from './ha.ts';

/**
 * Remembers a value the user just picked (a select option, a switch) until HA reports it,
 * so the control doesn't jump back while the device catches up. Gives up after `ms`.
 * Lives only in the open page, for a few seconds; HA stays the source of truth.
 */
export class Pending {
  ms: number;
  items: Record<string, { v: string; until: number } | undefined>;

  constructor(ms = 6000) {
    this.ms = ms;
    this.items = {};
  }

  /** Remembers `value` for `ms` milliseconds (the default given to the constructor). */
  set(entityId: string, value: string, ms = this.ms) {
    this.items[entityId] = { v: value, until: Date.now() + ms };
  }

  /** A late failure must not undo a subsequent choice. */
  async track(card: { redraw(): void }, id: string, request: PromiseLike<boolean>) {
    const item = this.items[id];
    const ok = await request;
    if (!ok && item && this.items[id] === item) {
      this.drop(id);
      card.redraw();
    }
    return ok;
  }

  /** The picked value while it is pending, else undefined. */
  get(entityId: string) {
    const item = this.items[entityId];
    return item ? item.v : undefined;
  }

  /** Forgets a picked value (the device refused it). */
  drop(entityId: string) {
    delete this.items[entityId];
  }

  /** Forgets values that HA has confirmed or that timed out. Call this before reading. */
  settle(hass: HassStates | null | undefined) {
    const now = Date.now();
    Object.keys(this.items).forEach((id) => {
      const item = this.items[id];
      if (item && (now > item.until || stateOf(hass, id) === item.v)) delete this.items[id];
    });
  }

  /** The value to show: the picked one while it is pending, else HA's state. */
  value(hass: HassStates | null | undefined, entityId?: string) {
    const item = entityId ? this.items[entityId] : undefined;
    return item ? item.v : stateOf(hass, entityId);
  }

  /** Changes whenever the pending values change (part of a card's signature). */
  key() {
    return JSON.stringify(this.items);
  }
}
