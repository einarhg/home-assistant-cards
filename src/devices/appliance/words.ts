// The words and icons for what an appliance does, the same on every screen.

import { ALERT_RED, AMBER, BLUE, GREEN } from '../../ui/colors.ts';
import type { Appliance, ApplianceState } from './types.ts';

const TYPES = {
  washer: {
    section: 'Laundry', icon: 'mdi:washing-machine',
    running: 'Washing', done: 'Wash done', scheduled: 'Wash scheduled', waiting: 'Laundry waiting', inside: 'Clean clothes are still in the drum',
  },
  dryer: {
    section: 'Dryer', icon: 'mdi:tumble-dryer',
    running: 'Drying', done: 'Drying done', scheduled: 'Drying scheduled', waiting: 'Laundry waiting', inside: 'Dry clothes are still in the drum',
  },
  dishwasher: {
    section: 'Dishwasher', icon: 'mdi:dishwasher',
    running: 'Washing up', done: 'Dishes done', scheduled: 'Dishwasher scheduled', waiting: 'Dishes waiting', inside: 'Clean dishes are still inside',
  },
};
export const wordsOf = (appliance: Appliance) => TYPES[appliance.type];

/** Its state in one or two words. */
export const statusWord = (appliance: Appliance, s: ApplianceState) =>
  s.error ? 'Error' : s.finished ? 'Finished' : s.running ? wordsOf(appliance).running : s.paused ? 'Paused'
    : s.scheduled ? 'Delayed start' : s.attention ? 'Needs attention' : s.offline ? 'Offline' : s.off ? 'Off' : s.says || 'Ready';

/** Colour for the state; `idle` when it is doing nothing. */
export const applianceColour = (s: ApplianceState, idle: string) =>
  s.error ? ALERT_RED : s.finished ? GREEN : s.running ? BLUE : s.paused ? AMBER : idle;

/** Time left as words: "1h 05m" or "25 min"; '' when unknown. */
export function timeLeft(seconds: number | null | undefined) {
  if (seconds == null) return '';
  const min = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(min / 60);
  return h ? `${h}h ${String(min % 60).padStart(2, '0')}m` : `${min} min`;
}

/** Time left for a display on the machine: "1:05" or "25m". */
export function displayTime(seconds: number) {
  const min = Math.max(1, Math.round(seconds / 60));
  return min >= 60 ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}` : `${min}m`;
}

export interface Note {
  icon: string;
  text: string;
  tone: '' | 'live' | 'warn' | 'good';
  /** What a tap does: mark the load as taken out, or open the details. */
  act: 'emptied' | 'more';
  /** Nothing is going on: only for screens with room for it. */
  quiet?: boolean;
}

/** What there is to say about it in a status chip, or nothing. `waiting`: the finished load is still inside. */
export function noteOf(appliance: Appliance, s: ApplianceState, waiting: boolean): Note | undefined {
  const words = wordsOf(appliance);
  const { icon } = words;
  const left = timeLeft(s.secondsLeft);
  const note = (icon: string, text: string, tone: Note['tone'], more: Partial<Note> = {}): Note => ({ icon, text, tone, act: 'more', ...more });
  if (s.running) return note(icon, words.running + (left && ` · ${left} left`), 'live');
  if (s.paused) return note('mdi:pause-circle', `${appliance.name} paused`, 'warn');
  if (s.error) return note(icon + '-alert', `${appliance.name} error`, 'warn');
  if (s.attention) return note(icon + '-alert', `${appliance.name} needs you`, 'warn');
  if (waiting) return note(icon + '-alert', words.waiting, 'warn', { act: 'emptied' });
  if (s.finished) return note(icon, words.done, 'good');
  if (s.scheduled) return note('mdi:timer-outline', words.scheduled, '');
  if (s.offline) return note(icon + '-alert', `${appliance.name} offline`, 'warn', { quiet: true });
  return s.off ? undefined : note(icon, `${appliance.name} on`, '', { quiet: true });
}
