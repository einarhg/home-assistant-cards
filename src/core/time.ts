// Times and dates, in the home's time zone and the way Home Assistant shows them.

import type { Word } from './languages.ts';
import { say, spoken } from './say.ts';
import type { Units } from './units.ts';

export interface When { timeZone?: string | undefined; units: Pick<Units, 'language' | 'hour12'> }
type Moment = Date | number | string;

const formatters = new Map<string, Intl.DateTimeFormat>();
/** Each kind is made once: that takes a slow screen much longer than using it, and a card needs some for every update. */
function formatter(language: string | undefined, options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify([language, options]), made = formatters.get(key) ?? new Intl.DateTimeFormat(language, options);
  formatters.set(key, made);
  return made;
}

/** In milliseconds. */
export const HOUR = 3600e3;

const NAMES = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun',
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
] as const satisfies readonly Word[];

/** A date in the user's language, or '' when it is none. */
export function dateText(at: Moment, { timeZone, units }: When, options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return '';
  if (spoken() === 'en') return formatter(units.language, { ...options, timeZone }).format(date);
  // The browser may not know the language. The cards have its days and months.
  const parts = formatter('en-US', { ...options, timeZone }).formatToParts(date);
  const [weekday, day, month] = ['weekday', 'day', 'month'].map((type) => {
    const value = parts.find((part) => part.type === type)?.value ?? '';
    const name = NAMES.find((one) => one === value);
    return name ? say(name) : value;
  }) as [string, string, string];
  return month ? say('{weekday} {day} {month}', { weekday, day, month }) : [weekday, day].filter(Boolean).join(' ');
}

/** "08:20", or "8:20 AM". */
export function timeText(at: Moment, { timeZone, units: { hour12, language } }: When) {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return '';
  return hour12 ? formatter(language, { hour: 'numeric', minute: '2-digit', hour12, timeZone }).format(date)
    : formatter('en-GB', { hour: '2-digit', minute: '2-digit', timeZone }).format(date);
}

/** A whole hour in little space: "08", or "8 AM". */
export function hourText(at: Moment, { timeZone, units: { hour12, language } }: When) {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return '';
  return hour12 ? formatter(language, { hour: 'numeric', hour12, timeZone }).format(date)
    : formatter('en-GB', { hour: '2-digit', timeZone }).format(date);
}

export const MINUTE = 60000, DAY = 86400000;

/** When something was or will be: "05:40" today, "Wed 05:40" within a week, else its day. '' when it is no time. */
export function momentText(at: Moment, when: When, now = Date.now()) {
  const day = (moment: Moment) => formatter('en-CA', { timeZone: when.timeZone }).format(new Date(moment));
  const time = timeText(at, when);
  if (!time || day(at) === day(now)) return time;
  if (Math.abs(new Date(at).getTime() - now) < 6 * DAY) return `${dateText(at, when, { weekday: 'short' })} ${time}`;
  return dateText(at, when, { weekday: 'short', day: 'numeric', month: 'long' });
}

/** The midnights between two times where the home is, also when the clocks change on the way. */
export function midnights(start: number, end: number, { timeZone }: Pick<When, 'timeZone'>) {
  const clock = formatter('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });
  const sinceMidnight = (at: number) => {
    const [hours, minutes] = clock.format(at).split(':').map(Number) as [number, number];
    return (60 * hours + minutes) * MINUTE;
  };
  const from = Math.floor(start / MINUTE) * MINUTE;
  const found: number[] = [];
  // A day later is only near the next one: on a short day it is an hour after it.
  for (let at = from - sinceMidnight(from) + DAY; ; at += DAY) {
    const off = sinceMidnight(at);
    at -= off > DAY / 2 ? off - DAY : off;
    if (!(at < end)) return found;
    found.push(at);
  }
}

/** How long, from its milliseconds: "12 min", "1 h 5 min". */
export function durationText(ms: number) {
  const m = Math.max(1, Math.round(ms / 60000));
  const h = Math.floor(m / 60);
  return !h ? say('{n} min', { n: m }) : m % 60 ? say('{h} h {m} min', { h, m: m % 60 }) : say('{n} h', { n: h });
}

/** The hour now, 0–23. */
export const hourNow = ({ timeZone }: Pick<When, 'timeZone'>) =>
  parseInt(formatter('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone }).format(new Date()), 10);

/** The day of the week, from 0 for Monday, and the minutes since midnight, on a clock where the home is. */
export function weekMoment({ timeZone }: Pick<When, 'timeZone'>, at: Moment = Date.now()) {
  const clock = formatter('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });
  const parts = clock.formatToParts(new Date(at));
  const of = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return { day: NAMES.findIndex((name) => name === of('weekday')) - 7, minutes: 60 * Number(of('hour')) + Number(of('minute')) };
}

/** The time and date now, for a clock on the screen. */
export const clock = (when: When) => ({ time: timeText(Date.now(), when), date: dateText(Date.now(), when), hour: hourNow(when) });

export const greeting = (hour: number) => say(hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');
