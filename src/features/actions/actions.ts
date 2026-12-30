// What the home's own buttons do: scripts, scenes, switches, or every lamp off.

import { actionOf } from '../../devices/action.ts';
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

/** Before the buttons are drawn: one that would do something else by now no longer waits. */
export function settleActions(hass: HassStates | undefined, actions: readonly Action[], confirm: ConfirmTap) {
  for (const { key, run } of actions) confirm.settle(key, actionOf(hass, run).key);
}
/** What waits for the second tap on a button of the home. */
export const actionKey = (hass: HassStates | undefined, { key, run }: Action) => armedKey(key, actionOf(hass, run).key);

/**
 * Runs a button. One that needs two taps only arms on the first, and says its whole name: a short one may be on it. The button of a script
 * that runs is lit, and stops it with one tap.
 */
export function runAction(card: Host, action: Action, confirm: ConfirmTap) {
  const { run, message } = action, { key, call, stops, off } = actionOf(card.hass, run);
  if (!confirm.go(action.key, key, !!action.confirm && !stops)) {
    card.redraw(); // the message keeps clear of the button that waits
    if (confirm.armed) card.toast(say('Tap again: {name}', { name: action.name }));
    return;
  }
  if (!call) return allLightsOff(card, message);
  void card.report(card.call(...call), stops ? say('Stopped') : off ? say('Turned off') : message);
}
