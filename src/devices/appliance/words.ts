// The words and icons for what an appliance does, the same on every screen.

import type { Word } from '../../core/languages.ts';
import { say } from '../../core/say.ts';
import { ALERT_RED, AMBER, BLUE, GREEN } from '../../ui/colors.ts';
import type { Appliance, ApplianceState } from './types.ts';

type Words = Record<'section' | 'running' | 'done' | 'scheduled' | 'waiting' | 'inside', Word>;
const TYPES: Record<Appliance['type'], Words & { icon: string }> = {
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
export function wordsOf({ type }: Appliance) {
  const { icon, section, running, done, scheduled, waiting, inside } = TYPES[type];
  return { icon, section: say(section), running: say(running), done: say(done), scheduled: say(scheduled), waiting: say(waiting), inside: say(inside) };
}

/** Its state in one or two words. */
export const statusWord = (appliance: Appliance, s: ApplianceState) =>
  s.error ? say('Error') : s.finished ? say('Finished') : s.running ? wordsOf(appliance).running : s.paused ? say('Paused')
    : s.scheduled ? say('Delayed start') : s.attention ? say('Needs attention') : s.offline ? say('Offline') : s.off ? say('Off') : s.says || say('Ready');

/** Colour for the state; `idle` when it is doing nothing. */
export const applianceColour = (s: ApplianceState, idle: string) =>
  s.error ? ALERT_RED : s.finished ? GREEN : s.running ? BLUE : s.paused ? AMBER : idle;

/** Time left as words: "1h 05m" or "25 min"; '' when unknown. */
export function timeLeft(seconds: number | null | undefined) {
  if (seconds == null) return '';
  const min = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(min / 60);
  return h ? say('{h}h {m}m', { h, m: String(min % 60).padStart(2, '0') }) : say('{n} min', { n: min });
}

/** Time left for a display on the machine: "1:05" or "25m". */
export function displayTime(seconds: number) {
  const min = Math.max(1, Math.round(seconds / 60));
  return min >= 60 ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}` : say('{n}m [display]', { n: min });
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
  const { icon } = words, { name } = appliance;
  const left = timeLeft(s.secondsLeft);
  const note = (icon: string, text: string, tone: Note['tone'], more: Partial<Note> = {}): Note => ({ icon, text, tone, act: 'more', ...more });
  if (s.running) return note(icon, words.running + (left && ` · ${say('{time} left', { time: left })}`), 'live');
  if (s.paused) return note('mdi:pause-circle', say('{name} paused', { name }), 'warn');
  if (s.error) return note(icon + '-alert', say('{name} error', { name }), 'warn');
  if (s.attention) return note(icon + '-alert', say('{name} needs you', { name }), 'warn');
  if (waiting) return note(icon + '-alert', words.waiting, 'warn', { act: 'emptied' });
  if (s.finished) return note(icon, words.done, 'good');
  if (s.scheduled) return note('mdi:timer-outline', words.scheduled, '');
  if (s.offline) return note(icon + '-alert', say('{name} offline', { name }), 'warn', { quiet: true });
  return s.off ? undefined : note(icon, say('{name} on', { name }), '', { quiet: true });
}
