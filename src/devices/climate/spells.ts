// What a thermostat did over a time: what it aimed for, and when it heated or cooled.

import { isMissing } from '../../core/ha.ts';
import type { HistoryResult, Sample } from '../../core/history.ts';
import { doingOf, sameTarget, targetOf } from './thermostat.ts';
import type { Doing, Target } from './thermostat.ts';

/** A time in which nothing about it changed. Off or not there, it aims for nothing. */
export interface Spell { from: number; to: number; target: Target | null; doing: Doing | null }
type Period = Pick<HistoryResult, 'start' | 'end'>;

/** Whoever taps + three times passes two targets. One that was gone this soon, in milliseconds, wasn't meant. */
const PASSING = 120000;

/** What follows each other without a change, as one. */
function merged(spells: readonly Spell[]) {
  const all: Spell[] = [];
  for (const spell of spells) {
    const last = all[all.length - 1];
    if (last && last.to === spell.from && last.doing === spell.doing && sameTarget(last.target, spell.target)) last.to = spell.to;
    else all.push({ ...spell });
  }
  return all;
}

/** Its spells, one after the other. Home Assistant also tells of everything else that changes, such as each reading. */
export function spellsOf(samples: readonly Sample[], { start, end }: Period): Spell[] {
  const spells = merged(samples.flatMap(({ at, state, attributes }, i) => {
    const [from, to] = [Math.max(start, at), Math.min(end, samples[i + 1]?.at ?? end)];
    const gone = isMissing(state);
    return from >= to ? [] : [{ from, to, target: gone || state === 'off' ? null : targetOf(attributes), doing: gone ? null : doingOf(attributes) }];
  }));
  // From the last to the first: a passing target takes the one that it led to.
  for (let i = spells.length - 2; i >= 0; i--) {
    const [spell, next] = [spells[i]!, spells[i + 1]!];
    if (spell.target != null && next.target != null && spell.to === next.from && spell.to - spell.from < PASSING) spell.target = next.target;
  }
  return merged(spells);
}

/** The part of the time that a target gets which the history doesn't know yet, so that it can be seen. */
const JUST_SET = 1 / 60;

/** Them up to the end, with the target there is now. It may be newer than the history, or there may be none of that. */
export function withTarget(spells: readonly Spell[], target: Target | null, { start, end }: Period): Spell[] {
  const last = spells[spells.length - 1];
  if (last && sameTarget(last.target, target)) return [...spells.slice(0, -1), { ...last, to: end }];
  const from = end - (end - start) * JUST_SET;
  const before = spells.filter((spell) => spell.from < from).map((spell) => ({ ...spell, to: Math.min(spell.to, from) }));
  return [...before, { from, to: end, target, doing: last?.doing ?? null }];
}

/** For how long it did this, in milliseconds. */
export const timeOf = (spells: readonly Spell[], what: Doing) =>
  spells.reduce((sum, { from, to, doing }) => sum + (doing === what ? to - from : 0), 0);
