// The entity behind a home's button. A running script can be stopped without a second tap.
import { stateOf } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';
import type { Call } from './facts.ts';

export function actionOf(hass: HassStates | undefined, run: string) {
  if (run === 'lights-off') return { key: run };
  const domain = run.split('.')[0]!;
  const off = ['script', 'switch', 'input_boolean'].includes(domain) && stateOf(hass, run) === 'on';
  const key = domain === 'button' || domain === 'input_button' ? 'press' : off ? 'turn_off' : 'turn_on';
  const call: Call = [domain, key, { entity_id: run }];
  return { key, call, off, stops: domain === 'script' && off };
}
