// What the home's own buttons do: scripts, scenes, switches, or every lamp off.

import { stateOf } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { allLightsOff } from '../../devices/light/room-lights.ts';
import type { Action } from '../../home/home.ts';
import type { HassStates } from '../../core/ha.ts';
import { html, attributes } from '../../ui/html.ts';
import { armedAttributes, twoTapName, armedKey } from '../../ui/confirm-tap.ts';
import type { ConfirmTap } from '../../ui/confirm-tap.ts';
import type { CardHost } from '../../ui/host.ts';

type Host = Pick<CardHost, 'home' | 'hass' | 'toast' | 'report' | 'call' | 'redraw'>;

export function collectionButton(hass: HassStates | undefined, armed: string | null, action: Action, alone = false) {
  const waits = armed === actionKey(hass, action);
  return html`<button class="btn" ${attributes(alone ? { 'data-act': 'collection' } : {})} data-collection=${action.id}
    ${attributes(armedAttributes(waits, action.name))}>${
    twoTapName(waits, action.name)}</button>`;
}

const domainOf = (run: string) => run.split('.')[0]!;
/** What a tap on a button does now. It stops a script that runs, and turns a switch over. */
function serviceOf(hass: HassStates | undefined, run: string) {
  const domain = domainOf(run), on = stateOf(hass, run) === 'on';
  if (domain === 'button' || domain === 'input_button') return 'press';
  return on && ['script', 'switch', 'input_boolean'].includes(domain) ? 'turn_off' : 'turn_on';
}
/** Before the buttons are drawn: one that would do something else by now no longer waits. */
export function settleActions(hass: HassStates | undefined, actions: readonly Action[], confirm: ConfirmTap) {
  for (const { key, run } of actions) confirm.settle(key, serviceOf(hass, run));
}
/** What waits for the second tap on a button of the home. */
export const actionKey = (hass: HassStates | undefined, { key, run }: Action) => armedKey(key, serviceOf(hass, run));

/**
 * Runs a button. One that needs two taps only arms on the first, and says its whole name: a short one may be on it. The button of a script
 * that runs is lit, and stops it with one tap.
 */
export function runAction(card: Host, action: Action, confirm: ConfirmTap) {
  const { run, message } = action, domain = domainOf(run), service = serviceOf(card.hass, run);
  const stops = domain === 'script' && service === 'turn_off';
  if (!confirm.go(action.key, service, !!action.confirm && !stops)) {
    card.redraw(); // the message keeps clear of the button that waits
    if (confirm.armed) card.toast(say('Tap again: {name}', { name: action.name }));
    return;
  }
  if (run === 'lights-off') return allLightsOff(card, message);
  void card.report(card.call(domain, service, { entity_id: run }), stops ? say('Stopped') : service === 'turn_off' ? say('Turned off') : message);
}
