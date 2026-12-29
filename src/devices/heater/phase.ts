// What a heater with a thermostat of its own is doing, from its power over the last days: its plug knows no temperature.
//
// While it warms up it draws without a pause. Then its thermostat turns the heat on and off, and the average of that says how warm it is kept: what it
// loses goes with the difference to outside. No heat for long, after the warmer temperature, is the way down to the other one. And a draw without a
// pause where it was warm already means that people are in it, with the cover off.
//
// home-assistant/hot-tub-record.yaml has the same rules, for when no card is open. test/fixtures/heater-phases.json holds both to the same answers.

import { numberText, say } from '../../core/say.ts';
import { HOUR, MINUTE } from '../../core/time.ts';
import type { Device } from '../../home/home.ts';

type Heater = Pick<Device<'heater'>, 'heating_watts' | 'no_load_watts' | 'use_temperature' | 'standby_temperature' | 'watts_per_degree' | 'cycle_minutes'>;

/** What it drew in five minutes, in watts, and how warm it was outside. */
export interface Draw { at: number; mean: number; min: number; max: number; outside?: number | undefined }
export interface Phase {
  is: 'heating' | 'keeping' | 'in-use' | 'cooling';
  /** Not there when it began before these readings. */
  since?: number | undefined;
  /** Which of its two temperatures it keeps, once that is known. */
  level?: 'use' | 'standby' | undefined;
}

/** What it was doing from then on, until the next one began. Without a phase nobody knows. */
export interface Spell { from: number; phase: Phase | undefined }

/** How long one `Draw` is. */
export const STEP = 5 * MINUTE;
/** An average counts from an hour on, and looks back three. */
const LEAST = HOUR / STEP, MOST = 3 * LEAST;
/** Nobody stays in for longer. Then it is being heated again. */
const SOAK = 2 * HOUR;
/** The part of its power from which warming up and staying warm look the same. */
const ALL = 0.9;

export const threshold = (h: Pick<Heater, 'heating_watts'>) => h.heating_watts ?? 200;
const mean = (all: readonly number[]) => all.reduce((sum, one) => sum + one, 0) / all.length;

/** Which temperature these draws keep. The one it was thought to be stays, unless they clearly say otherwise. */
function levelOf(h: Heater, draws: readonly Draw[], was: Phase['level']): Phase['level'] {
  const { use_temperature: use = 0, standby_temperature: standby, watts_per_degree: loss } = h;
  if (standby === undefined || standby >= use) return 'use';
  const outside = draws.flatMap((draw) => draw.outside ?? []);
  if (!loss || !outside.length || draws.length < LEAST) return was;
  const warm = mean(outside) + mean(draws.map((draw) => draw.mean)) / loss;
  const doubt = was ? (use - standby) / 5 * (was === 'use' ? -1 : 1) : 0;
  return warm > (use + standby) / 2 + doubt ? 'use' : 'standby';
}

/** What it was doing during these draws, oldest first. The last one is what it is doing after them. */
export function spellsOf(h: Heater, draws: readonly Draw[]): Spell[] {
  const { use_temperature: use, standby_temperature: standby, watts_per_degree: loss, no_load_watts: nothing, cycle_minutes = 20 } = h;
  const spells: Spell[] = [];
  if (use === undefined) return spells;
  const cycle = cycle_minutes * MINUTE;
  let phase: Phase | undefined, look = '', from = 0, start = 0, next: Phase['level'];
  // What is thought of a phase may still change. Another one has begun when it has another beginning.
  const note = (at: number) => {
    const last = spells[spells.length - 1];
    if (last && !last.phase === !phase && last.phase?.since === phase?.since) last.phase = phase;
    else spells.push({ from: at, phase });
  };
  for (const [i, draw] of draws.entries()) {
    const { at, max, outside } = draw, end = at + STEP, idle = nothing !== undefined && max <= nothing;
    // Nobody knows what happened while there was no power, or no readings.
    if (idle || !i || at - draws[i - 1]!.at > cycle + STEP) {
      phase = next = undefined;
      look = '';
      start = idle ? i + 1 : i;
      note(idle || !i ? at : draws[i - 1]!.at + STEP);
      if (idle) continue;
    }
    const now = draw.min > threshold(h) ? 'heat' : max <= threshold(h) ? 'rest' : 'both';
    if (now !== look) [look, from] = [now, at];
    const lasts = end - from;

    if (phase?.is === 'heating' && look !== 'heat') [phase, start] = [{ is: 'keeping', since: at, level: next }, i];
    else if (phase?.is === 'in-use' && look !== 'heat') [phase, start] = [{ is: 'keeping', since: at, level: 'use' }, i];
    else if (phase?.is === 'cooling' && look !== 'rest') [phase, start] = [{ is: 'keeping', since: at, level: 'standby' }, i];
    else if (!phase && i + 1 - start >= LEAST) phase = { is: 'keeping' };
    // A long stretch of one kind isn't over yet, and would pull the average along.
    if (phase?.is === 'keeping' && (look === 'both' || lasts <= 2 * STEP)) {
      phase = { ...phase, level: levelOf(h, draws.slice(Math.max(start, i + 1 - MOST), i + 1), phase.level) };
    }

    const warm = phase?.is === 'keeping' && phase.level === 'use';
    if (look === 'heat' && lasts >= cycle) {
      // In a hard frost it takes all of its power only to stay warm, and no pause says nothing.
      const frost = loss && outside !== undefined && (use - outside) * loss > ALL * draw.mean;
      if (warm) phase = frost ? phase : { is: 'in-use', since: from };
      else if (phase?.is === 'in-use' ? lasts > SOAK : phase?.is !== 'heating') {
        // From the lower one it can only be on its way to the warmer one, and after a bath on its way back.
        next = phase?.is === 'in-use' || phase?.level === 'standby' ? 'use' : undefined;
        phase = { is: 'heating', since: from === draws[0]!.at ? undefined : from };
      }
    } else if (warm && standby !== undefined && look === 'rest' && lasts >= 1.5 * cycle) phase = { is: 'cooling', since: from };
    note(phase ? phase.since ?? draws[start]!.at : at);
  }
  return spells;
}
export const phaseOf = (h: Heater, draws: readonly Draw[]) => spellsOf(h, draws).slice(-1)[0]?.phase;

/** What was last found out about each heater, and until when it was known. */
const known = new WeakMap<object, { spells: Spell[]; phase: Phase | undefined; until: number }>();
/** Home Assistant adds a `Draw` every five minutes. Without a new one for so long, nobody knows any more. */
const FRESH = 4 * STEP;

/** Takes the draws up to now, and says whether that changed what it is doing. */
export function learnPhase(h: Heater, draws: readonly Draw[]) {
  const before = known.get(h)?.phase, spells = spellsOf(h, draws), phase = spells[spells.length - 1]?.phase;
  known.set(h, { spells, phase, until: (draws[draws.length - 1]?.at ?? 0) + STEP });
  return phase?.is !== before?.is || phase?.level !== before?.level || phase?.since !== before?.since;
}

export function phaseNow(h: Heater, now: number) {
  const { phase, until = 0 } = known.get(h) ?? {};
  return now - until < FRESH ? phase : undefined;
}

/** What it was doing between two times, without a gap. Empty when nothing is known of all that time. */
export function spellsBetween(h: Heater, start: number, end: number) {
  const { spells = [], until = 0 } = known.get(h) ?? {};
  // Up to now it goes on with what it was doing at the last draw, as long as that counts.
  const all = [{ from: -Infinity, phase: undefined }, ...spells, ...(end - until < FRESH ? [] : [{ from: until, phase: undefined }])];
  const shown = all.map(({ from, phase }, i) => ({ from: Math.max(start, from), to: Math.min(end, all[i + 1]?.from ?? end), phase }))
    .filter(({ from, to }) => to > from);
  return shown.some(({ phase }) => phase) ? shown : [];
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
