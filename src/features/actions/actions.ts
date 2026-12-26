// What a tap does that isn't about one card: the home's own buttons (scripts, scenes, switches, or every lamp off), and
// locking a door.

import { canLock, stateOf } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { switchLights } from '../../devices/light/lights.ts';
import { lampsOf } from '../../home/home.ts';
import type { Action } from '../../home/home.ts';
import type { ConfirmTap } from '../../ui/confirm-tap.ts';
import type { CardHost } from '../../ui/host.ts';

type Host = Pick<CardHost, 'home' | 'hass' | 'toast' | 'report' | 'call' | 'redraw'>;

/** Locks a door that is unlocked. No card unlocks one. */
export function lockDoor(card: Host, entity: string) {
  if (canLock(stateOf(card.hass, entity))) void card.report(card.call('lock', 'lock', { entity_id: entity }), say('Locking…'));
}

/** Turns off every lamp that is on. */
function allLampsOff(card: Host, message: string) {
  const ids = lampsOf(card.home).flatMap(({ lights }) => lights).filter((id) => stateOf(card.hass, id) === 'on');
  if (ids.length) void card.report(card.call(...switchLights('turn_off', ids)), message);
  else card.toast(say('Already dark'));
}

/**
 * Runs a button. One that needs two taps only arms on the first, and says its whole name: a short one may be on it. The button of a script
 * that runs is lit, and stops it with one tap.
 */
export function runAction(card: Host, action: Action, confirm: ConfirmTap) {
  const { run, message } = action;
  const domain = run.split('.')[0]!;
  const on = stateOf(card.hass, run) === 'on';
  if (domain === 'script' && on) return void card.report(card.call('script', 'turn_off', { entity_id: run }), say('Stopped'));
  if (action.confirm && !confirm.tap(action.key)) {
    card.redraw(); // the message keeps clear of the button that waits
    return card.toast(say('Tap again: {name}', { name: action.name }));
  }
  if (run === 'lights-off') return allLampsOff(card, message);
  const button = domain === 'button' || domain === 'input_button';
  const toggles = domain === 'switch' || domain === 'input_boolean';
  const service = button ? 'press' : toggles && on ? 'turn_off' : 'turn_on';
  void card.report(card.call(domain, service, { entity_id: run }), service === 'turn_off' ? say('Turned off') : message);
}
