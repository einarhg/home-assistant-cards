// The wake-up alarm of a room: helpers in Home Assistant with its time, whether it is set, and what it does. This shows and sets them. What
// rings is an automation there (home-assistant/wake-up.yaml), so it does when no card is open.

import { isMissing, stateObj } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { Pending } from '../../core/pending.ts';
import { dateText, timeText, weekMoment } from '../../core/time.ts';
import type { Room } from '../../home/home.ts';
import type { CardHost } from '../../ui/host.ts';

export type Alarm = NonNullable<Room['alarm']>;
type Clock = Pick<Alarm, 'time' | 'active'>;
const DAY = 24 * 60;

/** The minutes since midnight of a helper that keeps a time: "07:30:00". One that keeps a date too is none. */
function minutesOf(state: string | undefined) {
  const [, hours, minutes] = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(state ?? '') ?? [];
  return hours ? Number(hours) * 60 + Number(minutes) : null;
}
const two = (n: number) => String(n).padStart(2, '0');
/** The same the other way round, as Home Assistant writes it. */
const stateAt = (minutes: number) => `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}:00`;

/** The clocks of an alarm: one for every day, or one for Monday to Friday and one for the weekend. */
const clocksOf = (alarm: Alarm): Clock[] => (alarm.weekend ? [alarm, alarm.weekend] : [alarm]);

/** When it rings next: in how many days, and at what time. `now`: the day of the week and the minutes since midnight. */
export function nextRing(clocks: readonly { at: number | null; on: boolean }[], now: { day: number; minutes: number }) {
  for (let days = 0; days <= 7; days++) {
    const clock = (now.day + days) % 7 > 4 ? clocks[clocks.length - 1] : clocks[0];
    if (clock?.on && clock.at != null && (days || clock.at > now.minutes)) return { days, at: clock.at };
  }
  return null;
}

/** What an alarm does, each with a switch of its own. */
export type Does = 'covers' | 'lights';
/** How bright the lights get, in percent, and how many minutes that takes. */
export type Amount = 'brightness' | 'minutes';

export class AlarmControl {
  private card: Pick<CardHost, 'home' | 'hass' | 'call' | 'redraw' | 'toast'>;
  /** What was just set here, until Home Assistant says the same. */
  private pending = new Pending();
  private writes = new Map<string, Promise<boolean>>();
  private arming = new Set<string>();
  private generation = 0;

  constructor(card: AlarmControl['card']) {
    this.card = card;
  }

  /** The panel has closed or its settings have changed. Don't issue delayed commands for its old helpers. */
  cancel() {
    this.generation++;
    this.arming.clear();
    this.writes.clear();
    this.pending = new Pending();
  }

  /** Everything there is to show. What the alarm of this room has no helper for is null: only its automation knows it. */
  read(alarm: Alarm) {
    const { hass, home } = this.card;
    this.pending.settle(hass);
    const clocks = clocksOf(alarm).map((clock) => this.clock(clock));
    const now = weekMoment(home), next = nextRing(clocks, now);
    // Today or tomorrow the time says enough. Later it needs its day.
    const far = next && next.days * DAY + next.at - now.minutes > DAY;
    return {
      clocks, offline: clocks.some(({ offline }) => offline),
      next: next && [far ? dateText(Date.now() + next.days * DAY * 60000, home, { weekday: 'short' }) : '', this.timeOf(next.at)].filter(Boolean).join(' '),
      covers: this.switchOf(alarm.covers), lights: this.switchOf(alarm.lights),
      brightness: this.amountOf(alarm.brightness), minutes: this.amountOf(alarm.minutes),
    };
  }

  /** The helper keeps the time of a clock on the wall, whatever the time zone. */
  private timeOf(at: number) {
    return timeText(at * 60000, { timeZone: 'UTC', units: this.card.home.units });
  }

  private clock({ time, active }: Clock) {
    const at = minutesOf(this.pending.value(this.card.hass, time)), { on, offline } = this.switchOf(active)!;
    return { at, on: on && at != null, offline: offline || at == null, time: at == null ? '–' : this.timeOf(at) };
  }

  private switchOf(id: string | undefined) {
    if (!id) return null;
    const state = this.pending.value(this.card.hass, id);
    return { on: state === 'on' || this.arming.has(id), offline: isMissing(state) };
  }

  private amountOf(id: string | undefined) {
    if (!id) return null;
    const { min, max, step } = stateObj(this.card.hass, id)?.attributes ?? {};
    const value = parseFloat(this.pending.value(this.card.hass, id) ?? '');
    return { value, offline: !Number.isFinite(value), lo: Number(min ?? 0), hi: Number(max ?? 100), step: Number(step ?? 1) };
  }

  /** So many minutes later, or earlier. Whoever sets an alarm wants it to ring, so that turns it on. */
  async move(alarm: Alarm, index: number, by: number) {
    const clock = clocksOf(alarm)[index];
    const { at, on } = clock ? this.clock(clock) : { at: null, on: false };
    if (!clock || at == null) return;
    const time = stateAt((at + by + DAY) % DAY);
    const { active, time: id } = clock;
    const generation = this.generation;
    if (!on) this.arming.add(active);
    // Keep successive clock writes in order, even when a slow service overlaps the next tap.
    const last = this.writes.get(id);
    const write = () => this.card.call('input_datetime', 'set_datetime', { entity_id: id, time });
    this.pending.set(id, time);
    const request = this.pending.track(this.card, id, last ? last.then(() => this.generation === generation && write()) : write());
    this.writes.set(id, request);
    this.card.redraw();
    const ok = await request;
    if (this.writes.get(id) !== request) return;
    this.writes.delete(id);
    const arm = this.arming.delete(active);
    const now = this.switchOf(active);
    if (ok && arm && now && !now.on) {
      const enabled = !now.offline && await this.flip(active);
      if (!enabled && generation === this.generation) this.card.toast(say('Time saved, but the alarm could not be turned on'));
    } else this.card.redraw();
  }

  /** Turns one of its clocks on or off. */
  toggle(alarm: Alarm, index: number) {
    const clock = clocksOf(alarm)[index];
    if (!clock || this.clock(clock).offline) return;
    if (this.arming.delete(clock.active)) return this.card.redraw();
    if (this.writes.has(clock.time) && !this.switchOf(clock.active)?.on) {
      this.arming.add(clock.active);
      return this.card.redraw();
    }
    this.flip(clock.active);
  }

  /** Whether it opens the curtains, or raises the lights. */
  toggleDoes(alarm: Alarm, what: Does) {
    this.flip(alarm[what]);
  }

  setAmount(alarm: Alarm, what: Amount, value: number) {
    const id = alarm[what];
    // Home Assistant writes such a number with its decimals.
    if (id) this.set(id, Number.isInteger(value) ? value.toFixed(1) : String(value), 'input_number', 'set_value', { value });
  }

  private flip(id: string | undefined) {
    const now = this.switchOf(id);
    if (!id || !now || now.offline) return false;
    return this.set(id, now.on ? 'off' : 'on', 'input_boolean', now.on ? 'turn_off' : 'turn_on');
  }

  private set(id: string, state: string, domain: string, service: string, data = {}) {
    this.pending.set(id, state);
    const request = this.pending.track(this.card, id, this.card.call(domain, service, { entity_id: id, ...data }));
    this.card.redraw();
    return request;
  }
}
