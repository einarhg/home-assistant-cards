// The steam over the shower: whether someone is showering, from the bathroom's humidity.
//
// A shower starts on a rapid rise (JUMP points within WINDOW) or when the bathroom is far more humid than
// the rest of the home (START_OVER points over). It ends on a rapid fall (the door or the fan opened) that
// lasts FALL_WAIT without the humidity coming back (a short dip mid-shower doesn't end it), or once the bathroom is back near the rest of the home (END_OVER) and no longer rising. After a rapid fall
// the bathroom is still humid for a while, so being far over doesn't start it again until the room has
// dried out or a new rise comes.

import { numberOf, stateObj } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import type { Room } from '../../home/home.ts';

export const WINDOW = 6 * 60e3; // ms of readings kept to tell a rise or fall
export const JUMP = 5; // points of humidity within WINDOW that count as a rapid rise or fall
export const START_OVER = 20; // points over the other rooms that mean a shower, whatever the trend
export const FALL_WAIT = 60e3; // ms a rapid fall must last before it ends the steam
export const END_OVER = 10; // back within this of the other rooms (and not rising): the shower is over
const FULL_OVER = 45; // points over at which the steam is at its thickest

export class ShowerSteam {
  samples: [time: number, humidity: number][];
  on: boolean;
  fell: boolean;
  deadline: number | null = null;

  constructor() {
    this.samples = []; // [time ms, humidity], oldest first, the last WINDOW of them
    this.on = false;
    this.fell = false; // ended by a rapid fall: don't start again only because it is still humid
  }

  /** Adds a bathroom reading taken at `t` (ms). Readings older than WINDOW before the newest are dropped. */
  add(t: number, v: number) {
    if (!Number.isFinite(t) || !Number.isFinite(v)) return;
    const s = this.samples;
    const same = s.find((x) => x[0] === t);
    if (same) same[1] = v;
    else {
      s.push([t, v]);
      if (s.length > 1 && t < s[s.length - 2]![0]) s.sort((a, b) => a[0] - b[0]);
    }
    const newest = s[s.length - 1]![0];
    while (s.length && s[0]![0] < newest - WINDOW) s.shift();
  }

  /**
   * How much the humidity rose to the newest reading from the lowest one, and fell to it from the highest;
   * and `since`, when the readings first got and stayed JUMP below the highest (the fall began; null when not).
   */
  trend() {
    const s = this.samples;
    if (!s.length) return { rise: 0, fall: 0, since: null };
    const now = s[s.length - 1]![1];
    let lo = now;
    let hi = now;
    for (const [, v] of s) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    let since: number | null = null;
    for (let i = s.length - 1; i >= 0 && s[i]![1] <= hi - JUMP; i--) since = s[i]![0];
    return { rise: now - lo, fall: hi - now, since };
  }

  /**
   * A new reading: `here` the bathroom's humidity at time `t` (ms), `rest` the other rooms' average (null when
   * unknown), `now` (ms) the time it is, for how long a fall has lasted. Returns how thick the steam is: 0
   * (none) or 0.1–1.
   */
  update(here: number | null | undefined, rest: number | null | undefined, t: number, now = t) {
    this.deadline = null;
    if (here == null || rest == null) {
      this.on = false;
      return 0;
    }
    this.add(t, here);
    const over = here - rest;
    const { rise, fall, since } = this.trend();
    const rising = rise >= JUMP;
    const falling = fall >= JUMP;
    if (this.on) {
      if (falling && since != null) this.deadline = since + FALL_WAIT;
      if (this.deadline != null && Math.max(now, t) >= this.deadline) {
        this.deadline = null;
        // Only a rise after this fall can start a new shower.
        this.samples = [[t, here]];
        this.on = false;
        this.fell = true;
      } else if (over < END_OVER && !rising) this.on = false;
    } else {
      if (over < END_OVER) this.fell = false;
      if (rising || (over >= START_OVER && !this.fell && !falling)) {
        this.on = true;
        this.fell = false;
      }
    }
    if (!this.on) this.deadline = null;
    return this.on ? Math.max(0.1, clamp((over - START_OVER) / (FULL_OVER - START_OVER), 0, 1)) : 0;
  }
}

/**
 * A room's humidity beside the rest of the home: `here` its own, `rest` the average of the other indoor rooms (null
 * when unknown), `at` when its reading was taken (ms).
 */
export function humidityCompared(hass: HassStates | undefined, room: Room, rooms: readonly Room[]) {
  const rest = rooms.filter((r) => r.humidity && r.id !== room.id && !r.outdoor)
    .map((r) => numberOf(hass, r.humidity)).filter((v) => v != null);
  const s = stateObj(hass, room.humidity);
  const at = Date.parse(s?.last_updated || s?.last_changed || '');
  return {
    here: numberOf(hass, room.humidity),
    rest: rest.length ? rest.reduce((a, b) => a + b, 0) / rest.length : null,
    at: Number.isFinite(at) ? at : Date.now(),
  };
}
