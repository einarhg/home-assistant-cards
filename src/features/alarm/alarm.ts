// The wake-up alarm of a room: a time and a switch, two helpers in Home Assistant. This shows and sets them. What rings is an automation
// there (home-assistant/wake-up.yaml), so it does when no card is open.

import { isMissing } from '../../core/ha.ts';
import { Pending } from '../../core/pending.ts';
import { timeText } from '../../core/time.ts';
import type { Room } from '../../home/home.ts';
import type { CardHost } from '../../ui/host.ts';

export type Alarm = NonNullable<Room['alarm']>;
const DAY = 24 * 60;

/** The minutes since midnight of a helper that keeps a time: "07:30:00". One that keeps a date too is none. */
function minutesOf(state: string | undefined) {
  const [, hours, minutes] = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(state ?? '') ?? [];
  return hours ? Number(hours) * 60 + Number(minutes) : null;
}
const two = (n: number) => String(n).padStart(2, '0');
/** The same the other way round, as Home Assistant writes it. */
const stateAt = (minutes: number) => `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}:00`;

export class AlarmControl {
  private card: Pick<CardHost, 'home' | 'hass' | 'call' | 'redraw'>;
  /** What was just set here, until Home Assistant says the same. */
  private pending = new Pending();

  constructor(card: AlarmControl['card']) {
    this.card = card;
  }

  read(alarm: Alarm) {
    const { hass, home } = this.card;
    this.pending.settle(hass);
    const at = minutesOf(this.pending.value(hass, alarm.time)), on = this.pending.value(hass, alarm.active);
    const offline = at == null || isMissing(on);
    // The helper keeps the time of a clock on the wall, whatever the time zone.
    return { at, offline, on: !offline && on === 'on', time: at == null ? '–' : timeText(at * 60000, { timeZone: 'UTC', units: home.units }) };
  }

  /** So many minutes later, or earlier. Whoever sets an alarm wants it to ring, so that turns it on. */
  move(alarm: Alarm, by: number) {
    const { at, on } = this.read(alarm);
    if (at == null) return;
    const time = stateAt((at + by + DAY) % DAY);
    this.set(alarm.time, time, 'input_datetime', 'set_datetime', { time });
    if (!on) this.toggle(alarm);
  }

  toggle(alarm: Alarm) {
    const { on, offline } = this.read(alarm);
    if (offline) return;
    this.set(alarm.active, on ? 'off' : 'on', 'input_boolean', on ? 'turn_off' : 'turn_on');
  }

  private set(id: string, state: string, domain: string, service: string, data = {}) {
    this.pending.set(id, state);
    void this.pending.track(this.card, id, this.card.call(domain, service, { entity_id: id, ...data }));
    this.card.redraw();
  }
}
