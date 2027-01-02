// The states of a few entities for as long as something needs them, also when the card that asked for it has left the page: only a card on it
// hears of new ones.

import { fields, stateObj, stopSubscription } from './ha.ts';
import type { HassConnection, HassState, HassStates } from './ha.ts';

export class LiveStates {
  /** By their entity IDs. */
  readonly states: Record<string, HassState | undefined>;
  private end: (() => void) | undefined;
  private closed = false;

  constructor(hass: HassStates & { connection?: HassConnection }, ids: readonly string[]) {
    this.states = Object.fromEntries(ids.map((id) => [id, stateObj(hass, id)]));
    void Promise.resolve(hass.connection?.subscribeMessage?.((message) => this.hear(message), { type: 'subscribe_entities', entity_ids: ids })).then((end) => {
      if (this.closed) stopSubscription(end);
      else this.end = end;
    }, () => {});
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    stopSubscription(this.end);
    this.end = undefined;
  }

  /** Home Assistant's short form: `a` for whole states, `c` for what is new (`+`) or gone (`-`) in them, and `r` for entities that are gone. */
  private hear(message: unknown) {
    if (this.closed) return;
    const { a, c, r } = fields(message);
    for (const [id, its] of Object.entries(fields(a))) {
      const { s, a: attributes } = fields(its);
      this.states[id] = { state: String(s), attributes: fields(attributes) };
    }
    for (const [id, its] of Object.entries(fields(c))) {
      const before = this.states[id], { '+': more, '-': less } = fields(its), { s, a: attributes } = fields(more), gone = fields(less).a;
      const now = { ...before?.attributes, ...fields(attributes) };
      for (const name of Array.isArray(gone) ? gone : []) delete now[String(name)];
      this.states[id] = { state: s == null ? before?.state ?? 'unknown' : String(s), attributes: now };
    }
    for (const id of Array.isArray(r) ? r : []) this.states[String(id)] = undefined;
  }
}
