// What the sensors and thermostats of the rooms said in the last 24 hours, and its averages.

import type { HassStates } from '../../core/ha.ts';
import { HistoryRequest, joined } from '../../core/history.ts';
import type { HassWebSocket, HistoryOptions, HistoryResult } from '../../core/history.ts';
import { spellsOf } from '../../devices/climate/spells.ts';
import type { Spell } from '../../devices/climate/spells.ts';
import type { Room } from '../../home/home.ts';

export const HOUR = 3600000;
const HOURS = 24;

/**
 * The averages of so many equal parts of the time. Home Assistant records changes, not evenly spaced samples: each reading counts
 * for as long as it lasted, and a part without a usable one is a gap.
 */
export function averages(history: HistoryResult, id: string, parts: number) {
  const part = (history.end - history.start) / parts;
  const bins = Array.from({ length: parts }, () => ({ total: 0, duration: 0 }));
  const samples = history.r[id] ?? [];
  samples.forEach(({ at: t, state }, i) => {
    const v = parseFloat(state);
    if (!Number.isFinite(v)) return;
    const end = Math.min(history.end, samples[i + 1]?.at ?? history.end);
    for (let j = Math.max(0, Math.floor((t - history.start) / part)); j < bins.length; j++) {
      const start = history.start + j * part;
      if (start >= end) break;
      const duration = Math.min(end, start + part) - Math.max(t, start);
      if (duration <= 0) continue;
      bins[j]!.total += duration * v;
      bins[j]!.duration += duration;
    }
  });
  return bins.map((b) => (b.duration ? b.total / b.duration : null));
}

/** The average of each hour of a day. */
export const hourly = (history: HistoryResult, id: string) => averages(history, id, HOURS);

/** The sensors whose day a room can show. */
export const climateSensors = (rooms: readonly Room[]) =>
  [...new Set(rooms.flatMap(({ temperature, humidity, valve }) => [temperature, humidity, valve]).filter((id): id is string => !!id))];

type Hass = HassStates & HassWebSocket;

/** The last day of some entities. The first answer has all of it, the later ones only what is new. */
class DayRequest {
  day: HistoryResult | undefined;
  private request = new HistoryRequest();
  private options: HistoryOptions;
  private ids = '';

  constructor(options: HistoryOptions = {}) {
    this.options = { include_start_time_state: true, ...options };
  }

  load(hass: Hass, ids: string[], loaded: () => void) {
    if (this.ids !== ids.join()) this.day = undefined;
    this.ids = ids.join();
    if (!ids.length) return;
    const day = this.day?.err ? undefined : this.day;
    // Home Assistant writes down what happens some seconds later, so the last minute is asked for again.
    const missing = day ? Date.now() - day.end + 60000 : Infinity;
    void this.request.load(hass, ids, Math.min(HOURS * HOUR, missing), (answer) => {
      this.day = day && !answer.err ? joined(day, answer, HOURS * HOUR) : answer;
      loaded();
    }, this.options);
  }

  cancel() {
    this.request.cancel();
  }
}

/** The day of the rooms' sensors and thermostats, for as long as a screen shows it. */
export class ClimateHistory {
  /** What each thermostat did. Nothing until Home Assistant has told, or when it doesn't keep that. */
  spells: Record<string, Spell[] | undefined> = {};
  private changed: () => void;
  private sensors = new DayRequest();
  /** They come later than the sensors: a thermostat's target is an attribute, and each reading has all of those. */
  private thermostats = new DayRequest({ no_attributes: false });
  private hass: Hass | undefined;
  private shown: string | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(changed: () => void) {
    this.changed = changed;
  }

  /** What the sensors said. */
  get history() {
    return this.sensors.day;
  }

  /** Loads the day of these rooms, and what is new every five minutes. Goes with every update. */
  connect(hass: Hass | undefined, rooms: readonly Room[]) {
    this.hass = hass;
    const sensors = climateSensors(rooms);
    const thermostats = rooms.flatMap(({ climate, temperature }) => (climate && temperature ? [climate] : []));
    const shown = [...sensors, ...thermostats].join();
    if (!hass?.callWS || this.shown === shown) return;
    this.close();
    this.shown = shown;
    if (!shown) return;
    const load = () => {
      if (!this.hass) return;
      this.sensors.load(this.hass, sensors, this.changed);
      this.thermostats.load(this.hass, thermostats, () => {
        const { day } = this.thermostats;
        this.spells = day ? Object.fromEntries(thermostats.map((id) => [id, spellsOf(day.r[id] ?? [], day)])) : {};
        this.changed();
      });
    };
    this.timer = setInterval(load, 300000);
    load();
  }

  /** Stops loading. The day it has stays until there is a newer one. */
  close() {
    clearInterval(this.timer);
    this.sensors.cancel();
    this.thermostats.cancel();
    this.shown = undefined;
  }

  /** Stops, and forgets the day too: the home is another one now. */
  forget() {
    this.close();
    this.sensors.day = this.thermostats.day = undefined;
    this.spells = {};
  }
}
