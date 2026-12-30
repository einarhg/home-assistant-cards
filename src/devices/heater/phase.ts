// What a hot tub is doing, as an automation of Home Assistant says it: home-assistant/hot-tub-record.yaml. That works it out from the tub's power, also
// while no card is open. Its rules are only there. The cards read its two helpers for now, and its calendar for what was before.

import { attrOf, fields, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import { numberText, say } from '../../core/say.ts';
import type { Device } from '../../home/home.ts';

type Heater = Device<'heater'>;

export interface Phase {
  is: 'heating' | 'keeping' | 'in-use' | 'cooling';
  /** Which of its two temperatures it keeps, once that is known. */
  level?: 'use' | 'standby';
}
/** What it was doing, and from when to when. Without a phase nobody knows. */
export interface Spell { from: number; to: number; phase: Phase | undefined }

/** By the words of the automation: the choices of its drop-down, and what it calls an entry in the calendar. */
const PHASES: Readonly<Record<string, Phase | undefined>> = {
  'Heating up': { is: 'heating' }, Ready: { is: 'keeping', level: 'use' }, Standby: { is: 'keeping', level: 'standby' }, 'Keeping warm': { is: 'keeping' },
  'In use': { is: 'in-use' }, 'Cooling down': { is: 'cooling' },
};

export function phaseNow(hass: HassStates | undefined, { record }: Pick<Heater, 'record'>): Phase & { since?: number } | undefined {
  const phase = record && PHASES[stateOf(hass, record.state)];
  const since = 1e3 * Number(attrOf(hass, record?.since, 'timestamp'));
  return phase && { ...phase, ...(since > 0 && { since }) };
}

/** What the calendar has of it, oldest first. The phase of now isn't there yet. */
export async function recordedSpells(hass: HassWebSocket, calendar: string, start: number, end: number): Promise<Spell[]> {
  const answer = fields(await hass.callWS({
    type: 'call_service', domain: 'calendar', service: 'get_events', return_response: true, target: { entity_id: calendar },
    service_data: { start_date_time: new Date(start).toISOString(), end_date_time: new Date(end).toISOString() },
  }));
  const { events } = fields(fields(answer.response)[calendar]);
  return (Array.isArray(events) ? events : []).map(fields).flatMap((event): Spell[] => {
    const [from, to] = [Date.parse(String(event.start)), Date.parse(String(event.end))], phase = PHASES[String(event.summary).trim()];
    return phase && to > from ? [{ from, to, phase }] : [];
  }).sort((a, b) => a.from - b.from);
}

/** What it was doing between two times, without a gap, up to `now`: what it is doing at the end. Empty when nothing is known of all that time. */
export function spellsBetween(recorded: readonly Spell[], now: ReturnType<typeof phaseNow>, start: number, end: number) {
  const known = [...recorded, ...(now?.since === undefined ? [] : [{ from: now.since, to: end, phase: now }])];
  const spells: Spell[] = [];
  let at = start;
  for (const { from, to, phase } of known) {
    const [begin, until] = [Math.max(at, from), Math.min(end, to)];
    if (until <= begin) continue;
    if (begin > at) spells.push({ from: at, to: begin, phase: undefined });
    spells.push({ from: begin, to: until, phase });
    at = until;
  }
  return spells.length && at < end ? [...spells, { from: at, to: end, phase: undefined }] : spells;
}

/** `short`: for the map, where a room may be narrow. */
export function phaseText({ use_temperature: use, standby_temperature: standby }: Heater, { is, level }: Phase, short = false) {
  if (is === 'heating') return say('Heating up');
  if (is === 'in-use') return say('Likely in use');
  if (is === 'cooling') return say('Cooling down');
  const temp = level === 'use' ? use : level && standby;
  if (temp === undefined) return say(short ? 'Keeping warm' : 'Keeping its temperature');
  return say(short ? 'Keeping {temp}°' : 'Keeping about {temp}°', { temp: numberText(String(temp)) });
}
