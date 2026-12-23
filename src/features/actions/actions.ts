// The home's own buttons: scripts, scenes, switches, or every lamp off.

import { stateOf } from '../../core/ha.ts';
import type { HassStates, ServiceData } from '../../core/ha.ts';
import { powerDomain } from '../../devices/light/lights.ts';
import { lampsOf } from '../../home/home.ts';
import type { Action, Home } from '../../home/home.ts';
import type { ConfirmTap } from '../../ui/confirm-tap.ts';

interface Host {
  readonly home: Home;
  hass: HassStates | undefined;
  toast(text: string): void;
  report(request: PromiseLike<boolean>, message: string): Promise<void>;
  call(domain: string, service: string, data: ServiceData): PromiseLike<boolean>;
}

/** Turns off every lamp on the plan that is on. Without a plan: the light of every room. */
function allLampsOff(card: Host, message: string) {
  const { home } = card;
  const lamps = home.floors.length ? lampsOf(home).flatMap((lamp) => lamp.lights) : home.lit.flatMap(({ light, moreLights }) => [light, ...moreLights]);
  const ids = lamps.filter((id) => stateOf(card.hass, id) === 'on');
  if (ids.length) void card.report(card.call(powerDomain(ids), 'turn_off', { entity_id: ids }), message);
  else card.toast('Already dark');
}

/** Runs a button. One that needs two taps only arms on the first. */
export function runAction(card: Host, action: Action, confirm: ConfirmTap) {
  const { run, message } = action;
  if (action.confirm && !confirm.tap(run)) return;
  if (run === 'lights-off') return allLampsOff(card, message);
  const domain = run.split('.')[0]!;
  const button = domain === 'button' || domain === 'input_button';
  const toggles = domain === 'switch' || domain === 'input_boolean';
  const service = button ? 'press' : toggles && stateOf(card.hass, run) === 'on' ? 'turn_off' : 'turn_on';
  void card.report(card.call(domain, service, { entity_id: run }), service === 'turn_off' ? 'Turned off' : message);
}
