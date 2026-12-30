import { stateObj, stateOf } from './ha.ts';
import type { HassState, HassStates } from './ha.ts';

interface Item {
  v: string;
  until: number;
  /** For a whole device (`expect`): what it said before, and what else it will say. */
  was?: HassState | undefined;
  attributes?: Readonly<Record<string, unknown>>;
}

/** What a device will say once it has done what it was told. */
export interface Change { id: string; state: string; attributes?: Readonly<Record<string, unknown>> }

/**
 * Remembers a value the user just picked (a select option, a switch) until HA reports it,
 * so the control doesn't jump back while the device catches up. Gives up after `ms`.
 * Lives only in the open page, for a few seconds; HA stays the source of truth.
 */
export class Pending {
  ms: number;
  items: Record<string, Item | undefined>;

  constructor(ms = 6000) {
    this.ms = ms;
    this.items = {};
  }

  /** Remembers `value` for `ms` milliseconds (the default given to the constructor). */
  set(entityId: string, value: string, ms = this.ms) {
    this.items[entityId] = { v: value, until: Date.now() + ms };
  }

  /** The same for all that reads the device (`over`). It counts until the device says something new, which is that value. */
  expect(hass: HassStates | null | undefined, entityId: string, value: string, attributes: Readonly<Record<string, unknown>> = {}) {
    this.items[entityId] = { v: value, until: Date.now() + this.ms, was: stateObj(hass, entityId), attributes };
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
      if (item && (now > item.until || (stateOf(hass, id) === item.v && (!item.was || stateObj(hass, id) !== item.was)))) delete this.items[id];
    });
  }

  /** The value to show: the picked one while it is pending, else HA's state. */
  value(hass: HassStates | null | undefined, entityId?: string) {
    const item = entityId ? this.items[entityId] : undefined;
    return item ? item.v : stateOf(hass, entityId);
  }

  /** Home Assistant's states with the pending ones in their place: the same object while there are none. */
  over<H extends HassStates>(hass: H | undefined): H | undefined {
    this.settle(hass);
    const { items } = this;
    if (!hass?.states || !Object.keys(items).length) return hass;
    return { ...hass, states: new Proxy(hass.states, {
      get: (states, id) => {
        const state = Reflect.get(states, id) as HassState | undefined, item = typeof id === 'string' ? items[id] : undefined;
        return state && item ? { ...state, state: item.v, attributes: { ...state.attributes, ...item.attributes } } : state;
      },
    }) };
  }

  /** Changes whenever the pending values change (part of a card's signature). */
  key() {
    return JSON.stringify(this.items);
  }
}
