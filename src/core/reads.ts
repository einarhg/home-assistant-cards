// What somebody reads of Home Assistant's states. While none of that is different, nothing worked out from it is either: a home sends dozens
// of changes a minute, and most are of something that a card doesn't show. Home Assistant gives a state that changes a new object, and leaves
// all others as they are, so this takes no comparing of what is in them.

import type { HassState, HassStates } from './ha.ts';

export class Reads<H extends HassStates> {
  /** Give this to whoever reads: it says the same as the one it was made from, and is noted here. */
  readonly noted: H;
  private readonly from: H;
  private readonly states = new Map<string, HassState | undefined>();
  /** Somebody went through the list of all entities. Then it counts which there are, and of each one that was looked at, how it is. */
  private listed = false;

  constructor(hass: H) {
    this.from = hass;
    const note = (id: string | symbol, states: NonNullable<HassStates['states']>) => {
      if (typeof id === 'string') this.states.set(id, states[id]);
    };
    this.noted = { ...hass, states: hass.states && new Proxy(hass.states, {
      get: (states, id) => {
        note(id, states);
        return Reflect.get(states, id) as unknown;
      },
      has: (states, id) => {
        note(id, states);
        return Reflect.has(states, id);
      },
      ownKeys: (states) => {
        this.listed = true;
        return Reflect.ownKeys(states);
      },
    }) };
  }

  /** Whoever read this would read the same of `hass`, which is a newer one. */
  same(hass: H) {
    const { from, states, listed } = this, now = hass.states ?? {}, before = from.states ?? {};
    for (const [id, state] of states) if (now[id] !== state) return false;
    if (listed && now !== before) {
      const ids = Object.keys(now);
      if (ids.length !== Object.keys(before).length || !ids.every((id) => id in before)) return false;
    }
    const names = new Set([...Object.keys(hass), ...Object.keys(from)]);
    names.delete('states');
    return [...names].every((name) => hass[name as keyof H] === from[name as keyof H]);
  }
}
