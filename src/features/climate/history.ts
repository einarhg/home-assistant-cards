// What the sensors and thermostats of the rooms said in the last day, week or month, and its averages.

import { viewerId } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { HistoryRequest, joined } from '../../core/history.ts';
import type { HassWebSocket, HistoryOptions, HistoryResult } from '../../core/history.ts';
import type { Word } from '../../core/languages.ts';
import { HOUR } from '../../core/time.ts';
import { spellsOf } from '../../devices/climate/spells.ts';
import type { Spell } from '../../devices/climate/spells.ts';
import type { Room } from '../../home/home.ts';
import { requestEarlier } from './earlier.ts';
import type { Earlier } from './earlier.ts';

const DAY = 24 * HOUR;

/**
 * How far back the charts go. Of the last day there is everything that Home Assistant wrote down. What came before is the average
 * of each hour, and what the thermostats were at regular times (`every`): all that they said would be some megabytes for each day.
 */
export const PERIODS = {
  day: { name: '24 hours', last: 'Last 24 hours', length: DAY, every: 0 },
  week: { name: 'Week', last: 'Last 7 days', length: 7 * DAY, every: HOUR },
  month: { name: 'Month', last: 'Last 30 days', length: 30 * DAY, every: 4 * HOUR },
} as const satisfies Record<string, { name: Word; last: Word; length: number; every: number }>;
export type Period = keyof typeof PERIODS;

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

/** The sensors whose day a room can show. */
export const climateSensors = (rooms: readonly Room[]) =>
  [...new Set(rooms.flatMap(({ temperature, humidity, valve }) => [temperature, humidity, valve]).filter((id): id is string => !!id))];

type Hass = HassStates & HassWebSocket & { connection?: object | undefined; user?: { id?: string; is_admin?: boolean } };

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
    void this.request.load(hass, ids, Math.min(DAY, missing), (answer) => {
      this.day = day && !answer.err ? joined(day, answer, DAY) : answer;
      loaded();
    }, this.options);
  }

  cancel() {
    this.request.cancel();
  }
}

/** What the rooms' sensors and thermostats said over a period, for as long as a screen shows it. */
export class ClimateHistory {
  period: Period = 'day';
  /** What the sensors said. */
  history: HistoryResult | undefined;
  /** What each thermostat did. Nothing until Home Assistant has told, or when it doesn't keep that. */
  spells: Record<string, Spell[] | undefined> = {};
  private changed: () => void;
  private sensors = new DayRequest();
  /** They come later than the sensors: a thermostat's target is an attribute, and each reading has all of those. */
  private thermostats = new DayRequest({ no_attributes: false });
  /** What came before the last day. */
  private earlier: Earlier = {};
  // At most two completed answers for the current rooms, one for each longer period.
  private cache = new Map<Period, { at: number; sensors: HistoryResult; thermostats: HistoryResult }>();
  /** Only the newest question about it counts, and none after it was closed. */
  private unsubscribe: (() => void) | undefined;
  private connection: object | undefined;
  private viewer = '';
  private hass: Hass | undefined;
  private ids: { sensors: string[]; thermostats: string[] } = { sensors: [], thermostats: [] };
  private shown: string | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(changed: () => void) {
    this.changed = changed;
  }

  /** Goes as far back as this from now on. The last day shows at once, and the rest when it is there. */
  show(period: Period) {
    if (period === this.period) return;
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.period = period;
    this.earlier = {};
    this.askEarlier();
    this.join();
  }

  /** Loads the history of these rooms, and what is new every five minutes. Goes with every update. */
  connect(hass: Hass | undefined, rooms: readonly Room[]) {
    if (!hass?.callWS) {
      this.close();
      return;
    }
    const connection = hass.connection ?? hass.callWS;
    const viewer = JSON.stringify([viewerId(hass), hass.user?.is_admin]);
    if (this.connection !== connection || this.viewer !== viewer) {
      const period = this.period;
      this.forget();
      this.period = period;
      this.connection = connection;
      this.viewer = viewer;
    }
    const ids = { sensors: climateSensors(rooms), thermostats: rooms.flatMap(({ climate, temperature }) => (climate && temperature ? [climate] : [])) };
    const shown = [...ids.sensors, ...ids.thermostats].join();
    if (this.shown === shown) {
      this.hass = hass;
      return;
    }
    this.close();
    this.hass = hass;
    if (shown !== [...this.ids.sensors, ...this.ids.thermostats].join()) {
      this.dropEarlier();
      this.history = undefined;
      this.spells = {};
    }
    this.shown = shown;
    this.ids = ids;
    if (!shown) return;
    const load = () => {
      if (!this.hass) return;
      this.sensors.load(this.hass, ids.sensors, () => this.join());
      this.thermostats.load(this.hass, ids.thermostats, () => this.join());
      this.askEarlier();
    };
    this.timer = setInterval(load, 300000);
    load();
  }

  /** Stops loading. What it has stays until there is something newer. */
  close() {
    clearInterval(this.timer);
    this.hass = undefined;
    this.sensors.cancel();
    this.thermostats.cancel();
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.shown = undefined;
  }

  /** Stops, and forgets what it has: the home is another one now. */
  forget() {
    this.close();
    this.connection = undefined;
    this.viewer = '';
    this.sensors.day = this.thermostats.day = this.history = undefined;
    this.spells = {};
    this.period = 'day';
    this.dropEarlier();
  }

  private dropEarlier() {
    this.earlier = {};
    this.cache.clear();
  }

  /** Loads what came before the last day, and again once it is an hour old: until then there is nothing new. */
  private askEarlier() {
    const { hass, connection, period, ids } = this;
    const now = Date.now();
    if (!hass || !connection || !this.shown || period === 'day') return;
    const cached = this.cache.get(period);
    if (cached && now >= cached.at && now - cached.at < HOUR) {
      this.earlier = cached;
      return;
    }
    this.cache.delete(period);
    const answer: ClimateHistory['earlier'] = {};
    const { length, every } = PERIODS[period];
    this.unsubscribe?.();
    const got = (what: ClimateHistory['earlier']) => {
      Object.assign(answer, what);
      this.earlier = { ...this.earlier, ...what };
      const { sensors, thermostats } = answer;
      if (sensors && thermostats) this.cache.set(period, { at: now, sensors, thermostats });
      this.join();
    };
    this.unsubscribe = requestEarlier(hass, connection, this.viewer, ids, now, length, every, got);
  }

  /** Puts the last day and what came before it together. */
  private join() {
    const { earlier, period, sensors, thermostats } = this;
    const whole = (day: HistoryResult | undefined, before: HistoryResult | undefined) =>
      (!day || day.err || period === 'day' ? day : joined(before ?? { start: day.start, end: day.start, r: {} }, day, PERIODS[period].length));
    this.history = whole(sensors.day, earlier.sensors);
    const did = whole(thermostats.day, earlier.thermostats);
    this.spells = did ? Object.fromEntries(Object.entries(did.r).map(([id, samples]) => [id, spellsOf(samples ?? [], did)])) : {};
    this.changed();
  }
}
