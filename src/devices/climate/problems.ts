// What is wrong with a room's heating, from what its thermostat says about itself.

import type { HassState } from '../../core/ha.ts';
import { versatile } from './versatile-thermostat.ts';

export interface ClimateProblem {
  kind: 'thermostat-offline' | 'radiator-offline' | 'silent' | 'safety';
  /** How long it has been silent. */
  hours?: number;
}
/** Looks for more than Home Assistant's own state tells. Nothing when the thermostat isn't one it knows. */
export type ClimateCheck = (state: HassState, now: number) => ClimateProblem | undefined;

const checks: readonly ClimateCheck[] = [versatile];

export function climateProblem(state: HassState | undefined, now = Date.now()): ClimateProblem | undefined {
  if (!state) return undefined;
  for (const check of checks) {
    const problem = check(state, now);
    if (problem?.kind === 'radiator-offline') return problem;
    if (state.state !== 'unavailable' && problem) return problem;
  }
  return state.state === 'unavailable' ? { kind: 'thermostat-offline' } : undefined;
}
